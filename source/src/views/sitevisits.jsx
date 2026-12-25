// Site visits across all projects: start a report from the phone on site without hunting for the project first.
import { useState } from "preact/hooks";
import { useStore, isManager, S } from "../lib/store.js";
import { fmtDateShort, byNumberDesc } from "../lib/format.js";
import { Button, Field, Select, Modal, PageHead, Panel, Seg } from "../components/ui.jsx";
import { VisitEditor } from "./site.jsx";

export function SiteVisits() {
  const { data, X } = useStore();
  const [pick, setPick] = useState(null);       // { kind } while choosing the project
  const [edit, setEdit] = useState(null);       // { p, kind }
  const [f, setF] = useState("mine");
  const mine = new Set(isManager() ? data.projects.map(p => p.id) : (data.allocations || []).filter(a => a.member_id === S.me?.id).map(a => a.project_id));
  const list = data.site_visits.filter(v => f === "all" || mine.has(v.project_id) || v.created_by === S.me?.id)
    .sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date))).slice(0, 200);
  const active = data.projects.filter(p => p.status === "active").sort(byNumberDesc);
  return (
    <>
      <PageHead title="Site visits" sub="Reports and minutes from every project, with photos taken on the phone."
        actions={<><Button kind="primary" onClick={() => setPick({ kind: "visit" })}>New site visit</Button><Button onClick={() => setPick({ kind: "meeting" })}>New meeting minutes</Button></>} />
      {!isManager() && <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["mine", "My projects"], ["all", "All"]]} /></div>}
      <Panel flush>
        {list.length ? <ul class="list">{list.map(v => { const p = X.project[v.project_id]; const open = (v.actions || []).filter(a => !a.done).length; return (
          <li><a class="list-a" href={"#/doc/visit/" + v.id}><span><b>{v.number} · {v.summary || "Site visit"}</b><small>{p?.name || "—"} · {(v.photo_ids || []).length} photo{(v.photo_ids || []).length === 1 ? "" : "s"}{v.shared_with_client ? " · shared" : ""}</small></span>
            <span class="right"><span class="mono">{fmtDateShort(v.visit_date)}</span><small>{open ? `${open} open action${open > 1 ? "s" : ""}` : "No open actions"}</small></span></a></li>); })}</ul>
          : <p class="note">No site visits yet. Tap New site visit on site: choose the project, take photos with the phone's camera, note what you saw and the actions, and share it with the client.</p>}
      </Panel>
      {pick && <Modal title={pick.kind === "visit" ? "New site visit" : "New meeting minutes"} size="narrow" onClose={() => setPick(null)}
        footer={<><span /><div class="row"><Button onClick={() => setPick(null)}>Cancel</Button><Button kind="primary" disabled={!pick.pid} onClick={() => { setEdit({ p: X.project[pick.pid], kind: pick.kind }); setPick(null); }}>Continue</Button></div></>}>
        <Field label="Project" id="sv-pp"><Select id="sv-pp" value={pick.pid || ""} placeholder="Choose the project" onValue={v => setPick(o => ({ ...o, pid: v }))} options={active.map(p => [p.id, `${p.number ? p.number + " · " : ""}${p.name}`])} /></Field>
      </Modal>}
      {edit && <VisitEditor p={edit.p} kind={edit.kind} onClose={() => setEdit(null)} />}
    </>
  );
}
