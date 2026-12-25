// Statutory approvals: TCP technical clearance, Panchayat / Municipal construction licence, conversion sanad, NOCs, occupancy.
import { useState } from "preact/hooks";
import { useStore, db, S, isClient } from "../lib/store.js";
import { fmtDate, fmtDateShort, todayIso, addDaysIso, money, num, daysBetween } from "../lib/format.js";
import { log as logActivity } from "../lib/workflow.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Check, Stat, Seg, cx } from "../components/ui.jsx";
import { UploadButton, uploadFile, FileLink } from "../components/files.jsx";
import { WhatsAppButton, clientPhone, portalLink } from "../components/share.jsx";

export const AP = { preparing: ["Preparing", ""], submitted: ["Submitted", "accent"], inspection: ["Inspection due", "warn"], query: ["Query raised", "warn"], approved: ["Approved", "good"], rejected: ["Rejected", "bad"] };
/** documents usually needed for a fire NOC; edit the list for each application (check the current list with the fire department) */
const FIRE_DOCS = {
  provisional: ["Application form and fee", "Building details: height, floors, use and built-up area", "Architectural plans showing exits, staircases and refuge areas", "Fire fighting layout drawings",
    "Fire alarm and detection drawings", "Fire water tank and pump room details", "Fire water demand calculation", "Copies of approved plans or ownership documents, as asked for"],
  final: ["Copy of the provisional fire NOC", "As-installed fire fighting and fire alarm drawings", "Installer's test and commissioning certificate", "Pump and system test reports",
    "Fire extinguisher schedule", "Site inspection by the fire officer"]
};
const isFire = a => /fire/i.test(String(a || ""));
const fireDocs = app => (/final/i.test(app) ? FIRE_DOCS.final : FIRE_DOCS.provisional).map(t => ({ text: t, done: false }));
const AUTHORITIES = ["Town & Country Planning Dept.", "Village Panchayat", "Municipal Council", "Corporation of the City of Panaji", "Collector (Conversion)", "Directorate of Health Services",
  "Goa Fire & Emergency Services", "Public Works Dept.", "Electricity Dept.", "Goa State Pollution Control Board", "Goa Coastal Zone Management Authority", "Forest Dept.", "Sewerage & Infrastructure Development Corp."];
const APPLICATIONS = ["Technical clearance", "Construction licence", "Conversion sanad", "Health NOC", "Fire NOC (provisional)", "Fire NOC (final)", "Water connection", "Power connection",
  "Consent to establish", "CRZ clearance", "Tree felling permission", "Revised plan approval", "Completion / occupancy certificate", "Renewal of construction licence"];
const ACTIVE = ["preparing", "submitted", "inspection", "query"];

export function ProjectApprovals({ p }) {
  const { data } = useStore();
  const client = isClient();
  const [edit, setEdit] = useState(null);
  const list = data.approvals.filter(a => a.project_id === p.id).sort((a, b) => ACTIVE.indexOf(b.status) - ACTIVE.indexOf(a.status) || String(a.submitted_on || "9").localeCompare(String(b.submitted_on || "9")));
  return (
    <>
      {!client && <div class="toolbar"><Button kind="primary" onClick={() => setEdit({})}>Add approval</Button><Button onClick={() => setEdit({ fire: true })}>Add fire NOC</Button>
        {list.length > 0 && <WhatsAppButton phone={clientPhone(p.client_id)} label="Send status on WhatsApp" text={statusText(p, list.filter(a => a.shared_with_client))} />}</div>}
      <Panel title="Approvals and NOCs" flush>
        {list.length ? <ApprovalTable list={list} onOpen={client ? null : setEdit} /> : <p class="note">{client ? "Approvals for your project will appear here as they're applied for." : "Track each government approval: when it was submitted, follow-ups, queries and the approval order."}</p>}
      </Panel>
      {edit && <ApprovalEditor p={p} approval={edit.id ? edit : null} fire={!!edit.fire} onClose={() => setEdit(null)} />}
    </>
  );
}

