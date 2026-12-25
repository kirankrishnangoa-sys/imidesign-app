// App state: one store, hash router, toasts, and write helpers that keep the local copy in sync.
import { useEffect, useState } from "preact/hooks";
import { createApi, TABLES, recovering, endRecovery } from "./api.js";
import { buildIndex, settingsOf } from "./calc.js";
import { setCurrency } from "./format.js";

export const api = createApi();
const empty = () => Object.fromEntries(TABLES.map(t => [t, t === "settings" ? {} : []]));

export const S = {
  data: empty(), X: buildIndex(empty()), session: null, me: null, phase: "boot", // boot | auth | recovery | app | nomember
  toast: null, route: parseRoute()
};
const subs = new Set();
let pendingNotify = false, version = 0;
export function notify() { version++; if (pendingNotify) return; pendingNotify = true; queueMicrotask(() => { pendingNotify = false; subs.forEach(f => f()); }); }
export function useStore() {
  const [, set] = useState(0);
  const seen = version; // the state this render saw
  useEffect(() => {
    const f = () => set(x => x + 1);
    subs.add(f);
    if (version !== seen) f(); // something changed before we started listening
    return () => subs.delete(f);
  }, []);
  return S;
}

function reindex() {
  S.X = buildIndex(S.data);
  setCurrency(settingsOf(S.data).currency);
  const uid = S.session?.user?.id;
  S.me = uid ? (S.data.members.find(m => m.user_id === uid && m.active !== false) || null) : null;
  S.contact = !S.me && uid ? (S.data.client_contacts.find(c => c.user_id === uid && c.portal_access) || null) : null;
}
export const role = () => S.me?.role || (S.contact ? "client" : "staff");
export const isClient = () => !S.me && !!S.contact;
export const isManager = () => ["admin", "manager"].includes(role());
export const isAdmin = () => role() === "admin";

/* ---------- router ---------- */
function parseRoute() { const h = (location.hash || "#/").slice(1); const [path, q] = h.split("?"); return { parts: path.split("/").filter(Boolean), query: new URLSearchParams(q || "") }; }
window.addEventListener("hashchange", () => { S.route = parseRoute(); notify(); window.scrollTo(0, 0); });
export const go = path => { if (location.hash !== "#" + path) location.hash = path; };

/* ---------- toasts ---------- */
let toastTimer = 0;
export function toast(msg, bad = false) { S.toast = { msg, bad }; notify(); clearTimeout(toastTimer); toastTimer = setTimeout(() => { S.toast = null; notify(); }, bad ? 5000 : 2400); }

/* ---------- loading ---------- */
export async function boot() {
  // Supabase asks that no other calls run inside this callback, so work is deferred with setTimeout.
  api.onAuth((event, session) => setTimeout(async () => {
    if (event === "PASSWORD_RECOVERY" || (session && recovering())) { S.session = session; S.phase = "recovery"; notify(); return; }
    if (event === "SIGNED_OUT") { S.session = null; S.data = empty(); reindex(); S.phase = "auth"; notify(); return; }
    if (event === "SIGNED_IN" && session && S.phase !== "recovery") {
      const changed = S.session?.user?.id !== session.user.id;
      S.session = session;
      if (changed || ["auth", "nomember"].includes(S.phase)) await loadData();
    }
  }, 0));
  const session = await api.getSession();
  if (!session) { endRecovery(); S.phase = "auth"; notify(); return; }
  S.session = session;
  let timers = {};
  api.subscribe(t => { clearTimeout(timers[t]); timers[t] = setTimeout(() => reloadTable(t), 350); });
  if (recovering()) { S.phase = "recovery"; notify(); return; }   // opened from a reset link: new password first
  await loadData();
}
export async function loadData() {
  if (recovering()) { S.phase = "recovery"; notify(); return; }
  try {
    S.data = await api.loadAll(); reindex();
    S.phase = S.me ? "app" : S.contact ? "portal" : "nomember";
  } catch (e) { S.phase = "app"; toast("Could not load data: " + e.message, true); }
  notify();
}
async function reloadTable(t) { try { S.data[t] = await api.loadTable(t); reindex(); notify(); } catch {} }

/* ---------- writes (update local copy right away) ---------- */
const keyOf = t => (t === "member_costs" || t === "calendar_feeds" ? "member_id" : "id");
async function run(fn, ok) {
  try { const r = await fn(); reindex(); notify(); if (ok) toast(ok); return r ?? true; }
  catch (e) { toast(e.message || "Could not save. Try again.", true); return null; }
}
export const db = {
  insert: (t, row, ok) => run(async () => { const r = await api.insert(t, row); S.data[t] = [...S.data[t].filter(x => x[keyOf(t)] !== r[keyOf(t)]), r]; return r; }, ok),
  insertMany: (t, rows, ok) => run(async () => { const rs = await api.insertMany(t, rows); const ids = new Set(rs.map(r => r.id)); S.data[t] = [...S.data[t].filter(x => !ids.has(x.id)), ...rs]; return rs; }, ok),
  update: (t, id, patch, ok) => run(async () => { const r = await api.update(t, id, patch); S.data[t] = S.data[t].map(x => (x[keyOf(t)] === id ? r : x)); return r; }, ok),
  updateMany: (t, ids, patch, ok) => run(async () => { const rs = await api.updateMany(t, ids, patch); const m = Object.fromEntries(rs.map(r => [r.id, r])); S.data[t] = S.data[t].map(x => m[x.id] || x); return rs; }, ok),
  /** write without a toast or reload, for activity logs */
  quiet: async (t, row) => { try { const r = await api.insert(t, row); S.data[t] = [r, ...S.data[t]]; notify(); } catch {} },
  remove: (t, id, ok) => run(async () => { await api.remove(t, id); S.data[t] = S.data[t].filter(x => x[keyOf(t)] !== id); if (api.mode === "demo" && ["projects", "phases", "invoices", "members", "clients", "drawings"].includes(t)) S.data = await api.loadAll(); return true; }, ok),
  removeMany: (t, ids, ok) => run(async () => { await api.removeMany(t, ids); const s = new Set(ids); S.data[t] = S.data[t].filter(x => !s.has(x[keyOf(t)])); return true; }, ok),
  saveSettings: (data, ok) => run(async () => { await api.saveSettings(data); S.data.settings = data; return true; }, ok),
  setCost: (member_id, cost_rate) => run(async () => { await api.setCost(member_id, cost_rate); const rest = S.data.member_costs.filter(c => c.member_id !== member_id); S.data.member_costs = [...rest, { member_id, cost_rate }]; return true; }),
  /** apply several writes, then refresh everything once (used by multi-table actions) */
  batch: (fn, ok) => run(async () => { const r = await fn(api); S.data = await api.loadAll(); return r; }, ok)
};
