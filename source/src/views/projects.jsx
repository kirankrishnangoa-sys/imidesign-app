import { useState, useMemo, useEffect } from "preact/hooks";
import { useStore, isManager, isAdmin, db, go, toast, S } from "../lib/store.js";
import { money, moneyC, hrs, pct, fmtDate, fmtDateShort, num, todayIso, byNumberDesc, iso, addDays, parseDate, byName } from "../lib/format.js";
import { STATUS, PROJECT_TYPES } from "../lib/calc.js";
import { markAchieved, undoAchieved, overrideLock, clearOverride, raiseDue, invoiceChanges, createProject, suggestProjectNumber, log } from "../lib/workflow.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Chip, StatusChip, HealthChip, Burn, Stat, Empty, PageHead, Seg, Panel, Table, ConfirmButton, Dot, colorVar, InvChip, cx, Tabs, PhaseChip, MsChip, Check, Meter, Lock } from "../components/ui.jsx";
import { ActivityList } from "./clients.jsx";
import { ProjectTasks } from "./tasks.jsx";
import { ProjectDrawings } from "./drawings.jsx";
import { ProjectCalcs } from "./calcs.jsx";
import { ProjectRevisions } from "./revisions.jsx";
import { ProjectSite } from "./site.jsx";
import { ProjectCertificates } from "./certificates.jsx";
import { ProjectFiles } from "./files.jsx";
import { ProjectApprovals } from "./approvals.jsx";
import { ProjectPartners, ProjectContracts } from "./partners.jsx";
import { EmailDialog } from "../components/email.jsx";