function statusText(p, list) {
  const lines = list.map(a => `• ${a.application} (${a.authority}): ${AP[a.status][0]}${a.status === "approved" && a.approved_on ? " on " + fmtDate(a.approved_on) : a.submitted_on && a.status !== "preparing" ? ", submitted " + fmtDate(a.submitted_on) : ""}`);
  return `Approvals update for ${p.name}:\n${lines.join("\n")}\n\nDetails: ${portalLink("/p/" + p.id + "?tab=approvals")}`;
}

function ApprovalTable({ list, onOpen, showProject }) {
  const { X } = useStore();
  const ti = todayIso();
  return (
    <Table>
      <thead><tr>{showProject && <th>Project</th>}<th>Application</th><th>Status</th><th>Submitted</th><th>{showProject ? "Follow up" : "Next step"}</th></tr></thead>
      <tbody>{list.map(a => (
        <tr class={onOpen ? "click" : ""} onClick={onOpen ? () => onOpen(a) : undefined}>
          {showProject && <td><a href={`#/projects/${a.project_id}?tab=approvals`} onClick={e => e.stopPropagation()}>{X.project[a.project_id]?.name}</a></td>}
          <td><b>{a.application}</b><br /><small>{a.authority}{a.reference_no ? ` · ${a.reference_no}` : ""}</small>{(a.checklist || []).length > 0 && ACTIVE.includes(a.status) && <><br /><small>Documents {a.checklist.filter(x => x.done).length} of {a.checklist.length} ready</small></>}
            {!onOpen && (a.file_ids || []).map(id => X.file[id] && <div><FileLink file={X.file[id]} /></div>)}</td>
          <td><Chip tone={AP[a.status][1]}>{AP[a.status][0]}</Chip></td>
          <td class="nowrap">{a.submitted_on ? fmtDateShort(a.submitted_on) : "—"}{a.submitted_on && ACTIVE.includes(a.status) && <><br /><small>{daysBetween(a.submitted_on, ti)} days</small></>}</td>
          <td class="nowrap">{a.status === "approved" ? <>{a.approved_on ? fmtDate(a.approved_on) : "Approved"}{a.valid_until && <><br /><small class={cx(a.valid_until < addDaysIso(ti, 60) && "neg")}>valid to {fmtDate(a.valid_until)}</small></>}</>
            : a.status === "inspection" && a.inspection_on ? <span class={cx(a.inspection_on <= ti && "neg")}>Inspection {fmtDateShort(a.inspection_on)}</span>
            : a.next_follow_up ? <span class={cx(a.next_follow_up <= ti && "neg")}>{a.next_follow_up === ti ? "Follow up today" : `Follow up ${fmtDateShort(a.next_follow_up)}`}</span> : a.expected_by ? `Expected ${fmtDateShort(a.expected_by)}` : "—"}</td>
        </tr>))}</tbody>
    </Table>
  );
}

