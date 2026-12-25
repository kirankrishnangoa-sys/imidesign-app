// Marketing: a contact list of architects, builders and owners, personal emails sent one at a time from
// the firm's address (through the send-email function), and a tracker of where each contact stands.
import { useState } from "preact/hooks";
import { useStore, db, S, api, toast } from "../lib/store.js";
import { brandEmail } from "../lib/email.js";
import { fmtDate, fmtDateShort, todayIso } from "../lib/format.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Stat, Seg, Check, cx } from "../components/ui.jsx";
import { WhatsAppButton } from "../components/share.jsx";

export const AUD = { architect: "Architect", builder: "Builder / developer", owner: "Owner", commercial: "Shop, clinic or hotel", industrial: "Industrial unit", structural: "Structural consultant" };
export const STAGE = {
  to_contact: ["To contact", ""], emailed: ["Emailed", "accent"], replied: ["Replied", "warn"], first_look: ["Free check sent", "accent"],
  meeting: ["Meeting held", "warn"], quoted: ["Quoted", "accent"], won: ["Won", "good"], lost: ["Lost", "bad"], dnc: ["Do not contact", "bad"]
};
const OPEN = ["to_contact", "emailed", "replied", "first_look", "meeting", "quoted"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GAP_DAYS = 3;          // don't email the same contact twice within this many days
const MAX_PER_SEND = 25;     // keep each send small and personal

const SIGN = "Warm regards,\n{sender}\n{sender_title}IMI Design\nS6, Second Floor, Karma Point, Vasco da Gama, Goa 403802\n{phone} (call or WhatsApp) · {sender_email}";
const SERVICES = "• Electrical: load and maximum demand, transformer and DG sizing, cables, lighting, earthing, single-line and riser diagrams\n• Plumbing: water supply, sump and overhead tank, pumps, hot water, drainage and rainwater\n• HVAC: heat load, air conditioning, and ventilation for basements, kitchens and toilets\n• Fire protection: hydrants, sprinklers and fire alarm, with the drawings and Form I for the fire NOC\n• Plotted layouts: roads, drains, sewer, water mains and street lighting";
export const TEMPLATES = [
  { id: "architect", name: "Architects: introducing our MEP services", audience: "architect",
    subject: "MEP design consultants for your projects in Goa",
    body: "Dear {first_name},\n\nI'm {sender} from IMI Design, an MEP engineering consultancy at Karma Point, Vasco da Gama. We'd like to be the MEP team on your next project.\n\nWe design all the building services, coordinated with your architectural drawings:\n" + SERVICES + "\n\nHow we work with architects: we fix shaft sizes, plant rooms, the meter room and tank spaces at concept stage, so your plans don't have to change late. Every drawing set carries its calculations and lists the codes it follows, and we answer the contractor's questions on site.\n\nOur offer: send us the drawings of one current project. Within two working days we'll send you a free one-page MEP check covering the electrical load, tank sizes, fire systems and the spaces to reserve, with a fixed fee for the design. No obligation.\n\nHow we work with architects, in Goa, Karnataka, Maharashtra and Kerala: https://imidesign.in/mep-consultants-for-architects/?utm_source=email&utm_campaign=nov26-architects\nWe're a young practice, and our work is open to see: https://imidesign.in/projects/?utm_source=email&utm_campaign=nov26-architects\nOur company profile: https://imidesign.in/IMI-Design-Company-Profile.pdf\n\nCould we meet for 20 minutes at your office in the next two weeks?\n\n" + SIGN },
  { id: "builder", name: "Builders: introducing our MEP services", audience: "builder",
    subject: "MEP design for your next project: electrical, plumbing, HVAC and fire",
    body: "Dear {first_name},\n\nI'm {sender} from IMI Design, an MEP engineering consultancy in Vasco da Gama. We design the complete building services for apartment, commercial and mixed-use buildings, so you deal with one consultant for all of them:\n" + SERVICES + "\n\nWhy it matters to a developer: services sized by rule of thumb cost money twice, once in oversized equipment and again in changes on site. We size every transformer, pump, tank and cable from your building, coordinate the services with the structure and the architect's plans, and prepare the drawings for the electricity load sanction and the fire NOC.\n\nOur offer: send us the drawings of one project. Within two working days we'll send a free one-page MEP check of its electrical, water and fire requirements, with a fixed fee for the design.\n\nOur company profile: https://imidesign.in/IMI-Design-Company-Profile.pdf\nWhat we do for builders and developers: https://imidesign.in/mep-consultants-for-builders/?utm_source=email&utm_campaign=nov26-builders\n\nCould we meet for 20 minutes at your site office or ours?\n\n" + SIGN },
  { id: "owner", name: "Owners, shops, clinics and hotels: introducing our MEP services", audience: "owner",
    subject: "Electrical, plumbing, AC and fire design for your building",
    body: "Dear {first_name},\n\nI'm {sender} from IMI Design, an MEP engineering consultancy in Vasco da Gama. We design the electrical wiring, water supply and drainage, air conditioning and fire safety for homes, villas, shops, clinics, offices and small hotels in Goa.\n\nMost problems people live with later, like weak showers upstairs, tripping circuits, corroded AC units or a fire NOC query, start with a building whose services were never properly designed. A complete set of MEP drawings before the contractor starts costs far less than fixing these afterwards.\n\nIf you send us your architect's drawings, we'll send a free one-page check of what the building needs and a fixed fee for the design. You can see a villa we designed at https://imidesign.in/projects/villa-plumbing-arossim/?utm_source=email&utm_campaign=nov26-clients\n\n" + SIGN },
  { id: "industrial", name: "Industrial units: introducing our MEP services", audience: "industrial",
    subject: "Electrical, fire and utilities design for your unit",
    body: "Dear {first_name},\n\nI'm {sender} from IMI Design, an MEP engineering consultancy in Vasco da Gama. We design electrical, fire protection, plumbing and ventilation systems for factories, warehouses and workshops in Goa's industrial estates.\n\nFor industrial units we look after: the connected load and transformer size, power factor correction, cables and distribution, earthing and lightning protection, fire hydrants, sprinklers and detection based on what you store and process, water supply and drainage, and ventilation.\n\nMore on our industrial work: https://imidesign.in/mep-consultants-for-industries/?utm_source=email&utm_campaign=nov26-industries\n\nIf you're planning an extension, a new shed or a power upgrade, send us the layout and we'll send a free one-page check of what it needs, with a fixed fee for the design.\n\nOur company profile: https://imidesign.in/IMI-Design-Company-Profile.pdf\n\n" + SIGN },
  { id: "structural", name: "Structural consultants: working together", audience: "structural",
    subject: "MEP design to go with your structural work",
    body: "Dear {first_name},\n\nI'm {sender} from IMI Design, an MEP engineering consultancy at Karma Point, Vasco da Gama. Builders often ask their structural engineer who should do the electrical, plumbing, HVAC and fire design. We'd like to be someone you can recommend.\n\nWhat we give the structural engineer, early and in writing:\n• Weights and footprints of overhead and fire tanks, pumps, transformers, DG sets, AC outdoor units and rooftop solar\n• Sleeve sizes and positions through beams, and shaft openings in slabs, before you issue reinforcement drawings\n• Sump, STP and lift pit sizes for the underground structure\n• Earthing and lightning down conductors that work with the reinforcement\n\nWe quote directly to the client with our own scope and fee, so there's nothing for you to manage, only fewer cored beams on site.\n\nHow we work with structural consultants: https://imidesign.in/mep-consultants-for-structural-engineers/?utm_source=email&utm_campaign=nov26-structural\nOur company profile: https://imidesign.in/IMI-Design-Company-Profile.pdf\n\nCould we meet for 20 minutes? We work across Goa and in Karnataka, Maharashtra and Kerala.\n\n" + SIGN },
  { id: "followup", name: "Follow-up with useful guides", audience: "",
    subject: "A few short guides from our engineers",
    body: "Dear {first_name},\n\nI wrote to you a few weeks ago about IMI Design's MEP services. I won't keep asking, but I thought these guides from our engineers might be useful on your current projects:\n\nElectrical load calculation and the transformer size for an apartment building: https://imidesign.in/blog/electrical-load-calculation-load-sanction-goa/?utm_source=email&utm_campaign=nov26-followup\n\nHow big the sump and overhead tank should be: https://imidesign.in/blog/sump-overhead-tank-size-apartments/?utm_source=email&utm_campaign=nov26-followup\n\nWhat NBCS 2026 changes for fire, electrical and plumbing design: https://imidesign.in/blog/nbcs-2026-what-changes-for-building-services/?utm_source=email&utm_campaign=nov26-followup\n\nWhenever a project needs electrical, plumbing, HVAC or fire design, just send the drawings.\n\n" + SIGN }
];
const OPT_OUT = "If you'd rather not hear from us, reply \"no thanks\" and we won't write again.";

const firstName = l => { const n = String(l.name || "").replace(/^(ar\.?|er\.?|dr\.?|mr\.?|mrs\.?|ms\.?|shri\.?)\s+/i, "").trim(); return n.split(/\s+/)[0] || "Sir / Madam"; };
const salutation = l => /^(ar|er|dr)\.?\s/i.test(l.name || "") ? l.name.trim() : firstName(l);   // "Ar. Priya Naik", else the first name
export function fillFor(tpl, l) {
  const s = S.X.s;
  const v = { first_name: salutation(l), name: l.name || "", firm: l.firm || "", town: l.town || "", firm_or_next: l.firm ? l.firm + (/s$/i.test(l.firm) ? "' next project" : "'s next project") : "your next project",
    sender: S.me?.name || s.name || "IMI Design", sender_title: S.me?.title ? S.me.title + ", " : "",
    sender_email: S.me?.email || s.email || "projects@imidesign.in", phone: S.me?.phone || s.phone || "+91 94057 07777" };
  return String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
}
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/** plain text → the branded email: paragraphs, line breaks, links, and the opt-out line */
export function marketingHtml(text) {
  const link = t => t.replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, u => `<a href="${u}" style="color:#c0151b;font-weight:700">${u.replace(/^https:\/\//, "").replace(/\?utm_[^\s]*$/, "")}</a>`);
  const paras = String(text || "").trim().split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${link(esc(p)).replace(/\n/g, "<br>")}</p>`).join("");
  return brandEmail(S.X.s, paras + `<p style="margin:18px 0 0;font-size:12px;color:#5a6472">${esc(OPT_OUT)}</p>`);
}

const lastSent = (data, id) => data.email_log.filter(e => e.ref_id === id && e.kind === "marketing" && e.status === "sent").map(e => e.at).sort().pop();
const daysSince = iso => (Date.now() - new Date(iso).getTime()) / 864e5;

export function Marketing() {
  const { data } = useStore();
  const [aud, setAud] = useState("all");
  const [stage, setStage] = useState("open");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(new Set());
  const [edit, setEdit] = useState(null);
  const [importing, setImporting] = useState(false);
  const [compose, setCompose] = useState(null);
  const [news, setNews] = useState(false);
  const leads = data.leads || [];
  const lastNews = data.email_log.filter(e => e.kind === "newsletter" && e.status === "sent").map(e => e.at).sort().pop();
  const ql = q.trim().toLowerCase();
  const list = leads.filter(l => (aud === "all" || l.audience === aud) && (stage === "all" || (stage === "open" ? OPEN.includes(l.stage) : l.stage === stage))
      && (!ql || [l.name, l.firm, l.town, l.email].join(" ").toLowerCase().includes(ql)))
    .sort((a, b) => String(a.next_date || "9999").localeCompare(String(b.next_date || "9999")) || String(a.name).localeCompare(String(b.name)));
  const count = k => leads.filter(l => l.stage === k).length;
  const sentThisWeek = data.email_log.filter(e => e.kind === "marketing" && e.status === "sent" && daysSince(e.at) <= 7).length;
  const toggle = id => setSel(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = list.length > 0 && list.every(l => sel.has(l.id));
  const chosen = leads.filter(l => sel.has(l.id));
  const ti = todayIso();
  return (
    <>
      <PageHead title="Marketing" sub="Architects, builders and owners you're reaching out to, the emails you send them, and where each one stands."
        actions={<><Button onClick={() => setImporting(true)}>Add a list</Button><Button onClick={() => setEdit({})}>New contact</Button>
          <Button onClick={() => setNews(true)}>Monthly newsletter</Button>
          <Button kind="primary" disabled={!chosen.length} onClick={() => setCompose(chosen)}>{chosen.length ? `Email ${chosen.length} selected` : "Select contacts to email"}</Button></>} />
      <div class="stats">
        <Stat label="Contacts" value={leads.length} sub={`${count("to_contact")} not contacted yet`} />
        <Stat label="Emails this week" value={sentThisWeek} sub="Keep it to about 20 new contacts a week" />
        <Stat label="Replied or met" value={count("replied") + count("first_look") + count("meeting")} sub={`${count("quoted")} quoted`} />
        <Stat label="Won" value={count("won")} sub={`${count("dnc")} asked not to be contacted`} />
      </div>
      {leads.length > 0 && (!lastNews || daysSince(lastNews) > 30) && <p class="note-bar">{lastNews ? `Your last newsletter went out ${Math.round(daysSince(lastNews))} days ago.` : "You haven't sent a newsletter yet."} A short monthly email with your latest article and project keeps you in mind for the next project. <button type="button" class="link" onClick={() => setNews(true)}>Write this month's newsletter</button></p>}
      <div class="toolbar wrap">
        <Seg label="Audience" value={aud} onChange={setAud} options={[["all", "All"], ...Object.entries(AUD).map(([k, v]) => [k, v.split(" ")[0].replace(",", "")])]} />
        <Select value={stage} onValue={setStage} aria-label="Stage" options={[["open", "Open"], ["all", "All stages"], ...Object.entries(STAGE).map(([k, v]) => [k, v[0]])]} />
        <Input value={q} onValue={setQ} placeholder="Search name, firm, town" aria-label="Search contacts" />
      </div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th><input type="checkbox" aria-label="Select all shown" checked={allOn} onChange={() => setSel(s => { const n = new Set(s); list.forEach(l => (allOn ? n.delete(l.id) : (l.stage !== "dnc" && n.add(l.id)))); return n; })} /></th>
            <th>Contact</th><th>Audience</th><th>Stage</th><th>Last email</th><th>Next step</th></tr></thead>
          <tbody>{list.map(l => { const ls = lastSent(data, l.id); return (
            <tr class="click" onClick={() => setEdit(l)}>
              <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={"Select " + l.name} disabled={l.stage === "dnc"} checked={sel.has(l.id)} onChange={() => toggle(l.id)} /></td>
              <td><b>{l.name}</b>{l.firm && <> · {l.firm}</>}<br /><small>{[l.town, l.email || "no email", l.phone].filter(Boolean).join(" · ")}</small></td>
              <td><small>{AUD[l.audience] || "—"}</small></td>
              <td><Chip tone={STAGE[l.stage]?.[1]}>{STAGE[l.stage]?.[0] || l.stage}</Chip></td>
              <td class="nowrap"><small>{ls ? fmtDateShort(ls.slice(0, 10)) : "—"}</small></td>
              <td><small class={cx(l.next_date && l.next_date <= ti && OPEN.includes(l.stage) && "neg")}>{[l.next_step, l.next_date && fmtDateShort(l.next_date)].filter(Boolean).join(", ") || "—"}</small></td>
            </tr>); })}</tbody>
        </Table> : <p class="note">{leads.length ? "No contacts match." : "No contacts yet. Add architects, builders and owners one by one, or paste a list with Add a list."}</p>}
      </Panel>
      <p class="small muted">Emails go one at a time from your firm's address, each addressed to one person by name, with a line telling them how to opt out. Anyone who asks not to be contacted: open them and set the stage to Do not contact.</p>
      {edit && <LeadEditor lead={edit.id ? edit : null} onClose={() => setEdit(null)} onEmail={l => { setEdit(null); setCompose([l]); }} />}
      {importing && <ImportLeads onClose={() => setImporting(false)} />}
      {news && <Newsletter onClose={() => setNews(false)} />}
      {compose && <Compose leads={compose} onClose={sent => { setCompose(null); if (sent) setSel(new Set()); }} />}
    </>
  );
}

function LeadEditor({ lead, onClose, onEmail }) {
  const { data } = useStore();
  const [f, setF] = useState(() => lead ? { ...lead } : { name: "", firm: "", audience: "architect", town: "", email: "", phone: "", stage: "to_contact", next_step: "", next_date: "", notes: "", source: "" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    if (!f.name.trim()) return setErr("Add the person's name.");
    if (f.email && !EMAIL.test(f.email.trim())) return setErr("Check the email address.");
    const row = { name: f.name.trim(), firm: f.firm || null, audience: f.audience, town: f.town || null, email: f.email ? f.email.trim().toLowerCase() : null, phone: f.phone || null,
      stage: f.stage, next_step: f.next_step || null, next_date: f.next_date || null, notes: f.notes || null, source: f.source || null };
    const r = lead ? await db.update("leads", lead.id, row, "Contact saved") : await db.insert("leads", row, "Contact added");
    if (r) onClose();
  };
  const log = lead ? data.email_log.filter(e => e.ref_id === lead.id && e.kind === "marketing").sort((a, b) => String(b.at).localeCompare(String(a.at))) : [];
  const wa = `Hello ${salutation(f)}, this is ${S.me?.name || "IMI Design"} from IMI Design, Vasco. I emailed you about our MEP design services: electrical, plumbing, HVAC and fire protection. If you have a project coming up, send us the drawings and we'll do a free one-page MEP check within two days. imidesign.in`;
  return (
    <Modal title={lead ? lead.name : "New contact"} onClose={onClose} size="wide"
      footer={<>{lead ? <ConfirmButton onConfirm={async () => { if (await db.remove("leads", lead.id, "Contact deleted")) onClose(); }}>Delete</ConfirmButton> : <span />}
        <div class="row">{lead && f.email && f.stage !== "dnc" && <Button onClick={() => onEmail(lead)}>Email</Button>}<Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Name" id="ld-n" hint="As you'd address them, e.g. Ar. Priya Naik"><Input id="ld-n" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Firm" id="ld-f"><Input id="ld-f" value={f.firm} onValue={v => set("firm", v)} /></Field>
        <Field label="Audience" id="ld-a"><Select id="ld-a" value={f.audience} onValue={v => set("audience", v)} options={Object.entries(AUD)} /></Field>
        <Field label="Town" id="ld-t"><Input id="ld-t" value={f.town} onValue={v => set("town", v)} /></Field>
        <Field label="Email" id="ld-e"><Input id="ld-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="Phone" id="ld-p"><Input id="ld-p" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <Field label="Stage" id="ld-s"><Select id="ld-s" value={f.stage} onValue={v => set("stage", v)} options={Object.entries(STAGE).map(([k, v]) => [k, v[0]])} /></Field>
        <Field label="Where you found them" id="ld-src" hint="Google Maps, IIA Goa, CREDAI, site board…"><Input id="ld-src" value={f.source} onValue={v => set("source", v)} /></Field>
        <Field label="Next step" id="ld-ns"><Input id="ld-ns" value={f.next_step} onValue={v => set("next_step", v)} placeholder="Call, visit, send article…" /></Field>
        <Field label="Next step date" id="ld-nd"><Input id="ld-nd" type="date" value={f.next_date || ""} onValue={v => set("next_date", v)} /></Field>
        <Field label="Notes" id="ld-no" wide><Textarea id="ld-no" rows={3} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
      {f.phone && f.stage !== "dnc" && <div class="row" style="margin-top:8px"><WhatsAppButton phone={f.phone} text={wa} label="WhatsApp follow-up" size="small" /></div>}
      {log.length > 0 && <><h3 style="margin-top:18px">Emails sent</h3><ul class="mk-log">{log.map(e => <li><small>{fmtDate(String(e.at).slice(0, 10))} · {e.subject} · {e.status}</small></li>)}</ul></>}
    </Modal>
  );
}

function ImportLeads({ onClose }) {
  const { data } = useStore();
  const [aud, setAud] = useState("architect");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const have = new Set((data.leads || []).map(l => (l.email || "").toLowerCase()).filter(Boolean));
  const rows = text.split(/\r?\n/).map(r => r.trim()).filter(Boolean).map(r => {
    const c = r.split(/\t|,/).map(x => x.trim());
    const email = c.find(x => EMAIL.test(x)) || "";
    const phone = c.find(x => /^\+?[\d\s-]{8,}$/.test(x)) || "";
    const rest = c.filter(x => x && x !== email && x !== phone);
    return { name: rest[0] || "", firm: rest[1] || "", town: rest[2] || "", email: email.toLowerCase(), phone };
  }).filter(r => r.name && !/^name$/i.test(r.name));
  const fresh = rows.filter(r => !r.email || !have.has(r.email));
  const add = async () => {
    setBusy(true);
    const r = await db.insertMany("leads", fresh.map(x => ({ ...x, email: x.email || null, phone: x.phone || null, firm: x.firm || null, town: x.town || null, audience: aud, stage: "to_contact" })), `${fresh.length} contacts added`);
    setBusy(false); if (r) onClose();
  };
  return (
    <Modal title="Add a list of contacts" onClose={onClose} size="wide"
      footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={!fresh.length || busy} onClick={add}>{busy ? "Adding…" : `Add ${fresh.length} contacts`}</Button></div></>}>
      <p>Paste one contact per line: <b>name, firm, town, email, phone</b>. Copying rows from a spreadsheet works too. Only use contact details people have published for business enquiries.</p>
      <Field label="They are" id="im-a"><Select id="im-a" value={aud} onValue={setAud} options={Object.entries(AUD)} /></Field>
      <Field label="Contacts" id="im-t" wide><Textarea id="im-t" rows={8} value={text} onValue={setText} placeholder={"Ar. Priya Naik, Naik Associates, Margao, priya@example.com, 98220 00000"} /></Field>
      {rows.length > 0 && <p class="small muted">{rows.length} lines read{rows.length - fresh.length ? `, ${rows.length - fresh.length} already in your contacts` : ""}{fresh.some(r => !r.email) ? `, ${fresh.filter(r => !r.email).length} without an email` : ""}.</p>}
    </Modal>
  );
}

