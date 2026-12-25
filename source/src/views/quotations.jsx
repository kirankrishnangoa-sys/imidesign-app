import { useState, useEffect, useRef } from "preact/hooks";
import { useStore, db, go, S, toast, isClient, api, loadData } from "../lib/store.js";
import { money, moneyC, fmtDate, fmtDateDoc, todayIso, addDaysIso, num, byNumberDesc, byName, pct, round2 } from "../lib/format.js";
import { nextNumber, PROJECT_TYPES, FEE_BASIS } from "../lib/calc.js";
import { issueOC, convertToProject, suggestProjectNumber, log } from "../lib/workflow.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, NumInput, Select, Textarea, Modal, Stat, Empty, PageHead, Panel, Table, Chip, ConfirmButton, Seg, cx, Check } from "../components/ui.jsx";
import { DocSheet, Party, Signature } from "../components/doc.jsx";
import { EmailDialog } from "../components/email.jsx";
import { ClientEditor } from "./clients.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";
import { MARINE_SERVICES, MARINE_EXCLUSIONS, MARINE_TERMS, MARINE_SUPERVISION, marineStages, marineScope } from "../lib/marine.js";
import { NewEpc, EpcSheet } from "./epcquote.jsx";

export const QS = { draft: ["Draft", ""], sent: ["Sent", "accent"], accepted: ["Accepted", "good"], declined: ["Declined", "bad"], confirmed: ["Order confirmed", "good"] };

export function Quotations() {
  const { data, X, route } = useStore();
  const [f, setF] = useState("open");
  const [edit, setEdit] = useState(null);
  const [epc, setEpc] = useState(null);
  const newFor = route.query.get("new");
  const fromEnq = route.query.get("enquiry");
  useEffect(() => { if (newFor !== null) { setEdit({ client_id: newFor || "", enquiry_id: fromEnq || null }); history.replaceState(null, "", "#/quotations"); } }, [newFor]);
  const list = data.quotations.filter(q => f === "all" || (f === "open" ? ["draft", "sent", "accepted"].includes(q.status) : q.status === f)).sort(byNumberDesc);
  const fy = X.fy, inFy = data.quotations.filter(q => q.issue_date >= fy.startIso);
  const won = inFy.filter(q => ["accepted", "confirmed"].includes(q.status)), decided = inFy.filter(q => ["accepted", "confirmed", "declined"].includes(q.status));
  const sent = data.quotations.filter(q => q.status === "sent"), accepted = data.quotations.filter(q => q.status === "accepted");
  return (
    <>
      <PageHead title="Quotations" sub="Quotation → client accepts → order confirmation → project." actions={<><Button kind="primary" onClick={() => setEdit({})}>New design quotation</Button><Button onClick={() => setEdit({ kind: "marine" })}>New marine quotation</Button><Button onClick={() => setEpc({})}>New EPC quotation</Button></>} />
      <div class="stats">
        <Stat label="With clients" value={moneyC(sent.reduce((a, q) => a + num(q.total_fee), 0))} sub={`${sent.length} sent, awaiting reply`} />
        <Stat label="Accepted, to confirm" value={accepted.length} sub={accepted.length ? "Issue the order confirmation" : "Nothing waiting"} />
        <Stat label={`Won, ${fy.label}`} value={moneyC(won.reduce((a, q) => a + num(q.total_fee), 0))} sub={`${won.length} quotations`} />
        <Stat label="Win rate" value={pct(decided.length ? won.length / decided.length : null)} sub={`${decided.length} decided this year`} />
      </div>
      <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["open", "Open"], ["confirmed", "Confirmed"], ["declined", "Declined"], ["all", "All"]]} /></div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th>No.</th><th>Quotation</th><th>Date</th><th>Valid until</th><th>Status</th><th class="num">Fee</th></tr></thead>
          <tbody>{list.map(q => (
            <tr class="click" onClick={() => go("/quotations/" + q.id)}>
              <td class="mono"><a href={"#/quotations/" + q.id}>{q.number}</a>{q.revision ? <small> R{q.revision}</small> : null}</td>
              <td><b>{q.title}</b>{q.kind === "epc" && <Chip plain>EPC</Chip>}{q.kind === "marine" && <Chip plain>Marine</Chip>}<br /><small>{X.client[q.client_id]?.name || "—"}</small></td>
              <td class="nowrap">{fmtDate(q.issue_date)}</td>
              <td class={cx("nowrap", q.status === "sent" && q.valid_until && q.valid_until < todayIso() && "neg")}>{q.valid_until ? fmtDate(q.valid_until) : "—"}</td>
              <td><Chip tone={QS[q.status][1]}>{QS[q.status][0]}</Chip>{q.project_id && <><br /><small>Project created</small></>}</td>
              <td class="num">{q.kind === "epc" && q.epc?.mode === "rate" ? "Unit rates" : money(q.total_fee)}</td>
            </tr>))}</tbody>
        </Table> : <p class="note">{data.quotations.length ? "No quotations here." : "No quotations yet. Start one for a client and send it from here."}</p>}
      </Panel>
      {edit && <QuotationEditor quote={edit.id ? edit : null} seed={edit} onClose={() => setEdit(null)} />}
      {epc && <NewEpc seed={epc} onClose={() => setEpc(null)} />}
    </>
  );
}

