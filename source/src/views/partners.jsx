// Consultants, contractors and vendors: the directory, who is appointed on each project, tenders and contractors' running bills.
import { useState, useRef } from "preact/hooks";
import { useStore, db, S, isClient, isManager, go, toast } from "../lib/store.js";
import { money, money2, moneyC, fmtDate, fmtDateShort, fmtDateDoc, todayIso, addDaysIso, num, round2, pct, byName, amountInWords } from "../lib/format.js";
import { nextLocal } from "../lib/calc.js";
import { log } from "../lib/workflow.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Check, Stat, Seg, Empty, cx } from "../components/ui.jsx";
import { DocSheet, Signature, Party } from "../components/doc.jsx";
import { EmailDialog } from "../components/email.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";

export const KINDS = { consultant: ["Consultant", "Consultants"], contractor: ["Contractor", "Contractors"], vendor: ["Vendor", "Vendors"] };
const DISCIPLINES = ["Architect", "Structural", "MEP", "Electrical", "Plumbing", "HVAC", "Landscape", "Interior", "Lighting", "Acoustic", "Fire", "Civil", "Surveyor", "Soil testing", "Quantity surveyor", "Flooring", "Fabrication", "Carpentry", "Other"];
export const TS = { draft: ["Draft", ""], open: ["Open for bids", "accent"], evaluating: ["Evaluating", "warn"], awarded: ["Awarded", "good"], cancelled: ["Cancelled", "bad"] };
export const BS = { received: ["Received", "accent"], reviewing: ["Checking", "warn"], certified: ["Certified", "good"], rejected: ["Returned", "bad"] };
const pname = p => p ? (p.firm || p.name) : "—";

/* ---------- directory ---------- */
export function Partners() {
  const { data } = useStore();
  const [kind, setKind] = useState("consultant");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState(null);
  const list = data.partners.filter(p => p.kind === kind && (!q || `${p.name} ${p.firm} ${p.discipline}`.toLowerCase().includes(q.toLowerCase()))).sort(byName);
  const on = id => data.project_partners.filter(x => x.partner_id === id).length;
  return (
    <>
      <PageHead title="Consultants & contractors" sub="People you work with on projects, their fees, tenders and bills." actions={isManager() && <Button kind="primary" onClick={() => setEdit({ kind })}>Add {KINDS[kind][0].toLowerCase()}</Button>} />
      <div class="toolbar"><Seg label="Kind" value={kind} onChange={setKind} options={Object.entries(KINDS).map(([k, [, pl]]) => [k, pl])} /><Input class="search" type="search" placeholder="Search" aria-label="Search" value={q} onValue={setQ} /></div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th>Name</th><th>Discipline</th><th>Phone</th><th class="num">Projects</th></tr></thead>
          <tbody>{list.map(p => <tr class={isManager() ? "click" : ""} onClick={isManager() ? () => setEdit(p) : undefined}><td><b>{p.firm || p.name}</b>{p.firm && <><br /><small>{p.name}</small></>}</td><td>{p.discipline || "—"}</td><td class="nowrap">{p.phone ? <a href={"tel:" + p.phone.replace(/\s/g, "")} onClick={e => e.stopPropagation()}>{p.phone}</a> : "—"}</td><td class="num">{on(p.id) || "—"}</td></tr>)}</tbody>
        </Table> : <p class="note">No {KINDS[kind][1].toLowerCase()} yet.</p>}
      </Panel>
      {edit && <PartnerEditor partner={edit.id ? edit : null} kind={edit.kind} onClose={() => setEdit(null)} />}
    </>
  );
}

