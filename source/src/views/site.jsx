import { useState, useRef, useEffect } from "preact/hooks";
import { useStore, db, S, isClient, api, toast } from "../lib/store.js";
import { fmtDate, fmtDateShort, fmtDateDoc, todayIso, addDaysIso } from "../lib/format.js";
import { nextLocal } from "../lib/calc.js";
import { log } from "../lib/workflow.js";
import { downloadPdf, safeFile } from "../lib/email.js";
import { Button, Field, Input, Select, Textarea, Modal, Panel, Chip, ConfirmButton, Check, Empty, cx, Seg } from "../components/ui.jsx";
import { DocSheet, Signature } from "../components/doc.jsx";
import { uploadFile, UploadButton } from "../components/files.jsx";
import { EmailDialog } from "../components/email.jsx";
import { WhatsAppButton, clientPhone, portalLink, firmName } from "../components/share.jsx";

const KIND = { visit: ["Site visit report", "SVR-"], meeting: ["Minutes of meeting", "MOM-"] };

export function ProjectSite({ p }) {
  const { data } = useStore();
  const client = isClient();
  const [edit, setEdit] = useState(null);
  const list = data.site_visits.filter(v => v.project_id === p.id).sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date)));
  return (
    <>
      {!client && <div class="toolbar"><Button kind="primary" onClick={() => setEdit({ kind: "visit" })}>New site visit</Button><Button onClick={() => setEdit({ kind: "meeting" })}>New meeting minutes</Button></div>}
      <Panel title="Site visits and meetings" flush>
        {list.length ? <ul class="list">{list.map(v => { const open = (v.actions || []).filter(a => !a.done).length; return (
          <li><a class="list-a" href={"#/doc/visit/" + v.id}><span><b>{v.number} · {v.summary || KIND[v.kind][0]}</b><small>{KIND[v.kind][0]} · {v.attendees || ""}</small></span>
            <span class="right"><span class="mono">{fmtDateShort(v.visit_date)}</span><small>{open ? `${open} open action${open > 1 ? "s" : ""}` : "No open actions"}{!client && (v.shared_with_client ? " · shared" : "")}</small></span></a></li>); })}</ul>
          : <p class="note">{client ? "Site reports shared with you will appear here." : "Record site visits and meeting minutes with observations, photos and action points, then share them with the client."}</p>}
      </Panel>
      {edit && <VisitEditor p={p} visit={edit.id ? edit : null} kind={edit.kind} onClose={() => setEdit(null)} />}
    </>
  );
}

/** phone photos are often 4–8 MB; shrink them to a sharp 1800 px JPEG before uploading */
export function compressImage(file, max = 1800, quality = 0.82) {
  if (!file.type.startsWith("image/") || /gif|svg/.test(file.type) || file.size < 400 * 1024) return Promise.resolve(file);
  return new Promise(res => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => res(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(file); };
    img.src = url;
  });
}
const draftKey = (pid, k) => `pl-visit-draft-${pid}-${k}`;
const readDraft = key => { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; } };

