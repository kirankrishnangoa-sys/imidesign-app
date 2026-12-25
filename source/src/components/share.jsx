// WhatsApp sharing: opens WhatsApp (app on phones, WhatsApp Web on computers) with the message ready to send.
import { S } from "../lib/store.js";
import { cx } from "./ui.jsx";

/** "98220 00001", "+91 98220-00001", "098220 00001" → "919822000001"; other countries kept as typed */
export function waNumber(raw) {
  let d = String(raw || "").replace(/[^\d+]/g, "");
  if (!d) return "";
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) return "91" + d;
  return d;
}
export const waUrl = (phone, text) => `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

/** best phone for a client: billing contact, then the client record, then any contact */
export function clientPhone(clientId) {
  const X = S.X, c = X.client[clientId], cs = X.contactsOf[clientId] || [];
  return cs.find(k => k.is_billing && k.phone)?.phone || c?.phone || cs.find(k => k.phone)?.phone || "";
}
export const portalLink = path => (S.X.s.app_url || location.origin).replace(/\/+$/, "") + "/#" + path;
export const firmName = () => S.X.s.legal_name || S.X.s.name || "";

const WA_ICON = "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z";

/** a button that opens WhatsApp with a message; phone may be empty (WhatsApp then asks who to send it to) */
export function WhatsAppButton({ phone, text, label = "WhatsApp", size, kind, title }) {
  const href = phone ? waUrl(phone, text) : `https://wa.me/?text=${encodeURIComponent(text)}`;
  return (
    <a class={cx("btn wa", size, kind)} href={href} target="_blank" rel="noopener noreferrer" title={title || (phone ? `Send on WhatsApp to ${phone}` : "Send on WhatsApp")}>
      <svg class="wa-ic" viewBox="0 0 24 24" aria-hidden="true"><path d={WA_ICON} /></svg>{label}
    </a>
  );
}
