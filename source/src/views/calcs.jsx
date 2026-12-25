// Design calculation sheets: plumbing, fire protection, electrical and HVAC.
// Each sheet prints as a branded calculation (type CA) and can be added to the project's drawing register.
import { useState, useRef, useEffect } from "preact/hooks";
import { useStore, db, S, isManager, go, toast } from "../lib/store.js";
import { fmtDate, fmtDateShort, fmtDateDoc, todayIso, byNumberDesc } from "../lib/format.js";
import { nextLocal } from "../lib/calc.js";
import { pdfBase64, downloadPdf, safeFile } from "../lib/email.js";
import { uploadFile } from "../components/files.jsx";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Empty, cx } from "../components/ui.jsx";
import { DocSheet } from "../components/doc.jsx";
import * as C from "../lib/mepcalc.js";
import { PANEL_INFO } from "../lib/calcinfo.js";
import { diagrams, toSvg } from "../lib/riserdwg.js";
import { PointsForm, PointsSheet } from "./pointsform.jsx";
import { FORMS2, SHEETS2, refs2 } from "./calcs2.jsx";
import { BuildingPanel, FloorSelect } from "./building.jsx";
import * as BL from "../lib/building.js";
import { SUIT, SUIT_OPTIONS, statusFor, isoName, nextSeq, nextRevCode, roleFor } from "../lib/iso19650.js";

const f0 = v => Math.round(v).toLocaleString("en-IN");
const code = inp => C.codeOf(inp.code || S.X?.s?.building_code);
const f1 = v => C.r(v, 1).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const f2 = v => C.r(v, 2).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const KIND_OPTIONS = Object.entries(C.KINDS).map(([k, v]) => [k, v.name]);
const DISC_OF = { P: "P", FP: "F", E: "E", M: "M" };

// ------------------------------------------------------------------ lists
export function Calculations() {
  const { data, X } = useStore();
  const [neu, setNeu] = useState(false);
  const list = (data.calc_sheets || []).slice().sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)));
  return (
    <>
      <PageHead title="Calculations" sub="Plumbing, fire, electrical and HVAC design sheets. Each prints as a branded calculation and can go into the project's drawing register."
        actions={<Button kind="primary" onClick={() => setNeu(true)}>New calculation</Button>} />
      <Panel flush>{list.length ? <CalcTable list={list} showProject /> : <p class="note">No calculations yet. Start one here, or from a project's Calculations tab.</p>}</Panel>
      {neu && <NewCalc onClose={() => setNeu(false)} />}
    </>
  );
}

export function ProjectCalcs({ p }) {
  const { data } = useStore();
  const [neu, setNeu] = useState(false);
  const list = (data.calc_sheets || []).filter(c => c.project_id === p.id).sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true }));
  return (
    <>
      <div class="toolbar"><Button kind="primary" onClick={() => setNeu(true)}>New calculation</Button>{isManager() && <a class="btn" href={`#/boq/${p.id}`}>Bill of quantities</a>}</div>
      <Panel title="Calculation sheets" flush>{list.length ? <CalcTable list={list} /> : <p class="note">No calculations yet. Size tanks, pipes, pumps, drainage, fire systems, cables, lighting, earthing, cooling or ducts here, then add each sheet to the drawing register.</p>}</Panel>
      {neu && <NewCalc projectId={p.id} onClose={() => setNeu(false)} />}
    </>
  );
}

function CalcTable({ list, showProject }) {
  const { X } = useStore();
  return (
    <Table><thead><tr><th>No.</th><th>Calculation</th>{showProject && <th>Project</th>}<th>Result</th><th>Register</th><th>Updated</th></tr></thead>
      <tbody>{list.map(c => { const d = X.drawing?.[c.drawing_id]; return (
        <tr class="click" onClick={() => go("/calc/" + c.id)}>
          <td class="mono nowrap">{c.number || "—"}</td>
          <td><b>{c.title}</b><br /><small>{C.KINDS[c.kind]?.name}</small></td>
          {showProject && <td><small>{X.project[c.project_id]?.name || "No project"}</small></td>}
          <td><small>{C.summary(c.kind, c.inputs || {}) || "—"}</small></td>
          <td class="mono nowrap"><small>{d ? d.number : "—"}</small></td>
          <td class="nowrap"><small>{fmtDateShort(String(c.updated_at || c.created_at || "").slice(0, 10))}</small></td>
        </tr>); })}</tbody></Table>
  );
}