function ApprovalEditor({ p, approval, fire, onClose }) {
  const { X } = useStore();
  const [f, setF] = useState(() => approval ? { ...approval, file_ids: [...(approval.file_ids || [])], log: [...(approval.log || [])] } : { authority: fire ? "Goa Fire & Emergency Services" : AUTHORITIES[0], application: fire ? "Fire NOC (provisional)" : APPLICATIONS[0], checklist: fire ? fireDocs("provisional") : [], inspection_on: "", reference_no: "", status: "preparing", submitted_on: "", next_follow_up: "", expected_by: "", approved_on: "", valid_until: "", fees: "", notes: "", log: [], file_ids: [], shared_with_client: true });
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => {
    const n = { ...o, [k]: v };
    if (k === "status" && v === "submitted" && !o.submitted_on) { n.submitted_on = todayIso(); n.next_follow_up = n.next_follow_up || addDaysIso(todayIso(), 14); }
    if (k === "status" && v === "approved" && !o.approved_on) { n.approved_on = todayIso(); n.next_follow_up = ""; }
    if (k === "inspection_on" && v) n.next_follow_up = v;
    if (k === "application" && isFire(v) && !(o.checklist || []).length) n.checklist = fireDocs(v);
    if (k === "application" && isFire(v) && /final/i.test(v) !== /final/i.test(o.application) && (o.checklist || []).every(x => !x.done)) n.checklist = fireDocs(v);
    return n;
  });
  const save = async (stay) => {
    if (!String(f.authority).trim() || !String(f.application).trim()) return setErr("Add the authority and what the application is for.");
    const d = v => v || null;
    const row = { project_id: p.id, authority: f.authority.trim(), application: f.application.trim(), reference_no: d(f.reference_no), status: f.status, submitted_on: d(f.submitted_on), next_follow_up: ACTIVE.includes(f.status) ? d(f.next_follow_up) : null,
      expected_by: d(f.expected_by), approved_on: f.status === "approved" ? d(f.approved_on) : null, valid_until: d(f.valid_until), fees: num(f.fees), notes: d(f.notes), log: f.log, file_ids: f.file_ids, shared_with_client: !!f.shared_with_client,
      checklist: (f.checklist || []).filter(x => String(x.text).trim()), inspection_on: f.status === "inspection" || f.inspection_on ? d(f.inspection_on) : null };
    const r = approval ? await db.update("approvals", approval.id, row, "Approval saved") : await db.insert("approvals", row, "Approval added");
    if (!r) return;
    if (approval && approval.status !== row.status) logActivity(p.id, p.client_id, "approval", `${row.application}: ${AP[row.status][0].toLowerCase()}`);
    for (const id of f.file_ids) { const fl = X.file[id]; if (fl && fl.shared_with_client !== row.shared_with_client) await db.update("files", id, { shared_with_client: row.shared_with_client }); }
    if (stay !== true) onClose();
  };
  const addNote = () => { if (!note.trim()) return; setF(o => ({ ...o, log: [...o.log, { at: todayIso(), by: S.me?.name || "", text: note.trim() }] })); setNote(""); };
  return (
    <Modal title={approval ? approval.application : "Add approval"} onClose={onClose} size="wide"
      footer={<>{approval ? <ConfirmButton onConfirm={async () => { if (await db.remove("approvals", approval.id, "Removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={() => save()}>Save</Button></div></>}>
      <datalist id="ap-auth">{AUTHORITIES.map(a => <option value={a} />)}</datalist>
      <datalist id="ap-app">{APPLICATIONS.map(a => <option value={a} />)}</datalist>
      <div class="fields">
        <Field label="Application" id="ap-a"><Input id="ap-a" list="ap-app" value={f.application} onValue={v => set("application", v)} /></Field>
        <Field label="Authority" id="ap-au"><Input id="ap-au" list="ap-auth" value={f.authority} onValue={v => set("authority", v)} /></Field>
        <Field label="Reference / inward no." id="ap-r"><Input id="ap-r" class="mono" value={f.reference_no} onValue={v => set("reference_no", v)} /></Field>
        <Field label="Status" id="ap-s"><Select id="ap-s" value={f.status} onValue={v => set("status", v)} options={Object.entries(AP).map(([k, [l]]) => [k, l])} /></Field>
        <Field label="Submitted on" id="ap-so"><Input id="ap-so" type="date" value={f.submitted_on} onValue={v => set("submitted_on", v)} /></Field>
        {f.status === "inspection" && <Field label="Inspection on" id="ap-in" hint="You'll get a reminder that morning"><Input id="ap-in" type="date" value={f.inspection_on || ""} onValue={v => set("inspection_on", v)} /></Field>}
        {ACTIVE.includes(f.status) && <Field label="Next follow-up" id="ap-fu" hint="You'll get a reminder that morning"><Input id="ap-fu" type="date" value={f.next_follow_up} onValue={v => set("next_follow_up", v)} /></Field>}
        {ACTIVE.includes(f.status) && <Field label="Expected by" id="ap-eb"><Input id="ap-eb" type="date" value={f.expected_by} onValue={v => set("expected_by", v)} /></Field>}
        {f.status === "approved" && <Field label="Approved on" id="ap-ao"><Input id="ap-ao" type="date" value={f.approved_on} onValue={v => set("approved_on", v)} /></Field>}
        <Field label="Valid until" id="ap-vu" hint="For licences that expire"><Input id="ap-vu" type="date" value={f.valid_until} onValue={v => set("valid_until", v)} /></Field>
        <Field label="Fees paid (₹)" id="ap-fe"><NumInput id="ap-fe" value={f.fees} onValue={v => set("fees", v)} /></Field>
        <Field label="Notes" id="ap-n" wide><Textarea id="ap-n" rows={2} value={f.notes} onValue={v => set("notes", v)} placeholder="Documents needed, who to meet, internal notes" /></Field>
      </div>
      {isFire(f.application) && !/final/i.test(f.application) && <div class="f1-cta"><div><b>Form I (initial NOC checklist)</b><p class="small muted">The Directorate's Form I, filled from this project's client, approvals, fire calculations and drawings, then saved here as a PDF.</p></div>
        {approval ? <a class="btn" href={`#/form1/${approval.id}`} onClick={async e => { e.preventDefault(); await save(true); location.hash = `#/form1/${approval.id}`; }}>{approval.form1?.file_id ? "Open Form I" : "Fill in Form I"}</a> : <span class="small muted">Save the application first</span>}</div>}
      {(isFire(f.application) || (f.checklist || []).length > 0) && <Checklist list={f.checklist || []} onChange={v => setF(o => ({ ...o, checklist: v }))} fire={isFire(f.application)} />}
      <div class="sub-h"><h3>Progress log</h3></div>
      {f.log.length ? <ul class="log-list">{f.log.slice().reverse().map(l => <li><span class="mono small">{fmtDateShort(l.at)}</span><span>{l.text}</span></li>)}</ul> : <p class="muted small">Record each visit, query and reply here.</p>}
      <div class="row add-note"><Input aria-label="Add to log" value={note} onValue={setNote} placeholder="e.g. Met the planning assistant; site inspection on Friday" onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addNote(); } }} /><Button size="small" onClick={addNote}>Add</Button></div>
      <div class="sub-h"><h3>Documents</h3><UploadButton label="Attach" multiple onFiles={async fs => { const ids = []; for (const file of fs) { const r = await uploadFile(file, { projectId: p.id, kind: "approval", shared: !!f.shared_with_client, folder: "approvals" }); if (r) ids.push(r.id); } setF(o => ({ ...o, file_ids: [...o.file_ids, ...ids] })); }} /></div>
      {f.file_ids.length ? <ul class="list">{f.file_ids.map(id => X.file[id] && <li class="list-row"><FileLink file={X.file[id]} /><button type="button" class="icon-btn" aria-label="Remove" onClick={() => setF(o => ({ ...o, file_ids: o.file_ids.filter(x => x !== id) }))}>×</button></li>)}</ul> : <p class="muted small">Applications, receipts and approval orders.</p>}
      <Check id="ap-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Show this approval and its documents to the client in the portal</Check>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

/** all approvals across projects */
export function Approvals() {
  const { data, X } = useStore();
  const [f, setF] = useState("active");
  const [edit, setEdit] = useState(null);
  const [pick, setPick] = useState(null);
  const ti = todayIso();
  const active = data.approvals.filter(a => ACTIVE.includes(a.status));
  const due = active.filter(a => a.next_follow_up && a.next_follow_up <= ti);
  const expiring = data.approvals.filter(a => a.status === "approved" && a.valid_until && a.valid_until <= addDaysIso(ti, 60));
  const list = (f === "active" ? active : f === "expiring" ? expiring : data.approvals)
    .slice().sort((a, b) => String(a.next_follow_up || a.valid_until || "9").localeCompare(String(b.next_follow_up || b.valid_until || "9")));
  return (
    <>
      <PageHead title="Approvals" sub="Government approvals and NOCs across all projects."
        actions={<><Button onClick={() => setPick({ fire: false })}>Add approval</Button><Button kind="primary" onClick={() => setPick({ fire: true })}>Add fire NOC</Button></>} />
      <div class="stats">
        <Stat label="In progress" value={active.length} sub={`${active.filter(a => a.status === "query").length} with a query`} />
        <Stat label="Follow up today" value={due.length} tone={due.length ? "neg" : ""} sub={due.length ? due.map(a => a.application).slice(0, 2).join(", ") : "Nothing due"} />
        <Stat label="Expiring in 60 days" value={expiring.length} sub="Licences to renew" />
        <Stat label="Fees paid" value={money(data.approvals.reduce((a, x) => a + num(x.fees), 0))} sub="All projects" />
      </div>
      <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["active", "In progress"], ["expiring", "Expiring"], ["all", "All"]]} /></div>
      <Panel flush>{list.length ? <ApprovalTable list={list} showProject onOpen={setEdit} /> : <p class="note">{f === "active" && data.approvals.length ? "Nothing in progress. Choose All to see approved and rejected applications." : "No approvals yet. Use Add fire NOC or Add approval, or the Approvals tab of a project."}</p>}</Panel>
      {edit && <ApprovalEditor p={X.project[edit.project_id]} approval={edit.id ? edit : null} fire={!!edit.fire} onClose={() => setEdit(null)} />}
      {pick && <PickProject fire={pick.fire} onClose={() => setPick(null)} onPick={pid => { setPick(null); setEdit({ project_id: pid, fire: pick.fire }); }} />}
    </>
  );
}

/** choose the project before adding an approval from the all-projects page */
function PickProject({ fire, onClose, onPick }) {
  const { data } = useStore();
  const projects = data.projects.filter(p => p.status !== "cancelled").slice().sort((a, b) => String(b.number || "").localeCompare(String(a.number || ""), undefined, { numeric: true }));
  const [pid, setPid] = useState(projects[0]?.id || "");
  return (
    <Modal title={fire ? "Add fire NOC" : "Add approval"} size="narrow" onClose={onClose}
      footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!pid} onClick={() => onPick(pid)}>Continue</Button></div></>}>
      {projects.length ? <Field label="Project" id="pk-p"><Select id="pk-p" value={pid} onValue={setPid} options={projects.map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
        : <p class="note">Add a project first: approvals belong to a project.</p>}
    </Modal>
  );
}

/** documents to collect for an application, ticked off as they're ready */
function Checklist({ list, onChange, fire }) {
  const [t, setT] = useState("");
  const done = list.filter(x => x.done).length;
  const addItem = () => { if (!t.trim()) return; onChange([...list, { text: t.trim(), done: false }]); setT(""); };
  return (
    <>
      <div class="sub-h"><h3>Documents checklist</h3><span class="small muted">{done} of {list.length} ready</span></div>
      <ul class="checklist">{list.map((x, i) => <li><Check id={"ck-" + i} checked={x.done} onValue={v => onChange(list.map((y, j) => j === i ? { ...y, done: v } : y))}>{x.text}</Check>
        <button type="button" class="icon-btn" aria-label={"Remove " + x.text} onClick={() => onChange(list.filter((_, j) => j !== i))}>×</button></li>)}</ul>
      <div class="row add-note"><Input aria-label="Add a document" value={t} onValue={setT} placeholder="Add a document" onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addItem(); } }} /><Button size="small" onClick={addItem}>Add</Button></div>
      {fire && <p class="hint">A typical list. Check the current requirements with the Directorate of Fire &amp; Emergency Services for each application.</p>}
    </>
  );
}