export function VisitEditor({ p, visit, kind, onClose }) {
  const { data, X } = useStore();
  const k = visit?.kind || kind || "visit";
  const dKey = visit ? null : draftKey(p.id, k);
  const [restored, setRestored] = useState(() => !!(dKey && readDraft(dKey)));
  const [f, setF] = useState(() => visit ? { ...visit, actions: (visit.actions || []).map(a => ({ ...a })), photo_ids: [...(visit.photo_ids || [])], photo_notes: { ...(visit.photo_notes || {}) } } : (dKey && readDraft(dKey)) || {
    kind: k, number: nextLocal(KIND[k][1], data.site_visits.filter(v => v.project_id === p.id).map(v => v.number)), visit_date: todayIso(), location: k === "visit" ? (p.location || "Site") : "IMI Design studio",
    attendees: S.me?.name || "", summary: "", observations: "", actions: [], photo_ids: [], photo_notes: {}, shared_with_client: true });
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  // keep an unsaved new report in this browser, so a dropped signal on site doesn't lose it
  useEffect(() => { if (!dKey) return; const t = setTimeout(() => { try { if (f.summary || f.observations || f.actions.length || f.photo_ids.length) localStorage.setItem(dKey, JSON.stringify(f)); } catch {} }, 400); return () => clearTimeout(t); }, [f]);
  const dropDraft = () => { try { dKey && localStorage.removeItem(dKey); } catch {} };
  const set = (key, v) => setF(o => ({ ...o, [key]: v }));
  const setA = (i, key, v) => setF(o => ({ ...o, actions: o.actions.map((a, j) => j === i ? { ...a, [key]: v } : a) }));
  const addPhotos = async files => { const ids = []; for (const raw of files) { const file = await compressImage(raw); const r = await uploadFile(file, { projectId: p.id, kind: "site_photo", shared: !!f.shared_with_client, folder: "site" }); if (r) ids.push(r.id); } setF(o => ({ ...o, photo_ids: [...o.photo_ids, ...ids] })); };
  const save = async () => {
    if (!f.summary.trim()) return setErr("Add a one-line summary, e.g. Plinth level inspection.");
    setBusy(true);
    const row = { project_id: p.id, kind: f.kind, number: f.number, visit_date: f.visit_date, location: f.location || null, attendees: f.attendees || null, summary: f.summary.trim(), observations: f.observations || null,
      actions: f.actions.filter(a => a.text.trim()).map(a => ({ text: a.text.trim(), owner: a.owner || "", due: a.due || "", done: !!a.done })), photo_ids: f.photo_ids, photo_notes: Object.fromEntries(Object.entries(f.photo_notes || {}).filter(([k, v]) => f.photo_ids.includes(k) && String(v).trim())), shared_with_client: !!f.shared_with_client, created_by: visit?.created_by || S.me?.id || null };
    const r = visit ? await db.update("site_visits", visit.id, row, "Saved") : await db.insert("site_visits", row, `${KIND[f.kind][0]} saved`);
    for (const id of f.photo_ids) { const fl = X.file[id]; if (fl && fl.shared_with_client !== !!f.shared_with_client) await db.update("files", id, { shared_with_client: !!f.shared_with_client }); }
    setBusy(false);
    if (r) { dropDraft(); if (!visit) log(p.id, p.client_id, "site", `${row.number} recorded: ${row.summary}`); onClose(); if (!visit) location.hash = "#/doc/visit/" + r.id; }
  };
  return (
    <Modal title={visit ? `Edit ${visit.number}` : `New ${KIND[k][0].toLowerCase()}`} onClose={onClose} size="wide"
      footer={<>{visit ? <ConfirmButton onConfirm={async () => { if (await db.remove("site_visits", visit.id, "Deleted")) { onClose(); location.hash = `#/projects/${p.id}?tab=site`; } }}>Delete</ConfirmButton> : <span />}<div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={save}>Save</Button></div></>}>
      {restored && <p class="callout inline">Your unsaved draft from earlier was restored. <button type="button" class="link sm" onClick={() => { dropDraft(); setRestored(false); onClose(); }}>Discard it</button></p>}
      <div class="fields">
        <Field label="Number" id="sv-n"><Input id="sv-n" class="mono" value={f.number} onValue={v => set("number", v)} /></Field>
        <Field label="Date" id="sv-d"><Input id="sv-d" type="date" value={f.visit_date} onValue={v => set("visit_date", v)} /></Field>
        <Field label="Location" id="sv-l"><Input id="sv-l" value={f.location} onValue={v => set("location", v)} /></Field>
        <Field label="Summary" id="sv-s" wide><Input id="sv-s" value={f.summary} onValue={v => set("summary", v)} placeholder={k === "visit" ? "e.g. Plinth level inspection" : "e.g. Design development review"} /></Field>
        <Field label="Attendees" id="sv-a" wide><Input id="sv-a" value={f.attendees} onValue={v => set("attendees", v)} placeholder="Names, separated by commas" /></Field>
        <Field label={k === "visit" ? "Observations (one per line)" : "Points discussed and decisions (one per line)"} id="sv-o" wide><Textarea id="sv-o" rows={6} value={f.observations} onValue={v => set("observations", v)} /></Field>
      </div>
      <div class="sub-h"><h3>Action points</h3><Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, actions: [...o.actions, { text: "", owner: "", due: addDaysIso(todayIso(), 7), done: false }] }))}>+ Action</Button></div>
      {f.actions.map((a, i) => (
        <div class="act-ed">
          <input type="checkbox" checked={a.done} onChange={e => setA(i, "done", e.currentTarget.checked)} aria-label="Done" />
          <Input aria-label="Action" value={a.text} onValue={v => setA(i, "text", v)} placeholder="What needs doing" />
          <Input aria-label="Who" value={a.owner} onValue={v => setA(i, "owner", v)} placeholder="Who" />
          <Input aria-label="By when" type="date" value={a.due} onValue={v => setA(i, "due", v)} />
          <button type="button" class="icon-btn" aria-label="Remove action" onClick={() => setF(o => ({ ...o, actions: o.actions.filter((_, j) => j !== i) }))}>×</button>
        </div>
      ))}
      <div class="sub-h"><h3>Photos</h3><div class="row"><CameraButton onFiles={addPhotos} /><UploadButton label="Add photos" accept="image/*" multiple onFiles={addPhotos} /></div></div>
      {f.photo_ids.length ? <div class="photos">{f.photo_ids.map(id => <div class="photo-ed"><Photo id={id} /><button type="button" class="icon-btn" aria-label="Remove photo" onClick={() => setF(o => ({ ...o, photo_ids: o.photo_ids.filter(x => x !== id) }))}>×</button>
        <Input aria-label="Caption" class="photo-cap" value={f.photo_notes?.[id] || ""} onValue={v => setF(o => ({ ...o, photo_notes: { ...(o.photo_notes || {}), [id]: v } }))} placeholder="Caption" /></div>)}</div> : <p class="muted small">No photos yet. Phone photos are fine.</p>}
      <Check id="sv-sh" checked={f.shared_with_client} onValue={v => set("shared_with_client", v)}>Share this report with the client in the portal</Check>
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}