export function Projects() {
  const { data, X } = useStore();
  const m = isManager();
  const [f, setF] = useState("active");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const rows = useMemo(() => data.projects.map(p => ({ p, s: X.projStats(p) })), [data, X]);
  const needs = r => r.s.currentFlow && ["to_invoice", "awaiting_payment", "locked"].includes(r.s.currentFlow.state) && r.p.status === "active";
  const list = rows
    .filter(r => f === "all" || (f === "action" ? needs(r) : (r.p.status || "active") === f))
    .filter(({ p }) => !q || `${p.number} ${p.name} ${X.client[p.client_id]?.name || ""} ${p.location || ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => byNumberDesc(a.p, b.p));
  const active = rows.filter(r => r.p.status === "active");
  const sum = k => active.reduce((a, r) => a + r.s[k], 0);
  return (
    <>
      <PageHead title="Projects" actions={m && <Button kind="primary" onClick={() => setEdit({})}>New project</Button>} />
      {!data.projects.length ? (
        <Empty title="No projects yet" action={m && <div class="row"><a class="btn primary" href="#/quotations">Start with a quotation</a><Button onClick={() => setEdit({})}>Create a project directly</Button></div>}>
          Projects are normally created from a confirmed quotation, with phases and payment milestones set up for you.
        </Empty>
      ) : (
        <>
          {m && <div class="stats">
            <Stat label="Active projects" value={active.length} sub={`${active.filter(needs).length} need action`} />
            <Stat label="Contract value" value={moneyC(sum("contract"))} sub="Active projects, all milestones" />
            <Stat label="Received" value={moneyC(sum("paidMs"))} sub={`${pct(sum("contract") ? sum("paidMs") / sum("contract") : null)} of contract value`} />
            <Stat label="Outstanding" value={moneyC(sum("balance"))} sub="Invoiced, not yet paid" />
          </div>}
          <div class="toolbar">
            <Seg label="Show" value={f} onChange={setF} options={[["active", "Active"], ["action", "Needs action"], ["hold", "On hold"], ["complete", "Complete"], ["all", "All"]]} />
            <Input class="search" type="search" placeholder="Search projects" aria-label="Search projects" value={q} onValue={setQ} />
          </div>
          {list.length ? <div class="plist">
            <div class="plist-head label"><span>No.</span><span>Project</span><span>Current phase</span><span>Fee spent · schedule</span><span class="r">Phases</span><span class="r">Status</span></div>
            {list.map(({ p, s }) => (
              <a class="prow" href={"#/projects/" + p.id}>
                <span class="pnum"><Dot color={p.color} />{p.number || "—"}</span>
                <span class="pname"><b>{p.name}</b><small>{X.client[p.client_id]?.name || p.location || "No client"}</small></span>
                <span class="pstat">{s.current ? <span class="cur"><b>{s.current.name}</b></span> : <span class="muted">All complete</span>}</span>
                <span class="pburn"><Burn spent={s.spent} fee={s.fee} el={s.el} /><small>{m ? `${moneyC(s.spent)} of ${moneyC(s.fee)}` : `${pct(s.fee ? s.spent / s.fee : null)} of fee`}{s.el != null ? ` · ${pct(s.el)} of schedule` : ""}</small></span>
                <span class="pinv mono"><small>Done</small>{s.done}/{s.total}</span>
                <span class="phealth">{p.status !== "active" ? <StatusChip status={p.status} /> : s.currentFlow ? <PhaseChip state={s.currentFlow.state} /> : <StatusChip status={p.status} />}</span>
              </a>))}
          </div> : <div class="panel"><p class="note">No projects here.</p></div>}
        </>
      )}
      {edit && <ProjectEditor project={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  );
}

export function ProjectDetail({ id }) {
  const { data, X, route } = useStore();
  const p = X.project[id];
  const qtab = route.query.get("tab");
  const [tab, setTab] = useState(qtab || "phases");
  useEffect(() => { if (qtab) setTab(qtab); }, [qtab, route]);
  const [edit, setEdit] = useState(false);
  const m = isManager();
  if (!p) return <Empty title="Project not found" action={<a class="btn" href="#/projects">All projects</a>}>It may have been deleted.</Empty>;
  const s = X.projStats(p), client = X.client[p.client_id];
  const q = data.quotations.find(x => x.id === p.quotation_id);
  const count = (t, k = "project_id") => (data[t] || []).filter(r => r[k] === p.id).length;
  const openTasks = data.tasks.filter(t => t.project_id === p.id && t.status !== "done").length;
  const openCR = (X.crsOf[p.id] || []).filter(c => c.status === "requested").length;
  const openApprovals = data.approvals.filter(a => a.project_id === p.id && ["preparing", "submitted", "query"].includes(a.status)).length;
  const openComments = data.drawing_comments.filter(c => !c.resolved && c.author_kind === "client" && X.drawing[c.drawing_id]?.project_id === p.id).length;
  const tabs = [["phases", "Phases & payments"], ["tasks", "Tasks", openTasks], ["drawings", "Drawings", openComments || count("drawings")], ["calcs", "Calculations", count("calc_sheets")], ["revisions", "Revisions", openCR], ["approvals", "Approvals", openApprovals], ["site", "Site & meetings", count("site_visits")], ["files", "Files"],
    ...(m ? [["partners", "Consultants"], ["contracts", "Tenders & bills"], ["invoices", "Invoices", count("invoices")]] : []), ["time", "Time"], ...(m ? [["certificate", "Certificate"]] : []), ["activity", "Activity"]];
  const burning = (X.phasesOf[p.id] || []).filter(f => !f.achieved_on).map(f => ({ f, st: X.phaseStats(f) })).filter(({ st }) => st.fee > 0 && st.spent >= st.fee * 0.8);
  return (
    <>
      <a class="back" href="#/projects">← All projects</a>
      <div class="tb">
        <div class="tb-cell tb-name">
          <div class="stack"><span class="label">Project {p.number}</span><h1>{p.name}</h1></div>
          {m && <div class="row"><Button size="small" onClick={() => setEdit(true)}>Edit details</Button></div>}
        </div>
        <div class="tb-cell"><span class="label">Client</span><span>{client ? <a href={"#/clients/" + client.id}>{client.name}</a> : "—"}</span></div>
        <div class="tb-cell"><span class="label">Location</span><span>{p.location || "—"}</span></div>
        <div class="tb-cell"><span class="label">Status</span><span><StatusChip status={p.status} /></span></div>
        <div class="tb-cell"><span class="label">Current phase</span><span>{s.current ? <>{s.current.name} <PhaseChip state={s.currentFlow.state} /></> : "All complete"}</span></div>
        <div class="tb-cell"><span class="label">Type · area</span><span>{[p.project_type, p.built_up_area ? `${num(p.built_up_area).toLocaleString("en-IN")} ${p.area_unit || "sq ft"}` : ""].filter(Boolean).join(" · ") || "—"}</span></div>
        <div class="tb-cell"><span class="label">Order</span><span>{q ? <a href={`#/quotations/${q.id}?view=oc`}>{q.oc_number || q.number}</a> : "—"}</span></div>
        <div class="tb-cell"><span class="label">Lead</span><span>{X.member[p.manager_id]?.name || "—"}</span></div>
      </div>
      <div class="stats">
        <Stat label="Progress" value={`${s.done} of ${s.total}`} sub="Phases complete"><Meter value={s.total ? s.done / s.total : 0} tone="accent" /></Stat>
        {m && <Stat label="Contract value" value={moneyC(s.contract)} sub={`${moneyC(s.paidMs)} received`}><Meter value={s.contract ? s.paidMs / s.contract : 0} /></Stat>}
        <Stat label="Fee spent" value={m ? moneyC(s.spent) : pct(s.fee ? s.spent / s.fee : null)} sub={`${pct(s.fee ? s.spent / s.fee : null)} spent · ${pct(s.el)} of schedule`}><Burn spent={s.spent} fee={s.fee} el={s.el} /></Stat>
        {m && <Stat label="Outstanding" value={moneyC(s.balance)} tone={s.balance ? "" : ""} sub={s.balance ? "Awaiting payment" : "Nothing due"} />}
      </div>
      {burning.map(({ f, st }) => <p class={cx("callout", st.spent > st.fee ? "bad" : "warn")}><b>{f.name}</b> has used {pct(st.spent / st.fee)} of its fee in time{m ? ` (${moneyC(st.spent)} of ${moneyC(st.fee)})` : ""} with {pct(1 - (st.el ?? 0))} of its schedule left.{st.spent > st.fee ? " Consider a fee for extra work or a change request." : ""}</p>)}
      {m && p.status === "complete" && <ReviewBar p={p} />}
      <Tabs label="Project sections" value={tab} onChange={setTab} tabs={tabs} />
      {tab === "phases" && <PhasesView p={p} />}
      {tab === "approvals" && <ProjectApprovals p={p} />}
      {tab === "partners" && m && <ProjectPartners p={p} />}
      {tab === "contracts" && m && <ProjectContracts p={p} />}
      {tab === "tasks" && <ProjectTasks p={p} />}
      {tab === "drawings" && <ProjectDrawings p={p} />}
      {tab === "calcs" && <ProjectCalcs p={p} />}
      {tab === "revisions" && <ProjectRevisions p={p} />}
      {tab === "site" && <ProjectSite p={p} />}
      {tab === "files" && <ProjectFiles p={p} />}
      {tab === "invoices" && m && <ProjectInvoices p={p} />}
      {tab === "time" && <ProjectTime p={p} />}
      {tab === "certificate" && m && <ProjectCertificates p={p} />}
      {tab === "activity" && <ActivityList items={data.activity.filter(a => a.project_id === p.id).sort((a, b) => String(b.at).localeCompare(String(a.at)))} />}
      {edit && <ProjectEditor project={p} onClose={() => setEdit(false)} />}
    </>
  );
}

