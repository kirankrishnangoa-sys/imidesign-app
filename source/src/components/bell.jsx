// In-app alerts (written by the database when clients act, tasks are assigned, payments arrive…),
// phone/desktop pop-up alerts while the app is open, and installing the app on a phone.
import { useEffect, useRef, useState } from "preact/hooks";
import { useStore, db, S, go, toast, api } from "../lib/store.js";
import { Button, Modal, cx } from "./ui.jsx";

const KIND_ICON = { change: "✎", design: "◐", quotation: "₹", drawing: "▤", payment: "₹", task: "✓", leave: "☼", expense: "◫", approval: "§", enquiry: "☎", timesheet: "◷" };

export function timeAgo(ts) {
  const d = (Date.now() - new Date(ts).getTime()) / 1000;
  if (!Number.isFinite(d)) return "";
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 7 * 86400) return `${Math.floor(d / 86400)} d ago`;
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const mine = data => (data.notifications || []).filter(n => !S.me || n.member_id === S.me.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

export function Bell() {
  const { data } = useStore();
  const [open, setOpen] = useState(false);
  const unread = mine(data).filter(n => !n.read).length;
  return (
    <>
      <button type="button" class="bell" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <span class="bell-n">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && <Inbox onClose={() => setOpen(false)} />}
    </>
  );
}

function Inbox({ onClose }) {
  const { data } = useStore();
  const list = mine(data).slice(0, 60);
  const unread = list.filter(n => !n.read);
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  const openOne = async n => { onClose(); if (!n.read) db.updateMany("notifications", [n.id], { read: true }); if (n.link) location.hash = n.link.replace(/^#/, "#"); };
  return (
    <Modal title="Notifications" onClose={onClose} size="narrow"
      footer={<>{perm === "default" ? <Button size="small" kind="ghost" onClick={async () => setPerm(await Notification.requestPermission())}>Allow pop-up alerts</Button> : <span class="small muted">{perm === "granted" ? "Pop-up alerts are on" : perm === "denied" ? "Pop-up alerts are blocked in this browser" : ""}</span>}
        {unread.length > 0 && <Button size="small" onClick={() => db.updateMany("notifications", unread.map(n => n.id), { read: true })}>Mark all read</Button>}</>}>
      {list.length ? <ul class="list notif-list">{list.map(n => (
        <li><button type="button" class={cx("list-a notif", !n.read && "unread")} onClick={() => openOne(n)}>
          <span class="notif-ic" aria-hidden="true">{KIND_ICON[n.kind] || "•"}</span>
          <span><b>{n.text}</b><small>{timeAgo(n.created_at)}</small></span>
          {!n.read && <i class="dot-unread" aria-label="Unread" />}
        </button></li>))}</ul>
        : <p class="note">Nothing yet. You'll be told here when a client approves a drawing, raises a change, pays an invoice, or a task is given to you.</p>}
      {list.length > 0 && <div class="row end"><button type="button" class="link sm" onClick={() => db.removeMany("notifications", list.filter(n => n.read).map(n => n.id), "Cleared")}>Clear read notifications</button></div>}
    </Modal>
  );
}

/** show a pop-up for alerts that arrive while the app is open (or in a background tab) */
export function useAlertPopups() {
  const { data } = useStore();
  const seen = useRef(null);
  useEffect(() => {
    const list = mine(data);
    if (seen.current === null) { seen.current = new Set(list.map(n => n.id)); return; }
    const fresh = list.filter(n => !seen.current.has(n.id) && !n.read && Date.now() - new Date(n.created_at).getTime() < 10 * 60 * 1000);
    for (const n of list) seen.current.add(n.id);
    if (!fresh.length) return;
    if (document.visibilityState === "visible") toast(fresh[0].text);
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const n of fresh.slice(0, 3)) {
      const opts = { body: n.text, icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: n.id, data: { link: n.link || "#/" } };
      navigator.serviceWorker?.ready.then(r => r.showNotification(S.X.s.name || "IMI Design", opts)).catch(() => { try { new Notification(S.X.s.name || "IMI Design", opts); } catch {} });
    }
  }, [data.notifications]);
}

/* ---------- install as an app ---------- */
let deferred = null;
const installSubs = new Set();
export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:" || /claude|usercontent/.test(location.hostname)) return;
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; installSubs.forEach(f => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; installSubs.forEach(f => f()); toast("Installed. Open it from your home screen."); });
}
const standalone = () => window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function InstallButton({ size = "small" }) {
  const [, set] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => { const f = () => set(x => x + 1); installSubs.add(f); return () => installSubs.delete(f); }, []);
  if (standalone() || api.mode === "demo" && !deferred) return null;
  if (!deferred && !isIOS()) return null;
  return (
    <>
      <Button size={size} kind="ghost" onClick={async () => { if (deferred) { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; set(x => x + 1); } else setHelp(true); }}>Install app</Button>
      {help && <Modal title="Add to your home screen" size="narrow" onClose={() => setHelp(false)} footer={<><span /><Button onClick={() => setHelp(false)}>OK</Button></>}>
        <ol class="steps-ol"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>
        <p class="small muted">It then opens full screen like an app, and can show alerts (iPhone with iOS 16.4 or later).</p>
      </Modal>}
    </>
  );
}
