import { useState } from "preact/hooks";
import { useStore } from "../lib/store.js";
import { money, money2, moneyC, plain2, fmtDate, fmtDateShort, todayIso, addDaysIso, num, iso, today, stateName, downloadCsv, round2 } from "../lib/format.js";
import { PageHead, Panel, Table, Stat, Bars, Tabs, Select, Button, InvChip, Chip, Seg, cx } from "../components/ui.jsx";
import { periods, monthPeriods, invoicesIn, gstReturn, qrmpDates, csvFile } from "../lib/gst.js";
import { GSTIN_RE } from "../lib/format.js";
import { TdsTracker } from "./tds.jsx";
const daysBetweenIso = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

export function Finance() {
  const [tab, setTab] = useState("overview");
  return (
    <>
      <PageHead title="Finance" />
      <Tabs label="Finance sections" value={tab} onChange={setTab} tabs={[["overview", "Overview"], ["forecast", "Cash forecast"], ["gst", "GST returns"], ["tds", "TDS receivable"], ["payments", "Payments"], ["emails", "Email log"]]} />
      {tab === "overview" && <Overview />}
      {tab === "forecast" && <Forecast />}
      {tab === "gst" && <Gst />}
      {tab === "tds" && <TdsTracker />}
      {tab === "payments" && <Payments />}
      {tab === "emails" && <Emails />}
    </>
  );
}

