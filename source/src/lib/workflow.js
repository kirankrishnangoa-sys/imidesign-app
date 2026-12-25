// The practice workflow: quotation → order confirmation → project → milestones → invoices → payment → next phase.
import { S, db, toast } from "./store.js";
import { num, todayIso, addDaysIso, round2 } from "./format.js";
import { nextNumber, nextInvoiceNumber, nextProjectNumber, stagesFromTemplate, clientState, firmState } from "./calc.js";

export function log(project_id, client_id, kind, text) {
  return db.quiet("activity", { project_id: project_id || null, client_id: client_id || null, kind, text, actor: S.me?.name || S.contact?.name || "Team", at: new Date().toISOString() });
}

/** lines for a set of payment milestones and chargeable change requests */
export function linesFor(milestones, crs) {
  const X = S.X, sac = X.s.sac;
  return [
    ...milestones.map(m => ({ milestone_id: m.id, phase_id: m.phase_id, description: `${X.phase[m.phase_id]?.name || "Stage"}: ${m.name}`, sac, amount: round2(num(m.amount)), taxable: true })),
    ...crs.map(c => ({ change_request_id: c.id, description: `Additional design service, ${c.number}: ${c.title}`, sac, amount: round2(num(c.fee)), taxable: true }))
  ];
}

/** create a draft invoice for milestones (and optionally change requests) inside a batch */
async function draftInvoice(api, project, milestones, crs) {
  const X = S.X, s = X.s, client = X.client[project.client_id];
  const number = nextInvoiceNumber(s, S.data.invoices, todayIso());
  const row = { number, project_id: project.id, client_id: project.client_id, issue_date: todayIso(), due_date: addDaysIso(todayIso(), num(s.payment_terms) || 15),
    status: "draft", tax_rate: s.tax_mode === "none" ? 0 : num(s.tax_rate), tax_mode: s.tax_mode === "none" ? "simple" : s.tax_mode,
    place_of_supply: clientState(client) || firmState(s), lines: linesFor(milestones, crs), notes: s.invoice_notes || null };
  const inv = await api.insert("invoices", row);
  S.data.invoices.push(inv); // so the next number in the same batch moves on
  for (const m of milestones) await api.update("milestones", m.id, { invoice_id: inv.id });
  for (const c of crs) await api.update("change_requests", c.id, { invoice_id: inv.id });
  await api.insert("activity", { project_id: project.id, client_id: project.client_id, kind: "invoice", text: `Invoice ${number} drafted: ${milestones.map(m => `${X.phase[m.phase_id]?.name} (${m.name})`).concat(crs.map(c => c.number)).join(", ")}`, actor: S.me?.name || "Team", at: new Date().toISOString() });
  return inv.id;
}

/** draft invoices for every milestone that has become due on a project; returns the new invoice ids */
export async function raiseDue(projectId, { includeCRs = true, quietly = false } = {}) {
  const X = S.X, p = X.project[projectId];
  if (!p) return [];
  const due = X.dueMilestones(projectId);
  if (!due.length) return [];
  const crs = includeCRs ? X.unbilledCRs(projectId) : [];
  const ids = await db.batch(async api => {
    // one invoice per phase so each stage's payment can be tracked on its own
    const byPhase = {};
    for (const m of due) (byPhase[m.phase_id] ||= []).push(m);
    const out = []; let first = true;
    for (const list of Object.values(byPhase)) { out.push(await draftInvoice(api, p, list, first ? crs : [])); first = false; }
    return out;
  }, quietly ? undefined : `${due.length > 1 ? "Invoices" : "Invoice"} drafted for review`);
  return ids || [];
}

/** a phase's work is complete: record it and draft its invoice */
export async function markAchieved(phase, onDate = todayIso()) {
  const X = S.X;
  if (!X.phaseOpen(phase.id)) { toast("This phase is locked. Unlock it first.", true); return null; }
  const ok = await db.update("phases", phase.id, { achieved_on: onDate });
  if (!ok) return null;
  const p = X.project[phase.project_id];
  log(p.id, p.client_id, "phase", `${phase.name} marked complete`);
  const ids = await raiseDue(p.id, { quietly: true });
  toast(ids.length ? `${phase.name} complete. Invoice drafted: review and send it.` : `${phase.name} marked complete`);
  return ids[0] || null;
}
export async function undoAchieved(phase) {
  const fl = S.X.flow[phase.id];
  if (fl?.ms.some(m => m.trigger === "complete" && ["awaiting", "paid"].includes(m.state))) { toast("This phase's invoice has already been issued. Cancel the invoice first.", true); return; }
  // drop draft invoices raised for it
  await db.batch(async api => {
    for (const m of fl?.ms || []) if (m.trigger === "complete" && m.state === "drafted") { await api.remove("invoices", m.invoice_id); await api.update("milestones", m.id, { invoice_id: null }); }
    await api.update("phases", phase.id, { achieved_on: null });
    return true;
  }, `${phase.name} reopened`);
}
export async function overrideLock(phase, reason) {
  const p = S.X.project[phase.project_id];
  const ok = await db.update("phases", phase.id, { unlock_override: reason || "Unlocked by admin", unlocked_by: S.me?.id || null }, `${phase.name} unlocked`);
  if (ok) log(p.id, p.client_id, "phase", `${phase.name} unlocked by ${S.me?.name}: ${reason}`);
}
export async function clearOverride(phase) { await db.update("phases", phase.id, { unlock_override: null, unlocked_by: null }, "Lock restored"); }

