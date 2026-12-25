// EPC quotations: supply, installation, testing and commissioning of fire, HVAC, plumbing, electrical and civil works.
// Two ways to price: rates × quantities (from the client's BOQ, our calculations, or entered) with a total, or unit rates only,
// quantities measured at site. Kept in quotations (kind 'epc') so sending, acceptance, order confirmation and projects work as usual.
import { useState, useEffect, useRef } from "preact/hooks";
import { useStore, db, go, S, toast, isAdmin } from "../lib/store.js";
import { money, money2, fmtDateDoc, todayIso, addDaysIso, num, byName, byNumberDesc, amountInWords } from "../lib/format.js";
import { nextNumber } from "../lib/calc.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Panel, Seg, Check, Empty, cx } from "../components/ui.jsx";
import { DocSheet, Party, Signature } from "../components/doc.jsx";
import { ClientEditor } from "./clients.jsx";
import { DISCIPLINES, DISC_KEYS, LIBRARY, MAKES, EXCLUSIONS, TERMS, PAYMENT, CIVIL_PAY, civilStages, hasMep, hasCivil, printable, sectionsFor, blankItem, newSection, parseBoq, epcTotals } from "../lib/epc.js";
import { boqFor } from "../lib/boq.js";

const BOQ_DISC = { Plumbing: "P", "Fire protection": "FP", Electrical: "E", HVAC: "M" };
const WORK = { FP: "fire protection", M: "HVAC", P: "plumbing and drainage", E: "electrical", C: "civil and structural" };
const discNames = ds => ds.map(d => WORK[d]).join(", ").replace(/, ([^,]*)$/, " and $1");
export const epcSubject = q => `Supply, installation, testing and commissioning of ${discNames(printable(q.epc || {}).discs || [])} works`;

