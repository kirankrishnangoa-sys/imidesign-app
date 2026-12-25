// GST returns from the invoices: GSTR-1 tables laid out like the GST Returns Offline Tool's CSV templates,
// the figures for GSTR-3B, and the filing dates under the quarterly scheme (QRMP).
// Columns follow the offline tool's CSV templates (b2b, b2cl, b2cs, hsn, docs). If GSTN changes a template,
// the tool reports the column, and the rows can be pasted into the template downloaded from the portal.
import { num, round2, stateName, iso } from "./format.js";
import { firmState } from "./calc.js";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const gstDate = d => { const [y, m, dd] = String(d).split("-"); return `${dd}-${MON[+m - 1]}-${y}`; };   // 15-Oct-2026
const pos = code => `${code}-${stateName(code)}`;
const n2 = v => round2(v).toFixed(2);
export const B2CL_LIMIT = 100000;   // inter-state invoices to unregistered buyers above this go in B2CL (₹1 lakh since Aug 2024)

/** periods to choose from: quarters of the financial year (and months), newest first */
export function periods(t, fyStartMonth = 4, count = 6) {
  const out = [];
  const q0 = new Date(t.getFullYear(), t.getMonth() - ((t.getMonth() - (fyStartMonth - 1) + 12) % 3), 1);   // first month of this quarter
  for (let i = 0; i < count; i++) {
    const s = new Date(q0.getFullYear(), q0.getMonth() - 3 * i, 1), e = new Date(s.getFullYear(), s.getMonth() + 3, 0);
    const fy = s.getMonth() >= fyStartMonth - 1 ? s.getFullYear() : s.getFullYear() - 1;
    const qn = Math.floor(((s.getMonth() - (fyStartMonth - 1) + 12) % 12) / 3) + 1;
    out.push({ key: `q:${iso(s)}`, kind: "quarter", from: iso(s), to: iso(e), months: [0, 1, 2].map(k => iso(new Date(s.getFullYear(), s.getMonth() + k, 1)).slice(0, 7)),
      label: `Q${qn} ${MON[s.getMonth()]}–${MON[e.getMonth()]} ${e.getFullYear()} (FY ${fy}-${String(fy + 1).slice(2)})` });
  }
  return out;
}
export function monthPeriods(t, count = 15) {
  const out = [];
  for (let i = 0; i < count; i++) { const s = new Date(t.getFullYear(), t.getMonth() - i, 1), e = new Date(s.getFullYear(), s.getMonth() + 1, 0);
    out.push({ key: `m:${iso(s).slice(0, 7)}`, kind: "month", from: iso(s), to: iso(e), months: [iso(s).slice(0, 7)], label: s.toLocaleDateString("en-GB", { month: "long", year: "numeric" }) }); }
  return out;
}

/** the invoices in a period: issued ones count; cancelled ones only go in the documents table */
export function invoicesIn(data, from, to) {
  const inP = v => String(v.issue_date) >= from && String(v.issue_date) <= to;
  return {
    issued: data.invoices.filter(v => v.status === "issued" && inP(v) && (v.tax_mode || "gst") === "gst").sort((a, b) => String(a.number).localeCompare(String(b.number), undefined, { numeric: true })),
    cancelled: data.invoices.filter(v => v.status === "cancelled" && inP(v))
  };
}

