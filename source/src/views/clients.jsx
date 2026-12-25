import { useState } from "preact/hooks";
import { useStore, db, go, isManager, api } from "../lib/store.js";
import { money, moneyC, fmtDate, fmtDateShort, byName, INDIAN_STATES, stateName, GSTIN_RE, PAN_RE, num } from "../lib/format.js";
import { log } from "../lib/workflow.js";
import { Button, Field, Input, Select, Textarea, Modal, Empty, PageHead, Panel, Table, ConfirmButton, Chip, Check, Stat, Tabs, InvChip, PhaseChip, StatusChip, Dot } from "../components/ui.jsx";
import { EmailDialog } from "../components/email.jsx";
import { QS } from "./quotations.jsx";

const TYPES = ["Individual", "Family", "Company", "LLP", "Trust", "Government", "Other"];

export function Clients() {
  const { data, X } = useStore();
  const [edit, setEdit] = useState(null);
  const [q, setQ] = useState("");
  const list = data.clients.filter(c => !q || `${c.name} ${c.contact_person || ""} ${c.city || ""} ${c.gstin || ""} ${c.email || ""}`.toLowerCase().includes(q.toLowerCase())).sort(byName);
  const stats = c => {
    const projects = data.projects.filter(p => p.client_id === c.id);
    let due = 0; for (const v of data.invoices) if (v.client_id === c.id) due += X.inv[v.id]?.balance || 0;
    const openQ = data.quotations.filter(x => x.client_id === c.id && ["draft", "sent", "accepted"].includes(x.status)).length;
    return { active: projects.filter(p => p.status === "active").length, total: projects.length, due, openQ, portal: (X.contactsOf[c.id] || []).filter(x => x.portal_access).length };
  };
  const totDue = data.clients.reduce((a, c) => a + stats(c).due, 0);
  return (
    <>
      <PageHead title="Clients" actions={<Button kind="primary" onClick={() => setEdit({})}>Add client</Button>} />
      {!data.clients.length ? <Empty title="No clients yet" action={<Button kind="primary" onClick={() => setEdit({})}>Add your first client</Button>}>Each client keeps their contacts, quotations, projects, invoices and portal access in one place. The registered email is where invoices are sent.</Empty> : (
        <>
          <div class="stats">
            <Stat label="Clients" value={data.clients.length} sub={`${data.clients.filter(c => stats(c).active).length} with active projects`} />
            <Stat label="Outstanding" value={moneyC(totDue)} sub="Across all clients" />
            <Stat label="Open quotations" value={data.quotations.filter(x => ["sent", "accepted"].includes(x.status)).length} sub="Sent or accepted, not yet confirmed" />
          </div>
          <div class="toolbar"><Input class="search" type="search" placeholder="Search clients" aria-label="Search clients" value={q} onValue={setQ} /></div>
          <Panel flush>
            <Table>
              <thead><tr><th>Client</th><th>Contact</th><th>Projects</th><th>Quotations</th><th>Portal</th><th class="num">Outstanding</th></tr></thead>
              <tbody>{list.map(c => { const s = stats(c); return (
                <tr class="click" onClick={() => go("/clients/" + c.id)}>
                  <td><a href={"#/clients/" + c.id}><b>{c.name}</b></a><br /><small>{[c.client_type, c.city].filter(Boolean).join(" · ")}</small></td>
                  <td>{c.contact_person || "—"}<br /><small>{c.email || c.phone || ""}</small></td>
                  <td>{s.active ? `${s.active} active` : s.total ? `${s.total} past` : "—"}</td>
                  <td>{s.openQ ? `${s.openQ} open` : "—"}</td>
                  <td>{s.portal ? <Chip tone="good">{s.portal} user{s.portal > 1 ? "s" : ""}</Chip> : <span class="muted">Off</span>}</td>
                  <td class="num">{s.due > 0 ? <b>{money(s.due)}</b> : "—"}</td>
                </tr>); })}</tbody>
            </Table>
          </Panel>
        </>
      )}
      {edit && <ClientEditor client={edit.id ? edit : null} onClose={() => setEdit(null)} onSaved={c => !edit.id && go("/clients/" + c.id)} />}
    </>
  );
}

