import { useState, useRef } from "preact/hooks";
import { useStore, db, S, isManager, isClient, go, toast, api } from "../lib/store.js";
import { fmtDate, fmtDateShort, fmtDateDoc, todayIso, byNumberDesc } from "../lib/format.js";
import { nextLocal, isMarineProject } from "../lib/calc.js";
import { log } from "../lib/workflow.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Check, Empty, cx, Lock } from "../components/ui.jsx";
import { DocSheet, Signature } from "../components/doc.jsx";
import { UploadButton, uploadFile, FileLink, openFile } from "../components/files.jsx";
import { EmailDialog } from "../components/email.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";
import { timeAgo } from "../components/bell.jsx";
import { SUIT, SUIT_OPTIONS, CDE, cdeState, statusFor, TYPES, LEVELS, VOLUMES, roleFor, projectCode, isoName, nameProblems, nextSeq, nextRevCode, revClass, PURPOSES, PURPOSE_CODE, CODE_KEY } from "../lib/iso19650.js";

export const CLIENT_DECISION = { approved: ["Client approved", "good"], changes: ["Client wants changes", "warn"] };

export const DS = { in_progress: ["In progress", ""], for_approval: ["For approval", "warn"], approved: ["Approved", "good"], for_construction: ["For construction", "accent"], superseded: ["Superseded", ""] };
const PURPOSE_STATUS = { "For approval": "for_approval", "For review and comment": "for_approval", "For construction": "for_construction", "As built": "for_construction" };
const iso = s => s?.iso19650 !== false;
/** "S4" chip with its meaning underneath */
function SuitChip({ code, short }) {
  if (!code || !SUIT[code]) return <span class="muted">—</span>;
  return <span class="suit"><b class="mono">{code}</b>{!short && <small>{SUIT[code].label}</small>}</span>;
}

function latestRev(X, d) { const r = X.revsOf[d.id] || []; return r[r.length - 1] || null; }
/** old-style revision codes (R0, R1 …) carry on; ISO drawings use P01 … C01 */
const legacyRevs = list => list.some(r => !/^[PC]\d+$/i.test(String(r.rev || "")));
function nextRev(list) {
  const last = list[list.length - 1]?.rev;
  if (!last) return "R0";
  const m = /^([A-Za-z]*)(\d+)$/.exec(last);
  return m ? m[1] + (parseInt(m[2], 10) + 1) : last + "1";
}
function lastIssue(data, d) {
  const ts = data.transmittals.filter(t => t.items?.some(i => i.drawing_id === d.id)).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  return ts[0] || null;
}

