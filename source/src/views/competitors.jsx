// Competitors: who else wins MEP, fire and plumbing work in Goa and India, how they're doing on Google, and which enquiries we lose to them.
import { useState } from "preact/hooks";
import { useStore, db, go } from "../lib/store.js";
import { todayIso, fmtDate, fmtDateShort } from "../lib/format.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Stat, Seg, Empty } from "../components/ui.jsx";

export const KIND = { goa: "In Goa", india: "Elsewhere in India", online: "Online service", bim: "BIM outsourcing", contractor: "Fire / MEP contractor" };
const THREAT = { high: ["High", "bad"], medium: ["Medium", "warn"], low: ["Low", ""] };
const num = v => (v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v));
const mapsSearch = c => c.maps_url || `https://www.google.com/maps/search/${encodeURIComponent(`${c.name} ${c.location || "Goa"}`)}`;
const googleSearch = q => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

export function Competitors() {
  const { data } = useStore();
  const [f, setF] = useState("all");
  const [edit, setEdit] = useState(null);
  const [guide, setGuide] = useState(false);
  const all = (data.competitors || []).slice().sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.threat] - { high: 0, medium: 1, low: 2 }[b.threat]) || a.name.localeCompare(b.name));
  const list = all.filter(c => f === "all" || c.kind === f);
  const lost = (data.enquiries || []).filter(e => e.status === "lost");
  const lostTo = id => lost.filter(e => e.lost_to === id);
  const top = all.map(c => [c, lostTo(c.id).length]).sort((a, b) => b[1] - a[1])[0];
  const stale = all.filter(c => !c.checked_on || c.checked_on < new Date(Date.now() - 35 * 864e5).toISOString().slice(0, 10)).length;
  return (
    <>
      <PageHead title="Competitors" sub="Firms that compete for the same work. Check them once a month, and record who wins the enquiries you lose."
        actions={<><Button onClick={() => setGuide(true)}>How to track them</Button><Button kind="primary" onClick={() => setEdit({})}>Add competitor</Button></>} />
      <div class="stats">
        <Stat label="Tracked" value={all.length} sub={`${all.filter(c => c.threat === "high").length} high threat`} />
        <Stat label="Enquiries lost to them" value={lost.filter(e => e.lost_to).length} sub={`of ${lost.length} lost enquiries`} />
        <Stat label="Lost most often to" value={top && top[1] ? top[0].name.split(" (")[0] : "—"} sub={top && top[1] ? `${top[1]} enquir${top[1] > 1 ? "ies" : "y"}` : "Record it when you lose an enquiry"} />
        <Stat label="Due a check" value={stale} tone={stale ? "neg" : ""} sub="Not checked in the last month" />
      </div>
      <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["all", "All"], ...Object.entries(KIND)]} /></div>
      <Panel flush>
        {list.length ? <Table>
          <thead><tr><th>Competitor</th><th>Type</th><th>Threat</th><th class="num">Google rating</th><th class="num">Reviews</th><th>Checked</th><th class="num">Won from us</th></tr></thead>
          <tbody>{list.map(c => { const h = c.history || [], prev = h.length > 1 ? h[h.length - 2] : null; const dr = prev && c.reviews != null && prev.reviews != null ? c.reviews - prev.reviews : null; return (
            <tr class="click" onClick={() => setEdit(c)}>
              <td><b>{c.name}</b><br /><small class="muted">{c.location}</small></td>
              <td><small>{KIND[c.kind]}</small></td>
              <td><Chip tone={THREAT[c.threat][1]}>{THREAT[c.threat][0]}</Chip></td>
              <td class="num">{c.rating != null ? `${Number(c.rating).toFixed(1)} ★` : "—"}</td>
              <td class="num">{c.reviews ?? "—"}{dr ? <small class={dr > 0 ? "neg" : ""}> {dr > 0 ? "+" : ""}{dr}</small> : null}</td>
              <td class="nowrap"><small>{c.checked_on ? fmtDateShort(c.checked_on) : "Never"}</small></td>
              <td class="num">{lostTo(c.id).length || ""}</td>
            </tr>); })}</tbody>
        </Table> : <Empty title="No competitors here">Use <b>Add competitor</b>, or run <span class="mono">competitors.sql</span> in Supabase to load the starting list.</Empty>}
      </Panel>
      {edit && <CompetitorModal c={edit.id ? edit : null} lost={edit.id ? lostTo(edit.id) : []} onClose={() => setEdit(null)} />}
      {guide && <Guide onClose={() => setGuide(false)} />}
    </>
  );
}

