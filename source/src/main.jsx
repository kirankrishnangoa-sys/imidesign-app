import { render } from "preact";
import { useState } from "preact/hooks";
import { S, api, boot, useStore, isManager, isAdmin, go, toast, loadData } from "./lib/store.js";
import { endRecovery, LINK_ERROR } from "./lib/api.js";
import { settingsOf } from "./lib/calc.js";
import { Button, Field, Input, Modal, cx, Select } from "./components/ui.jsx";
import { Dashboard } from "./views/dashboard.jsx";
import { Clients, ClientDetail } from "./views/clients.jsx";
import { Quotations, QuotationDoc } from "./views/quotations.jsx";
import { Projects, ProjectDetail } from "./views/projects.jsx";
import { Drawings, TransmittalDoc } from "./views/drawings.jsx";
import { Calculations, CalcSheet } from "./views/calcs.jsx";
import { Form1Page } from "./views/form1.jsx";
import { Tasks } from "./views/tasks.jsx";
import { Timeline } from "./views/timeline.jsx";
import { Time } from "./views/time.jsx";
import { Team } from "./views/team.jsx";
import { Leave } from "./views/leave.jsx";
import { Expenses } from "./views/expenses.jsx";
import { Invoices, InvoiceDoc } from "./views/invoices.jsx";
import { Finance } from "./views/finance.jsx";
import { Reports } from "./views/reports.jsx";
import { Settings } from "./views/settings.jsx";
import { VisitDoc } from "./views/site.jsx";
import { CertificateDoc } from "./views/certificates.jsx";
import { PortalHome, PortalProject } from "./views/portal.jsx";
import { Enquiries } from "./views/enquiries.jsx";
import { Approvals } from "./views/approvals.jsx";
import { Partners, BillDoc } from "./views/partners.jsx";
import { PartnerPage } from "./views/partnerpage.jsx";
import { Planning } from "./views/planning.jsx";
import { Website } from "./views/website.jsx";
import { Meetings } from "./views/meetings.jsx";
import { Marketing } from "./views/marketing.jsx";
import { BoqPage } from "./views/boq.jsx";
import { EpcEditor } from "./views/epcquote.jsx";
import { SiteVisits } from "./views/sitevisits.jsx";
import { Bell, useAlertPopups, registerServiceWorker, InstallButton } from "./components/bell.jsx";

const ICONS = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  clients: "M3 21V7l9-4 9 4v14M9 21v-6h6v6M8 10h.01M12 10h.01M16 10h.01",
  quotations: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5",
  projects: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  drawings: "M3 21h18M5 21V5l7-2 7 2v16M9 9h6M9 13h6M9 17h6",
  calcs: "M6 3h12v18H6zM9 7h6M9 11h1M12 11h1M15 11h0M9 14h1M12 14h1M9 17h1M12 17h1M15 14v3",
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  timeline: "M4 6h10M8 12h12M4 18h8",
  time: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2",
  invoices: "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6M9 16h3",
  finance: "M3 7h18v12H3zM3 11h18M7 15h3M16 4H8",
  expenses: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  leave: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.5 3.5 5.2",
  reports: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  enquiries: "M4 5h16v11H8l-4 4zM8 9h8M8 12h5",
  approvals: "M7 3h10v4l-3 3v2h5v4H5v-4h5v-2L7 7zM4 20h16",
  planning: "M3 5h18v15H3zM3 9h18M8 5v15M3 14h18",
  website: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z",
  partners: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c.5-3 3-5 6-5s5.5 2 6 5M14.5 15.2c.5-.1 1-.2 1.5-.2 3 0 5.5 2 6 5",
  meetings: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h3v3H8z",
  competitors: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  marketing: "M3 10v4h3l7 5V5L6 10zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12",
  site: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M15 3l2 2",
  more: "M5 12h.01M12 12h.01M19 12h.01"
};
export const Icon = ({ name }) => <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