function QuotationEditor({ quote, seed, onClose }) {
  const { data, X } = useStore();
  const s = X.s;
  const enq = seed?.enquiry_id ? data.enquiries.find(e => e.id === seed.enquiry_id) : null;
  const marine = (quote?.kind || seed?.kind) === "marine";
  const MDEF = ["desk", "survey", "route", "burial", "landfall", "install"];
  const [f, setF] = useState(() => quote ? { ...quote, stages: (quote.stages || []).map(x => ({ ...x })), ...(marine ? { marine_services: quote.epc?.services || [] } : {}) } : marine ? {
    number: nextNumber(s.quotation_prefix, data.quotations.map(p => p.number), X.fy.short), revision: 0, client_id: seed?.client_id || "", kind: "marine", marine_services: MDEF,
    title: enq ? ["Submarine cable", enq.location].filter(Boolean).join(", ") : "", location: enq?.location || "", project_type: "Marine & port", built_up_area: "", area_unit: "sq ft",
    issue_date: todayIso(), valid_until: addDaysIso(todayIso(), num(s.quotation_validity) || 30), status: "draft",
    fee_basis: "lump", project_cost: "", fee_percent: "", total_fee: "",
    stages: marineStages(MDEF, 1), scope: (enq?.brief ? enq.brief + "\n\n" : "") + marineScope(MDEF), exclusions: MARINE_EXCLUSIONS, terms: MARINE_TERMS
  } : {
    number: nextNumber(s.quotation_prefix, data.quotations.map(p => p.number), X.fy.short), revision: 0, client_id: seed?.client_id || "",
    title: enq ? [enq.project_type, enq.location].filter(Boolean).join(", ") : "", location: enq?.location || "", project_type: enq?.project_type || "", built_up_area: enq?.area ? String(num(String(enq.area).replace(/[^\d.]/g, "")) || "") : "", area_unit: "sq ft",
    issue_date: todayIso(), valid_until: addDaysIso(todayIso(), num(s.quotation_validity) || 30), status: "draft",
    fee_basis: "lump", project_cost: "", fee_percent: "", total_fee: "",
    stages: s.stage_template.map(t => ({ ...t })), scope: enq?.brief || "", exclusions: "", terms: s.quotation_terms
  });
  const [err, setErr] = useState(""); const [addClient, setAddClient] = useState(false); const [feeCalc, setFeeCalc] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const total = f.fee_basis === "percent" ? round2(num(f.project_cost) * num(f.fee_percent) / 100) : num(f.total_fee);
  const pctSum = f.stages.reduce((a, x) => a + num(x.pct), 0);
  const setSt = (i, k, v) => setF(o => ({ ...o, stages: o.stages.map((x, j) => j === i ? { ...x, [k]: v } : x) }));
  const save = async (asRevision) => {
    setErr("");
    if (!f.title.trim()) return setErr("Give the quotation a title, usually the project name.");
    if (!f.client_id) return setErr("Choose the client.");
    if (!(total > 0)) return setErr(f.fee_basis === "percent" ? "Enter the estimated project cost and fee %." : "Enter the total fee.");
    if (Math.round(pctSum * 100) !== 10000) return setErr(`The payment schedule adds up to ${pctSum}%. It needs to total 100%.`);
    if (!f.stages.some(x => x.kind !== "advance")) return setErr("Add at least one work stage.");
    const row = { ...(marine ? { kind: "marine", epc: { services: f.marine_services || [] } } : {}), number: f.number.trim(), revision: asRevision ? num(f.revision) + 1 : num(f.revision), client_id: f.client_id, title: f.title.trim(), location: f.location || null, project_type: f.project_type || null, built_up_area: f.built_up_area === "" ? null : num(f.built_up_area), area_unit: f.area_unit,
      issue_date: asRevision ? todayIso() : f.issue_date, valid_until: f.valid_until || null, status: asRevision ? "draft" : f.status, fee_basis: f.fee_basis,
      project_cost: f.fee_basis === "percent" ? num(f.project_cost) : null, fee_percent: f.fee_basis === "percent" ? num(f.fee_percent) : null, total_fee: total,
      stages: f.stages.filter(x => String(x.name).trim()).map(x => ({ name: String(x.name).trim(), kind: x.kind === "advance" ? "advance" : "stage", pct: num(x.pct), weeks: x.kind === "advance" ? 0 : num(x.weeks), revisions: x.kind === "advance" ? 0 : num(x.revisions), deliverables: x.deliverables || "" })),
      scope: f.scope || null, exclusions: f.exclusions || null, terms: f.terms || null };
    const r = quote ? await db.update("quotations", quote.id, row, asRevision ? `Saved as revision R${row.revision}` : "Quotation saved") : await db.insert("quotations", row, "Quotation created");
    if (r && enq) await db.update("enquiries", enq.id, { status: "quoting", quotation_id: r.id, client_id: r.client_id, log: [...(enq.log || []), { at: todayIso(), by: S.me?.name || "", text: `Quotation ${r.number} prepared` }] });
    if (r) { if (!quote) log(null, r.client_id, "quotation", `Quotation ${r.number} created`); onClose(); go("/quotations/" + r.id); }
  };
  const isSent = quote && quote.status !== "draft";
  return (
    <Modal title={quote ? `Edit ${quote.number}` : marine ? "New marine quotation" : "New quotation"} onClose={onClose} size="wide"
      footer={<>{quote && quote.status === "draft" ? <ConfirmButton onConfirm={async () => { if (await db.remove("quotations", quote.id, "Quotation deleted")) { onClose(); go("/quotations"); } }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button>{isSent ? <Button kind="primary" onClick={() => save(true)}>Save as revision R{num(f.revision) + 1}</Button> : <Button kind="primary" onClick={() => save(false)}>Save</Button>}</div></>}>
      {isSent && <p class="callout">This quotation has been sent. Saving creates revision R{num(f.revision) + 1} as a new draft, which you can then send again.</p>}
      <div class="fields">
        <Field label="Project title" id="qt-t" wide><Input id="qt-t" value={f.title} onValue={v => set("title", v)} placeholder="e.g. Courtyard House, Aldona" /></Field>
        <Field label="Client" id="qt-c"><Select id="qt-c" value={f.client_id || ""} onValue={v => v === "__new" ? setAddClient(true) : set("client_id", v)} placeholder="Choose client" options={[...data.clients.slice().sort(byName).map(c => [c.id, c.name]), ["__new", "+ New client…"]]} /></Field>
        <Field label="Site location" id="qt-l"><Input id="qt-l" value={f.location} onValue={v => set("location", v)} /></Field>
        <Field label="Project type" id="qt-pt"><Input id="qt-pt" value={f.project_type} onValue={v => set("project_type", v)} list="ptypes" placeholder="Commercial, Industrial, Plotting…" /></Field>
        <datalist id="ptypes">{PROJECT_TYPES.map(x => <option value={x} />)}</datalist>
        <Field label="Built-up area" id="qt-ba"><div class="input-group"><NumInput id="qt-ba" value={f.built_up_area} onValue={v => set("built_up_area", v)} /><Select aria-label="Area unit" value={f.area_unit} onValue={v => set("area_unit", v)} options={["sq ft", "sq m"]} /></div></Field>
        <Field label="Quotation no." id="qt-n"><Input id="qt-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Date" id="qt-d"><Input id="qt-d" type="date" value={f.issue_date} onValue={v => set("issue_date", v)} /></Field>
        <Field label="Valid until" id="qt-v"><Input id="qt-v" type="date" value={f.valid_until || ""} onValue={v => set("valid_until", v)} /></Field>
      </div>
      {marine && <div class="mr-svc">
        <div class="sub-h"><h3>Marine services</h3><span class="small muted">Ticking a service adds its stage and scope; edit both freely below</span></div>
        <div class="mr-svc-grid">{MARINE_SERVICES.map(sv => { const on = (f.marine_services || []).includes(sv.id); return (
          <Check id={"ms-" + sv.id} checked={on} onValue={v => setF(o => { const ids = v ? [...(o.marine_services || []), sv.id] : (o.marine_services || []).filter(x => x !== sv.id);
            const keep = MARINE_SERVICES.filter(x => ids.includes(x.id)).map(x => x.id);
            return { ...o, marine_services: keep, stages: marineStages(keep, num(s.revisions_included) || 1), scope: marineScope(keep) }; })}>{sv.name}</Check>); })}</div>
        <p class="hint">{MARINE_SUPERVISION} The day rate goes in the terms.</p>
      </div>}
      <div class="sub-h"><h3>Fee</h3><Button size="small" onClick={() => setFeeCalc(true)}>Fee calculator</Button><Seg label="Fee basis" value={f.fee_basis} onChange={v => set("fee_basis", v)} options={[["lump", "Lump sum"], ["percent", "% of project cost"]]} /></div>
      <div class="fields">
        {f.fee_basis === "percent" ? <>
          <Field label="Estimated project cost" id="qt-pc"><NumInput id="qt-pc" value={f.project_cost} onValue={v => set("project_cost", v)} /></Field>
          <Field label="Fee %" id="qt-fp"><NumInput id="qt-fp" value={f.fee_percent} onValue={v => set("fee_percent", v)} /></Field>
          <div class="field end"><span class="label">Total fee</span><b class="mono big">{money(total)}</b></div>
        </> : <Field label="Total fee (before GST)" id="qt-tf"><NumInput id="qt-tf" value={f.total_fee} onValue={v => set("total_fee", v)} /></Field>}
      </div>
      <div class="sub-h"><h3>Payment schedule and stages</h3><span class={cx("mono", Math.round(pctSum * 100) !== 10000 && "neg")}>{pctSum}% of 100%</span></div>
      <p class="hint">{marine ? "Each stage's share is set from its weeks of work; change the percentages to suit. " : ""}An advance is billed on order confirmation; work on the first stage starts once it is paid. Each stage is billed on completion, and the next stage opens once that invoice is paid.</p>
      <div class="q-stages">
        {f.stages.map((x, i) => (
          <div class={cx("q-stage", x.kind === "advance" && "adv")}>
            <Field label={x.kind === "advance" ? "Advance" : `Stage ${f.stages.slice(0, i + 1).filter(y => y.kind !== "advance").length}`} id={`qs-n${i}`}><Input id={`qs-n${i}`} value={x.name} onValue={v => setSt(i, "name", v)} /></Field>
            <Field label="% of fee" id={`qs-p${i}`}><NumInput id={`qs-p${i}`} value={x.pct} onValue={v => setSt(i, "pct", v)} /></Field>
            <div class="field"><span class="label">Amount</span><span class="mono amt">{money(total * num(x.pct) / 100)}</span></div>
            {x.kind !== "advance" && <Field label="Weeks" id={`qs-w${i}`}><NumInput id={`qs-w${i}`} value={x.weeks} onValue={v => setSt(i, "weeks", v)} /></Field>}
            {x.kind !== "advance" && <Field label="Revisions included" id={`qs-r${i}`}><NumInput id={`qs-r${i}`} value={x.revisions} onValue={v => setSt(i, "revisions", v)} /></Field>}
            {x.kind !== "advance" && <Field label="Deliverables" id={`qs-dl${i}`} wide><Input id={`qs-dl${i}`} value={x.deliverables} onValue={v => setSt(i, "deliverables", v)} /></Field>}
            <button type="button" class="icon-btn q-x" aria-label="Remove" onClick={() => setF(o => ({ ...o, stages: o.stages.filter((_, j) => j !== i) }))}>×</button>
          </div>
        ))}
      </div>
      <div class="row">
        <Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, stages: [...o.stages, { name: "", kind: "stage", pct: 0, weeks: 4, revisions: num(s.revisions_included), deliverables: "" }] }))}>+ Add stage</Button>
        {!f.stages.some(x => x.kind === "advance") && <Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, stages: [{ name: "Advance on order confirmation", kind: "advance", pct: 10, weeks: 0, revisions: 0 }, ...o.stages] }))}>+ Add advance</Button>}
      </div>
      <div class="fields">
        <Field label="Scope of services" id="qt-s" wide><Textarea id="qt-s" rows={4} value={f.scope} onValue={v => set("scope", v)} placeholder="What you will design and deliver" /></Field>
        <Field label="Not included" id="qt-x" wide><Textarea id="qt-x" rows={2} value={f.exclusions} onValue={v => set("exclusions", v)} /></Field>
        <Field label="Terms" id="qt-tm" wide><Textarea id="qt-tm" rows={6} value={f.terms} onValue={v => set("terms", v)} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
      {feeCalc && <FeeCalc f={f} onUse={patch => setF(o => ({ ...o, ...patch }))} onClose={() => setFeeCalc(false)} />}
      {addClient && <ClientEditor onClose={() => setAddClient(false)} onSaved={c => set("client_id", c.id)} />}
    </Modal>
  );
}

