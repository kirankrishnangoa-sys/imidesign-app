import { useState } from "preact/hooks";
import { useStore, isManager, db, S } from "../lib/store.js";
import { money, moneyC, fmtDate, fmtDateShort, todayIso, num, byName, byNumberDesc, downloadCsv } from "../lib/format.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Stat, Empty, PageHead, Panel, Table, Chip, ConfirmButton, Check, Seg, cx } from "../components/ui.jsx";

export const ES = { submitted: ["Submitted", "warn"], approved: ["Approved", "accent"], rejected: ["Declined", "bad"], reimbursed: ["Reimbursed", "good"] };

export function Expenses() {
  const { data, X } = useStore();
  const m = isManager();
  const [edit, setEdit] = useState(null);
  const [view, setView] = useState(m ? "review" : "mine");
  if (!S.me) return <Empty title="Your login isn't linked to a team member" />;
  const all = data.expenses.slice().sort((a, b) => b.spent_on.localeCompare(a.spent_on));
  const list = all.filter(e => view === "mine" ? e.member_id === S.me.id : view === "review" ? e.status === "submitted" : view === "pay" ? e.status === "approved" && e.reimbursable : true);
  const sum = f => all.filter(f).reduce((a, e) => a + num(e.amount), 0);
  const exportCsv = () => downloadCsv(`expenses-${todayIso()}.csv`, [["Date", "Person", "Project", "Category", "Description", "Amount", "Billable", "Reimbursable", "Status"],
    ...list.map(e => [e.spent_on, X.member[e.member_id]?.name || "", X.project[e.project_id]?.name || "", e.category, e.description || "", num(e.amount), e.billable ? "Yes" : "No", e.reimbursable ? "Yes" : "No", ES[e.status][0]])]);
  return (
    <>
      <PageHead title="Expenses" actions={<><Button kind="ghost" onClick={exportCsv}>Export CSV</Button><Button kind="primary" onClick={() => setEdit({})}>Add expense</Button></>} />
      <div class="stats">
        {m ? <>
          <Stat label="Waiting for approval" value={moneyC(sum(e => e.status === "submitted"))} sub={`${all.filter(e => e.status === "submitted").length} claims`} />
          <Stat label="To reimburse" value={moneyC(sum(e => e.status === "approved" && e.reimbursable))} sub="Approved, not yet paid back" />
          <Stat label="Billable, not invoiced" value={moneyC(sum(e => e.billable && !e.invoice_id && e.status !== "rejected"))} sub="Add these to the next invoice" />
          <Stat label="This financial year" value={moneyC(sum(e => e.spent_on >= X.fy.startIso && e.status !== "rejected"))} sub={X.fy.label} />
        </> : <>
          <Stat label="Waiting for approval" value={moneyC(sum(e => e.member_id === S.me.id && e.status === "submitted"))} />
          <Stat label="To be paid back to you" value={moneyC(sum(e => e.member_id === S.me.id && e.status === "approved" && e.reimbursable))} />
        </>}
      </div>
      <div class="toolbar">
        <Seg label="Show" value={view} onChange={setView} options={m ? [["review", "To approve"], ["pay", "To reimburse"], ["mine", "Mine"], ["all", "All"]] : [["mine", "Mine"]]} />
      </div>
      <Panel flush>
        {list.length ? (
          <Table>
            <thead><tr><th>Date</th><th>Description</th><th>Person</th><th>Project</th><th class="num">Amount</th><th>Status</th><th /></tr></thead>
            <tbody>{list.map(e => {
              const own = e.member_id === S.me.id, canEdit = m || (own && e.status === "submitted");
              return (
                <tr>
                  <td class="nowrap">{fmtDateShort(e.spent_on)}</td>
                  <td>{e.description || e.category}<br /><small>{e.category}{e.billable && " · billable to client"}{!e.reimbursable && " · paid by firm"}</small></td>
                  <td>{X.member[e.member_id]?.name || "—"}</td>
                  <td>{X.project[e.project_id]?.name || <span class="muted">Office</span>}</td>
                  <td class="num">{money(e.amount)}</td>
                  <td><Chip tone={ES[e.status][1]}>{ES[e.status][0]}</Chip>{e.invoice_id && <><br /><small>On invoice</small></>}</td>
                  <td class="nowrap">
                    {m && e.status === "submitted" && <span class="row nowrap"><Button size="small" onClick={() => db.update("expenses", e.id, { status: "rejected" }, "Declined")}>Decline</Button><Button size="small" kind="primary" onClick={() => db.update("expenses", e.id, { status: "approved" }, "Approved")}>Approve</Button></span>}
                    {m && e.status === "approved" && e.reimbursable && <Button size="small" onClick={() => db.update("expenses", e.id, { status: "reimbursed" }, "Marked as reimbursed")}>Mark paid back</Button>}
                    {canEdit && <Button size="small" kind="ghost" onClick={() => setEdit(e)}>Edit</Button>}
                  </td>
                </tr>);
            })}</tbody>
          </Table>
        ) : <p class="note">{view === "review" ? "Nothing waiting for approval." : view === "pay" ? "Nothing to reimburse." : "No expenses yet."}</p>}
      </Panel>
      {edit && <ExpenseEditor exp={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  );
}

function ExpenseEditor({ exp, onClose }) {
  const { data, X } = useStore();
  const m = isManager();
  const [f, setF] = useState(() => exp ? { ...exp } : { member_id: S.me.id, project_id: "", spent_on: todayIso(), category: X.s.expense_categories[0], description: "", amount: "", billable: false, reimbursable: true, status: "submitted" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    setErr("");
    if (!(num(f.amount) > 0)) return setErr("Enter the amount.");
    if (!f.spent_on) return setErr("Choose the date.");
    const row = { member_id: f.member_id || null, project_id: f.project_id || null, spent_on: f.spent_on, category: f.category, description: f.description || null, amount: num(f.amount), billable: !!f.billable && !!f.project_id, reimbursable: !!f.reimbursable, status: m ? f.status : "submitted" };
    const ok = exp ? await db.update("expenses", exp.id, row, "Saved") : await db.insert("expenses", row, m ? "Expense added" : "Sent for approval");
    if (ok) onClose();
  };
  return (
    <Modal title={exp ? "Edit expense" : "Add expense"} onClose={onClose} size="narrow"
      footer={<>{exp ? <ConfirmButton onConfirm={async () => { if (await db.remove("expenses", exp.id, "Deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>{exp ? "Save" : m ? "Add" : "Submit"}</Button></div></>}>
      <div class="fields">
        <Field label="Amount" id="ex-a"><NumInput id="ex-a" value={f.amount} onValue={v => set("amount", v)} /></Field>
        <Field label="Date" id="ex-d"><Input id="ex-d" type="date" value={f.spent_on} onValue={v => set("spent_on", v)} /></Field>
        <Field label="Category" id="ex-c"><Select id="ex-c" value={f.category} onValue={v => set("category", v)} options={X.s.expense_categories} /></Field>
        <Field label="Project" id="ex-p"><Select id="ex-p" value={f.project_id || ""} onValue={v => set("project_id", v)} placeholder="Office / no project" options={data.projects.slice().sort(byNumberDesc).filter(p => p.status !== "cancelled").map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
        <Field label="What was it for?" id="ex-desc" wide><Textarea id="ex-desc" rows={2} value={f.description} onValue={v => set("description", v)} placeholder="e.g. A1 plots for client meeting" /></Field>
        {m && <Field label="Person" id="ex-m"><Select id="ex-m" value={f.member_id || ""} onValue={v => set("member_id", v)} placeholder="Firm" options={data.members.filter(x => x.active !== false).sort(byName).map(x => [x.id, x.name])} /></Field>}
        {m && <Field label="Status" id="ex-st"><Select id="ex-st" value={f.status} onValue={v => set("status", v)} options={Object.entries(ES).map(([k, [l]]) => [k, l])} /></Field>}
        <div class="field wide stack-checks">
          <Check id="ex-r" checked={f.reimbursable} onValue={v => set("reimbursable", v)}>Paid personally, to be reimbursed</Check>
          <Check id="ex-b" checked={f.billable} onValue={v => set("billable", v)}>Bill this to the client{!f.project_id && " (choose a project first)"}</Check>
        </div>
      </div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
