// Goa Directorate of Fire & Emergency Services, FORM-I (Initial No Objection Certificate), filled from the project.
// The questions are reproduced as printed on the Directorate's form. Answers are kept on the fire NOC approval (approvals.form1),
// filled from the client, approvals, NBCS fire requirements sheet, water sheet and drawing register, and the finished form can be
// saved as a PDF to the application's documents.
import { useState, useRef, useEffect } from "preact/hooks";
import { useStore, db, toast } from "../lib/store.js";
import { pdfBase64, downloadPdf, safeFile } from "../lib/email.js";
import { uploadFile } from "../components/files.jsx";
import { Button, Field, Input, Select, Textarea, Panel, Empty } from "../components/ui.jsx";
import * as C from "../lib/mepcalc.js";

const f0 = v => Math.round(v).toLocaleString("en-IN");
const YN = [["", "—"], ["YES", "Yes"], ["NO", "No"], ["NA", "NA"]];

// [no, question, type]. type: text (written answer), yn (Yes / No / NA with details and drawing reference), or a special block
export const Q = [
  ["1", "Name of the Owner of the premises and address for correspondence (Provide Telephone Number, Fax, Email ID if any).", "text"],
  ["2", "Authority approving the project and Approval Number", "text"],
  ["3", "Name of the Building", "text"],
  ["4", "Address of the Premises", "text"],
  ["5", "Height of the Building", "text"],
  ["6", "Area of the Plot", "text"],
  ["7", "Number of the Floors", "text"],
  ["8", "Floor Wise Built up Area", "floors"],
  ["9", "Total built up Area", "total"],
  ["10", "Open Area", "text"],
  ["11", "Type of Building Occupancy", "text"],
  ["12", "Sub – Occupancy Type", "text"],
  ["13", "Set backs", "setbacks"],
  ["14", "Surrounding of the Premises", "surround"],
  ["15", "Whether adequate passageway clearance of not less than 4.5 mtrs required for Fire Fighting Vehicles to enter the premises is provided? Indicate on the drawing and give cross reference to the drawing number.", "yn"],
  ["16", "Whether an arch or covered gate if constructed is having a clear head-room of not less than 5 mtrs? Indicate on the drawing and give cross reference to the drawing number.", "yn"],
  ["17", "Whether the surrounding area / road of the building is hard surfaced to carry maximum weight of fire engine ?", "yn"],
  ["18", "Whether the Service Ducts have been enclosed by wall of atleast 2 hours Fire Resistant Rating? Give details with relevant documents and give cross reference to the drawing number.", "yn"],
  ["19", "Whether the inspection door of the electrical shaft / duct is provided with 2 hours Fire Resistance? Give technical details with relevant documents.", "yn"],
  ["20", "Whether the Service Duct have been sealed at every floor with non-combustible materials with 1 hour fire Resistance Rating? Give technical details with relevant documents.", "yn"],
  ["21", "Whether the Air-Conditioning Ventilation System proposed to be installed confirm to (clause 3.4.8) of National Building of Code India, 2016 (Part 4 – Fire & Life Safety). Give technical details with relevant documents and give cross reference to the drawing number.", "yn"],
  ["22", "Whether the High Rise Building is proposed to be provided with Glass Facade? Give technical details with relevant documents and give cross reference to the drawing number.", "yn"],
  ["23", "Whether two Means of Escape one remote to each other are provided ? Identify the Main staircase & Fire Escape Staircase on the drawing and give cross reference to the drawing number", "yn"],
  ["24", "Means of Escape (Give Details)", "escape"],
  ["25", "Whether Fire Door of 2 hours Fire Resistance with Panic Bar is provided at appropriate places along the escape route? Indicate on the drawing and give cross reference to the drawing number.", "yn"],
  ["26", "Whether Pressurization of staircase is adopted to protect escape routes. Give details with relevant documents to confirm to Clause 4.10 of National Building Code of India, 2005 (Part 4 Fire & Life Safety).", "yn"],
  ["27", "Whether Refuge Area of 15 m2 for building above 24 mtrs. to 39 mtrs. is provided ? Identify on the drawing and give cross reference to the drawing number.", "yn"],
  ["28", "Whether Fire Tower (above 8 storey or 24 mts height) is provided? Identify on the drawing and give cross reference to the drawing number.", "yn"],
  ["29", "Whether Fire Lift (with 8 Passengers) is provided? Mention the numbers of Lifts provided. Identify on the drawing and give cross reference to the drawing number.", "yn"],
  ["30", "Whether Fire Lift operates on alternate Power supply? Indicate the source of Alternate Power supply with technical details.", "yn"],
  ["31", "Whether car parking at the Basement have minimum two Ramps / Exits one remote to the other?", "yn"],
  ["32", "Whether the Basement Floor is Seperatly Ventilated and Mechanical Extraction and Smoke Venting system proposed. Give details with relevant documnets to confirm to (Clause 4.6.2) of National Building Code of India 2016(Part 4, Fire and Life Safety).", "yn"],
  ["33", "FIRE FIGHTING INSTALLATIONS", "head"],
  ["33.1", "Whether Wet Riser of 100 mm of minimum internal diameter is being provided? Give details on the drawing and give cross reference here to the drawing number.", "yn"],
  ["33.2", "Whether Down Comer of 100 mm of minimum internal diameter is being provided ? Give details on the drawing and give cross reference here to the drawing number.", "yn"],
  ["33.3", "Whether Wet Riser Cum Down Comer of 100 mm of minimum internal diameter is being provided ? Give details on the drawing and give cross reference here to the drawing number.", "yn"],
  ["33.4", "Whether the Internal Hydrant / Landing Valves of 63 mm internal diameter is being provided on each floor with Hose Box having Reinforced Rubber Lined Hose (RRL) Type ‘B’ confirming to IS. 636/1988 and Hand Controlled Branch Pipe to cover each floor in the building. Give details on the drawing and give cross reference to the drawing number.", "yn"],
  ["33.5", "Whether Hose Reel Hose confirming to IS: 884/1985 of not less than 19 mm diameter have been provided on the Riser/ Down Comer on every floor. Give details on the drawing and give cross reference to the drawing number.", "yn"],
  ["33.6", "Whether Courtyard Fire Hydrants / External Hydrants of 150 mm are being provided ? Give details on the drawing and give cross reference to the drawing number.", "yn"],
  ["34", "Capacity of Water Tanks", "head"],
  ["34.1", "Underground Water Tank (capacity in litres). Give Technical details on the drawing and give cross reference to the drawing number.", "text"],
  ["34.2", "Overhead Water Tank (capacity in litres). Give Technical details on the drawing and give cross reference to the drawing number .", "text"],
  ["35", "Fire Pump Details", "pumphead"],
  ["35.1", "Jockey Pump. (Give details on the drawing and give cross reference to the drawing number).", "pump"],
  ["35.2", "Electric Main Pump. (Give details on the drawing and give cross reference to the drawing number).", "pump"],
  ["35.3", "Sprinkler Pump. (Give details on the drawing and give cross reference to the drawing number).", "pump"],
  ["35.4", "Stand-by Diesel Pump. (Give details on the drawing and give cross reference to the drawing number).", "pump"],
  ["36", "Whether Fire Brigade inlet are provided? Give details on the drawing and give cross reference to the drawing number.", "yn"],
  ["37", "Whether Fire Alarm Warning System conforming to BIS : 2189 / 2008 is being provided in the building? Give details on the drawing and cross reference to the drawing number", "yn"],
  ["37a", "(a) Whether the Alarm System is being provided in the Control Room or Other concpicious place on the Ground Floor and connected to both main and alternative power supply?", "yn"],
  ["37b", "(b) Whether Manual Call Point of Break Glass Type and Hooter is being provided near each staircase landing on every floor?", "yn"],
  ["38", "Whether suitable Smoke/ Heat/ Beam detectors is being provided and connected to the Fire Alarm System based on the class of occupancy and risk in the building. Give Technical details on the drawing and cross reference to the drawing number", "yn"],
  ["39", "Whether Automatic Sprinkler System is being provided wherever required as per class of of ocupancy and risk in the building? Give Technical details on the drawing and cross reference to the drawing number.", "yn"],
  ["40", "Whether the Automatic Sprinkler system is connected to separate water tank with deetails of pump capable of delivering water at adequate pressure? Give Technical details on the drawing and cross reference to the drawing number.", "yn"],
  ["41", "Whether Means of Escape is marked with Fire Safety Signages having Colour & Size confirming to IS:12349/1988. Indicate on the drawing and give cross reference to the drawing number.", "yn"],
  ["42", "Whether suitable First Aid Fire Extinguishers is being provided on each floor confirming to IS:15683/2006. Indicate on the drawing and give cross reference to the drawing number.", "yn"],
  ["43", "Whether Lighting protection is being provided as required under Part 8 Building Service Electrical & Allied installation – section 2 of National Building Code of India 2016 also confirm to Indian Standard (IS): 2309/1989.", "yn"],
  ["44", "Whether Barrier Free Access for disabled persons is being provided? Indicate on the drawing and give cross reference to the drawing number.", "yn"]
];
const ESCAPE = [["a", "(a) Number of Internal Staircases :"], ["b", "(b) Number of External Staircases:"], ["c", "(c) Width of Internal Staircases (Mtrs) :"], ["d", "(d) Width of External/Fire Escape Staircases (Mtrs) :"],
  ["e", "(e) Tread & Riser of Internal Staircase (Cms) :"], ["f", "(f) Tread & Risers of External/ Fire Escape Staircase (Cms) :"]];
