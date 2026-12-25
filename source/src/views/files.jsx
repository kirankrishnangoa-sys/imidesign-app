import { useState } from "preact/hooks";
import { useStore, db, isClient, api } from "../lib/store.js";
import { fmtDateShort } from "../lib/format.js";
import { Panel, Table, Chip, ConfirmButton, Select } from "../components/ui.jsx";
import { UploadButton, uploadFile, openFile, fmtSize } from "../components/files.jsx";

const KIND = { document: "Document", drawing: "Drawing", site_photo: "Site photo", design_option: "Design option", signed: "Signed document", approval: "Approval / NOC" };

export function ProjectFiles({ p }) {
  const { data, X } = useStore();
  const client = isClient();
  const [kind, setKind] = useState("document");
  const [f, setF] = useState("");
  const files = data.files.filter(x => x.project_id === p.id && (!f || x.kind === f)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return (
    <Panel title="Files" flush actions={!client && <div class="row">
      <Select aria-label="Type of file" value={kind} onValue={setKind} options={[["document", "Document"], ["signed", "Signed document"], ["approval", "Approval / NOC"]]} />
      <UploadButton label="Upload" multiple onFiles={async fs => { for (const file of fs) await uploadFile(file, { projectId: p.id, kind }); }} />
    </div>}>
      <div class="toolbar pad-x"><Select aria-label="Filter" value={f} onValue={setF} placeholder="All files" options={Object.entries(KIND)} /></div>
      {files.length ? <Table><thead><tr><th>Name</th><th>Type</th><th>Added</th><th class="num">Size</th>{!client && <th>Client can see</th>}{!client && <th />}</tr></thead><tbody>
        {files.map(x => <tr>
          <td><button type="button" class="link file-link" onClick={() => openFile(x)}>{x.name}</button></td>
          <td><small>{KIND[x.kind] || x.kind}</small></td>
          <td class="nowrap">{fmtDateShort(String(x.created_at).slice(0, 10))}</td>
          <td class="num">{fmtSize(x.size)}</td>
          {!client && <td><label class="check"><input type="checkbox" checked={x.shared_with_client} onChange={e => db.update("files", x.id, { shared_with_client: e.currentTarget.checked })} /> {x.shared_with_client ? "Yes" : "No"}</label></td>}
          {!client && <td><ConfirmButton size="small" kind="ghost danger" onConfirm={async () => { try { await api.removeFile(x.path); } catch {} await db.remove("files", x.id, "File deleted"); }}>Delete</ConfirmButton></td>}
        </tr>)}</tbody></Table> : <p class="note">{client ? "No files have been shared with you yet." : "Upload signed agreements, approvals, consultant reports and other project documents. Drawing files go on the Drawings tab."}</p>}
    </Panel>
  );
}
