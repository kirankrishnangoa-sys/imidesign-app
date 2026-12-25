// Meetings: a calendar of online meetings, office meetings and site visits with clients.
// Invitations go out by email with a calendar file (.ics); a reminder is emailed 30 minutes before (meeting-reminders function).
import { useState, useMemo } from "preact/hooks";
import { useStore, db, S, api, toast, isManager } from "../lib/store.js";
import { iso, pad, todayIso, byName } from "../lib/format.js";
import { messageHtml } from "../lib/email.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Chip, ConfirmButton, Check, Stat, Seg, Empty, cx } from "../components/ui.jsx";

export const KIND = { online: ["Online", "accent"], office: ["At our office", "good"], site: ["Site visit", "warn"], block: ["Blocked time", ""] };
const KIND_LONG = { online: "Online meeting", office: "Meeting at our office", site: "Site visit", block: "Blocked time" };
const DUR = [[15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 hour"], [90, "1½ hours"], [120, "2 hours"], [180, "3 hours"]];
const REMIND = [[0, "No reminder"], [15, "15 minutes before"], [30, "30 minutes before"], [60, "1 hour before"], [120, "2 hours before"], [1440, "1 day before"]];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const startOf = m => new Date(m.starts_at);
const endOf = m => new Date(startOf(m).getTime() + (m.duration_min || 60) * 60000);
const hm = d => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
const dayLong = d => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const dayKey = d => iso(d);
const mapsUrl = a => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(a);
/** the address box can hold an address, a Google Maps link, or both: returns the address text and the best map link */
export const place = loc => { const t = String(loc || "").trim(); const url = (t.match(/https?:\/\/\S+/) || [])[0]; const address = t.replace(/https?:\/\/\S+/g, "").replace(/\s*\n\s*/g, ", ").replace(/^[,\s]+|[,\s]+$/g, ""); return { address, map: url || (address ? mapsUrl(address) : "") }; };
const officeAddress = s => [s.address, s.city, s.pincode].filter(Boolean).join(", ");

/* ---------- calendar file (.ics) so the meeting lands in Google Calendar, Outlook or the iPhone calendar ---------- */
const icsDate = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = s => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const fold = line => { const out = []; let l = line; while (l.length > 74) { out.push(l.slice(0, 74)); l = " " + l.slice(74); } out.push(l); return out.join("\r\n"); };
export function icsFor(m, s, cancel = false) {
  const org = s.email || "projects@imidesign.in";
  const where = m.kind === "online" ? (m.meeting_link || "Online") : (m.location || "");
  const desc = [m.notes, m.kind === "online" && m.meeting_link ? "Join: " + m.meeting_link : "", m.kind !== "online" && m.location ? "Map: " + place(m.location).map : ""].filter(Boolean).join("\n\n");
  const lines = ["BEGIN:VCALENDAR", "PRODID:-//IMI Design//Meetings//EN", "VERSION:2.0", "CALSCALE:GREGORIAN", `METHOD:${cancel ? "CANCEL" : "REQUEST"}`, "BEGIN:VEVENT",
    `UID:${m.id}@imidesign.in`, `SEQUENCE:${m.sequence || 0}`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(startOf(m))}`, `DTEND:${icsDate(endOf(m))}`,
    `SUMMARY:${icsText(m.title)}`, `DESCRIPTION:${icsText(desc)}`, `LOCATION:${icsText(where)}`, ...(m.kind === "online" && m.meeting_link ? [`URL:${m.meeting_link}`] : []),
    `ORGANIZER;CN=${icsText(s.name || "IMI Design")}:mailto:${org}`,
    ...(m.guests || []).filter(g => EMAIL.test(g.email || "")).map(g => `ATTENDEE;CN=${icsText(g.name || g.email)};ROLE=REQ-PARTICIPANT;RSVP=TRUE:mailto:${g.email}`),
    `STATUS:${cancel ? "CANCELLED" : "CONFIRMED"}`,
    ...(m.remind_min > 0 && !cancel ? ["BEGIN:VALARM", `TRIGGER:-PT${m.remind_min}M`, "ACTION:DISPLAY", "DESCRIPTION:Reminder", "END:VALARM"] : []),
    "END:VEVENT", "END:VCALENDAR"];
  return lines.map(fold).join("\r\n") + "\r\n";
}
const b64 = str => btoa(unescape(encodeURIComponent(str)));
const gcalUrl = m => `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(m.title)}&dates=${icsDate(startOf(m))}/${icsDate(endOf(m))}&details=${encodeURIComponent([m.notes, m.meeting_link].filter(Boolean).join("\n\n"))}&location=${encodeURIComponent(m.kind === "online" ? m.meeting_link || "" : m.location || "")}`;

/** email the invitation (or update / cancellation): one email per guest, with their own Confirm / Can't make it links, and a copy to the team */
export async function sendInvite(m, mode = "new") {
  const s = S.X.s;
  const site = String(s.website || "https://imidesign.in").replace(/\/+$/, "").replace(/^(?!https?:)/, "https://");
  const guests = (m.guests || []).filter((g, i, a) => EMAIL.test(g.email || "") && a.findIndex(x => x.email.toLowerCase() === g.email.toLowerCase()) === i);
  const team = [...new Set((m.member_ids || []).map(id => S.X.member[id]?.email).filter(e => e && EMAIL.test(e)).map(e => e.toLowerCase()))].filter(e => !guests.some(g => g.email.toLowerCase() === e));
  if (!guests.length && !team.length) throw new Error("Add at least one email address to send the invitation to.");
  const start = startOf(m), cancel = mode === "cancel", where = place(m.location);
  const subject = cancel ? `Cancelled: ${m.title}, ${dayLong(start)}` : `${mode === "update" ? "Updated: " : ""}${m.title}, ${start.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} at ${hm(start)}`;
  const intro = cancel ? `We have had to cancel ${m.title} on ${dayLong(start)} at ${hm(start)}. We'll be in touch to find another time.`
    : mode === "update" ? `The details of ${m.title} have changed. The new details are below.`
    : `We'd like to invite you to ${KIND_LONG[m.kind].toLowerCase()} with ${s.name || "IMI Design"}.`;
  const rows = cancel ? [] : [["When", `${dayLong(start)}, ${hm(start)} to ${hm(endOf(m))}`], ["Type", KIND_LONG[m.kind]],
    ...(m.kind === "online" && m.meeting_link ? [["Join", m.meeting_link]] : []), ...(m.kind !== "online" && where.address ? [["Where", where.address]] : []),
    ...(m.notes ? [["Agenda", m.notes]] : [])];
  const remind = m.remind_min > 0 ? ` We'll also send you a reminder ${m.remind_min >= 60 ? (m.remind_min >= 1440 ? "a day" : m.remind_min / 60 + " hour" + (m.remind_min > 60 ? "s" : "")) : m.remind_min + " minutes"} before.` : "";
  const button = cancel ? null : m.kind === "online" && m.meeting_link ? ["Join the meeting", m.meeting_link] : where.map ? ["Open in Google Maps", where.map] : ["Add to Google Calendar", gcalUrl(m)];
  const attachments = [{ filename: cancel ? "cancelled.ics" : "invite.ics", content: b64(icsFor(m, s, cancel)) }];
  const extras = (g) => {
    const reply = r => `${site}/meeting/?m=${encodeURIComponent(m.id)}&t=${encodeURIComponent(g?.token || "")}&r=${r}`;
    const rsvp = g?.token && !cancel ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 20px"><tr>
      <td style="padding-right:10px"><a href="${reply("yes")}" style="display:inline-block;background:#0e1a2b;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px">✓ Yes, I'll attend</a></td>
      <td><a href="${reply("no")}" style="display:inline-block;border:1px solid #c9d1db;color:#0e1a2b;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:14px">I can't make it</a></td></tr></table>` : "";
    const cal = cancel ? "" : `<p style="margin:0 0 18px;font-size:13px"><a href="${gcalUrl(m)}" style="color:#c0151b;font-weight:700">Add to Google Calendar</a></p>`;
    return rsvp + cal;
  };
  const html = (greet, g, askToConfirm) => messageHtml({ body: `${greet}\n\n${intro}${cancel ? "" : `\n\n${askToConfirm ? "Please confirm below whether you can attend. " : ""}The calendar invitation is attached: open it to add the meeting to your calendar.${remind}`}`, rows, button })
    .replace("</td></tr>\n<tr><td style=\"padding:18px 28px 24px", `${extras(g)}</td></tr>\n<tr><td style="padding:18px 28px 24px`);
  const sentTo = [];
  for (const g of guests) {
    const first = String(g.name || "").split(/\s+/)[0];
    await api.sendEmail({ to: [g.email], subject, html: html(first && !EMAIL.test(g.name) ? `Dear ${first},` : "Hello,", g, true), kind: "meeting", ref_id: m.id, attachments });
    sentTo.push(g.email);
  }
  if (team.length) { await api.sendEmail({ to: team, subject: guests.length ? `${cancel ? "" : "Copy: "}${subject}` : subject, html: html("Hello,", null, false), kind: "meeting", ref_id: m.id, attachments }); sentTo.push(...team); }
  return { to: sentTo, cc: [] };
}

/* ---------------------------------------------------------------- page */
export function Meetings() {
  const { data, X } = useStore();
  const [view, setView] = useState(() => (typeof innerWidth !== "undefined" && innerWidth < 700 ? "upcoming" : "month"));
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [edit, setEdit] = useState(null);
  const list = (data.meetings || []).slice().sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
  const now = new Date();
  const live = list.filter(m => m.status !== "cancelled" && m.kind !== "block");
  const today = live.filter(m => dayKey(startOf(m)) === todayIso());
  const weekEnd = new Date(now.getTime() + 7 * 864e5);
  const next = live.find(m => endOf(m) > now && m.status === "scheduled");
  const byDay = useMemo(() => { const o = {}; for (const m of list) (o[dayKey(startOf(m))] ||= []).push(m); return o; }, [list]);
  const m = isManager();
  const newOn = (dateIso, kind) => setEdit({ _date: dateIso || todayIso(), _kind: kind });
  const [feed, setFeed] = useState(false);
  return (
    <>
      <PageHead title="Meetings" sub="Online meetings, office meetings and site visits. Clients get an email invitation and a reminder before each one."
        actions={<>{m && <Button onClick={() => newOn(null, "block")}>Block time</Button>}<Button onClick={() => setFeed(true)}>Add to my phone calendar</Button>{m && <Button kind="primary" onClick={() => newOn()}>New meeting</Button>}</>} />
      <div class="stats">
        <Stat label="Today" value={today.length} sub={today.length ? today.map(x => `${hm(startOf(x))} ${x.title}`).slice(0, 2).join(" · ") : "Nothing scheduled"} />
        <Stat label="Next 7 days" value={live.filter(x => startOf(x) > now && startOf(x) < weekEnd).length} sub="Scheduled" />
        <Stat label="Next meeting" value={next ? hm(startOf(next)) : "—"} sub={next ? `${startOf(next).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })} · ${next.title}` : "None booked"} />
      </div>
      <div class="toolbar">
        <Seg label="View" value={view} onChange={setView} options={[["month", "Month"], ["upcoming", "Upcoming"], ["past", "Past"]]} />
        {view === "month" && <div class="row" style="gap:6px;margin-left:auto">
          <Button size="small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month">‹</Button>
          <b style="min-width:130px;text-align:center">{cursor.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b>
          <Button size="small" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month">›</Button>
          <Button size="small" kind="ghost" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>Today</Button>
        </div>}
      </div>
      {view === "month" ? <MonthGrid cursor={cursor} byDay={byDay} onDay={m ? newOn : null} onOpen={x => setEdit(x)} />
        : <MeetingList list={view === "upcoming" ? list.filter(x => endOf(x) >= now) : list.filter(x => endOf(x) < now).reverse()} X={X} onOpen={x => setEdit(x)} empty={view === "upcoming" ? "No upcoming meetings" : "No past meetings"} />}
      {edit && <MeetingModal meeting={edit.id ? edit : null} date={edit._date} kind={edit._kind} onClose={() => setEdit(null)} />}
      {feed && <FeedModal onClose={() => setFeed(false)} />}
    </>
  );
}

function MonthGrid({ cursor, byDay, onDay, onOpen }) {
  const first = new Date(cursor); const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const weeks = days[35].getMonth() !== cursor.getMonth() ? 5 : 6;
  const t = todayIso();
  return (
    <div class="cal" role="grid" aria-label="Meetings calendar">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <div class="cal-h" role="columnheader">{d}</div>)}
      {days.slice(0, weeks * 7).map(d => { const k = dayKey(d), items = byDay[k] || []; return (
        <div role="gridcell" class={cx("cal-d", d.getMonth() !== cursor.getMonth() && "out", k === t && "today")} onClick={() => onDay?.(k)}>
          <span class="cal-n">{d.getDate()}</span>
          {items.map(x => <button type="button" class={cx("cal-ev", "k-" + x.kind, x.status === "cancelled" && "x")} onClick={e => { e.stopPropagation(); onOpen(x); }} title={x.title}>
            <b>{hm(startOf(x)).replace(" ", "")}</b> {x.title}</button>)}
        </div>); })}
    </div>
  );
}

