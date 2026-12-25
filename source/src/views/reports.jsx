import { useState, useMemo } from "preact/hooks";
import { useStore } from "../lib/store.js";
import { money, moneyC, hrs, pct, num, iso, today, addDays, finYear, fmtDate, downloadCsv, byName, byNumberDesc, todayIso } from "../lib/format.js";
import { Button, Field, Input, Select, PageHead, Panel, Table, Seg, Bars, Meter, Empty, cx } from "../components/ui.jsx";

export function Reports() {
  const { data, X } = useStore();
  const [tab, setTab] = useState("profit");
  const [range, setRange] = useState("fy");
  const [from, setFrom] = useState(X.fy.startIso), [to, setTo] = useState(todayIso());
  const t = today();
  const R = useMemo(() => {
    const fs = num(X.s.fy_start_month) || 4;
    if (range === "fy") return [X.fy.startIso, X.fy.endIso, X.fy.label];
    if (range === "lfy") { const f = finYear(addDays(X.fy.start, -1), fs); return [f.startIso, f.endIso, f.label]; }
    if (range === "month") return [iso(new Date(t.getFullYear(), t.getMonth(), 1)), iso(new Date(t.getFullYear(), t.getMonth() + 1, 0)), t.toLocaleDateString("en-GB", { month: "long", year: "numeric" })];
    if (range === "lmonth") { const a = new Date(t.getFullYear(), t.getMonth() - 1, 1); return [iso(a), iso(new Date(t.getFullYear(), t.getMonth(), 0)), a.toLocaleDateString("en-GB", { month: "long", year: "numeric" })]; }
    return [from, to, `${fmtDate(from)} – ${fmtDate(to)}`];
  }, [range, from, to, X.fy]);
  const [a, b, label] = R;
  return (
    <>
      <PageHead title="Reports" />
      <div class="toolbar">
        <Seg label="Report" value={tab} onChange={setTab} options={[["profit", "Profitability"], ["util", "Utilization"], ["revenue", "Revenue"], ["time", "Time"]]} />
        {tab !== "profit" && <Select aria-label="Period" value={range} onValue={setRange} options={[["fy", "This financial year"], ["lfy", "Last financial year"], ["month", "This month"], ["lmonth", "Last month"], ["custom", "Custom dates"]]} />}
        {tab !== "profit" && range === "custom" && <><Input type="date" aria-label="From" value={from} onValue={setFrom} /><Input type="date" aria-label="To" value={to} onValue={setTo} /></>}
      </div>
      {tab === "profit" && <Profit />}
      {tab === "util" && <Util a={a} b={b} label={label} />}
      {tab === "revenue" && <Revenue a={a} b={b} label={label} />}
      {tab === "time" && <TimeRep a={a} b={b} label={label} />}
    </>
  );
}

function Profit() {
  const { data, X } = useStore();
  const rows = data.projects.map(p => ({ p, s: X.projStats(p) })).filter(r => r.s.hours || r.s.invoiced || r.s.fee).sort((x, y) => byNumberDesc(x.p, y.p));
  const tot = rows.reduce((o, { s }) => { o.fee += s.fee; o.inv += s.invoiced; o.rec += s.received; o.lab += s.labourCost; o.exp += s.expenses.nonBillable; o.hrs += s.hours; return o; }, { fee: 0, inv: 0, rec: 0, lab: 0, exp: 0, hrs: 0 });
  const noCost = !Object.keys(X.cost).length;
  const exportCsv = () => downloadCsv(`project-profitability-${todayIso()}.csv`, [["Project no.", "Project", "Client", "Status", "Fee", "Hours", "Invoiced (before tax)", "Received", "Labour cost", "Other costs", "Profit", "Margin", "Invoiced per hour"],
    ...rows.map(({ p, s }) => [p.number, p.name, X.client[p.client_id]?.name || "", p.status, s.fee, round(s.hours), s.invoiced, s.received, Math.round(s.labourCost), s.expenses.nonBillable, Math.round(s.profit), s.invoiced ? (s.profit / s.invoiced * 100).toFixed(1) + "%" : "", s.hours ? Math.round(s.invoiced / s.hours) : ""])]);
  return (
    <Panel flush title="Project profitability, all time" actions={<Button size="small" kind="ghost" onClick={exportCsv}>Export CSV</Button>}>
      {noCost && <p class="note">Add cost rates on the Team page to see real profit. Without them, labour cost shows as zero.</p>}
      {rows.length ? <Table>
        <thead><tr><th>Project</th><th class="num">Fee</th><th class="num">Hours</th><th class="num">Invoiced</th><th class="num">Labour cost</th><th class="num">Other costs</th><th class="num">Profit</th><th class="num">Margin</th><th class="num">Per hour</th></tr></thead>
        <tbody>{rows.map(({ p, s }) => (
          <tr><td><a href={"#/projects/" + p.id}><b>{p.name}</b></a><br /><small>{p.number} · {X.client[p.client_id]?.name || ""}</small></td>
            <td class="num">{moneyC(s.fee)}</td><td class="num">{hrs(s.hours)}</td><td class="num">{moneyC(s.invoiced)}</td>
            <td class="num">{moneyC(s.labourCost)}</td><td class="num">{moneyC(s.expenses.nonBillable)}</td>
            <td class={cx("num", s.profit < 0 && "neg")}>{moneyC(s.profit)}</td>
            <td class={cx("num", s.profit < 0 && "neg")}>{s.invoiced ? pct(s.profit / s.invoiced) : "—"}</td>
            <td class="num">{s.hours ? money(s.invoiced / s.hours) : "—"}</td></tr>))}</tbody>
        <tfoot><tr><td>Total</td><td class="num">{moneyC(tot.fee)}</td><td class="num">{hrs(tot.hrs)}</td><td class="num">{moneyC(tot.inv)}</td><td class="num">{moneyC(tot.lab)}</td><td class="num">{moneyC(tot.exp)}</td><td class="num">{moneyC(tot.inv - tot.lab - tot.exp)}</td><td class="num">{tot.inv ? pct((tot.inv - tot.lab - tot.exp) / tot.inv) : "—"}</td><td class="num">{tot.hrs ? money(tot.inv / tot.hrs) : "—"}</td></tr></tfoot>
      </Table> : <p class="note">No project activity yet.</p>}
    </Panel>
  );
}
const round = n => Math.round(n * 100) / 100;