/* ---------- starting a new EPC quotation ---------- */
export function NewEpc({ seed, onClose }) {
  const { data, X } = useStore();
  const s = X.s;
  const enq = seed?.enquiry_id ? data.enquiries.find(e => e.id === seed.enquiry_id) : null;
  const [f, setF] = useState({ client_id: seed?.client_id || enq?.client_id || "", title: enq ? [enq.project_type, enq.location].filter(Boolean).join(", ") : "", location: enq?.location || "",
    src: "", discs: ["FP"], mode: "qty", start: "library", paste: "", pasteDisc: "FP" });
  const [err, setErr] = useState(""); const [addClient, setAddClient] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const pickProject = id => { const p = X.project[id]; setF(o => ({ ...o, src: id, ...(p ? { title: o.title || p.name, client_id: o.client_id || p.client_id || "", location: o.location || p.location || "" } : {}) })); };
  const toggle = d => setF(o => ({ ...o, discs: o.discs.includes(d) ? o.discs.filter(x => x !== d) : [...o.discs, d] }));
  const create = async () => {
    setErr("");
    if (!f.client_id) return setErr("Choose the client.");
    if (!f.title.trim()) return setErr("Give the quotation a title, usually the project name.");
    if (!f.discs.length) return setErr("Choose at least one type of work.");
    const rates = s.epc_rates || {};
    let sections = [];
    if (f.start === "library") sections = sectionsFor(f.discs, rates);
    if (f.start === "paste") {
      const rows = parseBoq(f.paste);
      if (!rows.some(x => !x.head)) return setErr("Paste the client's BOQ rows: description, unit and quantity, copied from Excel.");
      let cur = null;
      for (const x of rows) {
        if (x.head) { cur = { ...newSection(f.pasteDisc, x.head), items: [] }; sections.push(cur); continue; }
        if (!cur) { cur = { ...newSection(f.pasteDisc, "As per the client's bill of quantities"), items: [] }; sections.push(cur); }
        cur.items.push(x);
      }
      sections = sections.filter(x => x.items.length);
    }
    if (f.start === "calcs") {
      const lines = boqFor((data.calc_sheets || []).filter(c => c.project_id === f.src));
      if (!lines.length) return setErr("That project has no calculation sheets yet. Choose another start, or add calculations to the project first.");
      for (const d of f.discs) {
        const mine = lines.filter(x => BOQ_DISC[x.disc] === d);
        if (mine.length) sections.push({ ...newSection(d, `${DISCIPLINES[d].name}: from the design calculations`), items: mine.map(x => ({ ...blankItem(), item: x.item, unit: x.unit, qty: x.qty ?? "" })) });
      }
      if (!sections.length) return setErr("None of the project's calculations are for the types of work chosen.");
    }
    const e = { mode: f.mode, discs: f.discs, sections, gst_pct: 18, discount_pct: 0, weeks: 12, dlp_months: 12, basis: f.start === "paste" ? "client" : f.start === "calcs" ? "calcs" : "ours",
      makes: Object.fromEntries(f.discs.map(d => [d, MAKES[d]])), source_project_id: f.src || null, ...(hasCivil(f.discs) ? { civil_pay: { ...CIVIL_PAY } } : {}) };
    const t = epcTotals(e);
    setBusy(true);
    const r = await db.insert("quotations", { kind: "epc", number: nextNumber(s.quotation_prefix, data.quotations.map(p => p.number), X.fy.short), revision: 0, client_id: f.client_id, title: f.title.trim(), location: f.location || null,
      project_type: "EPC: " + f.discs.map(d => DISCIPLINES[d].short).join(", "), issue_date: todayIso(), valid_until: addDaysIso(todayIso(), 30), status: "draft", fee_basis: "lump", total_fee: t.net,
      stages: hasMep(f.discs) ? PAYMENT.map(x => ({ ...x, weeks: 0, revisions: 0 })) : civilStages(CIVIL_PAY), scope: null, exclusions: f.discs.map(d => EXCLUSIONS[d]).join("\n"), terms: s.epc_terms || TERMS, epc: e }, "EPC quotation started");
    setBusy(false);
    if (r && enq) await db.update("enquiries", enq.id, { status: "quoting", quotation_id: r.id, client_id: r.client_id });
    if (r) { onClose(); go("/epc/" + r.id); }
  };
  const projects = data.projects.filter(p => p.status !== "cancelled").sort(byNumberDesc);
  return (
    <Modal title="New EPC quotation" size="wide" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={create}>Start</Button></div></>}>
      <p class="hint">For supply, installation, testing and commissioning work, priced item by item. You can change everything on the next page.</p>
      <div class="fields">
        <Field label="Client" id="ep-c"><Select id="ep-c" value={f.client_id} onValue={v => v === "__new" ? setAddClient(true) : set("client_id", v)} placeholder="Choose client" options={[...data.clients.slice().sort(byName).map(c => [c.id, c.name]), ["__new", "+ New client…"]]} /></Field>
        <Field label="Linked project (optional)" id="ep-p" hint="Fills the title and client, and lets you take quantities from its calculations"><Select id="ep-p" value={f.src} onValue={pickProject} placeholder="None" options={projects.map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
        <Field label="Project title" id="ep-t" wide><Input id="ep-t" value={f.title} onValue={v => set("title", v)} placeholder="e.g. Residential tower, Margao" /></Field>
        <Field label="Site location" id="ep-l" wide><Input id="ep-l" value={f.location} onValue={v => set("location", v)} /></Field>
      </div>
      <h3 class="sub-h">Type of work</h3>
      <div class="row wrap">{DISC_KEYS.map(d => <Check id={"ep-d" + d} checked={f.discs.includes(d)} onValue={() => toggle(d)}>{DISCIPLINES[d].name}</Check>)}</div>
      <h3 class="sub-h">Pricing</h3>
      <Seg label="Pricing" value={f.mode} onChange={v => set("mode", v)} options={[["qty", "Rate × quantity, with a total"], ["rate", "Unit rates only"]]} />
      <p class="hint">{f.mode === "qty" ? "Each item has a quantity and a rate; the quotation shows amounts, a total and GST. Use this when the client gives a BOQ with quantities." : "Each item has a rate per unit and no quantity; billing is on quantities measured at site. Use this when the client asks for rates only."}</p>
      <h3 class="sub-h">Start from</h3>
      <Seg label="Start from" value={f.start} onChange={v => set("start", v)} options={[["library", "Our standard items"], ["paste", "Client's BOQ"], ["calcs", "Project's calculations"]]} />
      {f.start === "library" && <p class="hint">Every standard item for the chosen work, grouped as a contractor would price it{Object.keys(X.s.epc_rates || {}).length ? ", with rates from your rate library" : ""}. Remove what you don't need.</p>}
      {f.start === "paste" && <div class="fields">
        <Field label="These items are for" id="ep-pd"><Select id="ep-pd" value={f.pasteDisc} onValue={v => set("pasteDisc", v)} options={DISC_KEYS.map(d => [d, DISCIPLINES[d].name])} /></Field>
        <Field label="Paste the client's BOQ" id="ep-ps" wide hint="Select the rows in Excel (item no., description, unit, quantity, and rate if any) and paste here. Rows with only a description become section headings.">
          <Textarea id="ep-ps" rows={8} value={f.paste} onValue={v => set("paste", v)} placeholder={"1\tMS pipe, 100 mm, heavy class\tm\t250\n2\tLanding valve, 63 mm\tnos\t24"} /></Field>
        {f.paste && <p class="small muted">{parseBoq(f.paste).filter(x => !x.head).length} items read.</p>}
      </div>}
      {f.start === "calcs" && <p class="hint">{f.src ? `Quantities from the calculation sheets of ${X.project[f.src]?.name}: pipes, cables, fittings and equipment.` : "Choose the linked project above."}</p>}
      {err && <p class="field-err">{err}</p>}
      {addClient && <ClientEditor onClose={() => setAddClient(false)} onSaved={c => set("client_id", c.id)} />}
    </Modal>
  );
}

/* ---------- the editor ---------- */
export function EpcEditor({ id }) {
  const { data, X } = useStore();
  const q = data.quotations.find(x => x.id === id);
  const [e, setE] = useState(() => q?.epc ? JSON.parse(JSON.stringify(q.epc)) : null);
  const [f, setF] = useState(() => q ? { title: q.title, client_id: q.client_id, location: q.location || "", number: q.number, issue_date: q.issue_date, valid_until: q.valid_until || "", stages: (q.stages || []).map(x => ({ ...x })), exclusions: q.exclusions || "", terms: q.terms || "", scope: q.scope || "" } : null);
  const [saved, setSaved] = useState(true);
  const [paste, setPaste] = useState(null);
  const first = useRef(true);
  const locked = q && q.status !== "draft";
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (locked) return;
    setSaved(false);
    const t = setTimeout(async () => {
      const tt = epcTotals(e);
      const r = await db.update("quotations", id, { epc: e, title: f.title.trim() || q.title, client_id: f.client_id, location: f.location || null, number: f.number, issue_date: f.issue_date, valid_until: f.valid_until || null,
        project_type: "EPC: " + (e.discs || []).map(d => DISCIPLINES[d].short).join(", "), total_fee: tt.net, stages: f.stages, exclusions: f.exclusions || null, terms: f.terms || null, scope: f.scope || null });
      if (r) setSaved(true);
    }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(e), JSON.stringify(f)]);
  if (!q || !e) return <Empty title="Quotation not found" action={<a class="btn" href="#/quotations">Quotations</a>} />;
  const t = epcTotals(e), s = X.s, qtyMode = t.qtyMode;
  const setK = (k, v) => setE(o => ({ ...o, [k]: v }));
  const setSec = (si, patch) => setE(o => ({ ...o, sections: o.sections.map((x, j) => j === si ? { ...x, ...patch } : x) }));
  const setItem = (si, ii, k, v) => setE(o => ({ ...o, sections: o.sections.map((x, j) => j === si ? { ...x, items: x.items.map((y, m) => m === ii ? { ...y, [k]: v } : y) } : x) }));
  const syncPay = (discs, cp) => setF(o => {
    const civilOnly = !hasMep(discs) && hasCivil(discs), isCivil = o.stages.length && o.stages.every(x => x.ra);
    if (civilOnly) return { ...o, stages: civilStages(cp || CIVIL_PAY) };
    if (isCivil || !o.stages.length) return { ...o, stages: PAYMENT.map(x => ({ ...x, weeks: 0, revisions: 0 })) };
    return o;
  });
  const addDisc = d => { const discs = [...e.discs, d]; setE(o => ({ ...o, discs, sections: [...o.sections, ...sectionsFor([d], s.epc_rates || {})], makes: { ...(o.makes || {}), [d]: MAKES[d] }, ...(d === "C" && !o.civil_pay ? { civil_pay: { ...CIVIL_PAY } } : {}) })); syncPay(discs, e.civil_pay); };
  const dropDisc = d => { const discs = e.discs.filter(x => x !== d); setE(o => ({ ...o, discs, sections: o.sections.filter(x => x.disc !== d) })); syncPay(discs, e.civil_pay); };
  const setCp = (k, v) => { const cp = { ...(e.civil_pay || CIVIL_PAY), [k]: v }; setK("civil_pay", cp); if (!hasMep(e.discs)) setF(o => ({ ...o, stages: civilStages(cp) })); };
  const fillRates = () => { const R = s.epc_rates || {}; let n = 0; setE(o => ({ ...o, sections: o.sections.map(x => ({ ...x, items: x.items.map(y => { if ((y.rate === "" || y.rate == null) && y.code && R[y.code] != null) { n++; return { ...y, rate: R[y.code] }; } return y; }) })) })); setTimeout(() => toast(n ? `${n} rates filled from your library` : "No empty rates matched your library"), 50); };
  const saveRates = async () => {
    if (!isAdmin()) return toast("Only an admin can change the rate library.", true);
    const R = { ...(s.epc_rates || {}) }; let n = 0;
    for (const x of e.sections) for (const y of x.items) if (y.code && y.rate !== "" && y.rate != null) { R[y.code] = num(y.rate); n++; }
    await db.saveSettings({ ...(data.settings || {}), epc_rates: R }, `${n} rates saved to your rate library`);
  };
  const prune = () => setE(o => ({ ...o, sections: o.sections.map(x => ({ ...x, items: x.items.filter(y => qtyMode ? num(y.qty) > 0 : y.rate !== "" && y.rate != null) })).filter(x => x.items.length) }));
  const pctSum = f.stages.reduce((a, x) => a + num(x.pct), 0);
  const setSt = (i, k, v) => setF(o => ({ ...o, stages: o.stages.map((x, j) => j === i ? { ...x, [k]: v } : x) }));
  const revise = async () => { await db.update("quotations", q.id, { status: "draft", revision: num(q.revision) + 1, issue_date: todayIso() }, `Revision R${num(q.revision) + 1} started`); };
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={"#/quotations/" + q.id}>← {q.number}{q.revision ? ` R${q.revision}` : ""}</a>
        <div class="row wrap">
          <span class="small muted" role="status">{locked ? "Sent: start a revision to change it" : saved ? "Saved" : "Saving…"}</span>
          {locked && <Button kind="primary" onClick={revise}>Start revision R{num(q.revision) + 1}</Button>}
          <a class="btn primary" href={"#/quotations/" + q.id}>View quotation</a>
        </div>
      </div>
      <fieldset class="epc-ed" disabled={locked}>
        <Panel title="Quotation">
          <div class="fields">
            <Field label="Project title" id="ee-t" wide><Input id="ee-t" value={f.title} onValue={v => setF(o => ({ ...o, title: v }))} /></Field>
            <Field label="Client" id="ee-c"><Select id="ee-c" value={f.client_id} onValue={v => setF(o => ({ ...o, client_id: v }))} options={data.clients.slice().sort(byName).map(c => [c.id, c.name])} /></Field>
            <Field label="Site location" id="ee-l"><Input id="ee-l" value={f.location} onValue={v => setF(o => ({ ...o, location: v }))} /></Field>
            <Field label="Quotation no." id="ee-n"><Input id="ee-n" class="mono" value={f.number} onValue={v => setF(o => ({ ...o, number: v }))} /></Field>
            <Field label="Date" id="ee-d"><Input id="ee-d" type="date" value={f.issue_date} onValue={v => setF(o => ({ ...o, issue_date: v }))} /></Field>
            <Field label="Valid until" id="ee-v"><Input id="ee-v" type="date" value={f.valid_until} onValue={v => setF(o => ({ ...o, valid_until: v }))} /></Field>
          </div>
          <div class="sub-h"><h3>Pricing</h3></div>
          <Seg label="Pricing" value={e.mode} onChange={v => setK("mode", v)} options={[["qty", "Rate × quantity, with a total"], ["rate", "Unit rates only"]]} />
          <div class="fields">
            {qtyMode && <Field label="Quantities are" id="ee-b"><Select id="ee-b" value={e.basis} onValue={v => setK("basis", v)} options={[["client", "As per the client's BOQ"], ["calcs", "From our design calculations"], ["ours", "Our estimate from the drawings"]]} /></Field>}
            {qtyMode && <Field label="Discount" id="ee-ds" hint="%"><NumInput id="ee-ds" value={e.discount_pct} onValue={v => setK("discount_pct", v)} /></Field>}
            <Field label="GST" id="ee-g" hint="% (18% for works contracts; check for government work)"><NumInput id="ee-g" value={e.gst_pct} onValue={v => setK("gst_pct", v)} /></Field>
            <Field label="Completion" id="ee-w" hint="weeks from the advance"><NumInput id="ee-w" value={e.weeks} onValue={v => setK("weeks", v)} /></Field>
            <Field label="Defects liability" id="ee-dl" hint="months"><NumInput id="ee-dl" value={e.dlp_months} onValue={v => setK("dlp_months", v)} /></Field>
          </div>
        </Panel>
        <Panel title="Items" actions={<div class="row wrap">
          {DISC_KEYS.filter(d => !e.discs.includes(d)).length > 0 && <Select aria-label="Add a type of work" value="" placeholder="+ Add work" onValue={v => v && addDisc(v)} options={DISC_KEYS.filter(d => !e.discs.includes(d)).map(d => [d, DISCIPLINES[d].name])} />}
          <Button size="small" onClick={() => setPaste({ disc: e.discs[0] || "FP", text: "" })}>Paste client's BOQ</Button>
          <Button size="small" onClick={fillRates}>Fill rates from library</Button>
          <Button size="small" onClick={saveRates}>Save rates to library</Button>
          <Button size="small" kind="ghost" onClick={prune}>{qtyMode ? "Remove items with no quantity" : "Remove unpriced items"}</Button></div>}>
          <p class="hint">{t.priced} of {t.lines} items priced. {qtyMode ? `Subtotal ${money(t.sub)}.` : "Quantities are not shown on a unit-rate quotation."} Rates you save to the library fill in automatically on future quotations.</p>
          {e.discs.map(d => <div class="epc-disc">
            <div class="epc-dh"><h3>{DISCIPLINES[d].name}</h3>{qtyMode && <b class="mono">{money(t.byDisc.find(x => x[0] === d)?.[1] || 0)}</b>}
              <Button size="small" kind="ghost" onClick={() => setE(o => ({ ...o, sections: [...o.sections, newSection(d, "")] }))}>+ Section</Button>
              <button type="button" class="link sm" onClick={() => dropDisc(d)}>Remove {DISCIPLINES[d].short.toLowerCase()}</button></div>
            {e.sections.map((sec, si) => sec.disc !== d ? null : (
              <div class="epc-sec">
                <div class="epc-sh"><Input aria-label="Section heading" value={sec.name} onValue={v => setSec(si, { name: v })} placeholder="Section heading" />
                  {qtyMode && <span class="mono small">{money(t.secs[si].total)}</span>}
                  <button type="button" class="link sm" onClick={() => setE(o => ({ ...o, sections: o.sections.filter((_, j) => j !== si) }))}>Remove section</button></div>
                <div class="scroll"><table class="tbl epc-tbl"><thead><tr><th>No.</th><th>Description</th><th>Unit</th>{qtyMode && <th class="num">Qty</th>}<th class="num">Rate ₹</th>{qtyMode && <th class="num">Amount ₹</th>}<th /></tr></thead>
                  <tbody>{sec.items.map((x, ii) => <tr>
                    <td><Input aria-label="Item no." class="epc-code" value={x.code} onValue={v => setItem(si, ii, "code", v)} /></td>
                    <td><Textarea aria-label="Description" rows={1} class="epc-desc" value={x.item} onValue={v => setItem(si, ii, "item", v)} /></td>
                    <td><Input aria-label="Unit" class="epc-unit" value={x.unit} onValue={v => setItem(si, ii, "unit", v)} /></td>
                    {qtyMode && <td><NumInput aria-label={`Quantity, ${x.item}`} class="epc-n" value={x.qty} onValue={v => setItem(si, ii, "qty", v)} /></td>}
                    <td><NumInput aria-label={`Rate, ${x.item}`} class="epc-n" value={x.rate} onValue={v => setItem(si, ii, "rate", v)} /></td>
                    {qtyMode && <td class="num mono">{t.secs[si].items[ii].amount != null ? money2(t.secs[si].items[ii].amount) : ""}</td>}
                    <td><button type="button" class="icon-btn" aria-label="Remove item" onClick={() => setSec(si, { items: sec.items.filter((_, m) => m !== ii) })}>×</button></td>
                  </tr>)}</tbody></table></div>
                <div class="row">
                  <Button size="small" kind="ghost" onClick={() => setSec(si, { items: [...sec.items, blankItem()] })}>+ Item</Button>
                  <Select aria-label="Add a standard item" value="" placeholder="+ Standard item" onValue={code => { const it = LIBRARY[d].flatMap(z => z.items).find(z => z.code === code); if (it) setSec(si, { items: [...sec.items, { ...blankItem(), ...it, rate: (s.epc_rates || {})[it.code] ?? "" }] }); }}
                    options={LIBRARY[d].flatMap(z => z.items.map(it => [it.code, `${it.code} ${z.sec.split(":")[0]}: ${it.item}`.slice(0, 110)]))} />
                </div>
              </div>))}
          </div>)}
          {qtyMode && <div class="epc-tot"><span>Subtotal</span><b>{money2(t.sub)}</b>{t.disc > 0 && <><span>Discount {num(e.discount_pct)}%</span><b>− {money2(t.disc)}</b></>}<span>GST {num(e.gst_pct)}%</span><b>{money2(t.gst)}</b><span>Total</span><b>{money2(t.grand)}</b></div>}
        </Panel>
        <Panel title="Payment terms">
          {hasMep(e.discs) && <>
            <div class="sub-h"><h3>{hasCivil(e.discs) ? "MEP works: milestones" : "Milestones"}</h3><span class={cx("small mono", Math.round(pctSum) !== 100 && "neg")}>{pctSum}% of 100%</span></div>
            <p class="hint">For fire, HVAC, plumbing and electrical work: billed against supply, installation and handover{hasCivil(e.discs) ? ", as a share of the MEP value only" : ""}.</p>
            {f.stages.map((x, i) => <div class="calc-row">
              <Input aria-label="Milestone" value={x.name} onValue={v => setSt(i, "name", v)} />
              <label class="calc-inl"><NumInput aria-label="Percent" class="calc-num" value={x.pct} onValue={v => setSt(i, "pct", v)} /><span>%</span></label>
              <Input aria-label="When it is payable" value={x.deliverables} onValue={v => setSt(i, "deliverables", v)} placeholder="When it is payable" />
              <button type="button" class="link sm" onClick={() => setF(o => ({ ...o, stages: o.stages.filter((_, j) => j !== i) }))}>Remove</button>
            </div>)}
            <Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, stages: [...o.stages, { name: "", kind: "stage", pct: 0, weeks: 0, revisions: 0, deliverables: "" }] }))}>+ Milestone</Button>
          </>}
          {hasCivil(e.discs) && <>
            <div class="sub-h"><h3>{hasMep(e.discs) ? "Civil and structural works: monthly running bills" : "Monthly running account bills"}</h3></div>
            <p class="hint">Civil work is measured jointly at site each month and billed at the quoted rates, less retention and recovery of the mobilisation advance.</p>
            <div class="fields">
              <Field label="Mobilisation advance" id="cp-m" hint="% of the civil value, recovered pro rata from the running bills; 0 for none"><NumInput id="cp-m" value={(e.civil_pay || CIVIL_PAY).mob} onValue={v => setCp("mob", v)} /></Field>
              <Field label="Retention" id="cp-r" hint="% held from each running bill, released after the defects liability period"><NumInput id="cp-r" value={(e.civil_pay || CIVIL_PAY).ret} onValue={v => setCp("ret", v)} /></Field>
              <Field label="Secured advance on materials" id="cp-s" hint="% of the value of materials brought to site and not yet built in; 0 for none"><NumInput id="cp-s" value={(e.civil_pay || CIVIL_PAY).secured} onValue={v => setCp("secured", v)} /></Field>
              <Field label="Bill certified within" id="cp-c" hint="days of submission"><NumInput id="cp-c" value={(e.civil_pay || CIVIL_PAY).cert_days} onValue={v => setCp("cert_days", v)} /></Field>
              <Field label="Payment within" id="cp-p" hint="days of certification"><NumInput id="cp-p" value={(e.civil_pay || CIVIL_PAY).pay_days} onValue={v => setCp("pay_days", v)} /></Field>
            </div>
          </>}
        </Panel>
        <Panel title="Makes, exclusions and terms">
          <div class="fields">
            {e.discs.map(d => <Field label={`Approved makes: ${DISCIPLINES[d].short.toLowerCase()}`} id={"ee-mk" + d} wide><Textarea id={"ee-mk" + d} rows={2} value={(e.makes || {})[d] || ""} onValue={v => setK("makes", { ...(e.makes || {}), [d]: v })} /></Field>)}
            <Field label="Scope note (optional)" id="ee-sc" wide><Textarea id="ee-sc" rows={2} value={f.scope} onValue={v => setF(o => ({ ...o, scope: v }))} placeholder="Anything to say about the scope above the price schedule" /></Field>
            <Field label="Not included" id="ee-x" wide><Textarea id="ee-x" rows={4} value={f.exclusions} onValue={v => setF(o => ({ ...o, exclusions: v }))} /></Field>
            <Field label="Terms" id="ee-tm" wide><Textarea id="ee-tm" rows={10} value={f.terms} onValue={v => setF(o => ({ ...o, terms: v }))} /></Field>
          </div>
        </Panel>
      </fieldset>
      {paste && <Modal title="Paste the client's BOQ" size="wide" onClose={() => setPaste(null)} footer={<><span /><div class="row"><Button onClick={() => setPaste(null)}>Cancel</Button><Button kind="primary" onClick={() => {
          const rows = parseBoq(paste.text); const add = []; let cur = null;
          for (const x of rows) { if (x.head) { cur = { ...newSection(paste.disc, x.head), items: [] }; add.push(cur); continue; } if (!cur) { cur = { ...newSection(paste.disc, "As per the client's bill of quantities"), items: [] }; add.push(cur); } cur.items.push(x); }
          const keep = add.filter(x => x.items.length);
          if (!keep.length) return toast("No items found. Copy the rows from Excel, including description, unit and quantity.", true);
          setE(o => ({ ...o, basis: "client", discs: o.discs.includes(paste.disc) ? o.discs : [...o.discs, paste.disc], sections: [...o.sections, ...keep] })); setPaste(null);
        }}>Add items</Button></div></>}>
        <Field label="These items are for" id="pb-d"><Select id="pb-d" value={paste.disc} onValue={v => setPaste(o => ({ ...o, disc: v }))} options={DISC_KEYS.map(d => [d, DISCIPLINES[d].name])} /></Field>
        <Field label="Rows from the client's BOQ" id="pb-t" wide hint="Item no., description, unit, quantity (and rate, if any), copied from Excel. Description-only rows become section headings."><Textarea id="pb-t" rows={10} value={paste.text} onValue={v => setPaste(o => ({ ...o, text: v }))} /></Field>
        {paste.text && <p class="small muted">{parseBoq(paste.text).filter(x => !x.head).length} items read.</p>}
      </Modal>}
    </>
  );
}

