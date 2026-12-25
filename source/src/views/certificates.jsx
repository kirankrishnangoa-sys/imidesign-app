import { useState, useRef } from "preact/hooks";
import { useStore, db, isClient, toast } from "../lib/store.js";
import { fmtDate, fmtDateDoc, todayIso, money } from "../lib/format.js";
import { nextNumber } from "../lib/calc.js";
import { log } from "../lib/workflow.js";
import { fill, downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, Select, Textarea, Modal, Panel, Chip, ConfirmButton, Check, Empty } from "../components/ui.jsx";
import { DocSheet, Signature } from "../components/doc.jsx";
import { EmailDialog } from "../components/email.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";

const KINDS = ["Completion Certificate", "Stage Completion Certificate", "Certificate of Supervision", "Plinth Completion Certificate"];

export function ProjectCertificates({ p }) {
  const { data, X } = useStore();
  const [edit, setEdit] = useState(null);
  const list = data.certificates.filter(c => c.project_id === p.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  const s = X.projStats(p);
  return (
    <>
      <div class="toolbar"><Button kind="primary" onClick={() => setEdit({})}>Issue certificate</Button></div>
      {(s.done < s.total || s.balance > 0) && <p class="callout">{s.done < s.total ? `${s.total - s.done} phase${s.total - s.done > 1 ? "s are" : " is"} still open. ` : ""}{s.balance > 0 ? `${money(s.balance)} is still outstanding. ` : ""}You can still issue a certificate, but check that the work and payments are complete first.</p>}
      <Panel title="Certificates" flush>
        {list.length ? <ul class="list">{list.map(c => <li><a class="list-a" href={"#/doc/certificate/" + c.id}><span><b>{c.kind}</b><small>{c.number} · to {c.addressed_to || "client"}</small></span><span class="right"><span class="mono">{fmtDate(c.issue_date)}</span><small>{c.sent_at ? "Emailed" : c.shared_with_client ? "In portal" : "Internal"}</small></span></a></li>)}</ul>
          : <p class="note">No certificates yet. When the project is complete, issue a completion certificate on your letterhead.</p>}
      </Panel>
      {edit && <CertEditor p={p} cert={edit.id ? edit : null} onClose={() => setEdit(null)} />}
    </>
  );
}

function CertEditor({ p, cert, onClose }) {
  const { data, X } = useStore();
  const c = X.client[p.client_id];
  const vars = { project: p.name, location: p.location || "the site", client: c?.name || "the client", project_type: (p.project_type || "building").toLowerCase(), completion_date: p.completion_date ? fmtDate(p.completion_date) : fmtDate(todayIso()) };
  const [f, setF] = useState(() => cert ? { ...cert } : { number: nextNumber(X.s.certificate_prefix, data.certificates.map(x => x.number), X.fy.short), kind: KINDS[0], issue_date: todayIso(), addressed_to: c?.name || "", body: fill(X.s.certificate_text, vars), shared_with_client: true });
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const save = async () => {
    const row = { project_id: p.id, number: f.number, kind: f.kind, issue_date: f.issue_date, addressed_to: f.addressed_to || null, body: f.body, shared_with_client: !!f.shared_with_client };
    const r = cert ? await db.update("certificates", cert.id, row, "Certificate saved") : await db.insert("certificates", row, `${row.kind} issued`);
    if (r) { if (!cert) log(p.id, p.client_id, "certificate", `${row.kind} ${row.number} issued`); onClose(); location.hash = "#/doc/certificate/" + r.id; }
  };
  return (
    <Modal title={cert ? "Edit certificate" : "Issue certificate"} onClose={onClose}
      footer={<>{cert ? <ConfirmButton onConfirm={async () => { if (await db.remove("certificates", cert.id, "Certificate deleted")) { onClose(); location.hash = `#/projects/${p.id}?tab=certificate`; } }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      <div class="fields">
        <Field label="Certificate" id="ce-k"><Select id="ce-k" value={f.kind} onValue={v => set("kind", v)} options={KINDS} /></Field>
        <Field label="Number" id="ce-n"><Input id="ce-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Date" id="ce-d"><Input id="ce-d" type="date" value={f.issue_date} onValue={v => set("issue_date", v)} /></Field>
        <Field label="Addressed to" id="ce-a"><Input id="ce-a" value={f.addressed_to} onValue={v => set("addressed_to", v)} /></Field>
        <Field label="Wording" id="ce-b" wide hint="Starts from the wording in Settings; edit it for this project"><Textarea id="ce-b" rows={9} value={f.body} onValue={v => set("body", v)} /></Field>
      </div>
      {!p.completion_date && <p class="hint">Tip: set the project's completion date (Edit details) so it fills in automatically.</p>}
      <Check id="ce-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Show in the client portal</Check>
    </Modal>
  );
}

export function CertificateDoc({ id }) {
  const { data, X } = useStore();
  const ce = data.certificates.find(x => x.id === id);
  const [edit, setEdit] = useState(false);
  const [email, setEmail] = useState(false);
  const ref = useRef();
  const client = isClient();
  if (!ce) return <Empty title="Certificate not found" action={<a class="btn" href="#/">Home</a>} />;
  const p = X.project[ce.project_id], s = X.s, c = X.client[p?.client_id];
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={client ? `#/p/${ce.project_id}` : `#/projects/${ce.project_id}?tab=certificate`}>← {p?.name}</a>
        <div class="row wrap">
          {!client && <><Button onClick={() => setEdit(true)}>Edit</Button><Button kind="primary" onClick={() => setEmail(true)}>Email to client</Button>
            <WhatsAppButton phone={clientPhone(p?.client_id)} text={`Dear ${X.client[p?.client_id]?.contact_person || X.client[p?.client_id]?.name || ""}, the ${ce.kind} for ${p?.name} is ready: ${portalLink("/doc/certificate/" + ce.id)}\n\n${firmName()}`} /></>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(`${ce.number} ${ce.kind} ${p?.name}`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      <DocSheet s={s} docRef={ref} title={ce.kind} class="cert" meta={[["No.", ce.number], ["Date", fmtDateDoc(ce.issue_date)]]}>
        {ce.addressed_to && <p><b>To:</b> {ce.addressed_to}</p>}
        <p class="doc-subject"><b>Project:</b> {p?.name}{p?.location ? `, ${p.location}` : ""}</p>
        <div class="cert-body prewrap">{ce.body}</div>
        <section class="doc-foot"><div class="small muted">{s.coa_reg ? `Registration ${s.coa_reg}` : ""}</div><Signature s={s} /></section>
      </DocSheet>
      {edit && <CertEditor p={p} cert={ce} onClose={() => setEdit(false)} />}
      {email && <EmailDialog clientId={p?.client_id} template="certificate" kind="certificate" refId={ce.id} docRef={ref} filename={`${ce.number} ${ce.kind} ${p?.name}`}
        vars={{ client: c?.contact_person || c?.name, number: ce.number, project: p?.name, kind: ce.kind }}
        onSent={async ({ to }) => { await db.update("certificates", ce.id, { sent_at: new Date().toISOString() }); log(p.id, p.client_id, "certificate", `${ce.kind} emailed to ${to}`); }} onClose={() => setEmail(false)} />}
    </>
  );
}