/* ---------- monthly newsletter: latest articles, a recent project and the calculators, to every contact ---------- */
const SITE = "https://imidesign.in";
export function newsletterDraft(data, since, month) {
  const live = (data.blog_posts || []).filter(p => p.status === "published" && new Date(p.publish_at) <= new Date()).sort((a, b) => String(b.publish_at).localeCompare(String(a.publish_at)));
  const fresh = live.filter(p => !since || String(p.publish_at) > since);
  const posts = (fresh.length ? fresh : live).slice(0, 2);
  const proj = (data.site_projects || []).filter(p => p.status === "published").sort((a, b) => String(b.updated_at || b.created_at).localeCompare(String(a.updated_at || a.created_at)))[0];
  const utm = `?utm_source=email&utm_campaign=newsletter-${month.toLowerCase().replace(/\s+/g, "-")}`;
  const parts = [`Dear {first_name},`, `A short note from IMI Design for ${month}: what we've written, built and made for architects, builders and owners this month.`];
  if (posts.length) parts.push(posts.map(p => `${p.title}\n${p.excerpt}\n${SITE}/blog/${p.slug}/${utm}`).join("\n\n"));
  if (proj) parts.push(`Recent work: ${proj.title}${proj.location && !String(proj.title).toLowerCase().includes(String(proj.location).split(",")[0].trim().toLowerCase()) ? ", " + proj.location : ""}\n${proj.excerpt || ""}\n${SITE}/projects/${proj.slug}/${utm}`.replace(/\n\n/g, "\n"));
  parts.push(`Free calculators for early planning: AC size, water tanks, electrical load and fire water storage.\n${SITE}/tools/${utm}`);
  parts.push(`If you have a project coming up, send us the drawings and we'll reply within a day with what it needs and a fixed fee for the MEP and fire design.`);
  return { subject: `${month} from IMI Design: ${posts[0]?.title || "MEP and fire design notes"}`, body: parts.join("\n\n") + "\n\n" + SIGN };
}

