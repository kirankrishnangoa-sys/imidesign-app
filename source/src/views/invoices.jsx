import { useState, useMemo, useEffect, useRef } from "preact/hooks";
import { useStore, db, go, toast, S, isClient } from "../lib/store.js";
import { money, money2, moneyC, plain2, fmtDate, fmtDateDoc, fmtDateShort, todayIso, addDaysIso, num, round2, byNumberDesc, byName, stateName, INDIAN_STATES, amountInWords, downloadCsv, daysBetween } from "../lib/format.js";
import { invoiceTotals, nextNumber, nextInvoiceNumber, firmState, clientState } from "../lib/calc.js";
import { linesFor, afterPayment, openPhaseIds, log } from "../lib/workflow.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Stat, Empty, PageHead, Panel, Table, Chip, InvChip, ConfirmButton, Check, Seg, cx } from "../components/ui.jsx";
import { DocSheet, Party, Qr, Signature, upiLink } from "../components/doc.jsx";
import { EmailDialog } from "../components/email.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";

export function Invoices() {
  const { data, X, route } = useStore();
  const [f, setF] = useState("open");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const newFor = route.query.get("new");
  useEffect(() => { if (newFor !== null) { setEdit({ projectId: newFor || "" }); history.replaceState(null, "", "#/invoices"); } }, [newFor]);
  const fy = X.fy;
  const inv = data.invoices.map(v => ({ v, x: X.inv[v.id] }));
  const list = inv.filter(({ x }) => f === "all" || (f === "open" ? ["unpaid", "partial", "overdue", "partial-overdue"].includes(x.state) : f === "overdue" ? x.state.includes("overdue") : x.state === f))
    .filter(({ v }) => !q || `${v.number} ${X.client[v.client_id]?.name || ""} ${X.project[v.project_id]?.name || ""}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => String(b.v.issue_date).localeCompare(String(a.v.issue_date)) || byNumberDesc(a.v, b.v));
  const outstanding = inv.reduce((a, { x }) => a + x.balance, 0);
  const overdue = inv.filter(({ x }) => x.state.includes("overdue")).reduce((a, { x }) => a + x.balance, 0);
  const drafts = inv.filter(({ v }) => v.status === "draft");
  const fyPays = data.payments.filter(p => p.paid_on >= fy.startIso && p.paid_on <= fy.endIso);
  const exportCsv = () => downloadCsv(`invoices-${todayIso()}.csv`, [["Invoice no.", "Date", "Due", "Client", "Client GSTIN", "Place of supply", "Project", "Taxable value", "CGST", "SGST", "IGST", "Round off", "Total", "Received", "TDS", "Balance", "Status"],
    ...list.map(({ v, x }) => [v.number, v.issue_date, v.due_date || "", X.client[v.client_id]?.name || "", X.client[v.client_id]?.gstin || "", stateName(v.place_of_supply), X.project[v.project_id]?.name || "", x.taxable, x.cgst, x.sgst, x.igst, x.roundOff, x.total, x.received, x.tds, x.balance, v.status === "issued" ? x.state : v.status])]);
  return (
    <>
      <PageHead title="Invoices" actions={<><Button kind="ghost" onClick={exportCsv}>Export CSV</Button><Button kind="primary" onClick={() => setEdit({ projectId: "" })}>New invoice</Button></>} />
      <div class="stats">
        <Stat label="Drafts to review" value={drafts.length} sub={drafts.length ? moneyC(drafts.reduce((a, { x }) => a + x.total, 0)) + " ready to send" : "Nothing waiting"} />
        <Stat label="Outstanding" value={moneyC(outstanding)} sub={`${inv.filter(({ x }) => x.balance > 0).length} invoices awaiting payment`} />
        <Stat label="Overdue" value={moneyC(overdue)} tone={overdue ? "neg" : ""} sub={overdue ? "Send reminders" : "Nothing overdue"} />
        <Stat label={`Received, ${fy.label}`} value={moneyC(fyPays.reduce((a, p) => a + num(p.amount), 0))} sub={`Plus ${moneyC(fyPays.reduce((a, p) => a + num(p.tds), 0))} TDS`} />
      </div>
      <div class="toolbar">
        <Seg label="Show" value={f} onChange={setF} options={[["open", "Awaiting payment"], ["draft", "Drafts"], ["overdue", "Overdue"], ["paid", "Paid"], ["all", "All"]]} />
        <Input class="search" type="search" placeholder="Search invoices" aria-label="Search invoices" value={q} onValue={setQ} />
      </div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th>Invoice</th><th>Client · project</th><th>Date</th><th>Due</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead>
          <tbody>{list.map(({ v, x }) => (
            <tr class="click" onClick={() => go("/invoices/" + v.id)}>
              <td class="mono"><a href={"#/invoices/" + v.id}>{v.number}</a>{v.sent_at && <><br /><small>Emailed</small></>}</td>
              <td><b>{X.client[v.client_id]?.name || "—"}</b><br /><small>{X.project[v.project_id]?.name || ""}</small></td>
              <td class="nowrap">{fmtDate(v.issue_date)}</td><td class="nowrap">{v.due_date ? fmtDate(v.due_date) : "—"}</td>
              <td><InvChip state={x.state} /></td><td class="num">{money(x.total)}</td><td class="num">{x.balance > 0 ? <b>{money(x.balance)}</b> : "—"}</td>
            </tr>))}</tbody>
        </Table> : <p class="note">{data.invoices.length ? "No invoices here." : "No invoices yet. They're drafted automatically when a phase is completed, and you can create one any time."}</p>}
      </Panel>
      {edit && <InvoiceEditor projectId={edit.projectId} onClose={() => setEdit(null)} />}
    </>
  );
}

/* ---------- editor ---------- */
export function InvoiceEditor({ invoice, projectId, onClose }) {
  const { data, X } = useStore();
  const s = X.s;
  const isNew = !invoice;
  const [f, setF] = useState(() => {
    if (invoice) return { ...invoice };
    const p = X.project[projectId], c = X.client[p?.client_id];
    return { project_id: p?.id || "", client_id: p?.client_id || "", number: nextInvoiceNumber(s, data.invoices, todayIso()), issue_date: todayIso(), due_date: addDaysIso(todayIso(), num(s.payment_terms) || 15), place_of_supply: clientState(c) || firmState(s), tax_rate: s.tax_mode === "none" ? 0 : num(s.tax_rate), tax_mode: s.tax_mode === "none" ? "simple" : s.tax_mode, notes: s.invoice_notes || "" };
  });
  const [lines, setLines] = useState(() => (invoice?.lines || []).map(l => ({ ...l, amount: String(l.amount ?? "") })));
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [autoNo, setAutoNo] = useState(isNew);   // the number follows the invoice date until it is typed by hand
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const setL = (i, k, v) => setLines(a => a.map((x, j) => j === i ? { ...x, [k]: v } : x));
  // what could be added from the project
  const inUse = (k, id) => lines.some(l => l[k] === id);
  const ownOrFree = id => !id || id === invoice?.id || !X.invoice[id] || X.invoice[id].status === "cancelled";
  const msAll = (data.milestones || []).filter(m => m.project_id === f.project_id && ownOrFree(m.invoice_id));
  const msOrder = id => msAll.findIndex(m => m.id === id);
  const toggleMs = m => setLines(a => {
    const next = a.some(l => l.milestone_id === m.id) ? a.filter(l => l.milestone_id !== m.id) : [...a, ...linesFor([m], []).map(l => ({ ...l, amount: String(l.amount) }))];
    const ms = next.filter(l => l.milestone_id).sort((x, y) => msOrder(x.milestone_id) - msOrder(y.milestone_id));
    return [...ms, ...next.filter(l => !l.milestone_id)];   // milestones in project order, other lines after
  });
  const crChoices = (X.crsOf[f.project_id] || []).filter(c => c.chargeable && num(c.fee) > 0 && c.status !== "rejected" && ownOrFree(c.invoice_id) && !inUse("change_request_id", c.id));
  const exChoices = data.expenses.filter(e => e.project_id && e.project_id === f.project_id && e.billable && e.status !== "rejected" && ownOrFree(e.invoice_id) && !inUse("expense_id", e.id));
  const due = new Set(X.dueMilestones(f.project_id).map(m => m.id));
  const clean = lines.filter(l => String(l.description || "").trim() && num(l.amount) !== 0).map(l => ({ ...l, description: l.description.trim(), amount: round2(num(l.amount)), taxable: l.taxable !== false }));
  const tt = invoiceTotals({ ...f, lines: clean }, s);
  const pickProject = pid => { const p = X.project[pid], c = X.client[p?.client_id]; setF(o => ({ ...o, project_id: pid, client_id: p?.client_id || o.client_id, place_of_supply: c ? (clientState(c) || o.place_of_supply) : o.place_of_supply })); setLines([]); };
  const pickClient = cid => { const c = X.client[cid]; setF(o => ({ ...o, client_id: cid, place_of_supply: clientState(c) || o.place_of_supply })); };
  const addFrom = v => {
    if (!v) return;
    const [kind, id] = v.split(":");
    if (kind === "m") setLines(a => [...a, ...linesFor([X.milestone[id]], []).map(l => ({ ...l, amount: String(l.amount) }))]);
    if (kind === "c") setLines(a => [...a, ...linesFor([], [(X.crsOf[f.project_id] || []).find(c => c.id === id)]).map(l => ({ ...l, amount: String(l.amount) }))]);
    if (kind === "e") { const e = data.expenses.find(x => x.id === id); setLines(a => [...a, { expense_id: id, description: `Reimbursable: ${e.description || e.category}`, sac: s.sac, amount: String(e.amount), taxable: true }]); }
  };
  const save = async issue => {
    setErr("");
    if (!f.client_id) return setErr("Choose who the invoice is for.");
    if (!f.number.trim()) return setErr("Add an invoice number.");
    if (data.invoices.some(v => v.number === f.number.trim() && v.id !== invoice?.id)) return setErr(`Invoice number ${f.number} is already used.`);
    if (!clean.length) return setErr("Add at least one line with a description and amount.");
    setBusy(true);
    const row = { number: f.number.trim(), project_id: f.project_id || null, client_id: f.client_id, issue_date: f.issue_date, due_date: f.due_date || null, status: issue ? "issued" : (invoice?.status || "draft"), tax_rate: num(f.tax_rate), tax_mode: f.tax_mode || "gst", place_of_supply: f.place_of_supply || null, lines: clean, notes: f.notes || null };
    const id = await db.batch(async api => {
      const id = invoice ? (await api.update("invoices", invoice.id, row), invoice.id) : (await api.insert("invoices", row)).id;
      const link = async (table, key, rows) => {
        const want = new Set(clean.map(l => l[key]).filter(Boolean));
        for (const r of rows) {
          if (want.has(r.id) && r.invoice_id !== id) await api.update(table, r.id, { invoice_id: id });
          if (!want.has(r.id) && r.invoice_id === id) await api.update(table, r.id, { invoice_id: null });
        }
      };
      await link("milestones", "milestone_id", data.milestones);
      await link("change_requests", "change_request_id", data.change_requests);
      await link("expenses", "expense_id", data.expenses);
      return id;
    }, issue ? `Invoice ${row.number} issued` : "Invoice saved");
    setBusy(false);
    if (id) { if (isNew) log(row.project_id, row.client_id, "invoice", `Invoice ${row.number} created`); onClose(); go("/invoices/" + id); }
  };
  const projects = data.projects.filter(p => p.status !== "cancelled").sort(byNumberDesc);
  return (
    <Modal title={isNew ? "New invoice" : `Edit ${invoice.number}`} onClose={onClose} size="wide"
      footer={<><span class="mono tot-foot">Total {money2(tt.total)}</span><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={() => save(false)}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Project" id="iv-p"><Select id="iv-p" value={f.project_id || ""} onValue={pickProject} placeholder="No project" options={projects.map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
        <Field label="Bill to" id="iv-c"><Select id="iv-c" value={f.client_id || ""} onValue={pickClient} placeholder="Choose client" options={data.clients.slice().sort(byName).map(c => [c.id, c.name])} /></Field>
        <Field label="Invoice no." id="iv-n" hint={autoNo ? "Follows the invoice date's financial year" : ""}><Input id="iv-n" class="mono" value={f.number} onValue={v => { setAutoNo(false); set("number", v); }} /></Field>
        <Field label="Invoice date" id="iv-d"><Input id="iv-d" type="date" value={f.issue_date} onValue={v => setF(o => ({ ...o, issue_date: v, due_date: v ? addDaysIso(v, num(s.payment_terms) || 15) : o.due_date, number: autoNo && v ? nextInvoiceNumber(s, data.invoices, v, invoice?.id) : o.number }))} /></Field>
        <Field label="Due date" id="iv-due"><Input id="iv-due" type="date" value={f.due_date || ""} onValue={v => set("due_date", v)} /></Field>
        {f.tax_mode === "gst" && <Field label="Place of supply" id="iv-pos" hint={tt.intra ? "Same state: CGST + SGST" : "Other state: IGST"}><Select id="iv-pos" value={f.place_of_supply || ""} onValue={v => set("place_of_supply", v)} options={INDIAN_STATES.map(([c, n]) => [c, `${n} (${c})`])} /></Field>}
        <Field label={f.tax_mode === "gst" ? "GST rate %" : "Tax rate %"} id="iv-tr"><NumInput id="iv-tr" value={f.tax_rate} onValue={v => set("tax_rate", v)} /></Field>
      </div>
      {f.project_id && msAll.length > 0 && <div class="ms-pick">
        <div class="sub-h"><h3>Payment milestones</h3><span class="small muted">Tick every milestone this invoice should bill</span></div>
        {msAll.map(m => <label class="check"><input type="checkbox" checked={inUse("milestone_id", m.id)} onChange={() => toggleMs(m)} />
          <span>{X.phase[m.phase_id]?.name ? X.phase[m.phase_id].name + ": " : ""}{m.name} · <span class="mono">{money(m.amount)}</span>{due.has(m.id) ? <span class="chip warn sm">Due</span> : null}</span></label>)}
      </div>}
      <div class="sub-h"><h3>Lines</h3>
        {f.project_id && (crChoices.length + exChoices.length > 0) && <select class="input add-row" aria-label="Add from project" value="" onChange={e => { addFrom(e.currentTarget.value); e.currentTarget.value = ""; }}>
          <option value="">+ Add from project…</option>
          {crChoices.length > 0 && <optgroup label="Chargeable changes">{crChoices.map(c => <option value={"c:" + c.id}>{c.number}: {c.title} · {money(c.fee)}</option>)}</optgroup>}
          {exChoices.length > 0 && <optgroup label="Billable expenses">{exChoices.map(e => <option value={"e:" + e.id}>{e.description || e.category} · {money(e.amount)}</option>)}</optgroup>}
        </select>}
      </div>
      {lines.map((l, i) => (
        <div class="line-ed">
          <Field label={l.milestone_id ? "Milestone" : l.change_request_id ? "Change request" : l.expense_id ? "Expense" : "Description"} id={`ln-d${i}`}><Input id={`ln-d${i}`} value={l.description} onValue={v => setL(i, "description", v)} /></Field>
          <Field label="SAC" id={`ln-s${i}`}><Input id={`ln-s${i}`} class="mono" value={l.sac} onValue={v => setL(i, "sac", v)} /></Field>
          <Field label="Amount" id={`ln-a${i}`}><NumInput id={`ln-a${i}`} value={l.amount} onValue={v => setL(i, "amount", v)} /></Field>
          <div class="field end"><Check id={`ln-t${i}`} checked={l.taxable !== false} onValue={v => setL(i, "taxable", v)}>Taxable</Check></div>
          <button type="button" class="icon-btn" aria-label="Remove line" onClick={() => setLines(a => a.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <div><Button size="small" kind="ghost" onClick={() => setLines(a => [...a, { description: "", sac: s.sac, amount: "", taxable: true }])}>+ Custom line</Button></div>
      <Totals tt={tt} />
      <Field label="Note printed on the invoice" id="iv-notes"><Textarea id="iv-notes" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
      {cleared > 0 && <p class={cx("small", cleared > remaining + 1 ? "neg" : "muted")}>Clears <b>{money2(cleared)}</b> of the invoice: {money2(num(f.amount))} received{num(f.tds) > 0 ? ` + ${money2(num(f.tds))} TDS` : ""}.{Math.abs(cleared - remaining) <= 1 ? " Paid in full." : cleared < remaining ? ` ${money2(remaining - cleared)} still due.` : ""}
        {num(f.pct) > 0 && Math.abs(cleared - remaining) > 1 && <> <button type="button" class="link sm" onClick={fullLess}>Paid in full less TDS</button></>}</p>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function Totals({ tt, doc }) {
  return (
    <div class={cx("totals", doc && "doc-totals")}>
      {tt.taxable !== tt.sub && <><span>Non-taxable</span><span>{plain2(tt.sub - tt.taxable)}</span></>}
      <span>Taxable value</span><span>{plain2(tt.taxable)}</span>
      {tt.gst && tt.intra && <><span>CGST @ {tt.rate / 2}%</span><span>{plain2(tt.cgst)}</span><span>SGST @ {tt.rate / 2}%</span><span>{plain2(tt.sgst)}</span></>}
      {tt.gst && !tt.intra && <><span>IGST @ {tt.rate}%</span><span>{plain2(tt.igst)}</span></>}
      {!tt.gst && tt.tax > 0 && <><span>Tax @ {tt.rate}%</span><span>{plain2(tt.tax)}</span></>}
      {tt.roundOff !== 0 && <><span>Round off</span><span>{plain2(tt.roundOff)}</span></>}
      <span class="t">Total</span><span class="t">{money2(tt.total)}</span>
    </div>
  );
}

/* ---------- the invoice document ---------- */
export function waInvoiceText(v, x, c, p, s, late) {
  const who = c?.contact_person || c?.name || "";
  const lines = [late > 0 ? `Dear ${who}, a gentle reminder that invoice ${v.number}${p ? ` for ${p.name}` : ""} has ${money2(x.balance)} outstanding, due on ${fmtDate(v.due_date)}.` : `Dear ${who}, please find invoice ${v.number}${p ? ` for ${p.name}` : ""} for ${money2(x.balance)}${v.due_date ? `, due by ${fmtDate(v.due_date)}` : ""}.`];
  if (s.upi_id) lines.push(`UPI: ${s.upi_id}`);
  if (s.bank_account) lines.push(`Bank: ${s.bank_name}, A/c ${s.bank_account}, IFSC ${s.bank_ifsc}`);
  lines.push(`View or download the invoice: ${portalLink("/invoices/" + v.id)}`, "", `Thank you, ${firmName()}`);
  return lines.join("\n");
}

/** when the next automatic reminder goes, with a switch to pause it for this invoice */
export function reminderPlan(v, auto, sentStages, ti = todayIso()) {
  if (!v.due_date) return [];
  const plan = [];
  if (num(auto.before_days) > 0) plan.push(["before", addDaysIso(v.due_date, -num(auto.before_days)), `${num(auto.before_days)} days before due`]);
  if (auto.on_due) plan.push(["due", v.due_date, "on the due date"]);
  for (const n of (Array.isArray(auto.after_days) ? auto.after_days : [])) plan.push(["after" + n, addDaysIso(v.due_date, num(n)), `${n} days overdue`]);
  return plan.map(([stage, date, label]) => ({ stage, date, label, sent: sentStages.includes(stage), missed: date < ti && !sentStages.includes(stage) }));
}
function ReminderLine({ v }) {
  const { data, X } = useStore();
  const auto = X.s.automation;
  if (!auto.reminders) return null;
  const sent = (data.reminders_sent || []).filter(r => r.ref === v.id);
  const plan = reminderPlan(v, auto, sent.map(r => r.stage));
  const next = plan.find(p => !p.sent && p.date >= todayIso());
  return (
    <p class="no-print note-bar small">
      {v.reminders_paused ? <>Automatic reminders are <b>paused</b> for this invoice. </> : next ? <>Next automatic reminder: <b>{next.date === todayIso() ? "today, 9 am" : fmtDate(next.date)}</b> ({next.label}). </> : <>No more automatic reminders are scheduled. </>}
      {sent.length > 0 && <>Sent: {sent.map(r => plan.find(p => p.stage === r.stage)?.label || r.stage).join(", ")}. </>}
      <button type="button" class="link sm" onClick={() => db.update("invoices", v.id, { reminders_paused: !v.reminders_paused }, v.reminders_paused ? "Reminders on" : "Reminders paused")}>{v.reminders_paused ? "Turn reminders on" : "Pause reminders"}</button>
    </p>
  );
}

export function InvoiceDoc({ id }) {
  const { data, X } = useStore();
  const v = data.invoices.find(x => x.id === id);
  const client = isClient();
  const [edit, setEdit] = useState(false);
  const [pay, setPay] = useState(null);
  const [email, setEmail] = useState(null);
  const ref = useRef();
  if (!v) return <Empty title="Invoice not found" action={<a class="btn" href={client ? "#/" : "#/invoices"}>Back</a>} />;
  const s = X.s, x = X.inv[v.id], c = X.client[v.client_id], p = X.project[v.project_id];
  const pays = (X.paymentsOf[v.id] || []).slice().sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const title = x.gst && s.gstin ? "Tax Invoice" : "Invoice";
  const payAmt = v.status === "issued" ? x.balance : x.total;
  const upi = s.currency === "INR" && payAmt > 0 && v.status !== "cancelled" ? upiLink(s, payAmt, v.number) : "";
  const late = v.status === "issued" && x.balance > 0 && v.due_date ? daysBetween(v.due_date, todayIso()) : 0;
  const fname = `${v.number} ${c?.name || ""}`;
  const unlink = async api => { for (const t of ["milestones", "change_requests", "expenses"]) for (const r of data[t].filter(r => r.invoice_id === v.id)) await api.update(t, r.id, { invoice_id: null }); };
  const setStatus = async (status, msg) => {
    if (status === "cancelled") { const ok = await db.batch(async api => { await api.update("invoices", v.id, { status }); await unlink(api); return true; }, msg); if (ok) log(v.project_id, v.client_id, "invoice", `Invoice ${v.number} cancelled`); return; }
    const ok = await db.update("invoices", v.id, { status }, msg);
    if (ok && status === "issued") log(v.project_id, v.client_id, "invoice", `Invoice ${v.number} issued`);
  };
  const vars = { client: c?.contact_person || c?.name, number: v.number, project: p?.name || "our services", amount: money2(x.total), balance: money2(x.balance), due: v.due_date ? fmtDate(v.due_date) : "on receipt" };
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={client ? "#/" : "#/invoices"}>← {client ? "Home" : "Invoices"}</a>
        <div class="row wrap">
          <InvChip state={x.state} />
          {!client && <>
            {v.status === "draft" && <><Button onClick={() => setEdit(true)}>Edit</Button><Button kind="primary" onClick={() => setEmail("invoice")}>Issue and email</Button><Button kind="ghost" onClick={() => setStatus("issued", `Invoice ${v.number} issued`)}>Issue without email</Button></>}
            {v.status === "issued" && x.balance > 0 && <Button kind="primary" onClick={() => setPay({})}>Record payment</Button>}
            {v.status === "issued" && x.balance > 0 && <Button onClick={() => setEmail(late > 0 ? "reminder" : "invoice")}>{late > 0 ? "Send reminder" : v.sent_at ? "Email again" : "Email to client"}</Button>}
            {v.status === "issued" && x.balance > 0 && <WhatsAppButton phone={clientPhone(v.client_id)} text={waInvoiceText(v, x, c, p, s, late)} />}
            {v.status === "issued" && !pays.length && <Button kind="ghost" onClick={() => setStatus("draft", "Moved back to draft")}>Back to draft</Button>}
            {v.status === "issued" && <ConfirmButton kind="ghost danger" onConfirm={() => setStatus("cancelled", "Invoice cancelled")} confirmText="Tap again to cancel invoice">Cancel invoice</ConfirmButton>}
            {v.status === "cancelled" && <Button kind="ghost" onClick={() => setStatus("draft", "Restored as draft")}>Restore as draft</Button>}
            {v.status !== "issued" && <ConfirmButton kind="ghost danger" onConfirm={async () => { if (await db.batch(async api => { await unlink(api); await api.remove("invoices", v.id); return true; }, "Invoice deleted")) go("/invoices"); }}>Delete</ConfirmButton>}
          </>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(fname) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      {v.status === "issued" && x.balance > 0 && !client && <ReminderLine v={v} />}
      {v.status === "draft" && !client && <p class="no-print note-bar">This invoice is a draft. Check it, then <b>Issue and email</b> to send it to {c?.email || "the client (add their email on the client page)"} with the PDF attached.</p>}
      {v.status === "issued" && x.balance > 0 && <p class="no-print note-bar">{late > 0 ? <b class="neg">{late} days overdue. </b> : null}Balance due {money2(x.balance)}{x.settled > 0 ? ` after ${money2(x.settled)} received${x.tds ? " (incl. TDS)" : ""}` : ""}.{v.sent_at && !client ? ` Emailed ${fmtDateShort(v.sent_at.slice(0, 10))}${v.sent_to ? " to " + v.sent_to : ""}.` : ""}</p>}

      <DocSheet s={s} docRef={ref} title={title} stamp={v.status === "draft" ? ["Draft"] : v.status === "cancelled" ? ["Cancelled", "bad"] : x.state === "paid" ? ["Paid", "good"] : null}
        meta={[["Invoice no.", v.number], ["Date", fmtDateDoc(v.issue_date)], v.due_date && ["Due date", fmtDateDoc(v.due_date)]]}>
        <section class="doc-parties">
          <Party label="Bill to" client={c} />
          <div>
            {p && <><h4>Project</h4><b>{p.name}</b>{p.number && <div>Project no. {p.number}</div>}{p.location && <div>{p.location}</div>}</>}
            {x.gst && <div class="pos">Place of supply: <b>{stateName(v.place_of_supply)} ({v.place_of_supply})</b></div>}
          </div>
        </section>
        <table class="doc-lines">
          <thead><tr><th class="c">#</th><th>Description</th><th class="c">SAC</th><th class="num">Amount ({s.currency === "INR" ? "₹" : s.currency})</th></tr></thead>
          <tbody>{(v.lines || []).map((l, i) => <tr><td class="c">{i + 1}</td><td>{l.description}{l.taxable === false && <div class="muted small">Not taxable</div>}</td><td class="c mono">{l.sac || ""}</td><td class="num">{plain2(l.amount)}</td></tr>)}</tbody>
        </table>
        <div class="doc-sum">
          <div class="doc-words"><h4>Amount in words</h4><p>{amountInWords(x.total, s.currency)}</p>{x.gst && x.tax > 0 && <p class="muted small">Tax payable on reverse charge: No</p>}</div>
          <Totals tt={x} doc />
        </div>
        <section class="doc-foot">
          <div class="doc-bank">
            {(s.bank_account || s.upi_id) && <h4>Payment details</h4>}
            {s.bank_account && <dl class="kv"><dt>Account name</dt><dd>{s.bank_account_name || s.legal_name || s.name}</dd><dt>Bank</dt><dd>{[s.bank_name, s.bank_branch].filter(Boolean).join(", ")}</dd><dt>Account no.</dt><dd class="mono">{s.bank_account}</dd><dt>IFSC</dt><dd class="mono">{s.bank_ifsc}</dd>{s.upi_id && <><dt>UPI</dt><dd class="mono">{s.upi_id}</dd></>}</dl>}
            {(v.notes || s.invoice_terms) && <div class="doc-terms">{v.notes && <p>{v.notes}</p>}{s.invoice_terms && <p class="muted small prewrap">{s.invoice_terms}</p>}</div>}
          </div>
          <div class="doc-right">
            {upi && <div class="doc-upi"><Qr text={upi} label="UPI payment QR code" /><small>Scan to pay {money2(payAmt)} by UPI</small></div>}
            <Signature s={s} />
          </div>
        </section>
        <p class="doc-note">This is a computer-generated invoice.</p>
      </DocSheet>

      {v.status !== "draft" && (
        <Panel title="Payments" class="no-print" actions={!client && v.status === "issued" && x.balance > 0 && <Button size="small" onClick={() => setPay({})}>Record payment</Button>}>
          {pays.length ? <Table><thead><tr><th>Date</th><th>Mode</th><th>Reference</th><th class="num">Received</th><th class="num">TDS</th>{!client && <th />}</tr></thead><tbody>
            {pays.map(pm => <tr><td class="nowrap">{fmtDate(pm.paid_on)}</td><td>{pm.mode || "—"}</td><td>{pm.reference || "—"}</td><td class="num">{money2(pm.amount)}</td><td class="num">{num(pm.tds) ? money2(pm.tds) : "—"}</td>{!client && <td><Button size="small" kind="ghost" onClick={() => setPay(pm)}>Edit</Button></td>}</tr>)}
          </tbody><tfoot><tr><td colspan="3">Total settled</td><td class="num">{money2(x.received)}</td><td class="num">{money2(x.tds)}</td>{!client && <td />}</tr></tfoot></Table>
            : <p class="muted">No payments recorded yet.</p>}
        </Panel>
      )}
      {edit && <InvoiceEditor invoice={v} onClose={() => setEdit(false)} />}
      {pay && <PaymentEditor invoice={v} payment={pay.id ? pay : null} onClose={() => setPay(null)} />}
      {email && <EmailDialog clientId={v.client_id} template={email} kind={email} refId={v.id} docRef={ref} filename={fname} vars={vars}
        title={email === "reminder" ? "Send payment reminder" : "Email invoice"}
        rows={[["Invoice", v.number], ["Amount", money2(x.total)], ...(x.settled > 0 ? [["Balance due", money2(x.balance)]] : []), ["Due date", v.due_date ? fmtDate(v.due_date) : "On receipt"]]}
        button={["View invoice online", (s.app_url || location.origin) + "/#/invoices/" + v.id]}
        onSent={async ({ to }) => { await db.update("invoices", v.id, { status: v.status === "draft" ? "issued" : v.status, sent_at: new Date().toISOString(), sent_to: to }); log(v.project_id, v.client_id, "invoice", `${email === "reminder" ? "Reminder for" : "Invoice"} ${v.number} emailed to ${to}`); }}
        sendLabel={v.status === "draft" ? "Issue and send" : "Send"} onClose={() => setEmail(null)} />}
    </>
  );
}

function PaymentEditor({ invoice, payment, onClose }) {
  const { X } = useStore();
  const x = X.inv[invoice.id];
  const remaining = round2(x.balance + (payment ? num(payment.amount) + num(payment.tds) : 0));
  const share = x.total > 0 ? x.sub / x.total : 1;          // part of each rupee billed that is before GST
  const basisOf = () => { try { return localStorage.getItem("imi.tds_basis") || "gross"; } catch { return "gross"; } };
  const [f, setF] = useState(() => {
    if (payment) { const a = num(payment.amount), t = num(payment.tds); return { ...payment, amount: String(payment.amount), tds: String(payment.tds || ""), pct: t > 0 ? String(round2(t / (a + t) * 100)) : "", basis: "gross" }; }
    return { paid_on: todayIso(), amount: String(remaining), tds: "", pct: "", basis: basisOf(), mode: "NEFT", reference: "" };
  });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  // TDS from a percentage: the client pays the invoice less TDS, so what they sent is (100 − p)% of what it clears
  const tdsFor = (amount, pct, basis) => {
    const a = num(amount), p = num(pct);
    if (a <= 0 || p <= 0 || p >= 100) return "";
    const k = (basis === "net" ? share : 1) * p / 100;   // TDS as a share of the amount cleared
    return String(round2(a * k / (1 - k)));
  };
  const setAmount = v => setF(o => ({ ...o, amount: v, tds: o.pct ? tdsFor(v, o.pct, o.basis) : o.tds }));
  const setPct = v => setF(o => ({ ...o, pct: v, tds: tdsFor(o.amount, v, o.basis) }));
  const setBasis = v => { try { localStorage.setItem("imi.tds_basis", v); } catch {} setF(o => ({ ...o, basis: v, tds: o.pct ? tdsFor(o.amount, o.pct, v) : o.tds })); };
  const cleared = round2(num(f.amount) + num(f.tds));
  const fullLess = () => { const k = (f.basis === "net" ? share : 1) * num(f.pct) / 100, tds = round2(remaining * k); setF(o => ({ ...o, amount: String(round2(remaining - tds)), tds: String(tds) })); };
  const save = async () => {
    setErr("");
    const amt = num(f.amount), tds = num(f.tds);
    if (amt <= 0 && tds <= 0) return setErr("Enter the amount received.");
    if (amt + tds > remaining + 1) return setErr(`That clears ${money2(amt + tds)}, more than the ${money2(remaining)} due. Check the amount or the TDS %.`);
    const before = openPhaseIds(invoice.project_id);
    const row = { invoice_id: invoice.id, paid_on: f.paid_on, amount: amt, tds, mode: f.mode || null, reference: f.reference || null };
    const ok = payment ? await db.update("payments", payment.id, row, "Payment updated") : await db.insert("payments", row, amt + tds >= remaining - 0.5 ? "Paid in full" : "Payment recorded");
    if (ok) {
      if (!payment) log(invoice.project_id, invoice.client_id, "payment", `Payment of ${money2(amt)}${tds ? ` (+ ${money2(tds)} TDS)` : ""} received for ${invoice.number}`);
      onClose();
      await afterPayment(invoice.project_id, before);
    }
  };
  return (
    <Modal title={payment ? "Edit payment" : "Record payment"} onClose={onClose} size="narrow"
      footer={<>{payment ? <ConfirmButton onConfirm={async () => { if (await db.remove("payments", payment.id, "Payment removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <p class="muted">{invoice.number} · {money2(remaining)} due</p>
      <div class="fields">
        <Field label="Date received" id="pm-d"><Input id="pm-d" type="date" value={f.paid_on} onValue={v => set("paid_on", v)} /></Field>
        <Field label="Amount received in the bank" id="pm-a"><NumInput id="pm-a" value={f.amount} onValue={setAmount} /></Field>
        <Field label="TDS deducted by client, %" id="pm-p" hint="Usually 10% for professional fees (section 194J)"><NumInput id="pm-p" value={f.pct} placeholder="0" onValue={setPct} /></Field>
        <Field label="TDS calculated on" id="pm-b"><Select id="pm-b" value={f.basis} onValue={setBasis} options={[["gross", "Total incl. GST"], ["net", "Value before GST"]]} /></Field>
        <Field label="TDS amount" id="pm-t" hint={f.pct ? "Worked out from the %; you can change it" : "Or enter the amount directly"}><NumInput id="pm-t" value={f.tds} onValue={v => setF(o => ({ ...o, tds: v, pct: "" }))} /></Field>
        <Field label="Mode" id="pm-m"><Select id="pm-m" value={f.mode} onValue={v => set("mode", v)} options={["NEFT", "RTGS", "IMPS", "UPI", "Cheque", "Cash", "Other"]} /></Field>
        <Field label="Reference" id="pm-r" wide><Input id="pm-r" value={f.reference} onValue={v => set("reference", v)} placeholder="UTR or cheque number" /></Field>
      </div>
      {cleared > 0 && <p class={cx("small", cleared > remaining + 1 ? "neg" : "muted")}>Clears <b>{money2(cleared)}</b> of the invoice: {money2(num(f.amount))} received{num(f.tds) > 0 ? ` + ${money2(num(f.tds))} TDS` : ""}.{Math.abs(cleared - remaining) <= 1 ? " Paid in full." : cleared < remaining ? ` ${money2(remaining - cleared)} still due.` : ""}
        {num(f.pct) > 0 && Math.abs(cleared - remaining) > 1 && <> <button type="button" class="link sm" onClick={fullLess}>Paid in full less TDS</button></>}</p>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
