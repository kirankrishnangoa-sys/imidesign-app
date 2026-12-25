import { useState, useEffect } from "preact/hooks";
import { useStore, db, S, isManager, isClient, api, toast, loadData } from "../lib/store.js";
import { money, fmtDate, fmtDateShort, todayIso, num } from "../lib/format.js";
import { nextLocal } from "../lib/calc.js";
import { log, invoiceChanges } from "../lib/workflow.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Panel, Table, Chip, ConfirmButton, Check, cx } from "../components/ui.jsx";
import { uploadFile } from "../components/files.jsx";

export const CRS = { requested: ["Awaiting decision", "warn"], approved: ["Approved", "accent"], in_progress: ["In progress", "accent"], done: ["Done", "good"], rejected: ["Not taken up", ""] };
const RS = { draft: ["Draft", ""], presented: ["Awaiting client", "warn"], approved: ["Approved", "good"], rework: ["Rework requested", "bad"] };

export function ProjectRevisions({ p }) {
  const { data, X } = useStore();
  const m = isManager(), client = isClient();
  const [cr, setCr] = useState(null);
  const [round, setRound] = useState(null);
  const [decide, setDecide] = useState(null);
  const phases = X.phasesOf[p.id] || [];
  const crs = (X.crsOf[p.id] || []).slice().sort((a, b) => String(b.number).localeCompare(String(a.number), undefined, { numeric: true }));
  const rounds = data.design_rounds.filter(r => r.project_id === p.id).sort((a, b) => b.round - a.round);
  const unbilled = X.unbilledCRs(p.id);
  return (
    <>
      <Panel title="Change requests" flush actions={<Button size="small" kind={client ? "primary" : ""} onClick={() => setCr({})}>{client ? "Request a change" : "New change request"}</Button>}>
        {!client && phases.length > 0 && <div class="allow">
          {phases.map(f => { const used = X.revisionsUsed(f.id), inc = num(f.revisions_included); return <span class={cx("allow-chip", used > inc && "over")}><b>{f.name}</b> {used} of {inc} free revisions used</span>; })}
        </div>}
        {m && unbilled.length > 0 && <div class="callout row-between"><span><b>{unbilled.length} chargeable change{unbilled.length > 1 ? "s" : ""}</b> ({money(unbilled.reduce((a, c) => a + num(c.fee), 0))}) not yet invoiced. They're added to the next stage invoice automatically.</span><Button size="small" onClick={async () => { const id = await invoiceChanges(p.id); if (id) location.hash = "#/invoices/" + id; }}>Invoice now</Button></div>}
        {crs.length ? <ul class="cr-list">{crs.map(c => { const inv = X.invoice[c.invoice_id]; const Tag = client ? "div" : "button"; return (
          <li><Tag type={client ? undefined : "button"} class={cx("cr-item", client && "static")} onClick={client ? undefined : () => setCr(c)}>
            <span class="num-c">{c.number}</span>
            <span class="cr-main"><b>{c.title}</b>{c.description && <small>{c.description}</small>}<small>{[X.phase[c.phase_id]?.name, c.requested_by || (c.source === "client" ? "Client" : "Team"), fmtDateShort(c.requested_on)].filter(Boolean).join(" · ")}</small></span>
            <span class="cr-side"><Chip tone={CRS[c.status][1]}>{CRS[c.status][0]}</Chip>{!client && (c.chargeable ? <small class="mono">{money(c.fee)} · {inv && inv.status !== "cancelled" ? inv.number : "not invoiced"}</small> : <small>Within free revisions</small>)}</span>
          </Tag></li>); })}</ul> : <p class="note">{client ? "Need something changed? Request it here and we'll get back to you." : "No change requests yet. Log every client revision here to keep track of free revisions and chargeable extras."}</p>}
      </Panel>

      <Panel title="Design options" flush actions={!client && <Button size="small" onClick={() => setRound({})}>Present options</Button>}>
        {rounds.length ? <div class="rounds">{rounds.map(r => (
          <article class="round">
            <div class="round-h"><div><span class="label">Round {r.round} · {X.phase[r.phase_id]?.name || ""}</span><h3>{r.title}</h3><small>{r.presented_on ? `Presented ${fmtDate(r.presented_on)}` : "Not yet presented"}</small></div>
              <div class="row"><Chip tone={RS[r.status][1]}>{RS[r.status][0]}</Chip>{!client && <Button size="small" kind="ghost" onClick={() => setRound(r)}>Edit</Button>}</div></div>
            <div class="options">{(r.options || []).map(o => (
              <div class={cx("option", r.approved_option === o.key && "chosen")}>
                {o.file_id && <OptionImage fileId={o.file_id} alt={o.title} />}
                <b><span class="opt-key">{o.key}</span> {o.title}</b>
                {o.note && <p class="small">{o.note}</p>}
                {r.approved_option === o.key && <Chip tone="good">Approved</Chip>}
                {r.status === "presented" && (client ? <Button size="small" kind="primary" onClick={() => setDecide({ r, o, approve: true })}>Approve {o.key}</Button> : <Button size="small" kind="ghost" onClick={() => setDecide({ r, o, approve: true })}>Record approval</Button>)}
              </div>))}</div>
            {r.client_comment && <p class="small"><b>Client:</b> {r.client_comment}{r.decided_by ? ` (${r.decided_by})` : ""}</p>}
            {r.status === "presented" && <Button size="small" kind="ghost" onClick={() => setDecide({ r, approve: false })}>{client ? "None of these: request changes" : "Record rework request"}</Button>}
          </article>))}</div>
          : <p class="note">{client ? "Design options will appear here for your approval." : "No design rounds yet. Present options to the client and record which one they approve."}</p>}
      </Panel>
      {cr && (client ? <ClientCR p={p} onClose={() => setCr(null)} /> : <CREditor p={p} cr={cr.id ? cr : null} onClose={() => setCr(null)} />)}
      {round && <RoundEditor p={p} round={round.id ? round : null} onClose={() => setRound(null)} />}
      {decide && <DecideModal {...decide} client={client} onClose={() => setDecide(null)} />}
    </>
  );
}

function OptionImage({ fileId, alt }) {
  const { X } = useStore();
  const [url, setUrl] = useState(null);
  useEffect(() => { const f = X.file[fileId]; if (f) api.fileUrl(f.path).then(setUrl).catch(() => {}); }, [fileId]);
  return url ? <img class="opt-img" src={url} alt={alt || "Design option"} loading="lazy" /> : <div class="opt-img ph" />;
}

function CREditor({ p, cr, onClose }) {
  const { X } = useStore();
  const m = isManager();
  const phases = X.phasesOf[p.id] || [];
  const cur = phases.find(f => X.flow[f.id]?.state === "open") || phases.find(f => !f.achieved_on) || phases[phases.length - 1];
  const used = ph => X.revisionsUsed(ph) - (cr && cr.phase_id === ph && cr.status !== "rejected" ? 1 : 0);
  const over = ph => ph && used(ph) >= num(X.phase[ph]?.revisions_included);
  const [f, setF] = useState(() => cr ? { ...cr } : { number: nextLocal("CR-", (X.crsOf[p.id] || []).map(c => c.number)), title: "", description: "", phase_id: cur?.id || "", source: "client", requested_by: X.client[p.client_id]?.contact_person || "", requested_on: todayIso(), status: "requested", chargeable: over(cur?.id), fee: over(cur?.id) ? X.s.change_fee : 0 });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "phase_id" && !cr) { n.chargeable = over(v); n.fee = n.chargeable ? (num(o.fee) || X.s.change_fee) : o.fee; } return n; });
  const invoiced = cr?.invoice_id && X.invoice[cr.invoice_id] && X.invoice[cr.invoice_id].status !== "cancelled";
  const save = async () => {
    if (!f.title.trim()) return setErr("Describe the change.");
    if (f.chargeable && !(num(f.fee) > 0)) return setErr("Enter the fee for this chargeable change.");
    const row = { project_id: p.id, phase_id: f.phase_id || null, number: f.number, title: f.title.trim(), description: f.description || null, source: f.source, requested_by: f.requested_by || null, requested_on: f.requested_on, status: f.status, chargeable: !!f.chargeable, fee: f.chargeable ? num(f.fee) : 0, decided_on: f.status !== "requested" ? (cr?.decided_on || todayIso()) : null };
    const r = cr ? await db.update("change_requests", cr.id, row, "Change request saved") : await db.insert("change_requests", row, "Change request logged");
    if (r) { if (!cr) log(p.id, p.client_id, "change", `${row.number} logged: ${row.title}`); else if (cr.status !== row.status) log(p.id, p.client_id, "change", `${row.number} ${CRS[row.status][0].toLowerCase()}`); onClose(); }
  };
  const ph = f.phase_id && X.phase[f.phase_id];
  return (
    <Modal title={cr ? `${cr.number} · ${cr.title}` : "New change request"} onClose={onClose}
      footer={<>{cr && !invoiced ? <ConfirmButton onConfirm={async () => { if (await db.remove("change_requests", cr.id, "Removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Change" id="cr-t" wide><Input id="cr-t" value={f.title} onValue={v => set("title", v)} placeholder="e.g. Move kitchen to the north side" /></Field>
        <Field label="Details" id="cr-d" wide><Textarea id="cr-d" rows={3} value={f.description} onValue={v => set("description", v)} /></Field>
        <Field label="Phase" id="cr-ph" hint={ph ? `${used(ph.id)} of ${num(ph.revisions_included)} free revisions used` : ""}><Select id="cr-ph" value={f.phase_id || ""} onValue={v => set("phase_id", v)} placeholder="—" options={phases.map(x => [x.id, x.name])} /></Field>
        <Field label="Raised by" id="cr-src"><Select id="cr-src" value={f.source} onValue={v => set("source", v)} options={[["client", "Client"], ["team", "Our team"]]} /></Field>
        <Field label="Requested by" id="cr-by"><Input id="cr-by" value={f.requested_by} onValue={v => set("requested_by", v)} /></Field>
        <Field label="Requested on" id="cr-on"><Input id="cr-on" type="date" value={f.requested_on} onValue={v => set("requested_on", v)} /></Field>
        <Field label="Status" id="cr-st"><Select id="cr-st" value={f.status} onValue={v => set("status", v)} options={Object.entries(CRS).map(([k, [l]]) => [k, l])} /></Field>
      </div>
      {m && <div class="callout">
        <Check id="cr-ch" checked={f.chargeable} onValue={v => set("chargeable", v)}>Chargeable (outside the free revisions or the agreed scope)</Check>
        {f.chargeable && <Field label="Fee" id="cr-fee" hint="Billed on the next invoice once approved"><NumInput id="cr-fee" value={f.fee} onValue={v => set("fee", v)} disabled={invoiced} /></Field>}
        {ph && over(ph.id) && !f.chargeable && <p class="hint">This phase's free revisions are used up. Consider marking this as chargeable.</p>}
      </div>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function ClientCR({ p, onClose }) {
  const { X } = useStore();
  const phases = X.phasesOf[p.id] || [];
  const cur = phases.find(f => !f.achieved_on);
  const [t, setT] = useState(""); const [d, setD] = useState(""); const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!t.trim()) return;
    setBusy(true);
    try { await api.rpc("client_raise_change", { pid: p.id, ph: cur?.id || null, title: t.trim(), description: d || "" }); await loadData(); toast("Request sent. We'll get back to you."); onClose(); }
    catch (e) { toast(e.message, true); }
    setBusy(false);
  };
  return (
    <Modal title="Request a change" onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy || !t.trim()} onClick={send}>Send request</Button></div></>}>
      <Field label="What would you like changed?" id="cc-t"><Input id="cc-t" value={t} onValue={setT} /></Field>
      <Field label="Details" id="cc-d"><Textarea id="cc-d" rows={4} value={d} onValue={setD} /></Field>
      <p class="hint">Your quotation includes a set number of revisions per stage. If this goes beyond that, we'll confirm any additional fee before starting.</p>
    </Modal>
  );
}

function RoundEditor({ p, round, onClose }) {
  const { data, X } = useStore();
  const phases = X.phasesOf[p.id] || [];
  const cur = phases.find(f => X.flow[f.id]?.state === "open") || phases.find(f => !f.achieved_on);
  const n = data.design_rounds.filter(r => r.project_id === p.id).length + 1;
  const [f, setF] = useState(() => round ? { ...round, options: (round.options || []).map(o => ({ ...o })) } : { round: n, title: "", phase_id: cur?.id || "", presented_on: todayIso(), status: "presented", shared_with_client: true, options: [{ key: "A", title: "", note: "" }, { key: "B", title: "", note: "" }] });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const setO = (i, k, v) => setF(o => ({ ...o, options: o.options.map((x, j) => j === i ? { ...x, [k]: v } : x) }));
  const save = async () => {
    if (!f.title.trim()) return setErr("Give the round a title, e.g. Facade options.");
    if (f.options.some(o => !o.title.trim())) return setErr("Every option needs a short title.");
    setBusy(true);
    const row = { project_id: p.id, phase_id: f.phase_id || null, round: num(f.round) || n, title: f.title.trim(), presented_on: f.presented_on || null, status: f.status, shared_with_client: !!f.shared_with_client, options: f.options.map(o => ({ key: o.key, title: o.title.trim(), note: o.note || "", file_id: o.file_id || null })), approved_option: f.status === "approved" ? f.approved_option || null : null };
    const r = round ? await db.update("design_rounds", round.id, row, "Saved") : await db.insert("design_rounds", row, "Design options saved");
    setBusy(false);
    if (r) { if (!round) log(p.id, p.client_id, "design", `Design options presented: ${row.title}`); onClose(); }
  };
  const addImg = async (i, files) => { const fr = await uploadFile(files[0], { projectId: p.id, kind: "design_option", shared: true, folder: "design" }); if (fr) setO(i, "file_id", fr.id); };
  return (
    <Modal title={round ? `Round ${round.round}: ${round.title}` : "Present design options"} onClose={onClose} size="wide"
      footer={<>{round ? <ConfirmButton onConfirm={async () => { if (await db.remove("design_rounds", round.id, "Removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Title" id="rd-t" wide><Input id="rd-t" value={f.title} onValue={v => set("title", v)} placeholder="e.g. Facade options" /></Field>
        <Field label="Phase" id="rd-ph"><Select id="rd-ph" value={f.phase_id || ""} onValue={v => set("phase_id", v)} placeholder="—" options={phases.map(x => [x.id, x.name])} /></Field>
        <Field label="Presented on" id="rd-d"><Input id="rd-d" type="date" value={f.presented_on || ""} onValue={v => set("presented_on", v)} /></Field>
        <Field label="Status" id="rd-s"><Select id="rd-s" value={f.status} onValue={v => set("status", v)} options={Object.entries(RS).map(([k, [l]]) => [k, l])} /></Field>
        {f.status === "approved" && <Field label="Approved option" id="rd-a"><Select id="rd-a" value={f.approved_option || ""} onValue={v => set("approved_option", v)} options={f.options.map(o => [o.key, `${o.key}: ${o.title}`])} /></Field>}
        <div class="field wide"><Check id="rd-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Show in the client portal so the client can approve online</Check></div>
      </div>
      {f.options.map((o, i) => (
        <div class="opt-ed">
          <span class="opt-key">{o.key}</span>
          <div class="fields">
            <Field label="Option" id={`ro-t${i}`}><Input id={`ro-t${i}`} value={o.title} onValue={v => setO(i, "title", v)} /></Field>
            <Field label="Note" id={`ro-n${i}`}><Input id={`ro-n${i}`} value={o.note} onValue={v => setO(i, "note", v)} /></Field>
          </div>
          <div class="row">{o.file_id ? <Chip tone="good" plain>Image attached</Chip> : null}
            <UploadInline onFiles={fs => addImg(i, fs)} label={o.file_id ? "Replace image" : "Add image"} />
            {f.options.length > 2 && <button type="button" class="icon-btn" aria-label="Remove option" onClick={() => setF(x => ({ ...x, options: x.options.filter((_, j) => j !== i) }))}>×</button>}</div>
        </div>
      ))}
      {f.options.length < 6 && <div><Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, options: [...o.options, { key: String.fromCharCode(65 + o.options.length), title: "", note: "" }] }))}>+ Add option</Button></div>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
function UploadInline({ onFiles, label }) {
  const id = "ui-" + Math.random().toString(36).slice(2, 7);
  const [busy, setBusy] = useState(false);
  return <><label class="btn small ghost" for={id}>{busy ? "Uploading…" : label}</label><input id={id} type="file" accept="image/*" class="visually-hidden" onChange={async e => { const fs = [...e.currentTarget.files]; e.currentTarget.value = ""; if (!fs.length) return; setBusy(true); await onFiles(fs); setBusy(false); }} /></>;
}

function DecideModal({ r, o, approve, client, onClose }) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const { X } = useStore();
  const go_ = async () => {
    setBusy(true);
    if (client) {
      try { await api.rpc("client_decide_design", { rid: r.id, option_key: o?.key || null, approve, comment: comment || null }); await loadData(); toast(approve ? `Option ${o.key} approved. Thank you.` : "Thanks, we'll rework the options."); onClose(); }
      catch (e) { toast(e.message, true); }
    } else {
      const ok = await db.update("design_rounds", r.id, { status: approve ? "approved" : "rework", approved_option: approve ? o.key : null, client_comment: comment || null, decided_on: new Date().toISOString(), decided_by: "Recorded by " + (S.me?.name || "team") }, approve ? `Option ${o.key} recorded as approved` : "Rework recorded");
      if (ok) { const p = X.project[r.project_id]; log(p.id, p.client_id, "design", approve ? `Client approved option ${o.key} in "${r.title}"` : `Client asked for rework on "${r.title}"`); onClose(); }
    }
    setBusy(false);
  };
  return (
    <Modal title={approve ? `Approve option ${o.key}: ${o.title}` : "Request changes"} onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy || (!approve && !comment.trim())} onClick={go_}>{approve ? "Approve" : "Send"}</Button></div></>}>
      <Field label={approve ? "Comments (optional)" : "What should change?"} id="dc-c"><Textarea id="dc-c" rows={4} value={comment} onValue={setComment} /></Field>
    </Modal>
  );
}
