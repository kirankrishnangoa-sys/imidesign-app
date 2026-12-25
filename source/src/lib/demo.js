// Demo backend: keeps data in this browser so the app can be tried without a server.
import { iso, today, addDays, mondayOf, uid, round2, finYear } from "./format.js";
import { DEFAULT_SETTINGS } from "./calc.js";
import BLOG_SEED from "./blog-seed.json";
import PROJECTS_SEED from "./projects-seed.json";
const seedCompetitors = () => [
  { id: "cp1", name: "SES MEP Consultants (Saijeet Engineering Services)", kind: "goa", location: "Ponda, Goa", website: "https://www.sesengineering.in", services: ["MEP", "Electrical", "HVAC", "Plumbing", "Fire fighting"], claims: "Website says 34+ years in Goa and 200+ projects across Goa.", threat: "high", rating: null, reviews: null, checked_on: null, history: [] },
  { id: "cp2", name: "Trilateral Consulting MEP Engineers", kind: "goa", location: "Goa (Sangolda) and Sawantwadi", website: "https://trilateralconsultants.in", services: ["Plumbing", "Fire fighting", "Fire NOC", "HVAC", "Electrical"], claims: "Founded 2021, 40+ projects.", threat: "high", rating: null, reviews: null, checked_on: null, history: [] },
  { id: "cp3", name: "PillarPlus", kind: "online", location: "Jaipur (online)", website: "https://pillarplus.com/mep-consultant-in-goa/", services: ["MEP drawings", "BOQ"], claims: "Software-made MEP drawings sold per project.", threat: "medium", rating: null, reviews: null, checked_on: null, history: [] },
];
const seedMeetings = () => {
  const at = (days, h, m = 0) => { const x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, m, 0, 0); return x.toISOString(); };
  return [
    { id: "mt1", title: "Design review with the client", kind: "online", starts_at: at(0, 16), duration_min: 45, meeting_link: "https://meet.google.com/abc-defg-hij", client_id: "c1", project_id: "p1", guests: [{ name: "Peter Mascarenhas", email: "peter@example.com" }], member_ids: ["m1", "m2"], notes: "Go through the revised plumbing layouts.", status: "scheduled", remind_min: 30, sequence: 0, invite_sent_at: at(-1, 10), created_at: at(-1, 10), updated_at: at(-1, 10) },
    { id: "mt2", title: "Site visit: pump room location", kind: "site", starts_at: at(2, 10, 30), duration_min: 90, location: "Aldona, Bardez, Goa", client_id: "c1", project_id: "p1", guests: [{ name: "Peter Mascarenhas", email: "peter@example.com" }], member_ids: ["m1"], notes: "", status: "scheduled", remind_min: 60, sequence: 0, created_at: at(-1, 10), updated_at: at(-1, 10) },
    { id: "mt3", title: "Fee discussion at our office", kind: "office", starts_at: at(5, 11), duration_min: 60, location: "S6, Second Floor, Karma Point, Vasco da Gama, Goa 403802", client_id: null, guests: [{ name: "New client", email: "client@example.com" }], member_ids: ["m1"], status: "scheduled", remind_min: 30, sequence: 0, created_at: at(-2, 10), updated_at: at(-2, 10) },
  ];
};
const seedProjects = () => PROJECTS_SEED.map((p, i) => ({ id: "sp-" + (i + 1), ...p, created_at: p.updated_at }));