function Newsletter({ onClose }) {
  const { data } = useStore();
  const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const monthKey = todayIso().slice(0, 7);
  const sentLog = data.email_log.filter(e => e.kind === "newsletter" && e.status === "sent");
  const lastAt = sentLog.map(e => e.at).sort().pop();
  const got = new Set(sentLog.filter(e => String(e.at).slice(0, 7) === monthKey).map(e => e.ref_id));
  const d0 = newsletterDraft(data, lastAt ? String(lastAt).slice(0, 10) : null, month);
  const [subject, setSubject] = useState(d0.subject);
  const [body, setBody] = useState(d0.body);
  const [auds, setAuds] = useState(new Set(Object.keys(AUD)));
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);
  const all = (data.leads || []).filter(l => auds.has(l.audience) && l.email && EMAIL.test(l.email) && l.stage !== "dnc");
  const todo = all.filter(l => !got.has(l.id)), batch = todo.slice(0, MAX_PER_SEND);
  const send = async () => {
    setBusy(true);
    const failed = [];
    for (const [i, l] of batch.entries()) {
      setProg({ n: i + 1, of: batch.length });
      try { await api.sendEmail({ to: [l.email], subject: fillFor(subject, l), html: marketingHtml(fillFor(body, l)), kind: "newsletter", ref_id: l.id }); }
      catch (e) { failed.push(`${l.name}: ${e.message}`); if (/set up yet|Only admins/i.test(e.message)) break; }
      if (i < batch.length - 1) await new Promise(r => setTimeout(r, 1500));
    }
    try { S.data.email_log = await api.loadTable("email_log"); } catch {}
    setBusy(false); setProg({ done: batch.length - failed.length, failed });
    toast(`${batch.length - failed.length} newsletter${batch.length - failed.length === 1 ? "" : "s"} sent`, failed.length > 0);
  };
  const p = batch[0] || all[0];
  return (
    <Modal title={`Newsletter for ${month}`} onClose={onClose} size="wide"
      footer={<><span class="small muted">{got.size} sent this month · {todo.length} still to send</span>
        <div class="row"><Button onClick={onClose} disabled={busy}>Close</Button>
          <Button kind="primary" disabled={!batch.length || busy || !subject.trim()} onClick={send}>{busy ? `Sending ${prog?.n || 1} of ${batch.length}…` : batch.length ? `Send to ${batch.length}${todo.length > batch.length ? ` (of ${todo.length})` : ""}` : "All sent"}</Button></div></>}>
      <p class="small muted">Drafted from your latest published articles and project, with links to the calculators. Edit anything. It goes to every contact in the chosen groups except those who asked not to be contacted, {MAX_PER_SEND} at a time; send the next batch the same day or later, and nobody gets it twice in a month.</p>
      <div class="row wrap">{Object.entries(AUD).map(([k, l]) => <Check id={"nl-" + k} checked={auds.has(k)} onValue={v => setAuds(a => { const n = new Set(a); v ? n.add(k) : n.delete(k); return n; })}>{l} ({(data.leads || []).filter(x => x.audience === k && x.email && x.stage !== "dnc").length})</Check>)}</div>
      <div class="fields">
        <Field label="Subject" id="nl-s" wide><Input id="nl-s" value={subject} onValue={setSubject} /></Field>
        <Field label="Message" id="nl-b" wide hint="{first_name} and your signature details are filled in for each person."><Textarea id="nl-b" rows={14} value={body} onValue={setBody} /></Field>
      </div>
      {prog?.failed?.length > 0 && <p class="field-err">Not sent: {prog.failed.join("; ")}</p>}
      {p && <><h3 style="margin:14px 0 6px">Preview for {p.name}</h3><p class="small"><b>Subject:</b> {fillFor(subject, p)}</p>
        <iframe title="Newsletter preview" class="mk-preview" srcdoc={marketingHtml(fillFor(body, p))} sandbox="" /></>}
      {!all.length && <p class="note">No contacts with an email address in the chosen groups yet. Add architects and builders on this page first.</p>}
    </Modal>
  );
}

