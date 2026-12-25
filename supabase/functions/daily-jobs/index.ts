// IMI Design app · daily-jobs
// Runs once a day (see supabase/cron.sql). It:
//   • emails payment reminders before, on and after each invoice's due date (once per stage)
//   • on the chosen weekday, emails team members whose last week's timesheet is short
//   • raises in-app alerts for approval and enquiry follow-ups due today
//   • asks clients of completed projects for a Google review, with one reminder a week later
// Secrets: RESEND_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO (same as send-email) and CRON_SECRET.
// In the function's settings, turn "Verify JWT" off: it checks CRON_SECRET itself.
// Add ?dry=1 to see what would be sent without sending anything.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b, null, 1), { status, headers: { "Content-Type": "application/json" } });
const num = (v: unknown) => { const n = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const fill = (t: string, v: Record<string, string>) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
const isoIST = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const days = (a: string, b: string) => Math.round((parse(b) - parse(a)) / 864e5);
const addDays = (s: string, n: number) => new Date(parse(s) + n * 864e5).toISOString().slice(0, 10);
const weekday = (s: string) => new Date(parse(s)).getUTCDay(); // 0 Sunday … 6 Saturday
const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const DEFAULTS = { reminders: true, before_days: 3, on_due: true, after_days: [7, 14, 30], timesheet_nudge: true, nudge_day: 1, followups: true, reviews: true, review_delay_days: 1, review_reminder_days: 7 };
const REVIEW_TPL = {
  review: { subject: "Would you review {firm} on Google?", body: "Dear {client},\n\nThank you for working with us on {project}. If you were happy with our work, a short Google review would help other people in Goa find us. It only takes a minute.\n\nIf anything could have been better, please reply to this email and tell us directly.\n\nRegards,\n{firm}" },
  review_reminder: { subject: "A quick reminder: your review of {firm}", body: "Dear {client},\n\nA gentle reminder in case our last email got buried. If you have a minute, a Google review of our work on {project} would mean a lot to a young practice like ours.\n\nThank you,\n{firm}" }
};

function totals(inv: any, s: any) {
  let sub = 0, taxable = 0;
  for (const l of inv.lines || []) { const a = r2(num(l.amount)); sub += a; if (l.taxable !== false) taxable += a; }
  const rate = num(inv.tax_rate), gst = (inv.tax_mode || "gst") === "gst";
  const fs = s.state_code || String(s.gstin || "").slice(0, 2), pos = inv.place_of_supply || fs;
  let tax = gst ? (pos === fs || !fs ? r2(taxable * rate / 200) * 2 : r2(taxable * rate / 100)) : r2(taxable * rate / 100);
  const raw = r2(sub + tax);
  return s.round_off === false ? raw : Math.round(raw);
}

function html(s: any, body: string, rows: [string, string][], button?: [string, string]) {
  // IMI Design branded email (same design as emails sent from the app)
  const paras = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const table = rows.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 20px;font-size:14px;border-top:2px solid #0e1a2b">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;color:#5a6472;border-bottom:1px solid #e2e6eb">${esc(k)}</td><td style="padding:9px 0;text-align:right;font-weight:700;color:#0e1a2b;border-bottom:1px solid #e2e6eb">${esc(v)}</td></tr>`).join("")}</table>` : "";
  const btn = button ? `<p style="margin:6px 0 24px"><a href="${esc(button[1])}" style="display:inline-block;background:#d71920;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:8px;font-weight:700;font-size:15px">${esc(button[0])}</a></p>` : "";
  const bank = s.bank_account ? `<p style="margin:4px 0 14px;padding:12px 14px;background:#f3f5f8;border-radius:8px;font-size:12.5px;color:#5a6472">Bank: ${esc(s.bank_account_name || s.legal_name || s.name)} · ${esc(s.bank_name)} · A/c ${esc(s.bank_account)} · IFSC ${esc(s.bank_ifsc)}${s.upi_id ? ` · UPI ${esc(s.upi_id)}` : ""}</p>` : "";
  return brandEmail(s, paras + table + btn + bank);
}

/** IMI Design branded email: navy header with the wordmark, white body, red button, firm footer */
function brandEmail(s: any, inner: string) {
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


Deno.serve(async (req) => {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const given = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "") || req.headers.get("x-cron-secret") || "";
  if (!cronSecret || given !== cronSecret) return json({ error: "Not allowed." }, 401);
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy key */ }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const resendKey = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM"), replyTo = Deno.env.get("EMAIL_REPLY_TO") || undefined;

  const { data: st } = await db.from("settings").select("data").eq("id", 1).maybeSingle();
  const s: any = st?.data || {};
  const auto = { ...DEFAULTS, ...(s.automation || {}) };
  const link = String(s.app_url || "https://app.imidesign.in").replace(/\/+$/, "");
  const today = isoIST();
  const out: any = { date: today, dry, reminders: [], nudges: [], followups: [], reviews: [], errors: [] };

  // claim a send so it never happens twice; returns false if already done
  const claim = async (ref: string, stage: string) => {
    if (dry) { const { data } = await db.from("reminders_sent").select("ref").eq("ref", ref).eq("stage", stage).maybeSingle(); return !data; }
    const { error } = await db.from("reminders_sent").insert({ ref, stage });
    return !error;
  };
  const unclaim = (ref: string, stage: string) => db.from("reminders_sent").delete().eq("ref", ref).eq("stage", stage);
  const send = async (to: string[], cc: string[], subject: string, body: string, kind: string, ref_id: string | null) => {
    if (dry) return true;
    if (!resendKey || !from) throw new Error("RESEND_API_KEY and EMAIL_FROM secrets are missing");
    const res = await fetch(Deno.env.get("RESEND_API_URL") || "https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, cc: cc.length ? cc : undefined, reply_to: replyTo, subject, html: body })
    });
    const j = await res.json().catch(() => ({}));
    await db.from("email_log").insert({ to_addr: [...to, ...cc].join(", "), subject, kind, ref_id, status: res.ok ? "sent" : "failed", error: res.ok ? null : JSON.stringify(j).slice(0, 500) });
    return res.ok;
  };

  // ---------- payment reminders ----------
  if (auto.reminders) {
    const { data: invs } = await db.from("invoices").select("*").eq("status", "issued");
    const { data: pays } = await db.from("payments").select("invoice_id, amount, tds");
    const { data: clients } = await db.from("clients").select("id, name, contact_person, email");
    const { data: contacts } = await db.from("client_contacts").select("client_id, email, is_billing");
    const { data: projects } = await db.from("projects").select("id, name");
    const after = [...(auto.after_days || [])].map(Number).filter((n) => n > 0).sort((a, b) => a - b);
    const tpl = s.email_templates?.auto_reminder || { subject: "Reminder: invoice {number} is due", body: "Dear {client},\n\nThis is a friendly reminder that invoice {number} for {project} has {balance} outstanding, due on {due}.\n\nIf you've already paid, thank you, and please share the payment reference so we can update our records.\n\nRegards,\n{firm}" };
    const tplBefore = s.email_templates?.reminder_before || { subject: "Invoice {number} is due on {due}", body: "Dear {client},\n\nA quick note that invoice {number} for {project}, {balance}, is due on {due}.\n\nThank you,\n{firm}" };
    for (const v of invs || []) {
      if (v.status !== "issued" || v.reminders_paused || !v.due_date) continue;
      const total = totals(v, s);
      const settled = (pays || []).filter((p: any) => p.invoice_id === v.id).reduce((a: number, p: any) => a + num(p.amount) + num(p.tds), 0);
      const balance = r2(total - settled);
      if (balance <= 0.5) continue;
      const until = days(today, v.due_date); // positive: days left; negative: days overdue
      let stage = "";
      if (until > 0 && until <= num(auto.before_days)) stage = "before";
      else if (until === 0 && auto.on_due) stage = "due";
      else if (until < 0) { const late = -until; const hit = after.filter((d) => late >= d).pop(); if (hit) stage = "after" + hit; }
      if (!stage) continue;
      const c = (clients || []).find((x: any) => x.id === v.client_id);
      const emails = [...new Set([c?.email, ...(contacts || []).filter((k: any) => k.client_id === v.client_id && k.is_billing).map((k: any) => k.email)].filter(Boolean).map((e: string) => e.trim().toLowerCase()))];
      if (!emails.length) { out.errors.push(`${v.number}: client has no email`); continue; }
      if (!(await claim(v.id, stage))) continue;
      const vars = { client: c?.contact_person || c?.name || "Sir/Madam", number: v.number, project: (projects || []).find((p: any) => p.id === v.project_id)?.name || "our services",
        balance: inr(balance), amount: inr(total), due: new Date(parse(v.due_date)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), firm: s.legal_name || s.name || "", link };
      const t = stage === "before" ? tplBefore : tpl;
      try {
        const ok = await send([emails[0]], emails.slice(1), fill(t.subject, vars), html(s, fill(t.body, vars), [["Invoice", v.number], ["Balance due", inr(balance)], ["Due date", vars.due]], link ? ["View invoice", `${link}/#/invoices/${v.id}`] : undefined), "reminder", v.id);
        if (!ok) { await unclaim(v.id, stage); out.errors.push(`${v.number}: email service rejected it`); continue; }
        out.reminders.push({ invoice: v.number, stage, to: emails[0], balance });
      } catch (e) { await unclaim(v.id, stage); out.errors.push(`${v.number}: ${(e as Error).message}`); }
    }
  }

  // ---------- timesheet nudges ----------
  if (auto.timesheet_nudge && weekday(today) === Number(auto.nudge_day)) {
    const mon = addDays(today, -((weekday(today) + 6) % 7) - 7), fri = addDays(mon, 4), sun = addDays(mon, 6);
    const { data: members } = await db.from("members").select("id, name, email, capacity, active").eq("active", true);
    const { data: entries } = await db.from("time_entries").select("member_id, hours, work_date").gte("work_date", mon).lte("work_date", sun);
    const { data: hols } = await db.from("holidays").select("holiday_date").gte("holiday_date", mon).lte("holiday_date", fri);
    const { data: leaves } = await db.from("leaves").select("member_id, start_date, end_date, half_day, status").eq("status", "approved").lte("start_date", fri).gte("end_date", mon);
    const holidays = new Set((hols || []).map((h: any) => h.holiday_date));
    for (const m of members || []) {
      let avail = 0;
      for (let i = 0; i < 5; i++) {
        const d = addDays(mon, i);
        if (holidays.has(d)) continue;
        const lv = (leaves || []).find((l: any) => l.member_id === m.id && l.start_date <= d && l.end_date >= d);
        avail += (num(m.capacity) || 40) / 5 * (lv ? (lv.half_day ? 0.5 : 0) : 1);
      }
      const logged = (entries || []).filter((e: any) => e.member_id === m.id && e.work_date >= mon && e.work_date <= sun).reduce((a: number, e: any) => a + num(e.hours), 0);
      if (avail <= 0 || logged >= avail * 0.8 || !m.email) continue;
      const ref = `ts:${m.id}:${mon}`;
      if (!(await claim(ref, "nudge"))) continue;
      const weekLabel = new Date(parse(mon)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
      const body = `Hi ${String(m.name).split(" ")[0]},\n\nYour timesheet for the week of ${weekLabel} shows ${r2(logged)} of about ${r2(avail)} hours. Could you fill in the rest today? It keeps project fees and invoices accurate.\n\nThank you.`;
      try {
        const ok = await send([m.email], [], `Timesheet for the week of ${weekLabel}`, html(s, body, [], link ? ["Open my timesheet", `${link}/#/time?week=${mon}`] : undefined), "timesheet", null);
        if (!ok) { await unclaim(ref, "nudge"); continue; }
        if (!dry) await db.from("notifications").insert({ member_id: m.id, kind: "timesheet", text: `Your timesheet for the week of ${weekLabel} has ${r2(logged)} of ${r2(avail)} hours`, link: `#/time?week=${mon}` });
        out.nudges.push({ member: m.name, logged: r2(logged), avail: r2(avail) });
      } catch (e) { await unclaim(ref, "nudge"); out.errors.push(`${m.name}: ${(e as Error).message}`); }
    }
  }

  // ---------- follow-ups due today (in-app alerts) ----------
  if (auto.followups) {
    const { data: mgrs } = await db.from("members").select("id").eq("active", true).in("role", ["admin", "manager"]);
    const managerIds = (mgrs || []).map((m: any) => m.id);
    const { data: apps } = await db.from("approvals").select("id, project_id, authority, application, next_follow_up, status").eq("next_follow_up", today);
    const { data: projs } = await db.from("projects").select("id, name, manager_id");
    for (const a of apps || []) {
      if (a.next_follow_up !== today || ["approved", "rejected"].includes(a.status)) continue;
      if (!(await claim(`fu:approval:${a.id}`, today))) continue;
      const p = (projs || []).find((x: any) => x.id === a.project_id);
      const ids = [...new Set([...managerIds, p?.manager_id].filter(Boolean))];
      if (!dry) await db.from("notifications").insert(ids.map((id) => ({ member_id: id, kind: "approval", text: `Follow up today: ${a.application} with ${a.authority} (${p?.name || "project"})`, link: `#/projects/${a.project_id}?tab=approvals` })));
      out.followups.push({ approval: a.application, project: p?.name });
    }
    const { data: enqs } = await db.from("enquiries").select("id, name, next_follow_up, status, assigned_to").eq("next_follow_up", today);
    for (const e of enqs || []) {
      if (e.next_follow_up !== today || ["won", "lost"].includes(e.status)) continue;
      if (!(await claim(`fu:enquiry:${e.id}`, today))) continue;
      const ids = e.assigned_to ? [e.assigned_to] : managerIds;
      if (!dry) await db.from("notifications").insert(ids.map((id: string) => ({ member_id: id, kind: "enquiry", text: `Follow up today with ${e.name} (enquiry)`, link: "#/enquiries" })));
      out.followups.push({ enquiry: e.name });
    }
  }
  // ---------- Google review requests for completed projects ----------
  const reviewUrl = String(s.review_url || "").trim();
  if (auto.reviews && !reviewUrl) out.errors.push("reviews: add your Google review link in Settings → Reminders & alerts");
  if (auto.reviews && reviewUrl) {
    const { data: done } = await db.from("projects").select("id, name, client_id, completed_at, review_status, review_sent_at").eq("status", "complete").or("review_status.is.null,review_status.eq.sent");
    const { data: clients } = await db.from("clients").select("id, name, contact_person, email");
    const { data: contacts } = await db.from("client_contacts").select("client_id, name, email");
    const now = Date.now();
    for (const p of done || []) {
      let stage = "";
      if (!p.review_status && p.completed_at && now - new Date(p.completed_at).getTime() >= num(auto.review_delay_days) * 864e5) stage = "ask";
      else if (p.review_status === "sent" && p.review_sent_at && num(auto.review_reminder_days) > 0 && now - new Date(p.review_sent_at).getTime() >= num(auto.review_reminder_days) * 864e5) stage = "remind";
      if (!stage) continue;
      const c = (clients || []).find((x: any) => x.id === p.client_id);
      const prim = (contacts || []).find((k: any) => k.client_id === p.client_id && k.email);
      const email = String(c?.email || prim?.email || "").trim().toLowerCase();
      if (!email) { out.errors.push(`review ${p.name}: client has no email`); continue; }
      if (!(await claim("review:" + p.id, stage))) continue;
      const vars = { client: c?.contact_person || prim?.name || c?.name || "Sir/Madam", project: p.name, firm: s.name || "IMI Design" };
      const t = { ...REVIEW_TPL[stage === "ask" ? "review" : "review_reminder"], ...(s.email_templates?.[stage === "ask" ? "review" : "review_reminder"] || {}) };
      try {
        const ok = await send([email], [], fill(t.subject, vars), html(s, fill(t.body, vars), [], ["Write a Google review", reviewUrl]), "review", p.id);
        if (!ok) { await unclaim("review:" + p.id, stage); out.errors.push(`review ${p.name}: email service rejected it`); continue; }
        if (!dry) await db.from("projects").update(stage === "ask" ? { review_status: "sent", review_sent_at: new Date().toISOString() } : { review_status: "reminded", review_reminded_at: new Date().toISOString() }).eq("id", p.id);
        out.reviews.push({ project: p.name, stage, to: email });
      } catch (e) { await unclaim("review:" + p.id, stage); out.errors.push(`review ${p.name}: ${(e as Error).message}`); }
    }
  }

  // ---------- scheduled blog posts: publish the website when one becomes due ----------
  out.blog = null;
  try {
    const { data: last } = await db.from("site_publishes").select("at").eq("status", "published").order("at", { ascending: false }).limit(1).maybeSingle();
    const { data: due } = await db.from("blog_posts").select("slug").eq("status", "published").lte("publish_at", new Date().toISOString()).gt("publish_at", last?.at || "1970-01-01T00:00:00Z");
    if (due && due.length) {
      out.blog = { due: due.map((d: any) => d.slug) };
      if (!dry) {
        const r = await fetch(url.replace(/\/+$/, "") + "/functions/v1/publish-site", { method: "POST", headers: { "x-cron-secret": cronSecret, "Content-Type": "application/json" }, body: "{}" });
        out.blog.result = await r.json().catch(() => ({ status: r.status }));
      }
    }
  } catch (e) { out.errors.push("blog: " + (e as Error).message); }
  return json(out);
});
