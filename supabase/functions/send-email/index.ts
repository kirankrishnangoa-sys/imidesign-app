// IMI Design app · send-email
// Sends invoices, quotations, order confirmations, drawing issues, certificates and reminders
// to clients through Resend, from your own @imidesign.in address. Only admins and managers can send.
//
// Secrets to set in Supabase (Edge Functions → Secrets):
//   RESEND_API_KEY   your Resend API key
//   EMAIL_FROM       e.g.  IMI Design <accounts@imidesign.in>
//   EMAIL_REPLY_TO   optional, e.g. studio@imidesign.in
// SUPABASE_URL and the project's secret key are provided automatically (new SUPABASE_SECRET_KEYS,
// or the legacy SUPABASE_SERVICE_ROLE_KEY). In the function's settings, turn "Verify JWT" off:
// this function checks the sender's sign-in and role itself.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  let service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); service = keys.default || Object.values(keys)[0] as string || service; } catch { /* use the legacy key */ }
  if (!url || !service) return json({ error: "The function can't find the project's secret key." }, 500);
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  const replyTo = Deno.env.get("EMAIL_REPLY_TO") || undefined;
  if (!apiKey || !from) return json({ error: "Email isn't set up yet: add RESEND_API_KEY and EMAIL_FROM in Supabase secrets." }, 500);

  // who is asking? must be signed in, and an active admin or manager on the team
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: userData } = token ? await admin.auth.getUser(token) : { data: null as any };
  if (!userData?.user) return json({ error: "Please sign in again." }, 401);
  const { data: member } = await admin.from("members").select("role").eq("user_id", userData.user.id).eq("active", true).maybeSingle();
  if (!member || !["admin", "manager"].includes(member.role)) return json({ error: "Only admins and managers can send emails." }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const to: string[] = (Array.isArray(body.to) ? body.to : [body.to]).map((s: string) => String(s || "").trim()).filter(Boolean);
  const cc: string[] = (Array.isArray(body.cc) ? body.cc : []).map((s: string) => String(s || "").trim()).filter(Boolean);
  if (!to.length || [...to, ...cc].some((e) => !EMAIL.test(e))) return json({ error: "Check the email addresses." }, 400);
  if (!body.subject || !body.html) return json({ error: "Subject and message are required." }, 400);
  const attachments = (Array.isArray(body.attachments) ? body.attachments : []).slice(0, 5)
    .filter((a: any) => a && a.filename && typeof a.content === "string")
    .map((a: any) => ({ filename: String(a.filename).slice(0, 120), content: a.content }));
  const size = attachments.reduce((n: number, a: any) => n + a.content.length, 0);
  if (size > 25_000_000) return json({ error: "Attachments are too large to email." }, 400);

  let res: Response, out: any;
  try {
    res = await fetch(Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, cc: cc.length ? cc : undefined, reply_to: replyTo, subject: String(body.subject).slice(0, 250), html: String(body.html), attachments })
    });
    out = await res.json().catch(() => ({}));
  } catch (e) {
    res = new Response(null, { status: 503 }); out = { message: "Couldn't reach the email service. Try again in a minute." };
  }

  await admin.from("email_log").insert({
    to_addr: [...to, ...cc].join(", "), subject: String(body.subject).slice(0, 250), kind: body.kind ?? null,
    ref_id: body.ref_id ?? null, status: res.ok ? "sent" : "failed",
    error: res.ok ? null : JSON.stringify(out).slice(0, 500), sent_by: userData.user.id
  });

  if (!res.ok) return json({ error: out?.message || "The email service rejected the message." }, 502);
  return json({ id: out.id });
});
