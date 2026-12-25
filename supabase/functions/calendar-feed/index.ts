// IMI Design app · calendar-feed
// A private calendar link for each team member (Meetings → "Add to my phone calendar" in the app).
// Google Calendar, the iPhone calendar and Outlook subscribe to it and show the member's meetings and blocked time.
//   https://PROJECT_REF.supabase.co/functions/v1/calendar-feed?t=PRIVATE_TOKEN
// In the function's settings, turn "Verify JWT" off: calendars can't sign in, so the private token in the link is the key.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const KIND: Record<string, string> = { online: "Online meeting", office: "Meeting at the office", site: "Site visit", block: "Blocked" };
const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const txt = (s: unknown) => String(s ?? "").replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const fold = (line: string) => { const out: string[] = []; let l = line; while (l.length > 74) { out.push(l.slice(0, 74)); l = " " + l.slice(74); } out.push(l); return out.join("\r\n"); };
const maps = (a: string) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
/** the address can hold a Google Maps link on its own line: use that link if present, otherwise search for the address */
const place = (loc: string) => { const t = String(loc || "").trim(); const url = (t.match(/https?:\/\/\S+/) || [])[0]; const address = t.replace(/https?:\/\/\S+/g, "").replace(/\s*\n\s*/g, ", ").replace(/^[,\s]+|[,\s]+$/g, ""); return { address, map: url || (address ? maps(address) : "") }; };

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get("t") || "";
  if (!/^[A-Za-z0-9_-]{24,}$/.test(token)) return new Response("Not found", { status: 404 });
  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy key */ }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: feed } = await db.from("calendar_feeds").select("member_id").eq("token", token).maybeSingle();
  if (!feed) return new Response("Not found", { status: 404 });
  const { data: member } = await db.from("members").select("id, name, active").eq("id", feed.member_id).maybeSingle();
  if (!member || member.active === false) return new Response("Not found", { status: 404 });

  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data: rows } = await db.from("meetings").select("*").contains("member_ids", [member.id]).gte("starts_at", since).order("starts_at");
  const { data: clients } = await db.from("clients").select("id, name");
  const cname = Object.fromEntries((clients || []).map((c: any) => [c.id, c.name]));

  const ev = (rows || []).map((m: any) => {
    const start = new Date(m.starts_at), end = new Date(start.getTime() + (m.duration_min || 60) * 60000);
    const block = m.kind === "block";
    const where = m.kind === "online" ? (m.meeting_link || "Online") : (place(m.location).address || "");
    const guests = (m.guests || []).map((g: any) => (g.name || g.email) + (g.response === "yes" ? " (confirmed)" : g.response === "no" ? " (can't make it)" : "")).filter(Boolean).join(", ");
    const desc = [block ? "" : KIND[m.kind], cname[m.client_id] ? "Client: " + cname[m.client_id] : "", guests ? "With: " + guests : "", m.notes || "",
      m.kind === "online" && m.meeting_link ? "Join: " + m.meeting_link : "", m.kind !== "online" && !block && m.location ? "Map: " + place(m.location).map : ""].filter(Boolean).join("\n");
    return ["BEGIN:VEVENT", `UID:${m.id}@app.imidesign.in`, `SEQUENCE:${m.sequence || 0}`, `DTSTAMP:${icsDate(new Date(m.updated_at || m.created_at || Date.now()))}`,
      `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`, `SUMMARY:${txt(block ? "Blocked: " + m.title : m.title)}`, `DESCRIPTION:${txt(desc)}`,
      ...(where ? [`LOCATION:${txt(where)}`] : []), ...(m.kind === "online" && m.meeting_link ? [`URL:${m.meeting_link}`] : []),
      `STATUS:${m.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`, "TRANSP:OPAQUE", "END:VEVENT"];
  }).flat();

  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//IMI Design//App calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:${txt("IMI Design · " + member.name)}`, "X-WR-TIMEZONE:Asia/Kolkata", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H",
    ...ev, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="imi-design.ics"', "Cache-Control": "no-store" } });
});