function PartnerEditor({ partner, kind, onClose, onSaved }) {
  const [f, setF] = useState(() => partner ? { ...partner } : { kind: kind || "consultant", name: "", firm: "", discipline: kind === "contractor" ? "Civil" : "Structural", email: "", phone: "", address: "", gstin: "", pan: "", notes: "" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    if (!f.name.trim()) return setErr("Add a name.");
    const d = v => (String(v || "").trim() || null);
    const row = { kind: f.kind, name: f.name.trim(), firm: d(f.firm), discipline: d(f.discipline), email: d(f.email), phone: d(f.phone), address: d(f.address), gstin: d(f.gstin)?.toUpperCase() || null, pan: d(f.pan)?.toUpperCase() || null, notes: d(f.notes) };
    const r = partner ? await db.update("partners", partner.id, row, "Saved") : await db.insert("partners", row, `${KINDS[f.kind][0]} added`);
    if (r) { onSaved?.(r); onClose(); }
  };
  return (
    <Modal title={partner ? pname(partner) : `Add ${KINDS[f.kind][0].toLowerCase()}`} onClose={onClose}
      footer={<>{partner ? <ConfirmButton onConfirm={async () => { if (await db.remove("partners", partner.id, "Removed")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <datalist id="pt-disc">{DISCIPLINES.map(x => <option value={x} />)}</datalist>
      <div class="fields">
        <Field label="Kind" id="pt-k"><Select id="pt-k" value={f.kind} onValue={v => set("kind", v)} options={Object.entries(KINDS).map(([k, [l]]) => [k, l])} /></Field>
        <Field label="Discipline / trade" id="pt-d"><Input id="pt-d" list="pt-disc" value={f.discipline} onValue={v => set("discipline", v)} /></Field>
        <Field label="Contact person" id="pt-n"><Input id="pt-n" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Firm" id="pt-f"><Input id="pt-f" value={f.firm} onValue={v => set("firm", v)} /></Field>
        <Field label="Phone" id="pt-p"><Input id="pt-p" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <Field label="Email" id="pt-e"><Input id="pt-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="GSTIN" id="pt-g"><Input id="pt-g" class="mono" value={f.gstin} onValue={v => set("gstin", v)} /></Field>
        <Field label="PAN" id="pt-pa"><Input id="pt-pa" class="mono" value={f.pan} onValue={v => set("pan", v)} /></Field>
        <Field label="Address" id="pt-a" wide><Textarea id="pt-a" rows={2} value={f.address} onValue={v => set("address", v)} /></Field>
        <Field label="Notes" id="pt-no" wide><Textarea id="pt-no" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {partner && f.kind === "consultant" && <PartnerLink partner={partner} />}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

/* ---------- on a project: who is appointed, fees and payments ---------- */
export function ProjectPartners({ p }) {
  const { data, X } = useStore();
  const [edit, setEdit] = useState(null);
  const [pay, setPay] = useState(null);
  const rows = data.project_partners.filter(x => x.project_id === p.id).map(x => {
    const pt = data.partners.find(y => y.id === x.partner_id);
    const paid = data.partner_payments.filter(y => y.project_partner_id === x.id).reduce((a, y) => a + num(y.amount) + num(y.tds), 0);
    return { ...x, pt, paid };
  }).sort((a, b) => (a.pt?.kind || "").localeCompare(b.pt?.kind || "") || String(a.role).localeCompare(String(b.role)));
  const firmFees = rows.filter(r => r.paid_by === "firm");
  const owed = firmFees.reduce((a, r) => a + num(r.fee) - r.paid, 0);
  const fee = X.projStats(p).contract;
  return (
    <>
      <div class="toolbar"><Button kind="primary" onClick={() => setEdit({})}>Appoint consultant or contractor</Button></div>
      {firmFees.length > 0 && <div class="stats">
        <Stat label="Consultant fees we pay" value={moneyC(firmFees.reduce((a, r) => a + num(r.fee), 0))} sub={`${pct(fee ? firmFees.reduce((a, r) => a + num(r.fee), 0) / fee : null)} of our fee`} />
        <Stat label="Still to pay them" value={moneyC(owed)} sub={owed > 0 ? "Pay as stages are done" : "All paid"} />
      </div>}
      <Panel title="Appointed on this project" flush>
        {rows.length ? <Table>
          <thead><tr><th>Who</th><th>Role</th><th class="num">Fee / contract</th><th>Paid by</th><th class="num">Paid</th><th /></tr></thead>
          <tbody>{rows.map(r => <tr>
            <td><b>{pname(r.pt)}</b><br /><small>{KINDS[r.pt?.kind]?.[0]}{r.pt?.phone ? ` · ${r.pt.phone}` : ""}</small></td>
            <td>{r.role || "—"}{r.scope && <><br /><small>{r.scope}</small></>}</td>
            <td class="num">{money(r.fee)}</td>
            <td>{r.paid_by === "firm" ? "Us" : "Client direct"}</td>
            <td class="num">{r.paid_by === "firm" ? <>{money(r.paid)}{num(r.fee) - r.paid > 0 && <><br /><small class="neg">{money(num(r.fee) - r.paid)} due</small></>}</> : "—"}</td>
            <td class="nowrap"><div class="row">{r.paid_by === "firm" && <Button size="small" onClick={() => setPay(r)}>Payments</Button>}<Button size="small" kind="ghost" onClick={() => setEdit(r)}>Edit</Button></div></td>
          </tr>)}</tbody>
        </Table> : <p class="note">Record the structural, MEP and other consultants and the contractors on this project, with their fees.</p>}
      </Panel>
      {edit && <AppointEditor p={p} row={edit.id ? edit : null} onClose={() => setEdit(null)} />}
      {pay && <PartnerPayments row={pay} onClose={() => setPay(null)} />}
    </>
  );
}

function AppointEditor({ p, row, onClose }) {
  const { data } = useStore();
  const [f, setF] = useState(() => row ? { ...row } : { partner_id: "", role: "", scope: "", fee: "", paid_by: "firm" });
  const [add, setAdd] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => {
    const n = { ...o, [k]: v };
    if (k === "partner_id" && !o.role) { const pt = data.partners.find(x => x.id === v); if (pt) { n.role = pt.kind === "contractor" ? "Contractor" : `${pt.discipline || ""} consultant`.trim(); n.paid_by = pt.kind === "consultant" ? "firm" : "client"; } }
    return n;
  });
  const save = async () => {
    if (!f.partner_id) return setErr("Choose who you're appointing.");
    const r2 = { project_id: p.id, partner_id: f.partner_id, role: f.role || null, scope: f.scope || null, fee: num(f.fee), paid_by: f.paid_by };
    const r = row ? await db.update("project_partners", row.id, r2, "Saved") : await db.insert("project_partners", r2, "Appointed");
    if (r) onClose();
  };
  return (
    <Modal title={row ? "Edit appointment" : "Appoint consultant or contractor"} onClose={onClose}
      footer={<>{row ? <ConfirmButton onConfirm={async () => { if (await db.remove("project_partners", row.id, "Removed")) onClose(); }}>Remove</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Who" id="pa-w" wide><Select id="pa-w" value={f.partner_id} onValue={v => v === "__new" ? setAdd(true) : set("partner_id", v)} placeholder="Choose"
          options={[...Object.keys(KINDS).flatMap(k => data.partners.filter(x => x.kind === k).sort(byName).map(x => [x.id, `${pname(x)} · ${KINDS[k][0]}${x.discipline ? ", " + x.discipline : ""}`])), ["__new", "+ Add new…"]]} /></Field>
        <Field label="Role" id="pa-r"><Input id="pa-r" value={f.role} onValue={v => set("role", v)} placeholder="e.g. Structural consultant" /></Field>
        <Field label="Fee / contract value (₹)" id="pa-f"><NumInput id="pa-f" value={f.fee} onValue={v => set("fee", v)} /></Field>
        <Field label="Scope" id="pa-s" wide><Input id="pa-s" value={f.scope} onValue={v => set("scope", v)} /></Field>
        <Field label="Who pays them" id="pa-pb"><Select id="pa-pb" value={f.paid_by} onValue={v => set("paid_by", v)} options={[["firm", "We pay (from our fee)"], ["client", "Client pays directly"]]} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
      {add && <PartnerEditor kind="consultant" onSaved={r => set("partner_id", r.id)} onClose={() => setAdd(false)} />}
    </Modal>
  );
}

/** a private page for an architect or consultant showing the projects you share with them */
function PartnerLink({ partner }) {
  const { data, X } = useStore();
  const p = data.partners.find(x => x.id === partner.id) || partner;
  const n = data.project_partners.filter(x => x.partner_id === p.id).length;
  const link = p.portal_token ? `${(X.s.app_url || location.origin).replace(/\/$/, "")}/#/partner/${p.portal_token}` : "";
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, "0")).join("");
  const enable = () => db.update("partners", p.id, { portal_enabled: true, portal_token: p.portal_token || token() }, "Partner page turned on");
  const text = `Dear ${String(p.name || "").split(" ")[0]}, here is your project page with ${firmName()}: the stages, drawing register, drawings issued and site reports for our projects together, always up to date. ${link}`;
  return (
    <div class="pp-admin">
      <div class="sub-h"><h3>Partner page</h3>{p.portal_enabled ? <Chip tone="good">On</Chip> : <Chip>Off</Chip>}</div>
      <p class="small muted">A private link, no login needed, showing the {n} project{n === 1 ? "" : "s"} you share with {p.firm || p.name}: stages, drawing register, drawings issued and shared site reports. Fees, invoices and client details are never shown. Add them to a project's consultants to include it.</p>
      {p.portal_enabled ? <div class="row wrap">
        <Input class="mono grow" aria-label="Partner page link" value={link} readOnly onFocus={e => e.currentTarget.select()} />
        <Button size="small" onClick={() => { navigator.clipboard?.writeText(link); toast("Link copied"); }}>Copy link</Button>
        {p.phone && <WhatsAppButton size="small" phone={p.phone} text={text} label="Send on WhatsApp" />}
        <a class="btn small ghost" href={link} target="_blank" rel="noopener">Open</a>
        <Button size="small" kind="ghost" onClick={() => db.update("partners", p.id, { portal_enabled: false }, "Partner page turned off")}>Turn off</Button>
        <Button size="small" kind="ghost" onClick={() => db.update("partners", p.id, { portal_token: token() }, "New link made; the old one no longer works")}>New link</Button>
      </div> : <Button size="small" onClick={enable}>Turn on the partner page</Button>}
    </div>
  );
}

function PartnerPayments({ row, onClose }) {
  const { data } = useStore();
  const list = data.partner_payments.filter(x => x.project_partner_id === row.id).sort((a, b) => String(a.paid_on).localeCompare(String(b.paid_on)));
  const paid = list.reduce((a, x) => a + num(x.amount) + num(x.tds), 0);
  const [f, setF] = useState({ paid_on: todayIso(), gross: String(Math.max(0, num(row.fee) - paid) || ""), tds_pct: "10", reference: "" });
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const tds = round2(num(f.gross) * num(f.tds_pct) / 100);
  const add = async () => {
    if (!(num(f.gross) > 0)) return;
    if (await db.insert("partner_payments", { project_partner_id: row.id, paid_on: f.paid_on, amount: round2(num(f.gross) - tds), tds, reference: f.reference || null }, "Payment recorded")) setF(o => ({ ...o, gross: "", reference: "" }));
  };
  return (
    <Modal title={`Payments to ${pname(row.pt)}`} onClose={onClose} footer={<><span class="small muted">{money(paid)} of {money(row.fee)} paid</span><Button onClick={onClose}>Done</Button></>}>
      {list.length ? <div class="scroll"><table class="tbl compact"><thead><tr><th>Date</th><th class="num">Paid</th><th class="num">TDS</th><th>Reference</th><th /></tr></thead>
        <tbody>{list.map(x => <tr><td class="nowrap">{fmtDate(x.paid_on)}</td><td class="num">{money(x.amount)}</td><td class="num">{money(x.tds)}</td><td>{x.reference || "—"}</td><td><ConfirmButton size="small" kind="ghost" confirmText="Delete?" onConfirm={() => db.remove("partner_payments", x.id, "Deleted")}>×</ConfirmButton></td></tr>)}</tbody></table></div> : <p class="muted">No payments yet.</p>}
      <div class="sub-h"><h3>Record a payment</h3></div>
      <div class="fields">
        <Field label="Date" id="pp-d"><Input id="pp-d" type="date" value={f.paid_on} onValue={v => set("paid_on", v)} /></Field>
        <Field label="Bill amount (₹)" id="pp-g"><NumInput id="pp-g" value={f.gross} onValue={v => set("gross", v)} /></Field>
        <Field label="TDS %" id="pp-t" hint={`${money(tds)} deducted; pay ${money(num(f.gross) - tds)}`}><NumInput id="pp-t" value={f.tds_pct} onValue={v => set("tds_pct", v)} /></Field>
        <Field label="Reference" id="pp-r"><Input id="pp-r" value={f.reference} onValue={v => set("reference", v)} placeholder="UTR / cheque no." /></Field>
      </div>
      <Button kind="primary" onClick={add}>Record payment</Button>
    </Modal>
  );
}

/* ---------- tenders and contractors' bills ---------- */
export function ProjectContracts({ p }) {
  const { data, X } = useStore();
  const [tender, setTender] = useState(null);
  const [bill, setBill] = useState(null);
  const tenders = data.tenders.filter(t => t.project_id === p.id).sort((a, b) => String(b.issued_on || "").localeCompare(String(a.issued_on || "")));
  const bills = data.contractor_bills.filter(b => b.project_id === p.id).sort((a, b) => String(b.bill_date).localeCompare(String(a.bill_date)));
  const certified = bills.filter(b => b.status === "certified");
  return (
    <>
      <div class="toolbar"><Button kind="primary" onClick={() => setTender({})}>New tender</Button><Button onClick={() => setBill({})}>Record contractor's bill</Button></div>
      {tenders.map(t => <TenderCard t={t} onEdit={() => setTender(t)} />)}
      {!tenders.length && <Panel title="Tenders"><p class="muted">Invite bids for a work package, compare them side by side and award the contract.</p></Panel>}
      <Panel title="Contractors' running bills" flush actions={certified.length > 0 && <span class="small muted">{money(certified.reduce((a, b) => a + num(b.net_payable), 0))} certified so far</span>}>
        {bills.length ? <Table>
          <thead><tr><th>Bill</th><th>Contractor</th><th class="num">Claimed to date</th><th class="num">Certified to date</th><th class="num">Net payable</th><th>Status</th></tr></thead>
          <tbody>{bills.map(b => <tr class="click" onClick={() => setBill(b)}>
            <td class="mono nowrap"><b>{b.number}</b><br /><small>{fmtDateShort(b.bill_date)}</small></td>
            <td>{pname(data.partners.find(x => x.id === b.partner_id))}</td>
            <td class="num">{money(b.claimed_to_date)}</td>
            <td class="num">{b.status === "certified" ? money(b.certified_to_date) : "—"}</td>
            <td class="num">{b.status === "certified" ? <b>{money(b.net_payable)}</b> : "—"}</td>
            <td><Chip tone={BS[b.status][1]}>{BS[b.status][0]}</Chip>{b.status === "certified" && <><br /><a class="small" href={"#/doc/bill/" + b.id} onClick={e => e.stopPropagation()}>Certificate</a></>}</td>
          </tr>)}</tbody>
        </Table> : <p class="note">When a contractor submits a running bill, record it here, check the work on site, and issue a certificate for payment to the client.</p>}
      </Panel>
      {tender && <TenderEditor p={p} tender={tender.id ? tender : null} onClose={() => setTender(null)} />}
      {bill && <BillEditor p={p} bill={bill.id ? bill : null} onClose={() => setBill(null)} />}
    </>
  );
}

function TenderCard({ t, onEdit }) {
  const { data } = useStore();
  const bids = (t.bids || []).filter(b => num(b.amount) > 0).slice().sort((a, b) => num(a.amount) - num(b.amount));
  const low = bids[0];
  const award = async b => {
    const pt = data.partners.find(x => x.id === b.partner_id);
    const r = await db.update("tenders", t.id, { status: "awarded", awarded_partner_id: b.partner_id, awarded_amount: num(b.amount) }, `Awarded to ${pname(pt)}`);
    if (!r) return;
    const existing = data.project_partners.find(x => x.project_id === t.project_id && x.partner_id === b.partner_id && x.role === t.package);
    if (!existing) await db.insert("project_partners", { project_id: t.project_id, partner_id: b.partner_id, role: t.package, scope: "Awarded through tender", fee: num(b.amount), paid_by: "client" });
    const p = data.projects.find(x => x.id === t.project_id);
    log(t.project_id, p?.client_id, "tender", `${t.package} awarded to ${pname(pt)} for ${money(b.amount)}`);
  };
  return (
    <Panel title={t.package} actions={<><Chip tone={TS[t.status][1]}>{TS[t.status][0]}</Chip><Button size="small" kind="ghost" onClick={onEdit}>Edit</Button></>} flush>
      <div class="panel-b small muted">{[t.issued_on && `Issued ${fmtDate(t.issued_on)}`, t.due_on && `bids due ${fmtDate(t.due_on)}`, t.estimate && `our estimate ${money(t.estimate)}`].filter(Boolean).join(" · ")}</div>
      {bids.length ? <Table class="compact"><thead><tr><th>Bidder</th><th class="num">Amount</th><th class="num">vs estimate</th><th class="num">vs lowest</th><th /></tr></thead>
        <tbody>{bids.map(b => { const pt = data.partners.find(x => x.id === b.partner_id); const won = t.awarded_partner_id === b.partner_id; return (
          <tr class={cx(won && "won")}>
            <td><b>{pname(pt)}</b>{b === low && <Chip tone="good" plain>Lowest</Chip>}{won && <Chip tone="good">Awarded</Chip>}{b.note && <><br /><small>{b.note}</small></>}</td>
            <td class="num">{money(b.amount)}</td>
            <td class="num">{t.estimate ? <span class={cx(num(b.amount) > num(t.estimate) && "neg")}>{num(b.amount) >= num(t.estimate) ? "+" : ""}{pct((num(b.amount) - num(t.estimate)) / num(t.estimate), 1)}</span> : "—"}</td>
            <td class="num">{b === low ? "—" : "+" + pct((num(b.amount) - num(low.amount)) / num(low.amount), 1)}</td>
            <td>{t.status !== "awarded" && t.status !== "cancelled" && <ConfirmButton size="small" kind="" confirmText="Confirm award" onConfirm={() => award(b)}>Award</ConfirmButton>}</td>
          </tr>); })}</tbody></Table> : <p class="note">No bids yet. Add them as they come in.</p>}
    </Panel>
  );
}

function TenderEditor({ p, tender, onClose }) {
  const { data } = useStore();
  const [f, setF] = useState(() => tender ? { ...tender, bids: (tender.bids || []).map(b => ({ ...b })) } : { package: "", issued_on: todayIso(), due_on: addDaysIso(todayIso(), 14), status: "open", estimate: "", bids: [], notes: "" });
  const [add, setAdd] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const setB = (i, k, v) => setF(o => ({ ...o, bids: o.bids.map((b, j) => j === i ? { ...b, [k]: v } : b) }));
  const bidders = data.partners.filter(x => x.kind !== "consultant").sort(byName);
  const save = async () => {
    if (!f.package.trim()) return setErr("Name the work package, e.g. Civil & structural works.");
    const bids = f.bids.filter(b => b.partner_id).map(b => ({ partner_id: b.partner_id, amount: num(b.amount), note: b.note || "" }));
    const row = { project_id: p.id, package: f.package.trim(), issued_on: f.issued_on || null, due_on: f.due_on || null, status: f.status, estimate: f.estimate === "" ? null : num(f.estimate), bids, notes: f.notes || null,
      awarded_partner_id: f.status === "awarded" ? f.awarded_partner_id || null : null, awarded_amount: f.status === "awarded" ? f.awarded_amount || null : null };
    const r = tender ? await db.update("tenders", tender.id, row, "Tender saved") : await db.insert("tenders", row, "Tender created");
    if (r) onClose();
  };
  return (
    <Modal title={tender ? tender.package : "New tender"} onClose={onClose} size="wide"
      footer={<>{tender ? <ConfirmButton onConfirm={async () => { if (await db.remove("tenders", tender.id, "Deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Work package" id="tn-p" wide><Input id="tn-p" value={f.package} onValue={v => set("package", v)} placeholder="e.g. Civil & structural works" /></Field>
        <Field label="Issued on" id="tn-i"><Input id="tn-i" type="date" value={f.issued_on} onValue={v => set("issued_on", v)} /></Field>
        <Field label="Bids due" id="tn-d"><Input id="tn-d" type="date" value={f.due_on} onValue={v => set("due_on", v)} /></Field>
        <Field label="Our estimate (₹)" id="tn-e"><NumInput id="tn-e" value={f.estimate} onValue={v => set("estimate", v)} /></Field>
        <Field label="Status" id="tn-s"><Select id="tn-s" value={f.status} onValue={v => set("status", v)} options={Object.entries(TS).map(([k, [l]]) => [k, l])} /></Field>
        <Field label="Notes" id="tn-n" wide><Textarea id="tn-n" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      <div class="sub-h"><h3>Bids received</h3><div class="row"><Button size="small" kind="ghost" onClick={() => setAdd(true)}>+ New contractor</Button><Button size="small" onClick={() => setF(o => ({ ...o, bids: [...o.bids, { partner_id: "", amount: "", note: "" }] }))}>+ Bid</Button></div></div>
      {f.bids.map((b, i) => (
        <div class="bid-ed">
          <Select aria-label="Bidder" value={b.partner_id} onValue={v => setB(i, "partner_id", v)} placeholder="Bidder" options={bidders.map(x => [x.id, pname(x)])} />
          <NumInput aria-label="Amount" value={b.amount} onValue={v => setB(i, "amount", v)} placeholder="Amount ₹" />
          <Input aria-label="Note" value={b.note} onValue={v => setB(i, "note", v)} placeholder="Exclusions, validity…" />
          <button type="button" class="icon-btn" aria-label="Remove bid" onClick={() => setF(o => ({ ...o, bids: o.bids.filter((_, j) => j !== i) }))}>×</button>
        </div>
      ))}
      {!f.bids.length && <p class="muted small">No bids yet.</p>}
      {err && <p class="field-err">{err}</p>}
      {add && <PartnerEditor kind="contractor" onSaved={r => setF(o => ({ ...o, bids: [...o.bids, { partner_id: r.id, amount: "", note: "" }] }))} onClose={() => setAdd(false)} />}
    </Modal>
  );
}

/** previous certified value for this contractor on this project, before this bill */
function previousCertified(data, b) {
  return Math.max(0, ...data.contractor_bills.filter(x => x.project_id === b.project_id && x.partner_id === b.partner_id && x.id !== b.id && x.status === "certified" && String(x.bill_date) <= String(b.bill_date)).map(x => num(x.certified_to_date)));
}
export const billMath = (cert, prev, retPct, ded) => {
  const gross = round2(num(cert) - num(prev)), retention = round2(gross * num(retPct) / 100);
  return { gross, retention, net: round2(gross - retention - num(ded)) };
};

function BillEditor({ p, bill, onClose }) {
  const { data } = useStore();
  const contractors = data.project_partners.filter(x => x.project_id === p.id).map(x => data.partners.find(y => y.id === x.partner_id)).filter(x => x && x.kind !== "consultant");
  const choices = contractors.length ? [...new Map(contractors.map(x => [x.id, x])).values()] : data.partners.filter(x => x.kind === "contractor");
  const nextNo = pid => nextLocal("RA-", data.contractor_bills.filter(x => x.project_id === p.id && x.partner_id === pid).map(x => x.number));
  const [f, setF] = useState(() => bill ? { ...bill } : { partner_id: choices[0]?.id || "", tender_id: "", number: choices[0] ? nextNo(choices[0].id) : "RA-01", bill_date: todayIso(), period_to: todayIso(), claimed_to_date: "", certified_to_date: "", retention_pct: "5", deductions: "", status: "received", notes: "", shared_with_client: true });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "partner_id" && !bill) { n.number = nextNo(v); n.tender_id = data.tenders.find(t => t.project_id === p.id && t.awarded_partner_id === v)?.id || ""; } return n; });
  const prev = previousCertified(data, { ...f, project_id: p.id, id: bill?.id });
  const m = billMath(f.certified_to_date, prev, f.retention_pct, f.deductions);
  const save = async (certify) => {
    setErr("");
    if (!f.partner_id) return setErr("Choose the contractor.");
    if (!(num(f.claimed_to_date) > 0)) return setErr("Enter the value of work claimed to date (cumulative).");
    if (certify && !(num(f.certified_to_date) > 0)) return setErr("Enter the value you certify to date after checking on site.");
    if (certify && num(f.certified_to_date) < prev) return setErr(`Certified to date can't be less than what was certified before (${money(prev)}).`);
    const status = certify ? "certified" : f.status === "certified" ? "certified" : f.status;
    const row = { project_id: p.id, partner_id: f.partner_id, tender_id: f.tender_id || null, number: f.number.trim(), bill_date: f.bill_date, period_to: f.period_to || null, claimed_to_date: num(f.claimed_to_date), certified_to_date: num(f.certified_to_date),
      retention_pct: num(f.retention_pct), deductions: num(f.deductions), previous_certified: prev, net_payable: status === "certified" ? m.net : 0, status, certified_on: status === "certified" ? (f.certified_on || todayIso()) : null, notes: f.notes || null, shared_with_client: !!f.shared_with_client };
    const r = bill ? await db.update("contractor_bills", bill.id, row, certify ? "Bill certified" : "Bill saved") : await db.insert("contractor_bills", row, certify ? "Bill certified" : "Bill recorded");
    if (!r) return;
    if (certify) { log(p.id, p.client_id, "bill", `${row.number} of ${pname(data.partners.find(x => x.id === row.partner_id))} certified: ${money(row.net_payable)} payable`); onClose(); go("/doc/bill/" + r.id); }
    else onClose();
  };
  return (
    <Modal title={bill ? `${bill.number} · ${pname(data.partners.find(x => x.id === bill.partner_id))}` : "Record contractor's bill"} onClose={onClose} size="wide"
      footer={<>{bill ? <ConfirmButton onConfirm={async () => { if (await db.remove("contractor_bills", bill.id, "Deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button onClick={() => save(false)}>Save</Button>{f.status !== "certified" && <Button kind="primary" onClick={() => save(true)}>Certify</Button>}{bill?.status === "certified" && <a class="btn primary" href={"#/doc/bill/" + bill.id}>Certificate</a>}</div></>}>
      <div class="fields">
        <Field label="Contractor" id="cb-c"><Select id="cb-c" value={f.partner_id} onValue={v => set("partner_id", v)} placeholder="Choose" options={choices.map(x => [x.id, pname(x)])} /></Field>
        <Field label="Contract" id="cb-t"><Select id="cb-t" value={f.tender_id || ""} onValue={v => set("tender_id", v)} placeholder="—" options={data.tenders.filter(t => t.project_id === p.id).map(t => [t.id, t.package])} /></Field>
        <Field label="Bill no." id="cb-n"><Input id="cb-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Bill date" id="cb-d"><Input id="cb-d" type="date" value={f.bill_date} onValue={v => set("bill_date", v)} /></Field>
        <Field label="Work up to" id="cb-pt"><Input id="cb-pt" type="date" value={f.period_to} onValue={v => set("period_to", v)} /></Field>
        <Field label="Status" id="cb-s"><Select id="cb-s" value={f.status} onValue={v => set("status", v)} options={Object.entries(BS).map(([k, [l]]) => [k, l])} /></Field>
        <Field label="Claimed to date (₹)" id="cb-cl" hint="Cumulative, as per the contractor"><NumInput id="cb-cl" value={f.claimed_to_date} onValue={v => set("claimed_to_date", v)} /></Field>
        <Field label="Certified to date (₹)" id="cb-ce" hint="Cumulative, after site measurement"><NumInput id="cb-ce" value={f.certified_to_date} onValue={v => set("certified_to_date", v)} /></Field>
        <Field label="Retention %" id="cb-r"><NumInput id="cb-r" value={f.retention_pct} onValue={v => set("retention_pct", v)} /></Field>
        <Field label="Other deductions (₹)" id="cb-de" hint="Advance recovery, material issued, penalties"><NumInput id="cb-de" value={f.deductions} onValue={v => set("deductions", v)} /></Field>
        <Field label="Notes" id="cb-no" wide><Textarea id="cb-no" rows={2} value={f.notes} onValue={v => set("notes", v)} placeholder="Items covered, measurement notes" /></Field>
      </div>
      {num(f.certified_to_date) > 0 && <dl class="kv bill-sum">
        <dt>Certified to date</dt><dd>{money2(f.certified_to_date)}</dd>
        <dt>Less previously certified</dt><dd>{money2(prev)}</dd>
        <dt>This certificate</dt><dd>{money2(m.gross)}</dd>
        <dt>Less retention {num(f.retention_pct)}%</dt><dd>{money2(m.retention)}</dd>
        {num(f.deductions) > 0 && <><dt>Less deductions</dt><dd>{money2(f.deductions)}</dd></>}
        <dt><b>Net payable</b></dt><dd><b>{money2(m.net)}</b></dd>
      </dl>}
      <Check id="cb-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Show the certificate to the client in the portal once certified</Check>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

/** Certificate for Payment, sent to the client so they can pay the contractor */
export function BillDoc({ id }) {
  const { data, X } = useStore();
  const b = data.contractor_bills.find(x => x.id === id);
  const [email, setEmail] = useState(false);
  const ref = useRef();
  const client = isClient();
  if (!b) return <Empty title="Certificate not found" action={<a class="btn" href="#/">Home</a>} />;
  const p = X.project[b.project_id], s = X.s, c = X.client[p?.client_id], pt = data.partners.find(x => x.id === b.partner_id), t = data.tenders.find(x => x.id === b.tender_id);
  const m = billMath(b.certified_to_date, b.previous_certified, b.retention_pct, b.deductions);
  const contract = t?.awarded_amount || data.project_partners.find(x => x.project_id === b.project_id && x.partner_id === b.partner_id)?.fee;
  const back = client ? `#/p/${b.project_id}?tab=files` : `#/projects/${b.project_id}?tab=contracts`;
  const label = `${p?.number || ""} ${b.number} Certificate for payment`;
  if (b.status !== "certified") return <Empty title="Not certified yet" action={<a class="btn" href={back}>Back</a>}>Certify the bill first.</Empty>;
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={back}>← {p?.name}</a>
        <div class="row wrap">
          {!client && <><Button kind="primary" onClick={() => setEmail(true)}>Email to client</Button>
            <WhatsAppButton phone={clientPhone(p?.client_id)} text={`Dear ${c?.contact_person || c?.name || ""}, we have certified ${pname(pt)}'s running bill ${b.number} for ${p?.name}. Net payable to the contractor: ${money2(b.net_payable)}. Certificate: ${portalLink("/doc/bill/" + b.id)}\n\n${firmName()}`} />
            <Button kind="ghost" onClick={() => db.update("contractor_bills", b.id, { shared_with_client: !b.shared_with_client }, b.shared_with_client ? "Hidden from portal" : "Shown in portal")}>{b.shared_with_client ? "Hide from portal" : "Show in portal"}</Button></>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(label) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      <DocSheet s={s} docRef={ref} title="Certificate for Payment" meta={[["No.", `${p?.number || ""} ${b.number}`], ["Date", fmtDateDoc(b.certified_on || b.bill_date)], b.period_to && ["Work up to", fmtDateDoc(b.period_to)]]}>
        <section class="doc-parties"><Party label="To (employer)" client={c} /><div><h4>Contractor</h4><b>{pt?.firm || pt?.name}</b>{pt?.firm && pt?.name && <div>Attn: {pt.name}</div>}{pt?.gstin && <div>GSTIN <b class="mono">{pt.gstin}</b></div>}<h4 class="mt">Project</h4><b>{p?.name}</b>{p?.location && <div>{p.location}</div>}</div></section>
        <p class="doc-subject">We certify that the contractor has carried out work on <b>{t?.package || "the works"}</b> as measured and checked by us, and that the following amount is payable against running bill <b>{b.number}</b> dated {fmtDateDoc(b.bill_date)}.</p>
        <table class="doc-lines">
          <thead><tr><th>Particulars</th><th class="r">Amount (₹)</th></tr></thead>
          <tbody>
            {contract ? <tr><td>Contract value</td><td class="r">{money2(contract).replace("₹", "")}</td></tr> : null}
            <tr><td>Value of work claimed by the contractor to date</td><td class="r">{money2(b.claimed_to_date).replace("₹", "")}</td></tr>
            <tr><td><b>Value of work certified to date</b></td><td class="r"><b>{money2(b.certified_to_date).replace("₹", "")}</b></td></tr>
            <tr><td>Less: previously certified</td><td class="r">{money2(b.previous_certified).replace("₹", "")}</td></tr>
            <tr><td>Value of this certificate</td><td class="r">{money2(m.gross).replace("₹", "")}</td></tr>
            <tr><td>Less: retention at {num(b.retention_pct)}%</td><td class="r">{money2(m.retention).replace("₹", "")}</td></tr>
            {num(b.deductions) > 0 && <tr><td>Less: other deductions</td><td class="r">{money2(b.deductions).replace("₹", "")}</td></tr>}
            <tr class="tot"><td><b>Net amount payable to the contractor</b></td><td class="r"><b>{money2(b.net_payable).replace("₹", "")}</b></td></tr>
          </tbody>
        </table>
        <p class="doc-words"><b>{amountInWords(b.net_payable)}</b></p>
        {b.notes && <section class="doc-sec"><h3>Work covered</h3><p class="prewrap">{b.notes}</p></section>}
        <section class="doc-sec small muted"><p>Payment is to be made by the employer directly to the contractor, subject to statutory deductions (TDS under section 194C) as applicable. This certificate covers quantities and value only; it does not certify the quality of work hidden from view or relieve the contractor of obligations under the contract. Retention is released as per the contract.</p></section>
        <section class="doc-foot"><div /><Signature s={s} /></section>
      </DocSheet>
      {email && <EmailDialog clientId={p?.client_id} template="bill" kind="bill" refId={b.id} docRef={ref} filename={label}
        vars={{ client: c?.contact_person || c?.name, number: b.number, project: p?.name, contractor: pt?.firm || pt?.name, amount: money2(b.net_payable) }}
        onSent={async ({ to }) => { if (!b.shared_with_client) await db.update("contractor_bills", b.id, { shared_with_client: true }); log(p.id, p.client_id, "bill", `Certificate ${b.number} emailed to ${to}`); }} onClose={() => setEmail(false)} />}
    </>
  );
}
