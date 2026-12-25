import { useState, useRef, useEffect } from "preact/hooks";
import { useStore, isManager } from "../lib/store.js";
import { today, daysBetween, addDays, parseDate, fmtDate, fmtDateShort, pct, moneyC, clamp, iso } from "../lib/format.js";
import { PageHead, Seg, Check, Empty, colorVar, cx } from "../components/ui.jsx";

export function Timeline() {
  const { data, X } = useStore();
  const m = isManager();
  const [span, setSpan] = useState(12);
  const [off, setOff] = useState(0);
  const [all, setAll] = useState(false);
  const scroller = useRef();
  const t = today();
  const start = new Date(t.getFullYear(), t.getMonth() - 2 + off, 1);
  const end = new Date(start.getFullYear(), start.getMonth() + span, 1);
  const days = daysBetween(start, end);
  const DW = span <= 6 ? 6 : span <= 12 ? 3.4 : 2.3, LW = 160, W = Math.round(days * DW);
  const x = d => clamp(daysBetween(start, d), 0, days) * DW;
  const inRange = t >= start && t < end;

  useEffect(() => { const el = scroller.current; if (el && inRange) el.scrollLeft = Math.max(0, x(t) - 140); }, [span, off]);

  const projects = data.projects
    .filter(p => all || !["complete", "cancelled", "hold"].includes(p.status))
    .filter(p => (X.phasesOf[p.id] || []).some(f => f.start_date && f.end_date))
    .map(p => ({ p, s: X.projStats(p) }))
    .sort((a, b) => String(a.s.start || "").localeCompare(String(b.s.start || "")));

  const months = [];
  for (let i = 0; i < span; i++) {
    const a = new Date(start.getFullYear(), start.getMonth() + i, 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
    months.push({ l: x(a), w: x(b) - x(a), label: a.toLocaleDateString("en-GB", { month: "short" }) + (i === 0 || a.getMonth() === 0 ? " " + String(a.getFullYear()).slice(2) : "") });
  }
  // upcoming stage deadlines in the next 30 days
  const soon = data.phases.filter(f => f.end_date && f.end_date >= iso(t) && f.end_date <= iso(addDays(t, 30)) && X.project[f.project_id] && !["complete", "cancelled"].includes(X.project[f.project_id].status))
    .sort((a, b) => a.end_date.localeCompare(b.end_date));

  return (
    <>
      <PageHead title="Timeline" sub="Every project's stages across the year. The filled part of each bar is the share of that stage's fee already spent." />
      <div class="toolbar">
        <Seg label="Time span" value={span} onChange={setSpan} options={[[6, "6 months"], [12, "1 year"], [18, "18 months"]]} />
        <Seg label="Move" value={null} onChange={v => setOff(v === 0 ? 0 : off + v)} options={[[-3, "‹ Earlier"], [0, "Today"], [3, "Later ›"]]} />
        <Check id="tl-all" checked={all} onValue={setAll}>Show complete</Check>
      </div>
      <div class="legend">
        <span><i class="lg-bar" />Stage, filled by fee spent</span>
        <span><i class="lg-bar over" />Over fee</span>
        <span><i class="lg-bar locked" />Locked until paid</span><span><i class="lg-today" />Today</span>
      </div>
      {!projects.length ? <Empty title="Nothing to show">Add start and end dates to project stages and they appear here.</Empty> : (
        <div class="gantt" ref={scroller}>
          <div class="g-in" style={{ width: LW + W + "px" }}>
            {months.slice(1).map(mo => <div class="g-grid" style={{ left: LW + mo.l + "px" }} />)}
            <div class="g-head"><div class="g-lab label">Project</div><div class="g-track" style={{ width: W + "px", height: "34px" }}>{months.map(mo => <div class="g-month" style={{ left: mo.l + "px", width: mo.w + "px" }}>{mo.label}</div>)}</div></div>
            {projects.map(({ p }) => {
              const ph = (X.phasesOf[p.id] || []).filter(f => f.start_date && f.end_date).map(f => ({ f, s: parseDate(f.start_date), e: parseDate(f.end_date) })).sort((a, b) => a.s - b.s);
              const lanes = [];
              for (const o of ph) { let i = lanes.findIndex(le => le < o.s); if (i < 0) { i = lanes.length; lanes.push(o.e); } else lanes[i] = o.e; o.lane = i; }
              const h = Math.max(1, lanes.length) * 28 + 14;
              return (
                <div class="g-row">
                  <a class="g-lab" href={"#/projects/" + p.id}><b>{p.name}</b><small>{p.number}</small></a>
                  <div class="g-track" style={{ width: W + "px", height: h + "px" }}>
                    {ph.filter(o => o.e >= start && o.s < end).map(o => {
                      const st = X.phaseStats(o.f), l = x(o.s), w = Math.max(6, x(addDays(o.e, 1)) - l);
                      const fill = st.fee ? clamp(st.spent / st.fee, 0, 1) * 100 : 0;
                      const tip = `${o.f.name}: ${fmtDateShort(o.f.start_date)} – ${fmtDate(o.f.end_date)}. ${pct(st.fee ? st.spent / st.fee : null)} of ${m ? moneyC(st.fee) + " " : ""}fee spent.`;
                      return (
                        <a class={cx("g-bar", st.health === "bad" && "over", X.flow[o.f.id]?.state === "locked" && "locked", o.f.achieved_on && "done")} href={"#/projects/" + p.id} style={{ left: l + "px", width: w + "px", top: 7 + o.lane * 28 + "px", "--c": colorVar(p.color) }} title={tip} aria-label={`${p.name}, ${tip}`}>
                          <span class="g-fill" style={{ width: fill + "%" }} /><span class="g-txt">{o.f.name}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {inRange && <div class="g-today" style={{ left: LW + x(t) + "px" }}><span>Today</span></div>}
          </div>
        </div>
      )}
      {soon.length > 0 && (
        <section class="panel">
          <div class="panel-h"><h2>Stages ending in the next 30 days</h2></div>
          <ul class="list">
            {soon.map(f => { const p = X.project[f.project_id], st = X.phaseStats(f); return (
              <li><a href={"#/projects/" + p.id} class="list-a"><span><b>{f.name}</b><small>{p.name}</small></span><span class="mono nowrap">{fmtDateShort(f.end_date)}</span><span class="mono">{pct(st.fee ? st.spent / st.fee : null)} spent</span></a></li>); })}
          </ul>
        </section>
      )}
    </>
  );
}