function Overview() {
  const { data, X } = useStore();
  const fy = X.fy, t = today();
  const months = []; for (let d = new Date(fy.start); d <= t; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
  const key = d => iso(d).slice(0, 7), inv = {}, rec = {};
  for (const v of data.invoices) if (v.status === "issued" && v.issue_date >= fy.startIso) inv[v.issue_date.slice(0, 7)] = (inv[v.issue_date.slice(0, 7)] || 0) + X.inv[v.id].sub;
  for (const p of data.payments) if (p.paid_on >= fy.startIso) rec[p.paid_on.slice(0, 7)] = (rec[p.paid_on.slice(0, 7)] || 0) + num(p.amount) + num(p.tds);
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const ag = X.aging(), agTotal = Object.values(ag).reduce((a, b) => a + b, 0);
  const open = data.invoices.filter(v => X.inv[v.id].balance > 0).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
  const tdsFy = data.payments.filter(p => p.paid_on >= fy.startIso).reduce((a, p) => a + num(p.tds), 0);
  const unbilledWork = data.projects.filter(p => p.status === "active").reduce((a, p) => a + X.dueMilestones(p.id).reduce((u, m) => u + num(m.amount), 0) + X.unbilledCRs(p.id).reduce((u, c) => u + num(c.fee), 0), 0);
  return (
    <>
      <div class="stats">
        <Stat label={`Invoiced, ${fy.label}`} value={moneyC(sum(inv))} sub="Before tax" />
        <Stat label={`Received, ${fy.label}`} value={moneyC(sum(rec))} sub={`Including ${moneyC(tdsFy)} TDS (claim against advance tax)`} />
        <Stat label="Outstanding" value={moneyC(agTotal)} tone={ag.d30 + ag.d60 + ag.d90 + ag.d90p > 0 ? "neg" : ""} sub={`${open.length} invoices`} />
        <Stat label="Due, not yet invoiced" value={moneyC(unbilledWork)} sub="Milestones reached and chargeable changes" />
      </div>
      <Panel title={`Invoiced and received, ${fy.label}`}>
        <Bars labels={months.map(d => d.toLocaleDateString("en-GB", { month: "short" }))} series={[{ name: "Invoiced", tone: "s1", values: months.map(d => inv[key(d)] || 0) }, { name: "Received", tone: "s2", values: months.map(d => rec[key(d)] || 0) }]} />
      </Panel>
      {agTotal > 0 && <Panel title="Outstanding by age">
        <div class="aging" role="img" aria-label="Outstanding amounts by days past due">{[["current", "good"], ["d30", "warn"], ["d60", "warn"], ["d90", "bad"], ["d90p", "bad"]].map(([k, tone]) => ag[k] > 0 && <div class={cx("ag", tone)} style={{ flexGrow: ag[k] }} />)}</div>
        <div class="aging-l">{[["current", "Not yet due"], ["d30", "1–30 days late"], ["d60", "31–60 days"], ["d90", "61–90 days"], ["d90p", "Over 90 days"]].map(([k, l]) => <span><small>{l}</small><b class="mono">{moneyC(ag[k])}</b></span>)}</div>
      </Panel>}
      <Panel title="Waiting for payment" flush>
        {open.length ? <Table><thead><tr><th>Invoice</th><th>Client</th><th>Due</th><th>Status</th><th class="num">Balance</th></tr></thead><tbody>
          {open.map(v => <tr class="click" onClick={() => location.hash = "#/invoices/" + v.id}><td class="mono"><a href={"#/invoices/" + v.id}>{v.number}</a></td><td>{X.client[v.client_id]?.name}<br /><small>{X.project[v.project_id]?.name}</small></td><td class="nowrap">{v.due_date ? fmtDate(v.due_date) : "—"}</td><td><InvChip state={X.inv[v.id].state} /></td><td class="num"><b>{money(X.inv[v.id].balance)}</b></td></tr>)}
        </tbody></Table> : <p class="note">Nothing outstanding.</p>}
      </Panel>
    </>
  );
}

function Forecast() {
  const { data, X } = useStore();
  const s = X.s, t = todayIso(), terms = num(s.payment_terms) || 15;
  const months = []; const d0 = today(); for (let i = 0; i < 6; i++) months.push(new Date(d0.getFullYear(), d0.getMonth() + i, 1));
  const keys = months.map(m => iso(m).slice(0, 7));
  const fromInv = {}, fromMs = {}, items = [];
  const put = (o, dateIso, amt, label, kind) => { let k = String(dateIso).slice(0, 7); if (k < keys[0]) k = keys[0]; if (k > keys[5]) return; o[k] = (o[k] || 0) + amt; items.push({ k, date: dateIso, amt, label, kind }); };
  for (const v of data.invoices) {
    const x = X.inv[v.id];
    if (v.status === "issued" && x.balance > 0) put(fromInv, v.due_date || t, x.balance, `${v.number} · ${X.client[v.client_id]?.name}`, v.due_date && v.due_date < t ? "Overdue invoice" : "Invoice due");
    if (v.status === "draft") put(fromInv, addDaysIso(t, terms), x.total, `${v.number} (draft) · ${X.client[v.client_id]?.name}`, "Draft invoice");
  }
  const gst = 1 + (s.tax_mode === "none" ? 0 : num(s.tax_rate) / 100);
  for (const p of data.projects.filter(p => p.status === "active")) for (const f of (X.phasesOf[p.id] || [])) for (const m of (X.flow[f.id]?.ms || [])) {
    if (m.state !== "pending") continue;
    const billOn = m.trigger === "start" ? (f.start_date || t) : (f.end_date || t);
    put(fromMs, addDaysIso(billOn < t ? t : billOn, terms), num(m.amount) * gst, `${p.name}: ${f.name} (${m.name})`, "Milestone");
  }
  const tot = k => (fromInv[k] || 0) + (fromMs[k] || 0);
  const exportCsv = () => downloadCsv(`cash-forecast-${t}.csv`, [["Month", "Expected date", "Item", "Type", "Amount incl. tax"], ...items.sort((a, b) => a.date.localeCompare(b.date)).map(i => [i.k, i.date, i.label, i.kind, Math.round(i.amt)])]);
  return (
    <>
      <p class="muted">Expected money in over the next six months: unpaid invoices by due date, plus payment milestones not yet invoiced, at each phase's planned end date plus your {terms}-day payment terms. Overdue amounts are counted in this month.</p>
      <Panel title="Expected receipts" actions={<Button size="small" kind="ghost" onClick={exportCsv}>Export CSV</Button>}>
        <Bars labels={months.map(m => m.toLocaleDateString("en-GB", { month: "short" }))} series={[{ name: "From invoices", tone: "s1", values: keys.map(k => fromInv[k] || 0) }, { name: "From upcoming milestones", tone: "s2", values: keys.map(k => fromMs[k] || 0) }]} />
      </Panel>
      <Panel flush>
        <Table><thead><tr><th>Month</th><th class="num">Invoices</th><th class="num">Milestones</th><th class="num">Total</th></tr></thead>
          <tbody>{keys.map((k, i) => <tr><td>{months[i].toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</td><td class="num">{money(fromInv[k] || 0)}</td><td class="num">{money(fromMs[k] || 0)}</td><td class="num"><b>{money(tot(k))}</b></td></tr>)}</tbody>
          <tfoot><tr><td>Six months</td><td class="num">{money(keys.reduce((a, k) => a + (fromInv[k] || 0), 0))}</td><td class="num">{money(keys.reduce((a, k) => a + (fromMs[k] || 0), 0))}</td><td class="num">{money(keys.reduce((a, k) => a + tot(k), 0))}</td></tr></tfoot>
        </Table>
      </Panel>
    </>
  );
}

function Gst() {
  const { data, X } = useStore();
  const t = today(), s = X.s, fsm = num(s.fy_start_month) || 4;
  const [mode, setMode] = useState(s.gst_filing === "monthly" ? "month" : "quarter");
  const qs = periods(t, fsm), ms = monthPeriods(t);
  // default to the return being filed now: the last quarter until the 25th of the month after it ends
  const defQ = qs[0].months[0] === iso(t).slice(0, 7) && t.getDate() <= 25 ? qs[1] : qs[0];
  const defM = t.getDate() <= 25 ? ms[1] : ms[0];
  const [key, setKey] = useState(null);
  const list0 = mode === "quarter" ? qs : ms;
  const p = list0.find(x => x.key === key) || (mode === "quarter" ? defQ : defM);
  const { issued: list, cancelled } = invoicesIn(data, p.from, p.to);
  const g = gstReturn(list, cancelled, X);
  const drafts = data.invoices.filter(v => v.status === "draft" && String(v.issue_date) >= p.from && String(v.issue_date) <= p.to);
  const badGstin = g.rows.filter(r => r.gstin && !GSTIN_RE.test(r.gstin));
  const noPos = g.rows.filter(r => !r.v.place_of_supply);
  const tag = p.from.slice(0, 7) + (p.kind === "quarter" ? "-Q" : "");
  const dl = (name, rows) => csvFile(`${name}_${tag}.csv`, rows);
  const monthTax = m => round2(list.filter(v => String(v.issue_date).startsWith(m)).reduce((a, v) => a + X.inv[v.id].tax, 0));
  const ti = todayIso();
  const exportCsv = () => downloadCsv(`gst-sales-${tag}.csv`, [["Invoice no.", "Date", "Client", "GSTIN", "Type", "Place of supply", "Taxable value", "Rate", "CGST", "SGST", "IGST", "Invoice value"],
    ...g.rows.map(r => [r.v.number, r.v.issue_date, r.c?.name || "", r.gstin, r.gstin ? "B2B" : "B2C", `${r.pos}-${stateName(r.pos)}`, r.x.taxable, num(r.v.tax_rate), r.x.cgst, r.x.sgst, r.x.igst, r.x.total])]);
  const tables = [["b2b", "B2B invoices (clients with GSTIN)", g.tB2B], ["b2cl", "B2C large (other state, over ₹1 lakh)", g.tB2CL], ["b2cs", "B2C small, by state and rate", g.tB2CS],
    ["hsn_b2b", "HSN/SAC summary, B2B", g.tHsnB2B], ["hsn_b2c", "HSN/SAC summary, B2C", g.tHsnB2C], ["docs", "Documents issued", g.tDocs]];
  return (
    <>
      <div class="toolbar"><Seg label="Return" value={mode} onChange={v => { setMode(v); setKey(null); }} options={[["quarter", "Quarterly"], ["month", "Monthly"]]} />
        <Select aria-label="Period" value={p.key} onValue={setKey} options={list0.map(x => [x.key, x.label])} />
        <Button kind="ghost" onClick={exportCsv}>Invoice list (CSV)</Button></div>
      <div class="stats">
        <Stat label="Taxable value" value={money(g.b3.taxable)} sub={`${list.length} invoices · ${g.b2b.length} B2B, ${list.length - g.b2b.length} B2C`} />
        <Stat label="CGST + SGST" value={money(round2(g.b3.cgst + g.b3.sgst))} sub="Same-state supplies" />
        <Stat label="IGST" value={money(g.b3.igst)} sub="Other-state supplies" />
        <Stat label="Total tax" value={money(round2(g.b3.igst + g.b3.cgst + g.b3.sgst))} sub={cancelled.length ? `${cancelled.length} cancelled, left out` : "No cancelled invoices"} />
      </div>
      {(drafts.length > 0 || badGstin.length > 0 || noPos.length > 0) && <div class="note-bar warn">
        {drafts.length > 0 && <div>{drafts.length} draft invoice{drafts.length === 1 ? " is" : "s are"} dated in this period and not issued, so not counted: {drafts.map(v => v.number).join(", ")}.</div>}
        {badGstin.length > 0 && <div>Check the GSTIN for {badGstin.map(r => r.c?.name).join(", ")}: it doesn't look valid, and the portal will reject the B2B row.</div>}
        {noPos.length > 0 && <div>{noPos.length} invoice{noPos.length === 1 ? " has" : "s have"} no place of supply; your own state is used.</div>}
      </div>}
      {p.kind === "quarter" && <Panel title="Filing dates for this quarter" info="Under the quarterly scheme (QRMP) you pay tax monthly with PMT-06 for the first two months, then file GSTR-1 and GSTR-3B after the quarter. The PMT-06 amount shown is the tax on that month's invoices (the self-assessment method); you can reduce it by input tax credit, or pay the fixed 35% the portal calculates instead. Dates are the usual ones for Goa; check the portal if a date has been extended.">
        <Table><thead><tr><th>What</th><th>Due</th><th class="num">Amount</th><th /></tr></thead><tbody>
          {qrmpDates(p).map(d => <tr class={cx(d.optional && "muted")}><td>{d.what}</td><td class="nowrap">{fmtDate(d.due)}</td><td class="num">{d.month ? money(monthTax(d.month)) : d.what.startsWith("GSTR-3B") ? money(round2(g.b3.igst + g.b3.cgst + g.b3.sgst - monthTax(p.months[0]) - monthTax(p.months[1]))) + " balance" : ""}</td>
            <td>{d.due < ti ? <Chip>Past</Chip> : daysBetweenIso(ti, d.due) <= 7 ? <Chip tone="warn">This week</Chip> : null}</td></tr>)}
        </tbody></Table>
      </Panel>}
      <div class="two">
        <Panel title="GSTR-3B: what to enter" info="Copy these into GSTR-3B on the portal. Input tax credit (table 4) comes from GSTR-2B on the portal, which lists the GST your suppliers have filed.">
          <Table><thead><tr><th>Table</th><th class="num">Taxable value</th><th class="num">IGST</th><th class="num">CGST</th><th class="num">SGST</th></tr></thead><tbody>
            <tr><td>3.1 (a) Outward taxable supplies</td><td class="num">{plain2(g.b3.taxable)}</td><td class="num">{plain2(g.b3.igst)}</td><td class="num">{plain2(g.b3.cgst)}</td><td class="num">{plain2(g.b3.sgst)}</td></tr>
            {g.inter.map(r => <tr><td>3.2 Unregistered persons, {stateName(r.pos)}</td><td class="num">{plain2(r.taxable)}</td><td class="num">{plain2(r.igst)}</td><td /><td /></tr>)}
          </tbody></Table>
          <p class="small muted">Cess is nil for design services. Table 3.2 lists other-state sales to clients without a GSTIN, already included in 3.1 (a).</p>
        </Panel>
        <Panel title="GSTR-1: files for the offline tool" info="Download each file, then in the GST Returns Offline Tool choose New, enter your GSTIN and the period, and import each CSV into its section. Generate the JSON file, then on the portal open GSTR-1, choose Prepare Offline and upload it.">
          <ul class="list">{tables.map(([k, l, rows]) => <li><div class="list-a"><span class="grow"><b>{l}</b><small>{rows.length - 1} row{rows.length === 2 ? "" : "s"}</small></span>
            {rows.length > 1 ? <Button size="small" kind="ghost" onClick={() => dl(k, rows)}>Download {k}.csv</Button> : <span class="small muted">Nothing to file</span>}</div></li>)}</ul>
        </Panel>
      </div>
      <Panel title="How to file" class="steps-panel">
        <ol class="doc-ol small">
          <li>Check the invoice list below. Every issued invoice dated in the period is included; drafts and cancelled invoices are not.</li>
          <li>Download the GSTR-1 files above. Open the <b>GST Returns Offline Tool</b> (free from gst.gov.in → Downloads → Offline Tools), choose GSTR-1, enter your GSTIN and the {p.kind === "quarter" ? "quarter" : "month"}, and import each file into its section.</li>
          <li>Validate and choose <b>Generate JSON file to upload</b>.</li>
          <li>On gst.gov.in: Returns Dashboard → GSTR-1 → <b>Prepare Offline</b> → Upload the JSON. Wait for it to process, then check the summary against the totals above, and file with EVC or DSC.</li>
          <li>Open GSTR-3B, enter the figures from "GSTR-3B: what to enter", take the input tax credit shown from GSTR-2B, pay the balance and file.</li>
          <li>Invoices issued outside this app (such as IMI/25-26/001 from your old software) aren't in these files; add them in the offline tool, and include them in the documents issued count.</li>
        </ol>
      </Panel>
      <Panel flush title="Invoices in this period">
        {list.length ? <Table><thead><tr><th>Invoice</th><th>Client · GSTIN</th><th>Section</th><th>Place of supply</th><th class="num">Taxable</th><th class="num">CGST</th><th class="num">SGST</th><th class="num">IGST</th><th class="num">Total</th></tr></thead><tbody>
          {g.rows.map(r => <tr><td class="mono"><a href={"#/invoices/" + r.v.id}>{r.v.number}</a><br /><small>{fmtDateShort(r.v.issue_date)}</small></td><td>{r.c?.name}<br /><small class="mono">{r.gstin || "Unregistered"}</small></td>
            <td><small>{r.gstin ? "B2B" : g.b2cl.includes(r) ? "B2CL" : "B2CS"}</small></td><td><small>{stateName(r.pos)}</small></td><td class="num">{plain2(r.x.taxable)}</td><td class="num">{plain2(r.x.cgst)}</td><td class="num">{plain2(r.x.sgst)}</td><td class="num">{plain2(r.x.igst)}</td><td class="num">{plain2(r.x.total)}</td></tr>)}
        </tbody><tfoot><tr><td colspan="4">Total</td><td class="num">{plain2(g.b3.taxable)}</td><td class="num">{plain2(g.b3.cgst)}</td><td class="num">{plain2(g.b3.sgst)}</td><td class="num">{plain2(g.b3.igst)}</td><td class="num">{plain2(g.rows.reduce((a, r) => a + r.x.total, 0))}</td></tr></tfoot></Table>
          : <p class="note">No invoices issued in this period.</p>}
      </Panel>
    </>
  );
}

function Payments() {
  const { data, X } = useStore();
  const list = data.payments.slice().sort((a, b) => b.paid_on.localeCompare(a.paid_on));
  const exportCsv = () => downloadCsv(`payments-${todayIso()}.csv`, [["Date", "Invoice", "Client", "Project", "Received", "TDS", "Mode", "Reference"], ...list.map(p => { const v = X.invoice[p.invoice_id]; return [p.paid_on, v?.number || "", X.client[v?.client_id]?.name || "", X.project[v?.project_id]?.name || "", num(p.amount), num(p.tds), p.mode || "", p.reference || ""]; })]);
  return (
    <Panel flush title="Payments received" actions={<Button size="small" kind="ghost" onClick={exportCsv}>Export CSV</Button>}>
      {list.length ? <Table><thead><tr><th>Date</th><th>Invoice</th><th>Client</th><th>Mode · reference</th><th class="num">Received</th><th class="num">TDS</th></tr></thead><tbody>
        {list.map(p => { const v = X.invoice[p.invoice_id]; return <tr><td class="nowrap">{fmtDate(p.paid_on)}</td><td class="mono">{v ? <a href={"#/invoices/" + v.id}>{v.number}</a> : "—"}</td><td>{X.client[v?.client_id]?.name}<br /><small>{X.project[v?.project_id]?.name}</small></td><td>{p.mode}<br /><small>{p.reference}</small></td><td class="num">{money2(p.amount)}</td><td class="num">{num(p.tds) ? money2(p.tds) : "—"}</td></tr>; })}
      </tbody></Table> : <p class="note">No payments recorded yet.</p>}
    </Panel>
  );
}

function Emails() {
  const { data } = useStore();
  const list = (data.email_log || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return (
    <Panel flush title="Emails sent from the app">
      {list.length ? <Table><thead><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr></thead><tbody>
        {list.map(e => <tr><td class="nowrap">{fmtDateShort(String(e.at).slice(0, 10))}<br /><small>{String(e.at).slice(11, 16)}</small></td><td><small>{e.to_addr}</small></td><td>{e.subject}</td><td><Chip tone={e.status === "sent" ? "good" : e.status === "failed" ? "bad" : ""}>{e.status}</Chip>{e.error && <><br /><small>{e.error}</small></>}</td></tr>)}
      </tbody></Table> : <p class="note">No emails sent yet.</p>}
    </Panel>
  );
}