/* ---------- phases, milestones and the payment gate ---------- */
function PhasesView({ p }) {
  const { data, X } = useStore();
  const m = isManager(), a = isAdmin();
  const [editPhases, setEditPhases] = useState(false);
  const [unlock, setUnlock] = useState(null);
  const [busy, setBusy] = useState(null);
  const phases = X.phasesOf[p.id] || [];
  const crs = X.unbilledCRs(p.id), crTotal = crs.reduce((t, c) => t + num(c.fee), 0);
  const due = X.dueMilestones(p.id);
  const complete = async f => { setBusy(f.id); const inv = await markAchieved(f); setBusy(null); if (inv) go("/invoices/" + inv); };
  return (
    <>
      {m && (due.length > 0 || crs.length > 0) && (
        <div class="callout row-between">
          <span>{due.length ? <><b>{due.length} payment milestone{due.length > 1 ? "s are" : " is"} due</b> but not yet invoiced: {due.map(x => `${X.phase[x.phase_id]?.name} (${x.name})`).join(", ")}.</> : null}
            {crs.length ? <> <b>{crs.length} chargeable change{crs.length > 1 ? "s" : ""}</b> ({money(crTotal)}) not yet invoiced{due.length ? "; they'll be added to that invoice" : ""}.</> : null}</span>
          <div class="row">{due.length > 0 && <Button kind="primary" size="small" onClick={async () => { const ids = await raiseDue(p.id); if (ids[0]) go("/invoices/" + ids[0]); }}>Draft invoice</Button>}
            {!due.length && crs.length > 0 && <Button kind="primary" size="small" onClick={async () => { const id = await invoiceChanges(p.id); if (id) go("/invoices/" + id); }}>Invoice changes</Button>}</div>
        </div>
      )}
      <Panel title="Phases" flush actions={m && <Button size="small" onClick={() => setEditPhases(true)}>Edit phases & milestones</Button>}>
        {!phases.length ? <p class="note">No phases yet. {m && <Button size="small" onClick={() => setEditPhases(true)}>Set up phases</Button>}</p> : (
          <ol class="phase-list">
            {phases.map((f, i) => {
              const fl = X.flow[f.id], st = X.phaseStats(f);
              const tasks = data.tasks.filter(t => t.phase_id === f.id), done = tasks.filter(t => t.status === "done").length;
              const used = X.revisionsUsed(f.id), dw = data.drawings.filter(d => d.phase_id === f.id).length;
              return (
                <li class={cx("phase", fl.state)}>
                  <div class="ph-rail"><span class="ph-dot">{fl.state === "closed" ? "✓" : fl.state === "locked" ? <Lock /> : i + 1}</span></div>
                  <div class="ph-body">
                    <div class="ph-top">
                      <div class="ph-title"><h3>{f.name}</h3><span class="muted small mono">{fmtDateShort(f.start_date)} – {fmtDate(f.end_date)}</span></div>
                      <div class="row">{fl.override && fl.state === "open" && <Chip tone="warn" plain>Unlocked by admin</Chip>}<PhaseChip state={fl.state} /></div>
                    </div>
                    {fl.state === "locked" && <p class="ph-reason"><Lock /> {fl.reason || "Waiting for the previous phase"}</p>}
                    {f.deliverables && <p class="small muted">{f.deliverables}</p>}
                    <div class="ph-meta">
                      {m && <span><small>Fee</small><b class="mono">{money(f.fee)}</b></span>}
                      <span><small>Hours</small><b class="mono">{hrs(st.hours)}</b></span>
                      <span class="ph-burn"><small>Fee spent</small><Burn spent={st.spent} fee={st.fee} el={st.el} /></span>
                      <span><small>Tasks</small><b class="mono">{done}/{tasks.length}</b></span>
                      <span><small>Revisions</small><b class={cx("mono", used > num(f.revisions_included) && "neg")}>{used}/{num(f.revisions_included)}</b></span>
                      <span><small>Drawings</small><b class="mono">{dw}</b></span>
                    </div>
                    {m && fl.ms.length > 0 && (
                      <ul class="ms-list">
                        {fl.ms.map(x => { const v = X.invoice[x.invoice_id]; return (
                          <li><span><b>{x.trigger === "start" ? "Before work" : "On completion"}:</b> {x.name}</span><span class="mono">{money(x.amount)}</span>
                            <span class="row nowrap"><MsChip state={x.state} />{v && v.status !== "cancelled" && <a class="small" href={"#/invoices/" + v.id}>{v.number}</a>}</span></li>); })}
                      </ul>
                    )}
                    {m && <div class="row ph-actions">
                      {fl.state === "open" && <Button kind="primary" size="small" disabled={busy === f.id} onClick={() => complete(f)}>{busy === f.id ? "Working…" : "Mark phase complete"}</Button>}
                      {fl.state === "to_invoice" && (fl.ms.find(x => x.state === "drafted") ? <a class="btn small primary" href={"#/invoices/" + fl.ms.find(x => x.state === "drafted").invoice_id}>Review and send invoice</a> : <Button kind="primary" size="small" onClick={async () => { const ids = await raiseDue(p.id); if (ids[0]) go("/invoices/" + ids[0]); }}>Draft invoice</Button>)}
                      {fl.state === "awaiting_payment" && (() => { const x = fl.ms.find(y => y.state === "awaiting"); return x ? <a class="btn small" href={"#/invoices/" + x.invoice_id}>Record payment</a> : null; })()}
                      {fl.state === "locked" && fl.ms.some(x => x.trigger === "start" && x.state === "drafted") && <a class="btn small primary" href={"#/invoices/" + fl.ms.find(x => x.trigger === "start" && x.state === "drafted").invoice_id}>Send advance invoice</a>}
                      {fl.state === "locked" && fl.ms.some(x => x.trigger === "start" && x.state === "awaiting") && <a class="btn small" href={"#/invoices/" + fl.ms.find(x => x.trigger === "start" && x.state === "awaiting").invoice_id}>Record advance payment</a>}
                      {fl.state === "locked" && a && <Button size="small" kind="ghost" onClick={() => setUnlock(f)}>Unlock anyway</Button>}
                      {fl.override && !f.achieved_on && a && <Button size="small" kind="ghost" onClick={() => clearOverride(f)}>Restore lock</Button>}
                      {f.achieved_on && fl.state !== "closed" && <ConfirmButton size="small" kind="ghost" onConfirm={() => undoAchieved(f)} confirmText="Tap again to reopen">Reopen phase</ConfirmButton>}
                      {f.achieved_on && <span class="small muted">Completed {fmtDate(f.achieved_on)}</span>}
                    </div>}
                    {!m && fl.state === "locked" && <p class="small muted">Time can't be logged on this phase until it opens.</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>
      {editPhases && <PhasesEditor p={p} onClose={() => setEditPhases(false)} />}
      {unlock && <UnlockModal phase={unlock} onClose={() => setUnlock(null)} />}
    </>
  );
}

function UnlockModal({ phase, onClose }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Unlock ${phase.name}`} onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!reason.trim()} onClick={async () => { await overrideLock(phase, reason.trim()); onClose(); }}>Unlock</Button></div></>}>
      <p>{S.X.flow[phase.id]?.reason}. Unlocking lets the team log time and issue drawings before payment. The reason is recorded in the project's activity.</p>
      <Field label="Reason" id="ul-r"><Textarea id="ul-r" rows={2} value={reason} onValue={setReason} placeholder="e.g. Client confirmed payment by phone; cheque in transit" /></Field>
    </Modal>
  );
}

/** edit phases and their payment milestones */
function PhasesEditor({ p, onClose }) {
  const { X } = useStore();
  const [rows, setRows] = useState(() => (X.phasesOf[p.id] || []).map(f => ({ ...f, ms: (X.milestonesOf[f.id] || []).map(m => ({ ...m, state: X.msState(m) })) })));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const setPh = (i, k, v) => setRows(a => a.map((x, j) => {
    if (j !== i) return x;
    const n = { ...x, [k]: v };
    // keep a single "on completion" milestone in step with the fee
    if (k === "fee") { const c = n.ms.filter(m => m.trigger === "complete"); if (c.length === 1 && c[0].state === "pending" && num(c[0].amount) === num(x.fee)) n.ms = n.ms.map(m => m === c[0] ? { ...m, amount: v } : m); }
    return n;
  }));
  const setMs = (i, k, key, v) => setRows(a => a.map((x, j) => j !== i ? x : { ...x, ms: x.ms.map((m, n) => n === k ? { ...m, [key]: v } : m) }));
  const addPhase = () => { const last = rows[rows.length - 1]; const st = last?.end_date ? addDays(parseDate(last.end_date), 1) : parseDate(todayIso()); setRows(a => [...a, { name: "", fee: "", start_date: iso(st), end_date: iso(addDays(st, 27)), revisions_included: num(X.s.revisions_included), deliverables: "", ms: [{ name: "On completion", amount: "", trigger: "complete", state: "pending" }] }]); };
  const move = (i, d) => setRows(a => { const b = a.slice(); const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  const total = rows.reduce((t, f) => t + f.ms.reduce((u, m) => u + num(m.amount), 0), 0);
  const save = async () => {
    setErr("");
    if (rows.some(f => !String(f.name || "").trim())) return setErr("Every phase needs a name.");
    if (rows.some(f => f.start_date && f.end_date && f.end_date < f.start_date)) return setErr("A phase ends before it starts. Check the dates.");
    if (rows.some(f => f.ms.some(m => !String(m.name || "").trim()))) return setErr("Every payment milestone needs a name.");
    setBusy(true);
    const ok = await db.batch(async api => {
      const keepPh = new Set(rows.filter(f => f.id).map(f => f.id));
      for (const old of (X.phasesOf[p.id] || [])) if (!keepPh.has(old.id)) await api.remove("phases", old.id);
      for (let i = 0; i < rows.length; i++) {
        const f = rows[i];
        const r = { project_id: p.id, name: f.name.trim(), fee: num(f.fee), start_date: f.start_date || null, end_date: f.end_date || null, sort: i, revisions_included: num(f.revisions_included), deliverables: f.deliverables || null };
        const phId = f.id ? (await api.update("phases", f.id, r), f.id) : (await api.insert("phases", r)).id;
        const keepMs = new Set(f.ms.filter(m => m.id).map(m => m.id));
        for (const old of (X.milestonesOf[f.id] || [])) if (!keepMs.has(old.id)) await api.remove("milestones", old.id);
        for (let k = 0; k < f.ms.length; k++) {
          const m = f.ms[k], mr = { project_id: p.id, phase_id: phId, name: m.name.trim(), amount: num(m.amount), trigger: m.trigger, sort: k };
          if (m.id) await api.update("milestones", m.id, mr); else await api.insert("milestones", mr);
        }
      }
      await api.insert("activity", { project_id: p.id, client_id: p.client_id, kind: "project", text: "Phases and payment milestones updated", actor: S.me?.name || "Team", at: new Date().toISOString() });
      return true;
    }, "Phases saved");
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title="Phases and payment milestones" onClose={onClose} size="wide"
      footer={<><span class="mono">Contract total {money(total)}</span><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></div></>}>
      <p class="hint">Phases run in order. A phase opens when every earlier phase is complete and paid, and its own "before work" milestones (such as an advance) are paid. "On completion" milestones are invoiced when you mark the phase complete.</p>
      {rows.map((f, i) => (
        <div class="ph-ed">
          <div class="ph-ed-h">
            <b>Phase {i + 1}</b>
            <div class="row"><button type="button" class="icon-btn sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button><button type="button" class="icon-btn sm" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>↓</button>
              {!f.ms.some(m => m.state !== "pending") && !f.achieved_on ? <button type="button" class="icon-btn" aria-label={`Remove ${f.name || "phase"}`} onClick={() => setRows(a => a.filter((_, j) => j !== i))}>×</button> : null}</div>
          </div>
          <div class="fields">
            <Field label="Name" id={`pe-n${i}`}><Input id={`pe-n${i}`} value={f.name} onValue={v => setPh(i, "name", v)} /></Field>
            <Field label="Phase fee" id={`pe-f${i}`} hint="Used for fee burn"><NumInput id={`pe-f${i}`} value={f.fee} onValue={v => setPh(i, "fee", v)} /></Field>
            <Field label="Start" id={`pe-s${i}`}><Input id={`pe-s${i}`} type="date" value={f.start_date || ""} onValue={v => setPh(i, "start_date", v)} /></Field>
            <Field label="End" id={`pe-e${i}`}><Input id={`pe-e${i}`} type="date" value={f.end_date || ""} onValue={v => setPh(i, "end_date", v)} /></Field>
            <Field label="Revisions included" id={`pe-r${i}`}><NumInput id={`pe-r${i}`} value={f.revisions_included} onValue={v => setPh(i, "revisions_included", v)} /></Field>
            <Field label="Deliverables" id={`pe-d${i}`} wide><Input id={`pe-d${i}`} value={f.deliverables} onValue={v => setPh(i, "deliverables", v)} /></Field>
          </div>
          <div class="ms-ed">
            <span class="label">Payment milestones</span>
            {f.ms.map((m, k) => (
              <div class="ms-ed-row">
                <Input aria-label="Milestone name" value={m.name} onValue={v => setMs(i, k, "name", v)} disabled={m.state !== "pending"} />
                <Select aria-label="When it's billed" value={m.trigger} onValue={v => setMs(i, k, "trigger", v)} options={[["start", "Before work starts"], ["complete", "On completion"]]} disabled={m.state !== "pending"} />
                <NumInput aria-label="Amount" value={m.amount} onValue={v => setMs(i, k, "amount", v)} disabled={m.state !== "pending"} />
                {m.state !== "pending" ? <MsChip state={m.state} /> : <button type="button" class="icon-btn" aria-label="Remove milestone" onClick={() => setRows(a => a.map((x, j) => j !== i ? x : { ...x, ms: x.ms.filter((_, n) => n !== k) }))}>×</button>}
              </div>
            ))}
            <div class="row">
              <Button size="small" kind="ghost" onClick={() => setRows(a => a.map((x, j) => j !== i ? x : { ...x, ms: [...x.ms, { name: "On completion", amount: "", trigger: "complete", state: "pending" }] }))}>+ Milestone</Button>
              {i === 0 && !f.ms.some(m => m.trigger === "start") && <Button size="small" kind="ghost" onClick={() => setRows(a => a.map((x, j) => j !== i ? x : { ...x, ms: [{ name: "Advance on order confirmation", amount: "", trigger: "start", state: "pending" }, ...x.ms] }))}>+ Advance</Button>}
            </div>
          </div>
        </div>
      ))}
      <div><Button size="small" kind="ghost" onClick={addPhase}>+ Add phase</Button></div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function ProjectInvoices({ p }) {
  const { data, X } = useStore();
  const invs = data.invoices.filter(v => v.project_id === p.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  return (
    <Panel title="Invoices" flush actions={<a class="btn small" href={`#/invoices?new=${p.id}`}>New invoice</a>}>
      {invs.length ? <Table><thead><tr><th>No.</th><th>For</th><th>Date</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead><tbody>
        {invs.map(v => <tr class="click" onClick={() => go("/invoices/" + v.id)}><td class="mono"><a href={"#/invoices/" + v.id}>{v.number}</a></td><td><small>{(v.lines || []).map(l => l.description).join("; ")}</small></td><td class="nowrap">{fmtDate(v.issue_date)}</td><td><InvChip state={X.inv[v.id]?.state} /></td><td class="num">{money(X.inv[v.id]?.total)}</td><td class="num">{X.inv[v.id]?.balance ? <b>{money(X.inv[v.id].balance)}</b> : "—"}</td></tr>)}
      </tbody></Table> : <p class="note">No invoices yet. They're drafted automatically as milestones become due.</p>}
    </Panel>
  );
}

function ProjectTime({ p }) {
  const { data, X } = useStore();
  const m = isManager();
  const entries = data.time_entries.filter(e => e.project_id === p.id);
  const people = Object.entries(entries.reduce((a, e) => { a[e.member_id] = (a[e.member_id] || 0) + num(e.hours); return a; }, {})).sort((a, b) => b[1] - a[1]);
  return (
    <div class="two">
      <Panel title="Hours by person" flush>
        {people.length ? <Table><thead><tr><th>Person</th><th class="num">Hours</th>{m && <th class="num">Value</th>}</tr></thead><tbody>
          {people.map(([mid, h]) => <tr><td>{X.member[mid]?.name || "Former team member"}</td><td class="num">{hrs(h)}</td>{m && <td class="num">{money(X.time.projMember[p.id + "|" + mid]?.value || 0)}</td>}</tr>)}
        </tbody></Table> : <p class="note">No hours logged yet.</p>}
      </Panel>
      <Panel title="Recent entries" flush actions={<a class="btn small" href="#/time">Timesheet</a>}>
        {entries.length ? <Table><thead><tr><th>Date</th><th>Person</th><th>Phase</th><th class="num">Hours</th></tr></thead><tbody>
          {entries.slice().sort((a, b) => b.work_date.localeCompare(a.work_date)).slice(0, 30).map(e => <tr><td class="nowrap">{fmtDateShort(e.work_date)}</td><td>{X.member[e.member_id]?.name || "—"}</td><td>{X.phase[e.phase_id]?.name || "—"}</td><td class="num">{hrs(e.hours)}</td></tr>)}
        </tbody></Table> : <p class="note">Nothing logged yet.</p>}
      </Panel>
    </div>
  );
}

/* ---------- project details ---------- */
export function ProjectEditor({ project, onClose }) {
  const { data, X } = useStore();
  const isNew = !project;
  const [f, setF] = useState(() => project ? { ...project } : { number: suggestProjectNumber(), name: "", client_id: "", status: "active", color: (data.projects.length % 6) + 1, location: "", project_type: "", built_up_area: "", area_unit: "sq ft", manager_id: S.me?.id || "", start_date: todayIso(), completion_date: "", notes: "" });
  const [tpl, setTpl] = useState(true); const [total, setTotal] = useState("");
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    setErr("");
    if (!f.name.trim()) return setErr("Give the project a name.");
    if (isNew && tpl && !(num(total) > 0)) return setErr("Enter the total fee to split into the standard stages, or untick that option.");
    setBusy(true);
    const row = { number: f.number?.trim() || null, name: f.name.trim(), client_id: f.client_id || null, status: f.status, color: num(f.color) || 1, location: f.location || null, project_type: f.project_type || null, built_up_area: f.built_up_area === "" || f.built_up_area == null ? null : num(f.built_up_area), area_unit: f.area_unit || "sq ft", manager_id: f.manager_id || null, start_date: f.start_date || null, completion_date: f.completion_date || null, notes: f.notes || null };
    if (f.status === "complete" && project?.status !== "complete") row.completed_at = new Date().toISOString();
    if (isNew) { const pid = await createProject(row, { totalFee: total, start: f.start_date, useTemplate: tpl }); setBusy(false); if (pid) { onClose(); go("/projects/" + pid); } return; }
    const r = await db.update("projects", project.id, row, "Project saved");
    if (r && row.status !== project.status) log(project.id, project.client_id, "project", `Status changed to ${STATUS[row.status][0]}`);
    setBusy(false);
    if (r) onClose();
  };
  const del = async () => { const ok = await db.remove("projects", project.id, "Project deleted"); if (ok) { onClose(); go("/projects"); } };
  return (
    <Modal title={isNew ? "New project" : "Edit project"} onClose={onClose}
      footer={<>{!isNew ? <ConfirmButton onConfirm={del} confirmText="Tap again: deletes everything in it">Delete project</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : isNew ? "Create project" : "Save"}</Button></div></>}>
      {isNew && <p class="hint">Tip: projects created from a confirmed quotation get their phases, milestones and advance invoice set up automatically.</p>}
      <div class="fields">
        <Field label="Project name" wide id="pe-name"><Input id="pe-name" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Project no." id="pe-no"><Input id="pe-no" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Client" id="pe-cl"><Select id="pe-cl" value={f.client_id || ""} onValue={v => set("client_id", v)} placeholder="Choose client" options={data.clients.slice().sort(byName).map(c => [c.id, c.name])} /></Field>
        <Field label="Status" id="pe-st"><Select id="pe-st" value={f.status} onValue={v => set("status", v)} options={Object.entries(STATUS).map(([k, [l]]) => [k, l])} /></Field>
        <Field label="Project lead" id="pe-lead"><Select id="pe-lead" value={f.manager_id || ""} onValue={v => set("manager_id", v)} placeholder="None" options={data.members.filter(x => x.active !== false).sort(byName).map(x => [x.id, x.name])} /></Field>
        <Field label="Location" id="pe-loc"><Input id="pe-loc" value={f.location} onValue={v => set("location", v)} /></Field>
        <Field label="Type" id="pe-type"><Input id="pe-type" value={f.project_type} onValue={v => set("project_type", v)} list="ptypes2" /></Field>
        <datalist id="ptypes2">{PROJECT_TYPES.map(x => <option value={x} />)}</datalist>
        <Field label="Built-up area" id="pe-area"><div class="input-group"><NumInput id="pe-area" value={f.built_up_area} onValue={v => set("built_up_area", v)} /><Select aria-label="Area unit" value={f.area_unit} onValue={v => set("area_unit", v)} options={["sq ft", "sq m"]} /></div></Field>
        <Field label="Start date" id="pe-sd"><Input id="pe-sd" type="date" value={f.start_date || ""} onValue={v => set("start_date", v)} /></Field>
        {!isNew && <Field label="Completion date" id="pe-cd" hint="Used on the completion certificate"><Input id="pe-cd" type="date" value={f.completion_date || ""} onValue={v => set("completion_date", v)} /></Field>}
        <Field label="Colour"><div class="swatches">{[1, 2, 3, 4, 5, 6].map(c => <button type="button" class="sw" style={{ background: colorVar(c) }} aria-label={`Colour ${c}`} aria-pressed={num(f.color) === c} onClick={() => set("color", c)} />)}</div></Field>
        <Field label="Notes" id="pe-notes" wide><Textarea id="pe-notes" rows={3} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {isNew && <div class="callout">
        <Check id="pe-tpl" checked={tpl} onValue={setTpl}>Set up phases from the standard stages</Check>
        {tpl && <Field label="Total fee" id="pe-tot" hint={X.s.stage_template.map(t => `${t.name} ${t.pct}%`).join(" · ")}><NumInput id="pe-tot" value={total} onValue={setTotal} /></Field>}
      </div>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

/** Google review request for a completed project: status, send now, or mark the outcome */
function ReviewBar({ p }) {
  const { X } = useStore();
  const [email, setEmail] = useState(false);
  const s = X.s, auto = s.automation || {}, url = String(s.review_url || "").trim();
  const c = X.client[p.client_id];
  const who = c?.contact_person || c?.name || "the client";
  const set = (patch, msg) => db.update("projects", p.id, patch, msg);
  const local = t => (t ? iso(new Date(t)) : null);
  const when = p.completed_at ? iso(addDays(parseDate(local(p.completed_at)), num(auto.review_delay_days))) : null;
  let text;
  if (p.review_status === "sent") text = <>Google review request emailed to {who} on {fmtDate(local(p.review_sent_at))}.{num(auto.review_reminder_days) > 0 && auto.reviews !== false ? ` One reminder follows after ${num(auto.review_reminder_days)} days.` : ""}</>;
  else if (p.review_status === "reminded") text = <>Review request and reminder sent to {who}. No more emails will be sent.</>;
  else if (p.review_status === "reviewed") text = <>{who} left a Google review.</>;
  else if (p.review_status === "skipped") text = <>Not asking {who} for a Google review.</>;
  else if (auto.reviews === false) text = <>Automatic review requests are off. You can send one to {who} now.</>;
  else if (!url) text = <>Add your Google review link in <a href="#/settings">Settings → Reminders &amp; alerts</a> to ask {who} for a review.</>;
  else text = <>A Google review request will be emailed to {who} {when && when > todayIso() ? `on ${fmtDate(when)}` : "with the next morning's emails"}.</>;
  return (
    <div class="callout review-bar row-between">
      <span><b>Google review</b> · {text}</span>
      <span class="row wrap">
        {url && !["reviewed"].includes(p.review_status) && <Button size="small" onClick={() => setEmail(true)}>{p.review_status === "sent" || p.review_status === "reminded" ? "Send again" : "Send request now"}</Button>}
        {p.review_status !== "reviewed" && <Button size="small" kind="ghost" onClick={() => set({ review_status: "reviewed" }, "Marked as reviewed")}>Client reviewed</Button>}
        {!p.review_status && <Button size="small" kind="ghost" onClick={() => set({ review_status: "skipped" }, "Won't ask for a review")}>Don't ask</Button>}
        {(p.review_status === "skipped" || p.review_status === "reviewed") && <Button size="small" kind="ghost" onClick={() => set({ review_status: p.review_sent_at ? "sent" : null }, "Undone")}>Undo</Button>}
      </span>
      {email && <EmailDialog title="Ask for a Google review" clientId={p.client_id} template="review" kind="review" refId={p.id} vars={{ client: who, project: p.name, firm: s.name || "IMI Design" }}
        button={["Write a Google review", url]} sendLabel="Send request"
        onSent={() => set(p.review_status === "sent" ? { review_status: "reminded", review_reminded_at: new Date().toISOString() } : { review_status: "sent", review_sent_at: new Date().toISOString() })} onClose={() => setEmail(false)} />}
    </div>
  );
}