/** after a payment: draft any advance now due, and report phases that opened */
export async function afterPayment(projectId, openBefore) {
  const X = S.X; if (!projectId) return;
  const opened = (X.phasesOf[projectId] || []).filter(f => X.flow[f.id]?.state === "open" && !openBefore.has(f.id));
  const p = X.project[projectId];
  for (const f of opened) log(projectId, p?.client_id, "phase", `${f.name} unlocked: payment received`);
  const ids = await raiseDue(projectId, { includeCRs: false, quietly: true });
  if (opened.length) toast(`Payment recorded. ${opened.map(f => f.name).join(", ")} is now open.`);
  else if (ids.length) toast("Payment recorded. The next advance invoice is drafted.");
}
export const openPhaseIds = projectId => new Set((S.X.phasesOf[projectId] || []).filter(f => S.X.flow[f.id]?.state === "open").map(f => f.id));

/** quotation accepted by client → order confirmation */
export async function issueOC(q, f) {
  const r = await db.update("quotations", q.id, { status: "confirmed", oc_number: f.oc_number, oc_date: f.oc_date, client_ref: f.client_ref || null, oc_notes: f.oc_notes || null }, `Order confirmation ${f.oc_number} issued`);
  if (r) log(null, q.client_id, "order", `Order confirmation ${f.oc_number} issued for ${q.title}`);
  if (r) for (const e of (S.data.enquiries || []).filter(e => e.quotation_id === q.id && e.status !== "won")) await db.update("enquiries", e.id, { status: "won" });
  return r;
}

/** order confirmation → project with phases, payment milestones and the advance invoice */
export async function convertToProject(q, { number, start, manager_id }) {
  const X = S.X;
  const stages = stagesFromTemplate(q.stages || [], num(q.total_fee), start);
  const pid = await db.batch(async api => {
    const proj = await api.insert("projects", { number, name: q.title, client_id: q.client_id, quotation_id: q.id, status: "active", color: (S.data.projects.length % 6) + 1,
      location: q.location || null, project_type: q.project_type || null, built_up_area: q.built_up_area || null, area_unit: q.area_unit || "sq ft",
      manager_id: manager_id || S.me?.id || null, start_date: start, notes: q.scope || null });
    let sort = 0, first = null; const advances = [];
    for (const st of stages) {
      if (st.kind === "advance") { advances.push(st); continue; }
      const ph = await api.insert("phases", { project_id: proj.id, name: st.name, sort: sort++, fee: st.fee, start_date: st.start_date, end_date: st.end_date, deliverables: st.deliverables || null, revisions_included: num(st.revisions ?? X.s.revisions_included) });
      if (!first) first = ph;
      if (st.fee > 0) await api.insert("milestones", { project_id: proj.id, phase_id: ph.id, name: "On completion", amount: st.fee, trigger: "complete", sort: 1 });
    }
    if (first) for (const a of advances) if (a.fee > 0) await api.insert("milestones", { project_id: proj.id, phase_id: first.id, name: a.name, amount: a.fee, trigger: "start", sort: 0 });
    await api.update("quotations", q.id, { project_id: proj.id, status: "confirmed" });
    await api.insert("activity", { project_id: proj.id, client_id: q.client_id, kind: "project", text: `Project created from ${q.oc_number || q.number}`, actor: S.me?.name || "Team", at: new Date().toISOString() });
    return proj.id;
  }, "Project created");
  if (pid) await raiseDue(pid, { quietly: true });
  return pid;
}

/** default number for the next project */
export const suggestProjectNumber = () => nextProjectNumber(S.data.projects);

/** bill approved chargeable change requests on their own invoice */
export async function invoiceChanges(projectId) {
  const X = S.X, p = X.project[projectId], crs = X.unbilledCRs(projectId);
  if (!p || !crs.length) return null;
  const ids = await db.batch(async api => [await draftInvoice(api, p, [], crs)], "Invoice drafted for change requests");
  return ids?.[0] || null;
}

/** a project created directly (not from a quotation), optionally with the standard stages */
export async function createProject(row, { totalFee, start, useTemplate }) {
  const X = S.X;
  const pid = await db.batch(async api => {
    const proj = await api.insert("projects", { ...row, start_date: start || null });
    if (useTemplate) {
      const stages = stagesFromTemplate(X.s.stage_template, num(totalFee), start);
      let sort = 0, first = null; const adv = [];
      for (const st of stages) {
        if (st.kind === "advance") { adv.push(st); continue; }
        const ph = await api.insert("phases", { project_id: proj.id, name: st.name, sort: sort++, fee: st.fee, start_date: st.start_date, end_date: st.end_date, deliverables: st.deliverables || null, revisions_included: num(st.revisions ?? X.s.revisions_included) });
        if (!first) first = ph;
        if (st.fee > 0) await api.insert("milestones", { project_id: proj.id, phase_id: ph.id, name: "On completion", amount: st.fee, trigger: "complete", sort: 1 });
      }
      if (first) for (const a of adv) if (a.fee > 0) await api.insert("milestones", { project_id: proj.id, phase_id: first.id, name: a.name, amount: a.fee, trigger: "start", sort: 0 });
    }
    await api.insert("activity", { project_id: proj.id, client_id: row.client_id, kind: "project", text: "Project created", actor: S.me?.name || "Team", at: new Date().toISOString() });
    return proj.id;
  }, "Project created");
  if (pid && useTemplate) await raiseDue(pid, { quietly: true });
  return pid;
}
