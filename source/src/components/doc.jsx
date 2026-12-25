// Pieces shared by every printable document (invoices, quotations, certificates, issue sheets, reports): IMI Design letterhead.
import qrcode from "qrcode-generator";
import { stateName } from "../lib/format.js";

function DocWordmark({ name }) {
  const w = String(name || "IMI Design").trim().toUpperCase().split(/\s+/);
  return <div class="doc-wordmark">{w[0]}{w.length > 1 && <>{" "}<b>{w.slice(1).join(" ")}</b></>}</div>;
}

/** IMI Design letterhead: brand on the left, firm details on the right, then the document title bar */
export function Letterhead({ s, title, meta }) {
  const legal = s.legal_name || s.name || "IMI Design";
  return (
    <>
      <header class="doc-head">
        <div class="doc-brand">
          {s.logo ? <img class="doc-logo" src={s.logo} alt={s.name || legal} /> : <DocWordmark name={s.name} />}
          {s.tagline && <div class="doc-tag">{s.tagline}</div>}
        </div>
        <div class="doc-firm">
          <div class="doc-name">{legal}</div>
          <div class="doc-addr">{[s.address, [s.city, s.pincode].filter(Boolean).join(" "), stateName(s.state_code)].filter(Boolean).join(", ")}</div>
          <div class="doc-ids">{[s.phone, s.email, s.website].filter(Boolean).map(x => <span>{x}</span>)}</div>
          <div class="doc-ids">
            {s.gstin && <span>GSTIN <b>{s.gstin}</b></span>}
            {s.pan && <span>PAN <b>{s.pan}</b></span>}
            {s.coa_reg && <span>Reg. <b>{s.coa_reg}</b></span>}
          </div>
        </div>
      </header>
      <div class="doc-titlebar">
        <h1>{title}</h1>
        <dl>{meta.filter(Boolean).map(([k, v]) => <><dt>{k}</dt><dd>{v}</dd></>)}</dl>
      </div>
    </>
  );
}

export function Qr({ text, size = 112, label }) {
  if (!text) return null;
  let src = "";
  try { const q = qrcode(0, "M"); q.addData(text); q.make(); src = q.createDataURL(4, 2); } catch { return null; }
  return <img class="qr" src={src} width={size} height={size} alt={label || "QR code"} />;
}
export function Signature({ s }) {
  return (
    <div class="doc-sign">
      <div>For <b>{s.legal_name || s.name}</b></div>
      {s.signature ? <img src={s.signature} alt="Signature" class="sig-img" /> : <div class="sig-space" />}
      <div class="sig-line">{s.signatory || "Authorised signatory"}</div>
      <small>{s.signatory_title || "Authorised signatory"}</small>
    </div>
  );
}

export function upiLink(s, amount, note) {
  if (!s.upi_id) return "";
  const p = new URLSearchParams({ pa: s.upi_id, pn: (s.legal_name || s.name || "").slice(0, 40), am: (Math.round(amount * 100) / 100).toFixed(2), cu: "INR", tn: (note || "").slice(0, 40) });
  return "upi://pay?" + p.toString().replace(/\+/g, "%20");
}

/** a printable A4 document on the firm's letterhead; docRef points at the article for PDF export */
export function DocSheet({ s, title, meta, stamp, docRef, children, class: c }) {
  return (
    <div class="doc-wrap">
      <article class={"doc" + (c ? " " + c : "")} ref={docRef} style={{ "--doc-accent": s.accent || "#0e1a2b" }}>
        {stamp && <div class={"doc-stamp" + (stamp[1] ? " " + stamp[1] : "")}>{stamp[0]}</div>}
        <Letterhead s={s} title={title} meta={meta} />
        {children}
        <footer class="doc-brandfoot">{[s.legal_name || s.name || "IMI Design", s.website, s.email, s.phone].filter(Boolean).join("  ·  ")}</footer>
      </article>
    </div>
  );
}
export function Party({ label, client }) {
  const c = client || {};
  return (
    <div>
      <h4>{label}</h4>
      <b>{c.name || "—"}</b>
      {c.contact_person && <div>Attn: {c.contact_person}</div>}
      {c.address && <div class="prewrap">{c.address}</div>}
      <div>{[c.city, c.pincode].filter(Boolean).join(" ")}{c.state_code ? `, ${stateName(c.state_code)}` : ""}</div>
      {c.gstin && <div>GSTIN <b class="mono">{c.gstin}</b></div>}
    </div>
  );
}
