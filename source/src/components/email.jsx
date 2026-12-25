import { useState } from "preact/hooks";
import { S, toast, api } from "../lib/store.js";
import { fill, recipientsFor, sendEmail, safeFile } from "../lib/email.js";
import { Button, Field, Input, Textarea, Modal } from "./ui.jsx";

/** compose and send an email with a document attached as PDF */
export function EmailDialog({ title = "Email to client", clientId, template, vars, rows, button, docRef, filename, kind, refId, onSent, onClose, sendLabel = "Send email" }) {
  const s = S.X.s, t = s.email_templates[template] || { subject: "", body: "" };
  const r = recipientsFor(clientId);
  // the signature names the person sending, from their Team profile (older saved templates get it added too)
  const allVars = { firm: s.legal_name || s.name, link: s.app_url || location.origin, sender: S.me?.name || "", sender_title: S.me?.title ? S.me.title + ", " : "", ...vars };
  const signed = b => String(b || "").replace(/Regards,\n\{firm\}/g, "Regards,\n{sender}\n{sender_title}{firm}").replace(/\n\n(?=\n)/g, "\n");
  const [to, setTo] = useState(r.to.join(", "));
  const [cc, setCc] = useState(r.cc.join(", "));
  const [subject, setSubject] = useState(fill(t.subject, allVars));
  const [body, setBody] = useState(fill(signed(t.body), allVars).replace(/Regards,\n\n/, "Regards,\n"));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const list = v => v.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
  const send = async () => {
    setErr("");
    const toL = list(to), ccL = list(cc);
    if (!toL.length) return setErr("Add the client's email address. You can save it on the client's page.");
    if ([...toL, ...ccL].some(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) return setErr("Check the email addresses.");
    setBusy(true);
    try {
      const res = await sendEmail({ to: toL, cc: ccL, subject, body, rows, button, docEl: docRef?.current, filename: filename ? safeFile(filename) + ".pdf" : null, kind, ref_id: refId });
      await onSent?.({ to: toL.join(", ") });
      toast(res.demo ? `Demo mode: email to ${toL[0]} recorded, not actually sent` : `Emailed to ${toL.join(", ")}`);
      onClose();
    } catch (e) { setErr(e.message || "Couldn't send the email."); }
    setBusy(false);
  };
  return (
    <Modal title={title} onClose={onClose} footer={<><span class="muted small">{filename ? `Attaches ${safeFile(filename)}.pdf` : ""}</span><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={send}>{busy ? "Sending…" : sendLabel}</Button></div></>}>
      <div class="fields">
        <Field label="To" id="em-to" wide><Input id="em-to" type="email" multiple value={to} onValue={setTo} /></Field>
        <Field label="Copy to" id="em-cc" wide hint="Separate addresses with commas"><Input id="em-cc" value={cc} onValue={setCc} /></Field>
        <Field label="Subject" id="em-s" wide><Input id="em-s" value={subject} onValue={setSubject} /></Field>
        <Field label="Message" id="em-b" wide><Textarea id="em-b" rows={9} value={body} onValue={setBody} /></Field>
      </div>
      {api.mode === "demo" && <p class="hint">Demo mode doesn't send real emails. The message is recorded in the email log.</p>}
      {err && <p class="field-err">{err}</p>}
    </Modal>
  );
}