/** opens the phone's rear camera directly (on a computer it opens the file picker) */
export function CameraButton({ onFiles, label = "Take photo" }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <label class={cx("btn small primary", busy && "busy")} for="sv-cam" aria-disabled={busy}>{busy ? "Uploading…" : label}</label>
      <input id="sv-cam" type="file" accept="image/*" capture="environment" class="visually-hidden" disabled={busy}
        onChange={async e => { const fs = [...(e.currentTarget.files || [])]; e.currentTarget.value = ""; if (!fs.length) return; setBusy(true); try { await onFiles(fs); } finally { setBusy(false); } }} />
    </>
  );
}

export function Photo({ id }) {
  const { X } = useStore();
  const [url, setUrl] = useState(null);
  useEffect(() => { const f = X.file[id]; if (f) api.fileUrl(f.path).then(setUrl).catch(() => {}); }, [id]);
  return url ? <img class="photo" src={url} alt={X.file[id]?.name || "Site photo"} crossorigin="anonymous" /> : <div class="photo ph" />;
}

export function VisitDoc({ id }) {
  const { data, X } = useStore();
  const v = data.site_visits.find(x => x.id === id);
  const [edit, setEdit] = useState(false);
  const [email, setEmail] = useState(false);
  const ref = useRef();
  const client = isClient();
  if (!v) return <Empty title="Report not found" action={<a class="btn" href="#/">Home</a>} />;
  const p = X.project[v.project_id], s = X.s, c = X.client[p?.client_id], [label] = KIND[v.kind];
  const obs = String(v.observations || "").split("\n").map(x => x.trim()).filter(Boolean);
  return (
    <>
      <div class="doc-bar no-print">
        <a class="back" href={client ? `#/p/${v.project_id}` : `#/projects/${v.project_id}?tab=site`}>← {p?.name}</a>
        <div class="row wrap">
          {!client && <><Chip tone={v.shared_with_client ? "good" : ""}>{v.shared_with_client ? "Shared with client" : "Internal"}</Chip><Button onClick={() => setEdit(true)}>Edit</Button><Button kind="primary" onClick={() => setEmail(true)}>Email to client</Button>
            <WhatsAppButton phone={clientPhone(p?.client_id)} text={`Dear ${c?.contact_person || c?.name || ""}, our ${label.toLowerCase()} ${v.number} for ${p?.name} (${fmtDate(v.visit_date)}): ${v.summary}.${(v.actions || []).filter(a => !a.done).length ? "\n\nOpen action points:\n" + v.actions.filter(a => !a.done).map(a => `• ${a.text}${a.owner ? " (" + a.owner + ")" : ""}`).join("\n") : ""}\n\nFull report: ${portalLink("/doc/visit/" + v.id)}\n\n${firmName()}`} /></>}
          <Button onClick={() => downloadPdf(ref.current, safeFile(`${p?.number}-${v.number} ${label}`) + ".pdf").catch(e => toast(e.message, true))}>Download PDF</Button>
          <Button kind="ghost" onClick={() => window.print()}>Print</Button>
        </div>
      </div>
      <DocSheet s={s} docRef={ref} title={label} meta={[["No.", `${p?.number || ""} ${v.number}`], ["Date", fmtDateDoc(v.visit_date)], v.location && ["Location", v.location]]}>
        <section class="doc-parties"><div><h4>Project</h4><b>{p?.name}</b>{p?.location && <div>{p.location}</div>}{c && <div>Client: {c.name}</div>}</div><div><h4>Attendees</h4><div>{v.attendees || "—"}</div></div></section>
        <p class="doc-subject"><b>{v.summary}</b></p>
        {obs.length > 0 && <section class="doc-sec"><h3>{v.kind === "visit" ? "Observations" : "Points discussed"}</h3><ol class="doc-ol">{obs.map(o => <li>{o}</li>)}</ol></section>}
        {(v.actions || []).length > 0 && <section class="doc-sec"><h3>Action points</h3>
          <table class="doc-lines"><thead><tr><th class="c">#</th><th>Action</th><th>By</th><th>Due</th><th class="c">Status</th></tr></thead>
            <tbody>{v.actions.map((a, i) => <tr><td class="c">{i + 1}</td><td>{a.text}</td><td>{a.owner}</td><td class="nowrap">{a.due ? fmtDateDoc(a.due) : ""}</td><td class="c">{a.done ? "Done" : "Open"}</td></tr>)}</tbody></table></section>}
        {(v.photo_ids || []).length > 0 && <section class="doc-sec"><h3>Photos</h3><div class="doc-photos">{v.photo_ids.map((pid, i) => <figure class="doc-fig"><Photo id={pid} /><figcaption>{i + 1}{v.photo_notes?.[pid] ? `. ${v.photo_notes[pid]}` : ""}</figcaption></figure>)}</div></section>}
        <section class="doc-foot"><div class="small muted">Please let us know within 7 days if anything in this record needs correcting.</div><Signature s={s} /></section>
      </DocSheet>
      {edit && <VisitEditor p={p} visit={v} onClose={() => setEdit(false)} />}
      {email && <EmailDialog clientId={p?.client_id} template="report" kind="report" refId={v.id} docRef={ref} filename={`${p?.number}-${v.number} ${label}`}
        vars={{ client: c?.contact_person || c?.name, number: v.number, project: p?.name, kind: label.toLowerCase(), date: fmtDate(v.visit_date) }}
        onSent={async ({ to }) => { if (!v.shared_with_client) await db.update("site_visits", v.id, { shared_with_client: true }); log(p.id, p.client_id, "site", `${v.number} emailed to ${to}`); }} onClose={() => setEmail(false)} />}
    </>
  );
}