/** all GSTR-1 tables and GSTR-3B figures for a set of invoices */
export function gstReturn(list, cancelled, X) {
  const s = X.s, firm = firmState(s) || "30";
  const rows = list.map(v => { const x = X.inv[v.id], c = X.client[v.client_id]; return { v, x, c, gstin: String(c?.gstin || "").trim().toUpperCase(), pos: v.place_of_supply || firm }; });
  const b2b = rows.filter(r => r.gstin), unreg = rows.filter(r => !r.gstin);
  const b2cl = unreg.filter(r => r.pos !== firm && r.x.total > B2CL_LIMIT), b2cs = unreg.filter(r => !b2cl.includes(r));
  // B2B: one row per invoice and rate
  const tB2B = [["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"],
    ...b2b.map(r => [r.gstin, r.c?.name || "", r.v.number, gstDate(r.v.issue_date), n2(r.x.total), pos(r.pos), "N", "", "Regular B2B", "", num(r.v.tax_rate), n2(r.x.taxable), ""])];
  const tB2CL = [["Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
    ...b2cl.map(r => [r.v.number, gstDate(r.v.issue_date), n2(r.x.total), pos(r.pos), "", num(r.v.tax_rate), n2(r.x.taxable), "", ""])];
  // B2CS: summed by place of supply and rate
  const cs = {};
  for (const r of b2cs) { const k = `${r.pos}|${num(r.v.tax_rate)}`; (cs[k] ||= { pos: r.pos, rate: num(r.v.tax_rate), taxable: 0 }).taxable += r.x.taxable; }
  const tB2CS = [["Type", "Place Of Supply", "Rate", "Applicable % of Tax Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
    ...Object.values(cs).map(g => ["OE", pos(g.pos), g.rate, "", n2(g.taxable), "", ""])];
  // HSN / SAC summary, split into B2B and B2C as the portal now asks
  const hsn = group => {
    const h = {};
    for (const r of group) {
      const taxLines = (r.v.lines || []).filter(l => l.taxable !== false && num(l.amount));
      const base = taxLines.reduce((a, l) => a + num(l.amount), 0) || 1;
      for (const l of taxLines.length ? taxLines : [{ sac: s.sac, amount: r.x.taxable }]) {
        const share = num(l.amount) / base, code = String(l.sac || s.sac || "998321").trim(), k = `${code}|${num(r.v.tax_rate)}`;
        const g = (h[k] ||= { code, rate: num(r.v.tax_rate), value: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
        g.taxable += r.x.taxable * share; g.igst += r.x.igst * share; g.cgst += r.x.cgst * share; g.sgst += r.x.sgst * share; g.value += (r.x.taxable + r.x.igst + r.x.cgst + r.x.sgst) * share;
      }
    }
    return [["HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"],
      ...Object.values(h).map(g => [g.code, s.sac_description || "Engineering services", "NA", 0, n2(g.value), g.rate, n2(g.taxable), n2(g.igst), n2(g.cgst), n2(g.sgst), ""])];
  };
  // documents issued: each number series, first and last number, how many, how many cancelled
  const series = {};
  for (const v of [...list, ...cancelled]) {
    const m = String(v.number).match(/^(.*?)(\d+)$/); const pre = m ? m[1] : "", k = pre;
    const g = (series[k] ||= { from: v.number, to: v.number, lo: Infinity, hi: -Infinity, n: 0, cancelled: 0 });
    const no = m ? parseInt(m[2], 10) : 0;
    if (no < g.lo) { g.lo = no; g.from = v.number; } if (no > g.hi) { g.hi = no; g.to = v.number; }
    g.n++; if (v.status === "cancelled") g.cancelled++;
  }
  const tDocs = [["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"],
    ...Object.values(series).map(g => ["Invoices for outward supply", g.from, g.to, g.n, g.cancelled])];
  // GSTR-3B
  const sum = (rs, k) => round2(rs.reduce((a, r) => a + r.x[k], 0));
  const b3 = { taxable: sum(rows, "taxable"), igst: sum(rows, "igst"), cgst: sum(rows, "cgst"), sgst: sum(rows, "sgst") };
  const inter = {};   // 3.2: inter-state supplies to unregistered persons, by state
  for (const r of unreg.filter(r => r.pos !== firm)) { const g = (inter[r.pos] ||= { pos: r.pos, taxable: 0, igst: 0 }); g.taxable += r.x.taxable; g.igst += r.x.igst; }
  return { rows, b2b, b2cl, b2cs, tB2B, tB2CL, tB2CS, tHsnB2B: hsn(b2b), tHsnB2C: hsn(unreg), tDocs, b3, inter: Object.values(inter) };
}

/** filing dates for a quarter under QRMP: PMT-06 for months 1 and 2, IFF (optional), GSTR-1 and GSTR-3B */
export function qrmpDates(p) {
  const next = (ym, day) => { const [y, m] = ym.split("-").map(Number); return iso(new Date(y, m, day)); };   // that day of the following month
  const [m1, m2, m3] = p.months;
  return [
    { what: `PMT-06 tax payment for ${MON[+m1.slice(5) - 1]}`, due: next(m1, 25), month: m1 },
    { what: "IFF: B2B invoices of month 1 (optional)", due: next(m1, 13), optional: true },
    { what: `PMT-06 tax payment for ${MON[+m2.slice(5) - 1]}`, due: next(m2, 25), month: m2 },
    { what: "IFF: B2B invoices of month 2 (optional)", due: next(m2, 13), optional: true },
    { what: "GSTR-1 for the quarter", due: next(m3, 13) },
    { what: "GSTR-3B for the quarter, paying the balance tax", due: next(m3, 22) }
  ];
}

/** a CSV string without a byte-order mark, as the offline tool expects */
export function csvFile(filename, rows) {
  const csv = rows.map(r => r.map(v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
