// IMI Design app · meeting-reminders
// Runs every 5 minutes (see supabase/meetings-cron.sql). For each scheduled meeting that starts within its
// reminder time (30 minutes by default), it emails the client guests and the team once, and adds an in-app alert
// for the team members on the meeting.
// Secrets: RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO (same as send-email) and CRON_SECRET.
// In the function's settings, turn "Verify JWT" off: it checks CRON_SECRET itself.
// Add ?dry=1 to see what would be sent without sending anything.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b, null, 1), { status, headers: { "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TZ = "Asia/Kolkata";
const when = (d: Date) => d.toLocaleString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
const time = (d: Date) => d.toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true });
const KIND: Record<string, string> = { online: "Online meeting", office: "Meeting at our office", site: "Site visit" };
const dayIST = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
/** "in about 30 minutes", "at 4:00 pm today", "tomorrow at 11:00 am" */
function soon(start: Date) {
  const mins = Math.max(1, Math.round((start.getTime() - Date.now()) / 60000));
  if (mins <= 90) return `in about ${mins} minutes`;
  if (dayIST(start) === dayIST(new Date())) return `at ${time(start)} today`;
  if (dayIST(start) === dayIST(new Date(Date.now() + 864e5))) return `tomorrow at ${time(start)}`;
  return `on ${when(start)}`;
}
const maps = (a: string) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
/** the address can hold a Google Maps link on its own line: use that link if present, otherwise search for the address */
const place = (loc: string) => { const t = String(loc || "").trim(); const url = (t.match(/https?:\/\/\S+/) || [])[0]; const address = t.replace(/https?:\/\/\S+/g, "").replace(/\s*\n\s*/g, ", ").replace(/^[,\s]+|[,\s]+$/g, ""); return { address, map: url || (address ? maps(address) : "") }; };

