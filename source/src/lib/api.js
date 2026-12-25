// Data access. Uses Supabase when config.js has keys, otherwise the built-in demo store.
import { createClient } from "@supabase/supabase-js";
import { createDemoApi } from "./demo.js";

export const TABLES = ["settings", "members", "member_costs", "clients", "client_contacts", "quotations", "projects", "phases",
  "milestones", "tasks", "change_requests", "design_rounds", "files", "drawings", "drawing_revisions", "transmittals",
  "site_visits", "certificates", "invoices", "payments", "expenses", "time_entries", "leaves", "holidays", "activity", "email_log",
  "enquiries", "approvals", "partners", "project_partners", "partner_payments", "tenders", "contractor_bills", "drawing_comments",
  "allocations", "notifications", "reminders_sent", "blog_posts", "site_projects", "site_publishes", "meetings", "calendar_feeds", "calc_sheets", "leads"];

export function friendly(err) {
  const m = String(err?.message || err || "");
  if (/row-level security|permission denied|violates row|Not allowed/i.test(m)) return "You don't have permission to do that.";
  if (/Invalid login credentials/i.test(m)) return "Email or password is incorrect.";
  if (/Email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you.";
  if (/User already registered/i.test(m)) return "An account with this email already exists. Sign in instead.";
  if (/Password should be/i.test(m)) return "Use a password of at least 6 characters.";
  if (/relation "?(public\.)?leads"? does not exist|table .*leads/i.test(m)) return "Marketing isn't set up yet: run supabase/marketing.sql once in Supabase → SQL Editor.";
  if (/duplicate key/i.test(m)) return "That number or email is already used.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Can't reach the server. Check your internet connection.";
  if (/exceeded the maximum allowed size|Payload too large/i.test(m)) return "That file is too large (50 MB maximum).";
  return m || "Something went wrong.";
}

/* A password-reset link signs the user in as it opens. Note it before Supabase reads (and clears) the link,
   and keep the note for this tab until a new password is saved, so a reload can't skip the form. */
const RK = "imi-recovery";
const _url = location.hash + "&" + location.search;
export const LINK_ERROR = /error_code=otp_expired|error=access_denied/.test(_url)
  ? "This reset link has expired or was already used. Ask for a new one below." : null;
try { if (/type=recovery/.test(_url)) sessionStorage.setItem(RK, "1"); } catch {}
export const recovering = () => { try { return sessionStorage.getItem(RK) === "1"; } catch { return false; } };
export const endRecovery = () => { try { sessionStorage.removeItem(RK); } catch {} };

function createSupabaseApi(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const keyOf = t => (t === "member_costs" || t === "calendar_feeds" ? "member_id" : "id");
  const check = ({ data, error }) => { if (error) { const e = new Error(friendly(error)); e.raw = error; throw e; } return data; };
  async function fetchAll(table) {
    if (table === "settings") {
      const { data, error } = await sb.from("settings").select("data").eq("id", 1).maybeSingle();
      return error ? {} : (data?.data || {});
    }
    const out = []; const size = 1000;
    const order = table === "activity" || table === "email_log" ? "at" : table === "notifications" ? "created_at" : table === "reminders_sent" ? "sent_at" : table === "site_publishes" ? "at" : null;
    for (let from = 0; ; from += size) {
      let q = sb.from(table).select("*");
      if (order) q = q.order(order, { ascending: false }).limit(500);
      const { data, error } = order ? await q : await q.range(from, from + size - 1);
      if (error) return out;
      out.push(...data);
      if (order || data.length < size) break;
    }
    return out;
  }
  return {
    mode: "supabase",
    async getSession() { const { data } = await sb.auth.getSession(); return data.session ? { user: data.session.user } : null; },
    onAuth(cb) { const { data } = sb.auth.onAuthStateChange((event, session) => cb(event, session ? { user: session.user } : null)); return () => data.subscription.unsubscribe(); },
    async signIn(email, password) { check(await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })); },
    async signUp(email, password) {
      const r = check(await sb.auth.signUp({ email: email.trim().toLowerCase(), password, options: { emailRedirectTo: location.origin + location.pathname } }));
      return { needsConfirm: !r.session };
    },
    async resetPassword(email) { check(await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: location.origin + location.pathname })); },
    async updatePassword(password) { check(await sb.auth.updateUser({ password })); },
    async signOut() { await sb.auth.signOut(); },
    async loadAll() { return Object.fromEntries(await Promise.all(TABLES.map(async t => [t, await fetchAll(t)]))); },
    async loadTable(t) { return fetchAll(t); },
    subscribe(onChange) {
      const ch = sb.channel("pl-all");
      for (const t of TABLES) if (!["email_log", "reminders_sent"].includes(t)) ch.on("postgres_changes", { event: "*", schema: "public", table: t }, () => onChange(t));
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
    async insert(table, row) { return check(await sb.from(table).insert(row).select().single()); },
    async insertMany(table, rows) { if (!rows.length) return []; return check(await sb.from(table).insert(rows).select()); },
    async update(table, id, patch) { return check(await sb.from(table).update(patch).eq(keyOf(table), id).select().single()); },
    async updateMany(table, ids, patch) { if (!ids.length) return []; return check(await sb.from(table).update(patch).in("id", ids).select()); },
    async remove(table, id) { check(await sb.from(table).delete().eq(keyOf(table), id)); },
    async removeMany(table, ids) { if (!ids.length) return; check(await sb.from(table).delete().in(keyOf(table), ids)); },
    async saveSettings(data) { check(await sb.from("settings").upsert({ id: 1, data, updated_at: new Date().toISOString() })); },
    async setCost(member_id, cost_rate) { check(await sb.from("member_costs").upsert({ member_id, cost_rate })); },
    async rpc(fn, args) { return check(await sb.rpc(fn, args)); },
    async upload(path, file) { check(await sb.storage.from("files").upload(path, file, { upsert: false, contentType: file.type || undefined })); },
    async fileUrl(path, download) {
      const { data, error } = await sb.storage.from("files").createSignedUrl(path, 300, download ? { download } : undefined);
      if (error) throw new Error(friendly(error)); return data.signedUrl;
    },
    async removeFile(path) { check(await sb.storage.from("files").remove([path])); },
    /** website images: public bucket, returns the public address */
    async uploadSite(path, file) {
      check(await sb.storage.from("site-media").upload(path, file, { upsert: false, contentType: file.type || undefined, cacheControl: "31536000" }));
      return sb.storage.from("site-media").getPublicUrl(path).data.publicUrl;
    },
    async publishSite(opts = {}) {
      const { data, error } = await sb.functions.invoke("publish-site" + (opts.dry ? "?dry=1" : ""), { body: {} });
      if (error) {
        let msg = error.message;
        try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch {}
        if (/Failed to send a request|not found|404/i.test(msg)) msg = "The website publishing function isn't set up yet. See the setup guide, step 3c.";
        throw new Error(msg);
      }
      return data;
    },
    async sendEmail(payload) {
      const { data, error } = await sb.functions.invoke("send-email", { body: payload });
      if (error) {
        let msg = error.message;
        try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch {}
        if (/Failed to send a request|not found|404/i.test(msg)) msg = "The email function isn't set up yet. See the setup guide, step 4.";
        throw new Error(msg);
      }
      return data;
    }
  };
}

export function createApi() {
  const cfg = window.PL_CONFIG || {};
  const forceDemo = /[?&]demo\b/.test(location.search) || cfg.demo === true;
  const key = cfg.supabaseKey || cfg.supabaseAnonKey; // publishable key (sb_publishable_…) or the legacy anon key
  if (!forceDemo && cfg.supabaseUrl && key && !/YOUR-/.test(cfg.supabaseUrl + key)) return createSupabaseApi(cfg.supabaseUrl, key);
  return createDemoApi();
}