/* ---------- the quotation and order confirmation documents ---------- */
export function QuotationDoc({ id }) {
  const { data, X, route } = useStore();
  const q = data.quotations.find(x => x.id === id);
  const client = isClient();
  const [view, setView] = useState(route.query.get("view") === "oc" ? "oc" : "quote");
  const [edit, setEdit] = useState(false);
  const [email, setEmail] = useState(null);
  const [oc, setOc] = useState(false);
  const [convert, setConvert] = useState(false);
  const [respond, setRespond] = useState(null);
  const ref = useRef();
  if (!q) return <Empty title="Quotation not found" action={<a class="btn" href={client ? "#/" : "#/quotations"}>Back</a>} />;
  const s = X.s, c = X.client[q.client_id];
  const status = (st, msg) => db.update("quotations", q.id, { status: st, ...(st === "sent" ? { sent_at: new Date().toISOString() } : {}) }, msg);
  const isOC = view === "oc" && q.status === "confirmed";
  const fname = isOC ? `${q.oc_number} Order Confirmation ${q.title}` : `${q.number}${q.revision ? " R" + q.revision : ""} Quotation ${q.title}`;
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={client ? "#/" : "#/quotations"}>← {client ? "Home" : "Quotations"}</a>
        <div class="row wrap">
          <Chip tone={QS[q.status][1]}>{QS[q.status][0]}</Chip>
          {!client && <>
            {["draft", "sent", "declined"].includes(q.status) && <Button onClick={() => q.kind === "epc" ? go("/epc/" + q.id) : setEdit(true)}>{q.status === "draft" ? "Edit" : "Revise"}</Button>}
            {q.status === "draft" && <><Button kind="primary" onClick={() => setEmail("quotation")}>Send to client</Button><Button kind="ghost" onClick={() => status("sent", "Marked as sent")}>Mark as sent</Button></>}
            {q.status === "sent" && <><Button onClick={() => setEmail("quotation")}>Resend</Button><Button onClick={() => status("declined", "Marked as declined")}>Declined</Button><Button kind="primary" onClick={() => status("accepted", "Marked as accepted")}>Client accepted</Button></>}
            {q.status === "accepted" && <Button kind="primary" onClick={() => setOc(true)}>Issue order confirmation</Button>}
            {q.status === "confirmed" && !X.project[q.project_id] && <Button kind="primary" onClick={() => setConvert(true)}>Create project</Button>}
            {q.status === "confirmed" && <Button onClick={() => { setView("oc"); setEmail("order"); }}>Email order confirmation</Button>}
            {["sent", "accepted"].includes(q.status) && <WhatsAppButton phone={clientPhone(q.client_id)} text={`Dear ${X.client[q.client_id]?.contact_person || X.client[q.client_id]?.name || ""}, our quotation ${q.number} for ${q.title} (${q.kind === "epc" && q.epc?.mode === "rate" ? "unit rates" : money(q.total_fee) + " plus GST"}) is ready for you. You can read and accept it here: ${portalLink("/quotations/" + q.id)}\n\n${firmName()}`} />}
            {X.project[q.project_id] && <a class="btn" href={"#/projects/" + q.project_id}>Open project</a>}
            {q.status === "declined" && <Button kind="ghost" onClick={() => status("draft", "Reopened as draft")}>Reopen</Button>}
          </>}
          {client && q.status === "sent" && <><Button onClick={() => setRespond(false)}>Decline</Button><Button kind="primary" onClick={() => setRespond(true)}>Accept quotation</Button></>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(fname) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      {q.status === "confirmed" && <div class="no-print"><Seg label="Document" value={view} onChange={setView} options={[["quote", "Quotation"], ["oc", "Order confirmation"]]} /></div>}
      {q.client_response && <p class="note-bar no-print">Client's note: {q.client_response}</p>}

      {!isOC && q.kind === "epc" ? <EpcSheet q={q} s={s} c={c} docRef={ref} /> : !isOC ? (
        <DocSheet s={s} docRef={ref} title="Quotation" stamp={q.status === "draft" ? ["Draft"] : null}
          meta={[["Ref.", q.number + (q.revision ? ` R${q.revision}` : "")], ["Date", fmtDateDoc(q.issue_date)], q.valid_until && ["Valid until", fmtDateDoc(q.valid_until)]]}>
          <section class="doc-parties"><Party label="To" client={c} /><div><h4>Project</h4><b>{q.title}</b>{q.location && <div>{q.location}</div>}{q.project_type && <div>{q.project_type}{q.built_up_area ? `, approx. ${num(q.built_up_area).toLocaleString("en-IN")} ${q.area_unit || "sq ft"}` : ""}</div>}</div></section>
          <p class="doc-subject"><b>Subject:</b> Quotation for {q.kind === "marine" ? "marine engineering services" : "engineering design services"} for {q.title}{q.location && !q.title.includes(q.location.split(",")[0]) ? `, ${q.location}` : ""}.</p>
          {q.scope && <section class="doc-sec"><h3>Scope of services</h3><p class="prewrap">{q.scope}</p></section>}
          <section class="doc-sec">
            <h3>Professional fee</h3>
            {q.fee_basis === "percent" ? <p>{num(q.fee_percent)}% of the estimated project cost of {money(q.project_cost)}, giving a fee of <b>{money(q.total_fee)}</b>, plus GST as applicable.</p> : <p>A lump-sum fee of <b>{money(q.total_fee)}</b>, plus GST as applicable.</p>}
            <ScheduleTable stages={q.stages} total={q.total_fee} />
          </section>
          {q.exclusions && <section class="doc-sec"><h3>Not included</h3><p class="prewrap">{q.exclusions}</p></section>}
          {q.terms && <section class="doc-sec"><h3>Terms</h3><p class="prewrap small">{q.terms}</p></section>}
          <section class="doc-foot accept"><div class="doc-accept"><h4>Accepted by the client</h4><div class="sig-space" /><div class="sig-line">Signature, name and date</div></div><Signature s={s} /></section>
        </DocSheet>
      ) : (
        <DocSheet s={s} docRef={ref} title="Order Confirmation" meta={[["OC no.", q.oc_number], ["Date", fmtDateDoc(q.oc_date)], ["Quotation", q.number + (q.revision ? ` R${q.revision}` : "")]]}>
          <section class="doc-parties"><Party label="Client" client={c} /><div><h4>Project</h4><b>{q.title}</b>{q.location && <div>{q.location}</div>}{q.client_ref && <div>Your reference: <b>{q.client_ref}</b></div>}</div></section>
          <p class="prewrap">{s.oc_terms}</p>
          <section class="doc-sec"><h3>{q.kind === "epc" ? "Confirmed price and payment terms" : "Confirmed fee and payment schedule"}</h3><p>{q.kind === "epc" ? (q.epc?.mode === "rate" ? <>At the unit rates of quotation {q.number}, on quantities measured at site, plus GST as applicable.</> : <>Contract value <b>{money(q.total_fee)}</b> before GST, on quantities measured at site at the quoted rates, plus GST as applicable.</>) : <>Total professional fee <b>{money(q.total_fee)}</b>, plus GST as applicable.</>}</p><ScheduleTable stages={q.stages} total={q.total_fee} compact /></section>
          {q.oc_notes && <section class="doc-sec"><h3>Notes</h3><p class="prewrap">{q.oc_notes}</p></section>}
          <section class="doc-foot accept"><div class="doc-accept"><h4>Acknowledged by the client</h4><div class="sig-space" /><div class="sig-line">Signature, name and date</div></div><Signature s={s} /></section>
        </DocSheet>
      )}

      {edit && <QuotationEditor quote={q} onClose={() => setEdit(false)} />}
      {email && <EmailDialog clientId={q.client_id} template={email} kind={email} refId={q.id} docRef={ref} filename={email === "order" ? `${q.oc_number} Order Confirmation ${q.title}` : fname}
        vars={{ client: c?.contact_person || c?.name, number: email === "order" ? q.oc_number : q.number, project: q.title, amount: money(q.total_fee) }}
        button={email === "quotation" ? ["Review and accept online", (s.app_url || location.origin) + "/#/quotations/" + q.id] : null}
        onSent={async () => { if (email === "quotation" && q.status === "draft") await status("sent"); else if (email === "quotation") await db.update("quotations", q.id, { sent_at: new Date().toISOString() }); log(q.project_id, q.client_id, email, `${email === "order" ? "Order confirmation " + q.oc_number : "Quotation " + q.number} emailed to client`); }}
        onClose={() => setEmail(null)} />}
      {oc && <OCModal q={q} onClose={() => setOc(false)} onDone={() => setView("oc")} />}
      {convert && <ConvertModal q={q} onClose={() => setConvert(false)} />}
      {respond !== null && <RespondModal q={q} accept={respond} onClose={() => setRespond(null)} />}
    </>
  );
}

function ScheduleTable({ stages, total, compact }) {
  let n = 0;
  return (
    <table class="doc-lines">
      <thead><tr><th class="c">#</th><th>Stage and deliverables</th>{!compact && <th class="c">Revisions</th>}<th class="num">Share</th><th class="num">Fee</th>{!compact && <th class="num">Time</th>}</tr></thead>
      <tbody>{(stages || []).map((x, i) => (
        <tr><td class="c">{i + 1}</td>
          <td><b>{x.name}</b>{x.kind === "advance" ? <div class="muted small">Payable on order confirmation</div> : <div class="muted small">{x.deliverables ? x.deliverables + ". " : ""}Payable on completion of the stage</div>}</td>
          {!compact && <td class="c">{x.kind === "advance" ? "—" : num(x.revisions)}</td>}
          <td class="num">{num(x.pct)}%</td><td class="num">{money(num(total) * num(x.pct) / 100)}</td>{!compact && <td class="num">{x.kind === "advance" ? "—" : `${num(x.weeks)} wk`}</td>}</tr>))}</tbody>
      <tfoot><tr><td /><td>Total fee</td>{!compact && <td />}<td class="num">100%</td><td class="num">{money(total)}</td>{!compact && <td class="num">{(stages || []).reduce((a, x) => a + num(x.weeks), 0)} wk</td>}</tr></tfoot>
    </table>
  );
}

function OCModal({ q, onClose, onDone }) {
  const { data, X } = useStore();
  const [f, setF] = useState({ oc_number: nextNumber(X.s.oc_prefix, data.quotations.map(x => x.oc_number), X.fy.short), oc_date: todayIso(), client_ref: "", oc_notes: "" });
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  return (
    <Modal title="Issue order confirmation" onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={async () => { if (await issueOC(q, f)) { onClose(); onDone(); } }}>Issue</Button></div></>}>
      <p>Confirms your appointment for <b>{q.title}</b> {q.kind === "epc" && q.epc?.mode === "rate" ? "at the quoted unit rates" : `at ${money(q.total_fee)}`}. You can then create the project.</p>
      <div class="fields">
        <Field label="OC number" id="oc-n"><Input id="oc-n" class="mono" value={f.oc_number} onValue={v => set("oc_number", v)} /></Field>
        <Field label="Date" id="oc-d"><Input id="oc-d" type="date" value={f.oc_date} onValue={v => set("oc_date", v)} /></Field>
        <Field label="Client's reference" id="oc-r" wide hint="Their work order, PO number or letter date, if any"><Input id="oc-r" value={f.client_ref} onValue={v => set("client_ref", v)} /></Field>
        <Field label="Notes" id="oc-no" wide><Textarea id="oc-no" rows={3} value={f.oc_notes} onValue={v => set("oc_notes", v)} /></Field>
      </div>
    </Modal>
  );
}

