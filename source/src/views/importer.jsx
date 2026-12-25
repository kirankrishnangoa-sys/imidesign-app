// Import from Excel or CSV: clients, running projects, past invoices, enquiries, consultants & contractors.
import { useState } from "preact/hooks";
import { useStore, db, S, toast } from "../lib/store.js";
import { num, round2, iso, todayIso, addDaysIso, parseDate, downloadCsv, INDIAN_STATES, money } from "../lib/format.js";
import { stagesFromTemplate, nextProjectNumber, invoiceTotals } from "../lib/calc.js";
import { Button, Panel, Seg, Table, Chip, cx } from "../components/ui.jsx";

const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
let xlsxLoading = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return xlsxLoading ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = XLSX_URL; s.onload = () => res(window.XLSX); s.onerror = () => { xlsxLoading = null; rej(new Error("Couldn't load the Excel reader. Check your internet connection, or save the sheet as CSV and import that.")); }; document.head.appendChild(s); });
}

/** a small CSV reader that copes with quotes, commas and line breaks inside cells */
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  const delim = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ""));
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** 2026-10-14, 14/10/2026, 14-10-26, 14.10.2026, 14 Oct 2026, Excel serial 46309 → "2026-10-14" (day first, as in India) */
export function parseAnyDate(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date && !isNaN(v)) return iso(v);
  const s = String(v).trim();
  let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return mk(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/.exec(s))) return mk(y4(+m[3]), +m[2], +m[1]);
  if ((m = /^(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*[\s\-,]+(\d{2,4})$/.exec(s)) && MONTHS[m[2].toLowerCase()]) return mk(y4(+m[3]), MONTHS[m[2].toLowerCase()], +m[1]);
  if ((m = /^([A-Za-z]{3})[A-Za-z]*\s+(\d{1,2}),?\s+(\d{4})$/.exec(s)) && MONTHS[m[1].toLowerCase()]) return mk(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  if (/^\d{5}(\.\d+)?$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return mk(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  return null;
}
const y4 = y => (y < 100 ? 2000 + y : y);
function mk(y, mo, d) { const x = new Date(y, mo - 1, d); return x.getFullYear() === y && x.getMonth() === mo - 1 && x.getDate() === d ? iso(x) : null; }
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const stateCode = v => { const s = String(v || "").trim(); if (!s) return null; if (/^\d{1,2}$/.test(s)) return s.padStart(2, "0"); return INDIAN_STATES.find(([, n]) => norm(n) === norm(s))?.[0] || null; };

/* each kind: columns [key, header, required?, aliases], an example row, and how to check and import a row */
const KINDS = {
  clients: {
    label: "Clients", file: "clients",
    cols: [["name", "Name", true, ["client", "clientname", "company"]], ["client_type", "Type", false, ["category"]], ["contact_person", "Contact person", false, ["contact", "attn"]], ["email", "Email", false, ["emailid", "mail"]], ["phone", "Phone", false, ["mobile", "contactno", "phoneno"]],
      ["address", "Address"], ["city", "City", false, ["town", "village"]], ["state", "State"], ["pincode", "PIN", false, ["pin", "pincode", "postcode"]], ["gstin", "GSTIN", false, ["gst", "gstno"]], ["pan", "PAN"], ["source", "Source"], ["notes", "Notes"]],
    example: ["Mascarenhas Family", "Individual", "Peter Mascarenhas", "peter@example.com", "98220 00001", "H. No. 214, Bairo Alto", "Aldona", "Goa", "403508", "", "", "Referral", ""],
    check: (r, ctx) => ctx.clientByName[norm(r.name)] ? "skip:Already in your clients" : r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email) ? "Email looks wrong" : null,
    async run(rows, api, ctx) {
      for (const r of rows) {
        const c = await api.insert("clients", clientRow(r));
        ctx.clientByName[norm(r.name)] = c;
        if (r.email) await api.insert("client_contacts", { client_id: c.id, name: r.contact_person || r.name, email: r.email.trim().toLowerCase(), phone: r.phone || null, is_billing: true, portal_access: false });
      }
    }
  },
  projects: {
    label: "Running projects", file: "projects",
    cols: [["number", "Project no.", false, ["projectno", "jobno", "code"]], ["name", "Project name", true, ["project", "name", "title"]], ["client", "Client", true, ["clientname", "customer"]], ["location", "Location", false, ["site", "place"]], ["project_type", "Type", false, ["projecttype", "category"]],
      ["area", "Area (sq ft)", false, ["area", "builtuparea", "sqft"]], ["fee", "Total fee (₹)", true, ["fee", "fees", "professionalfee", "totalfee"]], ["start", "Start date", false, ["start", "startdate", "date"]], ["stage", "Current stage", false, ["stage", "currentstage", "phase"]]],
    example: ["2601", "Warehouse, Verna", "Mascarenhas Family", "Verna, Goa", "Warehouse / PEB", "42000", "1850000", "01-04-2026", "Detailed Design & Calculations"],
    check: (r, ctx) => {
      if (!(num(r.fee) > 0)) return "Total fee is missing";
      if (r.number && ctx.projectNumbers.has(String(r.number).trim())) return "skip:Project number already used";
      if (ctx.projectNames.has(norm(r.name))) return "skip:Already in your projects";
      if (r.start && !parseAnyDate(r.start)) return "Start date not understood";
      if (r.stage && !/^(complete|completed|done)$/i.test(r.stage) && !ctx.stageNames.some(n => norm(n) === norm(r.stage))) return `Stage "${r.stage}" isn't one of your standard stages (${ctx.stageNames.join(", ")})`;
      return null;
    },
    async run(rows, api, ctx) {
      for (const r of rows) {
        const client = ctx.clientByName[norm(r.client)] || (ctx.clientByName[norm(r.client)] = await api.insert("clients", { name: r.client.trim(), client_type: "Individual", state_code: S.X.s.state_code || "30" }));
        const start = parseAnyDate(r.start) || todayIso();
        const number = String(r.number || "").trim() || nextProjectNumber([...S.data.projects, ...ctx.newProjects]);
        const proj = await api.insert("projects", { number, name: r.name.trim(), client_id: client.id, status: /^(complete|completed|done)$/i.test(r.stage || "") ? "complete" : "active", color: ((S.data.projects.length + ctx.newProjects.length) % 6) + 1,
          location: r.location || null, project_type: r.project_type || null, built_up_area: r.area ? num(r.area) : null, area_unit: "sq ft", manager_id: S.me?.id || null, start_date: start, notes: "Imported from spreadsheet" });
        ctx.newProjects.push(proj);
        const stages = stagesFromTemplate(S.X.s.stage_template, num(r.fee), start).filter(st => st.kind !== "advance");
        // the advance's share goes to the first stage, so the phase fees still add up to the total fee
        const advance = num(r.fee) - stages.reduce((a, st) => a + st.fee, 0);
        const cur = /^(complete|completed|done)$/i.test(r.stage || "") ? stages.length : Math.max(0, stages.findIndex(st => norm(st.name) === norm(r.stage)));
        let sort = 0;
        for (const [i, st] of stages.entries()) {
          const fee = st.fee + (i === 0 ? advance : 0);
          const ph = await api.insert("phases", { project_id: proj.id, name: st.name, sort: sort++, fee, start_date: st.start_date, end_date: st.end_date, deliverables: st.deliverables || null, revisions_included: num(st.revisions ?? S.X.s.revisions_included),
            achieved_on: i < cur ? (st.end_date < todayIso() ? st.end_date : todayIso()) : null, unlock_override: i === cur ? "Imported from spreadsheet: earlier stages were billed outside the app" : null });
          if (i >= cur && fee > 0) await api.insert("milestones", { project_id: proj.id, phase_id: ph.id, name: "On completion", amount: fee, trigger: "complete", sort: 1 });
        }
        await api.insert("activity", { project_id: proj.id, client_id: client.id, kind: "project", text: "Project imported from spreadsheet", actor: S.me?.name || "Team", at: new Date().toISOString() });
      }
    }
  },
  invoices: {
    label: "Past invoices", file: "invoices",
    cols: [["number", "Invoice no.", true, ["invoiceno", "invno", "billno", "number"]], ["date", "Invoice date", true, ["date", "invoicedate", "billdate"]], ["client", "Client", true, ["clientname", "customer"]], ["project", "Project no. or name", false, ["project", "projectno", "projectname"]],
      ["description", "Description", false, ["particulars", "details"]], ["amount", "Amount before GST (₹)", true, ["amount", "taxablevalue", "value", "basic"]], ["gst", "GST %", false, ["gst", "gstrate", "taxrate"]], ["due", "Due date", false, ["due", "duedate"]],
      ["received", "Amount received (₹)", false, ["received", "amountreceived", "paid"]], ["tds", "TDS (₹)", false, ["tds"]], ["paid_on", "Received on", false, ["paidon", "receivedon", "paymentdate"]]],
    example: ["INV/25-26/014", "15-03-2026", "Mascarenhas Family", "2601", "Schematic Design: on completion", "277500", "18", "30-03-2026", "299700", "27750", "28-03-2026"],
    check: (r, ctx) => {
      if (ctx.invoiceNumbers.has(String(r.number).trim())) return "skip:Invoice number already in the app";
      if (!parseAnyDate(r.date)) return "Invoice date not understood";
      if (!(num(r.amount) > 0)) return "Amount is missing";
      if (num(r.received) > 0 && !parseAnyDate(r.paid_on || r.date)) return "Received-on date not understood";
      return null;
    },
    async run(rows, api, ctx) {
      for (const r of rows) {
        const client = ctx.clientByName[norm(r.client)] || (ctx.clientByName[norm(r.client)] = await api.insert("clients", { name: r.client.trim(), client_type: "Individual", state_code: S.X.s.state_code || "30" }));
        const proj = [...S.data.projects, ...ctx.newProjects].find(p => r.project && (String(p.number) === String(r.project).trim() || norm(p.name) === norm(r.project)));
        const date = parseAnyDate(r.date), rate = r.gst === "" || r.gst === undefined ? num(S.X.s.tax_rate) : num(r.gst);
        const v = await api.insert("invoices", { number: String(r.number).trim(), project_id: proj?.id || null, client_id: client.id, issue_date: date, due_date: parseAnyDate(r.due) || addDaysIso(date, num(S.X.s.payment_terms) || 15), status: "issued",
          tax_rate: rate, tax_mode: S.X.s.tax_mode === "none" ? "none" : S.X.s.tax_mode || "gst", place_of_supply: client.state_code || S.X.s.state_code || null,
          lines: [{ description: r.description || "Professional fees", sac: S.X.s.sac, amount: num(r.amount), taxable: true }], notes: "Imported from spreadsheet", reminders_paused: true, sent_at: date + "T10:00:00Z" });
        ctx.invoiceNumbers.add(v.number);
        if (num(r.received) > 0 || num(r.tds) > 0) await api.insert("payments", { invoice_id: v.id, paid_on: parseAnyDate(r.paid_on) || date, amount: num(r.received), tds: num(r.tds), mode: "Imported", reference: null });
      }
    }
  },
  enquiries: {
    label: "Enquiries", file: "enquiries",
    cols: [["name", "Name", true, ["client", "lead"]], ["phone", "Phone", false, ["mobile"]], ["email", "Email"], ["source", "Source"], ["project_type", "Project type", false, ["type"]], ["location", "Location"], ["budget", "Budget"], ["brief", "Brief", false, ["requirement", "notes", "details"]], ["follow", "Next follow-up", false, ["followup", "nextfollowup"]]],
    example: ["Sneha Prabhu", "98230 11111", "sneha@example.com", "Website", "Commercial", "Saligao", "₹1.2 Cr", "MEP and fire design for an office block", "20-10-2026"],
    check: (r, ctx) => ctx.enquiryNames.has(norm(r.name)) ? "skip:Already in enquiries" : r.follow && !parseAnyDate(r.follow) ? "Follow-up date not understood" : null,
    async run(rows, api) { await api.insertMany("enquiries", rows.map(r => ({ name: r.name.trim(), phone: r.phone || null, email: r.email || null, source: r.source || null, project_type: r.project_type || null, location: r.location || null, budget: r.budget || null, brief: r.brief || null, status: "new", next_follow_up: parseAnyDate(r.follow), assigned_to: S.me?.id || null, log: [] }))); }
  },
  partners: {
    label: "Consultants & contractors", file: "consultants-contractors",
    cols: [["kind", "Kind (consultant / contractor / vendor)", false, ["kind", "category", "type"]], ["name", "Contact person", true, ["name", "contact"]], ["firm", "Firm", false, ["company"]], ["discipline", "Discipline / trade", false, ["discipline", "trade"]], ["phone", "Phone", false, ["mobile"]], ["email", "Email"], ["gstin", "GSTIN", false, ["gst"]], ["pan", "PAN"], ["address", "Address"]],
    example: ["consultant", "Anil Kamat", "Kamat Structural Consultants", "Structural", "98221 10001", "anil@example.com", "", "", "Panaji"],
    check: (r, ctx) => ctx.partnerNames.has(norm(r.firm || r.name)) ? "skip:Already in your directory" : null,
    async run(rows, api) { await api.insertMany("partners", rows.map(r => ({ kind: /contract/i.test(r.kind) ? "contractor" : /vendor|supplier/i.test(r.kind) ? "vendor" : "consultant", name: r.name.trim(), firm: r.firm || null, discipline: r.discipline || null, phone: r.phone || null, email: r.email || null, gstin: (r.gstin || "").toUpperCase() || null, pan: (r.pan || "").toUpperCase() || null, address: r.address || null }))); }
  }
};
function clientRow(r) {
  const g = String(r.gstin || "").toUpperCase().replace(/\s/g, "");
  return { name: r.name.trim(), client_type: r.client_type || (g ? "Company" : "Individual"), contact_person: r.contact_person || null, email: r.email ? r.email.trim().toLowerCase() : null, phone: r.phone || null, address: r.address || null, city: r.city || null,
    state_code: stateCode(r.state) || (g ? g.slice(0, 2) : S.X.s.state_code || "30"), pincode: r.pincode ? String(r.pincode).trim() : null, gstin: g || null, pan: String(r.pan || "").toUpperCase() || (g ? g.slice(2, 12) : null), source: r.source || null, notes: r.notes || null };
}

/** match spreadsheet headers to our columns */
function mapRows(kind, table) {
  const k = KINDS[kind];
  const [head, ...body] = table;
  const idx = {};
  head.forEach((h, i) => {
    const n = norm(h);
    const col = k.cols.find(([key, label, , al]) => !(key in idx) && (norm(label) === n || norm(key) === n || (al || []).includes(n))) || k.cols.find(([key, label]) => !(key in idx) && n && norm(label).startsWith(n));
    if (col) idx[col[0]] = i;
  });
  const missing = k.cols.filter(([key, , req]) => req && !(key in idx)).map(([, label]) => label);
  const rows = body.map(cells => Object.fromEntries(k.cols.map(([key]) => [key, key in idx ? String(cells[idx[key]] ?? "").trim() : ""])));
  return { rows, missing, matched: Object.keys(idx).length };
}

export function ImportPanel() {
  const { data, X } = useStore();
  const [kind, setKind] = useState("clients");
  const [parsed, setParsed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const k = KINDS[kind];
  const ctx = () => ({
    clientByName: Object.fromEntries(data.clients.map(c => [norm(c.name), c])),
    projectNumbers: new Set(data.projects.map(p => String(p.number))), projectNames: new Set(data.projects.map(p => norm(p.name))),
    invoiceNumbers: new Set(data.invoices.map(v => String(v.number))), enquiryNames: new Set(data.enquiries.map(e => norm(e.name))),
    partnerNames: new Set(data.partners.map(p => norm(p.firm || p.name))), stageNames: X.s.stage_template.filter(s => s.kind !== "advance").map(s => s.name), newProjects: []
  });
  const template = () => downloadCsv(`import-${k.file}.csv`, [k.cols.map(c => c[1] + (c[2] ? " *" : "")), k.example]);
  const read = async file => {
    setDone(null); setParsed(null);
    try {
      let table;
      if (/\.(csv|txt)$/i.test(file.name)) table = parseCsv(await file.text());
      else {
        const XLSX = await loadXlsx();
        const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        table = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }).map(r => r.map(c => (c instanceof Date ? iso(new Date(c.getTime() + 12 * 3600e3)) : c)));
        table = table.filter(r => r.some(c => String(c).trim() !== ""));
      }
      if (table.length < 2) throw new Error("That sheet has no rows under the headings.");
      table[0] = table[0].map(h => String(h).replace(/\s*\*$/, ""));
      const m = mapRows(kind, table);
      const c = ctx();
      const seen = new Set();
      m.rows = m.rows.map(r => {
        const req = k.cols.filter(([key, , rq]) => rq && !String(r[key] || "").trim()).map(([, l]) => l);
        let issue = req.length ? `Missing ${req.join(", ")}` : k.check(r, c);
        const key = norm(r.number || r.name);
        if (!issue && seen.has(key)) issue = "skip:Repeated in this sheet";
        seen.add(key);
        return { r, issue };
      });
      setParsed({ ...m, file: file.name });
    } catch (e) { toast(e.message || "Couldn't read that file.", true); }
  };
  const ok = parsed ? parsed.rows.filter(x => !x.issue) : [];
  const run = async () => {
    setBusy(true);
    const c = ctx();
    const r = await db.batch(api => k.run(ok.map(x => x.r), api, c).then(() => ok.length), `Imported ${ok.length} ${k.label.toLowerCase()}`);
    setBusy(false);
    if (r) { setDone(ok.length); setParsed(null); }
  };
  return (
    <Panel title="Import from Excel">
      <p class="muted">Bring in what you already keep in spreadsheets. Download the template, fill it in (or rename your own column headings to match), then choose the file. Excel (.xlsx) and CSV both work. Nothing is saved until you press Import.</p>
      <Seg label="What to import" value={kind} onChange={v => { setKind(v); setParsed(null); setDone(null); }} options={Object.entries(KINDS).map(([key, x]) => [key, x.label])} />
      {kind === "projects" && <p class="small">Each project gets your standard stages and its fee split by them. Stages before the <b>current stage</b> are marked done (billed outside the app), the current stage is open, and later stages bill as normal. Write <b>Complete</b> for finished projects.</p>}
      {kind === "invoices" && <p class="small">Invoices are added as already sent, with the amount received and TDS recorded as a payment. Automatic reminders are paused on imported invoices; switch them on from the invoice if you want them.</p>}
      <div class="row wrap import-row">
        <Button onClick={template}>Download template</Button>
        <label class="btn primary" for="imp-file">Choose Excel or CSV file</label>
        <input id="imp-file" type="file" class="visually-hidden" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={e => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) read(f); }} />
      </div>
      {done !== null && <p class="ok-msg">Imported {done} {k.label.toLowerCase()}.</p>}
      {parsed && <>
        {parsed.missing.length > 0 && <p class="field-err">Couldn't find these columns in {parsed.file}: {parsed.missing.join(", ")}. Rename the headings to match the template.</p>}
        <p class="small"><b>{ok.length}</b> ready to import{parsed.rows.length - ok.length ? <>, {parsed.rows.length - ok.length} will be left out (see below)</> : ""}.</p>
        <Table class="compact"><thead><tr><th>#</th>{k.cols.filter(c => c[2] || parsed.rows.some(x => x.r[c[0]])).slice(0, 5).map(c => <th>{c[1]}</th>)}<th>Check</th></tr></thead>
          <tbody>{parsed.rows.slice(0, 200).map((x, i) => <tr class={cx(x.issue && "dim")}><td class="mono">{i + 2}</td>{k.cols.filter(c => c[2] || parsed.rows.some(y => y.r[c[0]])).slice(0, 5).map(c => <td>{c[0] === "fee" || c[0] === "amount" ? money(x.r[c[0]]) : x.r[c[0]]}</td>)}
            <td>{x.issue ? <Chip tone={x.issue.startsWith("skip:") ? "" : "bad"} plain>{x.issue.replace(/^skip:/, "")}</Chip> : <Chip tone="good" plain>Ready</Chip>}</td></tr>)}</tbody></Table>
        <div class="row"><Button kind="primary" disabled={!ok.length || busy || parsed.missing.length > 0} onClick={run}>{busy ? "Importing…" : `Import ${ok.length}`}</Button><Button kind="ghost" onClick={() => setParsed(null)}>Cancel</Button></div>
      </>}
    </Panel>
  );
}
