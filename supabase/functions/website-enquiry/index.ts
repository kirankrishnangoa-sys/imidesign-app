// IMI Design app · website-enquiry
// Receives the contact form from imidesign.in and saves it as a new enquiry in the app (Enquiries page),
// with an in-app alert for every admin and manager and, if email is set up, an email to the office.
//
// Deploy with the name  website-enquiry  and turn "Verify JWT" OFF in its settings (the public website calls it).
// Uses the secrets you already have: RESEND_API_KEY, EMAIL_FROM and EMAIL_REPLY_TO (the alert goes to EMAIL_REPLY_TO).
// Optional secret ENQUIRY_ALERT_TO to send the alert somewhere else. SUPABASE_URL and the secret key are automatic.
//
// Protection: a hidden "honeypot" field, size limits, only browsers on imidesign.in (or a Netlify preview)
// are accepted, and at most 3 enquiries from one phone number in 10 minutes and 40 an hour in total.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const ok = (origin: string) => /^https:\/\/([a-z0-9-]+\.)*imidesign\.in$/i.test(origin) || /^https:\/\/[a-z0-9-]+(--[a-z0-9-]+)?\.netlify\.app$/i.test(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": ok(origin) ? origin : "https://imidesign.in",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
});
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const clip = (v: unknown, n: number) => String(v ?? "").replace(/\s+$/g, "").slice(0, n).trim();

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const H = cors(origin);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...H, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  if (origin && !ok(origin)) return json({ error: "Not allowed." }, 403);

  // accept JSON or a normal form post
  let f: Record<string, string> = {};
  try {
    const type = req.headers.get("content-type") || "";
    if (type.includes("application/json")) f = await req.json();
    else f = Object.fromEntries(new URLSearchParams(await req.text()));
  } catch { return json({ error: "Couldn't read the form." }, 400); }

  if (clip(f.company_site, 200)) return json({ ok: true });            // honeypot filled in: a bot, pretend it worked
  const name = clip(f.name, 120), phone = clip(f.phone, 40), email = clip(f.email, 160).toLowerCase();
  if (!name) return json({ error: "Please add your name." }, 400);
  if (phone.replace(/\D/g, "").length < 10) return json({ error: "Please add a phone number we can call you back on." }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please check the email address." }, 400);
  const company = clip(f.company, 160), location = clip(f.location, 160), service = clip(f.service, 80), message = clip(f.message, 4000), cameFrom = clip(f.came_from, 400);

  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy key */ }
  const db = createClient(url, key, { auth: { persistSession: false } });

  // simple limits against floods
  const since10 = new Date(Date.now() - 10 * 60e3).toISOString(), since60 = new Date(Date.now() - 60 * 60e3).toISOString();
  const { count: samePhone } = await db.from("enquiries").select("id", { count: "exact", head: true }).eq("source", "Website: form").eq("phone", phone).gte("created_at", since10);
  if ((samePhone || 0) >= 3) return json({ ok: true });
  const { count: lastHour } = await db.from("enquiries").select("id", { count: "exact", head: true }).eq("source", "Website: form").gte("created_at", since60);
  if ((lastHour || 0) >= 40) return json({ error: "We're receiving a lot of enquiries right now. Please call or WhatsApp us." }, 429);

  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);   // India date
  const brief = [service && `Service: ${service}`, company && `Company: ${company}`, message].filter(Boolean).join("\n").slice(0, 4000);
  const { data: enq, error } = await db.from("enquiries").insert({
    name, phone, email: email || null, source: "Website: form", location: location || null, brief: brief || null, came_from: cameFrom || null,
    status: "new", next_follow_up: today,
    log: [{ at: today, by: "Website", text: "Enquiry received from the imidesign.in contact form" + (service ? ` (${service})` : "") }]
  }).select("id").single();
  if (error) { console.error(error); return json({ error: "Couldn't save the enquiry." }, 500); }

  // in-app alert for admins and managers
  const { data: mem } = await db.from("members").select("id, role, active").in("role", ["admin", "manager"]);
  const ids = (mem || []).filter((m: any) => m.active !== false).map((m: any) => m.id);
  if (ids.length) await db.from("notifications").insert(ids.map((id: string) => ({ member_id: id, kind: "enquiry", text: `New website enquiry from ${name}${service ? ` (${service})` : ""}`, link: "#/enquiries" })));

  // email alert to the office (optional, needs Resend)
  const resendKey = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM"), to = Deno.env.get("ENQUIRY_ALERT_TO") || Deno.env.get("EMAIL_REPLY_TO");
  if (resendKey && from && to) {
    const rows: [string, string][] = [["Name", name], ["Phone", phone], ["Email", email], ["Company", company], ["Location", location], ["Service", service]].filter((r) => r[1]) as [string, string][];
    const html = `<div style="font-family:Manrope,'Segoe UI',Arial,sans-serif;color:#0e1a2b;max-width:560px">
<div style="background:#0e1a2b;padding:16px 20px;border-bottom:3px solid #d71920;font-weight:800;font-size:18px"><span style="color:#fff">IMI</span> <span style="color:#ef3b42">DESIGN</span></div>
<div style="padding:20px"><p style="margin:0 0 12px;font-size:16px;font-weight:700">New enquiry from the website</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows.map(([k, v]) => `<tr><td style="padding:7px 0;color:#5a6472;border-bottom:1px solid #e2e6eb">${esc(k)}</td><td style="padding:7px 0;text-align:right;font-weight:700;border-bottom:1px solid #e2e6eb">${esc(v)}</td></tr>`).join("")}</table>
${message ? `<p style="margin:14px 0 0;white-space:pre-wrap;font-size:14px">${esc(message)}</p>` : ""}
<p style="margin:18px 0 0;font-size:13px;color:#5a6472">It's in the app under Enquiries, with a follow-up set for today.</p></div></div>`;
    try {
      await fetch(Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], reply_to: email || undefined, subject: `Website enquiry: ${name}${service ? ` · ${service}` : ""}`, html })
      });
    } catch (e) { console.error("alert email failed", e); }
  }
  return json({ ok: true, id: enq.id });
});