function Util({ a, b, label }) {
  const { data, X } = useStore();
  const end = b > todayIso() ? todayIso() : b;
  const rows = data.members.filter(m => m.active !== false).sort(byName).map(m => ({ m, u: X.utilization(m.id, a, end), leave: X.leaveDaysIn(m.id, a, end) }));
  const tot = rows.reduce((o, r) => { o.l += r.u.logged; o.a += r.u.avail; o.v += r.u.value; o.c += r.u.logged * (X.cost[r.m.id] || 0); return o; }, { l: 0, a: 0, v: 0, c: 0 });
  const exportCsv = () => downloadCsv(`utilization-${a}-to-${end}.csv`, [["Person", "Role", "Available hours", "Logged hours", "Utilization", "Leave days", "Billable value", "Cost"],
    ...rows.map(({ m, u, leave }) => [m.name, m.title || "", round(u.avail), round(u.logged), u.util != null ? (u.util * 100).toFixed(1) + "%" : "", leave, Math.round(u.value), Math.round(u.logged * (X.cost[m.id] || 0))])]);
  return (
    <Panel flush title={`Utilization, ${label}`} actions={<Button size="small" kind="ghost" onClick={exportCsv}>Export CSV</Button>}>
      <p class="note">Available hours are working days in the period (up to today) minus holidays and approved leave, times each person's daily hours.</p>
      <Table>
        <thead><tr><th>Person</th><th class="num">Available</th><th class="num">Logged</th><th class="w-burn">Utilization</th><th class="num" /><th class="num">Leave days</th><th class="num">Billable value</th></tr></thead>
        <tbody>{rows.map(({ m, u, leave }) => <tr><td><b>{m.name}</b><br /><small>{m.title}</small></td><td class="num">{hrs(u.avail)}</td><td class="num">{hrs(u.logged)}</td><td class="w-burn"><Meter value={u.util || 0} tone={(u.util || 0) > 1 ? "warn" : (u.util || 0) < 0.6 ? "bad" : "good"} /></td><td class="num mono">{pct(u.util)}</td><td class="num">{hrs(leave)}</td><td class="num">{moneyC(u.value)}</td></tr>)}</tbody>
        <tfoot><tr><td>Team</td><td class="num">{hrs(tot.a)}</td><td class="num">{hrs(tot.l)}</td><td /><td class="num mono">{pct(tot.a ? tot.l / tot.a : null)}</td><td /><td class="num">{moneyC(tot.v)}</td></tr></tfoot>
      </Table>
    </Panel>
  );
}

