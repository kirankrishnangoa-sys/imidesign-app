// Enquiries: new leads from calls, Instagram, referrals and walk-ins, with follow-ups, until they become a client and a quotation.
import { useState } from "preact/hooks";
import { useStore, db, S, go } from "../lib/store.js";
import { fmtDate, fmtDateShort, todayIso, addDaysIso, pct, byName } from "../lib/format.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Stat, Seg, cx } from "../components/ui.jsx";
import { WhatsAppButton, firmName } from "../components/share.jsx";
import { PROJECT_TYPES } from "../lib/calc.js";

export const ENQ = { new: ["New", "accent"], contacted: ["Contacted", ""], meeting: ["Meeting / site visit", "warn"], quoting: ["Quotation sent", "accent"], won: ["Won", "good"], lost: ["Lost", "bad"] };
const SOURCES = ["Website: WhatsApp", "Website: form", "Website", "Google Maps", "Referral", "Architect / consultant", "Repeat client", "Instagram", "Facebook", "LinkedIn", "Justdial", "IndiaMART", "Walk-in", "Other"];
// the website adds "(Page: … · First page: … · Found you via: …)" to every WhatsApp message and form
export const parseCame = t => {
  const m = String(t || "").match(/Page:\s*([^·)\n]+?)\s*(?:·\s*First page:\s*([^·)\n]+?)\s*)?(?:·\s*Found you via:\s*([^)\n]+?))?\s*\)?\s*$/m);
  return m ? { page: m[1].trim(), first: (m[2] || m[1]).trim(), via: (m[3] || "").trim(), line: `Page: ${m[1].trim()}${m[2] ? " · First page: " + m[2].trim() : ""}${m[3] ? " · Found you via: " + m[3].trim() : ""}` } : null;
};
const TYPES = PROJECT_TYPES;
const OPEN = ["new", "contacted", "meeting", "quoting"];