function navItems() {
  const m = isManager(), a = isAdmin();
  return [
    ["", "Home", "home", true], ["enquiries", "Enquiries", "enquiries", m], ["marketing", "Marketing", "marketing", m], ["meetings", "Meetings", "meetings", true], ["clients", "Clients", "clients", m], ["quotations", "Quotations", "quotations", m],
    ["projects", "Projects", "projects", true], ["drawings", "Drawings", "drawings", true], ["site-visits", "Site visits", "site", true], ["calculations", "Calculations", "calcs", true], ["approvals", "Approvals", "approvals", true], ["tasks", "Tasks", "tasks", true],
    ["planning", "Team planning", "planning", true], ["timeline", "Timeline", "timeline", true], ["time", "Timesheet", "time", true],
    ["invoices", "Invoices", "invoices", m], ["finance", "Finance", "finance", m], ["partners", "Consultants", "partners", m], ["website", "Website", "website", m], ["expenses", "Expenses", "expenses", true],
    ["leave", "Leave", "leave", true], ["team", "Team", "team", true], ["reports", "Reports", "reports", m], ["settings", "Settings", "settings", a]
  ].filter(x => x[3]);
}

/** the IMI DESIGN wordmark: first word in ink, the rest in brand red (same as imidesign.in) */
export function Wordmark({ name }) {
  const w = String(name || "IMI Design").trim().toUpperCase().split(/\s+/);
  return <span class="wordmark">{w[0]}{w.length > 1 && <>{" "}<b>{w.slice(1).join(" ")}</b></>}</span>;
}
function Brand({ s, short }) {
  return (
    <a class="brand" href="#/" aria-label={(s.name || "IMI Design") + " home"}>
      {s.logo ? <img src={s.logo} alt={s.name || "IMI Design"} class="brand-logo" /> : short ? <Wordmark name={s.name} /> : <span class="brand-t"><Wordmark name={s.name} /><small>Workspace</small></span>}
    </a>
  );
}

function Shell() {
  const st = useStore();
  useAlertPopups();
  const [more, setMore] = useState(false);
  const s = settingsOf(st.data);
  const cur = st.route.parts[0] || "";
  const items = navItems();
  const mobileMain = isManager() ? ["", "projects", "tasks", "invoices"] : ["", "projects", "tasks", "time"];
  return (
    <div class="shell">
      <aside class="side">
        <div class="side-top"><Brand s={s} /><Bell /></div>
        <nav class="side-nav" aria-label="Main">
          {items.map(([k, l, ic]) => <a href={"#/" + k} class={cx("nav-a", cur === k && "on")} aria-current={cur === k ? "page" : undefined}><Icon name={ic} />{l}</a>)}
        </nav>
        <UserBox />
      </aside>
      <div class="main-col">
        <header class="topbar"><Brand s={s} short /><Bell /></header>
        {api.mode === "demo" && <DemoBar />}
        <main class="content" id="main"><Route /></main>
      </div>
      <nav class="bottom-nav" aria-label="Main">
        {mobileMain.map(k => { const it = items.find(i => i[0] === k); return it && <a href={"#/" + k} class={cx(cur === k && "on")} aria-current={cur === k ? "page" : undefined}><Icon name={it[2]} /><span>{it[1]}</span></a>; })}
        <button type="button" class={cx(!mobileMain.includes(cur) && "on")} onClick={() => setMore(true)}><Icon name="more" /><span>More</span></button>
      </nav>
      {more && (
        <Modal title="Menu" onClose={() => setMore(false)} size="narrow">
          <div class="more-grid">{items.filter(i => !mobileMain.includes(i[0])).map(([k, l, ic]) => <a href={"#/" + k} class={cx("more-a", cur === k && "on")} onClick={() => setMore(false)}><Icon name={ic} />{l}</a>)}</div>
          <UserBox />
        </Modal>
      )}
      <Toast />
    </div>
  );
}

function PortalShell() {
  const st = useStore();
  const s = settingsOf(st.data);
  return (
    <div class="portal">
      <header class="portal-top"><div class="portal-in"><Brand s={s} short /><div class="row"><span class="small muted portal-user">{st.contact?.name}</span><InstallButton />{api.mode !== "demo" && <Button size="small" kind="ghost" onClick={() => api.signOut()}>Sign out</Button>}</div></div></header>
      {api.mode === "demo" && <DemoBar />}
      <main class="content portal-in" id="main"><PortalRoute /></main>
      <Toast />
    </div>
  );
}
function Toast() { const st = useStore(); return st.toast ? <div class={cx("toast", st.toast.bad && "bad")} role="status">{st.toast.msg}</div> : null; }