function MeetingList({ list, X, onOpen, empty }) {
  if (!list.length) return <Panel><Empty title={empty}>Use <b>New meeting</b> to book one.</Empty></Panel>;
  let last = "";
  return (
    <Panel flush>
      <div class="mt-list">{list.map(m => { const d = startOf(m), k = dayKey(d), head = k !== last; last = k; const c = X.client[m.client_id]; return (
        <>
          {head && <h3 class="mt-day">{dayLong(d)}</h3>}
          <button type="button" class={cx("mt-row", m.status === "cancelled" && "x")} onClick={() => onOpen(m)}>
            <span class="mt-time">{hm(d)}<small>{m.duration_min} min</small></span>
            <span class="mt-main"><b>{m.title}</b><small>{[c?.name, m.kind === "online" ? "Online" : place(m.location).address, replySummary(m)].filter(Boolean).join(" · ")}</small></span>
            <span><Chip tone={m.status === "cancelled" ? "bad" : KIND[m.kind][1]}>{m.status === "cancelled" ? "Cancelled" : m.status === "done" ? "Done" : KIND[m.kind][0]}</Chip></span>
          </button>
        </>); })}</div>
    </Panel>
  );
}

/* ---------------------------------------------------------------- create / edit */
function MeetingModal({ meeting, date, kind, onClose }) {
  const { data, X } = useStore();
  const s = X.s, me = S.me;
  const can = isManager();
  const st = meeting ? startOf(meeting) : null;
  const [f, setF] = useState(() => meeting ? {
    title: meeting.title, kind: meeting.kind, date: dayKey(st), time: `${pad(st.getHours())}:${pad(st.getMinutes())}`, duration_min: meeting.duration_min || 60,
    location: meeting.location || "", meeting_link: meeting.meeting_link || "", client_id: meeting.client_id || "", project_id: meeting.project_id || "",
    guests: (meeting.guests || []).map(g => ({ ...g })), member_ids: [...(meeting.member_ids || [])], notes: meeting.notes || "", remind_min: meeting.remind_min ?? 30, send: false
  } : { title: kind === "block" ? "" : "", kind: kind || "online", date: date || todayIso(), time: (date && date !== todayIso()) ? "11:00" : `${pad(Math.min(20, new Date().getHours() + 1))}:00`, duration_min: 60, location: "", meeting_link: "", client_id: "", project_id: "", guests: [],
        member_ids: me ? [me.id] : [], notes: "", remind_min: kind === "block" ? 0 : 30, send: kind !== "block" });
  const [extra, setExtra] = useState({ name: "", email: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const client = X.client[f.client_id];
  const contacts = client ? [...(client.email ? [{ name: client.contact_person || client.name, email: client.email }] : []), ...(X.contactsOf[client.id] || []).map(c => ({ name: c.name, email: c.email }))]
    .filter((c, i, a) => c.email && a.findIndex(x => x.email.toLowerCase() === c.email.toLowerCase()) === i) : [];
  const has = e => f.guests.some(g => g.email.toLowerCase() === e.toLowerCase());
  const toggleGuest = (c, on) => set("guests", on ? [...f.guests, { name: c.name, email: c.email }] : f.guests.filter(g => g.email.toLowerCase() !== c.email.toLowerCase()));
  const projects = data.projects.filter(p => !f.client_id || p.client_id === f.client_id).sort(byName);
  const setKind = k => setF(o => ({ ...o, kind: k, ...(k === "block" ? { send: false, remind_min: 0 } : o.kind === "block" ? { send: true, remind_min: 30 } : {}), location: k === "office" && !o.location ? officeAddress(s) : k === "site" && o.location === officeAddress(s) ? (X.project[o.project_id]?.location || "") : o.location }));
  const setProject = id => setF(o => ({ ...o, project_id: id, location: o.kind === "site" && !o.location ? (X.project[id]?.location || "") : o.location, title: o.title || (id ? `${X.project[id]?.name} · ${o.kind === "site" ? "Site visit" : "Meeting"}` : "") }));
  const addExtra = () => { const e = extra.email.trim(); if (!EMAIL.test(e)) return toast("Check the email address.", true); if (!has(e)) set("guests", [...f.guests, { name: extra.name.trim() || e, email: e }]); setExtra({ name: "", email: "" }); };

  const save = async (opts = {}) => {
    setErr("");
    if (!f.title.trim()) return setErr(f.kind === "block" ? "Say what the time is for, e.g. Drawing work or Travel to Margao." : "Give the meeting a title, e.g. Design review with the client.");
    if (!f.date || !f.time) return setErr("Choose the date and time.");
    const starts = new Date(`${f.date}T${f.time}`);
    if (Number.isNaN(starts.getTime())) return setErr("Check the date and time.");
    if (!meeting && starts < new Date()) return setErr("That time has already passed. Choose a later time.");
    if (f.kind === "online" && f.send && !f.meeting_link.trim()) return setErr("Paste the meeting link (Google Meet, Zoom or Teams) so guests can join.");
    if ((f.kind === "office" || f.kind === "site") && !f.location.trim()) return setErr("Add the address.");
    const changedTime = meeting && (starts.toISOString() !== new Date(meeting.starts_at).toISOString() || Number(f.duration_min) !== meeting.duration_min);
    const block = f.kind === "block";
    const row = { title: f.title.trim(), kind: f.kind, starts_at: starts.toISOString(), duration_min: Number(f.duration_min), location: f.kind === "online" ? null : f.location.trim() || null,
      meeting_link: f.kind === "online" ? f.meeting_link.trim() || null : null, client_id: block ? null : f.client_id || null, project_id: f.project_id || null, guests: block ? [] : f.guests.map(g => ({ ...g, token: g.token || guestToken(), ...(changedTime ? { response: null, note: null, responded_at: null } : {}) })), member_ids: f.member_ids,
      notes: f.notes.trim() || null, remind_min: Number(f.remind_min), status: opts.status || meeting?.status || "scheduled", updated_at: new Date().toISOString(),
      sequence: (meeting?.sequence || 0) + (meeting ? 1 : 0), ...(changedTime || !meeting ? { reminder_sent_at: null } : {}), ...(meeting ? {} : { created_by: me?.id || null }) };
    if (opts.status === "scheduled" && meeting?.status === "cancelled") row.reminder_sent_at = null;
    setBusy(true);
    const r = meeting ? await db.update("meetings", meeting.id, row, opts.quiet ? null : "Meeting saved") : await db.insert("meetings", row, f.send ? null : "Meeting saved");
    if (r && f.send && !block) {
      try { const sent = await sendInvite(r, meeting ? "update" : "new"); await db.update("meetings", r.id, { invite_sent_at: new Date().toISOString() }); toast(`Invitation sent to ${sent.to.concat(sent.cc).join(", ")}${api.mode === "demo" ? " (demo: not really sent)" : ""}`); }
      catch (e) { toast("Saved, but the invitation didn't go: " + e.message, true); }
    }
    if (r && !meeting && !block) for (const id of f.member_ids.filter(id => id !== me?.id)) db.quiet("notifications", { member_id: id, kind: "meeting", text: `New meeting: ${row.title}, ${starts.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} at ${hm(starts)}`, link: "#/meetings" });
    setBusy(false);
    if (r) onClose();
  };
  const cancelMeeting = async () => {
    setBusy(true);
    const r = await db.update("meetings", meeting.id, { status: "cancelled", sequence: (meeting.sequence || 0) + 1, updated_at: new Date().toISOString() }, "Meeting cancelled");
    if (r && (meeting.guests || []).length) { try { await sendInvite(r, "cancel"); toast("Cancellation emailed to the guests"); } catch (e) { toast("Cancelled, but the email didn't go: " + e.message, true); } }
    setBusy(false); if (r) onClose();
  };
  const past = meeting && endOf(meeting) < new Date();
  return (
    <Modal title={f.kind === "block" ? (meeting ? "Blocked time" : "Block time") : meeting ? (can ? "Edit meeting" : "Meeting") : "New meeting"} onClose={onClose} footer={can ? <>
      <div class="row">{meeting && meeting.status !== "cancelled" && !past && <ConfirmButton kind="ghost danger" onConfirm={cancelMeeting}>Cancel meeting</ConfirmButton>}
        {meeting && <ConfirmButton kind="ghost danger" onConfirm={async () => { if (await db.remove("meetings", meeting.id, "Meeting deleted")) onClose(); }}>Delete</ConfirmButton>}
        {meeting && past && meeting.status === "scheduled" && <Button kind="ghost" onClick={() => save({ status: "done" })}>Mark as done</Button>}
        {meeting?.status === "cancelled" && <Button kind="ghost" onClick={() => save({ status: "scheduled" })}>Reinstate</Button>}</div>
      <div class="row"><Button onClick={onClose}>Close</Button><Button kind="primary" disabled={busy} onClick={() => save()}>{busy ? "Saving…" : f.send ? (meeting ? "Save and send update" : "Save and send invitation") : "Save"}</Button></div></>
      : <><span /><Button onClick={onClose}>Close</Button></>}>
      {err && <p class="field-err">{err}</p>}
      {meeting?.status === "cancelled" && <p class="note">This meeting was cancelled.</p>}
      <fieldset disabled={!can} style="border:0;padding:0;margin:0">
      <div class="fields">
        <Field label="Title" id="mt-t" wide><Input id="mt-t" value={f.title} onValue={v => set("title", v)} placeholder={f.kind === "block" ? "e.g. Drawing work, Travel to Margao, Personal" : "e.g. Plumbing drawings review with the architect"} /></Field>
        <div class="field wide"><span class="label">Type</span><Seg label="Meeting type" value={f.kind} onChange={setKind} options={[["online", "Online"], ["office", "At our office"], ["site", "Site visit"], ["block", "Blocked time"]]} /></div>
        <Field label="Date" id="mt-d"><Input id="mt-d" type="date" value={f.date} onValue={v => set("date", v)} /></Field>
        <Field label="Start time" id="mt-h"><Input id="mt-h" type="time" step="300" value={f.time} onValue={v => set("time", v)} /></Field>
        <Field label="Duration" id="mt-du"><Select id="mt-du" value={f.duration_min} onValue={v => set("duration_min", Number(v))} options={DUR} /></Field>
        <Field label={f.kind === "block" ? "Reminder email to me" : "Reminder email"} id="mt-r" hint={f.kind === "block" ? "Usually not needed for blocked time" : "Sent to the guests and the team"}><Select id="mt-r" value={f.remind_min} onValue={v => set("remind_min", Number(v))} options={REMIND} /></Field>
        {f.kind === "block" ? <Field label="Where (optional)" id="mt-a" wide hint="Only you and the team see this."><Input id="mt-a" value={f.location} onValue={v => set("location", v)} placeholder="e.g. Office, Margao, Site in Verna" /></Field>
          : f.kind === "online"
          ? <Field label="Meeting link" id="mt-l" wide hint={<>Paste a Google Meet, Zoom or Teams link. <a href="https://meet.google.com/new" target="_blank" rel="noopener">Create a Google Meet link</a> (opens in a new tab; copy its address).</>}><Input id="mt-l" value={f.meeting_link} onValue={v => set("meeting_link", v)} placeholder="https://meet.google.com/abc-defg-hij" /></Field>
          : <Field label={f.kind === "office" ? "Office address" : "Site address"} id="mt-a" wide hint={<>Type the address, and paste the site's Google Maps link on a new line if you have one (in Google Maps: Share → Copy link). {f.location && <a href={place(f.location).map} target="_blank" rel="noopener">Check the map</a>}</>}><Textarea id="mt-a" rows={3} value={f.location} onValue={v => set("location", v)} placeholder={"House 214, Bairo Alto, Aldona, Goa\nhttps://maps.app.goo.gl/…"} /></Field>}
        {f.kind !== "block" && <Field label="Client" id="mt-c"><Select id="mt-c" value={f.client_id} onValue={v => setF(o => { const c = X.client[v]; const first = c ? (c.email ? { name: c.contact_person || c.name, email: c.email } : (X.contactsOf[v] || []).map(x => ({ name: x.name, email: x.email }))[0]) : null;
              const keep = o.guests.filter(g => !(X.client[o.client_id] && [X.client[o.client_id].email, ...(X.contactsOf[o.client_id] || []).map(x => x.email)].filter(Boolean).map(e => e.toLowerCase()).includes(g.email.toLowerCase())));
              return { ...o, client_id: v, project_id: "", guests: first && !keep.some(g => g.email.toLowerCase() === first.email.toLowerCase()) ? [...keep, first] : keep }; })} placeholder="No client" options={data.clients.slice().sort(byName).map(c => [c.id, c.name])} /></Field>}
        <Field label="Project" id="mt-p"><Select id="mt-p" value={f.project_id} onValue={setProject} placeholder="No project" options={projects.map(p => [p.id, [p.number, p.name].filter(Boolean).join(" · ")])} /></Field>
      </div>
      <div class="mt-people" style={f.kind === "block" ? "grid-template-columns:1fr" : ""}>
        {f.kind !== "block" && <div class="field"><span class="label">Guests (get the invitation and reminder)</span>
          {contacts.map(c => <Check id={"mt-g-" + c.email} checked={has(c.email)} onValue={v => toggleGuest(c, v)}>{c.name} <small class="muted">{c.email}</small> <Reply g={f.guests.find(g => g.email.toLowerCase() === c.email.toLowerCase())} /></Check>)}
          {f.guests.filter(g => !contacts.some(c => c.email.toLowerCase() === g.email.toLowerCase())).map(g => <Check id={"mt-g-" + g.email} checked onValue={() => toggleGuest(g, false)}>{g.name} <small class="muted">{g.email}</small> <Reply g={g} /></Check>)}
          {!contacts.length && !f.guests.length && <p class="hint">Choose a client to tick their contacts, or add an email below.</p>}
          <div style="display:grid;grid-template-columns:1fr 1.3fr auto;gap:6px;margin-top:6px">
            <Input aria-label="Guest name" value={extra.name} onValue={v => setExtra(o => ({ ...o, name: v }))} placeholder="Name" />
            <Input aria-label="Guest email" type="email" value={extra.email} onValue={v => setExtra(o => ({ ...o, email: v }))} placeholder="Email" onKeyDown={e => e.key === "Enter" && addExtra()} />
            <Button size="small" onClick={addExtra}>Add</Button></div>
        </div>}
        <div class="field"><span class="label">{f.kind === "block" ? "Whose time is blocked" : "From our team"}</span>
          {X.members.filter(x => x.active !== false).sort(byName).map(x => <Check id={"mt-m-" + x.id} checked={f.member_ids.includes(x.id)} onValue={v => set("member_ids", v ? [...f.member_ids, x.id] : f.member_ids.filter(i => i !== x.id))}>{x.name}</Check>)}
        </div>
      </div>
      <Field label={f.kind === "block" ? "Notes (only the team sees these)" : "Agenda or notes (shown in the invitation)"} id="mt-n"><Textarea id="mt-n" rows={3} value={f.notes} onValue={v => set("notes", v)} placeholder={f.kind === "block" ? "" : "e.g. Go through the fire NOC drawings and agree the pump room location."} /></Field>
      {meeting && meeting.kind !== "block" && meeting.status !== "cancelled" && <p class="hint" style="margin-top:10px"><a href={gcalUrl(meeting)} target="_blank" rel="noopener">Add this meeting to my Google Calendar now</a></p>}
      {can && f.kind !== "block" && <div style="margin-top:10px"><Check id="mt-send" checked={f.send} onValue={v => set("send", v)}>{meeting ? "Email the updated details to the guests" : "Email the invitation now"}</Check>
        {meeting?.invite_sent_at && <p class="hint">Invitation last sent {new Date(meeting.invite_sent_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.{meeting.reminder_sent_at ? " Reminder sent." : ""}</p>}</div>}
      </fieldset>
    </Modal>
  );
}

/* ---------------------------------------------------------------- private calendar link */
const newToken = () => { const b = new Uint8Array(24); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
function FeedModal({ onClose }) {
  const { data } = useStore();
  const me = S.me;
  const row = (data.calendar_feeds || []).find(r => r.member_id === me?.id);
  const [busy, setBusy] = useState(false);
  const base = String((window.PL_CONFIG || {}).supabaseUrl || "https://YOUR-PROJECT.supabase.co").replace(/\/+$/, "");
  const link = row ? `${base}/functions/v1/calendar-feed?t=${row.token}` : "";
  const create = async () => { setBusy(true); await db.insert("calendar_feeds", { member_id: me.id, token: newToken() }, "Your calendar link is ready"); setBusy(false); };
  const reset = async () => { setBusy(true); if (await db.remove("calendar_feeds", me.id)) await db.insert("calendar_feeds", { member_id: me.id, token: newToken() }, "New link made. The old link no longer works."); setBusy(false); };
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast("Link copied"); } catch { toast("Select the link and copy it.", true); } };
  return (
    <Modal title="Add your meetings to your phone calendar" onClose={onClose} footer={<><span /><Button onClick={onClose}>Done</Button></>}>
      <p>Your meetings and blocked time from the app appear in Google Calendar, the iPhone calendar or Outlook, next to your personal events. You add the link once; new meetings then show up automatically.</p>
      {!me ? <p class="note">Only team members have a calendar link.</p> : !row ? <div style="margin:14px 0"><Button kind="primary" disabled={busy} onClick={create}>Make my private calendar link</Button></div> : <>
        <div class="field" style="margin:14px 0"><span class="label">Your private link</span>
          <div style="display:grid;grid-template-columns:1fr auto;gap:8px"><Input readOnly value={link} onFocus={e => e.currentTarget.select()} aria-label="Calendar link" class="mono" /><Button onClick={copy}>Copy</Button></div>
          <span class="hint">Keep it private: anyone with this link can see your meeting times. {api.mode === "demo" && "(Demo: the link only works once the app is connected to Supabase.)"}</span></div>
        <h4 style="margin:14px 0 4px">Google Calendar (on a computer)</h4>
        <ol class="small" style="margin:0 0 10px 18px;line-height:1.6"><li>Open <a href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" rel="noopener">calendar.google.com → Other calendars → + → From URL</a>.</li><li>Paste the link and press <b>Add calendar</b>.</li><li>It appears on your phone's Google Calendar app too. Google refreshes it every few hours, so for an urgent meeting use <b>Add this meeting to my Google Calendar now</b> inside the meeting.</li></ol>
        <h4 style="margin:14px 0 4px">iPhone</h4>
        <ol class="small" style="margin:0 0 10px 18px;line-height:1.6"><li>Settings → Calendar → Accounts → Add Account → Other → <b>Add Subscribed Calendar</b>.</li><li>Paste the link, tap Next, then Save. The iPhone checks for changes about every hour.</li></ol>
        <h4 style="margin:14px 0 4px">Outlook</h4>
        <ol class="small" style="margin:0 0 10px 18px;line-height:1.6"><li>Add calendar → <b>Subscribe from web</b> → paste the link → Import.</li></ol>
        <p class="hint" style="margin-top:12px">Shared the link by mistake? <ConfirmButton kind="ghost danger" size="small" onConfirm={reset}>Make a new link</ConfirmButton></p>
      </>}
    </Modal>
  );
}

/* ---------------------------------------------------------------- guest replies (from the Confirm / Can't make it buttons) */
const guestToken = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, "0")).join(""); };
function Reply({ g }) {
  if (!g?.response) return null;
  return <Chip tone={g.response === "yes" ? "good" : "bad"} plain>{g.response === "yes" ? "Confirmed" : "Can't make it"}{g.note ? `: ${g.note}` : ""}</Chip>;
}
const replySummary = m => { const gs = (m.guests || []); if (!gs.length || m.kind === "block") return ""; const y = gs.filter(g => g.response === "yes").length, n = gs.filter(g => g.response === "no").length;
  return n ? `${n} can't make it` : y === gs.length ? "Confirmed" : y ? `${y} of ${gs.length} confirmed` : "Awaiting reply"; };