/** IMI Design branded email: navy header with the wordmark, white body, red button, firm footer (same as the app) */
function brandEmail(s: any, inner: string) {
  const words = String(s.name || "IMI Design").trim().toUpperCase().split(/\s+/);
  const mark = `<span style="color:#ffffff">${esc(words[0])}</span>${words.length > 1 ? ` <span style="color:#ef3b42">${esc(words.slice(1).join(" "))}</span>` : ""}`;
  const site = String(s.website || "imidesign.in").replace(/^https?:\/\//, "");
  const addr = [s.address, s.city, s.pincode].filter(Boolean).join(", ");
  const F = "Manrope,'Segoe UI',Helvetica,Arial,sans-serif";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#f3f5f8;font-family:${F};color:#0e1a2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:#0e1a2b;padding:22px 28px;border-bottom:3px solid #d71920"><div style="font-family:${F};font-size:22px;font-weight:800;letter-spacing:.5px;line-height:1">${mark}</div>${s.tagline ? `<div style="font-family:${F};font-size:12px;color:#a9b6c6;margin-top:7px">${esc(s.tagline)}</div>` : ""}</td></tr>
<tr><td style="padding:28px 28px 10px;font-family:${F};font-size:15px;line-height:1.6;color:#1b2330">${inner}</td></tr>
<tr><td style="padding:18px 28px 24px;background:#f8f9fb;border-top:1px solid #e2e6eb;font-family:${F}">
<p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#0e1a2b">${esc(s.legal_name || s.name || "IMI Design")}</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#5a6472">${esc(addr)}${s.phone ? `<br>${esc(s.phone)}` : ""}${s.email ? ` · <a href="mailto:${esc(s.email)}" style="color:#5a6472">${esc(s.email)}</a>` : ""} · <a href="https://${esc(site)}" style="color:#c0151b;font-weight:700;text-decoration:none">${esc(site)}</a></p>
</td></tr></table></td></tr></table></body></html>`;
}

function reminderHtml(s: any, m: any, greeting: string, extra: string) {
  const start = new Date(m.starts_at), end = new Date(start.getTime() + (m.duration_min || 60) * 60000);
  const rows: [string, string][] = [["When", `${when(start)} to ${time(end)}`], ["Type", KIND[m.kind] || "Meeting"]];
  if (m.kind === "online" && m.meeting_link) rows.push(["Join", m.meeting_link]);
  if (m.kind !== "online" && m.location && place(m.location).address) rows.push(["Where", place(m.location).address]);
  const table = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 20px;font-size:14px;border-top:2px solid #0e1a2b">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;color:#5a6472;border-bottom:1px solid #e2e6eb;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;text-align:right;font-weight:700;color:#0e1a2b;border-bottom:1px solid #e2e6eb;word-break:break-word">${esc(v)}</td></tr>`).join("")}</table>`;
  const btn = (label: string, href: string) => `<p style="margin:6px 0 24px"><a href="${esc(href)}" style="display:inline-block;background:#d71920;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:8px;font-weight:700;font-size:15px">${esc(label)}</a></p>`;
  const action = m.kind === "online" && m.meeting_link ? btn("Join the meeting", m.meeting_link) : m.location ? btn("Open in Google Maps", place(m.location).map) : "";
  return brandEmail(s, `<p style="margin:0 0 14px">${esc(greeting)}</p><p style="margin:0 0 14px">This is a reminder that <b>${esc(m.title)}</b> starts ${esc(soon(start))}.</p>${table}${action}${extra}`);
}

Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const given = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "") || req.headers.get("x-cron-secret") || "";
  if (!cronSecret || given !== cronSecret) return json({ error: "Not allowed." }, 401);
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy key */ }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const resendKey = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM"), replyTo = Deno.env.get("EMAIL_REPLY_TO") || undefined;
  if (!dry && (!resendKey || !from)) return json({ error: "Email isn't set up: add RESEND_API_KEY and EMAIL_FROM." }, 500);

  const now = Date.now();
  const { data: list, error } = await db.from("meetings").select("*").eq("status", "scheduled").is("reminder_sent_at", null)
    .gt("starts_at", new Date(now).toISOString()).lte("starts_at", new Date(now + 26 * 3600e3).toISOString());
  if (error) return json({ error: error.message }, 500);
  // due when we're inside the reminder window (with 2.5 minutes' slack, as this runs every 5 minutes)
  const due = (list || []).filter((m: any) => (m.remind_min ?? 30) > 0 && new Date(m.starts_at).getTime() - now <= ((m.remind_min ?? 30) + 2.5) * 60000);
  if (!due.length) return json({ ok: true, due: 0 });

  const { data: st } = await db.from("settings").select("data").eq("id", 1).maybeSingle();
  const s: any = st?.data || {};
  const app = String(s.app_url || "https://app.imidesign.in").replace(/\/+$/, "");
  const { data: members } = await db.from("members").select("id, name, email, active");
  const mem = Object.fromEntries((members || []).map((x: any) => [x.id, x]));

  const send = async (to: string[], subject: string, html: string, ref: string) => {
    if (dry) return { ok: true, dry: true, to, subject };
    let ok = false, err = "";
    try {
      const r = await fetch(Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to, reply_to: replyTo, subject, html }) });
      ok = r.ok; if (!ok) err = (await r.text()).slice(0, 400);
    } catch (e) { err = String(e); }
    await db.from("email_log").insert({ to_addr: to.join(", "), subject, kind: "meeting-reminder", ref_id: ref, status: ok ? "sent" : "failed", error: ok ? null : err });
    return { ok, to, subject, err };
  };

  const out: unknown[] = [];
  for (const m of due) {
    // claim the meeting first so two runs never send twice
    if (!dry) {
      const { data: claimed } = await db.from("meetings").update({ reminder_sent_at: new Date().toISOString() }).eq("id", m.id).is("reminder_sent_at", null).select("id");
      if (!claimed?.length) continue;
    }
    const start = new Date(m.starts_at);
    const s2 = soon(start);
    const subject = `Reminder: ${m.title} ${s2.startsWith("in about") ? `at ${time(start)}` : s2}`;
    // guests who said they can't make it don't get a reminder
    const guests = [...new Set((m.guests || []).filter((g: any) => g.response !== "no").map((g: any) => String(g.email || "").trim().toLowerCase()).filter((e: string) => EMAIL.test(e)))] as string[];
    if (guests.length) {
      const first = String((m.guests || [])[0]?.name || "").split(/\s+/)[0];
      out.push(await send(guests, subject, reminderHtml(s, m, first ? `Dear ${first},` : "Hello,", `<p style="margin:0 0 14px">If you need to change the time, reply to this email or call us on ${esc(s.phone || "+91 94057 07777")}.</p>`), m.id));
    }
    const team = (m.member_ids || []).map((id: string) => mem[id]).filter((x: any) => x && x.active !== false);
    const teamEmails = [...new Set(team.map((x: any) => String(x.email || "").toLowerCase()).filter((e: string) => EMAIL.test(e)))] as string[];
    if (teamEmails.length) out.push(await send(teamEmails, subject, reminderHtml(s, m, "Hello,", `<p style="margin:0 0 14px"><a href="${esc(app)}/#/meetings" style="color:#c0151b;font-weight:700">Open the meeting in the app</a></p>`), m.id));
    if (!dry && team.length) await db.from("notifications").insert(team.map((x: any) => ({ member_id: x.id, kind: "meeting", text: `${m.title} starts at ${time(start)}`, link: "#/meetings" })));
  }
  return json({ ok: true, due: due.length, sent: out });
});
