import { useState, useEffect } from "preact/hooks";
import { useStore, S } from "../lib/store.js";
import { money, money2, moneyC, fmtDate, fmtDateShort, num } from "../lib/format.js";
import { Panel, Table, Chip, InvChip, Empty, Tabs, Meter, cx } from "../components/ui.jsx";
import { Qr, upiLink } from "../components/doc.jsx";
import { ProjectDrawings } from "./drawings.jsx";
import { ProjectRevisions } from "./revisions.jsx";
import { ProjectSite } from "./site.jsx";
import { ProjectFiles } from "./files.jsx";
import { QS } from "./quotations.jsx";
import { ProjectApprovals } from "./approvals.jsx";

const CLIENT_PHASE = { locked: ["Upcoming", ""], open: ["In progress", "accent"], to_invoice: ["Completed", "good"], awaiting_payment: ["Completed, payment due", "warn"], closed: ["Completed", "good"] };

export function PortalHome() {
  const { data, X } = useStore();
  const first = (S.contact?.name || "").split(" ")[0];
  const quotes = data.quotations.filter(q => q.status === "sent");
  const rounds = data.design_rounds.filter(r => r.status === "presented");
  const toApprove = data.drawings.filter(d => { const rv = X.revsOf[d.id] || [], r = rv[rv.length - 1]; return r && !r.client_status && data.transmittals.some(t => t.purpose === "For approval" && t.items?.some(i => i.rev_id === r.id)); });
  const due = data.invoices.filter(v => X.inv[v.id].balance > 0).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
  const recentTr = data.transmittals.slice().sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date))).slice(0, 5);
  const s = X.s;
  return (
    <>
      <div class="hello"><h1>Hello{first ? `, ${first}` : ""}</h1><p class="muted">Your projects with {s.legal_name || s.name}</p></div>
      {(quotes.length > 0 || rounds.length > 0 || due.length > 0 || toApprove.length > 0) && (
        <Panel title="Waiting for you" flush>
          <ul class="list">
            {quotes.map(q => <li><a class="list-a todo" href={"#/quotations/" + q.id}><i class="sev accent" /><span><b>Review quotation {q.number}</b><small>{q.title} · {money(q.total_fee)} plus GST</small></span><span class="go">›</span></a></li>)}
            {rounds.map(r => <li><a class="list-a todo" href={`#/p/${r.project_id}?tab=revisions`}><i class="sev accent" /><span><b>Choose a design option: {r.title}</b><small>{X.project[r.project_id]?.name} · {(r.options || []).length} options</small></span><span class="go">›</span></a></li>)}
            {toApprove.length > 0 && <li><a class="list-a todo" href={`#/p/${toApprove[0].project_id}?tab=drawings`}><i class="sev accent" /><span><b>{toApprove.length} drawing{toApprove.length > 1 ? "s" : ""} for your approval</b><small>{toApprove.slice(0, 3).map(d => d.number).join(", ")}{toApprove.length > 3 ? "…" : ""}</small></span><span class="go">›</span></a></li>}
            {due.map(v => <li><a class="list-a todo" href={"#/invoices/" + v.id}><i class={cx("sev", X.inv[v.id].state.includes("overdue") ? "bad" : "warn")} /><span><b>Invoice {v.number}: {money2(X.inv[v.id].balance)} due</b><small>{X.project[v.project_id]?.name} · {v.due_date ? `due ${fmtDate(v.due_date)}` : ""}</small></span><span class="go">›</span></a></li>)}
          </ul>
        </Panel>
      )}
      {data.projects.length ? data.projects.map(p => { const ph = X.phasesOf[p.id] || [], done = ph.filter(f => f.achieved_on).length, cur = ph.find(f => !f.achieved_on), fl = cur && X.flow[cur.id]; return (
        <a class="portal-card" href={"#/p/" + p.id}>
          <div><span class="label">Project {p.number}</span><h2>{p.name}</h2><p class="muted">{p.location}</p></div>
          <div class="pc-status">{cur ? <><span>Current stage: <b>{cur.name}</b></span><Chip tone={CLIENT_PHASE[fl.state][1]}>{fl.state === "locked" ? "Starts after payment" : CLIENT_PHASE[fl.state][0]}</Chip></> : <Chip tone="good">All stages complete</Chip>}</div>
          <Meter value={ph.length ? done / ph.length : 0} tone="accent" /><small>{done} of {ph.length} stages complete</small>
        </a>); }) : <Empty title="No projects yet">Once your project starts, its drawings, approvals and invoices appear here.</Empty>}
      {recentTr.length > 0 && <Panel title="Latest drawings issued" flush><ul class="list">{recentTr.map(t => <li><a class="list-a" href={"#/doc/transmittal/" + t.id}><span><b>{t.number} · {t.purpose}</b><small>{X.project[t.project_id]?.name} · {t.items.length} drawings</small></span><span class="mono">{fmtDateShort(t.issue_date)}</span></a></li>)}</ul></Panel>}
      {data.quotations.filter(q => q.status !== "sent").length > 0 && <Panel title="Quotations and orders" flush><ul class="list">{data.quotations.filter(q => q.status !== "sent").map(q => <li><a class="list-a" href={"#/quotations/" + q.id}><span><b>{q.title}</b><small>{q.number}{q.oc_number ? ` · ${q.oc_number}` : ""}</small></span><Chip tone={QS[q.status][1]}>{QS[q.status][0]}</Chip></a></li>)}</ul></Panel>}
    </>
  );
}