export function Enquiries() {
  const { data, X } = useStore();
  const [f, setF] = useState("open");
  const [edit, setEdit] = useState(null);
  const ti = todayIso();
  const list = data.enquiries.filter(e => f === "all" || (f === "open" ? OPEN.includes(e.status) : e.status === f))
    .sort((a, b) => String(a.next_follow_up || "9999").localeCompare(String(b.next_follow_up || "9999")) || String(b.created_at).localeCompare(String(a.created_at)));
  const open = data.enquiries.filter(e => OPEN.includes(e.status));
  const due = open.filter(e => e.next_follow_up && e.next_follow_up <= ti);
  const fyStart = X.fy.startIso;
  const decided = data.enquiries.filter(e => ["won", "lost"].includes(e.status) && String(e.created_at || "").slice(0, 10) >= fyStart);
  const won = decided.filter(e => e.status === "won");
  const bySource = {};
  for (const e of data.enquiries) { const k = e.source || "Other"; (bySource[k] ||= { n: 0, won: 0 }).n++; if (e.status === "won") bySource[k].won++; }
  // website leads by the page they first landed on, and by what sent them there
  const byPage = {}, byVia = {};
  for (const e of data.enquiries) { const c = parseCame(e.came_from); if (!c) continue;
    (byPage[c.first] ||= { n: 0, won: 0, last: c.page }).n++; if (e.status === "won") byPage[c.first].won++;
    if (c.via) byVia[c.via] = (byVia[c.via] || 0) + 1; }
  const pages = Object.entries(byPage).sort((a, b) => b[1].n - a[1].n);
  return (
    <>
      <PageHead title="Enquiries" sub="Every new lead, followed up until it becomes a project." actions={<Button kind="primary" onClick={() => setEdit({})}>New enquiry</Button>} />
      <div class="stats">
        <Stat label="Open enquiries" value={open.length} sub={`${open.filter(e => e.status === "new").length} not yet contacted`} />
        <Stat label="Follow up today" value={due.length} tone={due.length ? "neg" : ""} sub={due.length ? due.map(e => e.name.split(" ")[0]).slice(0, 3).join(", ") : "Nothing due"} />
        <Stat label={`Won, ${X.fy.label}`} value={won.length} sub={`${pct(decided.length ? won.length / decided.length : null)} of decided`} />
        <Stat label="Best source" value={Object.entries(bySource).sort((a, b) => b[1].won - a[1].won || b[1].n - a[1].n)[0]?.[0] || "—"} sub="Most enquiries won" />
      </div>
      <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["open", "Open"], ["won", "Won"], ["lost", "Lost"], ["all", "All"]]} /></div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th>Enquiry</th><th>Source</th><th>Status</th><th>Follow up</th><th>With</th></tr></thead>
          <tbody>{list.map(e => (
            <tr class="click" onClick={() => setEdit(e)}>
              <td><b>{e.name}</b><br /><small>{[e.project_type, e.location, e.budget].filter(Boolean).join(" · ") || e.phone}</small></td>
              <td><small>{e.source || "—"}{parseCame(e.came_from) && <><br /><span class="muted">{parseCame(e.came_from).first}</span></>}</small></td>
              <td><Chip tone={ENQ[e.status][1]}>{ENQ[e.status][0]}</Chip></td>
              <td class={cx("nowrap", OPEN.includes(e.status) && e.next_follow_up && e.next_follow_up <= ti && "neg")}>{OPEN.includes(e.status) && e.next_follow_up ? (e.next_follow_up === ti ? "Today" : fmtDateShort(e.next_follow_up)) : "—"}</td>
              <td><small>{X.member[e.assigned_to]?.name.split(" ")[0] || "—"}</small></td>
            </tr>))}</tbody>
        </Table> : <p class="note">{f === "open" ? "No open enquiries. Add one when someone calls or messages about a project." : "Nothing here."}</p>}
      </Panel>
      {pages.length > 0 && <Panel title="Website leads by page" actions={<span class="small muted">{Object.entries(byVia).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(" · ")}</span>}>
        <Table><thead><tr><th>Page they landed on</th><th class="num">Enquiries</th><th class="num">Won</th></tr></thead>
          <tbody>{pages.map(([p, v]) => <tr><td>{p}</td><td class="num">{v.n}</td><td class="num">{v.won || "—"}</td></tr>)}</tbody></Table>
      </Panel>}
      {edit && <EnquiryEditor enquiry={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  );
}

