import { useStore, isManager, S } from "../lib/store.js";
import { money, money2, moneyC, hrs, pct, num, iso, today, addDays, mondayOf, fmtDate, fmtDateShort, todayIso } from "../lib/format.js";
import { Stat, Panel, Burn, PhaseChip, Meter, Chip, Avatar, Dot, cx } from "../components/ui.jsx";
import { feeAlerts } from "./planning.jsx";
import { WhatsAppQueue } from "../components/waqueue.jsx";

function greet() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }

export function Dashboard() {
  useStore();
  if (!S.me) return null;
  return isManager() ? <ManagerHome /> : <StaffHome />;
}

function Todo({ items, empty }) {
  return items.length ? <ul class="list">{items.map(x => <li><a class="list-a todo" href={x.href}><i class={cx("sev", x.tone)} /><span><b>{x.t}</b><small>{x.s}</small></span><span class="go">›</span></a></li>)}</ul> : <p class="note">{empty}</p>;
}

function ManagerHome() {
  const { data, X } = useStore();
  const t = today(), ti = iso(t);
  const active = data.projects.filter(p => p.status === "active");
  const drafts = data.invoices.filter(v => v.status === "draft");
  const overdue = data.invoices.filter(v => X.inv[v.id].state.includes("overdue"));
  const outstanding = data.invoices.reduce((a, v) => a + X.inv[v.id].balance, 0);
  const dueNotInvoiced = active.reduce((a, p) => a + X.dueMilestones(p.id).filter(m => !m.invoice_id || X.msState(m) === "pending").reduce((u, m) => u + num(m.amount), 0), 0);
  const monthStart = ti.slice(0, 8) + "01";
  const receivedMonth = data.payments.filter(p => p.paid_on >= monthStart).reduce((a, p) => a + num(p.amount) + num(p.tds), 0);
  const late = [], board = { open: [], to_invoice: [], awaiting_payment: [], locked: [] };
  for (const p of active) {
    const s = X.projStats(p);
    if (s.current && s.currentFlow) {
      (board[s.currentFlow.state] || board.open).push({ p, f: s.current, fl: s.currentFlow });
      if (s.currentFlow.state === "open" && s.current.end_date && s.current.end_date < ti) late.push({ p, f: s.current });
    }
  }
  const accepted = data.quotations.filter(q => q.status === "accepted");
  const toConvert = data.quotations.filter(q => q.status === "confirmed" && !X.project[q.project_id]);
  const expiring = data.quotations.filter(q => q.status === "sent" && q.valid_until && q.valid_until <= iso(addDays(t, 5)));
  const crs = data.change_requests.filter(c => c.status === "requested");
  const waitingDesign = data.design_rounds.filter(r => r.status === "presented" && r.presented_on && r.presented_on <= iso(addDays(t, -5)));
  const leaveQ = data.leaves.filter(l => l.status === "pending"), expQ = data.expenses.filter(e => e.status === "submitted");
  const myLate = data.tasks.filter(x => x.assignee_id === S.me.id && x.status !== "done" && x.due_date && x.due_date < ti);
  const enqDue = data.enquiries.filter(e => ["new", "contacted", "meeting", "quoting"].includes(e.status) && e.next_follow_up && e.next_follow_up <= ti);
  const apDue = data.approvals.filter(a => ["preparing", "submitted", "query"].includes(a.status) && a.next_follow_up && a.next_follow_up <= ti);
  const apQuery = data.approvals.filter(a => a.status === "query" && !apDue.includes(a));
  const clientAsks = data.drawing_revisions.filter(r => r.client_status === "changes" && !data.drawing_revisions.some(r2 => r2.drawing_id === r.drawing_id && String(r2.rev_date) > String(r.rev_date)));
  const clientComments = data.drawing_comments.filter(c => c.author_kind === "client" && !c.resolved);
  const billsIn = data.contractor_bills.filter(b => ["received", "reviewing"].includes(b.status));
  const bidsDue = data.tenders.filter(t => t.status === "open" && t.due_on && t.due_on <= ti);
  const burn = feeAlerts(X, data);
  const todo = [
    ...drafts.map(v => ({ href: "#/invoices/" + v.id, tone: "accent", t: `Review and send ${v.number}`, s: `${X.client[v.client_id]?.name || ""} · ${money2(X.inv[v.id].total)} · ${(v.lines || []).map(l => l.description).join(", ")}` })),
    ...overdue.map(v => ({ href: "#/invoices/" + v.id, tone: "bad", t: `${v.number} is overdue: send a reminder`, s: `${X.client[v.client_id]?.name || ""} · ${money2(X.inv[v.id].balance)} due since ${fmtDateShort(v.due_date)}` })),
    ...accepted.map(q => ({ href: "#/quotations/" + q.id, tone: "good", t: `${q.title}: quotation accepted, issue the order confirmation`, s: `${X.client[q.client_id]?.name} · ${moneyC(q.total_fee)}` })),
    ...toConvert.map(q => ({ href: "#/quotations/" + q.id, tone: "good", t: `${q.title}: order confirmed, create the project`, s: `${q.oc_number} · ${X.client[q.client_id]?.name}` })),
    ...crs.map(c => ({ href: `#/projects/${c.project_id}?tab=revisions`, tone: "warn", t: `Change request ${c.number} needs a decision`, s: `${X.project[c.project_id]?.name}: ${c.title}` })),
    ...clientAsks.map(r => { const d = X.drawing[r.drawing_id]; return d && { href: `#/projects/${d.project_id}?tab=drawings`, tone: "warn", t: `Client asked for changes to ${d.number} ${r.rev}`, s: `${X.project[d.project_id]?.name} · ${d.title}` }; }).filter(Boolean),
    ...(clientComments.length ? [{ href: `#/projects/${X.drawing[clientComments[0].drawing_id]?.project_id}?tab=drawings`, tone: "accent", t: `${clientComments.length} client comment${clientComments.length > 1 ? "s" : ""} on drawings to answer`, s: clientComments.slice(0, 2).map(c => `${X.drawing[c.drawing_id]?.number}: ${c.text.slice(0, 50)}`).join(" · ") }] : []),
    ...apDue.map(a => ({ href: `#/projects/${a.project_id}?tab=approvals`, tone: "warn", t: `Follow up ${a.application} with ${a.authority}`, s: `${X.project[a.project_id]?.name}${a.reference_no ? " · " + a.reference_no : ""}` })),
    ...apQuery.map(a => ({ href: `#/projects/${a.project_id}?tab=approvals`, tone: "warn", t: `Reply to the query on ${a.application}`, s: `${X.project[a.project_id]?.name} · ${a.authority}` })),
    ...enqDue.map(e => ({ href: "#/enquiries", tone: "accent", t: `Follow up enquiry: ${e.name}`, s: [e.project_type, e.location, e.phone].filter(Boolean).join(" · ") })),
    ...billsIn.map(b => ({ href: `#/projects/${b.project_id}?tab=contracts`, tone: "accent", t: `Check and certify ${b.number} from ${data.partners.find(x => x.id === b.partner_id)?.firm || "contractor"}`, s: `${X.project[b.project_id]?.name} · ${money(b.claimed_to_date)} claimed to date` })),
    ...bidsDue.map(t => ({ href: `#/projects/${t.project_id}?tab=contracts`, tone: "accent", t: `Bids due for ${t.package}: compare and award`, s: `${X.project[t.project_id]?.name} · ${(t.bids || []).length} bids in` })),
    ...burn.slice(0, 4).map(({ p, f, st, burn: b }) => ({ href: "#/projects/" + p.id, tone: b > 1 ? "bad" : "warn", t: `${f.name} has used ${pct(b)} of its fee`, s: `${p.name} · ${pct(st.el)} of its schedule gone` })),
    ...late.map(({ p, f }) => ({ href: "#/projects/" + p.id, tone: "warn", t: `${f.name} is past its planned end`, s: `${p.name} · planned to finish ${fmtDateShort(f.end_date)}. Mark it complete when done.` })),
    ...expiring.map(q => ({ href: "#/quotations/" + q.id, tone: "accent", t: `Quotation ${q.number} ${q.valid_until < ti ? "has expired" : "expires " + fmtDateShort(q.valid_until)}`, s: `${q.title}. Follow up with the client.` })),
    ...waitingDesign.map(r => ({ href: `#/projects/${r.project_id}?tab=revisions`, tone: "accent", t: `Design options waiting for client: ${r.title}`, s: `${X.project[r.project_id]?.name} · presented ${fmtDateShort(r.presented_on)}` })),
    ...(leaveQ.length ? [{ href: "#/leave", tone: "warn", t: `${leaveQ.length} leave request${leaveQ.length > 1 ? "s" : ""} to approve`, s: leaveQ.map(l => X.member[l.member_id]?.name.split(" ")[0]).join(", ") }] : []),
    ...(expQ.length ? [{ href: "#/expenses", tone: "warn", t: `${expQ.length} expense claim${expQ.length > 1 ? "s" : ""} to approve`, s: money(expQ.reduce((a, e) => a + num(e.amount), 0)) }] : []),
    ...(myLate.length ? [{ href: "#/tasks", tone: "bad", t: `${myLate.length} of your tasks ${myLate.length > 1 ? "are" : "is"} overdue`, s: myLate.map(x => x.title).slice(0, 3).join(", ") }] : [])
  ];
  const col = (k, title) => (
    <div class="board-col">
      <div class="board-h"><PhaseChip state={k} /><span class="mono">{board[k].length}</span></div>
      {board[k].length ? board[k].map(({ p, f, fl }) => <a class="board-card" href={"#/projects/" + p.id}><span class="pn"><Dot color={p.color} /><b>{p.name}</b></span><small>{f.name}</small>{k === "locked" && <small class="neg">{fl.reason}</small>}</a>) : <p class="muted small">None</p>}
    </div>
  );
  return (
    <>
      <div class="hello"><h1>{greet()}, {S.me.name.split(" ")[0]}</h1><p class="muted">{t.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })} · {X.fy.label}</p></div>
      <div class="stats">
        <Stat label="Outstanding" value={moneyC(outstanding)} tone={overdue.length ? "neg" : ""} sub={overdue.length ? `${overdue.length} overdue` : "Nothing overdue"} />
        <Stat label="Ready to invoice" value={moneyC(dueNotInvoiced + drafts.reduce((a, v) => a + X.inv[v.id].sub, 0))} sub={`${drafts.length} draft${drafts.length === 1 ? "" : "s"} waiting`} />
        <Stat label="Received this month" value={moneyC(receivedMonth)} sub="Including TDS" />
        <Stat label="Active projects" value={active.length} sub={`${board.locked.length} waiting for payment`} />
      </div>
      <Panel title="Needs attention" flush><Todo items={todo} empty="You're all caught up." /></Panel>
      <WhatsAppQueue />
      <Panel title="Where each project stands">
        <div class="board">{col("open")}{col("to_invoice")}{col("awaiting_payment")}{col("locked")}</div>
      </Panel>
    </>
  );
}