function CompetitorModal({ c, lost, onClose }) {
  const [f, setF] = useState(() => c ? { ...c, services: (c.services || []).join(", "), rating: c.rating ?? "", reviews: c.reviews ?? "" } :
    { name: "", kind: "goa", location: "", website: "", maps_url: "", services: "", claims: "", strengths: "", weaknesses: "", notes: "", threat: "medium", rating: "", reviews: "", history: [] });
  const [chk, setChk] = useState({ rating: c?.rating ?? "", reviews: c?.reviews ?? "", note: "" });
  const [err, setErr] = useState("");
  const set = (k, v) => setF(o => ({ ...o, [k]: v }));
  const row = () => ({ name: f.name.trim(), kind: f.kind, location: f.location.trim() || null, website: f.website.trim() || null, maps_url: f.maps_url.trim() || null,
    services: f.services.split(",").map(s => s.trim()).filter(Boolean), claims: f.claims || null, strengths: f.strengths || null, weaknesses: f.weaknesses || null, notes: f.notes || null,
    threat: f.threat, updated_at: new Date().toISOString() });
  const save = async () => {
    if (!f.name.trim()) return setErr("Add the firm's name.");
    const r = c ? await db.update("competitors", c.id, row(), "Saved") : await db.insert("competitors", { ...row(), rating: num(f.rating), reviews: num(f.reviews), checked_on: num(f.rating) != null ? todayIso() : null,
      history: num(f.rating) != null ? [{ on: todayIso(), rating: num(f.rating), reviews: num(f.reviews) }] : [] }, "Competitor added");
    if (r) onClose();
  };
  const record = async () => {
    const h = [...(c.history || []).filter(x => x.on !== todayIso()), { on: todayIso(), rating: num(chk.rating), reviews: num(chk.reviews), note: chk.note.trim() || undefined }];
    const r = await db.update("competitors", c.id, { rating: num(chk.rating), reviews: num(chk.reviews), checked_on: todayIso(), history: h, updated_at: new Date().toISOString() }, "Check recorded");
    if (r) { set("history", h); setChk(o => ({ ...o, note: "" })); }
  };
  return (
    <Modal title={c ? c.name : "Add competitor"} onClose={onClose} footer={<>
      <div class="row">{c && <ConfirmButton kind="ghost danger" onConfirm={async () => { if (await db.remove("competitors", c.id, "Removed")) onClose(); }}>Remove</ConfirmButton>}</div>
      <div class="row"><Button onClick={onClose}>Close</Button><Button kind="primary" onClick={save}>Save</Button></div></>}>
      {err && <p class="field-err">{err}</p>}
      {c && <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:12px">
        {c.website && <a class="btn small" href={c.website} target="_blank" rel="noopener">Website</a>}
        <a class="btn small" href={mapsSearch(c)} target="_blank" rel="noopener">Google Maps and reviews</a>
        <a class="btn small" href={googleSearch(c.name)} target="_blank" rel="noopener">Search Google</a>
        <a class="btn small" href={`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(c.name.split(" (")[0])}`} target="_blank" rel="noopener">LinkedIn</a>
      </div>}
      {c && <Panel title="Monthly check">
        <p class="hint" style="margin-top:0">Open <b>Google Maps and reviews</b>, then type today's rating and number of reviews.</p>
        <div style="display:grid;grid-template-columns:110px 110px 1fr auto;gap:8px;align-items:end">
          <Field label="Rating" id="cp-r"><Input id="cp-r" inputMode="decimal" value={chk.rating} onValue={v => setChk(o => ({ ...o, rating: v }))} placeholder="4.7" /></Field>
          <Field label="Reviews" id="cp-n"><Input id="cp-n" inputMode="numeric" value={chk.reviews} onValue={v => setChk(o => ({ ...o, reviews: v }))} placeholder="35" /></Field>
          <Field label="What's new (optional)" id="cp-w"><Input id="cp-w" value={chk.note} onValue={v => setChk(o => ({ ...o, note: v }))} placeholder="e.g. New hotel project in Calangute on their site" /></Field>
          <div class="field"><Button onClick={record}>Record check</Button></div>
        </div>
        {(f.history || []).length > 0 && <div style="margin-top:10px"><Table><thead><tr><th>Date</th><th class="num">Rating</th><th class="num">Reviews</th><th>What's new</th></tr></thead>
          <tbody>{[...(f.history || [])].reverse().slice(0, 12).map(h => <tr><td class="nowrap">{fmtDate(h.on)}</td><td class="num">{h.rating ?? "—"}</td><td class="num">{h.reviews ?? "—"}</td><td><small>{h.note || ""}</small></td></tr>)}</tbody></Table></div>}
      </Panel>}
      <div class="fields" style="margin-top:12px">
        <Field label="Firm name" id="cp-nm" wide><Input id="cp-nm" value={f.name} onValue={v => set("name", v)} /></Field>
        <Field label="Type" id="cp-k"><Select id="cp-k" value={f.kind} onValue={v => set("kind", v)} options={Object.entries(KIND)} /></Field>
        <Field label="Threat to us" id="cp-t"><Select id="cp-t" value={f.threat} onValue={v => set("threat", v)} options={[["high", "High: same clients, same work"], ["medium", "Medium: overlaps sometimes"], ["low", "Low: rarely the same job"]]} /></Field>
        <Field label="Location" id="cp-l"><Input id="cp-l" value={f.location} onValue={v => set("location", v)} placeholder="e.g. Ponda, Goa" /></Field>
        <Field label="Website" id="cp-w2"><Input id="cp-w2" value={f.website} onValue={v => set("website", v)} placeholder="https://…" /></Field>
        <Field label="Google Maps link (optional)" id="cp-m" wide hint="Open their listing in Google Maps → Share → Copy link."><Input id="cp-m" value={f.maps_url} onValue={v => set("maps_url", v)} /></Field>
        {!c && <><Field label="Google rating" id="cp-r0"><Input id="cp-r0" inputMode="decimal" value={f.rating} onValue={v => set("rating", v)} /></Field>
          <Field label="Number of reviews" id="cp-n0"><Input id="cp-n0" inputMode="numeric" value={f.reviews} onValue={v => set("reviews", v)} /></Field></>}
        <Field label="Services" id="cp-s" wide hint="Separate with commas"><Input id="cp-s" value={f.services} onValue={v => set("services", v)} /></Field>
        <Field label="What they claim" id="cp-c" wide hint="Years, number of projects, named clients, from their website"><Textarea id="cp-c" rows={2} value={f.claims} onValue={v => set("claims", v)} /></Field>
        <Field label="Their strengths" id="cp-st"><Textarea id="cp-st" rows={2} value={f.strengths} onValue={v => set("strengths", v)} /></Field>
        <Field label="Their weaknesses" id="cp-wk"><Textarea id="cp-wk" rows={2} value={f.weaknesses} onValue={v => set("weaknesses", v)} /></Field>
        <Field label="How we win against them" id="cp-no" wide><Textarea id="cp-no" rows={2} value={f.notes} onValue={v => set("notes", v)} /></Field>
      </div>
      {c && <Panel title={`Enquiries lost to them (${lost.length})`}>
        {lost.length ? <ul style="margin:0;padding-left:18px">{lost.map(e => <li><a href="#/enquiries" onClick={() => go("/enquiries")}>{e.name}</a> <small class="muted">{[e.project_type, e.location, e.lost_reason].filter(Boolean).join(" · ")}</small></li>)}</ul>
          : <p class="hint" style="margin:0">None recorded. When you mark an enquiry as Lost, choose who won it.</p>}
      </Panel>}
    </Modal>
  );
}