const SIDES = [["north", "North"], ["south", "South"], ["east", "East"], ["west", "West"]];
const SETBACKS = [["front", "Front"], ["rear", "Rear"], ["side", "Side"]];
const FLOOR_NAMES = ["Basement Floor", "Stilt Floor", "Ground Floor", "Upper Ground Floor", "First Floor", "Second Floor", "Third Floor", "Fourth Floor", "Fifth Floor", "Sixth Floor", "Seventh Floor", "Eight Floor"];

export const blankForm = () => ({ a: {}, floors: FLOOR_NAMES.map(name => ({ name, area: "" })), setbacks: {}, surround: {}, escape: {}, architect: "", proprietor: "" });
const num = v => parseFloat(String(v || "").replace(/[^0-9.]/g, "")) || 0;
const totalArea = f => (f.floors || []).reduce((s, x) => s + num(x.area), 0);

/** what the project already knows, as Form I answers. Only empty answers are filled. */
export function fromProject(p, X, data) {
  const out = { a: {}, floors: null, notes: [] };
  const put = (k, v, ref, note) => { out.a[k] = { v, ...(ref ? { ref } : {}), ...(note ? { note } : {}) }; };
  const cl = X.client?.[p.client_id];
  if (cl) put("1", [cl.name, cl.contact_person && cl.contact_person !== cl.name ? `(${cl.contact_person})` : "", [cl.address, cl.city, cl.pincode].filter(Boolean).join(", "), [cl.phone && `Tel: ${cl.phone}`, cl.email && `Email: ${cl.email}`].filter(Boolean).join(", ")].filter(Boolean).join("\n"));
  const plan = (data.approvals || []).filter(a => a.project_id === p.id && /technical clearance|construction licence|plan approval|development permission/i.test(a.application) && a.reference_no)
    .sort((x, y) => (y.status === "approved") - (x.status === "approved"))[0];
  if (plan) put("2", `${plan.authority}\n${plan.reference_no}`);
  put("3", p.name);
  if (p.location) put("4", p.location);
  // drawings: fire drawings for the fire items
  const dr = (data.drawings || []).filter(d => d.project_id === p.id && d.status !== "superseded");
  const fireDr = dr.filter(d => d.discipline === "F" || /fire|sprinkler|hydrant|alarm/i.test(d.title || ""));
  const pick = re => (fireDr.filter(d => re.test(d.title || "")).map(d => d.number)[0]) || fireDr[0]?.number || "";
  const refRiser = pick(/riser|schematic|downcomer/i), refLayout = pick(/layout|plan|sprinkler/i), refAlarm = pick(/alarm|detection/i), refPump = pick(/pump|tank/i);
  // NBCS fire requirements sheet
  const fr = (data.calc_sheets || []).filter(c => c.project_id === p.id && c.kind === "firereq").sort((x, y) => String(y.updated_at || y.created_at).localeCompare(String(x.updated_at || x.created_at)))[0];
  if (fr) {
    const inp = fr.inputs || {}, o = C.fireReq(inp), occ = C.OCC[o.occ];
    if (o.h) put("5", `${C.r(o.h, 2)} MTR`);
    if (occ) put("11", occ.label.replace(/\s*\(.*\)$/, ""));
    const ffh = C.n(inp.dwg_ffh) || 3;
    const above = Math.round(C.n(inp.dwg_floors) || (o.h ? Math.floor(o.h / ffh) + 1 : 0));
    const below = Math.round(inp.dwg_basements === "" || inp.dwg_basements == null ? (inp.basement ? 1 : 0) : C.n(inp.dwg_basements));
    if (above) put("7", `${below ? (below > 1 ? `${below} BASEMENTS + ` : "BASEMENT + ") : ""}G+${above - 1} FLOORS`);
    if (above) out.floors = [...Array.from({ length: below }, (_, i) => below > 1 ? `Basement ${i + 1} Floor` : "Basement Floor"), "Ground Floor", ...Array.from({ length: above - 1 }, (_, i) => FLOOR_NAMES[4 + i] || `Floor ${i + 1}`)];
    const r = o.r || {}, w = o.w;
    const yn = v => (v ? "YES" : "NO");
    if (o.r) {
      const main = o.main ? `${o.main} mm` : "";
      put("33.1", yn(r.wr), refRiser, r.wr && main ? `Wet riser ${main} dia.` : "");
      put("33.2", yn(r.dc), refRiser, r.dc ? `Down comer ${main || "100 mm"} dia.` : "");
      put("33.3", "NO", "", "");
      put("33.4", yn(r.wr || r.dc), refRiser, r.wr || r.dc ? "Single-outlet 63 mm landing valve with hose box on each floor" : "");
      put("33.5", yn(r.reel), refRiser, r.reel ? "First-aid hose reel on every floor" : "");
      put("33.6", yn(r.yh), refLayout, "");
      put("36", yn(r.wr || r.dc || r.yh), refRiser, "");
      put("37", yn(r.fa), refAlarm, r.fa ? "To IS 2189" : "");
      if (r.fa) { put("37a", "YES", refAlarm, "Fire alarm panel on the ground floor, on main and standby supply"); put("37b", "YES", refAlarm, "At each staircase landing on every floor"); put("38", "YES", refAlarm, ""); }
      put("39", yn(r.spr), refLayout, typeof r.spr === "string" ? `Required: ${r.spr}` : "");
      if (r.spr) put("40", "YES", refPump, "");
      put("42", yn(r.ext), refLayout, "");
    }
    if (w) {
      put("34.1", `${f0(w.water)} litres (fire water, ${f0(w.dur)} minutes)`, refPump);
      const head = o.head ? `${C.r(o.head, 1)} m head` : "";
      out.a["35.2"] = { v: `Electric main pump, ${head}`, cap: f0(w.pump), ref: refPump };
      out.a["35.4"] = { v: `Diesel pump of equal capacity, ${head}`, cap: f0(w.pump), ref: refPump };
      if (r.spr) out.a["35.3"] = { v: "Combined with the main pump", cap: "", ref: refPump };
      out.a["35.1"] = { v: "To maintain system pressure", cap: "", ref: refPump };
    }
    if (inp.basement) put("32", "YES", "", "Mechanical extraction for 12 air changes per hour in a fire, as NBCS 2026 Part F 4.6.2");
    out.notes.push(`Fire items from calculation ${fr.number || ""} (${o.level || "NBCS 2026"})`);
  }
  // water sheet: domestic tanks
  const ws = (data.calc_sheets || []).filter(c => c.project_id === p.id && c.kind === "water").sort((x, y) => String(y.updated_at || y.created_at).localeCompare(String(x.updated_at || x.created_at)))[0];
  if (ws) {
    const o = C.waterDemand(ws.inputs || {});
    const fire = out.a["34.1"]?.v;
    put("34.1", `${f0(o.ug)} litres domestic${C.n(ws.inputs?.fire_reserve) ? ` (including ${f0(C.n(ws.inputs.fire_reserve))} litres fire reserve)` : ""}${fire ? `; ${fire}` : ""}`, refPump);
    put("34.2", `${f0(o.oh)} litres domestic`, refPump);
  }
  if (p.built_up_area && (p.area_unit || "sq ft") !== "sq ft") put("9", String(p.built_up_area));
  return out;
}