const KEY = "practice-ledger-demo-v5";
let memory = null;
const read = () => { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : memory; } catch { return memory; } };
const save = db => { memory = db; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
const clone = x => JSON.parse(JSON.stringify(x));

export function createDemoApi() {
  let db = read();
  if (!db || db.v !== 5) { db = seed(); save(db); }
  if (!db.site_projects) { db.site_projects = seedProjects(); save(db); }
  if (!db.meetings) { db.meetings = seedMeetings(); save(db); }
  if (!db.calendar_feeds) { db.calendar_feeds = []; save(db); }
  if (!db.calc_sheets) { db.calc_sheets = []; save(db); }
  if (!db.leads) { db.leads = []; save(db); }
  if (!db.competitors) { db.competitors = seedCompetitors(); save(db); }
  const keyOf = t => (t === "member_costs" || t === "calendar_feeds" ? "member_id" : "id");
  const authCbs = [];
  const me = () => db.session;
  const myClientIds = () => db.client_contacts.filter(c => c.user_id === me() && c.portal_access).map(c => c.client_id);
  const isMyProject = pid => { const p = db.projects.find(x => x.id === pid); return !!p && myClientIds().includes(p.client_id); };
  const api = {
    mode: "demo",
    async getSession() { return { user: { id: db.session, email: (db.members.find(m => m.user_id === db.session) || db.client_contacts.find(c => c.user_id === db.session))?.email || "demo@example.com" } }; },
    onAuth(cb) { authCbs.push(cb); return () => {}; },
    async signIn() {}, async signUp() { return { needsConfirm: false }; }, async resetPassword() {}, async updatePassword() {},
    async signOut() { db = seed(); save(db); location.reload(); },
    async switchUser(userId) { db.session = userId; save(db); },
    async loadAll() {
      const out = {};
      for (const k of Object.keys(db)) if (!["session", "blobs", "v"].includes(k)) out[k] = clone(db[k]);
      // the client portal sees only what the database rules would show
      if (!db.members.some(m => m.user_id === me())) {
        const cids = myClientIds();
        const pids = db.projects.filter(p => cids.includes(p.client_id)).map(p => p.id);
        const shared = db.transmittals.filter(t => t.shared_with_client && pids.includes(t.project_id));
        const revIds = new Set(shared.flatMap(t => t.items.map(i => i.rev_id))), dwgIds = new Set(shared.flatMap(t => t.items.map(i => i.drawing_id)));
        const empty = ["members", "member_costs", "tasks", "time_entries", "leaves", "holidays", "expenses", "email_log"];
        for (const k of empty) out[k] = [];
        out.clients = out.clients.filter(c => cids.includes(c.id));
        out.client_contacts = out.client_contacts.filter(c => cids.includes(c.client_id));
        out.quotations = out.quotations.filter(q => cids.includes(q.client_id) && q.status !== "draft");
        out.projects = out.projects.filter(p => pids.includes(p.id));
        for (const k of ["phases", "milestones", "change_requests"]) out[k] = out[k].filter(r => pids.includes(r.project_id));
        out.design_rounds = out.design_rounds.filter(r => pids.includes(r.project_id) && r.shared_with_client && r.status !== "draft");
        out.invoices = out.invoices.filter(v => cids.includes(v.client_id) && v.status === "issued");
        const invIds = new Set(out.invoices.map(v => v.id));
        out.payments = out.payments.filter(p => invIds.has(p.invoice_id));
        out.transmittals = shared.map(clone);
        out.drawings = out.drawings.filter(d => dwgIds.has(d.id));
        out.drawing_revisions = out.drawing_revisions.filter(r => revIds.has(r.id));
        const fileIds = new Set(out.drawing_revisions.map(r => r.file_id));
        out.files = out.files.filter(f => fileIds.has(f.id) || (f.shared_with_client && pids.includes(f.project_id)));
        out.site_visits = out.site_visits.filter(v => v.shared_with_client && pids.includes(v.project_id));
        out.certificates = out.certificates.filter(c => c.shared_with_client && pids.includes(c.project_id));
        out.activity = out.activity.filter(a => pids.includes(a.project_id) || cids.includes(a.client_id));
        for (const k of ["enquiries", "partners", "project_partners", "partner_payments", "tenders", "allocations", "notifications", "reminders_sent", "blog_posts", "site_projects", "site_publishes", "meetings", "calendar_feeds", "competitors", "calc_sheets", "leads"]) out[k] = [];
        out.approvals = out.approvals.filter(a => a.shared_with_client && pids.includes(a.project_id));
        out.contractor_bills = out.contractor_bills.filter(b => b.status === "certified" && b.shared_with_client && pids.includes(b.project_id));
        const allDw = new Set(db.drawings.filter(d => pids.includes(d.project_id)).map(d => d.id));
        out.drawing_comments = out.drawing_comments.filter(c => allDw.has(c.drawing_id));
        const billPartners = new Set(out.contractor_bills.map(b => b.partner_id));
        out.partners = clone(db.partners.filter(x => billPartners.has(x.id))).map(x => ({ id: x.id, name: x.name, firm: x.firm, kind: x.kind }));
      } else {
        const mem = db.members.find(m => m.user_id === me());
        out.notifications = out.notifications.filter(n => n.member_id === mem.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
        if (!["admin", "manager"].includes(mem.role)) for (const k of ["enquiries", "project_partners", "partner_payments", "tenders", "contractor_bills", "reminders_sent", "site_publishes"]) out[k] = [];
      }
      return out;
    },
    async loadTable(t) { return (await this.loadAll())[t]; },
    subscribe() { return () => {}; },
    async insert(t, row) { const r = { id: uid(), created_at: new Date().toISOString(), ...clone(row) }; if (t === "member_costs" || t === "calendar_feeds") delete r.id; if (t === "activity") r.at = r.at || new Date().toISOString(); if (t === "notifications") r.read = !!r.read; (db[t] ||= []).push(r); trigger(db, t, r, null); save(db); return clone(r); },
    async insertMany(t, rows) { const out = []; for (const r of rows) out.push(await api.insert(t, r)); return out; },
    async update(t, id, patch) { const k = keyOf(t); const r = (db[t] || []).find(x => x[k] === id); if (!r) throw new Error("This record no longer exists."); const old = clone(r); Object.assign(r, clone(patch)); trigger(db, t, r, old); save(db); return clone(r); },
    async updateMany(t, ids, patch) { const out = []; for (const id of ids) out.push(await api.update(t, id, patch)); return out; },
    async remove(t, id) {
      const k = keyOf(t); db[t] = (db[t] || []).filter(x => x[k] !== id);
      const cascade = (table, col, val) => { db[table] = db[table].filter(r => r[col] !== val); };
      if (t === "projects") for (const tb of ["phases", "milestones", "tasks", "change_requests", "design_rounds", "files", "drawings", "transmittals", "site_visits", "certificates", "time_entries", "activity", "approvals", "project_partners", "tenders", "contractor_bills", "allocations"]) cascade(tb, "project_id", id);
      if (t === "partners") { cascade("project_partners", "partner_id", id); cascade("contractor_bills", "partner_id", id); }
      if (t === "project_partners") cascade("partner_payments", "project_partner_id", id);
      if (t === "drawings") cascade("drawing_comments", "drawing_id", id);
      if (t === "phases") { cascade("milestones", "phase_id", id); for (const tb of ["time_entries", "tasks", "change_requests", "drawings"]) db[tb].forEach(r => { if (r.phase_id === id) r.phase_id = null; }); }
      if (t === "drawings") cascade("drawing_revisions", "drawing_id", id);
      if (t === "invoices") cascade("payments", "invoice_id", id);
      if (t === "clients") cascade("client_contacts", "client_id", id);
      if (t === "members") { cascade("allocations", "member_id", id); cascade("notifications", "member_id", id); cascade("time_entries", "member_id", id); cascade("leaves", "member_id", id); cascade("member_costs", "member_id", id); }
      save(db);
    },
    async removeMany(t, ids) { for (const id of ids) await api.remove(t, id); },
    async saveSettings(data) { db.settings = clone(data); save(db); },
    async setCost(member_id, cost_rate) { const r = db.member_costs.find(c => c.member_id === member_id); if (r) r.cost_rate = cost_rate; else db.member_costs.push({ member_id, cost_rate }); save(db); },
    async rpc(fn, a) {
      if (fn === "partner_portal") {   // as the SQL function: public, read-only, no fees
        const pt = db.partners.find(x => x.portal_token === a.tok && x.portal_enabled); if (!pt) return null;
        const st = db.settings || {};
        return { partner: { name: pt.name, firm: pt.firm, discipline: pt.discipline }, firm: { name: st.name || "IMI Design", phone: st.phone, email: st.email, website: st.website },
          projects: db.project_partners.filter(pp => pp.partner_id === pt.id).map(pp => [pp, db.projects.find(p => p.id === pp.project_id)]).filter(([, pr]) => pr && pr.status !== "cancelled").map(([pp, pr]) => ({
            id: pr.id, number: pr.number, name: pr.name, location: pr.location, status: pr.status, role: pp.role,
            phases: db.phases.filter(f => f.project_id === pr.id).sort((x, y) => x.sort - y.sort).map(f => ({ name: f.name, start: f.start_date, end: f.end_date, done: f.achieved_on })),
            drawings: db.drawings.filter(d => d.project_id === pr.id && d.status !== "superseded").map(d => { const r = (db.drawing_revisions || []).filter(r => r.drawing_id === d.id).sort((x, y) => String(y.rev_date).localeCompare(String(x.rev_date)))[0]; return { number: d.number, title: d.title, status: d.status, rev: r?.rev, rev_date: r?.rev_date }; }),
            transmittals: db.transmittals.filter(t => t.project_id === pr.id && t.shared_with_client).map(t => ({ number: t.number, date: t.issue_date, purpose: t.purpose, count: (t.items || []).length })),
            visits: db.site_visits.filter(v => v.project_id === pr.id && v.shared_with_client).map(v => ({ number: v.number, date: v.visit_date, kind: v.kind, summary: v.summary, actions: v.actions }))
          })) };
      }
      const contact = db.client_contacts.find(c => c.user_id === me());
      const log = (row) => db.activity.push({ id: uid(), at: new Date().toISOString(), actor: "Client", ...row });
      if (fn === "client_respond_quotation") {
        const q = db.quotations.find(x => x.id === a.qid);
        if (!q || !myClientIds().includes(q.client_id)) throw new Error("You don't have permission to do that.");
        if (q.status !== "sent") throw new Error("This quotation is no longer open");
        Object.assign(q, { status: a.accept ? "accepted" : "declined", client_response: a.note || null, responded_at: new Date().toISOString() });
        trigger(db, "quotations", q, { status: "sent" });
        log({ client_id: q.client_id, kind: "quotation", text: `Client ${a.accept ? "accepted" : "declined"} quotation ${q.number}` });
      } else if (fn === "client_decide_design") {
        const r = db.design_rounds.find(x => x.id === a.rid);
        if (!r || !isMyProject(r.project_id)) throw new Error("You don't have permission to do that.");
        if (r.status !== "presented") throw new Error("This round has already been decided");
        Object.assign(r, { status: a.approve ? "approved" : "rework", approved_option: a.approve ? a.option_key : null, client_comment: a.comment || null, decided_on: new Date().toISOString(), decided_by: contact?.name });
        trigger(db, "design_rounds", r, { status: "presented" });
        log({ project_id: r.project_id, kind: "design", text: `Client ${a.approve ? "approved option " + a.option_key : "asked for rework on"} in "${r.title}"` });
      } else if (fn === "client_raise_change") {
        if (!isMyProject(a.pid)) throw new Error("You don't have permission to do that.");
        const n = db.change_requests.filter(c => c.project_id === a.pid).length + 1;
        const id = uid();
        db.change_requests.push({ id, project_id: a.pid, phase_id: a.ph || null, number: "CR-" + String(n).padStart(2, "0"), title: a.title, description: a.description, source: "client", requested_by: contact?.name, requested_on: iso(today()), status: "requested", chargeable: false, fee: 0, created_at: new Date().toISOString() });
        trigger(db, "change_requests", db.change_requests[db.change_requests.length - 1], null);
        log({ project_id: a.pid, kind: "change", text: "Client raised change request: " + a.title });
        save(db); return id;
      } else if (fn === "client_comment_drawing") {
        const d = db.drawings.find(x => x.id === a.did);
        if (!d || !isMyProject(d.project_id)) throw new Error("You don't have permission to do that.");
        if (!String(a.body || "").trim()) throw new Error("Write a comment first");
        const id = uid();
        const c = { id, drawing_id: d.id, rev_id: a.rid || null, author_kind: "client", author_name: contact?.name, user_id: me(), text: String(a.body).slice(0, 2000), resolved: false, created_at: new Date().toISOString() };
        db.drawing_comments.push(c); trigger(db, "drawing_comments", c, null);
        save(db); return id;
      } else if (fn === "client_decide_drawing") {
        const r = db.drawing_revisions.find(x => x.id === a.rid), d = r && db.drawings.find(x => x.id === r.drawing_id);
        if (!d || !isMyProject(d.project_id)) throw new Error("You don't have permission to do that.");
        const old = clone(r);
        Object.assign(r, { client_status: a.approve ? "approved" : "changes", client_decided_by: contact?.name, client_decided_at: new Date().toISOString() });
        trigger(db, "drawing_revisions", r, old);
        if (a.approve && ["in_progress", "for_approval"].includes(d.status)) d.status = "approved";
        if (String(a.note || "").trim()) db.drawing_comments.push({ id: uid(), drawing_id: d.id, rev_id: r.id, author_kind: "client", author_name: contact?.name, user_id: me(), text: String(a.note).slice(0, 2000), resolved: false, created_at: new Date().toISOString() });
        log({ project_id: d.project_id, kind: "drawing", text: `Client ${a.approve ? "approved " : "asked for changes to "}${d.number} ${r.rev}` });
      } else throw new Error("Unknown action");
      save(db); return null;
    },
    async upload(path, file) {
      const dataUrl = file.size < 1_500_000 ? await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read that file.")); r.readAsDataURL(file); }) : null;
      (db.blobs ||= {})[path] = dataUrl || demoPdf(`${file.name} (large files aren't kept in demo mode)`);
      save(db);
    },
    async fileUrl(path) { return db.blobs?.[path] || demoPdf("Demo file: " + path.split("/").pop()); },
    async removeFile(path) { if (db.blobs) delete db.blobs[path]; save(db); },
    async sendEmail(p) { db.email_log.push({ id: uid(), at: new Date().toISOString(), to_addr: [...p.to, ...(p.cc || [])].join(", "), subject: p.subject, kind: p.kind, ref_id: p.ref_id || null, status: "demo (not sent)", error: (p.attachments || []).length ? `Attachment: ${p.attachments.map(a => `${a.filename} (${Math.round(a.content.length * 0.75 / 1024)} KB)`).join(", ")}` : null, sent_by: me() }); save(db); return { id: "demo" }; },
    async uploadSite(path, file) {
      const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read that file.")); r.readAsDataURL(file); });
      return url;
    },
    async publishSite(opts = {}) {
      const live = db.blog_posts.filter(p => p.status === "published" && new Date(p.publish_at) <= new Date());
      const pj = (db.site_projects || []).filter(p => p.status === "published").length;
      const msg = `Demo mode: ${live.length} article${live.length === 1 ? "" : "s"} and ${pj} project${pj === 1 ? "" : "s"} would be published to imidesign.in`;
      if (!opts.dry) { db.site_publishes.push({ id: uid(), at: new Date().toISOString(), status: "demo", message: msg, files: 0, by_name: db.members.find(m => m.user_id === me())?.name }); save(db); }
      return { ok: true, posts: live.length, message: msg, demo: true };
    },
    async reset() { db = seed(); save(db); }
  };
  return api;
}

/** the database writes these alerts itself (see trg_notify in schema.sql); demo mode does the same here */
function trigger(db, t, n, o) {
  const mgrs = db.members.filter(m => m.active !== false && ["admin", "manager"].includes(m.role)).map(m => m.id);
  const lead = pid => db.projects.find(p => p.id === pid)?.manager_id;
  const pname = pid => db.projects.find(p => p.id === pid)?.name || "a project";
  const send = (ids, kind, text, link) => { for (const id of new Set(ids.filter(Boolean))) db.notifications.push({ id: uid(), member_id: id, kind, text, link, read: false, created_at: new Date().toISOString() }); };
  const d = n.drawing_id && db.drawings.find(x => x.id === n.drawing_id);
  if (t === "change_requests" && !o && n.source === "client") send([...mgrs, lead(n.project_id)], "change", `Client asked for a change on ${pname(n.project_id)}: ${n.title}`, `#/projects/${n.project_id}?tab=revisions`);
  else if (t === "design_rounds" && o && n.status !== o.status && ["approved", "rework"].includes(n.status)) send([...mgrs, lead(n.project_id)], "design", n.status === "approved" ? `Client approved option ${n.approved_option} in "${n.title}" (${pname(n.project_id)})` : `Client asked for rework on "${n.title}" (${pname(n.project_id)})`, `#/projects/${n.project_id}?tab=revisions`);
  else if (t === "quotations" && o && n.status !== o.status && ["accepted", "declined"].includes(n.status)) send(mgrs, "quotation", `Quotation ${n.number} (${n.title}) was ${n.status} by the client`, `#/quotations/${n.id}`);
  else if (t === "drawing_comments" && !o && n.author_kind === "client" && d) send([...mgrs, lead(d.project_id)], "drawing", `${n.author_name || "Client"} commented on ${d.number}: ${n.text.slice(0, 80)}`, `#/projects/${d.project_id}?tab=drawings`);
  else if (t === "drawing_revisions" && o && n.client_status && n.client_status !== o.client_status) { const dw = db.drawings.find(x => x.id === n.drawing_id); if (dw) send([...mgrs, lead(dw.project_id), n.by_member], "drawing", `Client ${n.client_status === "approved" ? "approved " : "asked for changes to "}${dw.number} ${n.rev}`, `#/projects/${dw.project_id}?tab=drawings`); }
  else if (t === "payments" && !o) send(mgrs, "payment", `Payment of ₹${Math.round(n.amount).toLocaleString("en-IN")} recorded for ${db.invoices.find(v => v.id === n.invoice_id)?.number || "an invoice"}`, `#/invoices/${n.invoice_id}`);
  else if (t === "tasks" && n.assignee_id && (!o || o.assignee_id !== n.assignee_id)) send([n.assignee_id], "task", `New task for you: ${n.title}${n.due_date ? ` (due ${n.due_date})` : ""}`, "#/tasks");
  else if (t === "leaves" && !o) send(mgrs, "leave", `${db.members.find(m => m.id === n.member_id)?.name || "Someone"} requested ${n.leave_type} leave from ${n.start_date}`, "#/leave");
  else if (t === "leaves" && o && n.status !== o.status && n.status !== "pending") send([n.member_id], "leave", `Your leave from ${n.start_date} was ${n.status === "approved" ? "approved" : "declined"}`, "#/leave");
  else if (t === "expenses" && o && n.status !== o.status && n.member_id) send([n.member_id], "expense", `Your expense "${n.description || n.category}" is now ${n.status}`, "#/expenses");
}

/** a one-page PDF with a line of text, so demo downloads open */
export function demoPdf(text) {
  const t = String(text).replace(/[()\\]/g, "").slice(0, 90);
  const stream = `BT /F1 16 Tf 60 760 Td (${t}) Tj 0 -28 Td /F1 11 Tf (IMI Design demo file) Tj ET\n0.8 w 40 40 515 762 re S`;
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  let pdf = "%PDF-1.4\n"; const off = [];
  objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return "data:application/pdf;base64," + btoa(pdf);
}

/* ---------- sample studio ---------- */
function seed() {
  const t = today(), mon = mondayOf(t), d = n => iso(addDays(t, n)), w = n => iso(addDays(mon, n * 7));
  const y = t.getFullYear(), fy = finYear(t).short, yy = String(y).slice(2);
  let rnd = 11; const rand = () => { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; };
  const half = (a, b) => Math.round((a + rand() * (b - a)) * 2) / 2;
  const S = { ...DEFAULT_SETTINGS, name: "IMI Design", legal_name: "IMI Design (example details)", address: "Example address, 2nd Floor, Example Chambers", city: "Panaji", state_code: "30", pincode: "403001",
    gstin: "30AAAFE0000A1Z9", pan: "AAAFE0000A", coa_reg: "CA/2016/00000", email: "studio@imidesign.in", phone: "+91 832 000 0000", website: "imidesign.in",
    bank_account_name: "IMI Design", bank_name: "Example Bank", bank_account: "000012345678", bank_ifsc: "EXMP0000123", bank_branch: "Panaji", upi_id: "imidesign@upi", signatory: "Meera Kamat" };

  const members = [
    { id: "m1", user_id: "demo-admin", email: "meera@example.com", name: "Meera Kamat", role: "admin", title: "Principal Architect", bill_rate: 3000, capacity: 40, joined: "2016-06-01", active: true },
    { id: "m2", user_id: "demo-manager", email: "rohan@example.com", name: "Rohan D'Souza", role: "manager", title: "Associate Architect", bill_rate: 1800, capacity: 45, joined: "2019-01-14", active: true },
    { id: "m3", user_id: "demo-staff", email: "aisha@example.com", name: "Aisha Naik", role: "staff", title: "Architect", bill_rate: 1100, capacity: 45, joined: "2022-07-04", active: true },
    { id: "m4", user_id: null, email: "kabir@example.com", name: "Kabir Fernandes", role: "staff", title: "Junior Architect", bill_rate: 750, capacity: 45, joined: "2024-02-01", active: true },
    { id: "m5", user_id: null, email: "tara@example.com", name: "Tara Shetty", role: "staff", title: "Intern", bill_rate: 350, capacity: 40, joined: d(-120), active: true }
  ];
  const member_costs = [["m1", 2200], ["m2", 1300], ["m3", 800], ["m4", 520], ["m5", 180]].map(([member_id, cost_rate]) => ({ member_id, cost_rate }));
  const clients = [
    { id: "c1", name: "Mascarenhas Family (example)", client_type: "Individual", contact_person: "Peter Mascarenhas", email: "peter@example.com", phone: "98220 00001", address: "H. No. 214, Bairo Alto", city: "Aldona", state_code: "30", pincode: "403508", source: "Referral" },
    { id: "c2", name: "Tidewater Spaces LLP (example)", client_type: "Company", contact_person: "Nikhil Rao", email: "accounts@example.com", phone: "98220 00002", address: "3rd Floor, Edcon Centre", city: "Panaji", state_code: "30", pincode: "403001", gstin: "30AAKFT1234K1Z5", pan: "AAKFT1234K", source: "Website" },
    { id: "c3", name: "Margao Education Trust (example)", client_type: "Trust", contact_person: "Fr. Joseph Pinto", email: "trust@example.com", phone: "98220 00003", address: "Station Road", city: "Margao", state_code: "30", pincode: "403601", gstin: "30AAATM5678L1Z2", pan: "AAATM5678L", source: "Repeat client" },
    { id: "c4", name: "Konkan Coast Resorts Pvt Ltd (example)", client_type: "Company", contact_person: "Anjali Desai", email: "projects@example.com", phone: "98200 00004", address: "Plot 12, Bandra Kurla Complex", city: "Mumbai", state_code: "27", pincode: "400051", gstin: "27AAECK9012M1Z8", pan: "AAECK9012M", source: "Website" }
  ];
  const client_contacts = [
    { id: "cc1", client_id: "c1", name: "Peter Mascarenhas", email: "peter@example.com", phone: "98220 00001", designation: "Owner", is_billing: true, portal_access: true, user_id: "demo-client" },
    { id: "cc2", client_id: "c1", name: "Rita Mascarenhas", email: "rita@example.com", designation: "Owner", is_billing: false, portal_access: false, user_id: null },
    { id: "cc3", client_id: "c2", name: "Nikhil Rao", email: "nikhil@example.com", phone: "98220 00002", designation: "Partner", is_billing: false, portal_access: true, user_id: null },
    { id: "cc4", client_id: "c2", name: "Accounts", email: "accounts@example.com", designation: "Accounts", is_billing: true, portal_access: false, user_id: null },
    { id: "cc5", client_id: "c3", name: "Fr. Joseph Pinto", email: "trust@example.com", designation: "Secretary", is_billing: true, portal_access: false, user_id: null },
    { id: "cc6", client_id: "c4", name: "Anjali Desai", email: "projects@example.com", designation: "Projects Head", is_billing: true, portal_access: false, user_id: null }
  ];

  // the sample projects were set up with these stage names (they're referenced below by name)
  const tpl = [
    { name: "Advance on order confirmation", pct: 10, weeks: 0, kind: "advance", revisions: 0, deliverables: "" },
    { name: "Concept Design", pct: 10, weeks: 4, kind: "stage", revisions: 2, deliverables: "Site study, design brief, concept and system options" },
    { name: "Schematic Design", pct: 15, weeks: 6, kind: "stage", revisions: 2, deliverables: "Layouts, schematics and design basis" },
    { name: "Design Development", pct: 15, weeks: 8, kind: "stage", revisions: 2, deliverables: "Developed drawings and calculations" },
    { name: "Working Drawings", pct: 30, weeks: 12, kind: "stage", revisions: 1, deliverables: "Good-for-construction drawings and details" },
    { name: "Site Coordination", pct: 20, weeks: 40, kind: "stage", revisions: 0, deliverables: "Site visits, clarifications, completion inspection" }
  ];
  const quotations = [], projects = [], phases = [], milestones = [], invoices = [], payments = [], activity = [];
  let invN = 0;
  const inv = (project_id, client_id, issue, due, status, lines, extra = {}) => { const id = "i" + (++invN); invoices.push({ id, number: `INV/${fy}/${String(invN).padStart(3, "0")}`, project_id, client_id, issue_date: issue, due_date: due, status, tax_rate: 18, tax_mode: "gst", place_of_supply: clients.find(c => c.id === client_id).state_code, lines, notes: "Thank you for your business.", sent_at: status === "issued" ? issue + "T10:00:00Z" : null, sent_to: status === "issued" ? clients.find(c => c.id === client_id).email : null, created_at: issue + "T09:00:00Z", ...extra }); return id; };
  const total = lines => Math.round(lines.reduce((a, l) => a + l.amount, 0) * 1.18);
  const pay = (invoice_id, on, tdsPct = 0) => { const v = invoices.find(x => x.id === invoice_id); const sub = v.lines.reduce((a, l) => a + l.amount, 0); const tds = round2(sub * tdsPct); payments.push({ id: "pay" + invoice_id, invoice_id, paid_on: on, amount: round2(total(v.lines) - tds), tds, mode: "NEFT", reference: "UTR " + (100000 + payments.length * 731) }); };
  const line = (ph, m, amount) => ({ milestone_id: m, phase_id: ph, description: `${phases.find(f => f.id === ph).name}: ${milestones.find(x => x.id === m).name}`, sac: "998321", amount, taxable: true });

  // build a project from the stage template: returns phase ids by name
  const build = (id, number, name, client_id, color, startWeek, fee, opts = {}) => {
    const stages = (opts.stages || tpl).map(s => ({ ...s }));
    projects.push({ id, number, name, client_id, quotation_id: opts.q || null, status: opts.status || "active", color, location: opts.location, project_type: opts.type, built_up_area: opts.area, area_unit: "sq ft", manager_id: opts.manager || "m2", start_date: w(startWeek), completion_date: opts.completion || null, notes: opts.notes || "" });
    let s = addDays(mon, startWeek * 7), sort = 0, firstStage = null, advance = null;
    const ids = {};
    for (const st of stages) {
      const amt = Math.round(fee * st.pct / 100);
      if (st.kind === "advance") { advance = { name: st.name, amt }; continue; }
      const e = addDays(s, st.weeks * 7 - 1);
      const pid = `${id}-${sort}`;
      phases.push({ id: pid, project_id: id, name: st.name, sort, fee: amt, start_date: iso(s), end_date: iso(e), deliverables: st.deliverables, revisions_included: st.revisions ?? 2, achieved_on: null, unlock_override: null });
      milestones.push({ id: pid + "-c", project_id: id, phase_id: pid, name: "On completion", amount: amt, trigger: "complete", sort: 1, invoice_id: null });
      if (!firstStage) { firstStage = pid; if (advance) milestones.push({ id: pid + "-a", project_id: id, phase_id: pid, name: advance.name, amount: advance.amt, trigger: "start", sort: 0, invoice_id: null }); }
      ids[st.name] = pid; s = addDays(e, 1); sort++;
    }
    return ids;
  };
  const ms = id => milestones.find(m => m.id === id);
  const achieve = (pid, on) => { phases.find(f => f.id === pid).achieved_on = on; };

  // Project 1: Courtyard House — DD done and invoiced, waiting for payment; Working Drawings locked
  quotations.push({ id: "q1", number: `QT/${fy}/001`, revision: 1, client_id: "c1", title: "Courtyard House, Aldona", location: "Aldona, North Goa", project_type: "Residence", built_up_area: 4200, issue_date: d(-180), valid_until: d(-150), status: "confirmed", fee_basis: "percent", project_cost: 23125000, fee_percent: 8, total_fee: 1850000, stages: tpl, scope: "Architectural design of a two-storey courtyard residence (approx. 4,200 sq ft) with landscape around the courtyard.", exclusions: "Structural and MEP design; interior furnishing.", terms: DEFAULT_SETTINGS.quotation_terms, oc_number: `OC/${fy}/001`, oc_date: d(-170), client_ref: "Letter dated " + d(-171), project_id: "p1", sent_at: d(-180) + "T10:00:00Z", responded_at: d(-172) + "T10:00:00Z" });
  const P1 = build("p1", `${yy}01`, "Courtyard House, Aldona", "c1", 2, -24, 1850000, { q: "q1", location: "Aldona, North Goa", type: "Residence", area: 4200 });
  {
    const c = P1["Concept Design"], s = P1["Schematic Design"], dd = P1["Design Development"];
    ms(c + "-a").invoice_id = inv("p1", "c1", w(-25), w(-23), "issued", [line(c, c + "-a", ms(c + "-a").amount)]); pay(ms(c + "-a").invoice_id, w(-24), 0.1);
    achieve(c, w(-20)); ms(c + "-c").invoice_id = inv("p1", "c1", w(-20), w(-18), "issued", [line(c, c + "-c", ms(c + "-c").amount)]); pay(ms(c + "-c").invoice_id, w(-19), 0.1);
    achieve(s, w(-14)); ms(s + "-c").invoice_id = inv("p1", "c1", w(-14), w(-12), "issued", [line(s, s + "-c", ms(s + "-c").amount)]); pay(ms(s + "-c").invoice_id, w(-12), 0.1);
    achieve(dd, d(-6)); ms(dd + "-c").invoice_id = inv("p1", "c1", d(-6), d(9), "issued", [line(dd, dd + "-c", ms(dd + "-c").amount)]);
  }
  // Project 2: Co-working fit-out — Concept done, invoice drafted for review
  quotations.push({ id: "q2", number: `QT/${fy}/002`, revision: 0, client_id: "c2", title: "Co-working Fit-out, Panjim", location: "Panaji", project_type: "Interiors", built_up_area: 6800, issue_date: d(-70), valid_until: d(-40), status: "confirmed", fee_basis: "lump", total_fee: 960000,
    stages: [{ name: "Advance on order confirmation", pct: 10, weeks: 0, kind: "advance", revisions: 0 }, { name: "Concept Design", pct: 15, weeks: 3, kind: "stage", revisions: 2, deliverables: "Layout options, mood boards" }, { name: "Design Development", pct: 25, weeks: 4, kind: "stage", revisions: 2, deliverables: "Detailed layouts, material schedule" }, { name: "Working Drawings", pct: 30, weeks: 5, kind: "stage", revisions: 1, deliverables: "Joinery, ceiling, electrical and flooring drawings" }, { name: "Site Coordination", pct: 20, weeks: 12, kind: "stage", revisions: 0, deliverables: "Site supervision, snag list" }],
    scope: "Interior design of a 6,800 sq ft co-working floor.", exclusions: "Furniture procurement.", terms: DEFAULT_SETTINGS.quotation_terms, oc_number: `OC/${fy}/002`, oc_date: d(-55), client_ref: "WO/TS/2026/14", project_id: "p2", sent_at: d(-70) + "T10:00:00Z" });
  const P2 = build("p2", `${yy}02`, "Co-working Fit-out, Panjim", "c2", 3, -7, 960000, { q: "q2", stages: quotations[1].stages, location: "Panaji", type: "Interiors", area: 6800 });
  {
    const c = P2["Concept Design"];
    ms(c + "-a").invoice_id = inv("p2", "c2", w(-8), w(-6), "issued", [line(c, c + "-a", ms(c + "-a").amount)]); pay(ms(c + "-a").invoice_id, w(-7));
    achieve(c, d(-1)); ms(c + "-c").invoice_id = inv("p2", "c2", d(-1), d(14), "draft", [line(c, c + "-c", ms(c + "-c").amount)]);
  }
  // Project 3: School library — advance paid, Concept in progress
  quotations.push({ id: "q3", number: `QT/${fy}/003`, revision: 0, client_id: "c3", title: "School Library, Margao", location: "Margao, South Goa", project_type: "Institutional", built_up_area: 12500, issue_date: d(-45), valid_until: d(-15), status: "confirmed", fee_basis: "lump", total_fee: 3200000, stages: tpl, scope: "New two-storey library block with reading rooms, archive and courtyard.", exclusions: "Furniture design.", terms: DEFAULT_SETTINGS.quotation_terms, oc_number: `OC/${fy}/003`, oc_date: d(-30), client_ref: "MET/ARCH/07", project_id: "p3", sent_at: d(-45) + "T10:00:00Z" });
  const P3 = build("p3", `${yy}03`, "School Library, Margao", "c3", 1, -3, 3200000, { q: "q3", location: "Margao, South Goa", type: "Institutional", area: 12500, manager: "m1" });
  { const c = P3["Concept Design"]; ms(c + "-a").invoice_id = inv("p3", "c3", w(-4), w(-2), "issued", [line(c, c + "-a", ms(c + "-a").amount)]); pay(ms(c + "-a").invoice_id, w(-3), 0.1); }
  // Project 4: completed apartment, with completion certificate
  const P4 = build("p4", `${String(y - 1).slice(2)}07`, "Studio Apartment, Porvorim", "c1", 5, -44, 380000, { status: "complete", completion: w(-20), location: "Porvorim", type: "Interiors", area: 650,
    stages: [{ name: "Design", pct: 60, weeks: 8, kind: "stage", revisions: 2 }, { name: "Site Coordination", pct: 40, weeks: 16, kind: "stage", revisions: 0 }] });
  for (const [nm, done] of [["Design", -36], ["Site Coordination", -20]]) { const f = P4[nm]; achieve(f, w(done)); ms(f + "-c").invoice_id = inv("p4", "c1", w(done), w(done + 2), "issued", [line(f, f + "-c", ms(f + "-c").amount)]); pay(ms(f + "-c").invoice_id, w(done + 1)); }
  invoices.sort((a, b) => a.issue_date.localeCompare(b.issue_date)).forEach((v, i) => { v.number = `INV/${fy}/${String(i + 1).padStart(3, "0")}`; });

  // open quotations
  quotations.push({ id: "q4", number: `QT/${fy}/004`, revision: 0, client_id: "c4", title: "Beach Cottages, Agonda", location: "Agonda, Canacona", project_type: "Hospitality", built_up_area: 18000, issue_date: d(-12), valid_until: d(18), status: "sent", fee_basis: "percent", project_cost: 55000000, fee_percent: 8, total_fee: 4400000, stages: tpl, scope: "Architecture and landscape design for 14 cottages, reception block and pool deck on a 1.2 acre site.", exclusions: "Structural, MEP and interior design.", terms: DEFAULT_SETTINGS.quotation_terms, sent_at: d(-12) + "T10:00:00Z" });
  quotations.push({ id: "q5", number: `QT/${fy}/005`, revision: 0, client_id: "c3", title: "Auditorium Extension, Margao", location: "Margao, South Goa", project_type: "Institutional", issue_date: d(-9), valid_until: d(21), status: "accepted", fee_basis: "lump", total_fee: 1600000, stages: tpl, scope: "Extension of the existing auditorium by 200 seats with new foyer.", exclusions: "Acoustic consultancy.", terms: DEFAULT_SETTINGS.quotation_terms, sent_at: d(-9) + "T10:00:00Z", responded_at: d(-2) + "T10:00:00Z", client_response: "Approved by the trust committee." });
  quotations.push({ id: "q6", number: `QT/${fy}/006`, revision: 0, client_id: "c2", title: "Second-floor Expansion, Panjim", location: "Panaji", project_type: "Interiors", issue_date: todayIsoSafe(t), valid_until: d(30), status: "draft", fee_basis: "lump", total_fee: 540000, stages: [{ name: "Advance on order confirmation", pct: 20, weeks: 0, kind: "advance", revisions: 0 }, { name: "Design", pct: 40, weeks: 5, kind: "stage", revisions: 2 }, { name: "Site Coordination", pct: 40, weeks: 10, kind: "stage", revisions: 0 }], scope: "Interior fit-out of the second floor, matching the existing design language.", terms: DEFAULT_SETTINGS.quotation_terms });

  // time on phases as they ran
  const time_entries = [];
  const load = { m1: [["p1", 0.5], ["p3", 1.5]], m2: [["p3", 2], ["p1", 1], ["p2", 1]], m3: [["p1", 2.5], ["p2", 2]], m4: [["p2", 3], ["p3", 2]], m5: [["p3", 3], ["p1", 1]] };
  // only phases that were open at the time get hours (locked phases never do)
  const phaseOn = (pid, dayIso) => phases.find(f => f.project_id === pid && f.start_date <= dayIso && (f.achieved_on ? f.achieved_on >= dayIso : pid === "p3" && f.sort === 0));
  for (let wk = 25; wk >= 0; wk--) for (let dd = 0; dd < 5; dd++) {
    const day = addDays(mon, -7 * wk + dd), di = iso(day); if (day > t) continue;
    for (const [mid, list] of Object.entries(load)) {
      if (mid === "m3" && wk === 3 && dd < 2) continue;
      for (const [pid, base] of list) { const f = phaseOn(pid, di); if (!f) continue; time_entries.push({ id: uid(), member_id: mid, project_id: pid, phase_id: f.id, work_date: di, hours: half(base * 0.6, base * 1.25), note: "" }); }
    }
  }

  // drawings, revisions, files, issue sheets for project 1
  const files = [], drawings = [], drawing_revisions = [], transmittals = [];
  const blobs = {};
  const addRev = (dw, rev, date, desc, cr = null) => { const fid = uid(), path = `p1/drawings/${dw.number}_${rev}.pdf`; files.push({ id: fid, project_id: "p1", path, name: `${dw.number} ${rev} ${dw.title}.pdf`, size: 48000, mime: "application/pdf", kind: "drawing", shared_with_client: false, created_at: date + "T09:00:00Z" }); blobs[path] = demoPdf(`${dw.number} ${rev} - ${dw.title}`); const id = uid(); drawing_revisions.push({ id, drawing_id: dw.id, rev, rev_date: date, description: desc, change_request_id: cr, file_id: fid, by_member: "m3", created_at: date + "T09:00:00Z" }); return id; };
  const dws = [["A-101", "Ground floor plan", "A", "1:100", P1["Schematic Design"]], ["A-102", "First floor plan", "A", "1:100", P1["Schematic Design"]], ["A-201", "Elevations", "A", "1:100", P1["Design Development"]], ["A-301", "Sections", "A", "1:100", P1["Design Development"]], ["I-101", "Kitchen layout", "I", "1:50", P1["Design Development"]]]
    .map(([n, title, disc, scale, ph]) => { const r = { id: uid(), project_id: "p1", phase_id: ph, number: `${yy}01-${n}`, title, discipline: disc, scale, sheet_size: "A1", status: "for_approval", created_at: w(-18) + "T09:00:00Z" }; drawings.push(r); return r; });
  const r0a = addRev(dws[0], "R0", w(-16), "First issue for client review"), r0b = addRev(dws[1], "R0", w(-16), "First issue for client review");
  const r1a = addRev(dws[0], "R1", w(-15), "Puja room added near entrance", "cr1"), r2a = addRev(dws[0], "R2", w(-13), "Staircase changed to spiral", "cr2");
  const r1b = addRev(dws[1], "R1", w(-13), "Staircase changed to spiral", "cr2");
  const r0c = addRev(dws[2], "R0", w(-8), "Design development issue"), r0d = addRev(dws[3], "R0", w(-8), "Design development issue"), r0e = addRev(dws[4], "R0", w(-7), "Kitchen layout for approval");
  dws[0].status = "approved"; dws[1].status = "approved";
  const it = (dw, rev) => ({ drawing_id: dw.id, rev_id: rev });
  transmittals.push({ id: uid(), project_id: "p1", number: "TR-01", issue_date: w(-16), issued_to: "Peter Mascarenhas (client)", purpose: "For approval", items: [it(dws[0], r0a), it(dws[1], r0b)], notes: "Schematic plans for your review.", shared_with_client: true, sent_at: w(-16) + "T11:00:00Z" });
  transmittals.push({ id: uid(), project_id: "p1", number: "TR-02", issue_date: w(-13), issued_to: "Peter Mascarenhas (client)", purpose: "For approval", items: [it(dws[0], r2a), it(dws[1], r1b)], notes: "Revised plans with spiral staircase.", shared_with_client: true, sent_at: w(-13) + "T11:00:00Z" });
  transmittals.push({ id: uid(), project_id: "p1", number: "TR-03", issue_date: w(-7), issued_to: "Peter Mascarenhas (client)", purpose: "For approval", items: [it(dws[2], r0c), it(dws[3], r0d), it(dws[4], r0e)], notes: "Design development drawings.", shared_with_client: true, sent_at: w(-7) + "T11:00:00Z" });

  const change_requests = [
    { id: "cr1", project_id: "p1", phase_id: P1["Schematic Design"], number: "CR-01", title: "Add a puja room near the entrance", description: "Client would like a small puja room visible from the entrance.", source: "client", requested_by: "Peter Mascarenhas", requested_on: w(-16), status: "done", chargeable: false, fee: 0, decided_on: w(-16) },
    { id: "cr2", project_id: "p1", phase_id: P1["Schematic Design"], number: "CR-02", title: "Change staircase to spiral", description: "Free up space in the living room.", source: "client", requested_by: "Peter Mascarenhas", requested_on: w(-15), status: "done", chargeable: false, fee: 0, decided_on: w(-15) },
    { id: "cr3", project_id: "p1", phase_id: P1["Design Development"], number: "CR-03", title: "Extend master bedroom over the garage", description: "Adds approx. 180 sq ft; needs revised structure grid and elevations. Outside the agreed brief.", source: "client", requested_by: "Peter Mascarenhas", requested_on: w(-6), status: "approved", chargeable: true, fee: 25000, decided_on: w(-6) },
    { id: "cr4", project_id: "p2", phase_id: P2["Concept Design"], number: "CR-01", title: "Add two phone booths", description: "Near the hot desks.", source: "client", requested_by: "Nikhil Rao", requested_on: d(-3), status: "requested", chargeable: false, fee: 0 }
  ];
  const design_rounds = [
    { id: uid(), project_id: "p1", phase_id: P1["Concept Design"], round: 1, title: "Massing options", presented_on: w(-22), options: [{ key: "A", title: "Linear house", note: "Rooms in a single wing along the north edge." }, { key: "B", title: "Courtyard house", note: "Rooms wrapped around a central courtyard." }, { key: "C", title: "Split levels", note: "Two volumes stepping with the slope." }], status: "approved", approved_option: "B", client_comment: "We love the courtyard.", decided_on: w(-21) + "T10:00:00Z", decided_by: "Peter Mascarenhas", shared_with_client: true },
    { id: uid(), project_id: "p1", phase_id: P1["Schematic Design"], round: 2, title: "Facade options", presented_on: w(-15), options: [{ key: "A", title: "Laterite and timber", note: "Local laterite walls with timber screens." }, { key: "B", title: "Lime plaster", note: "White lime plaster with deep window reveals." }], status: "approved", approved_option: "A", client_comment: "", decided_on: w(-14) + "T10:00:00Z", decided_by: "Peter Mascarenhas", shared_with_client: true },
    { id: uid(), project_id: "p3", phase_id: P3["Concept Design"], round: 1, title: "Library concept options", presented_on: d(-2), options: [{ key: "A", title: "Reading courtyard", note: "Single block around a shaded courtyard." }, { key: "B", title: "Twin pavilions", note: "Two pavilions linked by a covered walkway." }], status: "presented", shared_with_client: true }
  ];
  const site_visits = [
    { id: uid(), project_id: "p1", kind: "visit", number: "SVR-01", visit_date: w(-23), location: "Site, Aldona", attendees: "Meera Kamat, Aisha Naik, Peter Mascarenhas", summary: "Site survey and orientation study.", observations: "Mature mango tree on the east edge to be retained.\nSlope of about 1.2 m from road to rear boundary.\nNeighbour's wall on the south needs a 1.5 m setback.", actions: [{ text: "Get topographic survey done", owner: "Client", due: w(-21), done: true }, { text: "Prepare massing options", owner: "Aisha", due: w(-22), done: true }], photo_ids: [], shared_with_client: true, created_by: "m1" },
    { id: uid(), project_id: "p1", kind: "meeting", number: "MOM-01", visit_date: w(-15), location: "IMI Design studio", attendees: "Meera Kamat, Rohan D'Souza, Peter and Rita Mascarenhas", summary: "Schematic design review.", observations: "Client approved facade option A (laterite and timber).\nPuja room location agreed near the entrance.\nStaircase to be changed to spiral.", actions: [{ text: "Revise plans with spiral staircase", owner: "Aisha", due: w(-13), done: true }, { text: "Share contractor references", owner: "Rohan", due: w(-12), done: false }], photo_ids: [], shared_with_client: true, created_by: "m2" },
    { id: uid(), project_id: "p3", kind: "visit", number: "SVR-01", visit_date: d(-14), location: "School campus, Margao", attendees: "Meera Kamat, Tara Shetty", summary: "Site measurement of the proposed library plot.", observations: "Existing drain along the west boundary.\nTwo coconut trees within the footprint.", actions: [{ text: "Request drain levels from the municipality", owner: "Client", due: d(5), done: false }], photo_ids: [], shared_with_client: false, created_by: "m1" }
  ];
  const certificates = [
    { id: uid(), project_id: "p4", number: `CC/${fy}/001`, kind: "Completion Certificate", issue_date: w(-19), addressed_to: "Mascarenhas Family", body: DEFAULT_SETTINGS.certificate_text.replace("{project_type}", "interiors").replace("{project}", "Studio Apartment, Porvorim").replace("{location}", "Porvorim").replace("{client}", "the Mascarenhas Family").replace("{completion_date}", w(-20)), shared_with_client: true, sent_at: w(-19) + "T10:00:00Z" }
  ];
  const tasks = [
    { id: uid(), project_id: "p3", phase_id: P3["Concept Design"], title: "Prepare area statement for both options", assignee_id: "m5", due_date: d(2), status: "doing", priority: "normal", created_by: "m1" },
    { id: uid(), project_id: "p3", phase_id: P3["Concept Design"], title: "Concept presentation sheets", assignee_id: "m2", due_date: d(5), status: "todo", priority: "high", created_by: "m1" },
    { id: uid(), project_id: "p3", phase_id: P3["Concept Design"], title: "Sun path study", assignee_id: "m4", due_date: d(-1), status: "todo", priority: "normal", created_by: "m1" },
    { id: uid(), project_id: "p3", phase_id: P3["Concept Design"], title: "Site survey drawing", assignee_id: "m5", due_date: d(-8), status: "done", priority: "normal", created_by: "m1", done_at: d(-9) + "T10:00:00Z" },
    { id: uid(), project_id: "p1", phase_id: P1["Working Drawings"], title: "Door and window schedule", assignee_id: "m3", due_date: d(12), status: "todo", priority: "normal", created_by: "m2" },
    { id: uid(), project_id: "p1", phase_id: P1["Design Development"], title: "Revise elevations for CR-03", assignee_id: "m3", due_date: d(3), status: "doing", priority: "high", created_by: "m2" },
    { id: uid(), project_id: "p2", phase_id: P2["Concept Design"], title: "Review phone booth request with client", assignee_id: "m2", due_date: d(1), status: "todo", priority: "normal", created_by: "m2" },
    { id: uid(), project_id: null, phase_id: null, title: "Renew professional indemnity insurance", assignee_id: "m1", due_date: d(20), status: "todo", priority: "low", created_by: "m1" }
  ];
  const expenses = [
    { id: "e1", member_id: "m3", project_id: "p1", spent_on: d(-30), category: "Site visit", description: "Taxi to Aldona and back", amount: 1200, billable: false, reimbursable: true, status: "reimbursed" },
    { id: "e2", member_id: "m4", project_id: "p2", spent_on: d(-24), category: "Printing & plotting", description: "A1 plots, 6 sheets × 3 sets", amount: 4200, billable: true, reimbursable: true, status: "approved" },
    { id: "e3", member_id: "m2", project_id: "p3", spent_on: d(-9), category: "Models & samples", description: "Massing model materials", amount: 6800, billable: true, reimbursable: true, status: "approved" },
    { id: "e4", member_id: "m5", project_id: "p3", spent_on: d(-4), category: "Travel & conveyance", description: "Bus pass for site survey week", amount: 650, billable: false, reimbursable: true, status: "submitted" }
  ];
  const leaves = [
    { id: "l1", member_id: "m3", leave_type: "Casual", start_date: iso(addDays(mon, -21)), end_date: iso(addDays(mon, -20)), half_day: false, reason: "Family function", status: "approved" },
    { id: "l2", member_id: "m4", leave_type: "Earned", start_date: d(10), end_date: d(14), half_day: false, reason: "Trip home", status: "pending" }
  ];
  const holidays = [[`${y}-01-26`, "Republic Day"], [`${y}-08-15`, "Independence Day"], [`${y}-10-02`, "Gandhi Jayanti"], [`${y}-12-19`, "Goa Liberation Day"], [`${y}-12-25`, "Christmas"], [`${y + 1}-01-26`, "Republic Day"]]
    .map(([holiday_date, name], i) => ({ id: "h" + i, holiday_date, name }));
  const A = (at, project_id, client_id, actor, kind, text) => activity.push({ id: uid(), at: at + "T10:00:00Z", project_id, client_id, actor, kind, text });
  A(w(-25), "p1", "c1", "Meera Kamat", "project", "Project created from quotation " + `QT/${fy}/001`);
  A(w(-24), "p1", "c1", "Rohan D'Souza", "payment", "Advance received");
  A(w(-20), "p1", "c1", "Meera Kamat", "phase", "Concept Design marked complete");
  A(w(-16), "p1", "c1", "Aisha Naik", "drawing", "Issue sheet TR-01 sent to client");
  A(w(-14), "p1", "c1", "Meera Kamat", "phase", "Schematic Design marked complete");
  A(d(-6), "p1", "c1", "Meera Kamat", "phase", "Design Development marked complete; invoice sent");
  A(d(-1), "p2", "c2", "Rohan D'Souza", "phase", "Concept Design marked complete; invoice drafted");
  A(d(-2), "p3", "c3", "Meera Kamat", "design", "Library concept options shared with client");

  // ---------- enquiries, approvals, consultants, contractors, comments, planning ----------
  const enquiries = [
    { id: "en1", name: "Sneha Prabhu", phone: "98230 11111", email: "sneha@example.com", source: "Instagram", project_type: "Residence", location: "Saligao", area: "2,800 sq ft", budget: "₹1.2 Cr", brief: "Holiday home with a pool for a family of four.", status: "meeting", next_follow_up: d(0), assigned_to: "m2", log: [{ at: d(-6), by: "Rohan D'Souza", text: "Called. Site visit fixed for Saturday." }, { at: d(-2), by: "Rohan D'Souza", text: "Visited site with client. Wants a quotation by next week." }] },
    { id: "en2", name: "Coastal Bakers Pvt Ltd", phone: "98220 22222", email: "ops@example.com", source: "Referral", project_type: "Commercial", location: "Mapusa", area: "1,200 sq ft", budget: "₹40 L", brief: "Café and bakery fit-out.", status: "new", next_follow_up: d(1), assigned_to: null, log: [] },
    { id: "en3", name: "Dr. Alvares", phone: "98500 33333", source: "Website", project_type: "Clinic", location: "Panaji", status: "contacted", next_follow_up: d(4), assigned_to: "m1", log: [{ at: d(-3), by: "Meera Kamat", text: "Sent our practice profile on WhatsApp." }] },
    { id: "en4", name: "Ramesh Gaonkar", phone: "98600 44444", source: "Walk-in", project_type: "Residence", location: "Ponda", status: "lost", lost_reason: "Went with a local contractor's in-house design", log: [] }
  ];
  const approvals = [
    { id: "ap1", project_id: "p1", authority: "Town & Country Planning Dept.", application: "Technical clearance", reference_no: "TPN/ALD/2026/118", status: "approved", submitted_on: w(-14), approved_on: w(-9), valid_until: iso(addDays(t, 3 * 365)), fees: 18500, notes: "", log: [{ at: w(-14), text: "Submitted with site plan and NOC from PWD." }, { at: w(-11), text: "Site inspection by the planning assistant." }, { at: w(-9), text: "Technical clearance order received." }], file_ids: [], shared_with_client: true },
    { id: "ap2", project_id: "p1", authority: "Village Panchayat", application: "Construction licence", reference_no: "VPA/CL/42", status: "submitted", submitted_on: w(-6), next_follow_up: d(0), expected_by: d(10), fees: 12000, notes: "Panchayat body meets on the first Monday of the month.", log: [{ at: w(-6), text: "Submitted with TCP clearance and structural stability certificate." }], file_ids: [], shared_with_client: true },
    { id: "ap3", project_id: "p3", authority: "Collector (Conversion)", application: "Conversion sanad", reference_no: "COL/CONV/SG/556", status: "query", submitted_on: d(-20), next_follow_up: d(3), fees: 0, notes: "", log: [{ at: d(-20), text: "Applied for conversion of 1,800 m² from orchard to settlement." }, { at: d(-5), text: "Query: survey plan to be certified by the Inspector of Survey." }], file_ids: [], shared_with_client: true },
    { id: "ap4", project_id: "p3", authority: "Goa Fire & Emergency Services", application: "Fire NOC (provisional)", status: "preparing", fees: 0, notes: "Needs fire consultant's layouts.", log: [], file_ids: [], shared_with_client: false }
  ];
  const partners = [
    { id: "pt1", kind: "consultant", name: "Anil Kamat", firm: "Kamat Structural Consultants (example)", discipline: "Structural", email: "anil@example.com", phone: "98221 10001", gstin: "30AAAPK1111A1Z1" },
    { id: "pt2", kind: "consultant", name: "Vivek Naik", firm: "Naik MEP Services (example)", discipline: "MEP", email: "vivek@example.com", phone: "98221 10002" },
    { id: "pt3", kind: "contractor", name: "Joaquim Fernandes", firm: "JF Builders (example)", discipline: "Civil", email: "jf@example.com", phone: "98221 10003", gstin: "30AAAFJ2222B1Z2" },
    { id: "pt4", kind: "contractor", name: "Sameer Shaikh", firm: "Shaikh Constructions (example)", discipline: "Civil", email: "ss@example.com", phone: "98221 10004" },
    { id: "pt5", kind: "contractor", name: "Prakash Dessai", firm: "Dessai & Sons (example)", discipline: "Civil", email: "pd@example.com", phone: "98221 10005" },
    { id: "pt6", kind: "vendor", name: "Konkan Tiles (example)", firm: "Konkan Tiles", discipline: "Flooring", phone: "98221 10006" }
  ];
  const project_partners = [
    { id: "pp1", project_id: "p1", partner_id: "pt1", role: "Structural consultant", scope: "Structural design and stability certificate", fee: 150000, paid_by: "firm" },
    { id: "pp2", project_id: "p1", partner_id: "pt2", role: "MEP consultant", scope: "Electrical and plumbing design", fee: 80000, paid_by: "client" },
    { id: "pp3", project_id: "p1", partner_id: "pt3", role: "Main contractor", scope: "Civil and structural works", fee: 9450000, paid_by: "client" },
    { id: "pp4", project_id: "p3", partner_id: "pt1", role: "Structural consultant", scope: "Structural design", fee: 260000, paid_by: "firm" }
  ];
  const partner_payments = [{ id: "ppy1", project_partner_id: "pp1", paid_on: w(-12), amount: 67500, tds: 7500, reference: "NEFT 4471" }];
  const tenders = [
    { id: "tn1", project_id: "p1", package: "Civil & structural works", issued_on: w(-10), due_on: w(-8), status: "awarded", estimate: 9800000, bids: [{ partner_id: "pt3", amount: 9450000, note: "Includes 6% contingency" }, { partner_id: "pt4", amount: 9920000, note: "" }, { partner_id: "pt5", amount: 10350000, note: "Excludes site cleaning" }], awarded_partner_id: "pt3", awarded_amount: 9450000, notes: "Awarded after negotiation meeting." },
    { id: "tn2", project_id: "p3", package: "Piling and foundations", issued_on: d(-6), due_on: d(5), status: "open", estimate: 4200000, bids: [{ partner_id: "pt4", amount: 4050000, note: "" }, { partner_id: "pt5", amount: 4380000, note: "Bored piles 450 mm" }], notes: "" }
  ];
  const contractor_bills = [
    { id: "cb1", project_id: "p1", partner_id: "pt3", tender_id: "tn1", number: "RA-01", bill_date: w(-4), period_to: w(-5), claimed_to_date: 1450000, certified_to_date: 1380000, retention_pct: 5, deductions: 0, previous_certified: 0, net_payable: 1311000, status: "certified", certified_on: w(-3), notes: "Excavation, PCC and footings up to plinth.", shared_with_client: true },
    { id: "cb2", project_id: "p1", partner_id: "pt3", tender_id: "tn1", number: "RA-02", bill_date: d(-2), period_to: d(-3), claimed_to_date: 2600000, certified_to_date: 0, retention_pct: 5, deductions: 0, previous_certified: 1380000, net_payable: 0, status: "received", notes: "Plinth beams, columns up to first-floor slab.", shared_with_client: true }
  ];
  const drawing_comments = [
    { id: uid(), drawing_id: dws[2].id, rev_id: r0c, author_kind: "client", author_name: "Peter Mascarenhas", user_id: "demo-client", text: "Could the windows on the east elevation be a little larger? We'd like more morning light in the kitchen.", resolved: false, created_at: iso(addDays(t, -5)) + "T08:30:00Z" },
    { id: uid(), drawing_id: dws[2].id, rev_id: r0c, author_kind: "team", author_name: "Aisha Naik", text: "Yes, we can widen them to 1.5 m. We'll show this in the next revision.", resolved: false, created_at: iso(addDays(t, -4)) + "T10:00:00Z" }
  ];
  drawing_revisions.find(r => r.id === r2a).client_status = "approved";
  Object.assign(drawing_revisions.find(r => r.id === r2a), { client_decided_by: "Peter Mascarenhas", client_decided_at: w(-12) + "T10:00:00Z" });
  Object.assign(drawing_revisions.find(r => r.id === r1b), { client_status: "approved", client_decided_by: "Peter Mascarenhas", client_decided_at: w(-12) + "T10:00:00Z" });
  const allocations = [];
  const plan = { m1: [["p3", 16], ["p1", 6]], m2: [["p3", 18], ["p1", 10], ["p2", 10]], m3: [["p1", 24], ["p2", 20]], m4: [["p2", 22], ["p3", 16]], m5: [["p3", 24], ["p1", 8]] };
  for (let k = 0; k < 6; k++) for (const [mid, list] of Object.entries(plan)) for (const [pid, h] of list) if (!(k > 3 && pid === "p2")) allocations.push({ id: uid(), member_id: mid, project_id: pid, week_start: w(k), hours: k === 1 && mid === "m3" ? h + 8 : h });
  const notifications = [
    { id: uid(), member_id: "m1", kind: "drawing", text: "Peter Mascarenhas commented on " + dws[2].number + ": Could the windows on the east elevation be a little larger?", link: "#/projects/p1?tab=drawings", read: false, created_at: iso(addDays(t, -5)) + "T08:30:00Z" },
    { id: uid(), member_id: "m1", kind: "change", text: "Client asked for a change on Co-working Fit-out, Panjim: Add two phone booths", link: "#/projects/p2?tab=revisions", read: false, created_at: d(-3) + "T09:00:00Z" },
    { id: uid(), member_id: "m1", kind: "quotation", text: `Quotation QT/${fy}/005 (Auditorium Extension, Margao) was accepted by the client`, link: "#/quotations/q5", read: true, created_at: d(-2) + "T10:00:00Z" },
    { id: uid(), member_id: "m2", kind: "enquiry", text: "Follow up today with Sneha Prabhu (enquiry)", link: "#/enquiries", read: false, created_at: d(0) + "T03:30:00Z" },
    { id: uid(), member_id: "m3", kind: "task", text: "New task for you: Revise elevations for CR-03", link: "#/tasks", read: false, created_at: d(-1) + "T09:00:00Z" }
  ];

  const blog_posts = BLOG_SEED.map((p, i) => ({ id: "bp" + (i + 1), ...p, created_at: p.publish_at }));
  const site_publishes = [{ id: "sp1", at: d(-2) + "T10:00:00Z", status: "published", message: "8 articles live; 15 files uploaded", files: 15, by_name: "Meera Kamat" }];
  return { v: 5, session: "demo-admin", blog_posts, site_projects: seedProjects(), meetings: seedMeetings(), site_publishes, settings: S, members, member_costs, clients, client_contacts, quotations, projects, phases, milestones, tasks, change_requests, design_rounds,
    files, drawings, drawing_revisions, transmittals, site_visits, certificates, invoices, payments, expenses, time_entries, leaves, holidays, activity, email_log: [], blobs,
    enquiries, approvals, partners, project_partners, partner_payments, tenders, contractor_bills, drawing_comments, allocations, notifications, reminders_sent: [] };
}
function todayIsoSafe(t) { return iso(t); }