function EnquiryEditor({ enquiry, onClose }) {
  const { data, X } = useStore();
  const [f, setF] = useState(() => enquiry ? { ...enquiry } : { name: "", phone: "", email: "", source: "Referral", project_type: "Residence", location: "", area: "", budget: "", brief: "", status: "new", next_follow_up: addDaysIso(todayIso(), 1), assigned_to: S.me?.id || "", log: [] });
  const [note, setNote] = useState("");
  const [convert, setConvert] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const row = () => ({ name: f.name.trim(), phone: f.phone || null, email: f.email || null, source: f.source || null, project_type: f.project_type || null, location: f.location || null, area: f.area || null, budget: f.budget || null, brief: f.brief || null, came_from: f.came_from || null,
    status: f.status, next_follow_up: OPEN.includes(f.status) ? (f.next_follow_up || null) : null, assigned_to: f.assigned_to || null, lost_reason: f.status === "lost" ? (f.lost_reason || null) : null, log: f.log || [] });
  const save = async (close = true) => {
    if (!f.name.trim()) { setErr("Add the person's or company's name."); return null; }
    const r = enquiry ? await db.update("enquiries", enquiry.id, row(), "Enquiry saved") : await db.insert("enquiries", row(), "Enquiry added");
    if (r && close) onClose();
    return r;
  };
  const addNote = async () => {
    if (!note.trim()) return;
    const log = [...(f.log || []), { at: todayIso(), by: S.me?.name || "", text: note.trim() }];
    setF(o => ({ ...o, log, status: o.status === "new" ? "contacted" : o.status })); setNote("");
    if (enquiry) await db.update("enquiries", enquiry.id, { log, status: f.status === "new" ? "contacted" : f.status });
  };
  const greeting = `Hello ${f.name.split(" ")[0] || ""}, thank you for getting in touch with ${firmName()} about your ${String(f.project_type || "project").toLowerCase()}${f.location ? " in " + f.location : ""}. `;
  return (
    <Modal title={enquiry ? enquiry.name : "New enquiry"} onClose={onClose} size="wide"
      footer={<>{enquiry ? <ConfirmButton onConfirm={async () => { if (await db.remove("enquiries", enquiry.id, "Enquiry deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={() => save()}>Save</Button></div></>}>
      {enquiry && <div class="row wrap enq-actions">
        {f.phone && <a class="btn small" href={"tel:" + f.phone.replace(/\s/g, "")}>Call</a>}
        {f.phone && <WhatsAppButton size="small" phone={f.phone} text={greeting} />}
        {f.email && <a class="btn small" href={`mailto:${f.email}`}>Email</a>}
        {!["won", "lost"].includes(f.status) && (f.client_id
          ? <Button size="small" kind="primary" onClick={() => { onClose(); go(`/quotations?new=${f.client_id}&enquiry=${enquiry.id}`); }}>Prepare quotation</Button>
          : <Button size="small" kind="primary" onClick={() => setConvert(true)}>Make client & quote</Button>)}
        {f.client_id && <a class="btn small ghost" href={"#/clients/" + f.client_id}>Client page</a>}
        {f.quotation_id && X.quotation[f.quotation_id] && <a class="btn small ghost" href={"#/quotations/" + f.quotation_id}>Quotation {X.quotation[f.quotation_id].number}</a>}
      </div>}
      <div class="fields">
        <Field label="Name" id="en-n"><Input id="en-n" value={f.name} onValue={v => set("name", v)} placeholder="Person or company" /></Field>
        <Field label="Phone" id="en-p"><Input id="en-p" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <Field label="Email" id="en-e"><Input id="en-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="Source" id="en-s"><Select id="en-s" value={f.source} onValue={v => set("source", v)} options={SOURCES} /></Field>
        <Field label="Project type" id="en-t"><Select id="en-t" value={f.project_type} onValue={v => set("project_type", v)} options={TYPES} /></Field>
        <Field label="Location" id="en-l"><Input id="en-l" value={f.location} onValue={v => set("location", v)} placeholder="e.g. Saligao" /></Field>
        <Field label="Area" id="en-a"><Input id="en-a" value={f.area} onValue={v => set("area", v)} placeholder="e.g. 2,800 sq ft" /></Field>
        <Field label="Budget" id="en-b"><Input id="en-b" value={f.budget} onValue={v => set("budget", v)} placeholder="e.g. ₹1.2 Cr" /></Field>
        <Field label="What they want" id="en-br" wide hint="Paste the WhatsApp message here: the website page it came from is picked up by itself"><Textarea id="en-br" rows={2} value={f.brief} onValue={v => {
          const c = parseCame(v);
          setF(o => c && !o.came_from ? { ...o, brief: v.replace(/\n*\(?Page:[^\n]*$/m, "").trim(), came_from: c.line, source: o.source === "Referral" || !o.source ? "Website: WhatsApp" : o.source } : { ...o, brief: v });
        }} /></Field>
        <Field label="Came from on the website" id="en-cf" wide hint="Page, first page and how they found the website"><Input id="en-cf" value={f.came_from || ""} onValue={v => set("came_from", v)} placeholder="e.g. Page: AC tonnage calculator · Found you via: Google search" /></Field>
        <Field label="Status" id="en-st"><Select id="en-st" value={f.status} onValue={v => set("status", v)} options={Object.entries(ENQ).map(([k, [l]]) => [k, l])} /></Field>
        {OPEN.includes(f.status) && <Field label="Next follow-up" id="en-fu" hint="You'll get a reminder that morning"><Input id="en-fu" type="date" value={f.next_follow_up} onValue={v => set("next_follow_up", v)} /></Field>}
        {f.status === "lost" && <Field label="Why we lost it" id="en-lr"><Input id="en-lr" value={f.lost_reason} onValue={v => set("lost_reason", v)} placeholder="e.g. Price, timing, went with design-and-install contractor" /></Field>}
        <Field label="Handled by" id="en-as"><Select id="en-as" value={f.assigned_to || ""} onValue={v => set("assigned_to", v)} placeholder="Anyone" options={X.members.filter(m => m.active !== false && ["admin", "manager"].includes(m.role)).map(m => [m.id, m.name])} /></Field>
      </div>
      <div class="sub-h"><h3>Follow-up notes</h3></div>
      {(f.log || []).length ? <ul class="log-list">{f.log.slice().reverse().map(l => <li><span class="mono small">{fmtDateShort(l.at)}</span><span>{l.text}{l.by && <small> · {l.by}</small>}</span></li>)}</ul> : <p class="muted small">No notes yet.</p>}
      <div class="row add-note"><Input aria-label="Add a note" value={note} onValue={setNote} placeholder="e.g. Called, meeting fixed for Saturday" onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addNote(); } }} /><Button size="small" onClick={addNote}>Add note</Button></div>
      {err && <p class="field-err">{err}</p>}
      {convert && <ConvertEnquiry enquiry={{ ...enquiry, ...f }} onDone={async cid => { setConvert(false); const r = await db.update("enquiries", enquiry.id, { ...row(), client_id: cid }); if (r) { onClose(); go(`/quotations?new=${cid}&enquiry=${enquiry.id}`); } }} onClose={() => setConvert(false)} />}
    </Modal>
  );
}

function ConvertEnquiry({ enquiry, onDone, onClose }) {
  const { data } = useStore();
  const match = data.clients.find(c => (enquiry.email && c.email && c.email.toLowerCase() === enquiry.email.toLowerCase()) || c.name.toLowerCase() === enquiry.name.toLowerCase());
  const [mode, setMode] = useState(match ? "existing" : "new");
  const [cid, setCid] = useState(match?.id || "");
  const [busy, setBusy] = useState(false);
  const go2 = async () => {
    if (mode === "existing") { if (cid) onDone(cid); return; }
    setBusy(true);
    const c = await db.insert("clients", { name: enquiry.name, client_type: "Individual", contact_person: enquiry.name, email: enquiry.email || null, phone: enquiry.phone || null, city: enquiry.location || null, state_code: S.X.s.state_code || "30", source: enquiry.source || null }, "Client added");
    if (c && enquiry.email) await db.insert("client_contacts", { client_id: c.id, name: enquiry.name, email: enquiry.email, phone: enquiry.phone || null, is_billing: true, portal_access: false });
    setBusy(false);
    if (c) onDone(c.id);
  };
  return (
    <Modal title="Make a client" onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy || (mode === "existing" && !cid)} onClick={go2}>Continue to quotation</Button></div></>}>
      <Seg label="Client" value={mode} onChange={setMode} options={[["new", "New client"], ["existing", "Existing client"]]} />
      {mode === "new" ? <p class="small">A client record is created for <b>{enquiry.name}</b>{enquiry.email ? <> with <b>{enquiry.email}</b> as the billing email</> : ""}. You can add the address and GSTIN on the client's page later.</p>
        : <Field label="Client" id="ce-c"><Select id="ce-c" value={cid} onValue={setCid} placeholder="Choose client" options={data.clients.slice().sort(byName).map(c => [c.id, c.name])} /></Field>}
    </Modal>
  );
}