function Compose({ leads, onClose }) {
  const { data } = useStore();
  const saved = data.settings?.marketing_templates || {};
  const tpls = TEMPLATES.map(t => ({ ...t, ...(saved[t.id] || {}) }));
  const guess = tpls.find(t => t.audience && t.audience === leads[0]?.audience) || (leads[0]?.audience === "commercial" ? tpls.find(t => t.id === "owner") : tpls[0]);
  const one = leads.length === 1 ? leads[0] : null;   // one person: show the finished email, names already in
  const ready = t => (one ? fillFor(t, one) : t);
  const [tid, setTid] = useState(guess.id);
  const [subject, setSubject] = useState(ready(guess.subject));
  const [body, setBody] = useState(ready(guess.body));
  const [file, setFile] = useState(null);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [prev, setPrev] = useState(0);
  const pick = id => { const t = tpls.find(x => x.id === id); setTid(id); setSubject(ready(t.subject)); setBody(ready(t.body)); };
  const skip = l => !l.email ? "no email" : !EMAIL.test(l.email) ? "email looks wrong" : l.stage === "dnc" ? "asked not to be contacted" : (!force && lastSent(data, l.id) && daysSince(lastSent(data, l.id)) < GAP_DAYS) ? `emailed in the last ${GAP_DAYS} days` : null;
  const ok = leads.filter(l => !skip(l)).slice(0, MAX_PER_SEND);
  const skipped = leads.filter(l => skip(l));
  const over = leads.filter(l => !skip(l)).length - ok.length;
  const p = ok[Math.min(prev, ok.length - 1)];
  const saveTpl = async () => {
    if (one) { toast("Templates are saved from an email to several contacts, so the names stay as placeholders.", true); return; }
    const next = { ...(data.settings || {}), marketing_templates: { ...saved, [tid]: { subject, body } } };
    await db.saveSettings(next, "Template saved");
  };
  const send = async () => {
    setBusy(true);
    let attachments = [];
    if (file) {
      if (file.size > 8_000_000) { toast("That file is over 8 MB. Use the profile link in the email instead.", true); setBusy(false); return; }
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(file); });
      attachments = [{ filename: file.name, content: b64 }];
    }
    const sent = [], failed = [];
    for (const [i, l] of ok.entries()) {
      setDone({ n: i, of: ok.length });
      try {
        await api.sendEmail({ to: [l.email], subject: fillFor(subject, l), html: marketingHtml(fillFor(body, l)), attachments, kind: "marketing", ref_id: l.id });
        sent.push(l);
      } catch (e) { failed.push(`${l.name}: ${e.message}`); if (/set up yet|Only admins/i.test(e.message)) break; }
      if (i < ok.length - 1) await new Promise(r => setTimeout(r, 1500));
    }
    const moved = sent.filter(l => l.stage === "to_contact").map(l => l.id);
    if (moved.length) await db.updateMany("leads", moved, { stage: "emailed" });
    try { S.data.email_log = await api.loadTable("email_log"); } catch {}
    setDone({ n: sent.length, of: ok.length, failed });
    setBusy(false);
    if (!failed.length) { toast(`${sent.length} email${sent.length === 1 ? "" : "s"} sent`); onClose(true); }
  };
  return (
    <Modal title={`Email ${ok.length} contact${ok.length === 1 ? "" : "s"}`} onClose={() => onClose(false)} size="wide"
      footer={<><Button onClick={saveTpl} disabled={busy}>Save as my template</Button>
        <div class="row"><Button onClick={() => onClose(false)} disabled={busy}>Cancel</Button><Button kind="primary" disabled={!ok.length || busy || !subject.trim() || !body.trim()} onClick={send}>{busy ? `Sending ${done ? done.n + 1 : 1} of ${ok.length}…` : `Send ${ok.length} email${ok.length === 1 ? "" : "s"}`}</Button></div></>}>
      <div class="fields">
        <Field label="Template" id="mk-t"><Select id="mk-t" value={tid} onValue={pick} options={tpls.map(t => [t.id, t.name])} /></Field>
        <Field label="Attach a file (optional)" id="mk-f" hint="Your company profile PDF, up to 8 MB. Emails to people you haven't met reach the inbox more often with the profile as a link (already in the templates) instead of attached.">
          <input id="mk-f" type="file" accept=".pdf" onChange={e => setFile(e.currentTarget.files[0] || null)} /></Field>
        <Field label="Subject" id="mk-s" wide><Input id="mk-s" value={subject} onValue={setSubject} /></Field>
        <Field label="Message" id="mk-b" wide hint={one ? `Ready to send to ${one.name}, with your name and contact details already filled in. Edit anything you like.` : `You don't need to type any names. Words in braces are filled in for each person when it's sent: {first_name} is the contact's name, {firm} their firm, {sender} your name, {sender_title} your designation from the Team page, {phone} and {sender_email} your contact details. The preview below shows exactly what each person receives.`}><Textarea id="mk-b" rows={14} value={body} onValue={setBody} /></Field>
      </div>
      {skipped.length > 0 && <div class="note"><p><b>Not sent to {skipped.length}:</b> {skipped.map(l => `${l.name} (${skip(l)})`).join("; ")}.</p>
        {skipped.some(l => /last/.test(skip(l) || "")) && <Check id="mk-force" checked={force} onValue={setForce}>Send to recently emailed contacts anyway</Check>}</div>}
      {over > 0 && <p class="note">Only the first {MAX_PER_SEND} are sent at a time, so each one stays personal. Send the other {over} later.</p>}
      {done?.failed?.length > 0 && <p class="field-err">Not sent: {done.failed.join("; ")}</p>}
      {p && <>
        <div class="row" style="justify-content:space-between;margin-top:14px"><h3 style="margin:0">Preview for {p.name}</h3>
          {ok.length > 1 && <div class="row"><Button size="small" disabled={prev <= 0} onClick={() => setPrev(prev - 1)}>Previous</Button><Button size="small" disabled={prev >= ok.length - 1} onClick={() => setPrev(prev + 1)}>Next</Button></div>}</div>
        <p class="small"><b>To:</b> {p.email} · <b>Subject:</b> {fillFor(subject, p)}</p>
        <iframe title="Email preview" class="mk-preview" srcdoc={marketingHtml(fillFor(body, p))} sandbox="" />
      </>}
    </Modal>
  );
}