export function Form1Page({ id }) {
  const { data, X } = useStore();
  const ap = (data.approvals || []).find(a => a.id === id);
  const [f, setF] = useState(() => ({ ...blankForm(), ...(ap?.form1 || {}) }));
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState(false);
  const ref = useRef(), first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved(false);
    const t = setTimeout(async () => { if (await db.update("approvals", id, { form1: f })) setSaved(true); }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(f)]);
  if (!ap) return <Empty title="Application not found" action={<a class="btn" href="#/approvals">All approvals</a>} />;
  const p = X.project[ap.project_id];
  const back = p ? `#/projects/${p.id}?tab=approvals` : "#/approvals";
  const A = k => f.a?.[k] || {};
  const setA = (k, key, v) => setF(o => ({ ...o, a: { ...o.a, [k]: { ...(o.a?.[k] || {}), [key]: v } } }));
  const fill = () => {
    if (!p) return;
    const src = fromProject(p, X, data);
    let n = 0;
    setF(o => {
      const a = { ...o.a };
      for (const [k, v] of Object.entries(src.a)) {
        const cur = a[k] || {};
        const merged = { ...cur };
        for (const [kk, vv] of Object.entries(v)) if (vv !== "" && vv != null && !String(cur[kk] || "").trim()) { merged[kk] = vv; n++; }
        a[k] = merged;
      }
      const floors = src.floors && (o.floors || []).every(x => !String(x.area).trim()) ? src.floors.map(name => ({ name, area: "" })) : o.floors;
      return { ...o, a, floors };
    });
    setTimeout(() => toast(n ? `Filled ${n} answers from the project. Check each one before you sign.` : "Nothing new to fill: answers you've typed are kept."), 0);
  };
  const saveToApp = async () => {
    setBusy(true);
    try {
      const b64 = await pdfBase64(ref.current);
      const bytes = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
      const file = new File([bytes], safeFile(`${p?.number || ""} Form I Initial Fire NOC ${p?.name || ""}`) + ".pdf", { type: "application/pdf" });
      const fr = await uploadFile(file, { projectId: ap.project_id, kind: "approval", shared: !!ap.shared_with_client, folder: "approvals" });
      if (!fr) throw new Error("Upload failed.");
      const ids = (ap.file_ids || []).filter(x => x !== f.file_id);
      const checklist = (ap.checklist || []).map(x => /application form/i.test(x.text) ? { ...x, done: true } : x);
      const nf = { ...f, file_id: fr.id, saved_at: new Date().toISOString() };
      if (await db.update("approvals", ap.id, { file_ids: [...ids, fr.id], checklist, form1: nf }, "Form I saved to the application's documents")) { first.current = true; setF(nf); }
    } catch (e) { toast(e.message || "Couldn't save the PDF.", true); }
    setBusy(false);
  };
  const drawings = (data.drawings || []).filter(d => d.project_id === ap.project_id).map(d => d.number);
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={back}>← {p ? p.name : "Approvals"}</a>
        <div class="row wrap">
          <span class="small muted" role="status">{saved ? "Saved" : "Saving…"}</span>
          <Button onClick={fill}>Fill from project</Button>
          <Button kind="primary" disabled={busy} onClick={saveToApp}>{busy ? "Making PDF…" : f.file_id ? "Save new PDF to the application" : "Save PDF to the application"}</Button>
          <Button onClick={() => downloadPdf(ref.current, safeFile(`Form I ${p?.name || ""}`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      <div class="calc-wrap">
        <div class="calc-form no-print">
          <Panel title="Form I: Initial fire NOC">
            <p class="small">The Directorate of Fire &amp; Emergency Services' checklist for an initial NOC. "Fill from project" takes the owner, approvals, NBCS fire sheet, water sheet and fire drawings; it never overwrites what you've typed. Answer Yes, No or NA for each item and give the drawing number.{f.saved_at ? ` Last saved to the application on ${new Date(f.saved_at).toLocaleDateString("en-IN")}.` : ""}</p>
          </Panel>
          <datalist id="f1-dr">{drawings.map(d => <option value={d} />)}</datalist>
          <Panel title="Building">
            {Q.filter(q => +q[0] <= 14 && !q[0].includes(".")).map(([k, q, t]) => <F1Input k={k} q={q} t={t} f={f} setF={setF} A={A} setA={setA} />)}
          </Panel>
          <Panel title="Access, services and escape">
            {Q.filter(q => +q[0] >= 15 && +q[0] <= 32).map(([k, q, t]) => <F1Input k={k} q={q} t={t} f={f} setF={setF} A={A} setA={setA} />)}
          </Panel>
          <Panel title="Fire fighting installations">
            {Q.filter(q => parseFloat(q[0]) >= 33).map(([k, q, t]) => <F1Input k={k} q={q} t={t} f={f} setF={setF} A={A} setA={setA} />)}
          </Panel>
          <Panel title="Signatures">
            <div class="fields">
              <Field label="Name of the Architect" id="f1-ar"><Input id="f1-ar" value={f.architect} onValue={v => setF(o => ({ ...o, architect: v }))} /></Field>
              <Field label="Name of the Proprietor" id="f1-pr"><Input id="f1-pr" value={f.proprietor} onValue={v => setF(o => ({ ...o, proprietor: v }))} /></Field>
            </div>
          </Panel>
        </div>
        <div class="calc-doc f1-doc"><Form1Doc f={f} docRef={ref} /></div>
      </div>
    </>
  );
}

const short = q => q.replace(/\s*(Give|Indicate|Identify|Mention).*$/s, "").replace(/\s*\(Provide.*$/, "").slice(0, 150);
function F1Input({ k, q, t, f, setF, A, setA }) {
  const a = A(k);
  const lab = `${k}. ${short(q)}`;
  if (t === "head" || t === "pumphead") return <h4 class="f1-h">{k}. {q}</h4>;
  if (t === "text") return <Field label={lab} id={"f1-" + k} wide><Textarea id={"f1-" + k} rows={k === "1" || k === "2" ? 3 : 1} value={a.v || ""} onValue={v => setA(k, "v", v)} /></Field>;
  if (t === "total") return <p class="small f1-q"><b>9. Total built up area:</b> {totalArea(f) ? `${C.r(totalArea(f), 2)} sq. m, the sum of the floors above` : "the sum of the floors above"}</p>;
  if (t === "floors") return (
    <div class="f1-q"><b class="small">8. Floor wise built up area (sq. m)</b>
      <div class="f1-floors">{(f.floors || []).map((x, i) => (
        <div class="f1-floor"><Input aria-label="Floor" value={x.name} onValue={v => setF(o => ({ ...o, floors: o.floors.map((y, j) => j === i ? { ...y, name: v } : y) }))} />
          <Input aria-label={`${x.name} area`} class="f1-area" value={x.area} placeholder="NA" onValue={v => setF(o => ({ ...o, floors: o.floors.map((y, j) => j === i ? { ...y, area: v } : y) }))} />
          <button type="button" class="icon-btn" aria-label={"Remove " + x.name} onClick={() => setF(o => ({ ...o, floors: o.floors.filter((_, j) => j !== i) }))}>×</button></div>))}</div>
      <button type="button" class="link sm" onClick={() => setF(o => ({ ...o, floors: [...(o.floors || []), { name: "", area: "" }] }))}>Add floor</button>
    </div>);
  if (t === "setbacks") return (
    <div class="f1-q"><b class="small">13. Set backs, required and existing</b>
      {SETBACKS.map(([s, l]) => <div class="row f1-pair"><span>{l}</span><Input aria-label={`${l} required`} placeholder="Required" value={f.setbacks?.[s]?.[0] || ""} onValue={v => setF(o => ({ ...o, setbacks: { ...o.setbacks, [s]: [v, o.setbacks?.[s]?.[1] || ""] } }))} />
        <Input aria-label={`${l} existing`} placeholder="Existing" value={f.setbacks?.[s]?.[1] || ""} onValue={v => setF(o => ({ ...o, setbacks: { ...o.setbacks, [s]: [o.setbacks?.[s]?.[0] || "", v] } }))} /></div>)}
    </div>);
  if (t === "surround") return (
    <div class="f1-q"><b class="small">14. Surrounding of the premises</b>
      {SIDES.map(([s, l]) => <div class="row f1-pair"><span>{l}</span><Input aria-label={l} value={f.surround?.[s] || ""} placeholder="e.g. Property under Survey No. 89/129" onValue={v => setF(o => ({ ...o, surround: { ...o.surround, [s]: v } }))} /></div>)}
    </div>);
  if (t === "escape") return (
    <div class="f1-q"><b class="small">24. Means of escape</b>
      {ESCAPE.map(([s, l]) => <div class="row f1-pair"><span>{l.replace(/\s*:$/, "")}</span><Input aria-label={l} value={f.escape?.[s] || ""} placeholder="NA" onValue={v => setF(o => ({ ...o, escape: { ...o.escape, [s]: v } }))} /></div>)}
    </div>);
  if (t === "pump") return (
    <div class="f1-q"><b class="small">{lab}</b>
      <div class="row f1-pair"><Input aria-label={`${k} details`} placeholder="Details" value={a.v || ""} onValue={v => setA(k, "v", v)} /><Input aria-label={`${k} capacity`} class="f1-area" placeholder="L/min" value={a.cap || ""} onValue={v => setA(k, "cap", v)} />
        <Input aria-label={`${k} drawing`} list="f1-dr" class="f1-ref" placeholder="Drawing no." value={a.ref || ""} onValue={v => setA(k, "ref", v)} /></div>
    </div>);
  return (
    <div class="f1-q"><b class="small">{lab}</b>
      <div class="row f1-pair"><Select aria-label={`${k} answer`} value={a.v || ""} onValue={v => setA(k, "v", v)} options={YN} />
        <Input aria-label={`${k} details`} placeholder="Details (optional)" value={a.note || ""} onValue={v => setA(k, "note", v)} />
        <Input aria-label={`${k} drawing`} list="f1-dr" class="f1-ref" placeholder="Drawing no." value={a.ref || ""} onValue={v => setA(k, "ref", v)} /></div>
    </div>);
}

// ------------------------------------------------------------------ the printed form, in the Directorate's layout
const Ans = ({ a }) => <td class="f1-a">{a.v ? <b>{a.v}</b> : null}{a.note ? <div>{a.note}</div> : null}{a.ref ? <div class="f1-ref-t">Drg. No. {a.ref}</div> : null}</td>;
export function Form1Doc({ f, docRef }) {
  const A = k => f.a?.[k] || {};
  const tot = totalArea(f);
  const row = ([k, q, t]) => {
    const no = k.replace(/[ab]$/, "");
    const label = /[ab]$/.test(k) ? "" : no;
    if (t === "head") return <tr class="f1-head"><td>{k}</td><td colSpan={2}><b>{q}</b></td></tr>;
    if (t === "pumphead") return <tr class="f1-head"><td>{k}</td><td><b>{q}</b></td><td class="f1-a"><div class="f1-pumpcols"><b>Details</b><b>Capacity in Litre/Min.</b></div></td></tr>;
    if (t === "pump") { const a = A(k); return <tr><td>{k}</td><td>{q}</td><td class="f1-a"><div class="f1-pumpcols"><span>{a.v || ""}{a.ref ? <div class="f1-ref-t">Drg. No. {a.ref}</div> : null}</span><span>{a.cap || ""}</span></div></td></tr>; }
    if (t === "floors") return <tr><td>{k}.</td><td>{q}</td><td class="f1-a"><table class="f1-in"><tbody>{(f.floors || []).map(x => <tr><td>{x.name}</td><td>-</td><td class="r">{String(x.area).trim() || "NA"}</td><td>Sq. mtrs</td></tr>)}</tbody></table></td></tr>;
    if (t === "total") return <tr><td>{k}.</td><td>{q}</td><td class="f1-a"><b>{tot ? C.r(tot, 2).toLocaleString("en-IN", { maximumFractionDigits: 2 }) : ""}</b> :Sq. mtrs</td></tr>;
    if (t === "setbacks") return <tr><td>{k}.</td><td>{q}</td><td class="f1-a"><table class="f1-in"><thead><tr><th /><th>Required<br />(Sq. mtrs)</th><th>Existing<br />(Sq. mtrs)</th></tr></thead><tbody>{SETBACKS.map(([s, l]) => <tr><td>{l}</td><td>{f.setbacks?.[s]?.[0] || ""}</td><td>{f.setbacks?.[s]?.[1] || ""}</td></tr>)}</tbody></table></td></tr>;
    if (t === "surround") return <tr><td>{k}.</td><td>{q}</td><td class="f1-a"><table class="f1-in"><tbody>{SIDES.map(([s, l]) => <tr><td class="nowrap">{l} -</td><td>{f.surround?.[s] || ""}</td></tr>)}</tbody></table></td></tr>;
    if (t === "escape") return <tr><td>{k}.</td><td><b>{q}</b>{ESCAPE.map(([, l]) => <div class="f1-sub">{l}</div>)}</td><td class="f1-a">{ESCAPE.map(([s]) => <div class="f1-sub"><b>{f.escape?.[s] || "NA"}</b></div>)}</td></tr>;
    if (t === "text") { const a = A(k); return <tr><td>{label}{label && !label.includes(".") ? "." : ""}</td><td>{q}</td><td class="f1-a"><b class="prewrap">{a.v || ""}</b>{a.ref ? <div class="f1-ref-t">Drg. No. {a.ref}</div> : null}</td></tr>; }
    return <tr><td>{label}{label && !label.includes(".") ? "." : ""}</td><td>{q}</td><Ans a={A(k)} /></tr>;
  };
  return (
    <div class="f1" ref={docRef}>
      <section class="f1-cover">
        <h1>GOVERNMENT OF GOA<br />DIRECTORATE OF FIRE &amp; EMERGENCY SERVICES<br />ST. INEZ, PANAJI – GOA</h1>
        <h2 class="f1-red">FORM-I</h2>
        <h2>INITIAL NO OBJECTION CERTIFICATE</h2>
        <p>(The FORM-P shall be forwarded with an application addressed to the Director, Directorate of Fire and Emergency Services, St. Inez, Panaji – Goa)</p>
        <h2>INSTRUCTIONS FOR FILLING FORM-I</h2>
        <ol>
          <li>If more than one building is proposed, applicant should attach separate checklist for each building.</li>
          <li>If an item in the checklist is complied with, mark ‘<b>Yes</b>’ and if an item is not complied with, mark ‘<b>No</b>’. If an item is not applicable to the particular building, mark ‘<b>NA</b>’ (<u>Not Applicable</u>).</li>
          <li>In the pre-construction stage, relevant documents regarding Fire Prevention, Life Safety &amp; Fire Protection Measures of the proposed building shall be attached as per <b>Form-I</b>.</li>
        </ol>
        <p class="f1-x">---------------------xxx-------------------</p>
      </section>
      <section class="f1-form pdf-new-page">
        <h2>FORM-I</h2>
        <p class="f1-c">(To be filled by the Applicant)</p>
        <table class="f1-t"><colgroup><col style="width:9%" /><col style="width:45%" /><col style="width:46%" /></colgroup>
          <tbody>{Q.map(row)}</tbody></table>
        <div class="f1-sign"><div><div class="f1-sigspace" /><b>Name of the Architect<br />and Signature with Seal</b><div>{f.architect}</div></div><div><div class="f1-sigspace" /><b>Name of the Proprietor<br />and Signature with Seal</b><div>{f.proprietor}</div></div></div>
      </section>
    </div>
  );
}