function NewCalc({ projectId, onClose }) {
  const { data } = useStore();
  const [kind, setKind] = useState("water");
  const [pid, setPid] = useState(projectId || "");
  const [start, setStart] = useState("empty");
  const projects = data.projects.filter(p => p.status !== "cancelled" || p.id === projectId).sort(byNumberDesc);
  const create = async () => {
    const nums = (data.calc_sheets || []).filter(c => (c.project_id || "") === pid).map(c => c.number);
    const row = await db.insert("calc_sheets", { project_id: pid || null, kind, number: nextLocal("CA-", nums), title: C.KINDS[kind].name, inputs: { ...(start === "example" ? C.blank(kind) : C.empty(kind)), code: S.X?.s?.building_code || "nbcs2026" }, sheet_date: todayIso(), prepared_by: S.me?.id || null });
    if (row) { onClose(); go("/calc/" + row.id); }
  };
  return (
    <Modal title="New calculation" size="narrow" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={create}>Start</Button></div></>}>
      <div class="calc-kinds" role="radiogroup" aria-label="Type of calculation">
        {[["P", "Plumbing"], ["FP", "Fire protection"], ["E", "Electrical"], ["M", "HVAC"]].map(([r, l]) => <fieldset class="calc-group"><legend>{l}</legend>
          {Object.entries(C.KINDS).filter(([, v]) => v.role === r).map(([k, v]) => <label class={cx("calc-kind", kind === k && "on")}><input type="radio" name="ck" checked={kind === k} onChange={() => setKind(k)} /><b>{v.name}</b><small>{KIND_HINT[k]}</small></label>)}</fieldset>)}
      </div>
      <div class="fields">
        {!projectId && <Field label="Project" id="nc-p" wide hint="You can also link or change the project later, on the sheet"><Select id="nc-p" value={pid} onValue={setPid} placeholder="No project (quick estimate)" options={projects.map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}${p.status !== "active" ? ` (${p.status === "hold" ? "on hold" : p.status})` : ""}`])} /></Field>}
        <Field label="Start with" id="nc-s" wide hint={start === "example" ? "Filled with a worked example (a 7-floor residential building) to show how the sheet works. Replace every value with your project's." : "Code values and design settings filled in; everything about the building left for you to enter."}><Select id="nc-s" value={start} onValue={setStart} options={[["empty", "A clean sheet"], ["example", "A worked example"]]} /></Field>
      </div>
    </Modal>
  );
}
/** calculations that work floor by floor and so show the building's floors */
const FLOOR_KINDS = ["points", "alarm", "riser", "firereq", "fire", "elecload", "lighting", "hvacload", "vent", "drain"];
const KIND_HINT = {
  water: "Daily demand, sump and overhead tank, transfer pump, hot water",
  pipe: "Fixture units, peak flow, pipe size, velocity and friction",
  riser: "Floor-by-floor riser sizes and pressure at every floor from the overhead tank; booster and PRV floors",
  pump: "Static and friction head, duty point, motor size",
  drain: "Drainage fixture units, stack, branch and drain sizes",
  fire: "Sprinkler counts by hazard, water demand, landing valves, hydrants",
  alarm: "Detectors, call points, sounders, zones and standby battery to IS 2189 or NFPA 72",
  firereq: "What NBCS 2026 requires for the building: protection level, systems, fire pump, tank, riser size and pump head",
  points: "Switchboards room by room (modules, lights, fans, sockets, AC, geyser, TV, data, CCTV), circuits, flat and shop DBs, meters, submains, transformer and DG, with riser and single-line diagrams",
  elecload: "Connected load, demand factors, maximum demand, transformer and DG set",
  cable: "Design current, breaker, derating, cable size and voltage drop",
  lighting: "Fittings per room for the required lux, by the lumen method",
  earthing: "Electrode resistance, number of pits, earth conductor size",
  hvacload: "Room cooling load in TR from glass, walls, people, lights, equipment and fresh air",
  vent: "Fresh air and exhaust for car parks, toilets, kitchens and plant rooms",
  duct: "Round and rectangular duct sizes by equal friction",
  ...C.HINTS2
};

// ------------------------------------------------------------------ the sheet
export function CalcSheet({ id }) {
  const { data, X } = useStore();
  const c = (data.calc_sheets || []).find(x => x.id === id);
  const [inp, setInp] = useState(() => c ? JSON.parse(JSON.stringify(c.inputs || {})) : {});
  // the building's floors: the project's when the sheet is linked (shared by all its calculations), else the sheet's own
  const pj = c ? X.project[c.project_id] : null;
  const bTimer = useRef();
  useEffect(() => {
    if (!c || !pj || !FLOOR_KINDS.includes(c.kind)) return;
    const pb = pj.building;
    if (BL.hasFloors(pb)) { if (JSON.stringify(pb) !== JSON.stringify(inp.bldg)) setInp(o => BL.remapTo(o, pb)); }
    else if (BL.hasFloors(inp.bldg)) db.update("projects", pj.id, { building: inp.bldg });
  }, [pj?.id, JSON.stringify(pj?.building || null)]);
  const setBldg = nb => {
    setInp(o => ({ ...o, bldg: nb }));
    if (pj) { clearTimeout(bTimer.current); bTimer.current = setTimeout(() => db.update("projects", pj.id, { building: nb }), 600); }
  };
  const [meta, setMeta] = useState(() => c ? { title: c.title, notes: c.notes || "", checked_by: c.checked_by || "", sheet_date: c.sheet_date || todayIso() } : {});
  const [saved, setSaved] = useState(true);
  const [issue, setIssue] = useState(false);
  const [sheets, setSheets] = useState(false);
  const ref = useRef();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved(false);
    const t = setTimeout(async () => { if (await db.update("calc_sheets", id, { inputs: inp, title: meta.title || C.KINDS[c.kind].name, notes: meta.notes || null, checked_by: meta.checked_by || null, sheet_date: meta.sheet_date || null, updated_at: new Date().toISOString() })) setSaved(true); }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(inp), JSON.stringify(meta)]);
  if (!c) return <Empty title="Calculation not found" action={<a class="btn" href="#/calculations">All calculations</a>} />;
  const p = X.project[c.project_id], s = X.s;
  const d = X.drawing?.[c.drawing_id];
  const revs = d ? (X.revsOf[d.id] || []) : [];
  const set = (k, v) => setInp(o => ({ ...o, [k]: v }));
  const back = p ? `#/projects/${p.id}?tab=calcs` : "#/calculations";
  const F = FORMS[c.kind], Sheet = SHEETS[c.kind];
  const dwgs = diagrams(c.kind, inp);
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={back}>← {p ? p.name : "Calculations"}</a>
        <div class="row wrap">
          <span class="small muted" role="status">{saved ? "Saved" : "Saving…"}</span>
          {p ? <Button kind="primary" onClick={() => setIssue(true)}>{d ? "Issue new revision" : "Add to drawing register"}</Button> : <span class="small muted">Choose the project under Sheet to add it to a register</span>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(`${p?.number || ""} ${c.number} ${meta.title}`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          {dwgs.length > 0 && <Button onClick={() => setSheets(true)}>Drawings (A0 to A3)</Button>}
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
          <ConfirmButton size="small" onConfirm={async () => { if (await db.remove("calc_sheets", id, "Calculation deleted")) location.hash = back; }}>Delete</ConfirmButton>
        </div>
      </div>
      <div class="calc-wrap">
        <div class="calc-form no-print">
          <Panel title="Sheet">
            <div class="fields">
              <Field label="Project" id="cs-p" wide><Select id="cs-p" value={c.project_id || ""} placeholder="No project" onValue={async v => {
                if (d && v !== c.project_id) return toast(`This sheet is in ${p?.name || "a project"}'s drawing register, so it stays with that project. Make a copy for another project.`, true);
                const nums = (data.calc_sheets || []).filter(x => (x.project_id || "") === v && x.id !== c.id).map(x => x.number);
                await db.update("calc_sheets", c.id, { project_id: v || null, number: nextLocal("CA-", nums) }, v ? "Linked to the project" : "Unlinked");
              }} options={data.projects.filter(x => x.status !== "cancelled" || x.id === c.project_id).sort(byNumberDesc).map(x => [x.id, `${x.number ? x.number + " · " : ""}${x.name}`])} /></Field>
              <Field label="Title" id="cs-t" wide><Input id="cs-t" value={meta.title} onValue={v => setMeta(o => ({ ...o, title: v }))} /></Field>
              <Field label="Date" id="cs-d"><Input id="cs-d" type="date" value={meta.sheet_date} onValue={v => setMeta(o => ({ ...o, sheet_date: v }))} /></Field>
              <Field label="Checked by" id="cs-c"><Input id="cs-c" value={meta.checked_by} onValue={v => setMeta(o => ({ ...o, checked_by: v }))} placeholder="Name" /></Field>
              <Field label="Building code" id="cs-bc" wide hint="Use NBC 2016 where the authority's bye-laws still call for it"><Select id="cs-bc" value={inp.code || s.building_code || "nbcs2026"} onValue={v => set("code", v)} options={Object.entries(C.CODES).map(([k, v]) => [k, v.name])} /></Field>
            </div>
            {d && <p class="small">In the register as <a class="mono" href={`#/projects/${p.id}?tab=drawings`}>{d.number}</a>{revs.length ? `, latest ${revs[revs.length - 1].rev}` : ""}.</p>}
          </Panel>
          {FLOOR_KINDS.includes(c.kind) && <BuildingPanel b={inp.bldg} onChange={setBldg} shared={!!p} projectName={p?.name} />}
          <F inp={inp} set={set} setInp={setInp} kind={c.kind} />
          <Panel title="Notes"><Textarea aria-label="Notes printed on the sheet" rows={3} value={meta.notes} onValue={v => setMeta(o => ({ ...o, notes: v }))} placeholder="Assumptions, references to drawings, anything the checker should know" /></Panel>
        </div>
        <div class="calc-doc">
          <DocSheet s={s} docRef={ref} title="Design Calculation" class="calc-sheet"
            meta={[["No.", `${p?.number ? p.number + " " : ""}${c.number || ""}`], ["Date", fmtDateDoc(meta.sheet_date || todayIso())], ...(d ? [["Register", d.number], ["Rev", revs[revs.length - 1]?.rev || "—"]] : [])]}>
            <section class="doc-parties"><div><h4>Project</h4><b>{p?.name || "—"}</b>{p?.location && <div>{p.location}</div>}</div><div><h4>Subject</h4><b>{meta.title}</b>{meta.title !== C.KINDS[c.kind].name && <div>{C.KINDS[c.kind].name}</div>}</div></section>
            <Sheet inp={inp} />
            {dwgs.map(d => <section class="doc-sec calc-dwg pdf-new-page"><h3>{d.title}</h3><div class="calc-svg" dangerouslySetInnerHTML={{ __html: toSvg(d) }} /><p class="small">{d.note} The DXF download opens in AutoCAD or any CAD program, in millimetres, on layers by service{dwgs.length > 1 ? `; all ${dwgs.length} diagrams are in the one file` : ""}.</p></section>)}
            <Refs kind={c.kind} inp={inp} />
            {meta.notes && <section class="doc-sec"><h3>Notes</h3><p class="prewrap">{meta.notes}</p></section>}
            <p class="doc-key">Code values used are listed on this sheet. Confirm them against the current edition of the code and the authority's requirements before issue.{(inp.code || s.building_code || "nbcs2026") === "nbcs2026" ? " SP 7:2026 replaced NBC 2016 on 30 April 2026 and applies where adopted by the State; default values are those of NBC 2016 and the IS standards, to be confirmed against SP 7:2026." : ""}</p>
            <section class="calc-sign"><div><h4>Prepared by</h4><div class="sig-space" /><div class="sig-line">{X.member[c.prepared_by]?.name || ""}</div></div><div><h4>Checked by</h4><div class="sig-space" /><div class="sig-line">{meta.checked_by || ""}</div></div></section>
          </DocSheet>
        </div>
      </div>
      {sheets && <DrawingSheets c={c} p={p} inp={inp} set={set} dwgs={dwgs} meta={meta} revs={revs} d={d} onClose={() => setSheets(false)} />}
      {issue && <IssueCalc c={c} p={p} title={meta.title} docRef={ref} onClose={() => setIssue(false)} />}
    </>
  );
}

// ------------------------------------------------------------------ drawing sheets A0 to A3, with the firm's title block
const NOTES = {
  E: ["Read with the architectural layouts and the calculation sheet.", "Schematic; not to scale. Do not scale off this drawing.", "Wiring: PVC-insulated FRLS copper conductors to IS 694 in rigid PVC conduit, with an earth wire of the same size as the phase conductor.", "Final circuits protected by type C MCBs; a 30 mA RCCB on every distribution board.", "Cable sizes, MCB ratings and loads as the calculation sheet. Confirm the supply arrangement with Goa Electricity Department.", "Installation to IS 732 and the CEA Safety Regulations; earthing to IS 3043."],
  P: ["Read with the architectural layouts and the calculation sheet.", "Schematic; not to scale. Levels in metres above ground floor.", "Pipe sizes are nominal bores, as the calculation sheet.", "Pressure test all water supply pipes at 1.5 times the working pressure before concealing."],
  FP: ["Read with the architectural layouts and the calculation sheet.", "Schematic; not to scale. Levels in metres above ground floor.", "Design to SP 7:2026 (NBCS 2026) Part F, or NBC 2016 where the fire authority applies it.", "Pipes, valves, pumps and fittings of approved make; test as the code and the fire authority require."],
  M: ["Read with the architectural layouts and the calculation sheet.", "Schematic; not to scale.", "Duct sizes are clear internal dimensions, as the calculation sheet."]
};
function DrawingSheets({ c, p, inp, set, dwgs, meta, revs, d, onClose }) {
  const { X } = useStore();
  const s = X.s, role = C.KINDS[c.kind].role;
  const last = revs[revs.length - 1];
  const base = p ? `${(p.info_code || p.number || "PRJ").toString().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)}-${(s.originator_code || "IMI").toUpperCase()}-ZZ-ZZ-DR-${role}-0001` : `${c.number}-DR-01`;
  const [o, setO] = useState(() => ({ size: "a1", number: base, rev: last?.rev || "P01", status: last?.suitability || "S2", drawn: X.member[c.prepared_by]?.name || "", checked: meta.checked_by || "", approved: "", notes: (NOTES[role] || NOTES.E).join("\n"), skip: [], ...(inp.sheet || {}) }));
  const up = (k, v) => setO(x => ({ ...x, [k]: v }));
  const chosen = dwgs.filter(dw => !(o.skip || []).includes(dw.title));
  const numFor = i => { const m = /^(.*?)(\d+)$/.exec(o.number || ""); return m ? m[1] + String(+m[2] + i).padStart(m[2].length, "0") : `${o.number}-${i + 1}`; };
  const build = async () => {
    const { sheetModel } = await import("../lib/drawsheet.js");
    set("sheet", o);
    const cl = X.client?.[p?.client_id];
    return chosen.map((dw, i) => sheetModel(dw, { size: o.size, index: i, total: chosen.length, meta: {
      firm: s.name || "IMI Design", tagline: s.tagline, address: [s.address, s.city, s.pincode].filter(Boolean).join(", "), phone: s.phone, email: s.email, website: s.website,
      client: cl?.name || "", project: p?.name || meta.title, location: p?.location || "", number: numFor(i), rev: o.rev, status: `${o.status} · ${SUIT[o.status]?.label || ""}`,
      date: fmtDateDoc(meta.sheet_date || todayIso()), drawn: o.drawn, checked: o.checked, approved: o.approved,
      revs: revs.map(r => ({ rev: r.rev, date: fmtDateDoc(r.rev_date), description: r.description || "", by: (X.member[r.by_member]?.name || "").split(" ").map(w => w[0]).join("") })),
      notes: [...String(o.notes || "").split("\n").map(x => x.trim()).filter(Boolean), ...(dw.note ? [dw.note] : []), `Calculation ${p?.number ? p.number + " " : ""}${c.number}${d ? ` (${d.number})` : ""}.`] } }));
  };
  const openPrint = async () => {
    const { sheetSvg } = await import("../lib/drawsheet.js");
    const list = await build();
    const [W, H] = [list[0].W, list[0].H];
    const w = window.open("", "_blank");
    if (!w) return toast("Allow pop-ups for this site to open the drawing sheets.", true);
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${(p?.name || meta.title).replace(/</g, "")} — drawings</title><style>
      @page { size: ${W}mm ${H}mm; margin: 0 } html, body { margin: 0; background: #e5e7eb }
      .sh { width: ${W}mm; height: ${H}mm; margin: 0 auto 10mm; background: #fff; break-after: page; page-break-after: always; box-shadow: 0 2px 12px rgba(0,0,0,.15) }
      .sh svg { display: block; width: 100%; height: 100% }
      .bar { position: sticky; top: 0; background: #0e1a2b; color: #fff; font: 14px Arial, sans-serif; padding: 10px 16px; display: flex; gap: 12px; align-items: center; z-index: 2 }
      .bar button { font: inherit; padding: 6px 14px; border: 0; border-radius: 4px; background: #d71920; color: #fff; cursor: pointer }
      @media print { html, body { background: #fff } .sh { margin: 0; box-shadow: none } .bar { display: none } }
    </style></head><body><div class="bar"><b>${list.length} ${list[0].label} sheet${list.length === 1 ? "" : "s"}</b><span>Print, or choose "Save as PDF" as the printer. Set the paper size to ${list[0].label} and margins to none.</span><button onclick="print()">Print / save PDF</button></div>${list.map(sh => `<section class="sh">${sheetSvg(sh)}</section>`).join("")}</body></html>`);
    w.document.close();
  };
  const dxf = async () => {
    const { sheetsDxf } = await import("../lib/drawsheet.js");
    const list = await build();
    const blob = new Blob([sheetsDxf(list)], { type: "application/dxf" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = safeFile(`${o.number} ${p?.name || ""} ${list[0].label}`) + ".dxf"; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  return (
    <Modal title="Drawing sheets" onClose={onClose} size="wide"
      footer={<><span class="small muted">{chosen.length} sheet{chosen.length === 1 ? "" : "s"} on {PAPER_LABEL[o.size]}</span><div class="row"><Button onClick={onClose}>Close</Button><Button disabled={!chosen.length} onClick={() => dxf().catch(e => toast(e.message, true))}>Download DXF</Button><Button kind="primary" disabled={!chosen.length} onClick={() => openPrint().catch(e => toast(e.message, true))}>Open sheets to print or save PDF</Button></div></>}>
      <p class="small">Each drawing goes on its own landscape sheet with the border, zone grid, your title block (firm, client, project, drawing title, number, revision, status, scale, date, drawn, checked and approved), a revisions table, notes and a signature box. The DXF has the same sheets at full paper size, in millimetres, ready to plot.</p>
      <div class="fields">
        <Field label="Paper size" id="ds-sz" wide><div class="seg-row" role="radiogroup" aria-label="Paper size">{Object.entries(PAPER_LABEL).map(([k, l]) => <button type="button" role="radio" aria-checked={o.size === k} class={cx("seg-btn", o.size === k && "on")} onClick={() => up("size", k)}>{l}</button>)}</div></Field>
        <Field label="First drawing number" id="ds-no" wide><Input id="ds-no" class="mono" value={o.number} onValue={v => up("number", v)} /></Field>
        <Field label="Revision" id="ds-rv"><Input id="ds-rv" class="mono" value={o.rev} onValue={v => up("rev", v)} /></Field>
        <Field label="Status" id="ds-st"><Select id="ds-st" value={o.status} onValue={v => up("status", v)} options={SUIT_OPTIONS} /></Field>
        <Field label="Drawn by" id="ds-dr"><Input id="ds-dr" value={o.drawn} onValue={v => up("drawn", v)} /></Field>
        <Field label="Checked by" id="ds-ch"><Input id="ds-ch" value={o.checked} onValue={v => up("checked", v)} /></Field>
        <Field label="Approved by" id="ds-ap"><Input id="ds-ap" value={o.approved} onValue={v => up("approved", v)} /></Field>
        <Field label="General notes" id="ds-nt" wide hint="One note per line. Each sheet also gets its drawing's own note and the calculation reference."><Textarea id="ds-nt" rows={5} value={o.notes} onValue={v => up("notes", v)} /></Field>
      </div>
      <h3 class="small" style="margin-top:12px">Drawings</h3>
      <ul class="checklist">{dwgs.map((dw, i) => { const on = !(o.skip || []).includes(dw.title); return <li><label class="check"><input type="checkbox" checked={on} onChange={e => up("skip", e.currentTarget.checked ? (o.skip || []).filter(x => x !== dw.title) : [...(o.skip || []), dw.title])} /> <span>{dw.title}{on ? <small class="muted mono"> · {numFor(chosen.indexOf(dw))}</small> : null}</span></label></li>; })}</ul>
    </Modal>
  );
}
const PAPER_LABEL = { a0: "A0 (1189 × 841)", a1: "A1 (841 × 594)", a2: "A2 (594 × 420)", a3: "A3 (420 × 297)" };


/** render the sheet as a PDF, upload it and record it as a revision of a CA document in the register */
function IssueCalc({ c, p, title, docRef, onClose }) {
  const { data, X } = useStore();
  const d = X.drawing?.[c.drawing_id];
  const revs = d ? (X.revsOf[d.id] || []) : [];
  const useIso = X.s.iso19650 !== false;
  const [code, setCode] = useState(revs[revs.length - 1]?.suitability || "S3");
  const [desc, setDesc] = useState(revs.length ? "" : "First issue");
  const [busy, setBusy] = useState(false);
  const legacy = revs.some(r => !/^[PC]\d+$/i.test(String(r.rev || "")));
  const rev = useIso && !legacy ? nextRevCode(revs, code) : (revs.length ? "R" + revs.length : "R0");
  const go2 = async () => {
    setBusy(true);
    try {
      let drawing = d;
      if (!drawing) {
        const role = C.KINDS[c.kind].role;
        const f = { volume: "ZZ", level: "ZZ", doc_type: "CA", role, seq: "" };
        f.seq = nextSeq(data.drawings, p, X.s, f);
        const number = useIso ? isoName(p, X.s, f) : nextLocal(`${p.number || "P"}-CA-`, data.drawings.filter(x => x.project_id === p.id).map(x => x.number));
        const row = { project_id: p.id, number, title, discipline: X.s.disciplines.some(x => x[0] === DISC_OF[role]) ? DISC_OF[role] : X.s.disciplines[0][0], scale: null, sheet_size: "A4", status: "in_progress", ...(useIso ? f : {}) };
        drawing = await db.insert("drawings", row);
        if (!drawing) throw new Error("Couldn't add it to the register.");
        await db.update("calc_sheets", c.id, { drawing_id: drawing.id });
      }
      const b64 = await pdfBase64(docRef.current);
      const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
      const file = new File([bytes], safeFile(`${drawing.number} ${rev} ${title}`) + ".pdf", { type: "application/pdf" });
      const fr = await uploadFile(file, { projectId: p.id, kind: "drawing", folder: "drawings" });
      if (!fr) throw new Error("Upload failed.");
      const ok = await db.insert("drawing_revisions", { drawing_id: drawing.id, rev, rev_date: todayIso(), description: desc || null, file_id: fr.id, by_member: S.me?.id || null, ...(useIso ? { suitability: code } : {}) }, `${drawing.number} ${rev} added to the register`);
      if (ok && useIso) { const st = statusFor(code, drawing.status); if (st !== drawing.status) await db.update("drawings", drawing.id, { status: st }); }
      if (ok) onClose();
    } catch (e) { toast(e.message || "Couldn't issue the sheet.", true); }
    setBusy(false);
  };
  return (
    <Modal title={d ? `New revision of ${d.number}` : "Add to drawing register"} size="narrow" onClose={onClose}
      footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={go2}>{busy ? "Making PDF…" : `Issue ${rev}`}</Button></div></>}>
      <p class="small">{d ? <>The sheet is saved as a PDF and added as revision <b class="mono">{rev}</b>.</> : <>A calculation document (type CA) is added to {p.name}'s register with this sheet as revision <b class="mono">{rev}</b>. You can then issue it on an issue sheet like any drawing.</>}</p>
      <div class="fields">
        {useIso && <Field label="Status code" id="ic-s" wide><Select id="ic-s" value={code} onValue={setCode} options={SUIT_OPTIONS} /></Field>}
        <Field label="What changed" id="ic-d" wide><Input id="ic-d" value={desc} onValue={setDesc} placeholder="e.g. Occupancy revised to 64" /></Field>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ input forms
const RowDel = ({ onClick }) => <button type="button" class="link sm" onClick={onClick} aria-label="Remove row">Remove</button>;
const upd = (setInp, i, k, v) => setInp(o => ({ ...o, rows: o.rows.map((x, j) => j === i ? { ...x, [k]: v } : x) }));
const del = (setInp, i) => setInp(o => ({ ...o, rows: o.rows.filter((_, j) => j !== i) }));
const add = (setInp, row) => setInp(o => ({ ...o, rows: [...(o.rows || []), row] }));
const NI = ({ v, on, label, w }) => <NumInput aria-label={label} class={cx("calc-num", w)} value={v} onValue={on} />;

function WaterForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Occupancy" info={PANEL_INFO["WaterForm|Occupancy"]} actions={<Button size="small" onClick={() => add(setInp, { use: "res", label: C.USE.res.label, per: "person", count: "", lpcd: 135 })}>Add row</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Select aria-label="Use" value={x.use} onValue={v => setInp(o => ({ ...o, rows: o.rows.map((y, j) => j === i ? { ...y, use: v, label: C.USE[v].label, per: C.USE[v].per, lpcd: C.USE[v].lpcd || y.lpcd } : y) }))} options={C.USES.map(([k, l]) => [k, l])} />
            <Input aria-label="Description" value={x.label} onValue={v => upd(setInp, i, "label", v)} />
            <label class="calc-inl"><NI label="Number" v={x.count} on={v => upd(setInp, i, "count", v)} /><span>{x.per}s</span></label>
            <label class="calc-inl"><NI label="Litres per day each" v={x.lpcd} on={v => upd(setInp, i, "lpcd", v)} /><span>L/{x.per}/day</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">Rates are the IS 1172 / NBC 2016 Part 9 values. Residences: 135 L for middle-income and lower housing, 150 to 200 in cities over 1 lakh. Persons per flat: 1BHK 4, 2BHK 5, 3BHK 6, 4BHK and above 7.</p>
      </Panel>
      <Panel title="Storage and pumping" info={PANEL_INFO["WaterForm|Storage and pumping"]}>
        <div class="fields">
          <Field label="Underground sump" id="w-ug" hint="Days of daily demand"><NumInput id="w-ug" value={inp.ug_days} onValue={v => set("ug_days", v)} /></Field>
          <Field label="Overhead tank" id="w-oh" hint="Days of daily demand"><NumInput id="w-oh" value={inp.oh_days} onValue={v => set("oh_days", v)} /></Field>
          <Field label="Fire reserve in the sump" id="w-fr" hint="Litres, 0 if separate"><NumInput id="w-fr" value={inp.fire_reserve} onValue={v => set("fire_reserve", v)} /></Field>
          <Field label="Round tanks up to" id="w-rt" hint="Litres"><NumInput id="w-rt" value={inp.round_to} onValue={v => set("round_to", v)} /></Field>
          <Field label="Fill overhead tank in" id="w-fh" hint="Hours, sets the transfer pump"><NumInput id="w-fh" value={inp.fill_hours} onValue={v => set("fill_hours", v)} /></Field>
        </div>
      </Panel>
      <Panel title="Hot water" info={PANEL_INFO["WaterForm|Hot water"]}>
        <div class="fields">
          <Field label="People using hot water" id="w-hp"><NumInput id="w-hp" value={inp.hot_people} onValue={v => set("hot_people", v)} /></Field>
          <Field label="Hot water per person" id="w-hl" hint="Litres a day at 40 to 60 °C"><NumInput id="w-hl" value={inp.hot_lpcd} onValue={v => set("hot_lpcd", v)} /></Field>
        </div>
      </Panel>
    </>
  );
}

function FixtureGrid({ list, inp, setInp, extraKey, extraLabel, cols = [] }) {
  return (
    <div class="scroll"><table class="tbl compact calc-grid">
      <thead><tr><th>Pipe / stack</th>{cols.map(([, l]) => <th>{l}</th>)}{list.map(([k, l]) => <th title={l}>{l.split(" (")[0]}</th>)}<th>{extraLabel}</th><th /></tr></thead>
      <tbody>{(inp.rows || []).map((x, i) => (
        <tr><td><Input aria-label="Name" value={x.name} onValue={v => upd(setInp, i, "name", v)} /></td>
          {cols.map(([k, l]) => <td><NI label={l} v={x[k]} on={v => upd(setInp, i, k, v)} /></td>)}
          {list.map(([k, l]) => <td><NI label={l} v={x[k]} on={v => upd(setInp, i, k, v)} /></td>)}
          <td><NI label={extraLabel} v={x[extraKey]} on={v => upd(setInp, i, extraKey, v)} /></td>
          <td>{inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}</td></tr>))}</tbody>
    </table></div>
  );
}
function UnitValues({ list, inp, set, defaults, title }) {
  const units = inp.units || {};
  return (
    <details class="calc-units"><summary>{title}</summary>
      <div class="calc-unit-grid">{list.map(row => <label><span>{row[1]}</span><NumInput aria-label={row[1]} value={units[row[0]] ?? defaults[row[0]]} onValue={v => set("units", { ...units, [row[0]]: v })} /></label>)}</div>
      {Object.keys(units).length > 0 && <button type="button" class="link sm" onClick={() => set("units", {})}>Back to the code values</button>}
    </details>
  );
}
/** Indian or International design basis: switching resets the code values to that basis */
function BasisPicker({ kind, inp, setInp }) {
  return (
    <Field label="Design basis" id="cb-b" wide hint={(BASIS_HINT[kind] || BASIS_HINT.water)[inp.basis === "intl" ? 1 : 0]}>
      <Select id="cb-b" value={inp.basis || "india"} onValue={v => setInp(o => {
        const n = { ...o, ...C.basisPatch(kind, v) };
        if (kind === "fire") n.rows = (o.rows || []).map(x => ({ ...x, hazard: C.HAZARDS[n.standard].list.some(h => h[0] === x.hazard) ? x.hazard : C.HAZARDS[n.standard].list[1][0] }));
        return n;
      })} options={Object.keys(C.BASES).map(k => [k, k === "intl" ? "International" : "Indian"])} />
    </Field>
  );
}
const BASIS_HINT = {
  water: ["NBC 2016 / SP 7:2026 with the IS standards", "IPC for plumbing; NFPA 13 and NFPA 14 for fire"],
  alarm: ["IS 2189", "NFPA 72"],
  elecload: ["IS 732, IS 1180 and Indian demand-factor practice", "IEC 60364 / BS 7671 practice"],
  cable: ["IS 732 / IS 7098 ratings", "IEC 60364-5-52 / BS 7671 ratings"],
  lighting: ["IS 3646 illuminance", "EN 12464-1 illuminance"],
  earthing: ["IS 3043 electrode formula", "BS 7430 electrode formula"],
  hvacload: ["ISHRAE practice", "ASHRAE 62.1 outdoor air"],
  vent: ["Air changes; NBCS 2026 Part F 4.6.2 for fire", "ASHRAE 62.1 exhaust and outdoor-air rates"]
};
const UseSelect = ({ inp, set, id }) => <Field label="Use" id={id}><Select id={id} value={inp.use || "private"} onValue={v => set("use", v)} options={[["private", "Private (homes, flats)"], ["public", "Public (offices, hotels, schools)"]]} /></Field>;

function PipeForm({ inp, set, setInp, kind }) {
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["PipeForm|Basis"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          <UseSelect inp={inp} set={set} id="p-u" />
          <Field label="Pipe" id="p-m"><Select id="p-m" value={inp.material} onValue={v => set("material", v)} options={Object.entries(C.PIPES).map(([k, v]) => [k, v.name])} /></Field>
          <Field label="Maximum velocity" id="p-v" hint={inp.basis === "intl" ? "m/s; IPC 2.4 cold, 1.5 hot" : "m/s"}><NumInput id="p-v" value={inp.vmax} onValue={v => set("vmax", v)} /></Field>
        </div>
        <UnitValues list={C.WSFU} inp={inp} set={set} defaults={C.wsfuDefaults(inp.basis, inp.use)} title="Fixture unit values" />
      </Panel>
      <Panel title="Pressure along the run" info={PANEL_INFO["PipeForm|Pressure along the run"]}>
        <div class="field wide"><label class="check" for="p-pa"><input id="p-pa" type="checkbox" checked={!!inp.path} onChange={e => set("path", e.currentTarget.checked)} /> <span>The pipes below run in order from the source to the farthest outlet: check the pressure along the run</span></label></div>
        {inp.path && <div class="fields">
          <Field label="Pressure at the start" id="p-sh" hint="m: tank outlet height above the first pipe, or the pump's delivery pressure"><NumInput id="p-sh" value={inp.start_head} onValue={v => set("start_head", v)} /></Field>
          <Field label="Fittings allowance" id="p-fa" hint="% added to lengths"><NumInput id="p-fa" value={inp.fittings_pct} onValue={v => set("fittings_pct", v)} /></Field>
          <Field label="Minimum at outlet" id="p-mn" hint={inp.basis === "intl" ? "m; IPC 15 psi = 10.5 m" : "m"}><NumInput id="p-mn" value={inp.min_pressure} onValue={v => set("min_pressure", v)} /></Field>
          <Field label="Maximum" id="p-mx" hint={inp.basis === "intl" ? "m; IPC 80 psi = 56 m" : "m"}><NumInput id="p-mx" value={inp.max_pressure} onValue={v => set("max_pressure", v)} /></Field>
        </div>}
      </Panel>
      <Panel title="Pipes to size" info={PANEL_INFO["PipeForm|Pipes to size"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", length: "", rise: "" })}>Add pipe</Button>}>
        <p class="hint">For each pipe: its length (horizontal and vertical), how far it rises (+) or drops (−), and the number of each fixture it serves downstream.</p>
        <FixtureGrid list={C.WSFU} inp={inp} setInp={setInp} extraKey="extra_fu" extraLabel="Extra FU" cols={[["length", "Length m"], ["rise", "Rise m"]]} />
      </Panel>
    </>
  );
}

function PumpForm({ inp, set }) {
  const p = C.PIPES[inp.material] || C.PIPES.cpvc;
  return (
    <Panel title="Pump" info={PANEL_INFO["PumpForm|Pump"]}>
      <div class="fields">
        <Field label="Pump" id="u-p" wide><Input id="u-p" value={inp.purpose} onValue={v => set("purpose", v)} /></Field>
        <Field label="Flow" id="u-f" hint="m³/h"><NumInput id="u-f" value={inp.flow_m3h} onValue={v => set("flow_m3h", v)} /></Field>
        <Field label="Sump low water level" id="u-sl" hint="m from ground, e.g. -6.5"><NumInput id="u-sl" value={inp.sump_level} onValue={v => set("sump_level", v)} /></Field>
        <Field label="Delivery level" id="u-dl" hint="m from ground: tank inlet or highest outlet"><NumInput id="u-dl" value={inp.delivery_level} onValue={v => set("delivery_level", v)} /></Field>
        <Field label="Or static head" id="u-s" hint="m, used if the levels are blank"><NumInput id="u-s" value={inp.static} onValue={v => set("static", v)} /></Field>
        <Field label="Pipe length" id="u-l" hint="m, all of it: suction, vertical and horizontal delivery"><NumInput id="u-l" value={inp.length} onValue={v => set("length", v)} /></Field>
        <Field label="Fittings allowance" id="u-fa" hint="% added to the length"><NumInput id="u-fa" value={inp.fittings_pct} onValue={v => set("fittings_pct", v)} /></Field>
        <Field label="Residual pressure" id="u-r" hint="m at the outlet; 0 into a tank"><NumInput id="u-r" value={inp.residual} onValue={v => set("residual", v)} /></Field>
        <Field label="Pipe" id="u-m"><Select id="u-m" value={inp.material} onValue={v => set("material", v)} options={Object.entries(C.PIPES).map(([k, v]) => [k, v.name])} /></Field>
        <Field label="Pipe size" id="u-d"><Select id="u-d" value={String(inp.dn || "")} onValue={v => set("dn", v)} placeholder="Choose by velocity" options={p.id.map(([dn]) => [String(dn), `${dn} mm`])} /></Field>
        <Field label="Pump efficiency" id="u-e" hint="%"><NumInput id="u-e" value={inp.efficiency} onValue={v => set("efficiency", v)} /></Field>
        <Field label="Safety margin on head" id="u-sm" hint="%"><NumInput id="u-sm" value={inp.margin_pct} onValue={v => set("margin_pct", v)} /></Field>
      </div>
    </Panel>
  );
}

function DrainForm({ inp, set, setInp, kind }) {
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["DrainForm|Basis"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          {inp.basis === "intl" && <UseSelect inp={inp} set={set} id="d-u" />}
          <Field label="Smallest pipe for a WC" id="d-w" hint="mm"><NumInput id="d-w" value={inp.min_wc_dn} onValue={v => set("min_wc_dn", v)} /></Field>
        </div>
        <UnitValues list={C.DFU} inp={inp} set={set} defaults={C.dfuDefaults(inp.basis, inp.use)} title="Drainage fixture unit values" />
      </Panel>
      <Panel title="Stacks, branches and drains" info={PANEL_INFO["DrainForm|Stacks, branches and drains"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", type: "stack", storeys: 3 })}>Add row</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Name" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. SS-1" />
            <Select aria-label="Type" value={x.type} onValue={v => upd(setInp, i, "type", v)} options={[["stack", "Soil / waste stack"], ["branch", "Horizontal branch"], ["drain", "Building drain / sewer"]]} />
            {x.type === "stack" && <label class="calc-inl"><NI label="Storeys" v={x.storeys} on={v => upd(setInp, i, "storeys", v)} /><span>storeys</span></label>}
            {x.type === "drain" && <Select aria-label="Fall" value={String(x.slope || "100")} onValue={v => upd(setInp, i, "slope", v)} options={[["100", "Fall 1 in 100"], ["50", "Fall 1 in 50"], ["25", "Fall 1 in 25"]]} />}
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">Fixtures served by each row:</p>
        <FixtureGrid list={C.DFU} inp={inp} setInp={setInp} extraKey="extra_dfu" extraLabel="Extra DFU" />
      </Panel>
    </>
  );
}

function FireForm({ inp, set, setInp }) {
  const std = inp.standard || "is15105";
  const H = C.HAZARDS[std].list;
  const ov = inp.overrides || {};
  const setOv = (k, f, v) => set("overrides", { ...ov, [k]: { ...(ov[k] || {}), [f]: v } });
  return (
    <>
      <Panel title="Sprinklers" info={PANEL_INFO["FireForm|Sprinklers"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", hazard: H[0][0], length: "", width: "" })}>Add area</Button>}>
        <div class="fields"><BasisPicker kind="fire" inp={inp} setInp={setInp} /><Field label="Sprinklers to" id="f-s"><Select id="f-s" value={std} onValue={v => setInp(o => ({ ...o, standard: v, overrides: {}, rows: (o.rows || []).map(x => ({ ...x, hazard: C.HAZARDS[v].list.some(h => h[0] === x.hazard) ? x.hazard : C.HAZARDS[v].list[1][0] })) }))} options={[["is15105", "IS 15105"], ["nfpa13", "NFPA 13"]]} /></Field></div>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Area name" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Basement" /> {BL.hasFloors(inp.bldg) && <FloorSelect b={inp.bldg} value={x.floor} onValue={v => upd(setInp, i, "floor", v)} />}
            <Select aria-label="Hazard" value={x.hazard} onValue={v => upd(setInp, i, "hazard", v)} options={H.map(h => [h[0], h[1]])} />
            <label class="calc-inl"><NI label="Length" v={x.length} on={v => upd(setInp, i, "length", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Width" v={x.width} on={v => upd(setInp, i, "width", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Or area" v={x.area} on={v => upd(setInp, i, "area", v)} /><span>m² if irregular</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <details class="calc-units"><summary>Hazard values ({C.HAZARDS[std].name})</summary>
          <div class="scroll"><table class="tbl compact"><thead><tr><th>Hazard</th><th>m²/head</th><th>Spacing m</th><th>mm/min</th><th>Area m²</th><th>Minutes</th>{std === "nfpa13" && <th>Hose L/min</th>}</tr></thead>
            <tbody>{H.map(h => { const v = C.hazardOf(std, h[0]), o = ov[h[0]] || {}; return <tr><td>{h[1]}</td>{["cov", "spacing", "density", "area", "duration", ...(std === "nfpa13" ? ["hose"] : [])].map(f => <td><NI label={`${h[1]} ${f}`} v={o[f] ?? v[f]} on={val => setOv(h[0], f, val)} /></td>)}</tr>; })}</tbody></table></div>
        </details>
      </Panel>
      <Panel title="Risers, hose reels and hydrants" info={PANEL_INFO["FireForm|Risers, hose reels and hydrants"]}>
        <div class="fields">
          <Field label="Floors served" id="f-fl" hint={BL.hasFloors(inp.bldg) ? `Including basements; blank for all ${BL.levels(inp.bldg).count} building floors` : "Including basements"}><NumInput id="f-fl" value={inp.floors} placeholder={BL.hasFloors(inp.bldg) ? String(BL.levels(inp.bldg).count) : ""} onValue={v => set("floors", v)} /></Field>
          <Field label="Risers / downcomers" id="f-r"><NumInput id="f-r" value={inp.risers} onValue={v => set("risers", v)} /></Field>
          <Field label="Hose reels per floor" id="f-hr" hint="Blank: one at each riser"><NumInput id="f-hr" value={inp.reels_per_floor} onValue={v => set("reels_per_floor", v)} /></Field>
          <Field label="Building perimeter" id="f-pe" hint="m, for yard hydrants; 0 if none"><NumInput id="f-pe" value={inp.perimeter} onValue={v => set("perimeter", v)} /></Field>
          <Field label="Yard hydrant spacing" id="f-ys" hint="m"><NumInput id="f-ys" value={inp.yard_spacing} onValue={v => set("yard_spacing", v)} /></Field>
          {std === "nfpa13" && <>
            <div class="field wide"><label class="check" for="f-sp"><input id="f-sp" type="checkbox" checked={inp.sprinklered !== false} onChange={e => set("sprinklered", e.currentTarget.checked)} /> <span>Building fully sprinklered (NFPA 14 limits the standpipe demand to 1,000 gpm)</span></label></div>
            <Field label="Top hose outlet above the fire pump" id="f-th" hint="m"><NumInput id="f-th" value={inp.top_outlet_height} onValue={v => set("top_outlet_height", v)} /></Field>
            <Field label="Friction, pump to top outlet" id="f-ff" hint="m, from the hydraulic calculation"><NumInput id="f-ff" value={inp.fire_friction} onValue={v => set("fire_friction", v)} /></Field>
          </>}
          <Field label={`System required by ${code(inp).fire}`} id="f-nb" wide hint="e.g. Downcomer, 25,000 L terrace tank, 900 L/min terrace pump"><Input id="f-nb" value={inp.nbc_note} onValue={v => set("nbc_note", v)} /></Field>
        </div>
      </Panel>
    </>
  );
}
function RiserForm({ inp, set, setInp, kind }) {
  const flat = inp.flat || {};
  const bl = BL.hasFloors(inp.bldg);
  const flatsOn = f => { const d = inp.fdata?.[f.id]?.flats; return d === undefined ? f.level > 0 : !!d; };
  return (
    <>
      <Panel title="Building" info={PANEL_INFO["RiserForm|Building"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          <UseSelect inp={inp} set={set} id="r-u" />
          {!bl && <Field label="Floors with flats" id="r-fl"><NumInput id="r-fl" value={inp.floors} onValue={v => set("floors", v)} /></Field>}
          {!bl && <Field label="Floor to floor height" id="r-ff" hint="m"><NumInput id="r-ff" value={inp.ffh} onValue={v => set("ffh", v)} /></Field>}
          {!bl && <Field label="Lowest flat floor level" id="r-fi" hint="m above ground, e.g. 3 above a 3 m stilt"><NumInput id="r-fi" value={inp.first_level} onValue={v => set("first_level", v)} /></Field>}
          <Field label="Overhead tank outlet level" id="r-oh" hint={bl ? `m above ground; blank for 1 m above the terrace (+${C.r(BL.levels(inp.bldg).roof + 1, 2)} m)` : "m above ground; the tank's bottom (worst case: tank nearly empty)"}><NumInput id="r-oh" value={inp.oht_outlet} onValue={v => set("oht_outlet", v)} /></Field>
          <Field label="Highest outlet above floor" id="r-ou" hint="m; shower rose about 2.1"><NumInput id="r-ou" value={inp.outlet_height} onValue={v => set("outlet_height", v)} /></Field>
          <Field label="Risers" id="r-ri" hint="One per flat position, e.g. 4 for N, S, E, W"><NumInput id="r-ri" value={inp.risers} onValue={v => set("risers", v)} /></Field>
        </div>
      </Panel>
      {bl && <Panel title="Floors with flats" info="Tick the floors fed by the riser. Floors set Same as another follow it. By default every floor above ground has flats; untick stilts, shops or floors with their own supply.">
        <div class="pt-flatchk">{BL.owners(inp.bldg).slice().reverse().map(f => <label class="check"><input type="checkbox" checked={flatsOn(f)} onChange={e => setInp(o => ({ ...o, fdata: { ...(o.fdata || {}), [f.id]: { ...(o.fdata?.[f.id] || {}), flats: e.currentTarget.checked } } }))} /> <span>{f.label} <small class="muted">{f.level >= 0 ? "+" : ""}{C.r(f.level, 2)} m</small></span></label>)}</div>
      </Panel>}
      <Panel title="Fixtures in one flat" info={PANEL_INFO["RiserForm|Fixtures in one flat"]}>
        <div class="calc-unit-grid">{C.WSFU.map(([k, l]) => <label><span>{l}</span><NumInput aria-label={l} value={flat[k]} onValue={v => set("flat", { ...flat, [k]: v })} /></label>)}</div>
        <UnitValues list={C.WSFU} inp={inp} set={set} defaults={C.wsfuDefaults(inp.basis, inp.use)} title="Fixture unit values" />
      </Panel>
      <Panel title="Pipes and pressures" info={PANEL_INFO["RiserForm|Pipes and pressures"]}>
        <div class="fields">
          <Field label="Pipe" id="r-m"><Select id="r-m" value={inp.material} onValue={v => set("material", v)} options={Object.entries(C.PIPES).map(([k, v]) => [k, v.name])} /></Field>
          <Field label="Maximum velocity" id="r-v" hint="m/s"><NumInput id="r-v" value={inp.vmax} onValue={v => set("vmax", v)} /></Field>
          <Field label="Header length" id="r-hl" hint="m, tank to the riser tops"><NumInput id="r-hl" value={inp.header_length} onValue={v => set("header_length", v)} /></Field>
          <Field label="Pipe run inside a flat" id="r-bl" hint="m, riser to the farthest outlet"><NumInput id="r-bl" value={inp.branch_length} onValue={v => set("branch_length", v)} /></Field>
          <Field label="Fittings allowance" id="r-fa" hint="% added to lengths"><NumInput id="r-fa" value={inp.fittings_pct} onValue={v => set("fittings_pct", v)} /></Field>
          <Field label="Minimum pressure at outlets" id="r-mn" hint={inp.basis === "intl" ? "m; IPC 15 psi = 10.5 m" : "m; 7 m = 0.7 bar"}><NumInput id="r-mn" value={inp.min_pressure} onValue={v => set("min_pressure", v)} /></Field>
          <Field label="Maximum pressure at outlets" id="r-mx" hint="m; above this, a PRV"><NumInput id="r-mx" value={inp.max_pressure} onValue={v => set("max_pressure", v)} /></Field>
        </div>
      </Panel>
    </>
  );
}
function AlarmForm({ inp, set, setInp, kind }) {
  const intl = inp.basis === "intl";
  const floors = inp.floors || [];
  const setF = (i, k, v) => setInp(o => ({ ...o, floors: o.floors.map((f, j) => j === i ? { ...f, [k]: v } : f), rows: k === "name" ? o.rows.map(x => x.floor === o.floors[i].name ? { ...x, floor: v } : x) : o.rows }));
  const cur = { ...C.DEVICE_CURRENTS, ...(inp.currents || {}) };
  const setFd = (id, k, v) => setInp(o => ({ ...o, fdata: { ...(o.fdata || {}), [id]: { ...(o.fdata?.[id] || {}), [k]: v } } }));
  const setCur = (k, idx, v) => set("currents", { ...(inp.currents || {}), [k]: idx ? [cur[k][0], v] : [v, cur[k][1]] });
  const chk = (id, key, label) => <div class="field wide"><label class="check" for={id}><input id={id} type="checkbox" checked={!!inp[key]} onChange={e => set(key, e.currentTarget.checked)} /> <span>{label}</span></label></div>;
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["AlarmForm|Basis"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          {intl ? chk("a-vo", "voice", "Voice evacuation system (15 minutes of alarm on battery)") : chk("a-ad", "addressable", "Addressable system (no 20-detector limit per zone)")}
          <Field label="Background noise" id="a-am" hint="dB(A) in occupied areas"><NumInput id="a-am" value={inp.ambient} onValue={v => set("ambient", v)} /></Field>
          <Field label="Sounder output" id="a-sd" hint="dB(A) at 1 m, from the datasheet"><NumInput id="a-sd" value={inp.sounder_db} onValue={v => set("sounder_db", v)} /></Field>
          <Field label="Furthest a sounder reaches" id="a-sx" hint="m; indoors 20 to 25 m is safe"><NumInput id="a-sx" value={inp.sounder_max} onValue={v => set("sounder_max", v)} /></Field>
          {intl && <Field label="Heat detector listed spacing" id="a-hl" hint="m, from the listing (15.2 m = 50 ft)"><NumInput id="a-hl" value={inp.heat_listing} onValue={v => set("heat_listing", v)} /></Field>}
        </div>
      </Panel>
      {BL.hasFloors(inp.bldg) ? (
        <Panel title="Exits on each floor" info={PANEL_INFO["AlarmForm|Floors"]}>
          <div class="calc-rows">{BL.owners(inp.bldg).slice().reverse().map(f => (
            <div class="calc-row">
              <b class="pt-fname">{f.label}</b>
              <label class="calc-inl"><NI label={`Exits or staircases on ${f.name}`} v={inp.fdata?.[f.id]?.exits} on={v => setFd(f.id, "exits", v)} /><span>exits / stairs</span></label>
              <label class="calc-inl"><NI label={`Longest walk to an exit on ${f.name}`} v={inp.fdata?.[f.id]?.travel} on={v => setFd(f.id, "travel", v)} /><span>m longest walk to an exit</span></label>
            </div>))}</div>
          <p class="hint">Only floors with their own layout are listed; floors set "Same as" another in Building floors count with it. A call point goes at every exit or staircase; more where the walk is longer than {intl ? "61 m (NFPA 72)" : "30 m (IS 2189)"}.</p>
        </Panel>
      ) : (
      <Panel title="Floors" info={PANEL_INFO["AlarmForm|Floors"]} actions={<Button size="small" onClick={() => setInp(o => ({ ...o, floors: [...(o.floors || []), { name: `Floor ${(o.floors || []).length}`, exits: 1, travel: "" }] }))}>Add floor</Button>}>
        <div class="calc-rows">{floors.map((f, i) => (
          <div class="calc-row">
            <Input aria-label="Floor" value={f.name} onValue={v => setF(i, "name", v)} />
            <label class="calc-inl"><NI label="Typical floors like this one" v={f.repeat} on={v => setF(i, "repeat", v)} /><span>× floors</span></label>
            <label class="calc-inl"><NI label="Exits or staircases" v={f.exits} on={v => setF(i, "exits", v)} /><span>exits / stairs</span></label>
            <label class="calc-inl"><NI label="Longest walk to an exit" v={f.travel} on={v => setF(i, "travel", v)} /><span>m longest walk to an exit</span></label>
            {floors.length > 1 && <RowDel onClick={() => setInp(o => ({ ...o, floors: o.floors.filter((_, j) => j !== i) }))} />}
          </div>))}</div>
        <p class="hint">A call point goes at every exit or staircase; more are added where the walk to one is longer than {intl ? "61 m (NFPA 72)" : "30 m (IS 2189)"}.</p>
      </Panel>
      )}
      <Panel title="Rooms and areas" info={PANEL_INFO["AlarmForm|Rooms and areas"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", floor: BL.hasFloors(inp.bldg) ? (BL.owners(inp.bldg)[0]?.id || "") : (floors[0]?.name || ""), type: "smoke", length: "", width: "", height: 3, corridor: false, sleeping: false })}>Add area</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Area" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Basement car park" />
            {BL.hasFloors(inp.bldg) ? <FloorSelect b={inp.bldg} value={x.floor} onValue={v => upd(setInp, i, "floor", v)} /> : <Select aria-label="Floor" value={x.floor} onValue={v => upd(setInp, i, "floor", v)} options={floors.map(f => [f.name, f.name])} />}
            <Select aria-label="Detector" value={x.type} onValue={v => upd(setInp, i, "type", v)} options={[["smoke", "Smoke detectors"], ["heat", "Heat detectors"], ["none", "No detector (e.g. toilet)"]]} />
            <label class="calc-inl"><NI label="Length" v={x.length} on={v => upd(setInp, i, "length", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Width" v={x.width} on={v => upd(setInp, i, "width", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Or area" v={x.area} on={v => upd(setInp, i, "area", v)} /><span>m²</span></label>
            <label class="calc-inl"><NI label="Ceiling height" v={x.height} on={v => upd(setInp, i, "height", v)} /><span>m high</span></label>
            <label class="calc-inl"><input type="checkbox" checked={!!x.corridor} onChange={e => upd(setInp, i, "corridor", e.currentTarget.checked)} /><span>Corridor</span></label>
            <label class="calc-inl"><input type="checkbox" checked={!!x.sleeping} onChange={e => upd(setInp, i, "sleeping", e.currentTarget.checked)} /><span>Sleeping</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
      </Panel>
      <Panel title="Standby battery" info={PANEL_INFO["AlarmForm|Standby battery"]}>
        <div class="scroll"><table class="tbl compact"><thead><tr><th>Device</th><th>Standby mA each</th><th>Alarm mA each</th></tr></thead>
          <tbody>{[["panel", "Control panel"], ["detector", "Detector"], ["mcp", "Call point"], ["sounder", "Sounder"]].map(([k, l]) => <tr><td>{l}</td><td><NI label={`${l} standby`} v={cur[k][0]} on={v => setCur(k, 0, v)} /></td><td><NI label={`${l} alarm`} v={cur[k][1]} on={v => setCur(k, 1, v)} /></td></tr>)}
            <tr><td>Other loads (total)</td><td><NI label="Other standby" v={inp.other_standby} on={v => set("other_standby", v)} /></td><td><NI label="Other alarm" v={inp.other_alarm} on={v => set("other_alarm", v)} /></td></tr></tbody></table></div>
        <div class="fields">
          {!intl && <Field label="Standby time" id="a-sh" hint="hours"><NumInput id="a-sh" value={inp.standby_hours} onValue={v => set("standby_hours", v)} /></Field>}
          {!intl && <Field label="Alarm time" id="a-at" hint="minutes"><NumInput id="a-at" value={inp.alarm_minutes} onValue={v => set("alarm_minutes", v)} /></Field>}
          <Field label="Safety margin" id="a-mg" hint="% on the capacity"><NumInput id="a-mg" value={inp.margin_pct} onValue={v => set("margin_pct", v)} /></Field>
        </div>
        <p class="hint">Currents are typical values. Replace them with the datasheet figures for the equipment you specify.{intl ? " NFPA 72 sets 24 hours standby and 5 minutes of alarm (15 with voice)." : " IS 2189 does not fix the hours; 24 hours standby and 30 minutes of alarm is common practice."}</p>
      </Panel>
    </>
  );
}
function FireReqForm({ inp, set }) {
  const chk = (id, key, label) => <div class="field wide"><label class="check" for={id}><input id={id} type="checkbox" checked={!!inp[key]} onChange={e => set(key, e.currentTarget.checked)} /> <span>{label}</span></label></div>;
  const o = C.fireReq(inp);
  return (
    <>
      <Panel title="Building" info={PANEL_INFO["FireReqForm|Building"]}>
        <div class="fields">
          <Field label="Occupancy" id="q-o" wide><Select id="q-o" value={inp.occupancy} onValue={v => set("occupancy", v)} options={C.OCCUPANCIES.map(([k, l]) => [k, l])} /></Field>
          <Field label="Building height" id="q-h" hint={BL.hasFloors(inp.bldg) ? <>m, as defined in NBCS 2026. Building floors give {C.r(BL.levels(inp.bldg).aboveGround, 2)} m to the terrace: <button type="button" class="link" onClick={() => set("height", C.r(BL.levels(inp.bldg).aboveGround, 2))}>use it</button></> : "m, as defined in NBCS 2026"}><NumInput id="q-h" value={inp.height} onValue={v => set("height", v)} /></Field>
          <Field label="Largest floor area" id="q-a" hint="m² on any single floor"><NumInput id="q-a" value={inp.floor_area} onValue={v => set("floor_area", v)} /></Field>
          {inp.occupancy === "A-IV" && chk("q-s", "star34", "3 or 4 star hotel")}
          {inp.occupancy === "A-I" && chk("q-k", "kitchen", "The building has a kitchen")}
          {chk("q-b", "basement", "The building has a basement")}
          {chk("q-bs", "basement_spr", "The basement is to be sprinklered")}
          {chk("q-ev", "ev", "Electric vehicle parking or charging in the podium or basement")}
        </div>
      </Panel>
      <Panel title="Pump and tank" info={PANEL_INFO["FireReqForm|Pump and tank"]}>
        <div class="fields">
          <Field label="Duration" id="q-d" hint={o.w ? `minutes, ${o.w.dMin} to ${o.w.dMax} for ${o.level}` : "minutes"}><NumInput id="q-d" value={inp.duration} onValue={v => set("duration", v)} /></Field>
          <Field label="Highest hydrant above the pump" id="q-t" hint="m"><NumInput id="q-t" value={inp.top_hydrant} onValue={v => set("top_hydrant", v)} /></Field>
          <Field label="Lowest hydrant above the pump" id="q-l" hint="m; negative if below"><NumInput id="q-l" value={inp.low_hydrant} onValue={v => set("low_hydrant", v)} /></Field>
          <Field label="Friction, pump to the highest hydrant" id="q-f" hint="m, from the hydraulic calculation"><NumInput id="q-f" value={inp.friction} onValue={v => set("friction", v)} /></Field>
        </div>
      </Panel>
      {BL.hasFloors(inp.bldg) ? <Panel title="Riser diagram"><p class="small">The riser diagram uses the building floors above: each floor at its own level, basements below ground, sprinklers where they are required.</p></Panel> : (
      <Panel title="Riser diagram" info={PANEL_INFO["FireReqForm|Riser diagram"]}>
        <div class="fields">
          <Field label="Floors above ground" id="q-df" hint="Including the ground floor; blank to work out from the height"><NumInput id="q-df" value={inp.dwg_floors} onValue={v => set("dwg_floors", v)} /></Field>
          <Field label="Basements" id="q-db" hint="Blank: 1 if the building has a basement"><NumInput id="q-db" value={inp.dwg_basements} onValue={v => set("dwg_basements", v)} /></Field>
          <Field label="Floor to floor" id="q-dh" hint="m"><NumInput id="q-dh" value={inp.dwg_ffh} onValue={v => set("dwg_ffh", v)} /></Field>
        </div>
      </Panel>
      )}
    </>
  );
}

// ---------- electrical
const chkRow = (x, i, setInp, key, label) => <label class="calc-inl"><input type="checkbox" checked={!!x[key]} onChange={e => upd(setInp, i, key, e.currentTarget.checked)} /><span>{label}</span></label>;
function ElecLoadForm({ inp, set, setInp, kind }) {
  return (
    <>
      <Panel title="Supply" info={PANEL_INFO["ElecLoadForm|Supply"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          <Field label="Supply voltage" id="el-v" hint="V, line to line"><NumInput id="el-v" value={inp.voltage} onValue={v => set("voltage", v)} /></Field>
          <Field label="Power factor" id="el-pf"><NumInput id="el-pf" value={inp.pf} onValue={v => set("pf", v)} /></Field>
          <Field label="Diversity between groups" id="el-dv" hint="% applied to the summed demand"><NumInput id="el-dv" value={inp.diversity} onValue={v => set("diversity", v)} /></Field>
          <Field label="Spare for growth" id="el-sp" hint="%"><NumInput id="el-sp" value={inp.spare_pct} onValue={v => set("spare_pct", v)} /></Field>
          <Field label="HT supply and transformer above" id="el-ht" hint="kVA; below this the utility gives an LT supply"><NumInput id="el-ht" value={inp.ht_kva} onValue={v => set("ht_kva", v)} /></Field>
          <Field label="Transformer loading" id="el-tl" hint="% of rating at maximum demand"><NumInput id="el-tl" value={inp.tx_loading} onValue={v => set("tx_loading", v)} /></Field>
          <Field label="DG set loading" id="el-dl" hint="% of rating"><NumInput id="el-dl" value={inp.dg_loading} onValue={v => set("dg_loading", v)} /></Field>
          {!BL.hasFloors(inp.bldg) && <Field label="Floors on the rising main" id="el-rf" hint="For the riser diagram; 0 for none"><NumInput id="el-rf" value={inp.dwg_floors} onValue={v => set("dwg_floors", v)} /></Field>}
        </div>
      </Panel>
      <Panel title="Loads" info={PANEL_INFO["ElecLoadForm|Loads"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", kind: "power", qty: 1, kw: "", df: "", essential: false })}>Add load</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Load" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Flats" />
            <Select aria-label="Type" value={x.kind} onValue={v => upd(setInp, i, "kind", v)} options={C.LOAD_KINDS.map(([k, l]) => [k, l])} />
            <label class="calc-inl"><NI label="Number" v={x.qty} on={v => upd(setInp, i, "qty", v)} /><span>no.</span></label>
            <label class="calc-inl"><NI label="kW each" v={x.kw} on={v => upd(setInp, i, "kw", v)} /><span>kW each</span></label>
            <label class="calc-inl"><NI label="Demand factor" v={x.df} on={v => upd(setInp, i, "df", v)} /><span>% demand</span></label>
            {chkRow(x, i, setInp, "essential", "On DG")}
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">Leave the demand factor blank for the usual value of the type: lighting 100%, sockets 60%, air conditioning 80%, pumps and lifts 70%. Tick "On DG" for loads the standby generator must carry (lifts, pumps, common lighting, fire systems).</p>
      </Panel>
    </>
  );
}
function CableForm({ inp, set, setInp, kind }) {
  return (
    <Panel title="Circuit" info={PANEL_INFO["CableForm|Circuit"]}>
      <div class="fields">
        <BasisPicker kind={kind} inp={inp} setInp={setInp} />
        <Field label="Supply" id="cb-ph"><Select id="cb-ph" value={String(inp.phases || "3")} onValue={v => setInp(o => ({ ...o, phases: v, voltage: v === "3" ? 415 : 230 }))} options={[["3", "Three phase"], ["1", "Single phase"]]} /></Field>
        <Field label="Voltage" id="cb-v" hint="V"><NumInput id="cb-v" value={inp.voltage} onValue={v => set("voltage", v)} /></Field>
        <Field label="Load" id="cb-kw" hint="kW"><NumInput id="cb-kw" value={inp.kw} onValue={v => set("kw", v)} /></Field>
        <Field label="Power factor" id="cb-pf"><NumInput id="cb-pf" value={inp.pf} onValue={v => set("pf", v)} /></Field>
        <Field label="Route length" id="cb-l" hint="m, one way"><NumInput id="cb-l" value={inp.length} onValue={v => set("length", v)} /></Field>
        <Field label="Conductor" id="cb-m"><Select id="cb-m" value={inp.material} onValue={v => set("material", v)} options={[["cu", "Copper"], ["al", "Aluminium (16 mm² and above)"]]} /></Field>
        <Field label="Insulation" id="cb-i"><Select id="cb-i" value={inp.insulation} onValue={v => set("insulation", v)} options={[["xlpe", "XLPE, 90 °C"], ["pvc", "PVC, 70 °C"]]} /></Field>
        <Field label="Ambient temperature factor" id="cb-ca" hint="1.0 at 30 °C air; 0.87 XLPE / 0.79 PVC at 45 °C"><NumInput id="cb-ca" value={inp.ca} onValue={v => set("ca", v)} /></Field>
        <Field label="Grouping factor" id="cb-cg" hint="1.0 single; about 0.8 for 2, 0.7 for 3 touching on a tray"><NumInput id="cb-cg" value={inp.cg} onValue={v => set("cg", v)} /></Field>
        <Field label="Voltage drop allowed" id="cb-vd" hint="%; 3% lighting, 5% other in IEC 60364-5-52"><NumInput id="cb-vd" value={inp.vd_limit} onValue={v => set("vd_limit", v)} /></Field>
      </div>
    </Panel>
  );
}
function LightingForm({ inp, set, setInp, kind }) {
  const intl = inp.basis === "intl";
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["LightingForm|Basis"]}><div class="fields"><BasisPicker kind={kind} inp={inp} setInp={setInp} /></div></Panel>
      <Panel title="Rooms" info={PANEL_INFO["LightingForm|Rooms"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", type: "office", length: "", width: "", hm: 2.2, lux: "", lumens: 3600, watts: 36, uf: 0.6, mf: 0.8 })}>Add room</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Room" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Office" /> {BL.hasFloors(inp.bldg) && <FloorSelect b={inp.bldg} value={x.floor} onValue={v => upd(setInp, i, "floor", v)} />}
            <Select aria-label="Room type" value={x.type} onValue={v => upd(setInp, i, "type", v)} options={C.LUX.map(r => [r[0], `${r[1]} (${r[intl ? 3 : 2]} lux)`])} />
            <label class="calc-inl"><NI label="Length" v={x.length} on={v => upd(setInp, i, "length", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Width" v={x.width} on={v => upd(setInp, i, "width", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Mounting height above work plane" v={x.hm} on={v => upd(setInp, i, "hm", v)} /><span>m above desk</span></label>
            <label class="calc-inl"><NI label="Lux, blank for the code value" v={x.lux} on={v => upd(setInp, i, "lux", v)} /><span>lux</span></label>
            <label class="calc-inl"><NI label="Lumens per fitting" v={x.lumens} on={v => upd(setInp, i, "lumens", v)} /><span>lm</span></label>
            <label class="calc-inl"><NI label="Watts per fitting" v={x.watts} on={v => upd(setInp, i, "watts", v)} /><span>W</span></label>
            <label class="calc-inl"><NI label="Utilisation factor" v={x.uf} on={v => upd(setInp, i, "uf", v)} /><span>UF</span></label>
            <label class="calc-inl"><NI label="Maintenance factor" v={x.mf} on={v => upd(setInp, i, "mf", v)} /><span>MF</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">Take the utilisation factor from the fitting's photometric table at the room index shown on the sheet (typically 0.4 small rooms to 0.7 large). Maintenance factor 0.8 for clean rooms, 0.7 for dusty ones.</p>
      </Panel>
    </>
  );
}
function EarthingForm({ inp, set, setInp, kind }) {
  return (
    <>
      <Panel title="Electrodes" info={PANEL_INFO["EarthingForm|Electrodes"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          <Field label="Soil resistivity" id="ea-r" hint="Ω·m, measured (Wenner test) or from the table"><NumInput id="ea-r" value={inp.rho} onValue={v => set("rho", v)} /></Field>
          <Field label="Typical soils" id="ea-s"><Select id="ea-s" value="" placeholder="Pick to fill in" onValue={v => v && set("rho", +v)} options={C.SOILS} /></Field>
          <Field label="Electrode length" id="ea-l" hint="m driven"><NumInput id="ea-l" value={inp.rod_length} onValue={v => set("rod_length", v)} /></Field>
          <Field label="Electrode diameter" id="ea-d" hint="mm; pipe electrode 40, rod 16"><NumInput id="ea-d" value={inp.rod_dia} onValue={v => set("rod_dia", v)} /></Field>
          <Field label="Resistance required" id="ea-t" hint="Ω; 1 for substations, 2 to 5 for buildings is usual"><NumInput id="ea-t" value={inp.target} onValue={v => set("target", v)} /></Field>
        </div>
      </Panel>
      <Panel title="Earth conductor" info={PANEL_INFO["EarthingForm|Earth conductor"]}>
        <div class="fields">
          <Field label="Material" id="ea-m"><Select id="ea-m" value={inp.conductor} onValue={v => set("conductor", v)} options={Object.entries(C.K_EARTH).map(([k, v]) => [k, `${v[0]} (k = ${v[1]})`])} /></Field>
          <Field label="Earth fault current" id="ea-i" hint="kA"><NumInput id="ea-i" value={inp.fault_ka} onValue={v => set("fault_ka", v)} /></Field>
          <Field label="Fault duration" id="ea-tt" hint="s; 1 s is usual for earthing systems"><NumInput id="ea-tt" value={inp.time} onValue={v => set("time", v)} /></Field>
        </div>
      </Panel>
    </>
  );
}
// ---------- HVAC
function HvacLoadForm({ inp, set, setInp, kind }) {
  return (
    <>
      <Panel title="Design conditions" info={PANEL_INFO["HvacLoadForm|Design conditions"]}>
        <div class="fields">
          <BasisPicker kind={kind} inp={inp} setInp={setInp} />
          <Field label="Outside temperature" id="hv-o" hint="°C dry bulb; Goa about 34 to 35"><NumInput id="hv-o" value={inp.t_out} onValue={v => set("t_out", v)} /></Field>
          <Field label="Inside temperature" id="hv-i" hint="°C"><NumInput id="hv-i" value={inp.t_in} onValue={v => set("t_in", v)} /></Field>
          <Field label="Moisture difference" id="hv-w" hint="g/kg outside minus inside; Goa about 8 to 12"><NumInput id="hv-w" value={inp.dw} onValue={v => set("dw", v)} /></Field>
          <Field label="Glass solar factor (SHGC)" id="hv-g" hint="0.25 to 0.4 for coated glass, 0.8 clear"><NumInput id="hv-g" value={inp.shgc} onValue={v => set("shgc", v)} /></Field>
          <Field label="Glass U-value" id="hv-ug" hint="W/m²K"><NumInput id="hv-ug" value={inp.u_glass} onValue={v => set("u_glass", v)} /></Field>
          <Field label="Wall U-value" id="hv-uw" hint="W/m²K"><NumInput id="hv-uw" value={inp.u_wall} onValue={v => set("u_wall", v)} /></Field>
          <Field label="Roof U-value" id="hv-ur" hint="W/m²K"><NumInput id="hv-ur" value={inp.u_roof} onValue={v => set("u_roof", v)} /></Field>
          {inp.basis !== "intl" && <Field label="Fresh air per person" id="hv-oa" hint="L/s"><NumInput id="hv-oa" value={inp.oa_person} onValue={v => set("oa_person", v)} /></Field>}
          <Field label="Safety factor" id="hv-sf" hint="%"><NumInput id="hv-sf" value={inp.safety} onValue={v => set("safety", v)} /></Field>
        </div>
      </Panel>
      <Panel title="Rooms" info={PANEL_INFO["HvacLoadForm|Rooms"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", area: "", people: "", glass: "", orient: "W", wall: "", roof: false, lpd: 10, epd: 15 })}>Add room</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Room" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Office" /> {BL.hasFloors(inp.bldg) && <FloorSelect b={inp.bldg} value={x.floor} onValue={v => upd(setInp, i, "floor", v)} />}
            <label class="calc-inl"><NI label="Floor area" v={x.area} on={v => upd(setInp, i, "area", v)} /><span>m²</span></label>
            <label class="calc-inl"><NI label="People" v={x.people} on={v => upd(setInp, i, "people", v)} /><span>people</span></label>
            <label class="calc-inl"><NI label="Glass area" v={x.glass} on={v => upd(setInp, i, "glass", v)} /><span>m² glass</span></label>
            <Select aria-label="Glass faces" value={x.orient} onValue={v => upd(setInp, i, "orient", v)} options={["N", "NE", "E", "SE", "S", "SW", "W", "NW"].map(o => [o, `Faces ${o}`])} />
            <label class="calc-inl"><NI label="Outside wall area" v={x.wall} on={v => upd(setInp, i, "wall", v)} /><span>m² wall</span></label>
            <label class="calc-inl"><NI label="Lighting" v={x.lpd} on={v => upd(setInp, i, "lpd", v)} /><span>W/m² lights</span></label>
            <label class="calc-inl"><NI label="Equipment" v={x.epd} on={v => upd(setInp, i, "epd", v)} /><span>W/m² equipment</span></label>
            {chkRow(x, i, setInp, "roof", "Roof exposed")}
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">A quick room-by-room estimate for sizing and budgets. Confirm large or unusual spaces with a full hourly load program (HAP, Trace or similar).</p>
      </Panel>
    </>
  );
}
function VentForm({ inp, set, setInp, kind }) {
  const intl = inp.basis === "intl";
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["VentForm|Basis"]}><div class="fields"><BasisPicker kind={kind} inp={inp} setInp={setInp} /></div></Panel>
      <Panel title="Spaces" info={PANEL_INFO["VentForm|Spaces"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", type: "toilet", length: "", width: "", height: 3, ach: "", fixtures: "", people: "" })}>Add space</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => {
          const def = (C.VENT_TYPES.find(t => t[0] === x.type) || C.VENT_TYPES[0])[intl ? 3 : 2];
          return (
          <div class="calc-row">
            <Input aria-label="Space" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. Basement 1" /> {BL.hasFloors(inp.bldg) && <FloorSelect b={inp.bldg} value={x.floor} onValue={v => upd(setInp, i, "floor", v)} />}
            <Select aria-label="Type" value={x.type} onValue={v => upd(setInp, i, "type", v)} options={C.VENT_TYPES.map(t => [t[0], t[1]])} />
            <label class="calc-inl"><NI label="Length" v={x.length} on={v => upd(setInp, i, "length", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Width" v={x.width} on={v => upd(setInp, i, "width", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Height" v={x.height} on={v => upd(setInp, i, "height", v)} /><span>m high</span></label>
            <label class="calc-inl"><NI label={def.ach ? `Air changes, blank for ${def.ach}` : "Air changes, blank for the code rate"} v={x.ach} on={v => upd(setInp, i, "ach", v)} /><span>air changes / h</span></label>
            {def.lpsfix && <label class="calc-inl"><NI label="Fixtures" v={x.fixtures} on={v => upd(setInp, i, "fixtures", v)} /><span>WCs / urinals</span></label>}
            {def.lpsp && <label class="calc-inl"><NI label="People" v={x.people} on={v => upd(setInp, i, "people", v)} /><span>people</span></label>}
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>); })}</div>
        <p class="hint">{intl ? "Rates from ASHRAE 62.1: car parks 3.7 L/s per m², public toilets 35 L/s per WC or urinal, commercial kitchens 3.5 L/s per m², offices 2.5 L/s per person + 0.3 L/s per m²." : "Air changes are typical Indian design values; confirm them against NBCS 2026 Part D Section 3. Basement car parks are also checked for 12 air changes in a fire (Part F 4.6.2)."}</p>
      </Panel>
    </>
  );
}
function DuctForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Basis" info={PANEL_INFO["DuctForm|Basis"]}>
        <div class="fields">
          <Field label="Friction rate" id="du-f" hint="Pa/m; 0.8 to 1.0 for comfort systems"><NumInput id="du-f" value={inp.friction} onValue={v => set("friction", v)} /></Field>
          <Field label="Main duct velocity limit" id="du-vm" hint="m/s"><NumInput id="du-vm" value={inp.v_main} onValue={v => set("v_main", v)} /></Field>
          <Field label="Branch velocity limit" id="du-vb" hint="m/s"><NumInput id="du-vb" value={inp.v_branch} onValue={v => set("v_branch", v)} /></Field>
          <Field label="Rectangular aspect ratio" id="du-a" hint="width ÷ depth; keep at or below 4"><NumInput id="du-a" value={inp.aspect} onValue={v => set("aspect", v)} /></Field>
        </div>
      </Panel>
      <Panel title="Duct sections" info={PANEL_INFO["DuctForm|Duct sections"]} actions={<Button size="small" onClick={() => add(setInp, { name: "", type: "branch", lps: "" })}>Add section</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Section" value={x.name} onValue={v => upd(setInp, i, "name", v)} placeholder="e.g. AHU-1 main" />
            <Select aria-label="Type" value={x.type} onValue={v => upd(setInp, i, "type", v)} options={[["main", "Main"], ["branch", "Branch"]]} />
            <label class="calc-inl"><NI label="Airflow" v={x.lps} on={v => upd(setInp, i, "lps", v)} /><span>L/s</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, i)} />}
          </div>))}</div>
        <p class="hint">1 TR is roughly 190 L/s (400 cfm) of supply air in comfort cooling. 1 L/s = 3.6 m³/h = 2.12 cfm.</p>
      </Panel>
    </>
  );
}
const FORMS = { water: WaterForm, pipe: PipeForm, riser: RiserForm, pump: PumpForm, drain: DrainForm, fire: FireForm, alarm: AlarmForm, firereq: FireReqForm,
  points: PointsForm, elecload: ElecLoadForm, cable: CableForm, lighting: LightingForm, earthing: EarthingForm, hvacload: HvacLoadForm, vent: VentForm, duct: DuctForm, ...FORMS2 };

// ------------------------------------------------------------------ printed sheets
/** under a row's name: its floor, and how many floors it stands for */
const FloorNote = ({ inp, x }) => { const nm = BL.floorName(inp.bldg, x.floor); return nm ? <div class="small">{nm}{x.rep > 1 ? `, on each of ${x.rep} floors` : ""}</div> : null; };
const KV = ({ rows }) => <table class="doc-lines calc-kv"><tbody>{rows.filter(Boolean).map(([k, v]) => <tr><td>{k}</td><td class="num"><b>{v}</b></td></tr>)}</tbody></table>;
const Basis = ({ children }) => <section class="doc-sec"><h3>Design basis</h3><p class="small">{children}</p></section>;
const Result = ({ rows }) => <section class="calc-result"><h3>Result</h3><KV rows={rows} /></section>;

function WaterSheet({ inp }) {
  const o = C.waterDemand(inp);
  return (
    <>
      <Basis>Water demand rates from IS 1172 as tabulated in NBC 2016 Part 9 (Table 1){code(inp).short === "NBCS 2026" ? `, to be confirmed against ${code(inp).plumb}` : ""}. Storage as days of daily demand: sump {f2(C.n(inp.ug_days))} day{C.n(inp.ug_days) === 1 ? "" : "s"}{C.n(inp.fire_reserve) ? ` plus ${f0(C.n(inp.fire_reserve))} L fire reserve` : ""}; overhead tank {f2(C.n(inp.oh_days))} day. Tank sizes rounded up to {f0(C.n(inp.round_to) || 500)} L.</Basis>
      <table class="doc-lines"><thead><tr><th>Occupancy</th><th class="num">Number</th><th class="num">L/day each</th><th class="num">L/day</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.label}</td><td class="num">{f0(C.n(x.count))} {x.per}s</td><td class="num">{f0(C.n(x.lpcd))}</td><td class="num">{f0(x.litres)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={3}>Daily demand</td><td class="num">{f0(o.daily)} L</td></tr></tfoot></table>
      <Result rows={[["Underground sump", `${f0(o.ug)} L (needs ${f0(o.ugNeed)} L)`], ["Overhead tank", `${f0(o.oh)} L (needs ${f0(o.ohNeed)} L)`],
        ["Transfer pump", `${f1(o.pumpM3h)} m³/h (${f0(o.pumpLpm)} L/min), fills the overhead tank in ${f1(C.n(inp.fill_hours) || 1)} h`],
        o.hot ? ["Hot water", `${f0(o.hot)} L/day (${f0(C.n(inp.hot_people))} people × ${f0(C.n(inp.hot_lpcd))} L); solar heater ${f0(o.solar)} L/day`] : null]} />
    </>
  );
}

function PipeSheet({ inp }) {
  const o = C.pipeSizing(inp), p = C.PIPES[inp.material] || C.PIPES.cpvc;
  const intl = inp.basis === "intl";
  return (
    <>
      <Basis>{intl ? "International basis (IPC). " : "Indian basis. "}Fixture units ({inp.use === "public" ? "public" : "private"} use): {C.WSFU.map(([k, l]) => `${l.split(" (")[0]} ${f1(o.units[k])}`).join(", ")}. Peak flow from Hunter's curve for flush-tank systems{intl ? " (IPC Table E103.3(3))" : ""}. Pipe: {p.name}, Hazen-Williams C = {p.c}. Smallest size with velocity not above {f1(o.vmax)} m/s.{o.path ? ` Pressure followed along the run from ${f1(C.n(inp.start_head))} m at the start, with ${f0(C.n(inp.fittings_pct))}% added to lengths for fittings.` : ""}</Basis>
      <table class="doc-lines"><thead><tr><th>Pipe</th><th class="num">FU</th><th class="num">L/s</th><th class="num">Size mm</th><th class="num">m/s</th><th class="num">Loss m/100 m</th>{o.path && <><th class="num">Length m</th><th class="num">Rise m</th><th class="num">Friction m</th><th class="num">Pressure at end</th></>}</tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}{x.over && <div class="small">Over the velocity limit at the largest size listed</div>}</td><td class="num">{f1(x.fu)}</td><td class="num">{f2(x.lps)}</td><td class="num"><b>{x.fu ? x.dn : "—"}</b></td><td class="num">{x.fu ? f2(x.v) : "—"}</td><td class="num">{x.fu ? f1(x.loss) : "—"}</td>
          {o.path && <><td class="num">{f1(C.n(x.length))}</td><td class="num">{f1(C.n(x.rise))}</td><td class="num">{f2(x.fric)}</td><td class="num"><b>{f1(x.p)} m</b> ({f2(x.p / 10.2)} bar){x.low && <div class="small">Below {f1(o.minP)} m</div>}{x.high && <div class="small">Above {f1(o.maxP)} m: PRV</div>}</td></>}</tr>)}</tbody></table>
      {o.path && o.rows.length > 0 && (() => { const last = o.rows[o.rows.length - 1]; return <Result rows={[["At the farthest outlet", `${f1(last.p)} m (${f2(last.p / 10.2)} bar) after ${f2(last.cumFric)} m of friction${last.low ? `: below the ${f1(o.minP)} m minimum. Increase pipe sizes on the run or add a booster.` : last.high ? `: above ${f1(o.maxP)} m, add a pressure reducing valve.` : "."}`]]} />; })()}
    </>
  );
}

function PumpSheet({ inp }) {
  const o = C.pumpHead(inp), p = C.PIPES[inp.material] || C.PIPES.cpvc;
  return (
    <>
      <Basis>{inp.purpose}. Friction by Hazen-Williams, C = {p.c} ({p.name}). Fittings allowance {f0(C.n(inp.fittings_pct))}% of pipe length. Safety margin {f0(C.n(inp.margin_pct))}% on head. Pump efficiency {f0(C.n(inp.efficiency))}%.</Basis>
      <KV rows={[["Flow", `${f2(o.m3h)} m³/h = ${f2(o.lps)} L/s = ${f0(o.lpm)} L/min`], ["Pipe", `${o.dn} mm${o.auto ? " (chosen by velocity)" : ""}, internal diameter ${f1(o.id)} mm, velocity ${f2(o.v)} m/s`],
        ["Friction", `${f2(o.loss100)} m/100 m × ${f1(o.eqLen)} m equivalent length = ${f2(o.friction)} m`], ["Static head", o.fromLevels ? `${f2(C.n(inp.delivery_level))} − (${f2(C.n(inp.sump_level))}) = ${f2(o.stat)} m` : `${f2(o.stat)} m`], ["Residual pressure", `${f2(C.n(inp.residual))} m`],
        ["Total head", `${f2(o.head)} m`]]} />
      <Result rows={[["Design duty", `${f2(o.m3h)} m³/h at ${f1(o.design)} m head`], ["Absorbed power", `${f2(o.kw)} kW`], ["Motor", `${o.motor} kW (${f1(o.hp)} HP), next standard size above power + 10%`]]} />
    </>
  );
}

function DrainSheet({ inp }) {
  const o = C.drainage(inp);
  const TYPE = { stack: "Stack", branch: "Branch", drain: "Drain" };
  return (
    <>
      <Basis>{o.intl ? `International basis: drainage fixture units from IPC Table 709.1 (${inp.use === "public" ? "public" : "private"} use), capacities from IPC Tables 710.1(1) and 710.1(2); a 75 mm branch or drain takes at most 2 WCs and a 75 mm stack at most 6` : `Drainage fixture units and pipe capacities as in NBC 2016 Part 9 and IS 1742${code(inp).short === "NBCS 2026" ? ` (confirm against ${code(inp).plumb})` : ""}`}: {C.DFU.map(([k, l]) => `${l} ${f1(o.units[k])}`).join(", ")}. Sizes from the maximum fixture units for branches, stacks (up to 3 storeys, or over 3 storeys in total) and building drains at the fall shown. Pipes carrying a WC not smaller than {o.minWc} mm.</Basis>
      <table class="doc-lines"><thead><tr><th>Pipe</th><th>Type</th><th class="num">Fixture units</th><th class="num">Size mm</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}</td><td>{TYPE[x.type]}{x.type === "stack" ? `, ${f0(C.n(x.storeys))} storeys` : x.type === "drain" ? `, fall 1 in ${x.slope || 100}` : ""}</td><td class="num">{f1(x.dfu)}</td><td class="num"><b>{x.dfu ? (x.dn ?? "Over table, split the load") : "—"}</b>{x.note && <div class="small">{x.note}</div>}</td></tr>)}</tbody></table>
      <section class="doc-sec"><h3>Capacity table used</h3>
        <table class="doc-lines calc-small"><thead><tr><th>Pipe mm</th><th class="num">Branch</th><th class="num">Stack ≤3 storeys</th><th class="num">Stack total</th></tr></thead>
          <tbody>{o.stacks.map(([d, b, s3, st]) => <tr><td>{d}</td><td class="num">{b}</td><td class="num">{s3}</td><td class="num">{st}</td></tr>)}</tbody></table></section>
    </>
  );
}

function FireSheet({ inp }) {
  const o = C.fire(inp);
  const std = C.HAZARDS[o.std];
  return (
    <>
      <Basis>Sprinklers to {std.name}{o.std === "is15105" ? `, the standard referenced for sprinklers by ${code(inp).fire}` : ""}. Heads per area: the larger of area ÷ coverage per head and the grid count at maximum spacing. Water demand from the most demanding hazard: density × area of operation{o.std === "nfpa13" ? " plus hose allowance" : ""}, for its duration.</Basis>
      <table class="doc-lines"><thead><tr><th>Area</th><th>Hazard</th><th class="num">m²</th><th class="num">m²/head · spacing</th><th class="num">Sprinklers</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}<FloorNote inp={inp} x={x} /></td><td>{x.h.label}</td><td class="num">{f1(x.A)}</td><td class="num">{f1(C.n(x.h.cov))} · {f1(C.n(x.h.spacing))} m</td><td class="num"><b>{x.heads}</b><div class="small">area {x.byArea}{x.byGrid ? `, grid ${x.byGrid}` : ""}</div></td></tr>)}</tbody>
        <tfoot><tr><td colSpan={4}>Sprinklers in total{o.rows.some(x => x.rep > 1) ? ", all floors" : ""}</td><td class="num">{o.heads}</td></tr></tfoot></table>
      <Result rows={[o.gov ? ["Sprinkler demand", `${f1(C.n(o.gov.h.density))} mm/min × ${f0(C.n(o.gov.h.area))} m² = ${f0(o.sprLpm)} L/min (${o.gov.h.label})`] : null,
        o.gov && o.hoseLpm ? ["Hose allowance", `${f0(o.hoseLpm)} L/min`] : null,
        o.gov ? ["Sprinkler water", `${f0(o.sprWater)} L for ${f0(C.n(o.gov.h.duration))} min`] : null,
        o.lv ? ["Landing valves", `${o.lv} (${f0(C.n(inp.floors))} floors × ${f0(C.n(inp.risers))} riser${C.n(inp.risers) === 1 ? "" : "s"})`] : null,
        o.hr ? ["Hose reels", `${o.hr}`] : null,
        o.yard ? ["Yard hydrants", `${o.yard} (${f0(C.n(inp.perimeter))} m perimeter at ${f0(C.n(inp.yard_spacing))} m)`] : null,
        o.sp ? ["Standpipe demand (NFPA 14)", `${f0(o.sp.gpm)} gpm = ${f0(o.sp.lpm)} L/min for ${f0(C.n(inp.risers))} standpipe${C.n(inp.risers) === 1 ? "" : "s"}${inp.sprinklered !== false ? ", fully sprinklered" : ""}`] : null,
        o.sp ? ["Fire pump head", `${f1(o.sp.residual)} m (100 psi) residual at the top outlet + ${f1(C.n(inp.top_outlet_height))} m height + ${f1(C.n(inp.fire_friction))} m friction = ${f1(o.pumpHead)} m (${f2(o.pumpHead / 10.2)} bar)`] : null,
        inp.nbc_note ? [`${code(inp).short} requirement`, inp.nbc_note] : null]} />
      {code(inp).short === "NBCS 2026" && <p class="small">Under SP 7:2026 the fire and life safety provisions for residential buildings start at 24 m height (15 m under NBC 2016). Confirm which threshold the fire authority applies.</p>}
    </>
  );
}
function RiserSheet({ inp }) {
  const o = C.riser(inp), p = C.PIPES[inp.material] || C.PIPES.cpvc;
  const bar = m => `${f1(m)} m (${f2(m / 10.2)} bar)`;
  return (
    <>
      <Basis>{inp.basis === "intl" ? "International basis (IPC fixture units). " : "Indian basis. "}Gravity supply from the overhead tank (outlet at +{f2(o.out)} m, taken with the tank nearly empty) to {o.floors} floors of flats {o.fromBuilding ? `at the building's floor levels, lowest at +${f2(o.rows[o.rows.length - 1]?.level || 0)} m` : `at ${f2(C.n(inp.ffh))} m, lowest at +${f2(C.n(inp.first_level))} m`}, through {o.risers} riser{o.risers === 1 ? "" : "s"}. One flat has {C.WSFU.filter(([k]) => C.n((inp.flat || {})[k])).map(([k, l]) => `${C.n(inp.flat[k])} ${l.split(" (")[0].toLowerCase()}`).join(", ")}: {f1(o.flatFU)} fixture units. Each length of riser carries the floors below it; peak flow by Hunter's curve; smallest pipe ({p.name}, C = {p.c}) within {f1(o.vmax)} m/s; fittings {f0(C.n(inp.fittings_pct))}% on lengths. Pressure is checked at the highest outlet, {f2(C.n(inp.outlet_height))} m above each floor: minimum {f1(o.minP)} m{o.maxP ? `, maximum ${f1(o.maxP)} m` : ""}.</Basis>
      <table class="doc-lines"><thead><tr><th>Riser length</th><th class="num">FU</th><th class="num">L/s</th><th class="num">Size mm</th><th class="num">m/s</th><th class="num">Friction to here m</th><th class="num">Pressure at outlet</th></tr></thead>
        <tbody>
          <tr><td>Header from tank<div class="small">feeds {o.risers} riser{o.risers === 1 ? "" : "s"}</div></td><td class="num">{f0(o.header.fu)}</td><td class="num">{f2(o.header.lps)}</td><td class="num"><b>{o.header.dn}</b></td><td class="num">{f2(o.header.v)}</td><td class="num">{f2(o.header.fric)}</td><td class="num">—</td></tr>
          {o.rows.map(x => <tr><td class="nowrap">Floor {x.floor} (+{f1(x.level)} m)</td><td class="num">{f0(x.fu)}</td><td class="num">{f2(x.lps)}</td><td class="num"><b>{x.dn}</b></td><td class="num">{f2(x.v)}</td><td class="num">{f2(x.cum)}</td>
            <td class="num"><b>{bar(x.p)}</b>{x.low && <div class="small">Below minimum: booster</div>}{x.high && <div class="small">Above maximum: PRV</div>}</td></tr>)}
          <tr><td>Inside a flat<div class="small">{f0(C.n(inp.branch_length))} m run</div></td><td class="num">{f1(o.flatFU)}</td><td class="num">{f2(o.branch.lps)}</td><td class="num"><b>{o.branch.dn}</b></td><td class="num">{f2(o.branch.v)}</td><td class="num">{f2(o.branch.fric)}</td><td class="num">included</td></tr>
        </tbody></table>
      <Result rows={[
        o.booster ? ["Booster needed", `Floor${o.booster.floors.length === 1 ? "" : "s"} ${o.booster.floors.join(", ")} fall below ${f1(o.minP)} m. Feed ${o.booster.floors.length === 1 ? "it" : "them"} from a terrace booster pump: ${f2(o.booster.lps)} L/s (${f0(o.booster.fu)} FU), adding at least ${f1(o.booster.head)} m plus the friction of the booster line.`] : ["Pressure", `Every floor gets at least ${f1(o.minP)} m by gravity.`],
        o.prv.length ? ["Pressure reducing valves", `Floor${o.prv.length === 1 ? "" : "s"} ${o.prv.join(", ")} exceed ${f1(o.maxP)} m: add a PRV on each flat's inlet.`] : null,
        ["Riser sizes", o.rows.length ? `${o.rows[o.rows.length - 1].dn} mm at the bottom to ${o.rows[0].dn} mm at the top; header ${o.header.dn} mm` : "—"]]} />
    </>
  );
}
function AlarmSheet({ inp }) {
  const o = C.alarm(inp);
  const T = { smoke: "Smoke", heat: "Heat", none: "None" };
  return (
    <>
      <Basis>{o.intl
        ? `NFPA 72. Smoke detectors at 9.1 m (30 ft) spacing; heat detectors at their listed ${f1(C.n(inp.heat_listing) || 15.2)} m spacing, reduced for ceiling height; corridors so every point is within 0.7 × spacing. Call points at each exit and within ${o.limit} m of travel. Sounders 15 dBA above ${f0(o.ambient)} dBA background, 75 dBA in sleeping areas.`
        : `IS 2189:2008. Detectors so that no point is more than 7.5 m from a smoke detector (5 m above 7 m ceilings) or 5.3 m from a heat detector (3.5 m above 5 m), with at least one smoke detector per 100 m² and one heat detector per 50 m²; detectors at least 500 mm from walls. Call points at each staircase or exit and within ${o.limit} m of travel, at 1.4 m height. Sounders at least 65 dB(A) or 5 dB(A) above ${f0(o.ambient)} dB(A) background, 75 dB(A) at the bed head. Zones up to 2,000 m², one floor${inp.addressable ? "" : ", up to 20 detectors"}.`}
        {" "}Sounder reach assumes {f0(o.sounderDb)} dB(A) at 1 m, falling 6 dB per doubling of distance, up to {f0(C.n(inp.sounder_max) || 25)} m; add a sounder in each room closed off by a door, and confirm levels on site.</Basis>
      <table class="doc-lines"><thead><tr><th>Area</th><th>Floor</th><th class="num">m²</th><th class="num">Ceiling m</th><th>Detector</th><th class="num">Detectors</th><th class="num">Sounders</th></tr></thead>
        <tbody>{o.areas.map(x => <tr><td>{x.name || "—"}{x.corridor ? <div class="small">Corridor</div> : null}{x.sleeping ? <div class="small">Sleeping area, {x.need} dB(A)</div> : null}{x.rep > 1 ? <div class="small">On each of {x.rep} floors</div> : null}</td><td>{BL.floorName(inp.bldg, x.floor) || x.floor || "—"}</td><td class="num">{f1(x.A)}</td><td class="num">{f1(x.h)}</td><td>{T[x.type || "smoke"]}</td>
          <td class="num"><b>{x.note ? "—" : x.det}</b>{x.note && <div class="small">{x.note}</div>}</td><td class="num">{x.snd === null ? <span class="small">Sounder too quiet for {x.need} dB(A)</span> : x.snd}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={5}>Total{o.floorCount > o.floors.length ? ", all floors" : ""}</td><td class="num">{o.det}</td><td class="num">{o.snd}</td></tr></tfoot></table>
      <table class="doc-lines"><thead><tr><th>Floor</th><th class="num">Exits</th><th class="num">Longest walk m</th><th class="num">Call points</th><th class="num">Zones</th></tr></thead>
        <tbody>{o.floors.map(f => <tr><td>{f.label || f.name}{f.rep > 1 ? <div class="small">Numbers are per floor, × {f.rep} floors</div> : null}</td><td class="num">{f0(C.n(f.exits))}</td><td class="num">{f0(C.n(f.travel))}</td><td class="num"><b>{f.mcp}</b>{f.extra ? <div class="small">+{f.extra} for travel over {o.limit} m</div> : null}</td><td class="num">{f.zones}</td></tr>)}</tbody></table>
      <Result rows={[o.floorCount > o.floors.length ? ["Floors", `${o.floorCount} floors (typical floors counted once each)`] : null, ["Detectors", `${o.det}`], ["Manual call points", `${o.mcp}`], ["Sounders", `${o.snd} (at least ${o.intl ? "15 dBA above background" : `${Math.max(65, o.ambient + 5)} dB(A)`} everywhere)`], ["Zones", `${o.zones}`],
        ["Standby battery", `(${f1(o.Is)} mA × ${f0(o.hs)} h + ${f1(o.Ia)} mA × ${f0(o.am)} min) + ${f0(o.margin)}% = ${f2(o.ah)} Ah → ${o.battery ? `${o.battery} Ah batteries` : "larger than 100 Ah: split the supply"}`]]} />
    </>
  );
}
function FireReqSheet({ inp }) {
  const o = C.fireReq(inp), occ = C.OCC[o.occ];
  const w = o.w;
  return (
    <>
      <Basis>NBCS 2026 (SP 7:2026) Part F, Table {occ.table}: {occ.label}, {f1(o.h)} m high, largest floor {f0(o.a)} m²{inp.basement ? ", with a basement" : ""}{inp.basement_spr ? " to be sprinklered" : ""}{inp.ev ? ", with EV parking" : ""}. Water and pumps from Table {w?.cl ? "7K (sprinklers and hose)" : "7M (hose)"}; mains from Table 8; hydrant pressures from clause 5.1.1(f).</Basis>
      {o.row?.self ? <Result rows={[["Requirement", `Up to 500 m² and below ${occ.self} m: self-certification by a certified, State-approved building professional is acceptable (Table ${occ.table}).`]]} />
        : o.row?.defer ? <Result rows={[["Requirement", o.row.defer]]} />
        : o.r && <>
          <table class="doc-lines"><thead><tr><th>Installation ({o.level})</th><th class="num">Required</th></tr></thead>
            <tbody>{C.INSTALLS.map(([k, l]) => <tr><td>{l}</td><td class="num"><b>{o.r[k] === true ? "Required" : o.r[k] ? `Required (${o.r[k]})` : "Not required"}</b></td></tr>)}</tbody></table>
          {o.notes.length > 0 && <section class="doc-sec"><h3>Notes applied</h3><ul class="small">{o.notes.map(x => <li>{x}</li>)}</ul></section>}
          {w && <table class="doc-lines"><thead><tr><th>Water and pumps ({o.level}, {w.t[1].toLowerCase()})</th><th class="num">Value</th></tr></thead>
            <tbody>
              {w.cl && <tr><td>Sprinkler demand</td><td class="num">{f2(w.t[2])} mm/min × {f0(w.t[3])} m² = {f0(w.spr)} L/min</td></tr>}
              <tr><td>Hose streams at 3.5 bar</td><td class="num">{f0(w.cl ? w.t[4] : w.t[2])} L/min × {w.cl ? w.t[5] : w.t[3]} = {f0(w.hose)} L/min</td></tr>
              <tr><td>Total demand</td><td class="num"><b>{f0(w.total)} L/min</b></td></tr>
              <tr><td>Pump by formula: total + {f0(w.overflow * 100)}% overflow, at 140% capacity</td><td class="num">{f0(w.total)} × {f2(1 + w.overflow)} ÷ 1.4 = {f0(w.formula)} L/min</td></tr>
              <tr><td>Pump listed in Table {w.cl ? "7K" : "7M"}</td><td class="num">{f0(w.tablePump)} L/min</td></tr>
              <tr><td>Fire pumps (electric + standby of equal capacity, plus jockey)</td><td class="num"><b>At least {f0(w.pump)} L/min each</b>{w.pump > w.tablePump && <div class="small">The formula exceeds the listed {f0(w.tablePump)} L/min: choose the manufacturer's next size</div>}</td></tr>
              <tr><td>Fire water for {f0(w.dur)} minutes ({w.dMin} to {w.dMax} allowed)</td><td class="num"><b>{f0(w.water)} L</b><div class="small">At the pump's listed flow: {f0(w.pumpWater)} L</div></td></tr>
            </tbody></table>}
          <Result rows={[["Protection level", o.level],
            ["Riser / main size (Table 8)", o.main ? `${o.main} mm with single-outlet 63 mm landing valves` : "Not listed in Table 8 for this case: size by hydraulic calculation (150 mm is listed for most occupancies above 15 m)"],
            o.r.wr || o.r.dc || o.r.yh ? ["Fire pump head", `3.5 bar (${f1(3.5 * 10.197)} m) at the highest hydrant + ${f1(C.n(inp.top_hydrant))} m height + ${f1(C.n(inp.friction))} m friction = ${f1(o.head)} m (${f2(o.headBar)} bar)`] : null,
            o.r.wr || o.r.dc || o.r.yh ? ["Pressure at the lowest hydrant", `${f2(o.lowP)} bar${o.prv ? ": above 7.0 bar, provide orifice plates or pressure-reducing hydrant valves at lower levels" : " (7.0 bar maximum)"}`] : null,
            o.r.spr ? ["Sprinkler limits", "Up to 4,500 m² per floor per installation control valve; system pressure up to 12 bar; voids over 800 mm and ramps sprinklered (5.1.3)"] : null,
            o.r.fa ? ["Fire alarm", "To IS 2189 (NBCS cites the 2026 edition); monitor tank levels, hydrant and sprinkler pressures, pump status and supervised valves at the panel (4.9 j)"] : null]} />
        </>}
    </>
  );
}

function ElecLoadSheet({ inp }) {
  const o = C.elecLoad(inp);
  const KL = Object.fromEntries(C.LOAD_KINDS.map(([k, l]) => [k, l]));
  return (
    <>
      <Basis>Connected load by group with demand factors; {f0(C.n(inp.diversity) || 100)}% diversity between groups and {f0(C.n(inp.spare_pct))}% spare. Power factor {f2(o.pf)}, {f0(C.n(inp.voltage) || 415)} V three-phase. Transformer chosen so the maximum demand is within {f0(o.loading * 100)}% of its rating, and the DG set so the essential loads are within {f0(o.dgLoad * 100)}% of its rating.</Basis>
      <table class="doc-lines"><thead><tr><th>Load</th><th>Type</th><th class="num">Connected kW</th><th class="num">Demand %</th><th class="num">Demand kW</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}{x.essential && <div class="small">On DG</div>}</td><td>{KL[x.kind] || "—"}</td><td class="num">{f1(x.conn)}{C.n(x.qty) > 1 ? <div class="small">{f0(C.n(x.qty))} × {f1(C.n(x.kw))}</div> : null}</td><td class="num">{f0(x.df)}</td><td class="num">{f1(x.demand)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={2}>Total</td><td class="num">{f1(o.conn)}</td><td /><td class="num">{f1(o.demandSum)}</td></tr></tfoot></table>
      <Result rows={[["Maximum demand", `${f1(o.demandSum)} × ${f0(C.n(inp.diversity) || 100)}% × ${f2(1 + C.n(inp.spare_pct) / 100)} = ${f1(o.md)} kW = ${f1(o.kva)} kVA`],
        ["Current at the incomer", `${f0(o.amps)} A`],
        ["Supply", o.lt ? `LT supply from the utility (${f1(o.kva)} kVA, within the ${f0(C.n(inp.ht_kva) || 100)} kVA LT limit): no consumer transformer` : o.tx ? `11 kV (HT) supply, ${o.tx} kVA transformer (${f0(o.kva / o.tx * 100)}% loaded)` : "Above 2,500 kVA: split between transformers"],
        o.ess ? ["DG set", o.dg ? `${o.dg} kVA for ${f1(o.ess)} kW / ${f1(o.essKva)} kVA of essential load` : "Above 2,000 kVA: use sets in parallel"] : ["DG set", "No loads marked for the DG"],
        ["Supply", o.kva > 100 ? "Above about 100 kVA most distribution companies, including Goa Electricity Department, supply at HT (11 kV): confirm with the utility" : "LT supply"]]} />
    </>
  );
}
function CableSheet({ inp }) {
  const o = C.cable(inp);
  const ins = inp.insulation === "pvc" ? "PVC 70 °C" : "XLPE 90 °C";
  return (
    <>
      <Basis>{o.three ? "Three-phase" : "Single-phase"} circuit, {f0(o.V)} V, {o.al ? "aluminium" : "copper"} {ins} multicore armoured cable clipped direct or on a tray, current ratings and voltage drop as in {inp.basis === "intl" ? "IEC 60364-5-52 / BS 7671 Appendix 4" : "IS 732 practice, values as BS 7671 Appendix 4"}{o.al ? " (aluminium taken as 0.78 × copper current, 1.64 × voltage drop)" : ""}. Cable chosen so Iz = It × Ca × Cg ≥ In ≥ Ib and the voltage drop is within {f1(o.limit)}%.</Basis>
      <KV rows={[["Design current Ib", o.kw ? `${f1(o.kw)} kW ÷ (${o.three ? "√3 × " : ""}${f0(o.V)} V × ${f2(o.pf)}) = ${f1(o.Ib)} A` : "—"], ["Breaker In", o.In ? `${o.In} A` : "—"],
        ["Derating", `Ca ${f2(o.ca)} × Cg ${f2(o.cg)}: cable needs It ≥ ${f1(o.needIz)} A`], o.byCurrent ? ["Smallest by current", `${o.byCurrent} mm²`] : null,
        o.pick ? ["Voltage drop", `${f2(o.pick.mv)} mV/A/m × ${f1(o.Ib)} A × ${f0(o.L)} m = ${f2(o.pick.vd * o.V / 100)} V = ${f2(o.pick.vd)}%`] : null]} />
      <Result rows={[o.pick ? ["Cable", `${o.three ? "3½ or 4 core" : "2 core"} ${o.pick.mm} mm² ${o.al ? "Al" : "Cu"} ${inp.insulation === "pvc" ? "PVC" : "XLPE"} armoured; rated ${f0(o.pick.It)} A, ${f0(o.pick.Iz)} A after derating`] : ["Cable", o.kw ? "Over 300 mm²: use parallel runs or a busduct" : "Enter the load and length"],
        o.In ? ["Protection", `${o.In} A ${o.In > 125 ? "MCCB" : "MCB / MCCB"}`] : null,
        o.pick && o.byCurrent && o.pick.mm > o.byCurrent ? ["Governed by", "Voltage drop: the run is long"] : o.pick ? ["Governed by", "Current rating"] : null]} />
    </>
  );
}
function LightingSheet({ inp }) {
  const o = C.lighting(inp);
  return (
    <>
      <Basis>Lumen method: N = E × A ÷ (Φ × UF × MF). Illuminance from {o.intl ? "EN 12464-1" : "IS 3646 (Part 1)"} unless entered. Room index K = L × W ÷ (Hm × (L + W)), for reading the utilisation factor from the fitting's photometric data.</Basis>
      <table class="doc-lines"><thead><tr><th>Room</th><th class="num">m²</th><th class="num">Lux</th><th class="num">K</th><th class="num">lm · UF · MF</th><th class="num">Fittings</th><th class="num">Lux achieved</th><th class="num">W/m²</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}<FloorNote inp={inp} x={x} /></td><td class="num">{f1(x.A)}</td><td class="num">{f0(x.E)}</td><td class="num">{x.K ? f2(x.K) : "—"}</td><td class="num">{f0(x.phi)} · {f2(x.uf)} · {f2(x.mf)}</td><td class="num"><b>{x.N}</b></td><td class="num">{f0(x.achieved)}</td><td class="num">{f1(x.lpd)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={5}>Total{o.rows.some(x => x.rep > 1) ? ", all floors" : ""}</td><td class="num">{o.total}</td><td colSpan={2} class="num">{f0(o.watts)} W</td></tr></tfoot></table>
      <p class="small">Arrange fittings evenly, at a spacing not more than the fitting's spacing-to-height ratio × mounting height. Check uniformity with a point-by-point calculation (DIALux or similar) for important spaces.</p>
    </>
  );
}
function EarthingSheet({ inp }) {
  const o = C.earthing(inp);
  return (
    <>
      <Basis>{o.intl ? "BS 7430 rod formula R = ρ ÷ (2πL) × (ln(8L/d) − 1)" : "IS 3043 cl. 9.2.2 rod or pipe formula R = 100ρ ÷ (2πl) × ln(4l/d), l and d in cm"}. Electrodes spaced at least their driven length apart ({f1(o.spacing)} m) so they act nearly in parallel. Conductor size by the adiabatic equation S = I√t ÷ k, k from IEC 60364-5-54.</Basis>
      <KV rows={[["One electrode", `ρ ${f0(o.rho)} Ω·m, ${f1(o.L)} m long, ${f0(o.d * 1000)} mm diameter: ${f2(o.R1)} Ω`], ["Electrodes for " + f1(o.target) + " Ω", `${f2(o.R1)} ÷ ${f1(o.target)} → ${o.count}, giving about ${f2(o.R)} Ω`],
        o.I ? ["Conductor", `${f0(o.I)} A × √${f2(o.t)} s ÷ ${o.k} = ${f1(o.S)} mm²`] : null]} />
      <Result rows={[["Earth pits", `${o.count} ${o.d >= 0.03 ? "pipe" : "rod"} electrode${o.count === 1 ? "" : "s"}, ${f1(o.L)} m, at least ${f1(o.spacing)} m apart, interconnected`],
        o.size ? ["Earth conductor", `${o.size} mm² ${C.K_EARTH[o.mat][0].toLowerCase()}${o.mat === "gi" ? " (strip, e.g. 50 × 6 = 300 mm²)" : ""}`] : null,
        ["Check", "Measure the resistance after installation; add pits or treat the soil if it is above the target"]]} />
    </>
  );
}
function HvacLoadSheet({ inp }) {
  const o = C.hvacLoad(inp);
  return (
    <>
      <Basis>Simplified peak cooling load: glass solar (SHGC {f2(C.n(inp.shgc) || 0.6)} × peak solar for the facing) and conduction; walls and roof at U × (ΔT + an allowance for sun on the surface); people 75 W sensible and 55 W latent; lighting and equipment at the W/m² shown; fresh air {inp.basis === "intl" ? "by ASHRAE 62.1 (2.5 L/s per person + 0.3 L/s per m², office)" : `at ${f1(C.n(inp.oa_person) || 2.5)} L/s per person + 0.3 L/s per m²`}, 1.2 × L/s × ΔT sensible and 3.0 × L/s × Δg/kg latent. Outside {f1(C.n(inp.t_out))} °C, inside {f1(C.n(inp.t_in))} °C. {f0(C.n(inp.safety) || 10)}% safety. 1 TR = 3.517 kW.</Basis>
      <table class="doc-lines"><thead><tr><th>Room</th><th class="num">m²</th><th class="num">Glass W</th><th class="num">Walls, roof W</th><th class="num">People W</th><th class="num">Lights, equip. W</th><th class="num">Fresh air W</th><th class="num">TR</th><th class="num">ft²/TR</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}<FloorNote inp={inp} x={x} /></td><td class="num">{f0(x.A)}</td><td class="num">{f0(x.glass)}</td><td class="num">{f0(x.wall + x.roof)}</td><td class="num">{f0(x.peopleS + x.peopleL)}</td><td class="num">{f0(x.lights + x.equip)}</td><td class="num">{f0(x.oaS + x.oaL)}<div class="small">{f0(x.oa)} L/s</div></td><td class="num"><b>{f2(x.tr)}</b></td><td class="num">{x.sqftTr ? f0(x.sqftTr) : "—"}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={7}>Total{o.rows.some(x => x.rep > 1) ? ", all floors" : ""}</td><td class="num">{f2(o.tr)}</td><td /></tr></tfoot></table>
      <Result rows={[["Cooling load", `${f1(o.total / 1000)} kW = ${f2(o.tr)} TR`], ["Supply air (roughly)", `${f0(o.tr * 190)} L/s (${f0(o.tr * 400)} cfm) at 400 cfm/TR`], ["Note", "Estimate for sizing and budgets; confirm with an hourly load program for final selection"]]} />
    </>
  );
}
function VentSheet({ inp }) {
  const o = C.vent(inp);
  const T = Object.fromEntries(C.VENT_TYPES.map(t => [t[0], t[1]]));
  const park = o.rows.filter(x => x.type === "carpark");
  return (
    <>
      <Basis>{o.intl ? "ASHRAE 62.1 exhaust and outdoor-air rates, or air changes where entered." : "Air changes per hour on the room volume: typical Indian design values, to be confirmed against NBCS 2026 Part D Section 3."} Basement car parks are also sized for 12 air changes per hour in a fire (NBCS 2026 Part F, 4.6.2), with natural vents or smoke outlets of about 2.5% of the floor area where used.</Basis>
      <table class="doc-lines"><thead><tr><th>Space</th><th>Type</th><th class="num">m³</th><th class="num">Air changes</th><th class="num">L/s</th><th class="num">m³/h</th><th class="num">cfm</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}<FloorNote inp={inp} x={x} /></td><td>{T[x.type]}</td><td class="num">{f0(x.vol)}</td><td class="num">{f1(x.ach)}</td><td class="num">{f0(x.lps)}</td><td class="num"><b>{f0(x.m3h)}</b></td><td class="num">{f0(x.cfm)}</td></tr>)}</tbody></table>
      <Result rows={[["Normal ventilation", `${f0(o.m3h)} m³/h in total${o.rows.some(x => x.rep > 1) ? ", all floors" : ""}`],
        ...park.map(x => [`${x.name || "Car park"} in a fire`, `12 air changes = ${f0(x.fireM3h)} m³/h; fans rated for smoke (250 °C for 1 hour is usual), on the fire supply; vents about ${f1(x.vents)} m²`]),
        park.length ? ["Fresh air make-up", "Provide supply or natural inlets for at least the extract rate, low level, away from the exhaust"] : null]} />
    </>
  );
}
function DuctSheet({ inp }) {
  const o = C.duct(inp);
  return (
    <>
      <Basis>Equal friction at {f2(o.rate)} Pa/m in galvanised steel duct (roughness 0.09 mm), friction factor by Altshul-Tsal (ASHRAE Fundamentals). Velocity limited to {f1(o.vmain)} m/s in mains and {f1(o.vbranch)} m/s in branches. Round sizes rounded up to 50 mm; rectangular sizes of equal friction by the Huebscher equivalent diameter, aspect ratio about {f1(o.aspect)}.</Basis>
      <table class="doc-lines"><thead><tr><th>Section</th><th class="num">L/s</th><th class="num">m³/h</th><th class="num">Round mm</th><th class="num">m/s</th><th class="num">Pa/m</th><th class="num">Rectangular mm</th><th class="num">m/s</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}<div class="small">{x.type === "branch" ? "Branch" : "Main"}</div></td><td class="num">{f0(x.lps)}</td><td class="num">{f0(x.lps * 3.6)}</td><td class="num"><b>{x.D ? `Ø${x.D}` : "—"}</b></td><td class="num">{x.D ? f2(x.v) : "—"}</td><td class="num">{x.D ? f2(x.dp) : "—"}</td><td class="num"><b>{x.D ? `${x.ra} × ${x.rb}` : "—"}</b></td><td class="num">{x.D ? f2(x.rv) : "—"}</td></tr>)}</tbody></table>
    </>
  );
}
const SHEETS = { water: WaterSheet, pipe: PipeSheet, riser: RiserSheet, pump: PumpSheet, drain: DrainSheet, fire: FireSheet, alarm: AlarmSheet, firereq: FireReqSheet,
  points: PointsSheet, elecload: ElecLoadSheet, cable: CableSheet, lighting: LightingSheet, earthing: EarthingSheet, hvacload: HvacLoadSheet, vent: VentSheet, duct: DuctSheet, ...SHEETS2 };

// ------------------------------------------------------------------ references and how far each value has been checked
const CHECK = { ok: "Checked against a published copy", std: "Standard value: confirm with your copy of the code", design: "Design choice: no fixed code value" };
function refsFor(kind, inp) {
  if (C.KINDS2[kind]) return refs2(kind);
  const intl = inp.basis === "intl", cd = code(inp);
  const hw = ["Friction", "Hazen-Williams; C = 150 CPVC, 140 HDPE, 120 GI and steel", "std"];
  if (kind === "water") return [["Water demand rates", "IS 1172; NBC 2016 Part 9, Table 1" + (cd.short === "NBCS 2026" ? `; confirm against ${cd.plumb}` : ""), "ok"], ["Persons per flat", "NBC 2016 Part 9: 1BHK 4, 2BHK 5, 3BHK 6, 4BHK and above 7", "ok"], ["Storage days, fill time", "Local authority practice and the client's brief", "design"]];
  if (kind === "pipe" || kind === "riser") return intl
    ? [["Fixture units", "IPC Table E103.3(2)", "std"], ["Peak flow", "IPC Table E103.3(3), flush-tank systems", "ok"], ["Velocity", "IPC: 8 ft/s (2.4 m/s) cold, 5 ft/s (1.5 m/s) hot", "std"], ["Minimum pressure", "IPC: 15 psi (10.5 m) at the highest fixture, 20 psi (14 m) for flush valves", "std"], ["Maximum pressure", "IPC 604.8: 80 psi (56 m) static, else a PRV", "std"], hw]
    : [["Fixture units", "Hunter's values as used in Indian practice" + (cd.short === "NBCS 2026" ? `; confirm against ${cd.plumb}` : ""), "std"], ["Peak flow", "Hunter's curve (as tabulated in IPC Table E103.3(3))", "ok"], ["Velocity limit", "Engineer's choice, usually 1.5 to 2.4 m/s", "design"], ["Minimum and maximum pressure", "Engineer's choice; no fixed IS value", "design"], hw];
  if (kind === "pump") return [hw, ["Static head", "Lowest sump water level to the delivery point", "ok"], ["Fittings, margin, efficiency", "Engineer's allowances; confirm with the pump curve", "design"]];
  if (kind === "drain") return intl
    ? [["Fixture units", "IPC Table 709.1", "std"], ["Stack and branch sizes", "IPC Table 710.1(2), including the WC limits on 75 mm", "std"], ["Building drains", "IPC Table 710.1(1)", "ok"]]
    : [["Fixture units", "NBC 2016 Part 9 / IS 1742" + (cd.short === "NBCS 2026" ? `; confirm against ${cd.plumb}` : ""), "std"], ["Stack and branch sizes", "NBC 2016 Part 9 table of maximum fixture units", "std"], ["Building drains", "Same values as IPC Table 710.1(1)", "ok"], ["WC pipes 100 mm minimum", "Indian practice", "design"]];
  const partD = "NBCS 2026 Part D (Building Services)";
  if (kind === "points") return [["Points per circuit", "IS 732 and NEC practice: lighting up to 10 points and 800 W; power sockets on their own circuits", "std"], ["MCB and wire sizes", "IS 732 / IS 694 FRLS copper wires in conduit; earth wire as IEC 60364-5-54 Table 54.2", "std"], ["RCCB 30 mA", "CEA Safety Regulations 2023 and IS 732: residual current protection for socket and wet-area circuits", "std"], ["Submain sizes and voltage drop", "Cable ratings as BS 7671 Tables 4E4A/4E4B; confirm with the maker's data", "std"], ["Point loads, demand factor, diversity, three-phase threshold", `Engineer's choice; confirm against ${partD} and the utility's supply code`, "design"], ["Modules and box sizes", "Manufacturer's modular range", "design"], ["Earth electrode resistance", "IS 3043:2018 cl. 9.2.2 (BS 7430 on the international basis)", "ok"], ["Earth conductor sizes", "IEC 60364-5-54: S = I√t ÷ k (k 58 GI, 143 insulated Cu); Table 54.2 for protective conductors", "std"], ["Pits per system, target resistance, pit treatment", "Engineer's choice and the utility's requirements; test on site", "design"]];
  if (kind === "elecload") return [["Demand factors and diversity", `Indian design practice; confirm against ${partD} and the utility's norms`, "design"], ["Transformer ratings", "IS 1180 standard ratings", "std"], ["Loading of transformer and DG", "Engineer's choice, 80% is usual", "design"], ["HT supply threshold", "Electricity supply code of the State utility", "std"]];
  if (kind === "cable") return [["Current ratings and mV/A/m", intl ? "IEC 60364-5-52 / BS 7671 Tables 4D4, 4E4 (reference method C)" : "IS 732 practice; BS 7671 Tables 4D4 and 4E4 values. Confirm with the cable maker's data (IS 7098 / IS 1554)", "std"], ["Derating factors", intl ? "IEC 60364-5-52 Tables B.52.14, B.52.17" : "IS 3961 / maker's data", "std"], ["Voltage drop limits", "IEC 60364-5-52 G.52.1: 3% lighting, 5% other uses (from the origin)", "std"], ["Aluminium factors", "Approximation from copper; use the maker's table for final sizing", "design"]];
  if (kind === "lighting") return [["Illuminance", intl ? "EN 12464-1:2021 maintained illuminance" : `IS 3646 (Part 1) recommended values; confirm against ${partD}`, "std"], ["Lumen method", "CIBSE / IESNA lumen method", "ok"], ["UF and MF", "Fitting photometric data", "design"]];
  if (kind === "earthing") return [["Electrode resistance", intl ? "BS 7430 rod formula" : "IS 3043:2018 cl. 9.2.2 formula", intl ? "std" : "ok"], ["Soil resistivity", "IS 3043 Table 1 typical values; measure on site", "ok"], ["Electrodes in parallel", "IS 3043: spaced at least their driven depth apart", "ok"], ["k values", "IEC 60364-5-54 Tables A.54.1, A.54.2", "std"], ["Target resistance", "Utility and authority requirements", "design"]];
  if (kind === "hvacload") return [["Method", "Simplified peak load (CLTD/SHGF style); ISHRAE and ASHRAE Fundamentals methods", "design"], ["Fresh air", intl ? "ASHRAE 62.1 Table 6-1, office" : `ISHRAE / ${partD}`, "std"], ["Outdoor design conditions", "ISHRAE weather data for the city", "std"], ["People, lighting, equipment gains", "ASHRAE Fundamentals typical values", "std"]];
  if (kind === "vent") return intl ? [["Exhaust rates", "ASHRAE 62.1 Table 6-4", "std"], ["Office outdoor air", "ASHRAE 62.1 Table 6-1", "std"], ["Car park in fire", "NBCS 2026 Part F 4.6.2: 12 ACH", "ok"]] : [["Air changes, normal operation", `${partD}, Section 3 (as referred by Part F 4.6.2)`, "std"], ["Car park in fire", "NBCS 2026 Part F 4.6.2: 12 ACH", "ok"], ["Natural vents 2.5%", "Common fire authority practice", "design"]];
  if (kind === "duct") return [["Friction factor", "Altshul-Tsal, ASHRAE Fundamentals Duct Design chapter", "std"], ["Rectangular equivalent", "Huebscher equation, ASHRAE Fundamentals", "std"], ["Friction rate and velocities", "Engineer's choice; SMACNA / ISHRAE guidance", "design"]];
  if (kind === "firereq") return [["Systems by occupancy and height", `NBCS 2026 Part F, Table ${C.OCC[inp.occupancy]?.table || "7A"} and its notes`, "ok"], ["Water and pump quantities", "NBCS 2026 Part F, Tables 7K and 7M", "ok"], ["Mains", "NBCS 2026 Part F, Table 8", "ok"], ["Hydrant pressures", "NBCS 2026 Part F, clause 5.1.1(f): 3.5 bar minimum, 7.0 bar maximum", "ok"], ["Heights, friction, duration chosen", "From the drawings and the hydraulic calculation", "design"]];
  if (kind === "alarm") return inp.basis === "intl"
    ? [["Detector spacing", "NFPA 72 Chapter 17: smoke 30 ft; heat per listing, Table 17.6.3.5.1 for ceiling height", "std"], ["Call points", "NFPA 72: within 5 ft of exits, 200 ft travel", "std"], ["Audibility", "NFPA 72 Chapter 18: 15 dBA above ambient, 75 dBA sleeping", "std"], ["Battery", "NFPA 72: 24 h standby + 5 min alarm (15 min voice)", "std"], ["Device currents, sounder output", "Equipment datasheets", "design"]]
    : [["Edition", "NBCS 2026 cites IS 2189:2026; these values are from IS 2189:2008 until checked against the 2026 edition", "std"], ["Detector spacing", "IS 2189:2008 cl. 6.3.2, 6.3.3: 7.5 m smoke, 5.3 m heat, height limits", "ok"], ["Call points", "IS 2189:2008 cl. 6.3.8: 30 m travel, 1.4 m high", "ok"], ["Audibility", "IS 2189:2008 cl. 4.3: 65 dB(A) or +5 dB(A); 75 dB(A) at bed head", "ok"], ["Zones", "IS 2189:2008 cl. 4.1.2, 4.2.2: 2,000 m², one floor, 20 detectors", "ok"], ["Battery hours", "Not fixed by IS 2189; 24 h + 30 min is common practice", "design"], ["Device currents, sounder output", "Equipment datasheets", "design"]];
  if (kind === "fire") return (inp.standard || "is15105") === "nfpa13"
    ? [["Coverage and spacing", "NFPA 13: 225 / 130 / 100 ft² per head; 15 ft and 12 ft spacing", "ok"], ["Density and area", "NFPA 13 design points (0.10 to 0.40 gpm/ft²)", "std"], ["Hose allowance and duration", "NFPA 13 minimums", "std"], ["Standpipes", "NFPA 14 Class I: 500 gpm + 250 gpm each, 100 psi residual", "std"]]
    : [["Coverage, spacing, density, area", "IS 15105:2021, as cited by NBCS 2026 (values as in the LPC rules and BS EN 12845 it follows)", "std"], ["Protection level, pumps, water", "Use the NBCS 2026 fire requirements sheet (Tables 7A to 7M)", "ok"], ["System required for the building", `${cd.fire}: entered by the engineer`, "design"], ["Yard hydrant spacing", "Engineer's input; check with the fire authority", "design"]];
  return [];
}
function Refs({ kind, inp }) {
  const list = refsFor(kind, inp);
  if (!list.length) return null;
  return (
    <section class="doc-sec calc-refs"><h3>References and checks</h3>
      <table class="doc-lines calc-small"><tbody>{list.map(([what, src, st]) => <tr><td>{what}</td><td>{src}</td><td class="nowrap">{st === "ok" ? "✓ Checked" : st === "std" ? "Confirm with code" : "Design choice"}</td></tr>)}</tbody></table>
      <p class="small">✓ Checked: against a published copy of the code table. Confirm with code: standard value not yet checked against your copy. Design choice: no fixed code value.</p>
    </section>
  );
}
