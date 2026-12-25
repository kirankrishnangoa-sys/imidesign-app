// Formatting helpers: money, dates, Indian number words, financial year.

export const pad = n => String(n).padStart(2, "0");
export const num = v => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[,\s₹]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
export const round2 = n => Math.round((num(n) + Number.EPSILON) * 100) / 100;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- dates (all dates are local, stored as YYYY-MM-DD) ---------- */
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = s => {
  if (!s) return null;
  if (s instanceof Date) return new Date(s.getFullYear(), s.getMonth(), s.getDate());
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
export const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
export const todayIso = () => iso(today());
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const addDaysIso = (s, n) => iso(addDays(parseDate(s), n));
export const mondayOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 864e5);
export const isWeekend = d => d.getDay() === 0 || d.getDay() === 6;

export const fmtDate = s => { const d = parseDate(s); return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"; };
export const fmtDateShort = s => { const d = parseDate(s); return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "—"; };
export const fmtDateDoc = s => { const d = parseDate(s); return d ? `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}` : "—"; };
export const fmtMonth = d => d.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });

/** Indian financial year that contains a date: April → March. Returns {start, end, label, short} */
export function finYear(d = today(), startMonth = 4) {
  const sm = startMonth - 1;
  const y = d.getMonth() >= sm ? d.getFullYear() : d.getFullYear() - 1;
  const start = new Date(y, sm, 1), end = new Date(y + 1, sm, 0);
  const short = sm === 0 ? String(y) : `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
  return { start, end, startIso: iso(start), endIso: iso(end), label: sm === 0 ? String(y) : `FY ${y}-${String(y + 1).slice(2)}`, short };
}

/* ---------- money ---------- */
let CURRENCY = "INR";
export const setCurrency = c => { CURRENCY = c || "INR"; };
export const currency = () => CURRENCY;
const locale = () => (CURRENCY === "INR" ? "en-IN" : "en-US");
const fmtCache = {};
function fmt(kind) {
  const key = CURRENCY + kind;
  if (!fmtCache[key]) {
    const o = { style: "currency", currency: CURRENCY };
    if (kind === "compact") Object.assign(o, { notation: "compact", maximumFractionDigits: 1 });
    else if (kind === "exact") Object.assign(o, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    else Object.assign(o, { maximumFractionDigits: 0 });
    try { fmtCache[key] = new Intl.NumberFormat(locale(), o); } catch { fmtCache[key] = { format: n => Math.round(n).toLocaleString() }; }
  }
  return fmtCache[key];
}
export const money = n => fmt("std").format(num(n));
// compact: ₹45,000 · ₹12.5L · ₹3.2Cr for rupees (no confusing "T" for thousand)
export const moneyC = n => {
  const v = num(n);
  if (CURRENCY === "INR" && Math.abs(v) < 1e5) return fmt("std").format(v);
  if (CURRENCY !== "INR" && Math.abs(v) < 1e4) return fmt("std").format(v);
  return fmt("compact").format(v);
};
export const money2 = n => fmt("exact").format(num(n));
export const plain2 = n => new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num(n));
export const hrs = n => { const v = Math.round(num(n) * 100) / 100; return v.toLocaleString("en-IN", { maximumFractionDigits: 2 }); };
export const pct = (n, digits = 0) => (n === null || n === undefined || !Number.isFinite(n)) ? "—" : (n * 100).toFixed(digits) + "%";

/* ---------- amount in words (Indian system) ---------- */
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
function three(n) { const h = Math.floor(n / 100), r = n % 100; return (h ? ONES[h] + " Hundred" + (r ? " " : "") : "") + (r ? two(r) : ""); }
export function indianWords(n) {
  n = Math.floor(Math.abs(n));
  if (n === 0) return "Zero";
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push((crore > 999 ? indianWords(crore) : three(crore)) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (thousand) parts.push(two(thousand) + " Thousand");
  if (n) parts.push(three(n));
  return parts.join(" ");
}
export function amountInWords(amount, cur = CURRENCY) {
  const a = round2(amount), whole = Math.floor(a), frac = Math.round((a - whole) * 100);
  if (cur === "INR") return `Rupees ${indianWords(whole)}${frac ? ` and ${two(frac)} Paise` : ""} Only`;
  return `${cur} ${indianWords(whole)}${frac ? ` and ${two(frac)}/100` : ""} Only`;
}

/* ---------- misc ---------- */
export const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
export const initials = name => String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join("");
export const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""));
export const byNumberDesc = (a, b) => String(b.number || "").localeCompare(String(a.number || ""), undefined, { numeric: true });

export function downloadCsv(filename, rows) {
  const csv = rows.map(r => r.map(v => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const INDIAN_STATES = [
  ["01", "Jammu & Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"],
  ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"],
  ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"],
  ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"], ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"],
  ["24", "Gujarat"], ["26", "Dadra & Nagar Haveli and Daman & Diu"], ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"],
  ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"], ["35", "Andaman & Nicobar Islands"],
  ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other Territory"], ["96", "Outside India"]
];
export const stateName = code => INDIAN_STATES.find(s => s[0] === code)?.[1] || "";
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