function ConvertModal({ q, onClose }) {
  const { data } = useStore();
  const [number, setNumber] = useState(suggestProjectNumber());
  const [start, setStart] = useState(todayIso());
  const [lead, setLead] = useState(S.me?.id || "");
  const [busy, setBusy] = useState(false);
  const stages = (q.stages || []).filter(x => x.kind !== "advance"), adv = (q.stages || []).filter(x => x.kind === "advance");
  const go_ = async () => { setBusy(true); const pid = await convertToProject(q, { number, start, manager_id: lead }); setBusy(false); if (pid) { onClose(); go("/projects/" + pid); } };
  return (
    <Modal title="Create project" onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={go_}>{busy ? "Creating…" : "Create project"}</Button></div></>}>
      <p>Creates <b>{q.title}</b> with {stages.length} phases and their payment milestones.{adv.length ? ` The ${adv.map(a => a.name.toLowerCase()).join(" and ")} invoice is drafted for you to send; the first phase opens once it's paid.` : " The first phase opens straight away."}</p>
      <div class="fields">
        <Field label="Project no." id="cv-n"><Input id="cv-n" class="mono" value={number} onValue={setNumber} /></Field>
        <Field label="Start date" id="cv-s"><Input id="cv-s" type="date" value={start} onValue={setStart} /></Field>
        <Field label="Project lead" id="cv-l" wide><Select id="cv-l" value={lead} onValue={setLead} options={data.members.filter(m => m.active !== false).sort(byName).map(m => [m.id, m.name])} /></Field>
      </div>
    </Modal>
  );
}