function Guide({ onClose }) {
  return (
    <Modal title="How to track competitors" onClose={onClose} footer={<><span /><Button onClick={onClose}>Done</Button></>}>
      <h4 style="margin:0 0 6px">Every lost enquiry (1 minute)</h4>
      <p>Mark it <b>Lost</b> in Enquiries, choose <b>Lost to</b> and write why: price, timing, relationship, or a design-and-install contractor. After a few months this shows who you really compete with and on what.</p>
      <h4 style="margin:14px 0 6px">Once a month (20 minutes)</h4>
      <ol style="margin:0 0 0 18px;line-height:1.6">
        <li>Open each high-threat competitor, click <b>Google Maps and reviews</b>, and record their rating and number of reviews. If they gain reviews faster than you, ask more of your clients for reviews.</li>
        <li>Look at their website's projects page and note new projects or clients in <b>What's new</b>.</li>
        <li>Search Google for <b>MEP consultant Goa</b>, <b>fire NOC consultant Goa</b> and <b>plumbing consultant Vasco</b>, and note who appears above you in the map results.</li>
        <li>Check their LinkedIn page for new hires: a firm hiring HVAC engineers is about to compete harder for HVAC work.</li>
      </ol>
      <h4 style="margin:14px 0 6px">Once a quarter</h4>
      <ul style="margin:0 0 0 18px;line-height:1.6">
        <li>Compare your quotation rates with what clients tell you competitors charged.</li>
        <li>Review the <b>Threat</b> level and the <b>How we win against them</b> notes, and update your website and company profile with anything you do better.</li>
      </ul>
      <p class="hint" style="margin-top:14px">Use only public information: their websites, Google listings, LinkedIn and what clients choose to tell you.</p>
    </Modal>
  );
}