export function ClientDetail({ id }) {
  const { data, X } = useStore();
  const c = X.client[id];
  const [tab, setTab] = useState("overview");
  const [edit, setEdit] = useState(false);
  const [contact, setContact] = useState(null);
  const [invite, setInvite] = useState(null);
  if (!c) return <Empty title="Client not found" action={<a class="btn" href="#/clients">All clients</a>} />;
  const contacts = (X.contactsOf[c.id] || []).slice().sort(byName);
  const projects = data.projects.filter(p => p.client_id === c.id);
  const quotes = data.quotations.filter(q => q.client_id === c.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  const invs = data.invoices.filter(v => v.client_id === c.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  const billed = invs.filter(v => v.status === "issued").reduce((a, v) => a + X.inv[v.id].total, 0);
  const received = invs.reduce((a, v) => a + (X.inv[v.id]?.settled || 0), 0);
  const due = invs.reduce((a, v) => a + (X.inv[v.id]?.balance || 0), 0);
  const acts = data.activity.filter(a => a.client_id === c.id || projects.some(p => p.id === a.project_id)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return (
    <>
      <a class="back" href="#/clients">← Clients</a>
      <div class="tb">
        <div class="tb-cell tb-name">
          <div class="stack"><span class="label">Client</span><h1>{c.name}</h1></div>
          <div class="row"><Button size="small" onClick={() => setEdit(true)}>Edit</Button><a class="btn small primary" href={`#/quotations?new=${c.id}`}>New quotation</a></div>
        </div>
        <div class="tb-cell"><span class="label">Registered email</span><span>{c.email || <span class="neg">Not set</span>}</span></div>
        <div class="tb-cell"><span class="label">Phone</span><span>{c.phone || "—"}</span></div>
        <div class="tb-cell"><span class="label">GSTIN</span><span class="mono">{c.gstin || "Unregistered"}</span></div>
        <div class="tb-cell"><span class="label">State</span><span>{stateName(c.state_code) || "—"}</span></div>
        <div class="tb-cell"><span class="label">Address</span><span>{[c.address, c.city, c.pincode].filter(Boolean).join(", ") || "—"}</span></div>
        <div class="tb-cell"><span class="label">Type · source</span><span>{[c.client_type, c.source].filter(Boolean).join(" · ") || "—"}</span></div>
      </div>
      <div class="stats">
        <Stat label="Projects" value={projects.length} sub={`${projects.filter(p => p.status === "active").length} active`} />
        <Stat label="Invoiced" value={moneyC(billed)} sub="Including GST" />
        <Stat label="Received" value={moneyC(received)} sub="Including TDS" />
        <Stat label="Outstanding" value={moneyC(due)} tone={due > 0 ? "neg" : ""} sub={due > 0 ? "Awaiting payment" : "All settled"} />
      </div>
      <Tabs label="Client sections" value={tab} onChange={setTab} tabs={[["overview", "Projects & quotations"], ["contacts", "Contacts & portal", contacts.length], ["invoices", "Invoices", invs.length], ["activity", "Activity"]]} />

      {tab === "overview" && <div class="two">
        <Panel title="Projects" flush>
          {projects.length ? <ul class="list">{projects.map(p => { const s = X.projStats(p); return (
            <li><a class="list-a" href={"#/projects/" + p.id}><span class="pn"><Dot color={p.color} /><span><b>{p.name}</b><small>{p.number} · {s.current ? `${s.current.name}` : "All phases complete"}</small></span></span>
              <span class="right">{s.currentFlow ? <PhaseChip state={s.currentFlow.state} /> : <StatusChip status={p.status} />}<small>{s.done}/{s.total} phases</small></span></a></li>); })}</ul>
            : <p class="note">No projects yet. Projects are created from a confirmed quotation.</p>}
        </Panel>
        <Panel title="Quotations" flush actions={<a class="btn small ghost" href={`#/quotations?new=${c.id}`}>New</a>}>
          {quotes.length ? <ul class="list">{quotes.map(q => <li><a class="list-a" href={"#/quotations/" + q.id}><span><b>{q.title}</b><small>{q.number} · {fmtDate(q.issue_date)}</small></span><span class="right"><Chip tone={QS[q.status][1]}>{QS[q.status][0]}</Chip><small class="mono">{moneyC(q.total_fee)}</small></span></a></li>)}</ul>
            : <p class="note">No quotations yet.</p>}
        </Panel>
      </div>}

      {tab === "contacts" && <Panel title="Contacts" flush actions={<Button size="small" onClick={() => setContact({})}>Add contact</Button>}>
        <p class="note">Invoices go to the registered email above and to contacts marked for billing. Contacts with portal access can sign in at {X.s.app_url || "your app"} to see drawings, invoices and approvals.</p>
        {contacts.length ? <Table><thead><tr><th>Name</th><th>Email · phone</th><th>Billing</th><th>Portal</th><th /></tr></thead><tbody>
          {contacts.map(k => <tr>
            <td><b>{k.name}</b><br /><small>{k.designation}</small></td>
            <td>{k.email}<br /><small>{k.phone}</small></td>
            <td>{k.is_billing ? <Chip tone="accent" plain>Receives invoices</Chip> : "—"}</td>
            <td>{k.portal_access ? <Chip tone="good">{k.user_id ? "Signed up" : "Invited"}</Chip> : <span class="muted">No access</span>}</td>
            <td class="nowrap"><span class="row nowrap">{!k.portal_access && <Button size="small" onClick={() => setInvite(k)}>Invite to portal</Button>}<Button size="small" kind="ghost" onClick={() => setContact(k)}>Edit</Button></span></td>
          </tr>)}</tbody></Table> : <p class="note">No contacts yet.</p>}
      </Panel>}

      {tab === "invoices" && <Panel title="Invoices" flush>
        {invs.length ? <Table><thead><tr><th>Invoice</th><th>Project</th><th>Date</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead><tbody>
          {invs.map(v => <tr class="click" onClick={() => go("/invoices/" + v.id)}><td class="mono"><a href={"#/invoices/" + v.id}>{v.number}</a></td><td>{X.project[v.project_id]?.name || "—"}</td><td class="nowrap">{fmtDate(v.issue_date)}</td><td><InvChip state={X.inv[v.id].state} /></td><td class="num">{money(X.inv[v.id].total)}</td><td class="num">{X.inv[v.id].balance ? <b>{money(X.inv[v.id].balance)}</b> : "—"}</td></tr>)}
        </tbody></Table> : <p class="note">No invoices yet.</p>}
      </Panel>}

      {tab === "activity" && <ActivityList items={acts} />}

      {edit && <ClientEditor client={c} onClose={() => setEdit(false)} />}
      {contact && <ContactEditor client={c} contact={contact.id ? contact : null} onClose={() => setContact(null)} />}
      {invite && <EmailDialog title={`Invite ${invite.name} to the portal`} clientId={c.id} template="invite" kind="invite"
        vars={{ client: invite.name, email: invite.email, project: projects[0]?.name || "your project" }}
        onSent={async () => { await db.update("client_contacts", invite.id, { portal_access: true }); log(null, c.id, "portal", `Portal invitation sent to ${invite.name}`); }}
        sendLabel="Send invitation" onClose={() => setInvite(null)} />}
    </>
  );
}

export function ActivityList({ items, title = "Activity" }) {
  return (
    <Panel title={title} flush>
      {items.length ? <ul class="timeline-list">{items.slice(0, 80).map(a => <li><span class="when mono">{fmtDateShort(String(a.at).slice(0, 10))}</span><span><b>{a.text}</b><small>{a.actor}</small></span></li>)}</ul> : <p class="note">Nothing recorded yet.</p>}
    </Panel>
  );
}

export function ClientEditor({ client, onClose, onSaved }) {
  const { X } = useStore();
  const [f, setF] = useState(() => client ? { ...client } : { name: "", client_type: "Individual", contact_person: "", email: "", phone: "", address: "", city: "", state_code: X.s.state_code || "", pincode: "", gstin: "", pan: "", source: "", notes: "" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => {
    const n = { ...o, [k]: v };
    if (k === "gstin") { n.gstin = v.toUpperCase().replace(/\s/g, ""); if (n.gstin.length >= 2 && INDIAN_STATES.some(s => s[0] === n.gstin.slice(0, 2))) n.state_code = n.gstin.slice(0, 2); if (n.gstin.length >= 12 && !o.pan) n.pan = n.gstin.slice(2, 12); }
    if (k === "pan") n.pan = v.toUpperCase().replace(/\s/g, "");
    return n;
  });
  const gErr = f.gstin && !GSTIN_RE.test(f.gstin) ? "That doesn't look like a valid 15-character GSTIN." : "";
  const pErr = f.pan && !PAN_RE.test(f.pan) ? "PAN should look like ABCDE1234F." : "";
  const save = async () => {
    setErr("");
    if (!f.name.trim()) return setErr("Add the client's name.");
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErr("Check the email address.");
    if (gErr) return setErr(gErr);
    const row = { name: f.name.trim(), client_type: f.client_type || null, contact_person: f.contact_person || null, email: f.email?.trim().toLowerCase() || null, phone: f.phone || null, address: f.address || null, city: f.city || null, state_code: f.state_code || null, pincode: f.pincode || null, gstin: f.gstin || null, pan: f.pan || null, source: f.source || null, notes: f.notes || null };
    const r = client ? await db.update("clients", client.id, row, "Client saved") : await db.insert("clients", row, "Client added");
    if (r && !client && row.email) await db.insert("client_contacts", { client_id: r.id, name: row.contact_person || row.name, email: row.email, phone: row.phone, is_billing: true, portal_access: false });
    if (r) { onSaved?.(r); onClose(); }
  };
  return (
    <Modal title={client ? "Edit client" : "Add client"} onClose={onClose}
      footer={<>{client ? <ConfirmButton onConfirm={async () => { if (await db.remove("clients", client.id, "Client deleted")) { onClose(); go("/clients"); } }}>Delete</ConfirmButton> : <span />}
        <div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Client or company name" id="cl-n" wide><Input id="cl-n" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Type" id="cl-t"><Select id="cl-t" value={f.client_type} onValue={v => set("client_type", v)} options={TYPES} /></Field>
        <Field label="Main contact" id="cl-cp"><Input id="cl-cp" value={f.contact_person} onValue={v => set("contact_person", v)} /></Field>
        <Field label="Registered email" id="cl-e" hint="Invoices and documents are sent here"><Input id="cl-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="Phone" id="cl-ph"><Input id="cl-ph" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <Field label="Billing address" id="cl-a" wide><Textarea id="cl-a" rows={2} value={f.address} onValue={v => set("address", v)} /></Field>
        <Field label="City" id="cl-c"><Input id="cl-c" value={f.city} onValue={v => set("city", v)} /></Field>
        <Field label="PIN code" id="cl-pin"><Input id="cl-pin" inputMode="numeric" value={f.pincode} onValue={v => set("pincode", v)} /></Field>
        <Field label="GSTIN" id="cl-g" error={gErr} hint="Leave empty if unregistered"><Input id="cl-g" class="mono" maxLength={15} value={f.gstin} onValue={v => set("gstin", v)} /></Field>
        <Field label="State (place of supply)" id="cl-s"><Select id="cl-s" value={f.state_code} onValue={v => set("state_code", v)} placeholder="Choose state" options={INDIAN_STATES.map(([c, n]) => [c, `${n} (${c})`])} /></Field>
        <Field label="PAN" id="cl-pan" error={pErr}><Input id="cl-pan" class="mono" maxLength={10} value={f.pan} onValue={v => set("pan", v)} /></Field>
        <Field label="How they found you" id="cl-src"><Input id="cl-src" value={f.source} onValue={v => set("source", v)} list="srcs" /></Field>
        <datalist id="srcs">{["Referral", "Repeat client", "Website", "Instagram", "Walk-in", "Architect network"].map(x => <option value={x} />)}</datalist>
        <Field label="Notes" id="cl-no" wide><Textarea id="cl-no" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

function ContactEditor({ client, contact, onClose }) {
  const [f, setF] = useState(() => contact ? { ...contact } : { name: "", email: "", phone: "", designation: "", is_billing: false, portal_access: false });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    setErr("");
    if (!f.name.trim()) return setErr("Add a name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return setErr("Add a valid email.");
    const row = { client_id: client.id, name: f.name.trim(), email: f.email.trim().toLowerCase(), phone: f.phone || null, designation: f.designation || null, is_billing: !!f.is_billing, portal_access: !!f.portal_access };
    const r = contact ? await db.update("client_contacts", contact.id, row, "Contact saved") : await db.insert("client_contacts", row, "Contact added");
    if (r) onClose();
  };
  return (
    <Modal title={contact ? "Edit contact" : "Add contact"} onClose={onClose} size="narrow"
      footer={<>{contact ? <ConfirmButton onConfirm={async () => { if (await db.remove("client_contacts", contact.id, "Contact removed")) onClose(); }}>Remove</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Name" id="ct-n"><Input id="ct-n" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Designation" id="ct-d"><Input id="ct-d" value={f.designation} onValue={v => set("designation", v)} /></Field>
        <Field label="Email" id="ct-e"><Input id="ct-e" type="email" value={f.email} onValue={v => set("email", v)} /></Field>
        <Field label="Phone" id="ct-p"><Input id="ct-p" type="tel" value={f.phone} onValue={v => set("phone", v)} /></Field>
        <div class="field wide stack-checks">
          <Check id="ct-b" checked={f.is_billing} onValue={v => set("is_billing", v)}>Send invoices to this contact</Check>
          <Check id="ct-pa" checked={f.portal_access} onValue={v => set("portal_access", v)}>Can sign in to the client portal</Check>
        </div>
      </div>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
