import { useState, useMemo, useEffect } from "preact/hooks";
import { useStore, isManager, db, toast, S } from "../lib/store.js";
import { iso, today, addDays, mondayOf, fmtDate, hrs, num, round2, clamp, byName, byNumberDesc, todayIso, parseDate } from "../lib/format.js";
import { Button, Select, PageHead, Seg, Meter, Empty, ConfirmButton, cx } from "../components/ui.jsx";

const keyOf = (pid, phid) => `${pid}|${phid || ""}`;
const splitKey = k => { const [project_id, phase_id] = k.split("|"); return { project_id, phase_id: phase_id || null }; };
const narrow = () => typeof window !== "undefined" && window.innerWidth < 680;

export function Time() {
  const st = useStore();
  const { data, X } = st;
  const m = isManager();
  const qWeek = st.route.query.get("week");
  const [week, setWeek] = useState(() => (qWeek && parseDate(qWeek) ? mondayOf(parseDate(qWeek)) : mondayOf(today())));
  useEffect(() => { if (qWeek && parseDate(qWeek)) setWeek(mondayOf(parseDate(qWeek))); }, [qWeek]);
  const [who, setWho] = useState(() => S.me?.id);
  const [extra, setExtra] = useState({});      // added rows with no hours yet: { "member|week": [keys] }
  const [drafts, setDrafts] = useState({});    // unsaved cell text: { "key|day": "3.5" }
  const [mode, setMode] = useState(() => (narrow() ? "day" : "week"));
  const [day, setDay] = useState(() => (today().getDay() + 6) % 7);
  const [busy, setBusy] = useState(0);
  const person = X.member[who] || S.me;
  const wk = iso(week), days = [...Array(7)].map((_, i) => addDays(week, i)), dIso = days.map(iso);
  const ek = `${person?.id}|${wk}`;
  useEffect(() => { setDrafts({}); }, [ek]);

  const entries = useMemo(() => data.time_entries.filter(e => e.member_id === person?.id && e.work_date >= dIso[0] && e.work_date <= dIso[6]), [data.time_entries, person?.id, wk]);
  const rows = useMemo(() => {
    const keys = [];
    for (const e of entries) { const k = keyOf(e.project_id, e.phase_id); if (!keys.includes(k)) keys.push(k); }
    for (const k of (extra[ek] || [])) if (!keys.includes(k)) keys.push(k);
    return keys;
  }, [entries, extra, ek]);
  const cellHours = (k, i) => entries.filter(e => keyOf(e.project_id, e.phase_id) === k && e.work_date === dIso[i]).reduce((a, e) => a + num(e.hours), 0);
  const shown = (k, i) => { const d = drafts[k + "|" + i]; return d !== undefined ? num(d) : cellHours(k, i); };

  // choices: open projects and their stages
  const choices = useMemo(() => {
    const out = [];
    for (const p of data.projects.filter(p => !["complete", "cancelled"].includes(p.status)).sort(byNumberDesc)) {
      const ph = X.phasesOf[p.id] || [];
      const tag = p.number || p.name;
      out.push({ label: `${p.number ? p.number + " · " : ""}${p.name}`, opts: ph.length ? ph.map(f => { const lk = !X.phaseOpen(f.id) && !f.achieved_on; return [keyOf(p.id, f.id), `${tag} · ${f.name}${lk ? " (locked)" : ""}`, lk]; }) : [[keyOf(p.id, null), `${tag} · General`]] });
    }
    return out;
  }, [data.projects, data.phases, X]);
  const labelOf = k => { const { project_id, phase_id } = splitKey(k); const p = X.project[project_id]; return { p: p ? `${p.number ? p.number + " · " : ""}${p.name}` : "Deleted project", s: phase_id ? (X.phase[phase_id]?.name || "Removed stage") : "General" }; };

  if (!S.me) return <Empty title="Your login isn't linked to a team member">Ask an admin to add you on the Team page.</Empty>;
  if (!data.projects.length) return <><PageHead title="Timesheet" /><Empty title="No projects yet">{m ? "Create a project with stages first, then log time against it." : "Your manager needs to add projects before you can log time."}</Empty></>;

  const canEdit = m || person?.id === S.me?.id;
  const perDay = num(person?.capacity || 40) / 5;
  const avail = days.slice(0, 5).reduce((a, d) => a + (X.holiday.has(iso(d)) ? 0 : X.onLeave(person.id, iso(d)) ? (X.onLeave(person.id, iso(d)).half_day ? perDay / 2 : 0) : perDay), 0);
  const dayTot = days.map((_, i) => rows.reduce((a, k) => a + shown(k, i), 0));
  const tot = dayTot.reduce((a, b) => a + b, 0);

  /** save one cell: keeps exactly one entry per person, stage and day */
  async function commit(k, i, text) {
    const dk = k + "|" + i;
    if (text === undefined) return;
    const h = round2(clamp(num(text), 0, 24));
    if (num(text) > 24) toast("A day can't have more than 24 hours. Saved as 24.", true);
    const existing = entries.filter(e => keyOf(e.project_id, e.phase_id) === k && e.work_date === dIso[i]);
    const cur = existing.reduce((a, e) => a + num(e.hours), 0);
    if (round2(cur) === h && existing.length <= 1) { setDrafts(d => { const n = { ...d }; delete n[dk]; return n; }); return; }
    setBusy(b => b + 1);
    const { project_id, phase_id } = splitKey(k);
    if (h > 0 && phase_id && !X.phaseOpen(phase_id) && !X.phase[phase_id]?.achieved_on) { toast(`${X.phase[phase_id].name} is locked until payment is received.`, true); setDrafts(d => { const n = { ...d }; delete n[dk]; return n; }); return; }
    let ok;
    if (h === 0) ok = await db.removeMany("time_entries", existing.map(e => e.id));
    else if (existing.length) {
      ok = await db.update("time_entries", existing[0].id, { hours: h });
      if (ok && existing.length > 1) await db.removeMany("time_entries", existing.slice(1).map(e => e.id));
    } else ok = await db.insert("time_entries", { member_id: person.id, project_id, phase_id, work_date: dIso[i], hours: h });
    setBusy(b => b - 1);
    setDrafts(d => { const n = { ...d }; if (ok) delete n[dk]; return n; });
    if (ok && h > 0) setExtra(x => ({ ...x, [ek]: (x[ek] || []).filter(z => z !== k) }));
  }
  const addRow = k => { if (!k) return; if (rows.includes(k)) { toast("That stage is already on this week."); return; } setExtra(x => ({ ...x, [ek]: [...(x[ek] || []), k] })); };
  async function changeRow(oldK, newK) {
    if (!newK || newK === oldK) return;
    if (rows.includes(newK)) { toast("That stage is already on this week. Enter the hours on its row.", true); return; }
    const list = entries.filter(e => keyOf(e.project_id, e.phase_id) === oldK);
    const { project_id, phase_id } = splitKey(newK);
    if (list.length) { setBusy(b => b + 1); for (const e of list) await db.update("time_entries", e.id, { project_id, phase_id }); setBusy(b => b - 1); }
    setExtra(x => ({ ...x, [ek]: [...(x[ek] || []).filter(z => z !== oldK), newK] }));
  }
  async function removeRow(k) {
    const list = entries.filter(e => keyOf(e.project_id, e.phase_id) === k);
    if (list.length) await db.removeMany("time_entries", list.map(e => e.id), "Row removed");
    setExtra(x => ({ ...x, [ek]: (x[ek] || []).filter(z => z !== k) }));
    setDrafts(d => { const n = {}; for (const [a, b] of Object.entries(d)) if (!a.startsWith(k + "|")) n[a] = b; return n; });
  }
  function copyLast() {
    const a = iso(addDays(week, -7)), b = iso(addDays(week, -1));
    const keys = [...new Set(data.time_entries.filter(e => e.member_id === person.id && e.work_date >= a && e.work_date <= b).map(e => keyOf(e.project_id, e.phase_id)))]
      .filter(k => !rows.includes(k) && X.project[splitKey(k).project_id]);
    if (!keys.length) { toast("Nothing new to copy from last week."); return; }
    setExtra(x => ({ ...x, [ek]: [...(x[ek] || []), ...keys] }));
    toast(`Added ${keys.length} row${keys.length > 1 ? "s" : ""} from last week`);
  }

  const cell = (k, i) => {
    const dk = k + "|" + i, d = drafts[dk];
    const val = d !== undefined ? d : (cellHours(k, i) ? hrs(cellHours(k, i)) : "");
    return (
      <input class="ts-cell" id={`c-${rows.indexOf(k)}-${i}`} inputMode="decimal" autocomplete="off" value={val} readOnly={!canEdit}
        aria-label={`${labelOf(k).s}, ${days[i].toLocaleDateString("en-GB", { weekday: "long" })}, hours`}
        onInput={e => { const v = e.currentTarget.value.replace(/[^\d.]/g, ""); setDrafts(x => ({ ...x, [dk]: v })); }}
        onBlur={() => commit(k, i, drafts[dk])}
        onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    );
  };
  const addSelect = (
    <select class="input add-row" aria-label="Add a project stage" value="" disabled={!canEdit} onChange={e => { addRow(e.currentTarget.value); e.currentTarget.value = ""; }}>
      <option value="">+ Add project stage…</option>
      {choices.map(g => <optgroup label={g.label}>{g.opts.map(([v, l, lk]) => <option value={v} disabled={rows.includes(v) || lk}>{l}</option>)}</optgroup>)}
    </select>
  );
  const rowSelect = k => (
    <select class="input row-sel" aria-label="Project stage" value={k} disabled={!canEdit} onChange={e => changeRow(k, e.currentTarget.value)}>
      {!choices.some(g => g.opts.some(o => o[0] === k)) && <option value={k}>{labelOf(k).p} — {labelOf(k).s}</option>}
      {choices.map(g => <optgroup label={g.label}>{g.opts.map(([v, l, lk]) => <option value={v} disabled={lk}>{l}</option>)}</optgroup>)}
    </select>
  );
  const dayNote = i => { const h = (st.data.holidays || []).find(x => x.holiday_date === dIso[i]); if (h) return h.name; const l = X.onLeave(person.id, dIso[i]); return l ? `${l.leave_type} leave${l.half_day ? " (half)" : ""}` : ""; };
  const isThis = iso(mondayOf(today())) === wk;

  return (
    <>
      <PageHead title="Timesheet" sub={busy ? "Saving…" : "Hours save when you leave a cell."} />
      <div class="toolbar">
        {m ? <Select aria-label="Whose timesheet" value={person.id} onValue={setWho} options={data.members.filter(x => x.active !== false).sort(byName).map(x => [x.id, x.id === S.me?.id ? `${x.name} (you)` : x.name])} /> : <b>{person.name}</b>}
        <div class="seg" role="group" aria-label="Week">
          <button type="button" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>‹</button>
          <button type="button" aria-pressed={isThis} onClick={() => { setWeek(mondayOf(today())); setDay((today().getDay() + 6) % 7); }}>This week</button>
          <button type="button" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>›</button>
        </div>
        <Seg label="Layout" value={mode} onChange={setMode} options={[["week", "Week"], ["day", "Day"]]} />
      </div>
      <div class="week-sum">
        <span class="label">Week of {fmtDate(wk)}</span>
        <Meter value={avail ? tot / avail : 0} tone={tot > avail * 1.1 ? "warn" : "good"} />
        <span class="mono">{hrs(tot)} of {hrs(avail)} h</span>
        {!canEdit && <span class="muted">View only</span>}
      </div>

      {mode === "week" ? (
        <section class="panel">
          <div class="scroll">
            <table class="ts">
              <thead><tr><th class="ts-first">Project · stage</th>
                {days.map((d, i) => <th class={cx(dIso[i] === todayIso() && "today", i > 4 && "wkend", dayNote(i) && "off")} title={dayNote(i)}>{d.toLocaleDateString("en-GB", { weekday: "short" })}<small>{d.getDate()}</small>{dayNote(i) && <em>{dayNote(i)}</em>}</th>)}
                <th>Total</th><th aria-label="Remove" /></tr></thead>
              <tbody>
                {rows.map(k => (
                  <tr>
                    <td class="ts-first">{rowSelect(k)}</td>
                    {days.map((_, i) => <td class={cx(i > 4 && "wkend")}>{cell(k, i)}</td>)}
                    <td class="rt mono">{hrs(days.reduce((a, _, i) => a + shown(k, i), 0))}</td>
                    <td>{canEdit && <RowRemove hasHours={entries.some(e => keyOf(e.project_id, e.phase_id) === k)} onRemove={() => removeRow(k)} />}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colspan="10" class="muted pad">No rows this week yet. Add the project stages you worked on.</td></tr>}
              </tbody>
              <tfoot><tr><td class="ts-first">Day total</td>{dayTot.map((v, i) => <td class={cx("mono", i > 4 && "wkend")}>{v ? hrs(v) : "–"}</td>)}<td class="mono">{hrs(tot)}</td><td /></tr></tfoot>
            </table>
          </div>
        </section>
      ) : (
        <section class="panel">
          <div class="day-tabs" role="tablist" aria-label="Day">
            {days.map((d, i) => <button type="button" role="tab" aria-selected={day === i} class={cx(dIso[i] === todayIso() && "today", dayNote(i) && "off")} onClick={() => setDay(i)}>
              <span>{d.toLocaleDateString("en-GB", { weekday: "short" })}</span><b>{d.getDate()}</b><small>{dayTot[i] ? hrs(dayTot[i]) : "–"}</small></button>)}
          </div>
          {dayNote(day) && <p class="note">{dayNote(day)}</p>}
          <ul class="day-rows">
            {rows.map(k => (
              <li>
                <div class="dr-l">{rowSelect(k)}</div>
                <div class="dr-r">{cell(k, day)}<span class="muted">h</span>{canEdit && <RowRemove hasHours={entries.some(e => keyOf(e.project_id, e.phase_id) === k)} onRemove={() => removeRow(k)} />}</div>
              </li>
            ))}
            {!rows.length && <li class="muted pad">No rows this week yet.</li>}
          </ul>
        </section>
      )}
      {canEdit && (
        <div class="toolbar">
          {addSelect}
          <Button kind="ghost" onClick={copyLast}>Copy rows from last week</Button>
        </div>
      )}
      <MyWeeks person={person} setWeek={w => { setWeek(w); setMode(narrow() ? "day" : "week"); }} />
    </>
  );
}

function RowRemove({ hasHours, onRemove }) {
  if (!hasHours) return <button type="button" class="icon-btn" aria-label="Remove row" onClick={onRemove}>×</button>;
  return <ConfirmButton kind="ghost danger" size="small" onConfirm={onRemove} confirmText="Delete hours?">×</ConfirmButton>;
}

/** last 8 weeks at a glance, so missing timesheets stand out */
function MyWeeks({ person, setWeek }) {
  const { data, X } = useStore();
  const mon = mondayOf(today());
  const weeks = [...Array(8)].map((_, i) => addDays(mon, -7 * (i + 1)));
  const perDay = num(person.capacity || 40) / 5;
  return (
    <section class="panel">
      <div class="panel-h"><h2>Previous weeks</h2></div>
      <ul class="weeks">
        {weeks.map(w => {
          const a = iso(w), b = iso(addDays(w, 6));
          const h = data.time_entries.filter(e => e.member_id === person.id && e.work_date >= a && e.work_date <= b).reduce((s, e) => s + num(e.hours), 0);
          const avail = Math.max(0, (X.workdays(a, iso(addDays(w, 4))) - X.leaveDaysIn(person.id, a, b)) * perDay);
          const low = avail > 0 && h < avail * 0.8;
          return <li><button type="button" class="week-btn" onClick={() => setWeek(w)}><span>{fmtDate(a)}</span><Meter value={avail ? h / avail : 0} tone={low ? "warn" : "good"} /><span class="mono">{hrs(h)} h</span>{low && <span class="chip warn">Incomplete</span>}</button></li>;
        })}
      </ul>
    </section>
  );
}