function UserBox() {
  const st = useStore();
  return (
    <div class="userbox">
      <span><b>{st.me?.name}</b><small>{({ admin: "Admin", manager: "Manager", staff: "Team member" })[st.me?.role]}</small></span>
      <div class="row"><InstallButton />{api.mode !== "demo" && <Button kind="ghost" size="small" onClick={() => api.signOut()}>Sign out</Button>}</div>
    </div>
  );
}

function DemoBar() {
  const st = useStore();
  return (
    <div class="demobar">
      <span><b>Demo mode.</b> Sample data saved in this browser only. Emails aren't really sent.</span>
      <label class="row">View as
        <Select value={st.session?.user?.id} onValue={async v => { await api.switchUser(v); S.session = { user: { id: v } }; await loadData(); go("/"); }}
          options={[["demo-admin", "Meera (admin)"], ["demo-manager", "Rohan (manager)"], ["demo-staff", "Aisha (team member)"], ["demo-client", "Peter (client portal)"]]} />
      </label>
      <Button size="small" kind="ghost" onClick={async () => { await api.reset(); S.session = { user: { id: "demo-admin" } }; await loadData(); toast("Demo data reset"); go("/"); }}>Reset demo</Button>
    </div>
  );
}

const DENY = <div class="empty"><h3>This page is for managers</h3><p>Ask an admin if you need access.</p></div>;
function Route() {
  const { route } = useStore();
  const [a, b, c] = route.parts;
  const m = isManager();
  switch (a) {
    case undefined: return <Dashboard />;
    case "clients": return m ? (b ? <ClientDetail id={b} /> : <Clients />) : DENY;
    case "quotations": return m ? (b ? <QuotationDoc id={b} /> : <Quotations />) : DENY;
    case "projects": return b ? <ProjectDetail key={b} id={b} /> : <Projects />;
    case "drawings": return <Drawings />;
    case "site-visits": return <SiteVisits />;
    case "calculations": return <Calculations />;
    case "calc": return <CalcSheet key={b} id={b} />;
    case "boq": return m ? <BoqPage key={b} id={b} /> : DENY;
    case "epc": return m ? <EpcEditor key={b} id={b} /> : DENY;
    case "form1": return <Form1Page key={b} id={b} />;
    case "enquiries": return m ? <Enquiries /> : DENY;
    case "marketing": return m ? <Marketing /> : DENY;
    case "meetings": return <Meetings />;
    case "approvals": return <Approvals />;
    case "planning": return <Planning />;
    case "partners": return m ? <Partners /> : DENY;
    case "website": return m ? <Website /> : DENY;
    case "tasks": return <Tasks />;
    case "timeline": return <Timeline />;
    case "time": return <Time />;
    case "invoices": return m ? (b ? <InvoiceDoc id={b} /> : <Invoices />) : DENY;
    case "finance": return m ? <Finance /> : DENY;
    case "expenses": return <Expenses />;
    case "leave": return <Leave />;
    case "team": return <Team />;
    case "reports": return m ? <Reports /> : DENY;
    case "settings": return isAdmin() ? <Settings /> : DENY;
    case "doc": return <DocRoute kind={b} id={c} />;
    default: return <div class="empty"><h3>Page not found</h3><a class="btn" href="#/">Go home</a></div>;
  }
}
function DocRoute({ kind, id }) {
  if (kind === "transmittal") return <TransmittalDoc id={id} />;
  if (kind === "visit") return <VisitDoc id={id} />;
  if (kind === "certificate") return <CertificateDoc id={id} />;
  if (kind === "bill") return <BillDoc id={id} />;
  return <div class="empty"><h3>Page not found</h3></div>;
}
function PortalRoute() {
  const { route } = useStore();
  const [a, b, c] = route.parts;
  switch (a) {
    case undefined: return <PortalHome />;
    case "p": return <PortalProject key={b} id={b} />;
    case "invoices": return b ? <InvoiceDoc id={b} /> : <PortalHome />;
    case "quotations": return b ? <QuotationDoc id={b} /> : <PortalHome />;
    case "doc": return <DocRoute kind={b} id={c} />;
    default: return <PortalHome />;
  }
}

