import { useState } from "preact/hooks";
import { useStore, db, api, toast, S } from "../lib/store.js";
import { INDIAN_STATES, GSTIN_RE, PAN_RE, IFSC_RE, num, todayIso } from "../lib/format.js";
import { settingsOf, nextNumber, nextInvoiceNumber, DEFAULT_SETTINGS, FEE_BASIS } from "../lib/calc.js";
import { Button, Field, Input, NumInput, Select, Textarea, PageHead, Panel, Check, Tabs, cx } from "../components/ui.jsx";
import { ImportPanel } from "./importer.jsx";

const CURRENCIES = [["INR", "Indian rupee (₹)"], ["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "Pound sterling"], ["AED", "UAE dirham"], ["SGD", "Singapore dollar"], ["AUD", "Australian dollar"]];
const TEMPLATE_NAMES = { invoice: "Invoice", reminder: "Payment reminder", quotation: "Quotation", order: "Order confirmation", transmittal: "Drawing issue", report: "Site report / minutes", certificate: "Certificate", bill: "Certificate for payment (contractor's bill)", auto_reminder: "Automatic reminder (after due date)", reminder_before: "Automatic reminder (before due date)", invite: "Portal invitation", review: "Google review request", review_reminder: "Google review reminder" };
const DAYS = [["1", "Monday"], ["2", "Tuesday"], ["3", "Wednesday"], ["4", "Thursday"], ["5", "Friday"], ["6", "Saturday"], ["0", "Sunday"]];

function shrinkImage(file, maxW, maxH) {
  return new Promise((res, rej) => {
    if (!file.type.startsWith("image/")) return rej(new Error("Choose an image file (PNG or JPG)."));
    const r = new FileReader();
    r.onerror = () => rej(new Error("Couldn't read that file."));
    r.onload = () => { const img = new Image(); img.onerror = () => rej(new Error("Couldn't open that image.")); img.onload = () => { const k = Math.min(1, maxW / img.width, maxH / img.height); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL("image/png")); }; img.src = r.result; };
    r.readAsDataURL(file);
  });
}

export function Settings() {
  const { data, X } = useStore();
  const [f, setF] = useState(() => JSON.parse(JSON.stringify(settingsOf(data))));
  const [tab, setTab] = useState("company");
  const [tpl, setTpl] = useState("invoice");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const up = k => v => set(k, v.toUpperCase().replace(/\s/g, ""));
  const dirty = JSON.stringify(f) !== JSON.stringify(settingsOf(data));
  const errs = {
    gstin: f.gstin && !GSTIN_RE.test(f.gstin) ? "Check the GSTIN: 15 characters, like 30ABCDE1234F1Z5." : "",
    pan: f.pan && !PAN_RE.test(f.pan) ? "PAN looks like ABCDE1234F." : "",
    ifsc: f.bank_ifsc && !IFSC_RE.test(f.bank_ifsc) ? "IFSC looks like HDFC0001234." : "",
    upi: f.upi_id && !/^[\w.\-]{2,}@[\w.\-]{2,}$/.test(f.upi_id) ? "UPI ID looks like yourname@bank." : ""
  };
  const tplSum = f.stage_template.reduce((a, x) => a + num(x.pct), 0);
  const save = async () => {
    const e = Object.values(errs).find(Boolean); if (e) { toast(e, true); return; }
    if (Math.round(tplSum * 100) !== 10000) { toast(`Standard stages add up to ${tplSum}%. Make them total 100%.`, true); return; }
    setBusy(true);
    const clean = { ...f, tax_rate: num(f.tax_rate), payment_terms: num(f.payment_terms), quotation_validity: num(f.quotation_validity), fy_start_month: num(f.fy_start_month) || 4, revisions_included: num(f.revisions_included), change_fee: num(f.change_fee),
      app_url: String(f.app_url || "").trim().replace(/\/+$/, ""),
      stage_template: f.stage_template.filter(x => String(x.name).trim()).map(x => ({ name: String(x.name).trim(), kind: x.kind === "advance" ? "advance" : "stage", pct: num(x.pct), weeks: x.kind === "advance" ? 0 : num(x.weeks), revisions: x.kind === "advance" ? 0 : num(x.revisions), deliverables: x.deliverables || "" })),
      fee_rates: (f.fee_rates || []).filter(x => String(x.service).trim()).map(x => ({ ...x, service: String(x.service).trim(), rate: x.rate === "" || x.rate == null ? "" : num(x.rate), minimum: x.minimum === "" || x.minimum == null ? "" : num(x.minimum) })),
      leave_types: f.leave_types.filter(x => String(x.name).trim()).map(x => ({ name: String(x.name).trim(), days: num(x.days) })),
      expense_categories: f.expense_categories.map(x => String(x).trim()).filter(Boolean),
      automation: { ...f.automation, before_days: num(f.automation.before_days), nudge_day: num(f.automation.nudge_day), review_delay_days: num(f.automation.review_delay_days), review_reminder_days: num(f.automation.review_reminder_days),
        after_days: [...new Set(String(f.automation.after_days).split(/[^\d]+/).map(Number).filter(n => n > 0))].sort((a, b) => a - b) } };
    if (await db.saveSettings(clean, "Settings saved")) setF(JSON.parse(JSON.stringify(settingsOf(S.data))));
    setBusy(false);
  };
  const pick = (k, w, h) => async e => {
    const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (!file) return;
    try { const url = await shrinkImage(file, w, h); if (url.length > 600000) throw new Error("That image is too detailed. Try a smaller file."); set(k, url); } catch (err) { toast(err.message, true); }
  };
  const backup = () => { const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), ...data }, null, 1)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `imi-design-backup-${todayIso()}.json`; document.body.appendChild(a); a.click(); a.remove(); };
  const setStage = (i, k, v) => set("stage_template", f.stage_template.map((y, j) => j === i ? { ...y, [k]: v } : y));
  const setAuto = (k, v) => set("automation", { ...f.automation, [k]: v });
  const setTplField = (k, v) => set("email_templates", { ...f.email_templates, [tpl]: { ...f.email_templates[tpl], [k]: v } });

  return (
    <>
      <PageHead title="Settings" sub="Your details appear on every invoice, quotation, issue sheet and certificate." />
      <Tabs label="Settings sections" value={tab} onChange={setTab} tabs={[["company", "Company"], ["billing", "Invoices & tax"], ["documents", "Quotations & documents"], ["stages", "Standard stages"], ["emails", "Email templates"], ["automation", "Reminders & alerts"], ["team", "Leave & expenses"], ["import", "Import from Excel"], ["data", "Data"]]} />
      <div class="settings">
        {tab === "company" && <>
          <Panel title="Company">
            <div class="fields">
              <Field label="Practice name (short)" id="s-n"><Input id="s-n" value={f.name} onValue={v => set("name", v)} /></Field>
              <Field label="Legal name (on documents)" id="s-ln"><Input id="s-ln" value={f.legal_name} onValue={v => set("legal_name", v)} placeholder="As registered for GST" /></Field>
              <Field label="Tagline" id="s-tg" wide><Input id="s-tg" value={f.tagline} onValue={v => set("tagline", v)} /></Field>
              <Field label="Address" id="s-a" wide><Textarea id="s-a" rows={2} value={f.address} onValue={v => set("address", v)} /></Field>
              <Field label="City" id="s-c"><Input id="s-c" value={f.city} onValue={v => set("city", v)} /></Field>
              <Field label="PIN code" id="s-pin"><Input id="s-pin" inputMode="numeric" value={f.pincode} onValue={v => set("pincode", v)} /></Field>
              <Field label="State" id="s-st" hint="Decides CGST + SGST vs IGST"><Select id="s-st" value={f.state_code} onValue={v => set("state_code", v)} options={INDIAN_STATES.map(([c, n]) => [c, `${n} (${c})`])} /></Field>
              <Field label="Phone" id="s-ph"><Input id="s-ph" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
              <Field label="Email" id="s-e"><Input id="s-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
              <Field label="Website" id="s-w"><Input id="s-w" value={f.website} onValue={v => set("website", v)} /></Field>
              <Field label="GSTIN" id="s-g" error={errs.gstin}><Input id="s-g" class="mono" maxLength={15} value={f.gstin} onValue={v => { up("gstin")(v); const g = v.toUpperCase(); if (g.length >= 2 && INDIAN_STATES.some(s => s[0] === g.slice(0, 2))) set("state_code", g.slice(0, 2)); if (g.length >= 12 && !f.pan) set("pan", g.slice(2, 12)); }} /></Field>
              <Field label="PAN" id="s-p" error={errs.pan}><Input id="s-p" class="mono" maxLength={10} value={f.pan} onValue={up("pan")} /></Field>
              <Field label="Registration no. (optional)" id="s-coa"><Input id="s-coa" class="mono" value={f.coa_reg} onValue={v => set("coa_reg", v)} placeholder="e.g. LLP or professional registration" /></Field>
              <Field label="App address" id="s-url" hint="Used in emails so clients can open their portal"><Input id="s-url" value={f.app_url} onValue={v => set("app_url", v)} placeholder="https://app.imidesign.in" /></Field>
            </div>
          </Panel>
          <Panel title="Logo and signature">
            <div class="fields">
              <div class="field"><span class="label">Logo</span><div class="img-pick">{f.logo ? <img src={f.logo} alt="Logo" /> : <span class="muted">No logo</span>}</div>
                <div class="row"><label class="btn small" for="s-logo">Upload logo</label><input id="s-logo" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="visually-hidden" onChange={pick("logo", 600, 240)} />{f.logo && <Button size="small" kind="ghost" onClick={() => set("logo", "")}>Remove</Button>}</div><span class="hint">PNG with a transparent background works best.</span></div>
              <div class="field"><span class="label">Signature (optional)</span><div class="img-pick">{f.signature ? <img src={f.signature} alt="Signature" /> : <span class="muted">Signed by hand when printed</span>}</div>
                <div class="row"><label class="btn small" for="s-sig">Upload signature</label><input id="s-sig" type="file" accept="image/png,image/jpeg" class="visually-hidden" onChange={pick("signature", 400, 140)} />{f.signature && <Button size="small" kind="ghost" onClick={() => set("signature", "")}>Remove</Button>}</div></div>
              <Field label="Signatory name" id="s-sn"><Input id="s-sn" value={f.signatory} onValue={v => set("signatory", v)} /></Field>
              <Field label="Signatory title" id="s-stt"><Input id="s-stt" value={f.signatory_title} onValue={v => set("signatory_title", v)} /></Field>
              <Field label="Document accent colour" id="s-acc"><div class="row"><input id="s-acc" type="color" value={f.accent || "#0e1a2b"} onInput={e => set("accent", e.currentTarget.value)} /><span class="mono">{f.accent}</span></div></Field>
            </div>
          </Panel>
        </>}

        {tab === "billing" && <>
          <Panel title="Bank and UPI">
            <div class="fields">
              <Field label="Account name" id="s-ban"><Input id="s-ban" value={f.bank_account_name} onValue={v => set("bank_account_name", v)} /></Field>
              <Field label="Bank" id="s-bn"><Input id="s-bn" value={f.bank_name} onValue={v => set("bank_name", v)} /></Field>
              <Field label="Account number" id="s-acn"><Input id="s-acn" class="mono" inputMode="numeric" value={f.bank_account} onValue={v => set("bank_account", v.replace(/\s/g, ""))} /></Field>
              <Field label="IFSC" id="s-if" error={errs.ifsc}><Input id="s-if" class="mono" maxLength={11} value={f.bank_ifsc} onValue={up("bank_ifsc")} /></Field>
              <Field label="Branch" id="s-br"><Input id="s-br" value={f.bank_branch} onValue={v => set("bank_branch", v)} /></Field>
              <Field label="UPI ID" id="s-upi" error={errs.upi} hint="Invoices show a QR code clients can scan to pay"><Input id="s-upi" class="mono" value={f.upi_id} onValue={v => set("upi_id", v.trim())} /></Field>
            </div>
          </Panel>
          <Panel title="Invoices and tax">
            <div class="fields">
              <Field label="Currency" id="s-cur"><Select id="s-cur" value={f.currency} onValue={v => set("currency", v)} options={CURRENCIES} /></Field>
              <Field label="Tax" id="s-tm"><Select id="s-tm" value={f.tax_mode} onValue={v => set("tax_mode", v)} options={[["gst", "GST (India)"], ["simple", "Single tax rate"], ["none", "No tax"]]} /></Field>
              {f.tax_mode !== "none" && <Field label="Default rate %" id="s-tr"><NumInput id="s-tr" value={f.tax_rate} onValue={v => set("tax_rate", v)} /></Field>}
              <Field label="SAC code" id="s-sac" hint="Confirm the SAC code for your services with your accountant"><Input id="s-sac" class="mono" value={f.sac} onValue={v => set("sac", v)} /></Field>
              <Field label="Invoice numbering" id="s-ip" hint={`{FY} becomes the financial year of the invoice date. Next: ${nextInvoiceNumber(f, data.invoices, todayIso())}`}><Input id="s-ip" class="mono" value={f.invoice_prefix} onValue={v => set("invoice_prefix", v)} /></Field>
              <Field label="GST returns" id="s-gf"><Select id="s-gf" value={f.gst_filing || "quarterly"} onValue={v => set("gst_filing", v)} options={[["quarterly", "Quarterly (QRMP)"], ["monthly", "Monthly"]]} /></Field>
              <Field label="Invoice serial" id="s-is"><Select id="s-is" value={f.invoice_serial || "year"} onValue={v => set("invoice_serial", v)} options={[["year", "Start again at 001 each financial year"], ["running", "Keep counting across years (IMI/25-26/001, IMI/26-27/002)"]]} /></Field>
              <Field label={`First serial in this app, ${X.fy.label}`} id="s-isn" hint="If invoices were already issued outside this app this year, enter the next serial. For example, 2 makes the next invoice IMI/26-27/002."><NumInput id="s-isn" value={f.invoice_start_fy === X.fy.short ? f.invoice_start_no : ""} placeholder="1" onValue={v => setF(o => ({ ...o, invoice_start_no: v, invoice_start_fy: X.fy.short }))} /></Field>
              <Field label="Payment due after (days)" id="s-pt"><NumInput id="s-pt" value={f.payment_terms} onValue={v => set("payment_terms", v)} /></Field>
              <Field label="Financial year starts" id="s-fy"><Select id="s-fy" value={String(f.fy_start_month)} onValue={v => set("fy_start_month", num(v))} options={[["4", "April (India)"], ["1", "January"]]} /></Field>
              <div class="field end"><Check id="s-ro" checked={f.round_off} onValue={v => set("round_off", v)}>Round totals to the nearest rupee</Check></div>
              <Field label="Default note on invoices" id="s-in" wide><Textarea id="s-in" rows={2} value={f.invoice_notes} onValue={v => set("invoice_notes", v)} /></Field>
              <Field label="Invoice terms (small print)" id="s-it" wide><Textarea id="s-it" rows={3} value={f.invoice_terms} onValue={v => set("invoice_terms", v)} /></Field>
            </div>
          </Panel>
        </>}

        {tab === "documents" && <>
          <Panel title="Numbering">
            <p class="muted">{"{FY}"} becomes the financial year, e.g. 26-27.</p>
            <div class="fields">
              <Field label="Quotations" id="s-qp" hint={`Next: ${nextNumber(f.quotation_prefix, [], X.fy.short)}`}><Input id="s-qp" class="mono" value={f.quotation_prefix} onValue={v => set("quotation_prefix", v)} /></Field>
              <Field label="Order confirmations" id="s-op" hint={`Next: ${nextNumber(f.oc_prefix, [], X.fy.short)}`}><Input id="s-op" class="mono" value={f.oc_prefix} onValue={v => set("oc_prefix", v)} /></Field>
              <Field label="Certificates" id="s-cp" hint={`Next: ${nextNumber(f.certificate_prefix, [], X.fy.short)}`}><Input id="s-cp" class="mono" value={f.certificate_prefix} onValue={v => set("certificate_prefix", v)} /></Field>
            </div>
          </Panel>
          <Panel title="Drawing names and status codes">
            <div class="fields">
              <div class="field wide"><Check id="s-iso" checked={f.iso19650 !== false} onValue={v => set("iso19650", v)}>Use ISO 19650 naming, status codes (S0 to S4, A, CR) and revisions (P01, C01) for drawings</Check></div>
              <Field label="Originator code" id="s-org" hint={`Your firm's code in every drawing name, e.g. 2601-${String(f.originator_code || "IMI").toUpperCase()}-ZZ-00-DR-P-0001`}><Input id="s-org" class="mono" maxLength={6} value={f.originator_code} onValue={v => set("originator_code", v.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></Field>
            </div>
            <p class="muted small">Existing drawings keep their numbers and revisions. Each project's code is set from its Drawings tab → Naming.</p>
            <div class="fields"><Field label="Building code on new calculation sheets" id="s-bc" hint="SP 7:2026 replaced NBC 2016 on 30 April 2026 but applies only where the State adopts it. Each sheet can be changed."><Select id="s-bc" value={f.building_code || "nbcs2026"} onValue={v => set("building_code", v)} options={[["nbcs2026", "SP 7:2026 (NBCS 2026)"], ["nbc2016", "NBC 2016, where the authority still requires it"]]} /></Field></div>
          </Panel>
          <Panel title="Fee calculator rates" actions={<Button size="small" onClick={() => set("fee_rates", [...(f.fee_rates || []), { service: "", basis: "sqft", rate: "", minimum: "", type: "", scope: "" }])}>Add service</Button>}>
            <p class="muted small">Used by the Fee calculator in each quotation. A service appears there once it has a rate. The scope text is added to the quotation's scope of services.</p>
            <div class="fields">
              <Field label="Website fee estimate" id="s-fe" hint="Visitors to imidesign.in/tools/mep-design-fee/ see a fee range from these rates (per sq ft, per m², per flat or lump sum; structural is left out). Only the service name, rate and minimum are shown."><Check id="s-fe" checked={!!f.fee_estimator} onValue={v => set("fee_estimator", v)}>Show a fee estimate on imidesign.in</Check></Field>
              <Field label="Range shown" id="s-fes" hint="± this % around your rate, e.g. 15 shows ₹85,000 – ₹1,15,000 for a ₹1,00,000 fee"><NumInput id="s-fes" value={f.fee_estimator_spread ?? 15} onValue={v => set("fee_estimator_spread", v)} /></Field>
            </div>
            <div class="fee-rates">{(f.fee_rates || []).map((x, i) => { const setR = (k, v) => set("fee_rates", f.fee_rates.map((y, j) => j === i ? { ...y, [k]: v } : y)); return (
              <div class="fee-rate">
                <div class="fields">
                  <Field label="Service" id={`fr-s${i}`} wide><Input id={`fr-s${i}`} value={x.service} onValue={v => setR("service", v)} /></Field>
                  <Field label="Charged" id={`fr-b${i}`}><Select id={`fr-b${i}`} value={x.basis} onValue={v => setR("basis", v)} options={FEE_BASIS} /></Field>
                  <Field label={x.basis === "lump" ? "Fee (₹)" : "Rate (₹)"} id={`fr-r${i}`}><NumInput id={`fr-r${i}`} value={x.rate} onValue={v => setR("rate", v)} placeholder="Your rate" /></Field>
                  <Field label="Minimum fee (₹)" id={`fr-m${i}`}><NumInput id={`fr-m${i}`} value={x.minimum} onValue={v => setR("minimum", v)} /></Field>
                  <Field label="Scope text" id={`fr-sc${i}`} wide><Textarea id={`fr-sc${i}`} rows={2} value={x.scope} onValue={v => setR("scope", v)} /></Field>
                </div>
                <button type="button" class="link sm" onClick={() => { set("fee_rates", f.fee_rates.filter((_, j) => j !== i)); if (x.service) set("fee_rates_removed", [...new Set([...(f.fee_rates_removed || []), x.service])]); }}>Remove</button>
              </div>); })}</div>
          </Panel>
          <Panel title="Quotations">
            <div class="fields">
              <Field label="Valid for (days)" id="s-qv"><NumInput id="s-qv" value={f.quotation_validity} onValue={v => set("quotation_validity", v)} /></Field>
              <Field label="Free revisions per stage (default)" id="s-rv"><NumInput id="s-rv" value={f.revisions_included} onValue={v => set("revisions_included", v)} /></Field>
              <Field label="Fee for an extra revision (default)" id="s-cf"><NumInput id="s-cf" value={f.change_fee} onValue={v => set("change_fee", v)} /></Field>
              <Field label="Standard quotation terms" id="s-qt" wide><Textarea id="s-qt" rows={7} value={f.quotation_terms} onValue={v => set("quotation_terms", v)} /></Field>
              <Field label="Order confirmation wording" id="s-oct" wide><Textarea id="s-oct" rows={3} value={f.oc_terms} onValue={v => set("oc_terms", v)} /></Field>
            </div>
          </Panel>
          <Panel title="Completion certificate wording">
            <Field label="Wording" id="s-cert" hint="Placeholders: {project}, {location}, {client}, {project_type}, {completion_date}"><Textarea id="s-cert" rows={8} value={f.certificate_text} onValue={v => set("certificate_text", v)} /></Field>
          </Panel>
        </>}

        {tab === "stages" && <Panel title="Standard stages" actions={<span class={cx("mono", Math.round(tplSum * 100) !== 10000 && "neg")}>{tplSum}% of 100%</span>}>
          <p class="muted">Every new quotation starts from these. An advance is billed on order confirmation; each stage is billed on completion.</p>
          <div class="q-stages">{f.stage_template.map((x, i) => (
            <div class={cx("q-stage", x.kind === "advance" && "adv")}>
              <Field label={x.kind === "advance" ? "Advance" : "Stage"} id={`st-n${i}`}><Input id={`st-n${i}`} value={x.name} onValue={v => setStage(i, "name", v)} /></Field>
              <Field label="% of fee" id={`st-p${i}`}><NumInput id={`st-p${i}`} value={x.pct} onValue={v => setStage(i, "pct", v)} /></Field>
              {x.kind !== "advance" && <Field label="Weeks" id={`st-w${i}`}><NumInput id={`st-w${i}`} value={x.weeks} onValue={v => setStage(i, "weeks", v)} /></Field>}
              {x.kind !== "advance" && <Field label="Revisions" id={`st-r${i}`}><NumInput id={`st-r${i}`} value={x.revisions} onValue={v => setStage(i, "revisions", v)} /></Field>}
              {x.kind !== "advance" && <Field label="Deliverables" id={`st-d${i}`} wide><Input id={`st-d${i}`} value={x.deliverables} onValue={v => setStage(i, "deliverables", v)} /></Field>}
              <button type="button" class="icon-btn q-x" aria-label="Remove" onClick={() => set("stage_template", f.stage_template.filter((_, j) => j !== i))}>×</button>
            </div>))}</div>
          <div class="row"><Button size="small" kind="ghost" onClick={() => set("stage_template", [...f.stage_template, { name: "", kind: "stage", pct: 0, weeks: 4, revisions: num(f.revisions_included), deliverables: "" }])}>+ Add stage</Button>
            {!f.stage_template.some(x => x.kind === "advance") && <Button size="small" kind="ghost" onClick={() => set("stage_template", [{ name: "Advance on order confirmation", kind: "advance", pct: 10, weeks: 0, revisions: 0 }, ...f.stage_template])}>+ Add advance</Button>}</div>
        </Panel>}

        {tab === "emails" && <Panel title="Email templates">
          <p class="muted">Placeholders: {"{client}, {number}, {project}, {amount}, {balance}, {due}, {link}, {firm}, {sender}, {sender_title}"}. {"{sender}"} is the name of the person sending, and {"{sender_title}"} their designation from the Team page. You can still edit each email before it's sent.</p>
          <div class="fields">
            <Field label="Template" id="s-tpl"><Select id="s-tpl" value={tpl} onValue={setTpl} options={Object.entries(TEMPLATE_NAMES)} /></Field>
            <div class="field end"><Button size="small" kind="ghost" onClick={() => set("email_templates", { ...f.email_templates, [tpl]: { ...DEFAULT_SETTINGS.email_templates[tpl] } })}>Reset to default</Button></div>
            <Field label="Subject" id="s-ts" wide><Input id="s-ts" value={f.email_templates[tpl]?.subject} onValue={v => setTplField("subject", v)} /></Field>
            <Field label="Message" id="s-tb" wide><Textarea id="s-tb" rows={10} value={f.email_templates[tpl]?.body} onValue={v => setTplField("body", v)} /></Field>
          </div>
        </Panel>}

        {tab === "team" && <>
          <Panel title="Leave allowances per year">
            <div class="scroll"><table class="tbl compact"><thead><tr><th>Leave type</th><th class="num">Days a year</th><th /></tr></thead><tbody>
              {f.leave_types.map((x, i) => <tr><td><Input aria-label="Leave type" value={x.name} onValue={v => set("leave_types", f.leave_types.map((y, j) => j === i ? { ...y, name: v } : y))} /></td><td class="num"><NumInput class="w-num" aria-label="Days" value={x.days} onValue={v => set("leave_types", f.leave_types.map((y, j) => j === i ? { ...y, days: v } : y))} /></td><td><button type="button" class="icon-btn" aria-label="Remove" onClick={() => set("leave_types", f.leave_types.filter((_, j) => j !== i))}>×</button></td></tr>)}
            </tbody></table></div>
            <Button size="small" kind="ghost" onClick={() => set("leave_types", [...f.leave_types, { name: "", days: 0 }])}>+ Add leave type</Button>
          </Panel>
          <Panel title="Expense categories"><Field label="One per line" id="s-ec"><Textarea id="s-ec" rows={7} value={f.expense_categories.join("\n")} onValue={v => set("expense_categories", v.split("\n"))} /></Field></Panel>
        </>}

        {tab === "automation" && <>
          <Panel title="Payment reminders">
            <p class="muted">Every morning at 9 am the app emails clients about invoices that are coming due or overdue, once at each step. Turn reminders off for a single invoice from the invoice itself.</p>
            <div class="fields">
              <div class="field wide"><Check id="au-r" checked={f.automation.reminders} onValue={v => setAuto("reminders", v)}>Send automatic payment reminders</Check></div>
              {f.automation.reminders && <>
                <Field label="Days before the due date" id="au-b" hint="0 for no early reminder"><NumInput id="au-b" value={f.automation.before_days} onValue={v => setAuto("before_days", v)} /></Field>
                <div class="field end"><Check id="au-d" checked={f.automation.on_due} onValue={v => setAuto("on_due", v)}>On the due date</Check></div>
                <Field label="Days after the due date" id="au-a" hint="Separate with commas, e.g. 7, 14, 30"><Input id="au-a" value={Array.isArray(f.automation.after_days) ? f.automation.after_days.join(", ") : f.automation.after_days} onValue={v => setAuto("after_days", v)} /></Field>
              </>}
            </div>
            <p class="small muted">The wording is under Email templates: "Automatic reminder (before due date)" and "(after due date)".</p>
          </Panel>
          <Panel title="Google review requests">
            <div class="fields">
              <div class="field wide"><Check id="s-rv" checked={f.automation.reviews !== false} onValue={v => setAuto("reviews", v)}>When a project is marked Complete, email the client asking for a Google review, with one reminder</Check></div>
              <Field label="Your Google review link" id="s-rvu" wide error={f.automation.reviews !== false && !String(f.review_url || "").trim() ? "Add the link, or no requests will be sent." : ""} hint="In your Google Business Profile, choose Ask for reviews (or Get more reviews) and copy the link. It looks like https://g.page/r/…/review"><Input id="s-rvu" type="url" placeholder="https://g.page/r/…/review" value={f.review_url} onValue={v => set("review_url", v.trim())} /></Field>
              <Field label="Send the request" id="s-rvd" hint="Days after the project is marked Complete"><NumInput id="s-rvd" value={f.automation.review_delay_days} onValue={v => setAuto("review_delay_days", v)} /></Field>
              <Field label="Reminder after" id="s-rvr" hint="Days after the request; 0 for no reminder"><NumInput id="s-rvr" value={f.automation.review_reminder_days} onValue={v => setAuto("review_reminder_days", v)} /></Field>
            </div>
            <p class="muted small">The wording is under Email templates. Clients of projects that were already complete aren't emailed automatically; send them a request from the project page if you'd like.</p>
          </Panel>
          <Panel title="Team alerts">
            <div class="fields">
              <div class="field wide"><Check id="au-t" checked={f.automation.timesheet_nudge} onValue={v => setAuto("timesheet_nudge", v)}>Email team members whose timesheet for last week is short (under 80% of their hours, after leave and holidays)</Check></div>
              {f.automation.timesheet_nudge && <Field label="Send on" id="au-td"><Select id="au-td" value={String(f.automation.nudge_day)} onValue={v => setAuto("nudge_day", num(v))} options={DAYS} /></Field>}
              <div class="field wide"><Check id="au-f" checked={f.automation.followups} onValue={v => setAuto("followups", v)}>Alert me on the morning an approval or enquiry follow-up is due</Check></div>
            </div>
          </Panel>
          {api.mode === "demo" && <p class="hint">In demo mode nothing is sent. On your live site these run from the daily job described in the setup guide.</p>}
        </>}

        {tab === "import" && <ImportPanel />}

        {tab === "data" && <Panel title="Your data">
          <p class="muted">Download a full copy of everything in the app as a backup file. Do this once a month.</p>
          <div class="row"><Button onClick={backup}>Download backup</Button></div>
        </Panel>}
      </div>
      <div class={cx("save-bar", dirty && "show")}>
        <span>{dirty ? "You have unsaved changes." : "All changes saved."}</span>
        <div class="row"><Button kind="ghost" disabled={!dirty} onClick={() => setF(JSON.parse(JSON.stringify(settingsOf(data))))}>Discard</Button><Button kind="primary" disabled={!dirty || busy} onClick={save}>Save settings</Button></div>
      </div>
    </>
  );
}