function StaffHome() {
  const { data, X } = useStore();
  const me = S.me, t = today(), ti = iso(t), wk = iso(mondayOf(t));
  const u = X.utilization(me.id, wk, iso(addDays(mondayOf(t), 4)));
  const logged = data.time_entries.filter(e => e.member_id === me.id && e.work_date >= wk).reduce((a, e) => a + num(e.hours), 0);
  const tasks = data.tasks.filter(x => x.assignee_id === me.id && x.status !== "done").sort((a, b) => String(a.due_date || "9").localeCompare(String(b.due_date || "9")));
  const myProjects = [...new Set([...data.time_entries.filter(e => e.member_id === me.id && e.work_date >= iso(addDays(t, -28))).map(e => e.project_id), ...tasks.map(x => x.project_id)])].map(id => X.project[id]).filter(p => p && p.status === "active");
  const leaveBal = X.leaveBalance(me.id);
  const lastMon = iso(addDays(mondayOf(t), -7)), lastFri = iso(addDays(mondayOf(t), -3));
  const last = X.utilization(me.id, lastMon, lastFri);
  const lastLogged = data.time_entries.filter(e => e.member_id === me.id && e.work_date >= lastMon && e.work_date <= iso(addDays(mondayOf(t), -1))).reduce((a, e) => a + num(e.hours), 0);
  const booked = data.allocations.filter(a => a.member_id === me.id && a.week_start === wk);
  return (
    <>
      <div class="hello"><h1>{greet()}, {me.name.split(" ")[0]}</h1><p class="muted">{t.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p></div>
      <div class="stats">
        <Stat label="Logged this week" value={`${hrs(logged)} h`} sub={`of ${hrs(u.avail)} h`}><Meter value={u.avail ? logged / u.avail : 0} /></Stat>
        <Stat label="Open tasks" value={tasks.length} sub={`${tasks.filter(x => x.due_date && x.due_date < ti).length} overdue`} />
        {Object.entries(leaveBal).filter(([, v]) => v.allowed).slice(0, 2).map(([k, v]) => <Stat label={`${k} leave left`} value={hrs(v.allowed - v.taken)} sub={`of ${hrs(v.allowed)} days`} />)}
      </div>
      {last.avail > 0 && lastLogged < last.avail * 0.8 && <p class="callout warn">Last week's timesheet has <b>{hrs(lastLogged)} of {hrs(last.avail)} hours</b>. <a href={`#/time?week=${lastMon}`}>Fill it in now</a>; it keeps project fees and invoices accurate.</p>}
      {booked.length > 0 && <p class="small muted">Planned for you this week: {booked.map(a => `${X.project[a.project_id]?.name} ${hrs(a.hours)} h`).join(" · ")}</p>}
      <div class="row"><a class="btn primary" href="#/time">Log time</a><a class="btn" href="#/tasks">My tasks</a><a class="btn" href="#/leave">Request leave</a></div>
      <div class="two">
        <Panel title="My tasks" flush>
          {tasks.length ? <ul class="list">{tasks.slice(0, 10).map(x => <li class="list-row"><span><b>{x.title}</b><small>{X.project[x.project_id]?.name || "General"}{x.phase_id ? ` · ${X.phase[x.phase_id]?.name}` : ""}</small></span><span class={cx("mono small", x.due_date && x.due_date < ti && "neg")}>{x.due_date ? fmtDateShort(x.due_date) : ""}</span></li>)}</ul> : <p class="note">No open tasks.</p>}
        </Panel>
        <Panel title="My projects" flush>
          {myProjects.length ? <ul class="list">{myProjects.map(p => { const s = X.projStats(p); return <li><a class="list-a" href={"#/projects/" + p.id}><span class="pn"><Dot color={p.color} /><span><b>{p.name}</b><small>{s.current?.name || "All phases complete"}</small></span></span>{s.currentFlow && <PhaseChip state={s.currentFlow.state} />}</a></li>; })}</ul> : <p class="note">Projects you work on show up here.</p>}
        </Panel>
      </div>
    </>
  );
}
