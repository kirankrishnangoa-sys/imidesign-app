// WhatsApp messages to send today: drawings issued, site reports shared, invoices falling due or overdue,
// enquiry follow-ups (due, or quiet for 5 days) and Google review requests for completed projects.
// One tap opens WhatsApp with the message ready (app on a phone, WhatsApp Web on a computer); the tap is recorded so the item
// leaves the list. Recorded in email_log with kind "whatsapp".
import { useStore, db, S } from "../lib/store.js";
import { todayIso, addDaysIso, daysBetween, fmtDate, fmtDateShort, money2 } from "../lib/format.js";
import { Panel, cx } from "./ui.jsx";
import { waUrl, clientPhone, portalLink, firmName } from "./share.jsx";
import { waInvoiceText } from "../views/invoices.jsx";

const WA = "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z";

/** the messages due now, newest first */
export function whatsappQueue(data, X) {
  const ti = todayIso(), since = addDaysIso(ti, -14), s = X.s;
  const log = (data.email_log || []).filter(e => e.kind === "whatsapp" || e.kind === "whatsapp_skip");
  const doneFor = (id, days) => log.some(e => e.ref_id === id && (days == null || daysBetween(String(e.at).slice(0, 10), ti) < days));
  const who = c => c?.contact_person || c?.name || "";
  const first = n => String(n || "").replace(/^(ar\.?|er\.?|dr\.?|mr\.?|mrs\.?|ms\.?|shri\.?)\s+/i, "").split(/\s+/)[0] || "";
  const what = e => `${String(e.project_type || "project").toLowerCase()}${e.location ? " in " + e.location : ""}`;
  const out = [];
  for (const t of data.transmittals || []) {
    if (!t.shared_with_client || String(t.issue_date) < since || doneFor(t.id)) continue;
    const p = X.project[t.project_id], c = X.client[p?.client_id];
    out.push({ id: t.id, at: t.issue_date, kind: "Drawings issued", tone: "accent", p, c, href: "#/doc/transmittal/" + t.id,
      label: `${t.number}: ${(t.items || []).length} drawing${(t.items || []).length === 1 ? "" : "s"}, ${String(t.purpose || "").toLowerCase()}`,
      text: `Dear ${who(c)}, we have issued ${(t.items || []).length} drawing${(t.items || []).length === 1 ? "" : "s"} for ${p?.name} (${t.number}, ${String(t.purpose || "issue").toLowerCase()}). You can view and download them here: ${portalLink("/p/" + t.project_id)}\n\nThank you, ${firmName()}` });
  }
  for (const v of data.site_visits || []) {
    if (!v.shared_with_client || String(v.visit_date) < since || doneFor(v.id)) continue;
    const p = X.project[v.project_id], c = X.client[p?.client_id], open = (v.actions || []).filter(a => !a.done);
    out.push({ id: v.id, at: v.visit_date, kind: v.kind === "meeting" ? "Minutes shared" : "Site report shared", tone: "", p, c, href: "#/doc/visit/" + v.id,
      label: `${v.number}: ${v.summary || ""}`,
      text: `Dear ${who(c)}, our ${v.kind === "meeting" ? "minutes of meeting" : "site visit report"} ${v.number} for ${p?.name} (${fmtDate(v.visit_date)}): ${v.summary}.${open.length ? "\n\nOpen action points:\n" + open.map((a, i) => `${i + 1}. ${a.text}${a.owner ? ` (${a.owner})` : ""}`).join("\n") : ""}\n\nThe full report with photos: ${portalLink("/doc/visit/" + v.id)}\n\nThank you, ${firmName()}` });
  }
  for (const v of data.invoices || []) {
    const x = X.inv[v.id];
    if (v.status !== "issued" || !x || x.balance <= 0.5 || !v.due_date) continue;
    const late = daysBetween(v.due_date, ti);
    if (late < -3 || doneFor(v.id, 7)) continue;                  // due within 3 days, or overdue; again at most weekly
    const p = X.project[v.project_id], c = X.client[v.client_id];
    out.push({ id: v.id, at: v.due_date, kind: late > 0 ? `Overdue ${late} day${late === 1 ? "" : "s"}` : late === 0 ? "Due today" : `Due ${fmtDateShort(v.due_date)}`, tone: late > 0 ? "bad" : "warn", p, c,
      href: "#/invoices/" + v.id, label: `Invoice ${v.number}: ${money2(x.balance)}`, text: waInvoiceText(v, x, c, p, s, late), invoice: true, clientId: v.client_id });
  }
  // enquiries: follow-ups due, and leads that have gone quiet for 5 days
  const NUDGE = {
    new: e => `Hello ${first(e.name)}, thank you for contacting ${firmName()} about your ${what(e)}. If you can share the architectural drawings (PDF or DWG) and the location, we'll send you a fixed fee for the MEP and fire design within one working day.`,
    contacted: e => `Hello ${first(e.name)}, following up on your ${what(e)}. Have you had a chance to send the drawings? We're happy to look at them and suggest what the building needs before you decide anything.`,
    meeting: e => `Hello ${first(e.name)}, thank you for your time on your ${what(e)}. Is there anything else you need from us to move ahead? We can start the design as soon as you confirm.`,
    quoting: e => { const q = e.quotation_id && X.quotation?.[e.quotation_id]; return `Hello ${first(e.name)}, I wanted to check whether you had any questions on our quotation${q ? " " + q.number : ""} for your ${what(e)}. If the scope or fee needs adjusting, we're glad to discuss it.`; }
  };
  for (const e of data.enquiries || []) {
    if (!NUDGE[e.status] || !e.phone || doneFor(e.id, 3)) continue;
    const touched = [String(e.created_at || "").slice(0, 10), ...(e.log || []).map(l => String(l.at || "").slice(0, 10))].filter(Boolean).sort().pop() || ti;
    const quiet = daysBetween(touched, ti), due = e.next_follow_up && e.next_follow_up <= ti;
    if (!due && quiet < 5) continue;
    out.push({ id: e.id, at: due ? e.next_follow_up : touched, kind: due ? "Enquiry follow-up due" : `Enquiry quiet ${quiet} days`, tone: due ? "warn" : "", c: { name: e.name }, href: "#/enquiries",
      label: [e.project_type, e.location].filter(Boolean).join(" · ") || "Enquiry", text: NUDGE[e.status](e), phone: e.phone, enquiry: e,
      sent: () => db.update("enquiries", e.id, { status: e.status === "new" ? "contacted" : e.status, next_follow_up: addDaysIso(ti, 3), log: [...(e.log || []), { at: ti, by: S.me?.name || "", text: "WhatsApp follow-up sent" }] }) });
  }
  // Google review requests: projects completed in the last 60 days that haven't reviewed or been asked on WhatsApp
  const url = String(s.review_url || "").trim();
  for (const p of data.projects || []) {
    if (p.status !== "complete" || ["reviewed", "skipped"].includes(p.review_status) || doneFor(p.id)) continue;
    const doneOn = String(p.completed_at || p.updated_at || "").slice(0, 10);
    if (!doneOn || daysBetween(doneOn, ti) > 60) continue;
    const c = X.client[p.client_id];
    out.push({ id: p.id, at: doneOn, kind: "Ask for a Google review", tone: "good", p, c, href: url ? "#/projects/" + p.id : "#/settings",
      label: url ? `Project completed ${fmtDateShort(doneOn)}` : "Add your Google review link in Settings → Reminders & alerts first",
      text: `Dear ${who(c)}, thank you for choosing ${firmName()} for ${p.name}. If you were happy with our work, a short Google review would really help other builders and architects find us: ${url}\n\nIt takes a minute. Thank you!`, noSend: !url,
      sent: () => p.review_status ? null : db.update("projects", p.id, { review_status: "sent", review_sent_at: new Date().toISOString() }) });
  }
  return out.map(x => ({ ...x, phone: x.phone || clientPhone(x.clientId || x.p?.client_id) })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export function WhatsAppQueue() {
  const { data, X } = useStore();
  const list = whatsappQueue(data, X);
  if (!list.length) return null;
  const mark = (x, kind) => { if (kind === "whatsapp" && x.sent) x.sent(); return markLog(x, kind); };
  const markLog = (x, kind) => db.quiet("email_log", { to_addr: x.phone || "", subject: (kind === "whatsapp" ? "WhatsApp: " : "Skipped: ") + x.label, kind, ref_id: x.id, status: kind === "whatsapp" ? "opened in WhatsApp" : "skipped", sent_by: S.session?.user?.id || null, at: new Date().toISOString() });
  return (
    <Panel title="WhatsApp messages to send" flush class="wa-q" info="Clients often read WhatsApp before email. Due now: drawings issued and site reports shared in the last 14 days, invoices due within 3 days or overdue, enquiries whose follow-up is due or that have gone quiet for 5 days, and Google review requests for projects completed in the last 60 days. Tap Send to open WhatsApp with the message ready, then press send in WhatsApp. Skip removes an item without sending.">
      <ul class="list">{list.slice(0, 12).map(x => (
        <li><div class="list-a todo">
          <i class={cx("sev", x.tone)} />
          <a href={x.href} class="grow"><b>{x.c?.name || x.p?.name || "—"} · {x.kind}</b><small>{x.label}{x.p ? ` · ${x.p.name}` : ""}</small></a>
          <span class="wa-act">
            {x.noSend ? <a class="small" href="#/settings">Open Settings</a> : x.phone ? <a class="btn wa small" href={waUrl(x.phone, x.text)} target="_blank" rel="noopener noreferrer" onClick={() => mark(x, "whatsapp")}>
              <svg class="wa-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={WA} /></svg>Send</a>
              : <a class="small" href={x.c ? "#/clients/" + x.c.id : x.href}>Add a phone number</a>}
            <button type="button" class="link sm" onClick={() => mark(x, "whatsapp_skip")}>Skip</button>
          </span>
        </div></li>))}</ul>
      {list.length > 12 && <p class="small muted" style="padding:8px 16px">{list.length - 12} more after these.</p>}
    </Panel>
  );
}
