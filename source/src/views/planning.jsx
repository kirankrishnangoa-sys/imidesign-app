// Team planning: who is booked on which project over the coming weeks, against their capacity, plus fee-burn alerts.
import { useState } from "preact/hooks";
import { useStore, db, isManager, toast } from "../lib/store.js";
import { iso, today, addDays, mondayOf, num, hrs, pct, fmtDateShort, moneyC, parseDate } from "../lib/format.js";
import { Button, Field, NumInput, Select, Modal, PageHead, Panel, Seg, Chip, Check, Dot, Burn, cx } from "../components/ui.jsx";

const WEEKS = 6;
export function weeksFrom(start = mondayOf(today()), n = WEEKS) { return Array.from({ length: n }, (_, i) => iso(addDays(start, i * 7))); }

/** phases still running whose time spent has reached the warning level of their fee */
export function feeAlerts(X, data, level = 0.8) {
  const out = [];
  for (const p of data.projects.filter(p => p.status === "active")) for (const f of (X.phasesOf[p.id] || [])) {
    if (f.achieved_on) continue;
    const st = X.phaseStats(f);
    if (st.fee > 0 && st.spent >= st.fee * level) out.push({ p, f, st, burn: st.spent / st.fee });
  }
  return out.sort((a, b) => b.burn - a.burn);
}

export function Planning() {
  const { data, X } = useStore();
  const [view, setView] = useState("people");
  const [start, setStart] = useState(() => mondayOf(today()));
  const [cell, setCell] = useState(null);
  const weeks = weeksFrom(start);
  const m = isManager();
  const members = X.members.filter(x => x.active !== false);
  const avail = (mid, wk) => { const fri = iso(addDays(parseDate(wk), 4)); const per = num(X.member[mid]?.capacity || 40) / 5; return Math.max(0, (X.workdays(wk, fri) - X.leaveDaysIn(mid, wk, fri)) * per); };
  const alloc = (mid, wk) => data.allocations.filter(a => a.member_id === mid && a.week_start === wk);
  const sum = list => list.reduce((a, x) => a + num(x.hours), 0);
  const projects = data.projects.filter(p => p.status === "active" || data.allocations.some(a => a.project_id === p.id && weeks.includes(a.week_start)));
  const alerts = feeAlerts(X, data);
  const shift = n => setStart(d => addDays(d, n * 7));
  const tone = r => r > 1.05 ? "bad" : r >= 0.85 ? "good" : r >= 0.5 ? "warn" : "low";
  return (
    <>
      <PageHead title="Team planning" sub="Hours booked per week against each person's availability (after leave and holidays)." />
      <div class="toolbar">
        <Seg label="View" value={view} onChange={setView} options={[["people", "By person"], ["projects", "By project"]]} />
        <div class="row"><Button size="small" onClick={() => shift(-1)} aria-label="Earlier weeks">‹</Button><Button size="small" kind="ghost" onClick={() => setStart(mondayOf(today()))}>This week</Button><Button size="small" onClick={() => shift(1)} aria-label="Later weeks">›</Button></div>
      </div>
      <Panel flush>
        <div class="scroll"><table class="tbl plan">
          <thead><tr><th>{view === "people" ? "Person" : "Project"}</th>{weeks.map(w => <th class="c">{fmtDateShort(w)}</th>)}</tr></thead>
          <tbody>
            {view === "people" ? members.map(mm => <tr>
              <td><b>{mm.name}</b><br /><small>{hrs(mm.capacity || 40)} h a week</small></td>
              {weeks.map(w => { const a = avail(mm.id, w), b = sum(alloc(mm.id, w)), r = a ? b / a : b ? 2 : 0; return (
                <td class="c"><button type="button" class={cx("plan-cell", tone(r))} disabled={!m} onClick={() => setCell({ member: mm, week: w })} title={`${mm.name}, week of ${fmtDateShort(w)}: ${hrs(b)} of ${hrs(a)} h booked`}>
                  <b>{hrs(b)}</b><small>/ {hrs(a)}</small></button></td>); })}
            </tr>)
            : projects.map(p => <tr>
              <td><span class="pn"><Dot color={p.color} /><b>{p.name}</b></span></td>
              {weeks.map(w => { const list = data.allocations.filter(a => a.project_id === p.id && a.week_start === w); return <td class="c">{list.length ? <><b>{hrs(sum(list))}</b><br /><small>{list.map(a => X.member[a.member_id]?.name.split(" ")[0]).join(", ")}</small></> : <span class="muted">—</span>}</td>; })}
            </tr>)}
          </tbody>
          {view === "people" && <tfoot><tr><td>Studio</td>{weeks.map(w => { const a = members.reduce((t, mm) => t + avail(mm.id, w), 0), b = data.allocations.filter(x => x.week_start === w).reduce((t, x) => t + num(x.hours), 0); return <td class="c"><b>{pct(a ? b / a : null)}</b><br /><small>{hrs(b)} h</small></td>; })}</tr></tfoot>}
        </table></div>
        <p class="note small"><span class="key low" /> under half booked <span class="key warn" /> part booked <span class="key good" /> well booked <span class="key bad" /> over capacity{m ? ". Tap a week to change bookings." : "."}</p>
      </Panel>
      <Panel title="Fees running out" flush>
        {alerts.length ? <ul class="list">{alerts.map(({ p, f, st, burn }) => <li><a class="list-a" href={"#/projects/" + p.id}><span><b>{p.name} · {f.name}</b><small>{pct(burn)} of the phase fee used in time ({moneyC(st.spent)} of {moneyC(st.fee)}) · {pct(st.el)} of schedule gone</small></span><span class="burn-wrap"><Burn spent={st.spent} fee={st.fee} el={st.el} /></span></a></li>)}</ul>
          : <p class="note">No running phase has used 80% of its fee yet.</p>}
      </Panel>
      {cell && <CellEditor member={cell.member} week={cell.week} weeks={weeks} avail={avail(cell.member.id, cell.week)} onClose={() => setCell(null)} />}
    </>
  );
}

