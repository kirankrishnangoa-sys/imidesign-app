// Partner page: a private link for an architect or consultant (no login) showing the projects shared with them:
// stages, the drawing register, drawings issued and shared site reports. No fees, invoices or client details.
import { useState, useEffect } from "preact/hooks";
import { api } from "../lib/store.js";
import { fmtDate, fmtDateShort } from "../lib/format.js";
import { Panel, Table, Chip, cx } from "../components/ui.jsx";

const DSTAT = { in_progress: ["In progress", ""], for_approval: ["For approval", "warn"], approved: ["Approved", "good"], for_construction: ["For construction", "good"] };
const PSTAT = { active: ["Active", "accent"], hold: ["On hold", "warn"], complete: ["Complete", "good"] };
const wa = (phone, text) => `https://wa.me/${String(phone || "").replace(/\D/g, "").replace(/^0+/, "").replace(/^(?=\d{10}$)/, "91")}?text=${encodeURIComponent(text)}`;

export function PartnerPage({ token }) {
  const [d, setD] = useState(undefined);
  const [open, setOpen] = useState(null);
  useEffect(() => { api.rpc("partner_portal", { tok: token }).then(r => setD(r || null), () => setD(null)); }, [token]);
  if (d === undefined) return <div class="boot"><p>Loading…</p></div>;
  if (!d) return <div class="pp"><div class="pp-in"><h1>This link isn't active</h1><p class="muted">Ask IMI Design for a new link to your project page.</p></div></div>;
  const firm = d.firm || {}, who = d.partner?.firm || d.partner?.name, first = String(d.partner?.name || "").split(" ")[0];
  const projects = d.projects || [];
  return (
    <div class="pp">
      <header class="pp-top"><div class="pp-in"><span class="wordmark">IMI <b>DESIGN</b></span><span class="small muted">Project page for {who}</span></div></header>
      <main class="pp-in">
        <div class="hello"><h1>Hello{first ? `, ${first}` : ""}</h1>
          <p class="muted">The MEP and fire protection work {firm.name || "IMI Design"} is doing on your projects: where each stands, the drawings issued and the latest site reports.</p></div>
        {projects.length ? projects.map(p => {
          const ph = p.phases || [], done = ph.filter(x => x.done).length, cur = ph.find(x => !x.done), isOpen = open === p.id || projects.length === 1;
          const issued = (p.drawings || []).filter(x => x.rev);
          return (
            <Panel title={<span>{p.number ? <span class="mono muted">{p.number} · </span> : null}{p.name}</span>} actions={<Chip tone={(PSTAT[p.status] || ["", ""])[1]}>{(PSTAT[p.status] || [p.status])[0]}</Chip>}>
              <p class="muted small">{[p.location, p.role].filter(Boolean).join(" · ")}</p>
              {ph.length > 0 && <>
                <div class="pp-stages">{ph.map(x => <span class={cx("pp-st", x.done && "done", x === cur && "cur")} title={x.done ? `Completed ${fmtDate(x.done)}` : x.end ? `Planned by ${fmtDate(x.end)}` : ""}>{x.name}</span>)}</div>
                <p class="small">{cur ? <>Now: <b>{cur.name}</b>{cur.end ? `, planned by ${fmtDate(cur.end)}` : ""}. </> : <b>All stages complete. </b>}{done} of {ph.length} stages complete. {issued.length} drawing{issued.length === 1 ? "" : "s"} issued.</p>
              </>}
              {!isOpen ? <button type="button" class="link" onClick={() => setOpen(p.id)}>Show drawings and site reports</button> : <>
                {(p.drawings || []).length > 0 && <><h3 class="pp-h">Drawing register</h3>
                  <Table><thead><tr><th>Drawing</th><th>Title</th><th>Rev</th><th>Status</th></tr></thead><tbody>
                    {p.drawings.map(x => <tr><td class="mono small">{x.number}</td><td>{x.title}</td><td class="nowrap">{x.rev ? <>{x.rev}<br /><small class="muted">{fmtDateShort(x.rev_date)}</small></> : <span class="muted">Not issued</span>}</td><td><Chip tone={(DSTAT[x.status] || ["", ""])[1]}>{(DSTAT[x.status] || [x.status])[0]}</Chip></td></tr>)}
                  </tbody></Table></>}
                {(p.transmittals || []).length > 0 && <><h3 class="pp-h">Drawings issued</h3>
                  <ul class="pp-list">{p.transmittals.map(t => <li><span class="mono small">{t.number}</span> · {fmtDate(t.date)} · {t.count} drawing{t.count === 1 ? "" : "s"}, {String(t.purpose || "").toLowerCase()}</li>)}</ul></>}
                {(p.visits || []).length > 0 && <><h3 class="pp-h">Site reports</h3>
                  {p.visits.slice(0, 5).map(v => { const acts = (v.actions || []).filter(a => !a.done); return (
                    <div class="pp-visit"><b>{v.kind === "meeting" ? "Meeting" : "Site visit"} {v.number}, {fmtDate(v.date)}</b><p>{v.summary}</p>
                      {acts.length > 0 && <ul>{acts.map(a => <li>{a.text}{a.owner ? <span class="muted"> · {a.owner}</span> : ""}</li>)}</ul>}</div>); })}</>}
                {firm.phone && <p><a class="btn small" href={wa(firm.phone, `Hello ${firm.name || "IMI Design"}, about ${p.name}${p.number ? ` (${p.number})` : ""}: `)} target="_blank" rel="noopener">Message us about this project</a></p>}
              </>}
            </Panel>);
        }) : <Panel><p class="muted">No shared projects yet.</p></Panel>}
        <Panel title="Starting a new project?">
          <p>Send us the architectural drawings and we'll come back within one working day with what the building needs: electrical load, tank sizes, fire systems and the spaces to reserve, with a fixed fee for the MEP and fire design.</p>
          <p class="row wrap">{firm.phone && <a class="btn primary" href={wa(firm.phone, `Hello ${firm.name || "IMI Design"}, this is ${d.partner?.name}${d.partner?.firm ? ` from ${d.partner.firm}` : ""}. I have a new project to discuss.`)} target="_blank" rel="noopener">Send a new project on WhatsApp</a>}
            {firm.email && <a class="btn" href={`mailto:${firm.email}?subject=${encodeURIComponent("New project from " + (who || ""))}`}>Email the drawings</a>}
            <a class="btn ghost" href="https://imidesign.in/tools/" target="_blank" rel="noopener">Free MEP calculators</a></p>
        </Panel>
        <p class="small muted pp-foot">{firm.name || "IMI Design"} · {[firm.phone, firm.email, firm.website].filter(Boolean).join(" · ")}. This page is private to you; please don't share the link.</p>
      </main>
    </div>
  );
}