/* ---------- the printed quotation ---------- */
export function EpcSheet({ q, s, c, docRef }) {
  const all = q.epc || {}, e = printable(all), t = epcTotals(e);
  const dropped = (all.discs || []).filter(d => !(e.discs || []).includes(d));
  const exclusions = (q.exclusions || "").split("\n").filter(l => !dropped.some(d => EXCLUSIONS[d] && l.trim() === EXCLUSIONS[d].trim())).join("\n").trim();
  const basis = { client: "Quantities are as per your bill of quantities.", calcs: "Quantities are taken from our design calculations.", ours: "Quantities are our estimate from the drawings." }[e.basis] || "";
  let n = 0;
  return (
    <DocSheet s={s} docRef={docRef} title="Quotation" class="epc-doc" stamp={q.status === "draft" ? ["Draft"] : null}
      meta={[["Ref.", q.number + (q.revision ? ` R${q.revision}` : "")], ["Date", fmtDateDoc(q.issue_date)], q.valid_until && ["Valid until", fmtDateDoc(q.valid_until)]]}>
      <section class="doc-parties"><Party label="To" client={c} /><div><h4>Project</h4><b>{q.title}</b>{q.location && <div>{q.location}</div>}</div></section>
      <p class="doc-subject"><b>Subject:</b> Quotation for {epcSubject(q).replace(/^S/, "s")} for {q.title}.</p>
      <p>We are pleased to quote for the work described in the schedule below, complete with materials, labour, testing and commissioning. {t.qtyMode ? `${basis} Billing will be on actual quantities measured at site, at the quoted rates.` : "The rates are per unit. Quantities will be measured jointly at site and billed at these rates."}</p>
      {q.scope && <p class="prewrap">{q.scope}</p>}
      {t.qtyMode && <section class="doc-sec"><h3>Summary</h3>
        <table class="doc-lines"><tbody>
          {t.byDisc.map(([d, v]) => <tr><td>{DISCIPLINES[d].name}</td><td class="num">{money2(v)}</td></tr>)}
          {t.disc > 0 && <tr><td>Less discount {num(e.discount_pct)}%</td><td class="num">− {money2(t.disc)}</td></tr>}
          <tr><td><b>Total before GST</b></td><td class="num"><b>{money2(t.net)}</b></td></tr>
          <tr><td>GST {num(e.gst_pct)}%</td><td class="num">{money2(t.gst)}</td></tr>
          <tr class="epc-grand"><td><b>Total including GST</b></td><td class="num"><b>{money2(t.grand)}</b></td></tr>
        </tbody></table>
        <p class="small">{amountInWords(t.grand)}</p></section>}
      <section class="doc-sec"><h3>{t.qtyMode ? "Price schedule" : "Schedule of unit rates"}</h3>
        <table class="doc-lines epc-sched">
          <thead><tr><th>No.</th><th>Description</th><th>Unit</th>{t.qtyMode && <th class="num">Qty</th>}<th class="num">Rate ₹</th>{t.qtyMode && <th class="num">Amount ₹</th>}</tr></thead>
          {(e.discs || []).map(d => <tbody>
            <tr class="epc-dr"><td colSpan={t.qtyMode ? 6 : 4}><b>{DISCIPLINES[d].name}</b></td></tr>
            {t.secs.map(sec => sec.disc !== d ? null : <>
              {sec.name && <tr class="epc-sr"><td colSpan={t.qtyMode ? 6 : 4}>{sec.name}</td></tr>}
              {sec.items.map(x => <tr><td class="mono small">{x.code || ++n}</td><td>{x.item}</td><td>{x.unit}</td>{t.qtyMode && <td class="num">{x.qty === "" ? "" : num(x.qty).toLocaleString("en-IN")}</td>}<td class="num">{x.rate === "" || x.rate == null ? "" : money2(x.rate).replace(/^₹\s?/, "")}</td>{t.qtyMode && <td class="num">{x.amount != null ? money2(x.amount).replace(/^₹\s?/, "") : ""}</td>}</tr>)}
              {t.qtyMode && <tr class="epc-st"><td /><td colSpan={4}>Subtotal: {sec.name || DISCIPLINES[d].name}</td><td class="num">{money2(sec.total).replace(/^₹\s?/, "")}</td></tr>}
            </>)}
          </tbody>)}
        </table>
        {t.qtyMode ? <p class="small">Amounts are before GST. GST at {num(e.gst_pct)}% is extra, as shown in the summary.</p> : <p class="small">Rates are before GST, which is extra at {num(e.gst_pct)}% or the rate applicable when billed.</p>}
      </section>
      <section class="doc-sec"><h3>Payment terms</h3>
        {hasMep(e.discs) && <>
          {hasCivil(e.discs) && <h4 class="epc-ph">{discNames((e.discs || []).filter(d => d !== "C")).replace(/^./, c => c.toUpperCase())} works{t.qtyMode ? `: ${money(t.mepNet)} before GST` : ""}</h4>}
          <table class="doc-lines"><thead><tr><th class="c">#</th><th>Milestone</th><th class="num">Share</th>{t.qtyMode && <th class="num">Amount (before GST)</th>}</tr></thead>
            <tbody>{(q.stages || []).filter(x => !x.ra).map((x, i) => <tr><td class="c">{i + 1}</td><td><b>{x.name}</b>{x.deliverables ? <div class="muted small">{x.deliverables}</div> : null}</td><td class="num">{num(x.pct)}%</td>{t.qtyMode && <td class="num">{money((hasCivil(e.discs) ? t.mepNet : t.net) * num(x.pct) / 100)}</td>}</tr>)}</tbody></table>
          {!t.qtyMode && <p class="small">Each milestone is billed as the stated share of the value of work measured.</p>}
        </>}
        {hasCivil(e.discs) && (() => { const cp = e.civil_pay || CIVIL_PAY, cv = hasMep(e.discs) ? t.civilNet : t.net; return <>
          {hasMep(e.discs) && <h4 class="epc-ph">Civil and structural works{t.qtyMode ? `: ${money(t.civilNet)} before GST` : ""}</h4>}
          <ol class="doc-ol small">
            {num(cp.mob) > 0 && <li>Mobilisation advance of {num(cp.mob)}%{t.qtyMode ? ` (${money(cv * num(cp.mob) / 100)})` : " of the contract value"} with the work order, against an advance bank guarantee if required, recovered pro rata from the running bills.</li>}
            <li>Running account bills every month on quantities measured jointly at site, at the quoted rates, with measurement sheets.</li>
            {num(cp.ret) > 0 && <li>Retention of {num(cp.ret)}% from each running bill, released at the end of the {num(e.dlp_months)}-month defects liability period, or earlier against a bank guarantee.</li>}
            {num(cp.secured) > 0 && <li>Secured advance of {num(cp.secured)}% of the value of approved materials brought to site and not yet built in, adjusted in the next bill.</li>}
            <li>Bills certified within {num(cp.cert_days)} days of submission and paid within {num(cp.pay_days)} days of certification.</li>
            <li>Final bill on completion, on the final measured quantities, after adjusting all advances.</li>
          </ol></>; })()}
        <p class="small">Completion: {num(e.weeks)} weeks from the advance and a ready site. Defects liability: {num(e.dlp_months)} months from handover.</p>
      </section>
      {(e.discs || []).some(d => (e.makes || {})[d]) && <section class="doc-sec"><h3>Approved makes</h3>{(e.discs || []).map(d => (e.makes || {})[d] ? <p class="small"><b>{DISCIPLINES[d].name}:</b> {e.makes[d]} Or approved equivalent.</p> : null)}</section>}
      {exclusions && <section class="doc-sec"><h3>Not included</h3><p class="prewrap small">{exclusions}</p></section>}
      {q.terms && <section class="doc-sec"><h3>Terms</h3><p class="prewrap small">{q.terms}</p></section>}
      <section class="doc-foot accept"><div class="doc-accept"><h4>Accepted by the client</h4><div class="sig-space" /><div class="sig-line">Signature, name and date</div></div><Signature s={s} /></section>
    </DocSheet>
  );
}
