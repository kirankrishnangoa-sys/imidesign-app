import { useState } from "preact/hooks";
import { useStore, isManager, isAdmin, db, S } from "../lib/store.js";
import { fmtDate, fmtDateShort, todayIso, today, num, byName, hrs } from "../lib/format.js";
import { Button, Field, Input, Select, Textarea, Modal, Stat, Empty, PageHead, Panel, Table, Chip, ConfirmButton, Check, Seg, Avatar, cx } from "../components/ui.jsx";

const LS = { pending: ["Waiting for approval", "warn"], approved: ["Approved", "good"], rejected: ["Declined", "bad"] };
const days = n => `${hrs(n)} day${n === 1 ? "" : "s"}`;

export function Leave() {
  const { data, X } = useStore();
  const m = isManager(), a = isAdmin();
  const [req, setReq] = useState(null);
  const [view, setView] = useState("upcoming");
  const [hol, setHol] = useState(false);
  if (!S.me) return <Empty title="Your login isn't linked to a team member" />;
  const year = today().getFullYear();
  const bal = X.leaveBalance(S.me.id, year);
  const t = todayIso();
  const pending = data.leaves.filter(l => l.status === "pending").sort((x, y) => x.start_date.localeCompare(y.start_date));
  const list = data.leaves.filter(l =>
    view === "upcoming" ? l.end_date >= t && l.status !== "rejected" :
    view === "mine" ? l.member_id === S.me.id : l.end_date < t
  ).sort((x, y) => view === "past" ? y.start_date.localeCompare(x.start_date) : x.start_date.localeCompare(y.start_date));
  const hols = (data.holidays || []).slice().sort((x, y) => x.holiday_date.localeCompare(y.holiday_date));
  const nextHols = hols.filter(h => h.holiday_date >= t).slice(0, 6);

  const decide = (l, status) => db.update("leaves", l.id, { status }, status === "approved" ? "Leave approved" : "Leave declined");

  return (
    <>
      <PageHead title="Leave" actions={<Button kind="primary" onClick={() => setReq({})}>Request leave</Button>} />
      <div class="stats">
        {Object.entries(bal).filter(([k, v]) => v.allowed || v.taken || v.pending).map(([k, v]) => (
          <Stat label={`${k} leave ${year}`} value={v.allowed ? `${hrs(v.allowed - v.taken)} left` : `${hrs(v.taken)} taken`} sub={v.allowed ? `${hrs(v.taken)} of ${hrs(v.allowed)} used${v.pending ? `, ${hrs(v.pending)} pending` : ""}` : v.pending ? `${hrs(v.pending)} pending` : "No allowance"} />
        ))}
      </div>

      {m && pending.length > 0 && (
        <Panel title={`Waiting for your approval (${pending.length})`} flush>
          <ul class="list">
            {pending.map(l => (
              <li class="list-row">
                <div class="who"><Avatar name={X.member[l.member_id]?.name} /><span><b>{X.member[l.member_id]?.name}</b><br /><small>{l.leave_type} · {fmtDateShort(l.start_date)}{l.end_date !== l.start_date ? ` – ${fmtDate(l.end_date)}` : `, ${new Date(l.start_date).getFullYear()}`} · {days(X.leaveDays(l))}{l.reason ? ` · ${l.reason}` : ""}</small></span></div>
                <div class="row"><Button size="small" onClick={() => decide(l, "rejected")}>Decline</Button><Button size="small" kind="primary" onClick={() => decide(l, "approved")}>Approve</Button></div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div class="two">
        <Panel flush title="Leave" actions={<Seg label="Show" value={view} onChange={setView} options={[["upcoming", "Upcoming"], ["mine", "Mine"], ["past", "Past"]]} />}>
          {list.length ? (
            <Table>
              <thead><tr><th>Person</th><th>Dates</th><th>Type</th><th class="num">Days</th><th>Status</th><th /></tr></thead>
              <tbody>{list.map(l => {
                const own = l.member_id === S.me.id, canEdit = m || (own && l.status === "pending");
                return (
                  <tr>
                    <td>{X.member[l.member_id]?.name || "—"}</td>
                    <td class="nowrap">{fmtDateShort(l.start_date)}{l.end_date !== l.start_date && <> – {fmtDateShort(l.end_date)}</>}{l.half_day && <small> (half day)</small>}</td>
                    <td>{l.leave_type}{l.reason && <><br /><small>{l.reason}</small></>}</td>
                    <td class="num">{hrs(X.leaveDays(l))}</td>
                    <td><Chip tone={LS[l.status][1]}>{LS[l.status][0]}</Chip></td>
                    <td>{canEdit && <Button size="small" kind="ghost" onClick={() => setReq(l)}>Edit</Button>}</td>
                  </tr>);
              })}</tbody>
            </Table>
          ) : <p class="note">{view === "mine" ? "You haven't requested any leave yet." : "No leave here."}</p>}
        </Panel>
        <Panel flush title="Holidays" actions={a && <Button size="small" onClick={() => setHol(true)}>Manage</Button>}>
          {nextHols.length ? <ul class="list">{nextHols.map(h => <li class="list-row"><span><b>{h.name}</b></span><span class="mono nowrap">{fmtDate(h.holiday_date)}</span></li>)}</ul>
            : <p class="note">No upcoming holidays listed.{a && " Add your office holidays so they're left out of capacity and leave counts."}</p>}
        </Panel>
      </div>
      {req && <LeaveEditor leave={req.id ? req : null} onClose={() => setReq(null)} />}
      {hol && <Holidays onClose={() => setHol(false)} />}
    </>
  );
}

function LeaveEditor({ leave, onClose }) {
  const { data, X } = useStore();
  const m = isManager();
  const types = X.s.leave_types.map(t => t.name);
  const [f, setF] = useState(() => leave ? { ...leave } : { member_id: S.me.id, leave_type: types[0] || "Casual", start_date: todayIso(), end_date: todayIso(), half_day: false, reason: "", status: "pending" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "start_date" && n.end_date < v) n.end_date = v; if (k === "half_day" && v) n.end_date = n.start_date; return n; });
  const n = X.leaveDays(f);
  const save = async () => {
    setErr("");
    if (!f.start_date || !f.end_date) return setErr("Choose the dates.");
    if (f.end_date < f.start_date) return setErr("The end date is before the start date.");
    if (n === 0) return setErr("Those dates are all weekends or holidays.");
    const row = { member_id: f.member_id, leave_type: f.leave_type, start_date: f.start_date, end_date: f.half_day ? f.start_date : f.end_date, half_day: !!f.half_day, reason: f.reason || null, status: m && f.member_id !== S.me.id ? f.status : (leave ? f.status : "pending") };
    if (!m) row.status = "pending";
    const ok = leave ? await db.update("leaves", leave.id, row, "Saved") : await db.insert("leaves", row, m && row.status === "approved" ? "Leave added" : "Request sent for approval");
    if (ok) onClose();
  };
  return (
    <Modal title={leave ? "Edit leave" : "Request leave"} onClose={onClose} size="narrow"
      footer={<>{leave ? <ConfirmButton onConfirm={async () => { if (await db.remove("leaves", leave.id, "Leave removed")) onClose(); }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>{leave ? "Save" : m && f.member_id !== S.me.id ? "Add leave" : "Send request"}</Button></div></>}>
      <div class="fields">
        {m && <Field label="Person" id="lv-m" wide><Select id="lv-m" value={f.member_id} onValue={v => set("member_id", v)} options={data.members.filter(x => x.active !== false).sort(byName).map(x => [x.id, x.name])} /></Field>}
        <Field label="Type" id="lv-t"><Select id="lv-t" value={f.leave_type} onValue={v => set("leave_type", v)} options={types} /></Field>
        <div class="field end"><Check id="lv-h" checked={f.half_day} onValue={v => set("half_day", v)}>Half day</Check></div>
        <Field label={f.half_day ? "Date" : "From"} id="lv-s"><Input id="lv-s" type="date" value={f.start_date} onValue={v => set("start_date", v)} /></Field>
        {!f.half_day && <Field label="To" id="lv-e"><Input id="lv-e" type="date" min={f.start_date} value={f.end_date} onValue={v => set("end_date", v)} /></Field>}
        <Field label="Reason (optional)" id="lv-r" wide><Textarea id="lv-r" rows={2} value={f.reason} onValue={v => set("reason", v)} /></Field>
        {m && f.member_id !== S.me.id && <Field label="Status" id="lv-st"><Select id="lv-st" value={f.status} onValue={v => set("status", v)} options={[["pending", "Waiting for approval"], ["approved", "Approved"], ["rejected", "Declined"]]} /></Field>}
      </div>
      <p class="muted">{days(n)} of working time, not counting weekends and holidays.</p>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function Holidays({ onClose }) {
  const { data } = useStore();
  const [d, setD] = useState(""); const [n, setN] = useState("");
  const list = (data.holidays || []).slice().sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
  const add = async () => { if (!d || !n.trim()) return; if (await db.insert("holidays", { holiday_date: d, name: n.trim() }, "Holiday added")) { setD(""); setN(""); } };
  return (
    <Modal title="Office holidays" onClose={onClose} size="narrow" footer={<><span /><Button kind="primary" onClick={onClose}>Done</Button></>}>
      <div class="fields">
        <Field label="Date" id="ho-d"><Input id="ho-d" type="date" value={d} onValue={setD} /></Field>
        <Field label="Name" id="ho-n"><Input id="ho-n" value={n} onValue={setN} placeholder="Diwali" /></Field>
        <div class="field end"><Button onClick={add} disabled={!d || !n.trim()}>Add holiday</Button></div>
      </div>
      <ul class="list">{list.map(h => <li class="list-row"><span><b>{h.name}</b><br /><small>{fmtDate(h.holiday_date)}</small></span><ConfirmButton size="small" kind="ghost danger" onConfirm={() => db.remove("holidays", h.id, "Removed")}>Remove</ConfirmButton></li>)}</ul>
    </Modal>
  );
}
