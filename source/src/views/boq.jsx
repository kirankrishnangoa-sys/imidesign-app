// Bill of quantities for a project, built from its calculation sheets. Quantities can be overridden, rates added, extra lines entered;
// all of it is kept on the project (projects.boq). Prints as a branded document, downloads as CSV for a spreadsheet.
import { useState, useRef, useEffect } from "preact/hooks";
import { useStore, db, toast } from "../lib/store.js";
import { money, todayIso, fmtDateDoc } from "../lib/format.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Input, NumInput, Empty, Check, cx } from "../components/ui.jsx";
import { DocSheet } from "../components/doc.jsx";
import { boqFor, DISC_ORDER } from "../lib/boq.js";

const num = v => { const x = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(x) ? x : null; };

export function BoqPage({ id }) {
  const { data, X } = useStore();
  const p = X.project[id];
  const [b, setB] = useState(() => p?.boq || { qty: {}, rate: {}, extra: [], hide: {} });
  const [showRates, setShowRates] = useState(true);
  const [saved, setSaved] = useState(true);
  const first = useRef(true), ref = useRef();
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSaved(false);
    const t = setTimeout(async () => { if (await db.update("projects", id, { boq: b })) setSaved(true); }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(b)]);
  if (!p) return <Empty title="Project not found" action={<a class="btn" href="#/projects">Projects</a>} />;
  const sheets = (data.calc_sheets || []).filter(c => c.project_id === id);
  const auto = boqFor(sheets);
  const lines = [...auto.map(x => ({ ...x, qty: b.qty?.[x.id] !== undefined && b.qty[x.id] !== "" ? num(b.qty[x.id]) : x.qty, auto: x.qty, rate: num(b.rate?.[x.id]) })),
    ...(b.extra || []).map((x, i) => ({ id: "x" + i, extra: i, disc: x.disc || "Other", item: x.item, unit: x.unit, qty: num(x.qty), rate: num(x.rate), sources: [] }))]
    .filter(x => !b.hide?.[x.id]);
  const amount = x => (x.qty != null && x.rate != null ? x.qty * x.rate : null);
  const groups = [...DISC_ORDER, "Other"].map(d => [d, lines.filter(x => x.disc === d)]).filter(([, l]) => l.length);
  const total = lines.reduce((a, x) => a + (amount(x) || 0), 0);
  const set = (k, lid, v) => setB(o => ({ ...o, [k]: { ...(o[k] || {}), [lid]: v } }));
  const setX = (i, k, v) => setB(o => ({ ...o, extra: o.extra.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
  const csv = () => {
    const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const rows = [["No.", "Discipline", "Item", "Unit", "Quantity", "Rate", "Amount", "From"]];
    let n = 0; for (const [d, l] of groups) for (const x of l) rows.push([++n, d, x.item, x.unit, x.qty ?? "", x.rate ?? "", amount(x) ?? "", x.sources.join(" ")]);
    const blob = new Blob(["﻿" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = safeFile(`${p.number || ""} BOQ ${p.name}`) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const hidden = Object.keys(b.hide || {}).filter(k => b.hide[k]).length;
  let n = 0;
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={`#/projects/${p.id}?tab=calcs`}>← {p.name}</a>
        <div class="row wrap">
          <span class="small muted" role="status">{saved ? "Saved" : "Saving…"}</span>
          <Check id="bq-r" checked={showRates} onValue={setShowRates}>Rates and amounts</Check>
          <Button onClick={() => setB(o => ({ ...o, extra: [...(o.extra || []), { disc: "Other", item: "", unit: "nos", qty: "", rate: "" }] }))}>Add a line</Button>
          {hidden > 0 && <Button kind="ghost" onClick={() => setB(o => ({ ...o, hide: {} }))}>Show {hidden} removed</Button>}
          <Button onClick={csv}>Download CSV</Button>
          <Button onClick={() => downloadPdf(ref.current, safeFile(`${p.number || ""} BOQ ${p.name}`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      {!sheets.length && <p class="note no-print">This project has no calculation sheets yet. The bill of quantities fills in from them: add calculations on the project's Calculations tab.</p>}
      <DocSheet s={X.s} docRef={ref} title="Bill of Quantities" class="boq-doc" meta={[["Project", p.number || "—"], ["Date", fmtDateDoc(todayIso())]]}>
        <section class="doc-parties"><div><h4>Project</h4><b>{p.name}</b>{p.location && <div>{p.location}</div>}</div><div><h4>Client</h4><b>{X.client[p.client_id]?.name || "—"}</b></div></section>
        <table class="doc-lines boq">
          <thead><tr><th class="c">#</th><th>Item</th><th>Unit</th><th class="num">Qty</th>{showRates && <><th class="num">Rate ₹</th><th class="num">Amount ₹</th></>}<th class="no-pdf no-print" /></tr></thead>
          {groups.map(([d, l]) => <tbody>
            <tr class="boq-h"><td colSpan={showRates ? 7 : 5}><b>{d}</b></td></tr>
            {l.map(x => <tr>
              <td class="c">{++n}</td>
              <td>{x.extra != null ? <Input aria-label="Item" class="boq-in" value={x.item} onValue={v => setX(x.extra, "item", v)} placeholder="Describe the item" /> : x.item}
                {x.sources.length > 0 && <div class="small muted no-pdf">From {x.sources.join(", ")}{x.qty === null && x.auto === null ? ": measure from the layout" : ""}</div>}</td>
              <td>{x.extra != null ? <Input aria-label="Unit" class="boq-in sm" value={x.unit} onValue={v => setX(x.extra, "unit", v)} /> : x.unit}</td>
              <td class="num">
                <span class="print-only">{x.qty ?? ""}</span>
                <NumInput aria-label={`Quantity, ${x.item}`} class={cx("boq-in num no-print no-pdf", x.extra == null && b.qty?.[x.id] != null && b.qty[x.id] !== "" && "edited")}
                  value={x.extra != null ? b.extra[x.extra].qty : (b.qty?.[x.id] ?? (x.auto ?? ""))} onValue={v => x.extra != null ? setX(x.extra, "qty", v) : set("qty", x.id, v === String(x.auto) ? "" : v)} /></td>
              {showRates && <><td class="num"><span class="print-only">{x.rate != null ? money(x.rate) : ""}</span>
                <NumInput aria-label={`Rate, ${x.item}`} class="boq-in num no-print no-pdf" value={x.extra != null ? b.extra[x.extra].rate : (b.rate?.[x.id] ?? "")} onValue={v => x.extra != null ? setX(x.extra, "rate", v) : set("rate", x.id, v)} /></td>
                <td class="num">{amount(x) != null ? money(amount(x)) : ""}</td></>}
              <td class="no-pdf no-print"><button type="button" class="link sm" onClick={() => x.extra != null ? setB(o => ({ ...o, extra: o.extra.filter((_, j) => j !== x.extra) })) : set("hide", x.id, true)}>Remove</button></td>
            </tr>)}
          </tbody>)}
          {showRates && total > 0 && <tfoot><tr><td colSpan={5}>Total (excluding GST)</td><td class="num">{money(total)}</td><td class="no-pdf no-print" /></tr></tfoot>}
        </table>
        <p class="small">Quantities are taken from the design calculation sheets listed against each item, with an allowance for fittings where the sheet includes one. Lines without a quantity are to be measured from the drawings. Verify all quantities on the drawings before tendering; rates are indicative unless agreed.</p>
      </DocSheet>
    </>
  );
}
