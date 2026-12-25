// Email: fill templates, build a clean HTML message, render a document to PDF, and send.
import { S, api } from "./store.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const fill = (tpl, vars) => String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));

/** recipients: the client's registered email plus billing contacts */
export function recipientsFor(clientId) {
  const c = S.X.client[clientId]; if (!c) return { to: [], cc: [] };
  const contacts = S.X.contactsOf[clientId] || [];
  const to = [c.email, ...contacts.filter(x => x.is_billing).map(x => x.email)].filter(Boolean).map(x => x.trim().toLowerCase());
  const uniq = [...new Set(to)];
  return { to: uniq.slice(0, 1), cc: uniq.slice(1) };
}

export function messageHtml({ body, rows = [], button }) {
  const s = S.X.s;
  const link = s.app_url || location.origin;
  const paras = String(body || "").split(/\n{2,}/).map(p => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>").replace(esc(link), `<a href="${esc(link)}" style="color:#c0151b;font-weight:700">${esc(link)}</a>`)}</p>`).join("");
  const table = rows.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 20px;font-size:14px;border-top:2px solid #0e1a2b">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;color:#5a6472;border-bottom:1px solid #e2e6eb">${esc(k)}</td><td style="padding:9px 0;text-align:right;font-weight:700;color:#0e1a2b;border-bottom:1px solid #e2e6eb">${esc(v)}</td></tr>`).join("")}</table>` : "";
  const btn = button ? `<p style="margin:6px 0 24px"><a href="${esc(button[1])}" style="display:inline-block;background:#d71920;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:8px;font-weight:700;font-size:15px">${esc(button[0])}</a></p>` : "";
  const bank = s.bank_account ? `<p style="margin:4px 0 14px;padding:12px 14px;background:#f3f5f8;border-radius:8px;font-size:12.5px;color:#5a6472">Bank: ${esc(s.bank_account_name || s.legal_name || s.name)} · ${esc(s.bank_name)} · A/c ${esc(s.bank_account)} · IFSC ${esc(s.bank_ifsc)}${s.upi_id ? ` · UPI ${esc(s.upi_id)}` : ""}</p>` : "";
  return brandEmail(s, paras + table + btn + bank);
}

/** IMI Design branded email: navy header with the wordmark, white body, red button, firm footer */
export function brandEmail(s, inner) {
  const words = String(s.name || "IMI Design").trim().toUpperCase().split(/\s+/);
  const mark = `<span style="color:#ffffff">${esc(words[0])}</span>${words.length > 1 ? ` <span style="color:#ef3b42">${esc(words.slice(1).join(" "))}</span>` : ""}`;
  const site = String(s.website || "imidesign.in").replace(/^https?:\/\//, "");
  const addr = [s.address, s.city, s.pincode].filter(Boolean).join(", ");
  const F = "Manrope,'Segoe UI',Helvetica,Arial,sans-serif";
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#f3f5f8;font-family:${F};color:#0e1a2b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f8;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:#0e1a2b;padding:22px 28px;border-bottom:3px solid #d71920"><div style="font-family:${F};font-size:22px;font-weight:800;letter-spacing:.5px;line-height:1">${mark}</div>${s.tagline ? `<div style="font-family:${F};font-size:12px;color:#a9b6c6;margin-top:7px">${esc(s.tagline)}</div>` : ""}</td></tr>
<tr><td style="padding:28px 28px 10px;font-family:${F};font-size:15px;line-height:1.6;color:#1b2330">${inner}</td></tr>
<tr><td style="padding:18px 28px 24px;background:#f8f9fb;border-top:1px solid #e2e6eb;font-family:${F}">
<p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#0e1a2b">${esc(s.legal_name || s.name || "IMI Design")}</p>
<p style="margin:0;font-size:12px;line-height:1.6;color:#5a6472">${esc(addr)}${s.phone ? `<br>${esc(s.phone)}` : ""}${s.email ? ` · <a href="mailto:${esc(s.email)}" style="color:#5a6472">${esc(s.email)}</a>` : ""} · <a href="https://${esc(site)}" style="color:#c0151b;font-weight:700;text-decoration:none">${esc(site)}</a>${s.gstin ? `<br>GSTIN ${esc(s.gstin)}` : ""}</p>
</td></tr></table></td></tr></table></body></html>`;
}

/* ---------- PDF from an on-screen document ---------- */
const H2P = "https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.1/dist/html2pdf.bundle.min.js";
let loading = null;
function loadPdfLib() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  return loading ||= new Promise((res, rej) => {
    const sc = document.createElement("script"); sc.src = H2P; sc.async = true;
    sc.onload = () => (window.html2pdf ? res(window.html2pdf) : rej(new Error("PDF tool failed to load")));
    sc.onerror = () => { loading = null; rej(new Error("Couldn't load the PDF tool. Check your internet connection.")); };
    document.head.appendChild(sc);
  });
}
/** render a document element as an A4 PDF; returns base64 (no data: prefix) */
export async function pdfBase64(el) {
  const html2pdf = await loadPdfLib();
  const host = document.createElement("div");
  host.className = "pdf-host";
  host.setAttribute("aria-hidden", "true");
  const copy = el.cloneNode(true);
  copy.querySelectorAll(".no-pdf").forEach(n => n.remove());
  Object.assign(copy.style, { border: "0", boxShadow: "none", borderRadius: "0", maxWidth: "none", margin: "0" });
  host.appendChild(copy);
  document.body.appendChild(host);
  try {
    const uri = await html2pdf().set({ margin: [8, 8, 10, 8], image: { type: "jpeg", quality: 0.92 }, html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }, pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".doc-foot", ".doc-sum", ".calc-dwg", ".calc-sign", ".calc-result", ".form-row"], before: [".pdf-new-page"] } }).from(copy).outputPdf("datauristring");
    return uri.slice(uri.indexOf(",") + 1);
  } finally { host.remove(); }
}
export async function downloadPdf(el, filename) {
  const b64 = await pdfBase64(el);
  const a = document.createElement("a"); a.href = "data:application/pdf;base64," + b64; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

/** send an email, attaching the given document as a PDF */
export async function sendEmail({ to, cc = [], subject, body, rows, button, docEl, filename, kind, ref_id }) {
  let attachments = [];
  if (docEl) {
    try { attachments = [{ filename, content: await pdfBase64(docEl) }]; }
    catch (e) { if (api.mode !== "demo") throw e; }
  }
  const html = messageHtml({ body, rows, button });
  await api.sendEmail({ to, cc, subject, html, attachments, kind, ref_id });
  return { demo: api.mode === "demo", attached: attachments.length > 0 };
}
export const safeFile = s => String(s || "document").replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
