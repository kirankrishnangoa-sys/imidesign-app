// Business calculations: fees, invoices and GST, receivables, utilization, leave, project workflow.
import { num, round2, parseDate, today, iso, daysBetween, addDays, isWeekend, finYear, clamp } from "./format.js";

/** drawing disciplines for marine and subsea projects; added to saved discipline lists too */
export const MARINE_DISCIPLINES = [["MA", "Marine: general"], ["SC", "Marine: subsea cable"], ["SP", "Marine: submarine pipeline"], ["LF", "Marine: landfall / HDD"], ["MS", "Marine: hydrographic and geotechnical survey"]];
export const MARINE_CODES = new Set(MARINE_DISCIPLINES.map(x => x[0]));
/** a marine project: its type, or its name or title mentions marine, subsea or submarine work */
export const isMarineProject = p => p?.project_type === "Marine & port" || /\b(marine|subsea|submarine|offshore|landfall|outfall|intake|jetty|port)\b/i.test(`${p?.name || ""} ${p?.title || ""}`);
export const DEFAULT_SETTINGS = {
  name: "IMI Design", legal_name: "IMI Design, a division of Infra Marine Innovations LLP", tagline: "MEPF Design Consultants",
  address: "S6, Second Floor, Karma Point", city: "Vasco da Gama", state_code: "30", pincode: "403802",
  gstin: "", pan: "", coa_reg: "", email: "projects@imidesign.in", phone: "+91 94057 07777", website: "imidesign.in",
  app_url: "https://app.imidesign.in",
  logo: "", signature: "", signatory: "", signatory_title: "Authorised Signatory",
  bank_account_name: "", bank_name: "", bank_account: "", bank_ifsc: "", bank_branch: "", upi_id: "",
  currency: "INR", tax_mode: "gst", tax_rate: 18, sac: "998321", round_off: true,
  invoice_prefix: "INV/{FY}/", invoice_serial: "year", gst_filing: "quarterly", sac_description: "Engineering services", quotation_prefix: "QT/{FY}/", oc_prefix: "OC/{FY}/", certificate_prefix: "CC/{FY}/",
  payment_terms: 15, quotation_validity: 30, revisions_included: 2, change_fee: 15000,
  invoice_notes: "Thank you for your business.",
  invoice_terms: "Payment is due within the period stated above. Please quote the invoice number with your payment. TDS, if deducted, should be reported against our PAN.",
  quotation_terms: "Fees are exclusive of GST, which will be charged at the prevailing rate.\nEach stage's fee is invoiced when that stage is complete; work on the next stage begins once the previous invoice is paid.\nThe number of design revisions included in each stage is stated above. Further revisions requested by the client are charged separately.\nOut-of-pocket expenses such as travel outside the city, printing beyond three sets and statutory approval fees are reimbursable at actuals.\nThis quotation is valid until the date stated above.",
  oc_terms: "We confirm our appointment for the services described in the referenced quotation, on the fees and terms stated there. Work begins on receipt of the advance, where applicable.",
  certificate_text: "This is to certify that the {project_type} project \"{project}\" at {location}, undertaken for {client}, has been completed under our supervision in accordance with the approved drawings and specifications.\n\nThe works were completed on {completion_date}.\n\nThis certificate is issued at the request of the client for their records.",
  accent: "#0e1a2b", fy_start_month: 4,
  iso19650: true, originator_code: "IMI", review_url: "",
  building_code: "nbcs2026",   // cited on calculation sheets: nbcs2026 (SP 7:2026) or nbc2016
  // quick fee calculator for quotations: rates are left empty until the firm fills them in (Settings → Quotations & documents)
  fee_rates: [
    { service: "Villa plumbing design", basis: "sqft", rate: "", minimum: "", type: "Villa", scope: "Plumbing design: water demand and storage calculation, underground sump and overhead tank, transfer and booster pumps, hot and cold water distribution with solar water heating, soil, waste, vent and rainwater stacks, inspection chambers and the underground network, enlarged toilet and kitchen details, general notes and standard details." },
    { service: "Building plumbing design (apartments, mixed use)", basis: "sqft", rate: "", minimum: "", type: "Residential", scope: "Plumbing design: water demand and storage calculation, sump, overhead tank and pumps, floor-wise water supply, soil, waste, vent and rainwater stacks, inspection chambers and the underground network, enlarged toilet and kitchen details, general notes and standard details." },
    { service: "Fire protection design and fire NOC drawings", basis: "sqft", rate: "", minimum: "", type: "", scope: "Fire protection design to NBC 2016 Part 4: downcomer or wet riser with landing valves, hose reels, sprinklers by hazard class, fire water tank and pumps, fire brigade inlet, hydraulic isometrics, and the drawings for the fire NOC application, revised if the department raises queries." },
    { service: "Fire alarm design", basis: "sqft", rate: "", minimum: "", type: "", scope: "Fire detection and alarm design to IS 2189: detectors, manual call points, sounders, panel location and cabling layout." },
    { service: "Shop fire NOC drawings", basis: "unit", rate: "", minimum: "", type: "Retail", scope: "Fire safety drawings for the shop's fire NOC: extinguishers, exit signage, and any detection or hose reel the shop needs for its size and use." },
    { service: "Plotted development infrastructure", basis: "plot", rate: "", minimum: "", type: "Infrastructure", scope: "Infrastructure design for the plotted layout in AutoCAD Civil 3D: road alignment, profiles and cross sections, U-drains and storm water, sewer lines and manholes, water supply mains and hydrants, street lighting layout, utility corridor and quantities." },
    { service: "Structural design", basis: "sqft", rate: "", minimum: "", type: "", scope: "Structural design: analysis and design of the structure, foundation, column, beam and slab drawings with reinforcement details, and structural notes." },
    { service: "MEP package (plumbing, HVAC and electrical)", basis: "sqft", rate: "", minimum: "", type: "", scope: "MEP design: plumbing and drainage, HVAC and ventilation, and electrical power and lighting, each with calculations, layouts, schematics and details, coordinated with each other and with the structure." },
    { service: "MEPF package (MEP and fire protection)", basis: "sqft", rate: "", minimum: "", type: "", scope: "MEPF design: plumbing and drainage, HVAC and ventilation, electrical, and fire protection and fire alarm with the fire NOC drawings, each with calculations, layouts, schematics and details, coordinated together." },
    { service: "HVAC design", basis: "sqft", rate: "", minimum: "", type: "", scope: "HVAC design: heat load calculations, system selection, duct and ventilation layouts, basement and toilet exhaust, and equipment schedules." },
    { service: "Electrical design", basis: "sqft", rate: "", minimum: "", type: "", scope: "Electrical design: connected and maximum demand load, load sanction documents, power and lighting layouts, single-line diagrams and DB schedules." }
  ],
  stage_template: [
    { name: "Advance on order confirmation", pct: 10, weeks: 0, kind: "advance", revisions: 0, deliverables: "" },
    { name: "Design Basis & Concept", pct: 15, weeks: 2, kind: "stage", revisions: 2, deliverables: "Brief and site study, design basis report, load estimates, system concept" },
    { name: "Detailed Design & Calculations", pct: 25, weeks: 4, kind: "stage", revisions: 2, deliverables: "Load calculations, system sizing, schematics and layouts" },
    { name: "Coordination & Authority Drawings", pct: 15, weeks: 3, kind: "stage", revisions: 1, deliverables: "Coordination with the architecture and structure, drawings for authority submissions such as the fire NOC" },
    { name: "GFC Drawings, BOQ & Specifications", pct: 25, weeks: 3, kind: "stage", revisions: 1, deliverables: "Good-for-construction drawings, BOQ and technical specifications" },
    { name: "Site Support & As-builts", pct: 10, weeks: 12, kind: "stage", revisions: 0, deliverables: "Answers to site queries, review of contractors' drawings, as-built drawings" }
  ],
  disciplines: [["M", "Mechanical / HVAC"], ["E", "Electrical"], ["P", "Plumbing"], ["F", "Fire protection"], ["S", "Structural"], ["PEB", "Pre-engineered building"], ["B", "BIM / coordination"], ["A", "Architectural (reference)"], ["G", "General"],
    ...MARINE_DISCIPLINES],
  leave_types: [{ name: "Casual", days: 12 }, { name: "Sick", days: 7 }, { name: "Earned", days: 15 }, { name: "Unpaid", days: 0 }],
  expense_categories: ["Travel & conveyance", "Site visit", "Printing & plotting", "Models & samples", "Software & subscriptions", "Meals", "Courier", "Other"],
  automation: { reminders: true, before_days: 3, on_due: true, after_days: [7, 14, 30], timesheet_nudge: true, nudge_day: 1, followups: true, reviews: true, review_delay_days: 1, review_reminder_days: 7 },
  email_templates: {
    invoice: { subject: "Invoice {number} for {project}", body: "Dear {client},\n\nPlease find attached invoice {number} for {amount}, for {project}. Payment is due by {due}.\n\nYou can also view your invoices and drawings at {link}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    reminder: { subject: "Reminder: invoice {number} is due", body: "Dear {client},\n\nThis is a friendly reminder that invoice {number} for {project} has {balance} outstanding, due on {due}. The invoice is attached for reference.\n\nIf you've already paid, thank you, and please share the payment reference so we can update our records.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    quotation: { subject: "Quotation {number}: {project}", body: "Dear {client},\n\nThank you for considering us for {project}. Please find our quotation {number} attached, with the scope, fees and stage-wise payment schedule.\n\nYou can review and accept it online at {link}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    order: { subject: "Order confirmation {number}: {project}", body: "Dear {client},\n\nThank you for confirming our appointment for {project}. Our order confirmation {number} is attached. Work begins on receipt of the advance, where applicable.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    transmittal: { subject: "Drawings issued: {project} ({number})", body: "Dear {client},\n\nPlease find attached our drawing issue sheet {number} for {project}. The drawings can be downloaded from {link}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    certificate: { subject: "{kind}: {project}", body: "Dear {client},\n\nPlease find attached the {kind} for {project}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    report: { subject: "{kind} {number}: {project}", body: "Dear {client},\n\nPlease find attached the {kind} for {project}, dated {date}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    bill: { subject: "Certificate for payment {number}: {project}", body: "Dear {client},\n\nPlease find attached our certificate for payment {number} for {contractor}'s running bill on {project}. The net amount payable to the contractor is {amount}.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    auto_reminder: { subject: "Reminder: invoice {number} is due", body: "Dear {client},\n\nThis is a friendly reminder that invoice {number} for {project} has {balance} outstanding, due on {due}.\n\nIf you've already paid, thank you, and please share the payment reference so we can update our records.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    reminder_before: { subject: "Invoice {number} is due on {due}", body: "Dear {client},\n\nA quick note that invoice {number} for {project}, {balance}, is due on {due}.\n\nThank you,\n{firm}" },
    review: { subject: "Would you review {firm} on Google?", body: "Dear {client},\n\nThank you for working with us on {project}. If you were happy with our work, a short Google review would help other people in Goa find us. It only takes a minute.\n\nIf anything could have been better, please reply to this email and tell us directly.\n\nRegards,\n{sender}\n{sender_title}{firm}" },
    review_reminder: { subject: "A quick reminder: your review of {firm}", body: "Dear {client},\n\nA gentle reminder in case our last email got buried. If you have a minute, a Google review of our work on {project} would mean a lot to a young practice like ours.\n\nThank you,\n{firm}" },
    invite: { subject: "Your project portal at {firm}", body: "Dear {client},\n\nYou can now follow {project} online: drawings, design approvals, invoices and site reports in one place.\n\nOpen {link} and choose \"Create an account\" using this email address ({email}).\n\nRegards,\n{sender}\n{sender_title}{firm}" }
  }
};
/** how each fee rate is charged */
export const FEE_BASIS = [["sqft", "per sq ft"], ["sqm", "per m²"], ["plot", "per plot"], ["unit", "per shop / flat"], ["lump", "lump sum"]];
/** project types offered when adding enquiries, quotations and projects */
export const PROJECT_TYPES = ["Residential", "Villa", "Apartments", "Commercial", "Office", "Retail", "Hospitality", "Healthcare", "Institutional", "Industrial", "Warehouse / PEB", "Infrastructure", "Marine & port", "Interior fit-out", "Plotting", "Other"];

// values saved by the first version of the app (an architecture template); replaced by IMI Design's own defaults
const LEGACY = { tagline: ["Architecture & Interiors", "MEP · Fire · Structural · PEB · BIM", "Plumbing · Fire Protection · MEP · Infrastructure", "MEP Engineering · Electrical · Plumbing · HVAC · Fire Protection · Infrastructure"], accent: ["#2d3b8c"], signatory_title: ["Principal Architect"] };
const LEGACY_STAGES = ["Advance on order confirmation", "Concept Design", "Schematic Design", "Design Development", "Working Drawings", "Site Coordination"];
const LEGACY_DISCIPLINES = ["A", "I", "S", "M", "L", "G"];
const FILL_IF_EMPTY = ["legal_name", "tagline", "address", "city", "pincode", "email", "phone", "website"];
export const settingsOf = data => {
  const saved = { ...(data.settings || {}) };
  for (const [k, v] of Object.entries(LEGACY)) if (v.includes(saved[k])) delete saved[k];
  for (const k of FILL_IF_EMPTY) if (saved[k] === "" || saved[k] == null) delete saved[k];
  if (Array.isArray(saved.stage_template) && saved.stage_template.map(x => x.name).join("|") === LEGACY_STAGES.join("|")) delete saved.stage_template;
  // rename the old BIM stage (keeping the firm's percentages, weeks and revisions)
  if (Array.isArray(saved.stage_template)) saved.stage_template = saved.stage_template.map(x => x.name === "BIM Modelling & Coordination" ? { ...x, name: "Coordination & Authority Drawings", deliverables: "Coordination with the architecture and structure, drawings for authority submissions such as the fire NOC" }
    : x.name === "Site Support & As-builts" && /model/.test(x.deliverables || "") ? { ...x, deliverables: "Answers to site queries, review of contractors' drawings, as-built drawings" } : x);
  if (Array.isArray(saved.disciplines) && saved.disciplines.map(x => x[0]).join("|") === LEGACY_DISCIPLINES.join("|")) delete saved.disciplines;
  // marine disciplines added in a later version appear in saved discipline lists too
  if (Array.isArray(saved.disciplines)) { const have = new Set(saved.disciplines.map(x => x[0])); saved.disciplines = [...saved.disciplines, ...MARINE_DISCIPLINES.filter(x => !have.has(x[0]))]; }
  const s = { ...DEFAULT_SETTINGS, ...saved };
  s.email_templates = { ...DEFAULT_SETTINGS.email_templates, ...(data.settings?.email_templates || {}) };
  s.automation = { ...DEFAULT_SETTINGS.automation, ...(data.settings?.automation || {}) };
  // fee services added in later versions appear in saved rate tables too, unless the firm removed them
  if (Array.isArray(data.settings?.fee_rates)) {
    const have = new Set(s.fee_rates.map(x => x.service)), removed = new Set(data.settings.fee_rates_removed || []);
    s.fee_rates = [...s.fee_rates, ...DEFAULT_SETTINGS.fee_rates.filter(x => !have.has(x.service) && !removed.has(x.service))];
  }
  return s;
};

export const STATUS = {
  active: ["Active", "accent"], hold: ["On hold", "warn"], complete: ["Complete", "good"], cancelled: ["Cancelled", "bad"]
};
export const HEALTH = { good: "On track", warn: "Burning fast", bad: "Over fee", none: "No fee set" };

export function elapsedOf(s, e) {
  const a = parseDate(s), b = parseDate(e); if (!a || !b) return null;
  const t = today(); if (t <= a) return 0; if (t >= b) return 1;
  return daysBetween(a, t) / Math.max(1, daysBetween(a, b));
}
export function healthOf(fee, spent, el) {
  if (!fee) return spent > 0 ? "bad" : "none";
  const b = spent / fee; if (b > 1) return "bad";
  if (el !== null && el !== undefined && b > el + 0.1) return "warn";
  return "good";
}
export const firmState = s => s.state_code || (s.gstin || "").slice(0, 2) || "";
export const clientState = c => (c?.state_code) || (c?.gstin || "").slice(0, 2) || "";

export function invoiceTotals(inv, s) {
  const lines = Array.isArray(inv?.lines) ? inv.lines : [];
  let sub = 0, taxable = 0;
  for (const l of lines) { const a = round2(num(l.amount)); sub += a; if (l.taxable !== false) taxable += a; }
  sub = round2(sub); taxable = round2(taxable);
  const rate = num(inv?.tax_rate);
  let cgst = 0, sgst = 0, igst = 0, tax = 0;
  const gst = (inv?.tax_mode || "gst") === "gst";
  const fs = firmState(s), pos = inv?.place_of_supply || fs;
  const intra = !gst || !fs || pos === fs;
  if (gst) {
    if (intra) { cgst = round2(taxable * rate / 200); sgst = round2(taxable * rate / 200); tax = round2(cgst + sgst); }
    else { igst = round2(taxable * rate / 100); tax = igst; }
  } else tax = round2(taxable * rate / 100);
  const raw = round2(sub + tax);
  const roundOff = s.round_off ? round2(Math.round(raw) - raw) : 0;
  return { sub, taxable, rate, cgst, sgst, igst, tax, roundOff, total: round2(raw + roundOff), intra, gst };
}

/** Build all lookups and derived numbers once per data change. */
export function buildIndex(data) {
  const s = settingsOf(data);
  const X = { s };
  const by = (arr, k = "id") => Object.fromEntries((arr || []).map(r => [r[k], r]));
  const group = (arr, k) => { const o = {}; for (const r of (arr || [])) (o[r[k]] ||= []).push(r); return o; };
  X.members = data.members || [];
  X.member = by(data.members);
  X.cost = Object.fromEntries((data.member_costs || []).map(c => [c.member_id, num(c.cost_rate)]));
  X.client = by(data.clients);
  X.contactsOf = group(data.client_contacts, "client_id");
  X.project = by(data.projects);
  X.quotation = by(data.quotations);
  X.phase = by(data.phases);
  X.phasesOf = group(data.phases, "project_id");
  for (const k in X.phasesOf) X.phasesOf[k].sort((a, b) => num(a.sort) - num(b.sort) || String(a.start_date || "").localeCompare(String(b.start_date || "")));
  X.milestone = by(data.milestones);
  X.milestonesOf = group(data.milestones, "phase_id");
  for (const k in X.milestonesOf) X.milestonesOf[k].sort((a, b) => (a.trigger === b.trigger ? 0 : a.trigger === "start" ? -1 : 1) || num(a.sort) - num(b.sort));
  X.file = by(data.files);
  X.drawing = by(data.drawings);
  X.revsOf = group(data.drawing_revisions, "drawing_id");
  for (const k in X.revsOf) X.revsOf[k].sort((a, b) => String(a.created_at || a.rev_date).localeCompare(String(b.created_at || b.rev_date)));
  X.invoice = by(data.invoices);

  // time
  const T = X.time = { phase: {}, project: {}, member: {}, projMember: {} };
  const add = (o, k, h, v, c) => { const x = o[k] ||= { hours: 0, value: 0, cost: 0 }; x.hours += h; x.value += v; x.cost += c; };
  for (const e of (data.time_entries || [])) {
    const h = num(e.hours); if (!h) continue;
    const m = X.member[e.member_id];
    const v = h * num(m?.bill_rate), c = h * (X.cost[e.member_id] || 0);
    if (e.phase_id) add(T.phase, e.phase_id, h, v, c);
    add(T.project, e.project_id, h, v, c);
    add(T.member, e.member_id, h, v, c);
    add(T.projMember, e.project_id + "|" + e.member_id, h, v, c);
  }
  X.expProject = {};
  for (const e of (data.expenses || [])) {
    if (!e.project_id || e.status === "rejected") continue;
    const o = X.expProject[e.project_id] ||= { total: 0, billable: 0, nonBillable: 0 };
    o.total += num(e.amount); if (e.billable) o.billable += num(e.amount); else o.nonBillable += num(e.amount);
  }

  // invoices and payments
  X.paymentsOf = group(data.payments, "invoice_id");
  X.inv = {}; X.invProject = {}; X.billedPhase = {};
  const t = today();
  for (const v of (data.invoices || [])) {
    const tt = invoiceTotals(v, s);
    const pays = X.paymentsOf[v.id] || [];
    const received = round2(pays.reduce((a, p) => a + num(p.amount), 0));
    const tds = round2(pays.reduce((a, p) => a + num(p.tds), 0));
    const settled = round2(received + tds);
    const balance = v.status === "issued" ? round2(Math.max(0, tt.total - settled)) : 0;
    let state = v.status;
    if (v.status === "issued") {
      if (balance <= 0.5) state = "paid";
      else if (v.due_date && parseDate(v.due_date) < t) state = settled > 0 ? "partial-overdue" : "overdue";
      else state = settled > 0 ? "partial" : "unpaid";
    }
    X.inv[v.id] = { ...tt, received, tds, settled, balance, state };
    if (v.status !== "cancelled") for (const l of (v.lines || [])) if (l.phase_id) X.billedPhase[l.phase_id] = (X.billedPhase[l.phase_id] || 0) + num(l.amount);
    if (v.status === "issued" && v.project_id) {
      const o = X.invProject[v.project_id] ||= { invoiced: 0, received: 0, balance: 0, fees: 0 };
      o.invoiced += tt.sub; o.received += settled; o.balance += balance;
      o.fees += (v.lines || []).filter(l => l.phase_id).reduce((a, l) => a + num(l.amount), 0);
    }
  }

  /* ---------- workflow: payment milestones and phase locks ---------- */
  X.msState = m => {
    if (!m.invoice_id) return "pending";
    const v = X.invoice[m.invoice_id];
    if (!v || v.status === "cancelled") return "pending";
    if (v.status === "draft") return "drafted";
    return X.inv[v.id].state === "paid" ? "paid" : "awaiting";
  };
  X.flow = {}; // phase id -> { state, reason, unlocked, eligible, ms: [...] }
  for (const pid of Object.keys(X.phasesOf)) {
    let gateOk = true, gateReason = "";
    for (const f of X.phasesOf[pid]) {
      const ms = (X.milestonesOf[f.id] || []).map(m => ({ ...m, state: X.msState(m) }));
      const startMs = ms.filter(m => m.trigger === "start"), doneMs = ms.filter(m => m.trigger === "complete");
      const startPaid = startMs.every(m => m.state === "paid");
      const allPaid = ms.every(m => m.state === "paid");
      const eligible = gateOk;                            // earlier phases done and paid
      const unlocked = !!f.unlock_override || (eligible && startPaid);
      let state, reason = "";
      if (f.achieved_on) {
        state = allPaid ? "closed" : doneMs.some(m => m.state === "pending" || m.state === "drafted") ? "to_invoice" : "awaiting_payment";
      } else if (unlocked) state = "open";
      else {
        state = "locked";
        if (!eligible) reason = gateReason;
        else { const m = startMs.find(m => m.state !== "paid"); reason = m ? `${m.name} ${m.state === "pending" ? "not yet invoiced" : m.state === "drafted" ? "invoice not yet sent" : "not yet paid"}` : ""; }
      }
      X.flow[f.id] = { state, reason, unlocked, eligible, ms, override: !!f.unlock_override };
      // the gate for the next phase
      if (gateOk) {
        if (!f.achieved_on) { gateOk = false; gateReason = `Waiting for ${f.name} to be completed`; }
        else if (!allPaid) {
          gateOk = false;
          const m = ms.find(m => m.state !== "paid");
          const v = m && X.invoice[m.invoice_id];
          gateReason = m.state === "pending" || m.state === "drafted" ? `${f.name} not yet invoiced` : `Waiting for payment of ${v?.number || f.name}`;
        }
      }
    }
  }
  X.phaseOpen = phaseId => { const fl = X.flow[phaseId]; return !fl || fl.state === "open" || fl.override; };
  X.dueMilestones = projectId => {
    const out = [];
    for (const f of (X.phasesOf[projectId] || [])) {
      const fl = X.flow[f.id]; if (!fl) continue;
      for (const m of fl.ms) {
        if (m.state !== "pending") continue;
        if (m.trigger === "start" && (fl.eligible || fl.override)) out.push(m);
        if (m.trigger === "complete" && f.achieved_on) out.push(m);
      }
    }
    return out;
  };
  // change requests and revisions
  X.crsOf = group(data.change_requests, "project_id");
  X.revisionsUsed = phaseId => (data.change_requests || []).filter(c => c.phase_id === phaseId && c.status !== "rejected").length;
  X.unbilledCRs = projectId => (X.crsOf[projectId] || []).filter(c => c.chargeable && num(c.fee) > 0 && ["approved", "in_progress", "done"].includes(c.status) && !(c.invoice_id && X.invoice[c.invoice_id] && X.invoice[c.invoice_id].status !== "cancelled"));

  X.phaseStats = (f) => {
    const tm = T.phase[f.id] || { hours: 0, value: 0, cost: 0 };
    const fee = num(f.fee), el = elapsedOf(f.start_date, f.end_date);
    return { fee, hours: tm.hours, spent: tm.value, cost: tm.cost, billed: X.billedPhase[f.id] || 0, el, health: healthOf(fee, tm.value, el) };
  };
  X.projStats = (p) => {
    let fee = 0, s0 = null, e0 = null, contract = 0, paidMs = 0;
    for (const f of (X.phasesOf[p.id] || [])) {
      fee += num(f.fee);
      if (f.start_date && (!s0 || f.start_date < s0)) s0 = f.start_date;
      if (f.end_date && (!e0 || f.end_date > e0)) e0 = f.end_date;
      for (const m of (X.flow[f.id]?.ms || [])) { contract += num(m.amount); if (m.state === "paid") paidMs += num(m.amount); }
    }
    const tm = T.project[p.id] || { hours: 0, value: 0, cost: 0 };
    const ex = X.expProject[p.id] || { total: 0, billable: 0, nonBillable: 0 };
    const iv = X.invProject[p.id] || { invoiced: 0, received: 0, balance: 0, fees: 0 };
    const el = elapsedOf(s0, e0), cost = tm.cost + ex.nonBillable;
    const phases = X.phasesOf[p.id] || [];
    const current = phases.find(f => !f.achieved_on) || null;
    return { fee, contract: contract || fee, paidMs, hours: tm.hours, spent: tm.value, labourCost: tm.cost, cost, expenses: ex, invoiced: iv.invoiced, received: iv.received, balance: iv.balance,
      profit: iv.invoiced - cost, start: s0, end: e0, el, health: healthOf(fee, tm.value, el), current, currentFlow: current ? X.flow[current.id] : null,
      done: phases.filter(f => f.achieved_on).length, total: phases.length };
  };

  // holidays & leave
  X.holiday = new Set((data.holidays || []).map(h => h.holiday_date));
  X.leaveDays = (l) => {
    const a = parseDate(l.start_date), b = parseDate(l.end_date); if (!a || !b) return 0;
    if (l.half_day) return 0.5;
    let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) if (!isWeekend(d) && !X.holiday.has(iso(d))) n++;
    return n;
  };
  X.workdays = (from, to) => { let n = 0; for (let d = parseDate(from); d <= parseDate(to); d = addDays(d, 1)) if (!isWeekend(d) && !X.holiday.has(iso(d))) n++; return n; };
  X.leaveDaysIn = (memberId, from, to) => {
    let n = 0;
    for (const l of (data.leaves || [])) {
      if (l.member_id !== memberId || l.status !== "approved" || l.end_date < from || l.start_date > to) continue;
      if (l.half_day) { n += 0.5; continue; }
      const a = parseDate(l.start_date > from ? l.start_date : from), b = parseDate(l.end_date < to ? l.end_date : to);
      for (let d = a; d <= b; d = addDays(d, 1)) if (!isWeekend(d) && !X.holiday.has(iso(d))) n++;
    }
    return n;
  };
  X.utilization = (memberId, from, to) => {
    const m = X.member[memberId]; const perDay = num(m?.capacity || 40) / 5;
    const avail = Math.max(0, (X.workdays(from, to) - X.leaveDaysIn(memberId, from, to)) * perDay);
    let logged = 0, value = 0;
    for (const e of (data.time_entries || [])) if (e.member_id === memberId && e.work_date >= from && e.work_date <= to) { logged += num(e.hours); value += num(e.hours) * num(m?.bill_rate); }
    return { logged, avail, value, util: avail ? logged / avail : null };
  };
  X.leaveBalance = (memberId, year = today().getFullYear()) => {
    const out = {};
    for (const t of s.leave_types) out[t.name] = { allowed: num(t.days), taken: 0, pending: 0 };
    for (const l of (data.leaves || [])) {
      if (l.member_id !== memberId || !String(l.start_date).startsWith(String(year))) continue;
      const o = out[l.leave_type] ||= { allowed: 0, taken: 0, pending: 0 };
      if (l.status === "approved") o.taken += X.leaveDays(l); else if (l.status === "pending") o.pending += X.leaveDays(l);
    }
    return out;
  };
  X.onLeave = (memberId, dateIso) => (data.leaves || []).find(l => l.member_id === memberId && l.status === "approved" && l.start_date <= dateIso && l.end_date >= dateIso);
  X.aging = () => {
    const b = { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0 };
    for (const v of (data.invoices || [])) {
      const x = X.inv[v.id]; if (!x || v.status !== "issued" || x.balance <= 0) continue;
      const late = v.due_date ? daysBetween(v.due_date, iso(t)) : 0;
      if (late <= 0) b.current += x.balance; else if (late <= 30) b.d30 += x.balance; else if (late <= 60) b.d60 += x.balance; else if (late <= 90) b.d90 += x.balance; else b.d90p += x.balance;
    }
    return b;
  };
  X.fy = finYear(t, num(s.fy_start_month) || 4);
  return X;
}

/** next serial for a prefix such as "INV/{FY}/" across existing numbers */
// running = true keeps one serial across financial years: IMI/25-26/001, then IMI/26-27/002
export function nextNumber(prefixTpl, existing, fyShort, running = false, startAt = 1) {
  const tpl = String(prefixTpl || "");
  const pre = tpl.replace("{FY}", fyShort).replace("{YYYY}", String(today().getFullYear()));
  let max = 0;
  if (running) {
    const rx = new RegExp("^" + tpl.split(/(\{FY\}|\{YYYY\})/).map(x => x === "{FY}" ? "(?:\\d{2}-\\d{2}|\\d{4})" : x === "{YYYY}" ? "\\d{4}" : x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("") + "(\\d+)$");
    for (const n of existing) { const m = String(n || "").trim().match(rx); if (m) max = Math.max(max, parseInt(m[1], 10)); }
  } else for (const n of existing) { const s = String(n || ""); if (s.startsWith(pre)) { const k = parseInt(s.slice(pre.length), 10); if (k > max) max = k; } }
  return pre + String(Math.max(max + 1, Math.floor(num(startAt)) || 1)).padStart(3, "0");
}
/** the next invoice number for an invoice dated `dateIso`, using the financial year of that date */
export function nextInvoiceNumber(s, invoices, dateIso, exceptId) {
  const d = parseDate(dateIso) || today();
  const fy = finYear(d, num(s.fy_start_month) || 4).short;
  // invoices already issued outside the app: start that financial year's serial further on
  const start = s.invoice_start_fy === fy ? num(s.invoice_start_no) : 1;
  return nextNumber(s.invoice_prefix, invoices.filter(v => !exceptId || v.id !== exceptId).map(v => v.number), fy, s.invoice_serial === "running", start);
}
export function nextProjectNumber(projects) {
  const yy = String(today().getFullYear()).slice(2);
  let max = 0;
  for (const p of projects) { const s = String(p.number || ""); if (s.startsWith(yy) && s.length === 4) max = Math.max(max, parseInt(s.slice(2), 10) || 0); }
  return yy + String(max + 1).padStart(2, "0");
}
/** per-project serial such as CR-03, SVR-02 */
export function nextLocal(prefix, existing) {
  let max = 0;
  for (const n of existing) { const s = String(n || ""); if (s.startsWith(prefix)) max = Math.max(max, parseInt(s.slice(prefix.length), 10) || 0); }
  return prefix + String(max + 1).padStart(2, "0");
}

/** lay stages end to end from a start date and split a total fee by their percentages */
export function stagesFromTemplate(template, totalFee, startIso) {
  let d = parseDate(startIso) || today();
  let assigned = 0;
  const list = template.map(t => ({ ...t }));
  return list.map((t, i) => {
    let fee = Math.round(num(totalFee) * num(t.pct) / 100);
    if (i === list.length - 1) fee = Math.round(num(totalFee)) - assigned;
    assigned += fee;
    if (t.kind === "advance") return { ...t, fee, start_date: iso(d), end_date: iso(d) };
    const s = d, e = addDays(d, Math.max(1, num(t.weeks)) * 7 - 1); d = addDays(e, 1);
    return { ...t, fee, start_date: iso(s), end_date: iso(e) };
  });
}
export const clampPct = v => clamp(num(v), 0, 100);
