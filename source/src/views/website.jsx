// Website → Blog: write articles for imidesign.in, check their SEO, and publish the website.
import { useState, useRef, useMemo } from "preact/hooks";
import { useStore, db, api, S, go, toast, isAdmin } from "../lib/store.js";
import { fmtDate, fmtDateShort, uid, todayIso } from "../lib/format.js";
import { mdToHtml, slugify, seoChecks, seoScore, SITE, SITE_PAGES, SERVICE_PATHS, CATEGORIES, wordCount } from "../lib/seo.js";
import { Button, Field, Input, Select, Textarea, Modal, PageHead, Panel, Table, Chip, ConfirmButton, Check, Stat, Seg, Empty, Tabs, cx } from "../components/ui.jsx";
import { compressImage } from "./site.jsx";
import { timeAgo } from "../components/bell.jsx";

const now = () => new Date();
export const postState = p => p.status !== "published" ? "draft" : new Date(p.publish_at) > now() ? "scheduled" : "live";
const STATE = { draft: ["Draft", ""], scheduled: ["Scheduled", "accent"], live: ["Published", "good"] };
const coverSrc = u => (!u ? "" : u.startsWith("/") ? SITE + u : u);
const localInput = iso => { const d = new Date(iso || Date.now()); const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 16); };

export function Website() {
  const { route } = useStore();
  const [, sub, id] = route.parts;
  if (sub === "post") return <PostEditor key={id} id={id} />;
  if (sub === "project") return <ProjectEditor key={id} id={id} />;
  return <BlogHome />;
}

function BlogHome() {
  const { data, route } = useStore();
  const [tab, setTab] = useState(route.query.get("tab") || "articles");
  const [f, setF] = useState("all");
  const [busy, setBusy] = useState(false);
  const posts = data.blog_posts.slice().sort((a, b) => String(b.publish_at).localeCompare(String(a.publish_at)));
  const list = posts.filter(p => f === "all" || postState(p) === f);
  const last = data.site_publishes.slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
  const projs = data.site_projects || [];
  const changed = (last ? posts.filter(p => p.status === "published" && new Date(p.updated_at || p.publish_at) > new Date(last.at)).length : posts.filter(p => p.status === "published").length)
    + (last ? projs.filter(p => new Date(p.updated_at || 0) > new Date(last.at)).length : 0);
  const publish = async () => {
    setBusy(true);
    try { const r = await api.publishSite(); toast(r.message || "Website published"); }
    catch (e) { toast(e.message, true); }
    await db.batch(async () => true);
    setBusy(false);
  };
  return (
    <>
      <PageHead title="Website" sub={<>Articles for the <a href={SITE + "/blog/"} target="_blank" rel="noopener">blog</a> and case studies for the <a href={SITE + "/projects/"} target="_blank" rel="noopener">Projects page</a> on imidesign.in. Write, check the SEO, then publish.</>}
        actions={<><Button onClick={() => go(tab === "projects" ? "/website/project/new" : "/website/post/new")} kind="primary">{tab === "projects" ? "New project" : "New article"}</Button><Button disabled={busy} onClick={publish}>{busy ? "Publishing…" : "Publish website"}</Button></>} />
      <div class="stats">
        <Stat label="Published" value={posts.filter(p => postState(p) === "live").length} sub="Articles on the website" />
        <Stat label="Scheduled" value={posts.filter(p => postState(p) === "scheduled").length} sub="Go live on their date" />
        <Stat label="Drafts" value={posts.filter(p => p.status !== "published").length} sub="Not on the website" />
        <Stat label="Last published" value={last ? timeAgo(last.at) : "Never"} tone={changed ? "neg" : ""} sub={changed ? `${changed} change${changed > 1 ? "s" : ""} not yet published` : "Website is up to date"} />
      </div>
      <Tabs label="Website sections" value={tab} onChange={setTab} tabs={[["articles", "Articles", posts.length], ["projects", "Projects", (data.site_projects || []).length], ["publishing", "Publishing history"]]} />
      {tab === "projects" && <ProjectList />}
      {tab === "articles" && <>
        <div class="toolbar"><Seg label="Show" value={f} onChange={setF} options={[["all", "All"], ["live", "Published"], ["scheduled", "Scheduled"], ["draft", "Drafts"]]} /></div>
        <Panel flush>
          {list.length ? <Table>
            <thead><tr><th>Article</th><th>Category</th><th>Status</th><th>Date</th><th class="num">SEO</th></tr></thead>
            <tbody>{list.map(p => { const st = postState(p), sc = seoScore(p); return (
              <tr class="click" onClick={() => go("/website/post/" + p.id)}>
                <td><div class="bp-row">{p.cover_url ? <img class="bp-thumb" src={coverSrc(p.cover_url)} alt="" loading="lazy" onError={e => { e.currentTarget.style.visibility = "hidden"; }} /> : <span class="bp-thumb" />}<span><b>{p.title}</b><br /><small class="mono">/blog/{p.slug}/</small></span></div></td>
                <td><small>{p.category}</small></td>
                <td><Chip tone={STATE[st][1]}>{STATE[st][0]}</Chip></td>
                <td class="nowrap">{fmtDateShort(String(p.publish_at).slice(0, 10))}</td>
                <td class="num"><Chip tone={sc >= 85 ? "good" : sc >= 60 ? "warn" : "bad"} plain>{sc}</Chip></td>
              </tr>); })}</tbody>
          </Table> : <Empty title="No articles here">Write your first article with <b>New article</b>.</Empty>}
        </Panel>
      </>}
      {tab === "publishing" && <PublishHistory />}
    </>
  );
}

