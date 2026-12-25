// IMI Design app · meeting-reply
// Records a guest's answer to a meeting invitation ("Yes, I'll attend" / "I can't make it").
// The buttons in the invitation email open imidesign.in/meeting/, which calls this function:
//   GET  ?m=MEETING_ID&t=GUEST_TOKEN            → the meeting details for that guest
//   POST { m, t, r: "yes" | "no", note }        → saves the answer, alerts the team in the app and by email
// Each guest has their own private token, so only they can answer for themselves.
// Secrets: RESEND_API_KEY and EMAIL_FROM (already set). In the function's settings, turn "Verify JWT" off.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const TZ = "Asia/Kolkata";
const when = (d: Date, mins: number) => `${d.toLocaleString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true })} to ${new Date(d.getTime() + mins * 60000).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true })}`;
const KIND: Record<string, string> = { online: "Online meeting", office: "Meeting at our office", site: "Site visit" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy key */ }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  let p: any = {};
  if (req.method === "POST") { try { p = await req.json(); } catch { return json({ error: "Bad request." }, 400); } }
  else { const q = new URL(req.url).searchParams; p = { m: q.get("m"), t: q.get("t") }; }
  const id = String(p.m || ""), token = String(p.t || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{32}$/i.test(token)) return json({ error: "This link isn't valid." }, 404);

  const { data: m } = await db.from("meetings").select("*").eq("id", id).maybeSingle();
  const guests: any[] = m?.guests || [];
  const gi = guests.findIndex((g) => g.token === token);
  if (!m || gi < 0) return json({ error: "This link isn't valid any more. Please contact us." }, 404);
  const g = guests[gi], start = new Date(m.starts_at);
  const info = { title: m.title, kind: KIND[m.kind] || "Meeting", when: when(start, m.duration_min || 60), status: m.status, past: start.getTime() < Date.now(),
    join: m.kind === "online" ? m.meeting_link : null, where: m.kind !== "online" ? m.location : null, name: g.name, response: g.response || null };
  if (req.method !== "POST") return json(info);

  if (m.status === "cancelled") return json({ ...info, error: "This meeting has been cancelled." }, 409);
  const r = p.r === "yes" ? "yes" : p.r === "no" ? "no" : null;
  if (!r) return json({ error: "Choose yes or no." }, 400);
  const note = String(p.note || "").trim().slice(0, 500) || null;
  guests[gi] = { ...g, response: r, note, responded_at: new Date().toISOString() };
  const { error } = await db.from("meetings").update({ guests }).eq("id", id);
  if (error) return json({ error: "Couldn't save your answer. Please try again." }, 500);

  // tell the team: an alert in the app, and an email
  const who = g.name || g.email;
  const text = r === "yes" ? `${who} confirmed: ${m.title}` : `${who} can't make it: ${m.title}${note ? ` ("${note}")` : ""}`;
  const team = (m.member_ids || []) as string[];
  if (team.length) await db.from("notifications").insert(team.map((mid) => ({ member_id: mid, kind: "meeting", text, link: "#/meetings" })));
  const resendKey = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM");
  if (resendKey && from && team.length) {
    const { data: mem } = await db.from("members").select("email").in("id", team).eq("active", true);
    const to = (mem || []).map((x: any) => x.email).filter(Boolean);
    if (to.length) {
      const html = `<div style="font-family:Manrope,'Segoe UI',Arial,sans-serif;font-size:15px;line-height:1.6;color:#1b2330">
        <p style="margin:0 0 12px"><b>${esc(who)}</b> ${r === "yes" ? "confirmed they will attend" : "can't make it to"} <b>${esc(m.title)}</b>.</p>
        <p style="margin:0 0 12px;color:#5a6472">${esc(info.when)}</p>${note ? `<p style="margin:0 0 12px;padding:10px 12px;background:#f3f5f8;border-radius:8px">${esc(note)}</p>` : ""}
        ${r === "no" ? `<p style="margin:0">Open the meeting in the app to choose a new time; changing the time sends the guests an update.</p>` : ""}</div>`;
      await fetch(Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, subject: text.slice(0, 200), html }) }).catch(() => null);
    }
  }
  return json({ ...info, ok: true, response: r });
});