function Revenue({ a, b, label }) {
  const { data, X } = useStore();
  const months = [];
  for (let d = new Date(+a.slice(0, 4), +a.slice(5, 7) - 1, 1); iso(d) <= b; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
  const key = s => String(s).slice(0, 7);
  const inv = {}, rec = {}, exp = {};
  for (const v of data.invoices) if (v.status === "issued" && v.issue_date >= a && v.issue_date <= b) inv[key(v.issue_date)] = (inv[key(v.issue_date)] || 0) + X.inv[v.id].sub;
  for (const p of data.payments) if (p.paid_on >= a && p.paid_on <= b) rec[key(p.paid_on)] = (rec[key(p.paid_on)] || 0) + num(p.amount) + num(p.tds);
  for (const e of data.expenses) if (e.status !== "rejected" && e.spent_on >= a && e.spent_on <= b) exp[key(e.spent_on)] = (exp[key(e.spent_on)] || 0) + num(e.amount);
  const ks = months.map(m => iso(m).slice(0, 7));
  const labels = months.map(m => m.toLocaleDateString("en-GB", { month: "short" }));
  const sum = o => ks.reduce((s, k) => s + (o[k] || 0), 0);
  if (!months.length) return <Empty title="Choose a valid period" />;
  const exportCsv = () => downloadCsv(`revenue-${a}-to-${b}.csv`, [["Month", "Invoiced (before tax)", "Received (incl. TDS)", "Expenses"], ...ks.map(k => [k, Math.round(inv[k] || 0), Math.round(rec[k] || 0), Math.round(exp[k] || 0)])]);
  return (
    <>
      <div class="stats">
        <div class="stat"><span class="label">Invoiced</span><span class="v">{moneyC(sum(inv))}</span><small>Before tax, {label}</small></div>
        <div class="stat"><span class="label">Received</span><span class="v">{moneyC(sum(rec))}</span><small>Including TDS deducted</small></div>
        <div class="stat"><span class="label">Expenses</span><span class="v">{moneyC(sum(exp))}</span><small>Recorded expense claims</small></div>
      </div>
      <Panel title={`Invoiced and received by month, ${label}`} actions={<Button size="small" kind="ghost" onClick={exportCsv}>Export CSV</Button>}>
        <Bars labels={labels} series={[{ name: "Invoiced", tone: "s1", values: ks.map(k => inv[k] || 0) }, { name: "Received", tone: "s2", values: ks.map(k => rec[k] || 0) }]} />
      </Panel>
    </>
  );
}

function TimeRep({ a, b, label }) {
  const { data, X } = useStore();
  const [by, setBy] = useState("project");
  const es = data.time_entries.filter(e => e.work_date >= a && e.work_date <= b);
  const total = es.reduce((s, e) => s + num(e.hours), 0);
  const groups = {};
  for (const e of es) {
    const k = by === "project" ? e.project_id : e.member_id;
    const sub = by === "project" ? e.member_id : e.project_id;
    const g = groups[k] ||= { h: 0, v: 0, subs: {} };
    const h = num(e.hours), v = h * num(X.member[e.member_id]?.bill_rate);
    g.h += h; g.v += v; g.subs[sub] = (g.subs[sub] || 0) + h;
  }
  const nameOf = (k, kind) => kind === "project" ? (X.project[k]?.name || "Deleted project") : (X.member[k]?.name || "Former member");
  const rows = Object.entries(groups).sort((x, y) => y[1].h - x[1].h);
  const exportCsv = () => downloadCsv(`time-entries-${a}-to-${b}.csv`, [["Date", "Person", "Project no.", "Project", "Stage", "Hours", "Value at bill rate"],
    ...es.slice().sort((x, y) => x.work_date.localeCompare(y.work_date)).map(e => [e.work_date, X.member[e.member_id]?.name || "", X.project[e.project_id]?.number || "", X.project[e.project_id]?.name || "", X.phase[e.phase_id]?.name || "", num(e.hours), Math.round(num(e.hours) * num(X.member[e.member_id]?.bill_rate))])]);
  return (
    <Panel flush title={`${hrs(total)} hours logged, ${label}`} actions={<><Seg label="Group by" value={by} onChange={setBy} options={[["project", "By project"], ["member", "By person"]]} /><Button size="small" kind="ghost" onClick={exportCsv}>Export entries</Button></>}>
      {rows.length ? <Table>
        <thead><tr><th>{by === "project" ? "Project" : "Person"}</th><th class="num">Hours</th><th class="w-burn">Share</th><th class="num">Value</th><th>{by === "project" ? "People" : "Projects"}</th></tr></thead>
        <tbody>{rows.map(([k, g]) => <tr><td><b>{nameOf(k, by)}</b></td><td class="num">{hrs(g.h)}</td><td class="w-burn"><Meter value={total ? g.h / total : 0} tone="accent" /></td><td class="num">{moneyC(g.v)}</td>
          <td><small>{Object.entries(g.subs).sort((x, y) => y[1] - x[1]).map(([s, h]) => `${nameOf(s, by === "project" ? "member" : "project")} ${hrs(h)}h`).join(" · ")}</small></td></tr>)}</tbody>
      </Table> : <p class="note">No time logged in this period.</p>}
    </Panel>
  );
}