export function ProjectDrawings({ p }) {
  const { data, X } = useStore();
  const [disc, setDisc] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [issue, setIssue] = useState(false);
  const [naming, setNaming] = useState(false);
  const [state, setState] = useState("");
  const client = isClient();
  const all = data.drawings.filter(d => d.project_id === p.id);
  const stateOf = d => cdeState(d, latestRev(X, d));
  const counts = Object.fromEntries(Object.keys(CDE).map(k => [k, all.filter(d => stateOf(d) === k).length]));
  const dws = all.filter(d => (!disc || d.discipline === disc) && (!state || stateOf(d) === state) && (!q || `${d.number} ${d.title}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  const ts = data.transmittals.filter(t => t.project_id === p.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  const discs = X.s.disciplines;
  return (
    <>
      {!client && <div class="toolbar">
        <Button kind="primary" onClick={() => setOpen({})}>Add drawing</Button>
        <Button onClick={() => setIssue(true)} disabled={!data.drawings.some(d => d.project_id === p.id)}>New issue sheet</Button>
        <Select aria-label="Discipline" value={disc} onValue={setDisc} placeholder="All disciplines" options={discs.map(([c, n]) => [c, `${c} · ${n}`])} />
        <Input class="search" type="search" placeholder="Search drawings" aria-label="Search drawings" value={q} onValue={setQ} />
        {iso(X.s) && <Button kind="ghost" onClick={() => setNaming(true)}>Naming</Button>}
      </div>}
      {!client && all.length > 0 && <div class="cde" role="group" aria-label="Filter by state">
        {Object.entries(CDE).map(([k, [l]]) => <button type="button" class={cx("cde-s", "cde-" + k, state === k && "on")} aria-pressed={state === k} onClick={() => setState(state === k ? "" : k)}><b>{counts[k]}</b><span>{l}</span></button>)}
      </div>}
      <Panel title="Drawing register" flush>
        {dws.length ? <Table>
          <thead><tr><th>Drawing no.</th><th>Title</th><th>Rev</th><th>Status</th><th>State</th><th>Client</th><th>Last issued</th><th>File</th></tr></thead>
          <tbody>{dws.map(d => { const r = latestRev(X, d), t = lastIssue(data, d); const nc = data.drawing_comments.filter(c => c.drawing_id === d.id && !c.resolved).length; const dec = r?.client_status && CLIENT_DECISION[r.client_status]; const cs = cdeState(d, r); return (
            <tr class="click" onClick={() => setOpen(d)}>
              <td class="mono nowrap"><b>{d.number}</b></td>
              <td>{d.title}<br /><small>{[discs.find(x => x[0] === d.discipline)?.[1], X.phase[d.phase_id]?.name, d.scale, d.sheet_size].filter(Boolean).join(" · ")}</small></td>
              <td class="mono nowrap">{r ? <>{r.rev}<br /><small>{fmtDateShort(r.rev_date)}</small></> : "—"}</td>
              <td>{r?.suitability ? <SuitChip code={r.suitability} /> : <Chip tone={DS[d.status]?.[1]}>{DS[d.status]?.[0]}</Chip>}</td>
              <td><Chip tone={CDE[cs][1]} plain>{CDE[cs][0]}</Chip></td>
              <td>{dec ? <Chip tone={dec[1]} plain>{client ? (r.client_status === "approved" ? "You approved" : "Changes asked") : dec[0].replace("Client ", "")}</Chip> : <span class="muted small">{client && r ? "Awaiting you" : "—"}</span>}{nc > 0 && <><br /><small class="cm-n">{nc} comment{nc > 1 ? "s" : ""}</small></>}</td>
              <td>{t ? <a href={"#/doc/transmittal/" + t.id} onClick={e => e.stopPropagation()}>{t.number}</a> : <span class="muted">Not issued</span>}</td>
              <td class="nowrap" onClick={e => e.stopPropagation()}>{r?.file_id && X.file[r.file_id] ? <FileLink file={X.file[r.file_id]}>Open</FileLink> : <span class="muted">—</span>}</td>
            </tr>); })}</tbody>
        </Table> : <p class="note">{client ? "No drawings have been issued to you yet." : "No drawings yet. Add each sheet once, then record its revisions and issue them to the client on an issue sheet."}</p>}
      </Panel>
      <Panel title="Issue sheets" flush>
        {ts.length ? <ul class="list">{ts.map(t => <li><a class="list-a" href={"#/doc/transmittal/" + t.id}><span><b>{t.number} · {t.purpose}</b><small>{t.items.length} drawing{t.items.length === 1 ? "" : "s"} to {t.issued_to || "client"}</small></span><span class="right"><span class="mono">{fmtDate(t.issue_date)}</span>{!client && <small>{t.sent_at ? "Emailed" : t.shared_with_client ? "In portal" : "Internal"}</small>}</span></a></li>)}</ul>
          : <p class="note">No issue sheets yet.</p>}
      </Panel>
      {open && (client ? <ClientDrawingModal p={p} drawing={open} onClose={() => setOpen(null)} /> : <DrawingModal p={p} drawing={open.id ? open : null} onClose={() => setOpen(null)} />)}
      {issue && <IssueModal p={p} onClose={() => setIssue(false)} />}
      {naming && <NamingModal p={p} onClose={() => setNaming(false)} />}
    </>
  );
}

function DrawingModal({ p, drawing, onClose }) {
  const { data, X } = useStore();
  const isNew = !drawing;
  const useIso = iso(X.s);
  const phases = X.phasesOf[p.id] || [];
  const curPhase = phases.find(f => X.flow[f.id]?.state === "open") || phases.find(f => !f.achieved_on);
  const sugg = disc => { const pre = `${p.number || "P"}-${disc}-`; const n = data.drawings.filter(d => d.project_id === p.id && String(d.number).startsWith(pre)).map(d => parseInt(String(d.number).slice(pre.length), 10) || 100); return pre + (n.length ? Math.max(...n) + 1 : 101); };
  const [f, setF] = useState(() => {
    if (drawing) { const o = { ...drawing }; o.auto = useIso && !!o.doc_type && o.number === isoName(p, X.s, o); return o; }
    const marine = isMarineProject(p);
    const disc = X.s.disciplines.find(x => x[0] === (marine ? "SC" : "P"))?.[0] || X.s.disciplines[0]?.[0] || "G";
    const o = { title: "", discipline: disc, scale: marine ? "1:5000" : "1:100", sheet_size: "A1", status: "in_progress", phase_id: curPhase?.id || "", volume: "ZZ", level: marine ? "XX" : "00", doc_type: "DR", role: roleFor(disc), auto: useIso };
    o.seq = nextSeq(data.drawings, p, X.s, o);
    o.number = useIso ? isoName(p, X.s, o) : sugg(disc);
    return o;
  });
  const revs = drawing ? (X.revsOf[drawing.id] || []) : [];
  const issued = drawing && data.transmittals.some(t => t.items?.some(i => i.drawing_id === drawing.id));
  const [rev, setRev] = useState(null);
  const [err, setErr] = useState("");
  const NAME = ["volume", "level", "doc_type", "role"];
  const set = (k, v) => setF(o => {
    const n = { ...o, [k]: NAME.includes(k) || k === "seq" ? String(v).toUpperCase().replace(/[^A-Z0-9]/g, "") : v };
    if (k === "discipline") { n.role = roleFor(v); if (!useIso && isNew) n.number = sugg(v); }
    if (useIso && isNew && (NAME.includes(k) || k === "discipline")) n.seq = nextSeq(data.drawings, p, X.s, n);
    if (k === "number") n.auto = false;
    if (useIso && n.auto && k !== "number") n.number = isoName(p, X.s, n);
    return n;
  });
  const problems = useIso && f.auto ? nameProblems(f) : [];
  const save = async () => {
    if (!f.title.trim() || !String(f.number).trim()) return setErr("Add the drawing number and title.");
    if (problems.length) return setErr(problems[0]);
    if (data.drawings.some(d => d.project_id === p.id && d.number === f.number.trim() && d.id !== drawing?.id)) return setErr("That drawing number is already used on this project.");
    const row = { project_id: p.id, phase_id: f.phase_id || null, number: f.number.trim(), title: f.title.trim(), discipline: f.discipline, scale: f.scale || null, sheet_size: f.sheet_size || null, status: f.status };
    if (useIso) Object.assign(row, { volume: f.volume || null, level: f.level || null, doc_type: f.doc_type || null, role: f.role || null, seq: f.seq || null });
    const r = drawing ? await db.update("drawings", drawing.id, row, "Drawing saved") : await db.insert("drawings", row, "Drawing added");
    if (r) onClose();
  };
  const latest = revs[revs.length - 1];
  return (
    <Modal title={isNew ? "Add drawing" : `${drawing.number} · ${drawing.title}`} onClose={onClose} size="wide"
      footer={<>{!isNew ? <ConfirmButton onConfirm={async () => { if (await db.remove("drawings", drawing.id, "Drawing removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Close</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      {useIso && <div class="iso-name">
        <span class="label">Drawing no.</span>
        <div class="iso-parts" aria-hidden="true">{[["Project", projectCode(p)], ["Originator", isoName(p, X.s, f).split("-")[1]], ["Zone", f.volume], ["Level", f.level], ["Type", f.doc_type], ["Discipline", f.role], ["Number", f.seq]].map(([l, v]) => <span><b class="mono">{v || "··"}</b><small>{l}</small></span>)}</div>
        {issued && f.auto && drawing && f.number !== drawing.number && <p class="small warn-t">This drawing has already been issued as {drawing.number}. Renaming it means the issued copies no longer match.</p>}
      </div>}
      <div class="fields">
        <Field label="Title" id="dw-t" wide><Input id="dw-t" value={f.title} onValue={v => set("title", v)} placeholder={isMarineProject(p) ? "e.g. Cable route alignment, sheet 1" : "e.g. Ground floor plumbing layout"} /></Field>
        <Field label="Discipline" id="dw-di"><Select id="dw-di" value={f.discipline} onValue={v => set("discipline", v)} options={X.s.disciplines.map(([c, n]) => [c, `${c} · ${n}`])} /></Field>
        {useIso && <>
          <Field label="Zone" id="dw-vo" hint={isMarineProject(p) ? "Route section, e.g. LF landfall, S1, S2; ZZ for the whole route" : "ZZ for all zones"}><Input id="dw-vo" class="mono" list="iso-vol" maxLength={3} value={f.volume} onValue={v => set("volume", v)} /></Field>
          <Field label="Level" id="dw-lv" hint={isMarineProject(p) ? "XX: no level, for a marine route" : "00 ground, 01 first, ZZ several"}><Input id="dw-lv" class="mono" list="iso-lvl" maxLength={3} value={f.level} onValue={v => set("level", v)} /></Field>
          <Field label="Type" id="dw-ty"><Select id="dw-ty" value={f.doc_type} onValue={v => set("doc_type", v)} options={TYPES.map(([c, n]) => [c, `${c} · ${n}`])} /></Field>
          <Field label="Discipline code" id="dw-ro" hint="Used in the name, e.g. P or FP"><Input id="dw-ro" class="mono" maxLength={2} value={f.role} onValue={v => set("role", v)} /></Field>
          <Field label="Number" id="dw-sq"><Input id="dw-sq" class="mono" inputMode="numeric" maxLength={6} value={f.seq} onValue={v => set("seq", v)} /></Field>
          <datalist id="iso-vol">{VOLUMES.map(([c, n]) => <option value={c}>{n}</option>)}</datalist>
          <datalist id="iso-lvl">{LEVELS.map(([c, n]) => <option value={c}>{n}</option>)}</datalist>
        </>}
        <Field label={useIso ? "Full drawing no." : "Drawing no."} id="dw-n" wide hint={useIso ? (f.auto ? "Built from the fields above" : <>Typed by hand. <button type="button" class="link sm" onClick={() => setF(o => ({ ...o, auto: true, number: isoName(p, X.s, o) }))}>Build it from the fields</button></>) : null}>
          <Input id="dw-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Phase" id="dw-ph"><Select id="dw-ph" value={f.phase_id || ""} onValue={v => set("phase_id", v)} placeholder="—" options={phases.map(x => [x.id, x.name])} /></Field>
        <Field label="Scale" id="dw-sc"><Input id="dw-sc" value={f.scale} onValue={v => set("scale", v)} /></Field>
        <Field label="Sheet" id="dw-sz"><Select id="dw-sz" value={f.sheet_size} onValue={v => set("sheet_size", v)} options={["A0", "A1", "A2", "A3", "A4"]} /></Field>
        <Field label="Register status" id="dw-st" hint={latest?.suitability ? "Updated by each revision's status code" : null}><Select id="dw-st" value={f.status} onValue={v => set("status", v)} options={Object.entries(DS).map(([k, [l]]) => [k, k === "superseded" ? "Superseded (archived)" : l])} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
      {!isNew && <>
        <div class="sub-h"><h3>Revisions</h3><Button size="small" onClick={() => setRev({})}>Add revision</Button></div>
        {revs.length ? <div class="scroll"><table class="tbl compact"><thead><tr><th>Rev</th><th>Status</th><th>Date</th><th>What changed</th><th>By</th><th>Client</th><th>File</th></tr></thead><tbody>
          {revs.slice().reverse().map(r => { const cr = data.change_requests.find(c => c.id === r.change_request_id); const dec = CLIENT_DECISION[r.client_status]; return <tr><td class="mono"><b>{r.rev}</b></td><td>{r.suitability ? <span class="mono" title={SUIT[r.suitability]?.label}>{r.suitability}</span> : "—"}</td><td class="nowrap">{fmtDateShort(r.rev_date)}</td><td>{r.description}{cr && <><br /><small>{cr.number}: {cr.title}</small></>}</td><td><small>{X.member[r.by_member]?.name || ""}</small></td><td>{dec ? <><Chip tone={dec[1]} plain>{dec[0].replace("Client ", "")}</Chip><br /><small>{r.client_decided_by} · {fmtDateShort(String(r.client_decided_at).slice(0, 10))}</small></> : "—"}</td><td>{X.file[r.file_id] ? <FileLink file={X.file[r.file_id]}>Open</FileLink> : "—"}</td></tr>; })}
        </tbody></table></div> : <p class="muted">No revisions yet. {useIso ? "Add P01 when the first version is ready to share." : "Add R0 when the first version is ready."}</p>}
        <DrawingComments drawing={drawing} />
      </>}
      {rev && <RevisionModal p={p} drawing={drawing} onClose={() => setRev(null)} />}
    </Modal>
  );
}

/** the project's code for drawing names, and renaming drawings that haven't been issued yet */
function NamingModal({ p, onClose }) {
  const { data, X } = useStore();
  const [code, setCode] = useState(p.info_code || projectCode(p));
  const [busy, setBusy] = useState(false);
  const clean = String(code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const p2 = { ...p, info_code: clean };
  const issuedIds = new Set(data.transmittals.filter(t => t.project_id === p.id).flatMap(t => (t.items || []).map(i => i.drawing_id)));
  const isoDws = data.drawings.filter(d => d.project_id === p.id && d.doc_type);
  const renames = isoDws.filter(d => !issuedIds.has(d.id)).map(d => ({ d, to: isoName(p2, X.s, d) })).filter(x => x.to !== x.d.number);
  const issuedDiff = isoDws.filter(d => issuedIds.has(d.id) && isoName(p2, X.s, d) !== d.number).length;
  const save = async rename => {
    if (clean.length < 2) return toast("The project code needs 2 to 6 letters or numbers.", true);
    setBusy(true);
    let ok = await db.update("projects", p.id, { info_code: clean }, rename ? null : "Project code saved");
    if (ok && rename) { for (const x of renames) await db.update("drawings", x.d.id, { number: x.to }); toast(`${renames.length} drawing${renames.length === 1 ? "" : "s"} renamed`); }
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title="Drawing names" onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button>{renames.length > 0 && <Button disabled={busy} onClick={() => save(true)}>Save and rename {renames.length}</Button>}<Button kind="primary" disabled={busy} onClick={() => save(false)}>Save</Button></div></>}>
      <p class="small">Every drawing on this project is named <span class="mono">{clean || "…"}-{isoName(p2, X.s, {}).split("-")[1]}-Zone-Level-Type-Discipline-Number</span>, for example <b class="mono">{isoName(p2, X.s, { volume: "ZZ", level: "00", doc_type: "DR", role: "P", seq: "0001" })}</b>.</p>
      <div class="fields">
        <Field label="Project code" id="nm-c" wide hint="2 to 6 letters or numbers, agreed with the client or architect if they have one"><Input id="nm-c" class="mono" maxLength={6} value={code} onValue={setCode} /></Field>
      </div>
      <p class="small muted">The originator code ({isoName(p2, X.s, {}).split("-")[1]}) is set once for the firm in Settings → Quotations &amp; documents.</p>
      {renames.length > 0 && <p class="small">{renames.length} drawing{renames.length === 1 ? " hasn't" : "s haven't"} been issued yet and can be renamed to match.</p>}
      {issuedDiff > 0 && <p class="small muted">{issuedDiff} issued drawing{issuedDiff === 1 ? " keeps its" : "s keep their"} current name, so issued copies still match the register.</p>}
    </Modal>
  );
}

/** comment thread on a drawing, shared by the team and the client */
function DrawingComments({ drawing, client }) {
  const { data, X } = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = data.drawing_comments.filter(c => c.drawing_id === drawing.id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const revs = X.revsOf[drawing.id] || [];
  const latest = revs[revs.length - 1];
  const post = async () => {
    if (!text.trim()) return;
    setBusy(true);
    const ok = client ? await db.batch(a => a.rpc("client_comment_drawing", { did: drawing.id, rid: latest?.id || null, body: text.trim() }), "Comment sent")
      : await db.insert("drawing_comments", { drawing_id: drawing.id, rev_id: latest?.id || null, author_kind: "team", author_name: S.me?.name || "Team", user_id: S.session?.user?.id || null, text: text.trim() }, "Comment added");
    setBusy(false);
    if (ok) setText("");
  };
  return (
    <>
      <div class="sub-h"><h3>Comments</h3>{!client && list.some(c => !c.resolved) && <span class="small muted">{list.filter(c => !c.resolved).length} open</span>}</div>
      {list.length ? <ul class="comments">{list.map(c => { const rv = revs.find(r => r.id === c.rev_id); return (
        <li class={cx(c.author_kind === "client" ? "from-client" : "from-team", c.resolved && "resolved")}>
          <div class="cm-h"><b>{c.author_name || (c.author_kind === "client" ? "Client" : "Team")}</b><small>{c.author_kind === "client" && !client ? "Client · " : ""}{rv ? rv.rev + " · " : ""}{timeAgo(c.created_at)}</small>
            {!client && <button type="button" class="link sm" onClick={() => db.update("drawing_comments", c.id, { resolved: !c.resolved })}>{c.resolved ? "Reopen" : "Mark done"}</button>}</div>
          <p class="prewrap">{c.text}</p>
        </li>); })}</ul> : <p class="muted small">{client ? "Questions or changes about this drawing? Write them here and the IMI Design team will see them." : "No comments yet."}</p>}
      <div class="cm-add"><Textarea aria-label="Write a comment" rows={2} value={text} onValue={setText} placeholder={client ? "e.g. Could the kitchen window be wider?" : "Reply or add a note"} /><Button size="small" kind="primary" disabled={busy || !text.trim()} onClick={post}>{client ? "Send" : "Add comment"}</Button></div>
    </>
  );
}

/** what the client sees for one drawing: the latest issued revision, approve / ask for changes, comments */
function ClientDrawingModal({ p, drawing, onClose }) {
  const { X } = useStore();
  const revs = X.revsOf[drawing.id] || [];
  const r = revs[revs.length - 1];
  const [mode, setMode] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const decide = async approve => {
    if (!approve && !note.trim()) return toast("Tell us what you'd like changed.", true);
    setBusy(true);
    const ok = await db.batch(a => a.rpc("client_decide_drawing", { rid: r.id, approve, note: note.trim() || null }), approve ? `${drawing.number} approved. Thank you.` : "Sent to the architect");
    setBusy(false);
    if (ok) { setMode(null); setNote(""); }
  };
  const dec = r && CLIENT_DECISION[r.client_status];
  return (
    <Modal title={`${drawing.number} · ${drawing.title}`} onClose={onClose} size="wide" footer={<><span /><Button onClick={onClose}>Close</Button></>}>
      {r ? <div class="cd-rev">
        <div><span class="label">Latest revision</span><b class="mono">{r.rev}</b> · {fmtDate(r.rev_date)}{r.suitability && SUIT[r.suitability] && <> · {SUIT[r.suitability].label}</>}{r.description && <p class="small muted">{r.description}</p>}</div>
        <div class="row wrap">{r.file_id && X.file[r.file_id] && <Button onClick={() => openFile(X.file[r.file_id])}>Open drawing</Button>}
          {dec ? <Chip tone={dec[1]}>{r.client_status === "approved" ? `You approved ${r.rev}` : `You asked for changes to ${r.rev}`}</Chip>
            : <><Button kind="primary" disabled={busy} onClick={() => setMode("approve")}>Approve</Button><Button disabled={busy} onClick={() => setMode("changes")}>Ask for changes</Button></>}</div>
      </div> : <p class="muted">No revision has been issued to you yet.</p>}
      {mode && <div class="cd-decide">
        <Textarea aria-label={mode === "approve" ? "Note (optional)" : "What would you like changed?"} rows={3} value={note} onValue={setNote} placeholder={mode === "approve" ? "Any note for the design team (optional)" : "What would you like changed?"} />
        <div class="row"><Button kind="primary" disabled={busy} onClick={() => decide(mode === "approve")}>{mode === "approve" ? `Approve ${r.rev}` : "Send request"}</Button><Button kind="ghost" onClick={() => setMode(null)}>Cancel</Button></div>
      </div>}
      <DrawingComments drawing={drawing} client />
    </Modal>
  );
}

function RevisionModal({ p, drawing, onClose }) {
  const { data, X } = useStore();
  const revs = X.revsOf[drawing.id] || [];
  const useIso = iso(X.s), legacy = legacyRevs(revs);
  const startCode = revs[revs.length - 1]?.suitability || "S3";
  const [f, setF] = useState({ suitability: useIso ? startCode : "", rev: useIso && !legacy ? nextRevCode(revs, startCode) : nextRev(revs), rev_date: todayIso(), description: revs.length ? "" : "First issue", change_request_id: "", autoRev: true });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "rev") n.autoRev = false; if (k === "suitability" && o.autoRev && !legacy) n.rev = nextRevCode(revs, v); return n; });
  const locked = drawing.phase_id && !X.phaseOpen(drawing.phase_id) && !X.phase[drawing.phase_id]?.achieved_on;
  const crs = (X.crsOf[p.id] || []).filter(c => c.status !== "rejected");
  const save = async () => {
    setErr("");
    if (locked) return setErr(`${X.phase[drawing.phase_id].name} is locked until payment is received. An admin can unlock it from the project's Phases tab.`);
    if (!f.rev.trim()) return setErr("Add the revision code.");
    if (revs.some(r => r.rev === f.rev.trim())) return setErr(`${f.rev} already exists for this drawing.`);
    setBusy(true);
    let file_id = null;
    if (file) { const fr = await uploadFile(file, { projectId: p.id, kind: "drawing", folder: "drawings" }); if (!fr) { setBusy(false); return; } file_id = fr.id; }
    const row = { drawing_id: drawing.id, rev: f.rev.trim(), rev_date: f.rev_date, description: f.description || null, change_request_id: f.change_request_id || null, file_id, by_member: S.me?.id || null };
    if (f.suitability) row.suitability = f.suitability;
    const ok = await db.insert("drawing_revisions", row, `Revision ${f.rev} added`);
    if (ok && f.suitability) { const st = statusFor(f.suitability, drawing.status); if (st !== drawing.status) await db.update("drawings", drawing.id, { status: st }); }
    if (ok && f.change_request_id) { const cr = crs.find(c => c.id === f.change_request_id); if (cr && cr.status !== "done") await db.update("change_requests", cr.id, { status: "in_progress" }); }
    setBusy(false);
    if (ok) onClose();
  };
  return (
    <Modal title={`New revision · ${drawing.number}`} onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Add revision"}</Button></div></>}>
      {locked && <p class="callout"><Lock /> {X.phase[drawing.phase_id].name} is locked: {X.flow[drawing.phase_id]?.reason}.</p>}
      <div class="fields">
        {useIso && <Field label="Status code" id="rv-s" wide hint={revClass(f.suitability) === "C" ? "Approved and as-built issues use C revisions (C01, C02 …)" : "Shared and work-in-progress issues use P revisions (P01, P02 …)"}><Select id="rv-s" value={f.suitability} onValue={v => set("suitability", v)} options={SUIT_OPTIONS} /></Field>}
        <Field label="Revision" id="rv-r"><Input id="rv-r" class="mono" value={f.rev} onValue={v => set("rev", v)} /></Field>
        <Field label="Date" id="rv-d"><Input id="rv-d" type="date" value={f.rev_date} onValue={v => set("rev_date", v)} /></Field>
        <Field label="What changed" id="rv-ds" wide><Textarea id="rv-ds" rows={2} value={f.description} onValue={v => set("description", v)} /></Field>
        <Field label="Because of change request" id="rv-cr" wide><Select id="rv-cr" value={f.change_request_id} onValue={v => set("change_request_id", v)} placeholder="None" options={crs.map(c => [c.id, `${c.number}: ${c.title}`])} /></Field>
        <div class="field wide"><span class="label">Drawing file (PDF, DWG…)</span>
          <div class="row"><label class="btn small" for="rv-file">{file ? "Change file" : "Choose file"}</label><input id="rv-file" type="file" class="visually-hidden" accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,application/pdf,image/*" onChange={e => setFile(e.currentTarget.files?.[0] || null)} />{file && <span class="small">{file.name}</span>}</div></div>
      </div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function IssueModal({ p, onClose }) {
  const { data, X } = useStore();
  const c = X.client[p.client_id];
  const dws = data.drawings.filter(d => d.project_id === p.id).sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  const [sel, setSel] = useState({});
  const useIso = iso(X.s);
  const [f, setF] = useState({ number: nextLocal("TR-", data.transmittals.filter(t => t.project_id === p.id).map(t => t.number)), issue_date: todayIso(), issued_to: c ? `${c.contact_person || c.name} (client)` : "", purpose: "For approval", notes: "", shared_with_client: true });
  const code = PURPOSE_CODE[f.purpose];
  const picked = dws.filter(d => sel[d.id]);
  const wip = useIso ? picked.filter(d => latestRev(X, d)?.suitability === "S0") : [];
  const prelim = useIso && revClass(code) === "C" ? picked.filter(d => { const r = latestRev(X, d); return r?.suitability && revClass(r.suitability) === "P"; }) : [];
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const blocked = d => d.phase_id && !X.phaseOpen(d.phase_id) && !X.phase[d.phase_id]?.achieved_on;
  const save = async () => {
    setErr("");
    const items = dws.filter(d => sel[d.id]).map(d => ({ drawing_id: d.id, rev_id: latestRev(X, d)?.id }));
    if (!items.length) return setErr("Tick the drawings to issue.");
    if (items.some(i => !i.rev_id)) return setErr("Each drawing needs at least one revision before it can be issued.");
    if (wip.length) return setErr(`${wip.map(d => d.number).join(", ")} ${wip.length === 1 ? "is" : "are"} still work in progress (S0). Add a revision with a shared status before issuing.`);
    const b = dws.filter(d => sel[d.id] && blocked(d));
    if (b.length) return setErr(`${b.map(d => d.number).join(", ")} belong to a locked phase and can't be issued until it's paid or unlocked.`);
    const r = await db.insert("transmittals", { project_id: p.id, number: f.number, issue_date: f.issue_date, issued_to: f.issued_to || null, purpose: f.purpose, ...(useIso && code ? { suitability: code } : {}), items, notes: f.notes || null, shared_with_client: !!f.shared_with_client }, `Issue sheet ${f.number} created`);
    if (!r) return;
    const st = PURPOSE_STATUS[f.purpose];
    if (st) for (const i of items) { const d = X.drawing[i.drawing_id]; if (d && d.status !== "approved" || st === "for_construction") await db.update("drawings", i.drawing_id, { status: st }); }
    log(p.id, p.client_id, "drawing", `Issue sheet ${f.number} (${f.purpose.toLowerCase()}): ${items.length} drawings`);
    onClose(); go("/doc/transmittal/" + r.id);
  };
  return (
    <Modal title="New issue sheet" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Create issue sheet</Button></div></>}>
      <div class="fields">
        <Field label="Number" id="tr-n"><Input id="tr-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Date" id="tr-d"><Input id="tr-d" type="date" value={f.issue_date} onValue={v => set("issue_date", v)} /></Field>
        <Field label="Issued to" id="tr-to"><Input id="tr-to" value={f.issued_to} onValue={v => set("issued_to", v)} /></Field>
        <Field label="Purpose" id="tr-p"><Select id="tr-p" value={f.purpose} onValue={v => set("purpose", v)} options={PURPOSES.map(x => [x, useIso ? `${x} (${PURPOSE_CODE[x]})` : x])} /></Field>
        <Field label="Notes" id="tr-no" wide><Textarea id="tr-no" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
        <div class="field wide"><Check id="tr-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Show these drawings in the client portal</Check></div>
      </div>
      <div class="sub-h"><h3>Drawings</h3><button type="button" class="link sm" onClick={() => setSel(Object.fromEntries(dws.filter(d => latestRev(X, d) && !blocked(d)).map(d => [d.id, true])))}>Select all ready</button></div>
      <ul class="list pick">{dws.map(d => { const r = latestRev(X, d); return (
        <li class="list-row"><Check id={"tri-" + d.id} checked={!!sel[d.id]} onValue={v => setSel(o => ({ ...o, [d.id]: v }))}><b class="mono">{d.number}</b> {d.title}</Check>
          <span class="right">{r ? <span class="mono">{r.rev}{r.suitability ? " · " + r.suitability : ""}</span> : <span class="muted small">No revision</span>}{blocked(d) && <Chip tone="bad" plain>Locked phase</Chip>}{r?.suitability === "S0" && <Chip tone="warn" plain>Work in progress</Chip>}</span></li>); })}</ul>
      {prelim.length > 0 && <p class="callout small">{prelim.map(d => d.number).join(", ")} {prelim.length === 1 ? "is" : "are"} at a preliminary (P) revision. Drawings issued for construction normally get a C revision with an A status first: add one from the drawing.</p>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

export function TransmittalDoc({ id }) {
  const { data, X } = useStore();
  const t = data.transmittals.find(x => x.id === id);
  const [email, setEmail] = useState(false);
  const ref = useRef();
  const client = isClient();
  if (!t) return <Empty title="Issue sheet not found" action={<a class="btn" href="#/">Home</a>} />;
  const p = X.project[t.project_id], s = X.s, c = X.client[p?.client_id];
  const back = client ? `#/p/${t.project_id}` : `#/projects/${t.project_id}?tab=drawings`;
  const rows = t.items.map(i => ({ d: X.drawing[i.drawing_id], r: (data.drawing_revisions || []).find(r => r.id === i.rev_id) })).filter(x => x.d);
  const hasCodes = !!t.suitability || rows.some(x => x.r?.suitability);
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={back}>← {p?.name}</a>
        <div class="row wrap">
          {!client && <><Chip tone={t.sent_at ? "good" : ""}>{t.sent_at ? "Emailed " + fmtDateShort(t.sent_at.slice(0, 10)) : "Not emailed"}</Chip>
            <Button kind="primary" onClick={() => setEmail(true)}>Email to client</Button>
            <WhatsAppButton phone={clientPhone(p?.client_id)} text={`Dear ${c?.contact_person || c?.name || ""}, we have issued ${t.items.length} drawing${t.items.length === 1 ? "" : "s"} for ${p?.name} (${t.number}, ${t.purpose.toLowerCase()}). You can view and download them here: ${portalLink("/p/" + p?.id + "?tab=drawings")}\n\n${firmName()}`} />
            <Button kind="ghost" onClick={() => db.update("transmittals", t.id, { shared_with_client: !t.shared_with_client }, t.shared_with_client ? "Hidden from portal" : "Shown in portal")}>{t.shared_with_client ? "Hide from portal" : "Show in portal"}</Button></>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(`${p?.number}-${t.number} Drawing issue`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      <DocSheet s={s} docRef={ref} title="Drawing Issue Sheet" meta={[["No.", `${p?.number || ""} ${t.number}`], ["Date", fmtDateDoc(t.issue_date)], ["Purpose", t.suitability ? `${t.purpose} (${t.suitability})` : t.purpose]]}>
        <section class="doc-parties"><div><h4>Issued to</h4><b>{t.issued_to || c?.name}</b></div><div><h4>Project</h4><b>{p?.name}</b>{p?.location && <div>{p.location}</div>}{p?.number && <div>Project no. {p.number}</div>}</div></section>
        <table class="doc-lines">
          <thead><tr><th class="c">#</th><th>Drawing no.</th><th>Title</th><th class="c">Rev</th>{hasCodes && <th class="c">Status</th>}<th class="c">Rev date</th><th class="c">Size</th><th class="c">Scale</th><th class="c no-pdf no-print">File</th></tr></thead>
          <tbody>{rows.map(({ d, r }, i) => <tr><td class="c">{i + 1}</td><td class="mono nowrap">{d.number}</td><td>{d.title}{r?.description && <div class="muted small">{r.description}</div>}</td><td class="c mono">{r?.rev || "—"}</td>{hasCodes && <td class="c mono">{r?.suitability || "—"}</td>}<td class="c nowrap">{r ? fmtDateDoc(r.rev_date) : ""}</td><td class="c">{d.sheet_size}</td><td class="c">{d.scale}</td>
            <td class="c no-pdf no-print">{r?.file_id && X.file[r.file_id] ? <button type="button" class="link sm" onClick={() => openFile(X.file[r.file_id])}>Open</button> : "—"}</td></tr>)}</tbody>
        </table>
        {t.notes && <section class="doc-sec"><h3>Notes</h3><p class="prewrap">{t.notes}</p></section>}
        {hasCodes && <p class="doc-key">{CODE_KEY}</p>}
        <section class="doc-foot accept"><div class="doc-accept"><h4>Received by</h4><div class="sig-space" /><div class="sig-line">Signature, name and date</div></div><Signature s={s} /></section>
      </DocSheet>
      {email && <EmailDialog clientId={p?.client_id} template="transmittal" kind="transmittal" refId={t.id} docRef={ref} filename={`${p?.number}-${t.number} Drawing issue`}
        vars={{ client: c?.contact_person || c?.name, number: t.number, project: p?.name }} button={["Open your project portal", (s.app_url || location.origin) + "/#/p/" + p?.id]}
        onSent={async ({ to }) => { await db.update("transmittals", t.id, { sent_at: new Date().toISOString(), shared_with_client: true }); log(p.id, p.client_id, "drawing", `Issue sheet ${t.number} emailed to ${to}`); }} onClose={() => setEmail(false)} />}
    </>
  );
}

export function Drawings() {
  const { data, X } = useStore();
  const [q, setQ] = useState("");
  const projects = data.projects.filter(p => p.status === "active").sort(byNumberDesc);
  const all = data.drawings.filter(d => !q || `${d.number} ${d.title} ${X.project[d.project_id]?.name}`.toLowerCase().includes(q.toLowerCase()));
  const recent = data.transmittals.slice().sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date))).slice(0, 8);
  return (
    <>
      <PageHead title="Drawings" sub="Each project's register lives on its Drawings tab. This page brings them together." />
      <div class="toolbar"><Input class="search" type="search" placeholder="Search all drawings" aria-label="Search all drawings" value={q} onValue={setQ} /></div>
      <div class="two">
        <div class="col">{projects.map(p => { const list = all.filter(d => d.project_id === p.id); if (!list.length && q) return null; return (
          <Panel title={`${p.number} · ${p.name}`} flush actions={<a class="btn small ghost" href={`#/projects/${p.id}?tab=drawings`}>Open register</a>}>
            {list.length ? <ul class="list">{list.sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true })).map(d => { const r = latestRev(X, d); return <li class="list-row"><span><b class="mono">{d.number}</b><small>{d.title}</small></span><span class="right"><span class="mono">{r?.rev || "—"}{r?.suitability ? " · " + r.suitability : ""}</span>{(cs => <Chip tone={CDE[cs][1]} plain>{CDE[cs][0]}</Chip>)(cdeState(d, r))}</span></li>; })}</ul> : <p class="note">No drawings yet.</p>}
          </Panel>); })}</div>
        <Panel title="Recent issue sheets" flush>
          {recent.length ? <ul class="list">{recent.map(t => <li><a class="list-a" href={"#/doc/transmittal/" + t.id}><span><b>{X.project[t.project_id]?.name}</b><small>{t.number} · {t.purpose} · {t.items.length} drawings</small></span><span class="mono">{fmtDateShort(t.issue_date)}</span></a></li>)}</ul> : <p class="note">None yet.</p>}
        </Panel>
      </div>
    </>
  );
}