export function PortalProject({ id }) {
  const { data, X, route } = useStore();
  const p = X.project[id];
  const qtab = route.query.get("tab");
  const [tab, setTab] = useState(qtab || "stages");
  useEffect(() => { if (qtab) setTab(qtab); }, [qtab, route]);
  if (!p) return <Empty title="Project not found" action={<a class="btn" href="#/">Home</a>} />;
  const phases = X.phasesOf[p.id] || [];
  const invs = data.invoices.filter(v => v.project_id === p.id).sort((a, b) => String(b.issue_date).localeCompare(String(a.issue_date)));
  const certs = data.certificates.filter(c => c.project_id === p.id);
  const bills = data.contractor_bills.filter(b => b.project_id === p.id).sort((a, b) => String(b.bill_date).localeCompare(String(a.bill_date)));
  const s = X.s;
  return (
    <>
      <a class="back" href="#/">← Home</a>
      <div class="page-head"><div class="ph-text"><span class="label">Project {p.number}</span><h1>{p.name}</h1><p class="muted">{p.location}</p></div></div>
      <Tabs label="Project sections" value={tab} onChange={setTab} tabs={[["stages", "Stages"], ["drawings", "Drawings"], ["revisions", "Design & changes", data.design_rounds.filter(r => r.project_id === p.id && r.status === "presented").length], ...(data.approvals.some(a => a.project_id === p.id) ? [["approvals", "Govt. approvals"]] : []), ["site", "Site reports"], ["invoices", "Invoices"], ["files", "Documents"]]} />
      {tab === "stages" && <Panel title="Stages" flush>
        <ol class="phase-list">{phases.map((f, i) => { const fl = X.flow[f.id]; const due = fl.ms.find(m => m.state === "awaiting"); return (
          <li class={cx("phase", fl.state)}>
            <div class="ph-rail"><span class="ph-dot">{f.achieved_on ? "✓" : i + 1}</span></div>
            <div class="ph-body">
              <div class="ph-top"><div class="ph-title"><h3>{f.name}</h3><span class="muted small">{f.achieved_on ? `Completed ${fmtDate(f.achieved_on)}` : `Planned ${fmtDateShort(f.start_date)} – ${fmtDate(f.end_date)}`}</span></div><Chip tone={CLIENT_PHASE[fl.state][1]}>{CLIENT_PHASE[fl.state][0]}</Chip></div>
              {f.deliverables && <p class="small muted">{f.deliverables}</p>}
              {fl.state === "locked" && fl.eligible && fl.ms.some(m => m.trigger === "start" && m.state !== "paid") && <p class="ph-reason">Starts once the advance is received.</p>}
              {fl.state === "locked" && !fl.eligible && <p class="small muted">Begins after the previous stage is complete and paid.</p>}
              {due && <p class="small"><a href={"#/invoices/" + due.invoice_id}>Invoice {X.invoice[due.invoice_id]?.number}: {money2(X.inv[due.invoice_id]?.balance)} due</a></p>}
            </div>
          </li>); })}</ol>
      </Panel>}
      {tab === "drawings" && <ProjectDrawings p={p} />}
      {tab === "revisions" && <ProjectRevisions p={p} />}
      {tab === "approvals" && <ProjectApprovals p={p} />}
      {tab === "site" && <ProjectSite p={p} />}
      {tab === "invoices" && <Panel title="Invoices" flush>
        {invs.length ? <Table><thead><tr><th>Invoice</th><th>Date</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead><tbody>
          {invs.map(v => <tr class="click" onClick={() => location.hash = "#/invoices/" + v.id}><td class="mono"><a href={"#/invoices/" + v.id}>{v.number}</a></td><td class="nowrap">{fmtDate(v.issue_date)}</td><td><InvChip state={X.inv[v.id].state} /></td><td class="num">{money(X.inv[v.id].total)}</td><td class="num">{X.inv[v.id].balance ? <b>{money(X.inv[v.id].balance)}</b> : "—"}</td></tr>)}
        </tbody></Table> : <p class="note">No invoices yet.</p>}
        {invs.some(v => X.inv[v.id].balance > 0) && s.bank_account && <div class="panel-b"><h3 class="small-h">How to pay</h3><dl class="kv"><dt>Account name</dt><dd>{s.bank_account_name || s.legal_name || s.name}</dd><dt>Bank</dt><dd>{s.bank_name}</dd><dt>Account no.</dt><dd class="mono">{s.bank_account}</dd><dt>IFSC</dt><dd class="mono">{s.bank_ifsc}</dd>{s.upi_id && <><dt>UPI</dt><dd class="mono">{s.upi_id}</dd></>}</dl></div>}
      </Panel>}
      {tab === "files" && <>
        <ProjectFiles p={p} />
        {bills.length > 0 && <Panel title="Certificates for payment to contractors" flush><ul class="list">{bills.map(b => <li><a class="list-a" href={"#/doc/bill/" + b.id}><span><b>{b.number} · {data.partners.find(x => x.id === b.partner_id)?.firm || data.partners.find(x => x.id === b.partner_id)?.name || "Contractor"}</b><small>Net payable {money2(b.net_payable)}</small></span><span class="mono">{fmtDate(b.certified_on || b.bill_date)}</span></a></li>)}</ul></Panel>}
        {certs.length > 0 && <Panel title="Certificates" flush><ul class="list">{certs.map(c => <li><a class="list-a" href={"#/doc/certificate/" + c.id}><span><b>{c.kind}</b><small>{c.number}</small></span><span class="mono">{fmtDate(c.issue_date)}</span></a></li>)}</ul></Panel>}
      </>}
    </>
  );
}