function CellEditor({ member, week, weeks, avail, onClose }) {
  const { data, X } = useStore();
  const existing = data.allocations.filter(a => a.member_id === member.id && a.week_start === week);
  const [rows, setRows] = useState(() => existing.length ? existing.map(a => ({ project_id: a.project_id, hours: String(a.hours) })) : [{ project_id: "", hours: "" }]);
  const [repeat, setRepeat] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = data.projects.filter(p => p.status === "active");
  const total = rows.reduce((a, r) => a + num(r.hours), 0);
  const setR = (i, k, v) => setRows(o => o.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const saveWeek = async wk => {
    const cur = data.allocations.filter(a => a.member_id === member.id && a.week_start === wk);
    const want = {}; for (const r of rows) if (r.project_id && num(r.hours) > 0) want[r.project_id] = (want[r.project_id] || 0) + num(r.hours);
    for (const a of cur) { if (!(a.project_id in want)) await db.remove("allocations", a.id); else if (num(a.hours) !== want[a.project_id]) await db.update("allocations", a.id, { hours: want[a.project_id] }); }
    const have = new Set(cur.map(a => a.project_id));
    const add = Object.entries(want).filter(([pid]) => !have.has(pid)).map(([project_id, hours]) => ({ member_id: member.id, project_id, week_start: wk, hours }));
    if (add.length) await db.insertMany("allocations", add);
  };
  const save = async () => {
    setBusy(true);
    const list = repeat ? weeks.filter(w => w >= week) : [week];
    for (const wk of list) await saveWeek(wk);
    setBusy(false); toast(repeat ? `Booked for ${list.length} weeks` : "Booking saved"); onClose();
  };
  return (
    <Modal title={`${member.name} · week of ${fmtDateShort(week)}`} onClose={onClose} size="narrow"
      footer={<><span class={cx("small", total > avail ? "neg" : "muted")}>{hrs(total)} of {hrs(avail)} h available</span><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>Save</Button></div></>}>
      {rows.map((r, i) => (
        <div class="alloc-ed">
          <Select aria-label="Project" value={r.project_id} onValue={v => setR(i, "project_id", v)} placeholder="Project" options={active.map(p => [p.id, p.name])} />
          <NumInput aria-label="Hours" value={r.hours} onValue={v => setR(i, "hours", v)} placeholder="Hours" />
          <button type="button" class="icon-btn" aria-label="Remove" onClick={() => setRows(o => o.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <Button size="small" kind="ghost" onClick={() => setRows(o => [...o, { project_id: "", hours: "" }])}>+ Project</Button>
      <Check id="al-rep" checked={repeat} onValue={setRepeat}>Same booking for the following weeks shown</Check>
    </Modal>
  );
}