function RespondModal({ q, accept, onClose }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await api.rpc("client_respond_quotation", { qid: q.id, accept, note: note || null }); await loadData(); toast(accept ? "Thank you. We'll send the order confirmation shortly." : "Your response has been sent."); onClose(); }
    catch (e) { toast(e.message, true); }
    setBusy(false);
  };
  return (
    <Modal title={accept ? "Accept quotation" : "Decline quotation"} onClose={onClose} size="narrow" footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind={accept ? "primary" : "danger"} disabled={busy} onClick={send}>{accept ? "Accept" : "Decline"}</Button></div></>}>
      <p>{accept ? `You're accepting ${q.number} for ${q.title} at ${money(q.total_fee)} plus GST.` : "Let us know if anything should change. We're happy to revise it."}</p>
      <Field label="Note (optional)" id="rs-n"><Textarea id="rs-n" rows={3} value={note} onValue={setNote} /></Field>
    </Modal>
  );
}

/** quick fee from the firm's standard rates (Settings → Quotations & documents) */
function FeeCalc({ f, onUse, onClose }) {
  const { X } = useStore();
  const rates = (X.s.fee_rates || []).map((x, i) => ({ ...x, i })).filter(x => num(x.rate) > 0);
  const area = num(f.built_up_area), sqm = /m/i.test(f.area_unit || "") && !/ft/i.test(f.area_unit || "");
  const qtyFor = x => x.basis === "sqft" ? (area ? round2(sqm ? area * 10.7639 : area) : "") : x.basis === "sqm" ? (area ? round2(sqm ? area : area / 10.7639) : "") : x.basis === "lump" ? 1 : "";
  const [rows, setRows] = useState(() => rates.length ? [{ i: rates[0].i, qty: qtyFor(rates[0]) }] : []);
  const [round, setRound] = useState("1000");
  const unit = b => (FEE_BASIS.find(x => x[0] === b) || [, ""])[1];
  const line = r => { const x = X.s.fee_rates[r.i]; if (!x) return 0; const raw = x.basis === "lump" ? num(x.rate) : num(x.rate) * num(r.qty); return Math.max(raw, num(x.minimum)); };
  const sum = rows.reduce((a, r) => a + line(r), 0);
  const total = num(round) ? Math.round(sum / num(round)) * num(round) : round2(sum);
  const use = () => {
    const chosen = rows.map(r => X.s.fee_rates[r.i]).filter(Boolean);
    const scope = chosen.map(x => x.scope).filter(Boolean).join("\n\n");
    onUse({ fee_basis: "lump", total_fee: String(total), scope: f.scope && f.scope.trim() ? (f.scope.includes(scope) ? f.scope : f.scope.trim() + "\n\n" + scope) : scope, project_type: f.project_type || chosen.find(x => x.type)?.type || "" });
    onClose();
  };
  return (
    <Modal title="Fee calculator" onClose={onClose} footer={<><span class="mono"><b>{money(total)}</b> before GST</span><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!rows.length || !(total > 0)} onClick={use}>Use this fee</Button></div></>}>
      {!rates.length ? <p class="callout">Add your fee rates in <a href="#/settings" onClick={onClose}>Settings → Quotations &amp; documents → Fee calculator rates</a>. Services appear here once they have a rate.</p> : <>
        <div class="fee-lines">{rows.map((r, k) => { const x = X.s.fee_rates[r.i]; const lf = line(r); return (
          <div class="fee-line">
            <Select aria-label="Service" value={String(r.i)} onValue={v => setRows(a => a.map((y, j) => j === k ? { i: num(v), qty: qtyFor(X.s.fee_rates[num(v)]) } : y))} options={rates.map(x => [String(x.i), x.service])} />
            {x.basis !== "lump" ? <label class="calc-inl"><NumInput aria-label="Quantity" value={r.qty} onValue={v => setRows(a => a.map((y, j) => j === k ? { ...y, qty: v } : y))} /><span>{x.basis === "sqft" ? "sq ft" : x.basis === "sqm" ? "m²" : x.basis === "plot" ? "plots" : "shops / flats"}</span></label> : <span class="small muted">Lump sum</span>}
            <span class="small">{x.basis === "lump" ? "" : `₹${num(x.rate).toLocaleString("en-IN")} ${unit(x.basis)}`}{num(x.minimum) && lf === num(x.minimum) && x.basis !== "lump" ? " · minimum fee applies" : ""}</span>
            <b class="mono num">{money(lf)}</b>
            {rows.length > 1 && <button type="button" class="link sm" onClick={() => setRows(a => a.filter((_, j) => j !== k))}>Remove</button>}
          </div>); })}</div>
        <div class="row wrap" style="margin-top:10px">
          <Button size="small" onClick={() => setRows(a => [...a, { i: rates[0].i, qty: qtyFor(rates[0]) }])}>Add a service</Button>
          <label class="calc-inl"><span>Round to</span><Select aria-label="Round to" value={round} onValue={setRound} options={[["0", "Exact"], ["500", "₹500"], ["1000", "₹1,000"], ["5000", "₹5,000"]]} /></label>
        </div>
        {area > 0 && <p class="hint">Areas filled in from the built-up area ({area.toLocaleString("en-IN")} {f.area_unit || "sq ft"}). The scope text for each service is added to the quotation's scope.</p>}
      </>}
    </Modal>
  );
}
