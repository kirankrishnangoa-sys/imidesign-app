import { useState } from "preact/hooks";
import { useStore, isManager, isAdmin, db, S, api } from "../lib/store.js";
import { money, moneyC, hrs, pct, num, iso, today, addDays, mondayOf, byName, fmtDate, todayIso } from "../lib/format.js";
import { Button, Field, Input, NumInput, Select, Modal, Stat, Empty, PageHead, Panel, Table, Meter, Avatar, Chip, ConfirmButton, Check, cx } from "../components/ui.jsx";

const ROLES = [["admin", "Admin"], ["manager", "Manager"], ["staff", "Team member"]];
const ROLE_HELP = { admin: "Everything, including settings and rates", manager: "Projects, clients, proposals, invoices and approvals", staff: "Logs own time, expenses and leave; sees projects" };

export function Team() {
  const { data, X } = useStore();
  const m = isManager(), a = isAdmin();
  const [edit, setEdit] = useState(null);
  const [showOld, setShowOld] = useState(false);
  const t = today(), wk = iso(mondayOf(t)), from4 = iso(addDays(mondayOf(t), -21)), to = iso(addDays(mondayOf(t), 6));
  const ppl = data.members.filter(x => showOld || x.active !== false).sort(byName);
  const active = data.members.filter(x => x.active !== false);
  let cap = 0, logged = 0, avail = 0, value = 0;
  const rows = ppl.map(p => {
    const u4 = X.utilization(p.id, from4, todayIso() < to ? todayIso() : to), uw = X.utilization(p.id, wk, todayIso());
    if (p.active !== false) { cap += num(p.capacity || 40); logged += u4.logged; avail += u4.avail; value += u4.value; }
    return { p, u4, uw, away: X.onLeave(p.id, todayIso()) };
  });
  return (
    <>
      <PageHead title="Team" sub={a ? "Add people here, then share your app's address with them. They create an account with the same email." : undefined}
        actions={a && <Button kind="primary" onClick={() => setEdit({})}>Add team member</Button>} />
      <div class="stats">
        <Stat label="People" value={active.length} sub={`${hrs(cap)} h capacity a week`} />
        <Stat label="Utilization" value={pct(avail ? logged / avail : null)} sub="Last 4 weeks, after leave and holidays" />
        <Stat label="Away today" value={rows.filter(r => r.away && r.p.active !== false).length} sub={rows.filter(r => r.away).map(r => r.p.name.split(" ")[0]).join(", ") || "Everyone's in"} />
        {m && <Stat label="Billable value" value={moneyC(value)} sub="Last 4 weeks at bill rates" />}
      </div>
      <Panel flush title="People" actions={<label class="check"><input type="checkbox" checked={showOld} onChange={e => setShowOld(e.currentTarget.checked)} /> Show former</label>}>
        <Table>
          <thead><tr><th>Name</th><th>Role</th>{m && <th class="num">Bill rate</th>}{a && <th class="num">Cost rate</th>}<th class="num">Hours / wk</th><th class="num">This week</th><th class="w-burn">Utilization, 4 weeks</th><th class="num" /></tr></thead>
          <tbody>
            {rows.map(({ p, u4, uw, away }) => (
              <tr class={cx(a && "click", p.active === false && "dim")} onClick={a ? () => setEdit(p) : undefined}>
                <td><div class="who"><Avatar name={p.name} /><span><b>{p.name}</b>{p.id === S.me?.id && <span class="you">You</span>}<br /><small>{p.title || "—"}</small></span></div></td>
                <td>{ROLES.find(r => r[0] === p.role)?.[1]}{!p.user_id && <><br /><Chip plain>No login yet</Chip></>}{away && <><br /><Chip tone="warn">On leave</Chip></>}{p.active === false && <><br /><Chip plain>Former</Chip></>}</td>
                {m && <td class="num">{money(p.bill_rate)}</td>}
                {a && <td class="num">{money(X.cost[p.id] || 0)}</td>}
                <td class="num">{hrs(p.capacity)}</td>
                <td class="num">{hrs(uw.logged)}</td>
                <td class="w-burn"><Meter value={u4.util || 0} tone={(u4.util || 0) > 1 ? "warn" : "good"} /></td>
                <td class="num mono">{pct(u4.util)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>
      {a && <Panel title="How people join">
        <ol class="steps-list">
          <li>Add the person here with their work email and role.</li>
          <li>Send them your app's address: <code class="sel">{api.mode === "demo" ? "your subdomain" : location.origin}</code></li>
          <li>They choose <b>Create an account</b> with that same email. Their login links to this record automatically.</li>
        </ol>
      </Panel>}
      {edit && <MemberEditor member={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  );
}

function MemberEditor({ member, onClose }) {
  const { X, data } = useStore();
  const isNew = !member;
  const [f, setF] = useState(() => member ? { ...member, cost_rate: X.cost[member.id] ?? "" } : { name: "", email: "", role: "staff", title: "", phone: "", bill_rate: "", cost_rate: "", capacity: 40, joined: todayIso(), active: true });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const self = member?.id === S.me?.id;
  const admins = data.members.filter(x => x.role === "admin" && x.active !== false).length;
  const save = async () => {
    setErr("");
    if (!f.name.trim()) return setErr("Add a name.");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr("Add a valid email. They'll sign in with it.");
    if (self && f.role !== "admin" && admins <= 1) return setErr("You're the only admin. Make someone else admin first.");
    if (self && !f.active) return setErr("You can't mark yourself as former.");
    if (data.members.some(x => x.email === f.email.trim().toLowerCase() && x.id !== member?.id)) return setErr("Someone on the team already uses that email.");
    setBusy(true);
    const row = { name: f.name.trim(), email: f.email.trim().toLowerCase(), role: f.role, title: f.title || null, phone: f.phone || null, bill_rate: num(f.bill_rate), capacity: num(f.capacity) || 40, joined: f.joined || null, active: !!f.active };
    const r = isNew ? await db.insert("members", row, "Team member added") : await db.update("members", member.id, row, "Saved");
    if (r && String(f.cost_rate) !== String(X.cost[r.id] ?? "")) await db.setCost(r.id, num(f.cost_rate));
    setBusy(false);
    if (r) onClose();
  };
  return (
    <Modal title={isNew ? "Add team member" : "Edit team member"} onClose={onClose}
      footer={<>{!isNew && !self ? <ConfirmButton onConfirm={async () => { if (await db.remove("members", member.id, "Removed")) onClose(); }} confirmText="Tap again: deletes their time too">Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>{isNew ? "Add" : "Save"}</Button></div></>}>
      <div class="fields">
        <Field label="Name" id="me-n"><Input id="me-n" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Work email" id="me-e" hint="They sign in with this email"><Input id="me-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="Job title" id="me-t"><Input id="me-t" value={f.title} onValue={v => set("title", v)} placeholder="Project Architect" /></Field>
        <Field label="Phone" id="me-p"><Input id="me-p" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <Field label="Access" id="me-r" hint={ROLE_HELP[f.role]}><Select id="me-r" value={f.role} onValue={v => set("role", v)} options={ROLES} /></Field>
        <Field label="Joined" id="me-j"><Input id="me-j" type="date" value={f.joined} onValue={v => set("joined", v)} /></Field>
        <Field label="Bill rate per hour" id="me-b" hint="What an hour is worth to a client. Drives fee spent."><NumInput id="me-b" value={f.bill_rate} onValue={v => set("bill_rate", v)} /></Field>
        <Field label="Cost rate per hour" id="me-c" hint="Salary and overheads per hour. Only admins see this."><NumInput id="me-c" value={f.cost_rate} onValue={v => set("cost_rate", v)} /></Field>
        <Field label="Working hours per week" id="me-cap"><NumInput id="me-cap" value={f.capacity} onValue={v => set("capacity", v)} /></Field>
        {!isNew && <div class="field end"><Check id="me-act" checked={f.active} onValue={v => set("active", v)}>Current team member</Check></div>}
      </div>
      <p class="hint">Changing a bill rate also changes "fee spent" for hours already logged, because spent is hours × current rate.</p>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