/* ---------- sign in ---------- */
function Auth({ recovery }) {
  const [mode, setMode] = useState(recovery ? "newpass" : LINK_ERROR ? "reset" : "signin");
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [pw2, setPw2] = useState(""); const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(!recovery && LINK_ERROR ? { ok: false, t: LINK_ERROR } : null);
  const submit = async e => {
    e.preventDefault(); setMsg(null); setBusy(true);
    try {
      if (mode === "signin") await api.signIn(email, pw);
      else if (mode === "signup") { const r = await api.signUp(email, pw); if (r.needsConfirm) setMsg({ ok: true, t: "Check your email and open the confirmation link, then sign in." }); }
      else if (mode === "reset") { await api.resetPassword(email); setMsg({ ok: true, t: "If that email has an account, a reset link is on its way." }); }
      else if (mode === "newpass") {
        if (pw !== pw2) throw new Error("The two passwords don't match.");
        await api.updatePassword(pw); endRecovery();
        history.replaceState(null, "", location.pathname + "#/");
        toast("Password updated. You're signed in."); S.phase = "boot"; await loadData();
      }
    } catch (err) { setMsg({ ok: false, t: err.message }); }
    setBusy(false);
  };
  const titles = { signin: "Sign in", signup: "Create your account", reset: "Reset your password", newpass: "Set a new password" };
  return (
    <div class="auth">
      <div class="auth-brand"><Wordmark name="IMI Design" /><small>Projects, drawings and accounts</small></div>
      <form class="auth-card" onSubmit={submit}>
        <h1>{titles[mode]}</h1>
        {mode === "signup" && <p class="muted">Use the email IMI Design added for you. The very first account becomes the admin.</p>}
        {mode !== "newpass" && <Field label="Email" id="a-email"><Input id="a-email" type="email" autocomplete="email" required value={email} onValue={setEmail} /></Field>}
        {mode === "newpass" && <p class="muted">Signed in from the reset link as <b>{S.session?.user?.email}</b>. Enter your new password to continue.</p>}
        {mode !== "reset" && <Field label={mode === "newpass" ? "New password" : "Password"} id="a-pw"><Input id="a-pw" type="password" minLength={6} required autocomplete={mode === "signin" ? "current-password" : "new-password"} value={pw} onValue={setPw} /></Field>}
        {mode === "newpass" && <Field label="Confirm new password" id="a-pw2"><Input id="a-pw2" type="password" minLength={6} required autocomplete="new-password" value={pw2} onValue={setPw2} /></Field>}
        {msg && <p class={msg.ok ? "ok-msg" : "field-err"}>{msg.t}</p>}
        <Button kind="primary" type="submit" disabled={busy}>{busy ? "Please wait…" : titles[mode]}</Button>
        <div class="auth-links">
          {mode === "newpass" && <button type="button" class="link" onClick={async () => { endRecovery(); await api.signOut(); }}>Cancel and sign out</button>}
          {mode !== "signin" && mode !== "newpass" && <button type="button" class="link" onClick={() => setMode("signin")}>Back to sign in</button>}
          {mode === "signin" && <button type="button" class="link" onClick={() => setMode("signup")}>Create an account</button>}
          {mode === "signin" && <button type="button" class="link" onClick={() => setMode("reset")}>Forgot password?</button>}
        </div>
      </form>
      <p class="auth-foot"><a href="https://imidesign.in">imidesign.in</a></p>
    </div>
  );
}

function NoMember() {
  const st = useStore();
  return (
    <div class="auth"><div class="auth-brand"><Wordmark name="IMI Design" /></div><div class="auth-card">
      <h1>Almost there</h1>
      <p>You're signed in as <b>{st.session?.user?.email}</b>, but this email hasn't been given access yet. If you're on the team, ask your admin to add you on the Team page. If you're a client, ask IMI Design to invite you to the portal.</p>
      <div class="row"><Button kind="primary" onClick={() => loadData()}>Check again</Button><Button onClick={() => api.signOut()}>Sign out</Button></div>
    </div></div>
  );
}

function App() {
  const st = useStore();
  const pm = location.hash.match(/^#\/partner\/([A-Za-z0-9_-]+)/);
  if (pm) return <PartnerPage token={pm[1]} />;   // a partner's private project page: no login
  if (st.phase === "boot") return <div class="boot"><Wordmark name="IMI Design" /><p>Loading…</p></div>;
  if (st.phase === "auth") return <Auth />;
  if (st.phase === "recovery") return <Auth recovery />;
  if (st.phase === "nomember") return <NoMember />;
  if (st.phase === "portal") return <PortalShell />;
  return <Shell />;
}

render(<App />, document.getElementById("root"));
boot();
registerServiceWorker();
