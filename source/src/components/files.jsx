import { useState } from "preact/hooks";
import { api, db, S, toast } from "../lib/store.js";
import { uid } from "../lib/format.js";
import { Button, cx } from "./ui.jsx";

const MAX = 50 * 1024 * 1024;
const safe = n => String(n).replace(/[^\w.\-]+/g, "_").slice(-80);

/** upload a file into project storage and record it; returns the files row */
export async function uploadFile(file, { projectId, kind = "document", shared = false, folder = "files" }) {
  if (file.size > MAX) { toast("That file is larger than 50 MB.", true); return null; }
  const path = `${projectId || "general"}/${folder}/${uid().slice(0, 8)}_${safe(file.name)}`;
  try { await api.upload(path, file); }
  catch (e) { toast(e.message || "Upload failed.", true); return null; }
  return db.insert("files", { project_id: projectId || null, path, name: file.name, size: file.size, mime: file.type || null, kind, shared_with_client: shared, uploaded_by: S.me?.id || null });
}
export async function openFile(f, download) {
  if (!f) return;
  // open the window first so phones don't block it as a pop-up
  const w = download ? null : window.open("", "_blank");
  try {
    const url = await api.fileUrl(f.path, download ? f.name : undefined);
    if (url.startsWith("data:")) {
      const a = document.createElement("a"); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); w?.close();
    } else if (w) w.location = url; else location.href = url;
  } catch (e) { w?.close(); toast(e.message || "Couldn't open the file.", true); }
}
export function FileLink({ file, children }) {
  if (!file) return null;
  return <button type="button" class="link file-link" onClick={() => openFile(file)} title={file.name}>{children || file.name}</button>;
}
export function UploadButton({ label = "Upload file", accept, multiple, onFiles, size = "small", kind }) {
  const [busy, setBusy] = useState(false);
  const id = "up-" + Math.random().toString(36).slice(2, 8);
  return (
    <>
      <label class={cx("btn", size, kind, busy && "busy")} for={id} aria-disabled={busy}>{busy ? "Uploading…" : label}</label>
      <input id={id} type="file" class="visually-hidden" accept={accept} multiple={multiple} disabled={busy}
        onChange={async e => { const fs = [...(e.currentTarget.files || [])]; e.currentTarget.value = ""; if (!fs.length) return; setBusy(true); try { await onFiles(fs); } finally { setBusy(false); } }} />
    </>
  );
}
export const fmtSize = n => !n ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