function PublishHistory() {
  const { data } = useStore();
  const rows = data.site_publishes.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 50);
  return (
    <Panel title="Publishing history" flush>
      <p class="note">Publishing rebuilds the blog pages, category pages, RSS feed, the Projects pages and their sitemaps on imidesign.in in your website's own design. The rest of the website is not touched. Scheduled articles are published automatically on the morning of their date.</p>
      {rows.length ? <Table><thead><tr><th>When</th><th>Result</th><th>By</th></tr></thead><tbody>
        {rows.map(r => <tr><td class="nowrap">{fmtDate(String(r.at).slice(0, 10))}<br /><small>{timeAgo(r.at)}</small></td><td><Chip tone={r.status === "published" ? "good" : r.status === "failed" ? "bad" : ""}>{r.status}</Chip><br /><small>{r.message}</small></td><td><small>{r.by_name}</small></td></tr>)}
      </tbody></Table> : <p class="note">Not published from here yet.</p>}
    </Panel>
  );
}

/* ---------------------------------------------------------------- editor */
function PostEditor({ id }) {
  const { data } = useStore();
  const existing = id !== "new" ? data.blog_posts.find(p => p.id === id) : null;
  const [f, setF] = useState(() => existing ? { ...existing, tags: (existing.tags || []).join(", "), services: [...(existing.services || [])],
    seo_title: existing.seo_title || "", excerpt: existing.excerpt || "", keywords: existing.keywords || "", author: existing.author || "", cover_url: existing.cover_url || "", cover_alt: existing.cover_alt || "", body_md: existing.body_md || "" } : {
    title: "", slug: "", seo_title: "", excerpt: "", keywords: "", category: CATEGORIES[0], tags: "", services: [], author: "IMI Design Engineering Team",
    cover_url: "", cover_alt: "", cover_w: null, cover_h: null, body_md: "", status: "draft", publish_at: new Date().toISOString() });
  const [slugTouched, setSlugTouched] = useState(!!existing);
  const [view, setView] = useState("write");
  const [modal, setModal] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ta = useRef();
  const html = useMemo(() => mdToHtml(f.body_md), [f.body_md]);
  if (id !== "new" && !existing) return <Empty title="Article not found" action={<a class="btn" href="#/website">All articles</a>} />;
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "title" && !slugTouched) n.slug = slugify(v); return n; });
  const post = { ...f, tags: f.tags.split(",").map(t => t.trim()).filter(Boolean) };
  const checks = seoChecks(post);
  const cats = [...new Set([...CATEGORIES, ...data.blog_posts.map(p => p.category)])];

  // toolbar: wrap the selection or add a line prefix
  const edit = fn => {
    const el = ta.current; if (!el) return;
    const s = el.selectionStart, e = el.selectionEnd, v = f.body_md;
    const { text, sel } = fn(v.slice(s, e));
    const next = v.slice(0, s) + text + v.slice(e);
    setF(o => ({ ...o, body_md: next }));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + (sel?.[0] ?? text.length), s + (sel?.[1] ?? text.length)); });
  };
  const wrap = (a, b, ph) => edit(t => ({ text: a + (t || ph) + b, sel: [a.length, a.length + (t || ph).length] }));
  const lines = (prefix, ph) => edit(t => {
    const pre = i => (typeof prefix === "function" ? prefix(i) : prefix);
    const body = (t || ph).split("\n").map((l, i) => pre(i) + l).join("\n"), lead = "\n";
    // with nothing selected, select just the placeholder so typing replaces it and keeps the "## " or "- "
    return { text: lead + body + "\n", sel: t ? [lead.length, lead.length + body.length] : [lead.length + pre(0).length, lead.length + body.length] };
  });
  const insert = text => edit(() => ({ text }));

  const save = async (mode) => {
    setErr("");
    if (!f.title.trim()) return setErr("Give the article a title.");
    const slug = slugify(f.slug || f.title);
    if (data.blog_posts.some(p => p.slug === slug && p.id !== existing?.id)) return setErr(`Another article already uses the address /blog/${slug}/. Change the web address.`);
    if (mode !== "draft" && !f.excerpt.trim()) return setErr("Write a meta description: it's the summary Google shows under the title.");
    if (mode !== "draft" && f.cover_url && !f.cover_alt.trim()) return setErr("Describe the cover image (alt text) before publishing.");
    const status = mode === "draft" ? "draft" : mode === "keep" ? f.status : "published";
    const row = { slug, title: f.title.trim(), seo_title: f.seo_title.trim() || null, excerpt: f.excerpt.trim(), keywords: f.keywords.trim() || null, category: f.category || CATEGORIES[0],
      tags: post.tags, services: f.services, author: f.author.trim() || null, cover_url: f.cover_url || null, cover_alt: f.cover_alt.trim() || null, cover_w: f.cover_w || null, cover_h: f.cover_h || null,
      body_md: f.body_md, body_html: html, status, publish_at: new Date(f.publish_at).toISOString(), updated_at: new Date().toISOString() };
    setBusy(true);
    const r = existing ? await db.update("blog_posts", existing.id, row, mode === "publish" ? null : "Article saved") : await db.insert("blog_posts", row, mode === "publish" ? null : "Article saved");
    if (r && mode === "publish") {
      try { const res = await api.publishSite(); toast(new Date(row.publish_at) > now() ? `Scheduled for ${fmtDate(row.publish_at.slice(0, 10))}. ${res.message || ""}` : (res.message || "Published")); }
      catch (e) { toast("Saved, but publishing failed: " + e.message, true); }
      await db.batch(async () => true);
    }
    setBusy(false);
    if (r && !existing) go("/website/post/" + r.id);
    if (r) setF(o => ({ ...o, status, slug }));
  };
  const coverUpload = async file => {
    try {
      const small = await compressImage(file, 1600, 0.85);
      const dims = await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res([null, null]); i.src = URL.createObjectURL(small); });
      const url = await api.uploadSite(`blog/${(f.slug || slugify(f.title) || "post")}-${uid().slice(0, 6)}.${small.type === "image/png" ? "png" : "jpg"}`, small);
      setF(o => ({ ...o, cover_url: url, cover_w: dims[0], cover_h: dims[1] }));
      toast("Cover image uploaded");
    } catch (e) { toast(e.message || "Upload failed", true); }
  };
  const st = existing ? postState({ ...existing }) : "draft";
  return (
    <>
      <a class="back" href="#/website">← All articles</a>
      <div class="page-head"><div class="ph-text"><h1>{existing ? "Edit article" : "New article"}</h1><p class="muted">{existing ? <>Status: <Chip tone={STATE[st][1]}>{STATE[st][0]}</Chip>{st === "live" && <> · <a href={`${SITE}/blog/${existing.slug}/`} target="_blank" rel="noopener">View on website</a></>}</> : "Write in plain text; use the toolbar for headings, links and images."}</p></div>
        <div class="row">{existing && <ConfirmButton kind="ghost danger" onConfirm={async () => { if (await db.remove("blog_posts", existing.id, "Article deleted")) { go("/website"); if (existing.status === "published") toast("Deleted. Publish the website to remove it from imidesign.in."); } }}>Delete</ConfirmButton>}
          <Button disabled={busy} onClick={() => save("draft")}>{f.status === "published" ? "Unpublish (draft)" : "Save draft"}</Button>
          <Button kind="primary" disabled={busy} onClick={() => save("publish")}>{busy ? "Publishing…" : new Date(f.publish_at) > now() ? "Schedule" : f.status === "published" ? "Update on website" : "Publish"}</Button></div></div>
      {err && <p class="field-err">{err}</p>}
      <div class="bp-edit">
        <div class="bp-main">
          <Field label="Title" id="bp-t"><Input id="bp-t" class="bp-title" value={f.title} onValue={v => set("title", v)} placeholder="e.g. How to choose an HVAC system for a Goa villa" /></Field>
          <Field label="Web address" id="bp-s" hint={`${SITE}/blog/${slugify(f.slug || f.title) || "…"}/`}><Input id="bp-s" class="mono" value={f.slug} onValue={v => { setSlugTouched(true); set("slug", v.toLowerCase().replace(/[^a-z0-9-]+/g, "-")); }} /></Field>
          <div class="md-bar" role="toolbar" aria-label="Formatting">
            <Seg label="Mode" value={view} onChange={setView} options={[["write", "Write"], ["preview", "Preview"]]} />
            {view === "write" && <>
              <button type="button" onClick={() => lines("## ", "Section heading")} title="Section heading">H2</button>
              <button type="button" onClick={() => lines("### ", "Sub-heading")} title="Sub-heading">H3</button>
              <button type="button" onClick={() => wrap("**", "**", "bold text")} title="Bold"><b>B</b></button>
              <button type="button" onClick={() => wrap("_", "_", "italic text")} title="Italic"><i>I</i></button>
              <button type="button" onClick={() => lines("- ", "List item")} title="Bullet list">• List</button>
              <button type="button" onClick={() => lines(i => `${i + 1}. `, "First step")} title="Numbered list">1. List</button>
              <button type="button" onClick={() => lines("> ", "Note or quote")} title="Note">Note</button>
              <button type="button" onClick={() => insert("\n| Column 1 | Column 2 |\n|---|---|\n| Value | Value |\n")} title="Table">Table</button>
              <button type="button" onClick={() => setModal("link")} title="Insert link">Link</button>
              <button type="button" onClick={() => setModal("image")} title="Insert image">Image</button>
            </>}
          </div>
          {view === "write"
            ? <textarea ref={ta} class="input md-area" aria-label="Article text" value={f.body_md} onInput={e => setF(o => ({ ...o, body_md: e.currentTarget.value }))}
                placeholder={"Start with a short introduction.\n\n## First section\n\nUse ## for section headings, - for bullet points, and the Link button to link to your service pages."} />
            : <article class="bp-preview" dangerouslySetInnerHTML={{ __html: html.replace(/src="\//g, `src="${SITE}/`) }} />}
          <p class="hint">{wordCount(html)} words · about {Math.max(1, Math.round(wordCount(html) / 200))} min read</p>
        </div>
        <aside class="bp-side">
          <Panel title="Publishing">
            <div class="fields one">
              <Field label="Publish date and time" id="bp-d" hint="A future date schedules the article."><Input id="bp-d" type="datetime-local" value={localInput(f.publish_at)} onValue={v => set("publish_at", v ? new Date(v).toISOString() : new Date().toISOString())} /></Field>
              <Field label="Category" id="bp-c"><Select id="bp-c" value={f.category} onValue={v => v === "__new" ? setModal("cat") : set("category", v)} options={[...cats, ["__new", "+ New category…"]]} /></Field>
              <Field label="Tags" id="bp-tg" hint="Separate with commas"><Input id="bp-tg" value={f.tags} onValue={v => set("tags", v)} placeholder="HVAC, Villas, Goa" /></Field>
              <Field label="Author" id="bp-a"><Input id="bp-a" value={f.author} onValue={v => set("author", v)} /></Field>
              <div class="field"><span class="label">Related services</span>{SERVICE_PATHS.map(([p, l]) => <Check id={"bp-sv-" + p} checked={f.services.includes(p)} onValue={v => set("services", v ? [...f.services, p] : f.services.filter(x => x !== p))}>{l}</Check>)}</div>
            </div>
          </Panel>
          <Panel title="Cover image">
            {f.cover_url ? <img class="bp-cover" src={coverSrc(f.cover_url)} alt={f.cover_alt || ""} onError={e => { e.currentTarget.style.opacity = .2; }} /> : <p class="muted small">Recommended 1200 × 630 px. It's also the picture shown when the article is shared on WhatsApp or LinkedIn.</p>}
            <div class="row"><label class="btn small" for="bp-cv">{f.cover_url ? "Replace" : "Upload image"}</label><input id="bp-cv" type="file" accept="image/*" class="visually-hidden" onChange={e => { const fl = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (fl) coverUpload(fl); }} />{f.cover_url && <Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, cover_url: "", cover_w: null, cover_h: null }))}>Remove</Button>}</div>
            <Field label="Alt text (describe the image)" id="bp-ca"><Textarea id="bp-ca" rows={2} value={f.cover_alt} onValue={v => set("cover_alt", v)} placeholder="e.g. Section through a ceiling showing ducts and sprinkler pipes" /></Field>
          </Panel>
          <Panel title="Search engines">
            <div class="fields one">
              <Field label={`SEO title (optional) · ${(f.seo_title || f.title).length}`} id="bp-st" hint="Shown in Google instead of the title. Keep under 60 characters."><Input id="bp-st" value={f.seo_title} onValue={v => set("seo_title", v)} placeholder={f.title} /></Field>
              <Field label={`Meta description · ${f.excerpt.length}/160`} id="bp-x" hint="The summary under the title in Google and on the blog page."><Textarea id="bp-x" rows={3} value={f.excerpt} onValue={v => set("excerpt", v)} /></Field>
              <Field label="Keywords" id="bp-k" hint="Main search phrase first, then a few related ones, separated by commas."><Input id="bp-k" value={f.keywords} onValue={v => set("keywords", v)} placeholder="MEP consultant Goa, HVAC design" /></Field>
            </div>
            <div class="serp" aria-label="Google preview"><span class="serp-url">imidesign.in › blog › {slugify(f.slug || f.title)}</span><span class="serp-t">{(() => { const t = f.seo_title || f.title || "Article title"; return t.length <= 47 ? `${t} | IMI Design` : t; })()}</span><span class="serp-d">{f.excerpt || "Your meta description appears here."}</span></div>
            <ul class="seo-checks">{checks.map(([ok, l, hint]) => <li class={ok ? "ok" : "no"}><span aria-hidden="true">{ok ? "✓" : "!"}</span><span><b>{l}</b>{!ok && <small>{hint}</small>}</span></li>)}</ul>
          </Panel>
        </aside>
      </div>
      {modal === "link" && <LinkModal posts={data.blog_posts.filter(p => p.id !== existing?.id)} onInsert={(t, u) => { wrap("[", `](${u})`, t); setModal(null); }} onClose={() => setModal(null)} />}
      {modal === "image" && <ImageModal slug={f.slug || slugify(f.title)} onInsert={(alt, url) => { insert(`\n![${alt}](${url})\n`); setModal(null); }} onClose={() => setModal(null)} />}
      {modal === "cat" && <CatModal onSave={c => { set("category", c); setModal(null); }} onClose={() => setModal(null)} />}
    </>
  );
}

function LinkModal({ posts, onInsert, onClose }) {
  const [target, setTarget] = useState(SITE_PAGES[0][0]);
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const options = [...SITE_PAGES.map(([p, l]) => [p, "Page: " + l]), ...posts.filter(p => p.status === "published").map(p => [`/blog/${p.slug}/`, "Article: " + p.title]), ["__ext", "Another website…"]];
  const go2 = () => { const u = target === "__ext" ? url.trim() : target; if (!u) return; onInsert(text.trim() || (options.find(o => o[0] === target)?.[1].replace(/^(Page|Article): /, "") || u), u); };
  return (
    <Modal title="Insert link" size="narrow" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={go2}>Insert</Button></div></>}>
      <p class="hint">Links to your own service pages and articles help both readers and Google. Aim for at least two per article.</p>
      <div class="fields one">
        <Field label="Link to" id="lk-t"><Select id="lk-t" value={target} onValue={setTarget} options={options} /></Field>
        {target === "__ext" && <Field label="Web address" id="lk-u"><Input id="lk-u" value={url} onValue={setUrl} placeholder="https://…" /></Field>}
        <Field label="Link text" id="lk-x" hint="Leave empty to use the page name, or select text before clicking Link."><Input id="lk-x" value={text} onValue={setText} placeholder="e.g. our MEP design service" /></Field>
      </div>
    </Modal>
  );
}
function ImageModal({ slug, onInsert, onClose }) {
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState("");
  const [busy, setBusy] = useState(false);
  const go2 = async () => {
    if (!file) return toast("Choose an image.", true);
    if (!alt.trim()) return toast("Describe the image first (alt text).", true);
    setBusy(true);
    try { const small = await compressImage(file, 1600, 0.85); const url = await api.uploadSite(`blog/${slug || "post"}-${uid().slice(0, 6)}.${small.type === "image/png" ? "png" : "jpg"}`, small); onInsert(alt.trim().replace(/[\[\]]/g, ""), url); }
    catch (e) { toast(e.message || "Upload failed", true); }
    setBusy(false);
  };
  return (
    <Modal title="Insert image" size="narrow" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={go2}>{busy ? "Uploading…" : "Insert"}</Button></div></>}>
      <div class="fields one">
        <div class="field"><span class="label">Image</span><div class="row"><label class="btn small" for="im-f">{file ? "Change" : "Choose image"}</label><input id="im-f" type="file" accept="image/*" class="visually-hidden" onChange={e => setFile(e.currentTarget.files?.[0] || null)} />{file && <span class="small">{file.name}</span>}</div><span class="hint">Large photos are resized automatically.</span></div>
        <Field label="Alt text" id="im-a" hint="Say what the image shows, e.g. Sprinkler pipes routed below a beam in a hotel corridor."><Textarea id="im-a" rows={2} value={alt} onValue={setAlt} /></Field>
      </div>
    </Modal>
  );
}
function CatModal({ onSave, onClose }) {
  const [c, setC] = useState("");
  return (
    <Modal title="New category" size="narrow" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" onClick={() => c.trim() && onSave(c.trim())}>Add</Button></div></>}>
      <Field label="Category name" id="ct-n" hint="Keep categories few and broad, e.g. Case studies."><Input id="ct-n" value={c} onValue={setC} /></Field>
    </Modal>
  );
}

/* ---------------------------------------------------------------- projects (case studies on imidesign.in/projects/) */
const PROJ_FACTS = [["Location", ""], ["Service", ""], ["Building", ""], ["Codes", ""], ["Package", ""]];
const blankProject = () => ({ title: "", short: "", heading: "", slug: "", sort_order: 100, location: "", summary: "", lede: "", services: [], facts: PROJ_FACTS.map(r => [...r]), faqs: [],
  cover_url: "", cover_alt: "", cover_w: null, cover_h: null, body_md: "## The brief\n\n\n## What we designed\n\n- \n", seo_title: "", excerpt: "", keywords: "", status: "draft" });

function ProjectList() {
  const { data } = useStore();
  const list = (data.site_projects || []).slice().sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100) || String(a.title).localeCompare(String(b.title)));
  const move = async (p, dir) => {
    const i = list.indexOf(p), j = i + dir; if (j < 0 || j >= list.length) return;
    const q = list[j];
    await db.update("site_projects", p.id, { sort_order: q.sort_order ?? j + 1, updated_at: new Date().toISOString() });
    await db.update("site_projects", q.id, { sort_order: p.sort_order ?? i + 1, updated_at: new Date().toISOString() }, "Order changed");
  };
  return (
    <Panel flush>
      <p class="note">Each project becomes a page on <a href={SITE + "/projects/"} target="_blank" rel="noopener">imidesign.in/projects</a>, in the order shown here. Edit the words, facts and drawings, then press <b>Publish website</b>.</p>
      {list.length ? <Table>
        <thead><tr><th>Project</th><th>Location</th><th>Status</th><th class="num">SEO</th><th>Order</th></tr></thead>
        <tbody>{list.map(p => { const sc = projScore(p); return (
          <tr class="click" onClick={() => go("/website/project/" + p.id)}>
            <td><div class="bp-row">{p.cover_url ? <img class="bp-thumb" src={coverSrc(p.cover_url)} alt="" loading="lazy" style="object-fit:contain;background:#fff" onError={e => { e.currentTarget.style.visibility = "hidden"; }} /> : <span class="bp-thumb" />}<span><b>{p.title}</b><br /><small class="mono">/projects/{p.slug}/</small></span></div></td>
            <td><small>{p.location}</small></td>
            <td><Chip tone={p.status === "published" ? "good" : ""}>{p.status === "published" ? "Published" : "Draft"}</Chip></td>
            <td class="num"><Chip tone={sc >= 85 ? "good" : sc >= 60 ? "warn" : "bad"} plain>{sc}</Chip></td>
            <td class="nowrap" onClick={e => e.stopPropagation()}><Button size="small" kind="ghost" onClick={() => move(p, -1)} aria-label="Move up">↑</Button><Button size="small" kind="ghost" onClick={() => move(p, 1)} aria-label="Move down">↓</Button></td>
          </tr>); })}</tbody>
      </Table> : <Empty title="No projects yet">Add your first case study with <b>New project</b>. If you expected to see projects here, run <span class="mono">site-projects.sql</span> in Supabase first (see the setup guide).</Empty>}
    </Panel>
  );
}

const projChecks = p => seoChecks({ ...p, slug: p.slug }).filter(([, l]) => !/words$|near the start|links to your own pages/.test(l)).concat([[(p.summary || "").trim().length >= 40, "Card summary written", "One or two lines under the title on the Projects page."]]);
const projScore = p => { const c = projChecks(p); return Math.round(100 * c.filter(x => x[0]).length / c.length); };

function ProjectEditor({ id }) {
  const { data } = useStore();
  const all = data.site_projects || [];
  const existing = id !== "new" ? all.find(p => p.id === id) : null;
  const [f, setF] = useState(() => existing ? { ...blankProject(), ...existing, services: [...(existing.services || [])], facts: (existing.facts || []).map(r => [...r]), faqs: (existing.faqs || []).map(r => [...r]),
    short: existing.short || "", heading: existing.heading || "", location: existing.location || "", lede: existing.lede || "", seo_title: existing.seo_title || "", keywords: existing.keywords || "", cover_url: existing.cover_url || "", cover_alt: existing.cover_alt || "" }
    : { ...blankProject(), sort_order: all.reduce((m, p) => Math.max(m, p.sort_order ?? 0), 0) + 1 });
  const [slugTouched, setSlugTouched] = useState(!!existing);
  const [view, setView] = useState("write");
  const [modal, setModal] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ta = useRef();
  const html = useMemo(() => mdToHtml(f.body_md), [f.body_md]);
  if (id !== "new" && !existing) return <Empty title="Project not found" action={<a class="btn" href="#/website?tab=projects">All projects</a>} />;
  const set = (k, v) => setF(o => { const n = { ...o, [k]: v }; if (k === "title" && !slugTouched) n.slug = slugify(v); return n; });
  const setRow = (k, i, j, v) => setF(o => { const rows = o[k].map(r => [...r]); rows[i][j] = v; return { ...o, [k]: rows }; });
  const addRow = k => setF(o => ({ ...o, [k]: [...o[k], ["", ""]] }));
  const delRow = (k, i) => setF(o => ({ ...o, [k]: o[k].filter((_, x) => x !== i) }));
  const checks = projChecks(f);

  const edit = fn => {
    const el = ta.current; if (!el) return;
    const s = el.selectionStart, e = el.selectionEnd, v = f.body_md;
    const { text, sel } = fn(v.slice(s, e));
    setF(o => ({ ...o, body_md: v.slice(0, s) + text + v.slice(e) }));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + (sel?.[0] ?? text.length), s + (sel?.[1] ?? text.length)); });
  };
  const wrap = (a, b, ph) => edit(t => ({ text: a + (t || ph) + b, sel: [a.length, a.length + (t || ph).length] }));
  const lines = (prefix, ph) => edit(t => { const body = (t || ph).split("\n").map(l => prefix + l).join("\n"); return { text: "\n" + body + "\n", sel: t ? [1, 1 + body.length] : [1 + prefix.length, 1 + body.length] }; });
  const insert = text => edit(() => ({ text }));

  const save = async mode => {
    setErr("");
    if (!f.title.trim()) return setErr("Give the project a title.");
    const slug = slugify(f.slug || f.title);
    if (all.some(p => p.slug === slug && p.id !== existing?.id)) return setErr(`Another project already uses /projects/${slug}/. Change the web address.`);
    if (mode !== "draft") {
      if (!f.summary.trim()) return setErr("Write the card summary: one or two lines shown on the Projects page.");
      if (!f.excerpt.trim()) return setErr("Write a meta description: it's the summary Google shows under the title.");
      if (f.cover_url && !f.cover_alt.trim()) return setErr("Describe the main image (alt text) before publishing.");
    }
    const status = mode === "draft" ? "draft" : "published";
    const row = { slug, title: f.title.trim(), short: f.short.trim() || null, heading: f.heading.trim() || null, sort_order: Number(f.sort_order) || 100, location: f.location.trim() || null,
      summary: f.summary.trim(), lede: f.lede.trim(), services: f.services, facts: f.facts.filter(r => r[0].trim() && r[1].trim()).map(r => [r[0].trim(), r[1].trim()]),
      faqs: f.faqs.filter(r => r[0].trim() && r[1].trim()).map(r => [r[0].trim(), r[1].trim()]), cover_url: f.cover_url || null, cover_alt: f.cover_alt.trim() || null, cover_w: f.cover_w || null, cover_h: f.cover_h || null,
      body_md: f.body_md, body_html: html, seo_title: f.seo_title.trim() || null, excerpt: f.excerpt.trim(), keywords: f.keywords.trim() || null, status, updated_at: new Date().toISOString() };
    setBusy(true);
    const r = existing ? await db.update("site_projects", existing.id, row, mode === "publish" ? null : "Project saved") : await db.insert("site_projects", row, mode === "publish" ? null : "Project saved");
    if (r && mode === "publish") {
      try { const res = await api.publishSite(); toast(res.message || "Published"); }
      catch (e) { toast("Saved, but publishing failed: " + e.message, true); }
      await db.batch(async () => true);
    }
    setBusy(false);
    if (r && !existing) go("/website/project/" + r.id);
    if (r) setF(o => ({ ...o, status, slug }));
  };
  const upload = async (file, prefix) => {
    const small = await compressImage(file, 1800, 0.88);
    const dims = await new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.onerror = () => res([null, null]); i.src = URL.createObjectURL(small); });
    const url = await api.uploadSite(`projects/${prefix}-${uid().slice(0, 6)}.${small.type === "image/png" ? "png" : "jpg"}`, small);
    return { url, dims };
  };
  const coverUpload = async file => {
    try { const { url, dims } = await upload(file, f.slug || slugify(f.title) || "project"); setF(o => ({ ...o, cover_url: url, cover_w: dims[0], cover_h: dims[1] })); toast("Main image uploaded"); }
    catch (e) { toast(e.message || "Upload failed", true); }
  };
  const live = existing?.status === "published";
  return (
    <>
      <a class="back" href="#/website?tab=projects">← All projects</a>
      <div class="page-head"><div class="ph-text"><h1>{existing ? "Edit project" : "New project"}</h1><p class="muted">{existing ? <>Status: <Chip tone={live ? "good" : ""}>{live ? "Published" : "Draft"}</Chip>{live && <> · <a href={`${SITE}/projects/${existing.slug}/`} target="_blank" rel="noopener">View on website</a></>}</> : "A case study for the Projects page. Use real drawings and facts from the project."}</p></div>
        <div class="row">{existing && <ConfirmButton kind="ghost danger" onConfirm={async () => { if (await db.remove("site_projects", existing.id, "Project deleted")) { go("/website?tab=projects"); if (live) toast("Deleted. Publish the website to remove it from imidesign.in."); } }}>Delete</ConfirmButton>}
          <Button disabled={busy} onClick={() => save("draft")}>{f.status === "published" ? "Unpublish (draft)" : "Save draft"}</Button>
          <Button kind="primary" disabled={busy} onClick={() => save("publish")}>{busy ? "Publishing…" : f.status === "published" ? "Update on website" : "Publish"}</Button></div></div>
      {err && <p class="field-err">{err}</p>}
      <div class="bp-edit">
        <div class="bp-main">
          <Field label="Title (on the Projects page)" id="pj-t"><Input id="pj-t" class="bp-title" value={f.title} onValue={v => set("title", v)} placeholder="e.g. HVAC design for a 40-room hotel, Calangute" /></Field>
          <div class="fields">
            <Field label="Page heading (optional)" id="pj-h" hint="The big heading on the project page. Leave empty to use the title."><Input id="pj-h" value={f.heading} onValue={v => set("heading", v)} /></Field>
            <Field label="Short name" id="pj-sh" hint="For menus, e.g. Hotel HVAC, Calangute"><Input id="pj-sh" value={f.short} onValue={v => set("short", v)} /></Field>
            <Field label="Location" id="pj-l"><Input id="pj-l" value={f.location} onValue={v => set("location", v)} placeholder="Calangute, North Goa" /></Field>
            <Field label="Web address" id="pj-s" hint={`${SITE}/projects/${slugify(f.slug || f.title) || "…"}/`}><Input id="pj-s" class="mono" value={f.slug} onValue={v => { setSlugTouched(true); set("slug", v.toLowerCase().replace(/[^a-z0-9-]+/g, "-")); }} /></Field>
          </div>
          <Field label={`Card summary · ${f.summary.length}`} id="pj-su" hint="One or two lines under the title on the Projects page."><Textarea id="pj-su" rows={2} value={f.summary} onValue={v => set("summary", v)} /></Field>
          <Field label="Introduction" id="pj-ld" hint="Shown under the heading at the top of the project page."><Textarea id="pj-ld" rows={3} value={f.lede} onValue={v => set("lede", v)} /></Field>

          <div class="field"><span class="label">Key facts</span><span class="hint">Shown as a row of facts at the top of the page. Leave a row empty to hide it.</span>
            {f.facts.map((r, i) => <div style="display:grid;grid-template-columns:minmax(110px,180px) 1fr auto;gap:8px;margin-top:6px;align-items:center">
              <Input aria-label="Fact" style="max-width:180px" value={r[0]} onValue={v => setRow("facts", i, 0, v)} placeholder="Label" />
              <Input aria-label="Value" value={r[1]} onValue={v => setRow("facts", i, 1, v)} placeholder="Value" />
              <Button size="small" kind="ghost" onClick={() => delRow("facts", i)} aria-label="Remove fact">✕</Button></div>)}
            <div style="margin-top:6px"><Button size="small" onClick={() => addRow("facts")}>Add fact</Button></div></div>

          <div class="md-bar" role="toolbar" aria-label="Formatting">
            <Seg label="Mode" value={view} onChange={setView} options={[["write", "Write"], ["preview", "Preview"]]} />
            {view === "write" && <>
              <button type="button" onClick={() => lines("## ", "Section heading")} title="Section heading">H2</button>
              <button type="button" onClick={() => wrap("**", "**", "bold text")} title="Bold"><b>B</b></button>
              <button type="button" onClick={() => lines("- ", "List item")} title="Bullet list">• List</button>
              <button type="button" onClick={() => insert("\n| Item | Design value |\n|---|---|\n| Value | Value |\n")} title="Table">Table</button>
              <button type="button" onClick={() => setModal("link")} title="Insert link">Link</button>
              <button type="button" onClick={() => setModal("image")} title="Insert drawing or photo">Drawing / photo</button>
            </>}
          </div>
          {view === "write"
            ? <textarea ref={ta} class="input md-area" aria-label="Project write-up" value={f.body_md} onInput={e => setF(o => ({ ...o, body_md: e.currentTarget.value }))}
                placeholder={"## The brief\n\nWhat the client needed.\n\n## What we designed\n\n- One item per line\n\nUse Drawing / photo to add images with a caption."} />
            : <article class="bp-preview" dangerouslySetInnerHTML={{ __html: html.replace(/src="\//g, `src="${SITE}/`) }} />}
          <p class="hint">{wordCount(html)} words. Images on their own line are shown framed, with their caption underneath.</p>

          <div class="field" style="margin-top:18px"><span class="label">Questions and answers (optional)</span><span class="hint">Shown at the bottom of the page and can appear in Google results.</span>
            {f.faqs.map((r, i) => <div style="margin-top:8px;display:grid;gap:6px">
              <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center"><Input aria-label="Question" value={r[0]} onValue={v => setRow("faqs", i, 0, v)} placeholder="Question" /><Button size="small" kind="ghost" onClick={() => delRow("faqs", i)} aria-label="Remove question">✕</Button></div>
              <Textarea aria-label="Answer" rows={2} value={r[1]} onValue={v => setRow("faqs", i, 1, v)} placeholder="Answer" /></div>)}
            <div style="margin-top:6px"><Button size="small" onClick={() => addRow("faqs")}>Add question</Button></div></div>
        </div>
        <aside class="bp-side">
          <Panel title="Main image">
            {f.cover_url ? <img class="bp-cover" style="object-fit:contain;background:#fff" src={coverSrc(f.cover_url)} alt={f.cover_alt || ""} onError={e => { e.currentTarget.style.opacity = .2; }} /> : <p class="muted small">Shown on the Projects page card and when the page is shared. A clear drawing or site photo works best.</p>}
            <div class="row"><label class="btn small" for="pj-cv">{f.cover_url ? "Replace" : "Upload image"}</label><input id="pj-cv" type="file" accept="image/*" class="visually-hidden" onChange={e => { const fl = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (fl) coverUpload(fl); }} />{f.cover_url && <Button size="small" kind="ghost" onClick={() => setF(o => ({ ...o, cover_url: "", cover_w: null, cover_h: null }))}>Remove</Button>}</div>
            <Field label="Alt text (describe the image)" id="pj-ca"><Textarea id="pj-ca" rows={2} value={f.cover_alt} onValue={v => set("cover_alt", v)} placeholder="e.g. Fire protection schematic of a G+6 building in Dabolim" /></Field>
          </Panel>
          <Panel title="Page settings">
            <div class="fields one">
              <Field label="Position on the Projects page" id="pj-o" hint="1 shows first. You can also use the arrows in the list."><Input id="pj-o" type="number" value={f.sort_order} onValue={v => set("sort_order", v)} /></Field>
              <div class="field"><span class="label">Related services</span>{SERVICE_PATHS.map(([p, l]) => <Check id={"pj-sv-" + p} checked={f.services.includes(p)} onValue={v => set("services", v ? [...f.services, p] : f.services.filter(x => x !== p))}>{l}</Check>)}</div>
            </div>
          </Panel>
          <Panel title="Search engines">
            <div class="fields one">
              <Field label={`SEO title (optional) · ${(f.seo_title || f.title).length}`} id="pj-st" hint="Shown in Google instead of the title. Keep under 60 characters."><Input id="pj-st" value={f.seo_title} onValue={v => set("seo_title", v)} placeholder={f.title} /></Field>
              <Field label={`Meta description · ${f.excerpt.length}/160`} id="pj-x" hint="The summary under the title in Google."><Textarea id="pj-x" rows={3} value={f.excerpt} onValue={v => set("excerpt", v)} /></Field>
              <Field label="Keywords" id="pj-k" hint="Main search phrase first, e.g. fire protection design Goa."><Input id="pj-k" value={f.keywords} onValue={v => set("keywords", v)} /></Field>
            </div>
            <div class="serp" aria-label="Google preview"><span class="serp-url">imidesign.in › projects › {slugify(f.slug || f.title)}</span><span class="serp-t">{(() => { const t = f.seo_title || f.title || "Project title"; return t.length <= 47 ? `${t} | IMI Design` : t; })()}</span><span class="serp-d">{f.excerpt || "Your meta description appears here."}</span></div>
            <ul class="seo-checks">{checks.map(([ok, l, hint]) => <li class={ok ? "ok" : "no"}><span aria-hidden="true">{ok ? "✓" : "!"}</span><span><b>{l}</b>{!ok && <small>{hint}</small>}</span></li>)}</ul>
          </Panel>
        </aside>
      </div>
      {modal === "link" && <LinkModal posts={data.blog_posts} onInsert={(t, u) => { wrap("[", `](${u})`, t); setModal(null); }} onClose={() => setModal(null)} />}
      {modal === "image" && <ProjImageModal upload={file => upload(file, f.slug || slugify(f.title) || "project")} onInsert={(alt, url, cap) => { insert(`\n![${alt}](${url}${cap ? ` "${cap.replace(/"/g, "'")}"` : ""})\n`); setModal(null); }} onClose={() => setModal(null)} />}
    </>
  );
}

function ProjImageModal({ upload, onInsert, onClose }) {
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState("");
  const [cap, setCap] = useState("");
  const [busy, setBusy] = useState(false);
  const go2 = async () => {
    if (!file) return toast("Choose an image.", true);
    if (!alt.trim()) return toast("Describe the image first (alt text).", true);
    setBusy(true);
    try { const { url } = await upload(file); onInsert(alt.trim().replace(/[\[\]]/g, ""), url, cap.trim()); }
    catch (e) { toast(e.message || "Upload failed", true); }
    setBusy(false);
  };
  return (
    <Modal title="Add a drawing or photo" size="narrow" onClose={onClose} footer={<><span /><div class="row"><Button onClick={onClose}>Cancel</Button><Button kind="primary" disabled={busy} onClick={go2}>{busy ? "Uploading…" : "Insert"}</Button></div></>}>
      <p class="hint">Export a clean crop of the drawing as PNG or JPG, without the title block or client names.</p>
      <div class="fields one">
        <div class="field"><span class="label">Image</span><div class="row"><label class="btn small" for="pi-f">{file ? "Change" : "Choose image"}</label><input id="pi-f" type="file" accept="image/*" class="visually-hidden" onChange={e => setFile(e.currentTarget.files?.[0] || null)} />{file && <span class="small">{file.name}</span>}</div></div>
        <Field label="Alt text" id="pi-a" hint="What the image shows, for Google and screen readers."><Textarea id="pi-a" rows={2} value={alt} onValue={setAlt} /></Field>
        <Field label="Caption (optional)" id="pi-c" hint="Shown under the drawing, e.g. Basement sprinkler isometric (sheet FP-102)."><Input id="pi-c" value={cap} onValue={setCap} /></Field>
      </div>
    </Modal>
  );
}
