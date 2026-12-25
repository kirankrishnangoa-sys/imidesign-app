// IMI Design app · publish-site
// Publishes the blog and the Projects pages on imidesign.in. It reads published posts and projects from the database, renders every page
// (articles, blog home, categories, RSS feed, blog sitemap) into the website's own layout, copies images,
// and deploys only the changed files to Netlify. The rest of the website is left exactly as it is.
//
// Secrets (Edge Functions → Secrets). Two ways to publish; GitHub is used when GITHUB_TOKEN is set:
//   GITHUB_TOKEN      a fine-grained GitHub token with "Contents: read and write" on the website repo only
//   GITHUB_REPO       kirankrishnangoa-sys/imidesign-website (the website files are in its site/ folder)
//   GITHUB_BRANCH     main (optional)
//   The function commits the changed pages to the repo, and Netlify deploys the commit in about a minute.
// or, for a website that isn't connected to GitHub:
//   NETLIFY_TOKEN     a Netlify personal access token (User settings → Applications → New access token)
//   NETLIFY_SITE_ID   the website's Site ID (Netlify → Site configuration → Site details)
//   SITE_URL          https://imidesign.in
//   CRON_SECRET       (already set for daily-jobs) lets the daily job publish scheduled posts
// Turn "Verify JWT" off for this function: it checks the user's role itself.
// Add ?dry=1 to see the files it would publish without deploying.

import { createClient } from "npm:@supabase/supabase-js@2.117.2";

/* ============================== rendering (also used to build the website) ============================== */
export type Post = {
  slug: string; title: string; seo_title?: string | null; excerpt: string; keywords?: string | null; category: string; tags: string[];
  services?: string[]; author?: string | null; publish_at: string; updated_at?: string | null; cover_url?: string | null; cover_alt?: string | null;
  cover_w?: number | null; cover_h?: number | null; body_html: string;
};
export type SiteData = { site: string; services: { path: string; name: string; code: string }[]; business_id: string; per_page?: number;
  categories?: Record<string, { intro?: string; guide?: string }>; blog_intro?: string };
type Files = Record<string, string | Uint8Array>;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const slugify = (s: string) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "post";
const dateLong = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const isoDate = (iso: string) => new Date(iso).toISOString();
const words = (html: string) => html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
const absolute = (site: string, u: string) => (/^https?:/.test(u) ? u : site + (u.startsWith("/") ? u : "/" + u));

/** give each h2/h3 an id and build a table of contents from the h2s */
function withHeadings(html: string) {
  const used = new Set<string>(); const toc: { id: string; text: string }[] = [];
  const out = html.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g, (_m, lvl, attrs = "", inner) => {
    if (/\sid=/.test(attrs)) return _m;
    let id = slugify(inner.replace(/<[^>]+>/g, "")); let n = 2; while (used.has(id)) id = `${id}-${n++}`; used.add(id);
    if (lvl === "2") toc.push({ id, text: inner.replace(/<[^>]+>/g, "") });
    return `<h${lvl} id="${id}"${attrs}>${inner}</h${lvl}>`;
  });
  return { html: out, toc };
}
/** tables scroll on phones; images lazy-load and keep their alt text; outbound links open safely */
function tidyBody(html: string, site: string) {
  const host = new URL(site).host;
  return html
    .replace(/<table>/g, '<div class="table-wrap"><table class="spec">').replace(/<\/table>/g, "</table></div>")
    .replace(/<img (?![^>]*loading=)/g, '<img loading="lazy" decoding="async" ')
    .replace(/<a href="(https?:\/\/[^"]+)"/g, (m, u) => (u.includes(host) ? m : `<a href="${u}" target="_blank" rel="noopener"`))
    .replace(/<blockquote>/g, '<blockquote class="note">');
}

export function fillShell(shell: string, v: Record<string, string>) {
  return shell.replace(/%%([A-Z_]+)%%/g, (m, k) => (v[k] !== undefined ? v[k] : ""));
}

function head(d: SiteData, p: { title: string; desc: string; keywords?: string; path: string; ogType?: string; image?: string; imageAlt?: string; robots?: string; extra?: string; jsonld: unknown }) {
  return {
    TITLE: esc(p.title), DESC: esc(p.desc), KEYWORDS: esc(p.keywords || ""), CANONICAL: d.site + p.path, OG_TYPE: p.ogType || "website",
    OG_IMAGE: absolute(d.site, p.image || "/og-image.png"), OG_IMAGE_ALT: esc(p.imageAlt || "IMI Design"), ROBOTS: p.robots || "index, follow, max-image-preview:large, max-snippet:-1",
    HEAD_EXTRA: p.extra || "", JSONLD: JSON.stringify(p.jsonld).replace(/</g, "\\u003c"),
  };
}
const crumbs = (items: [string, string][]) => `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li>${items.map(([p, l], i) =>
  i === items.length - 1 ? `<li><span aria-current="page">${esc(l)}</span></li>` : `<li><a href="${p}">${esc(l)}</a></li>`).join("")}</ol></nav>`;
const crumbLd = (d: SiteData, path: string, items: [string, string][]) => ({ "@type": "BreadcrumbList", "@id": d.site + path + "#breadcrumb", itemListElement:
  [{ "@type": "ListItem", position: 1, name: "Home", item: d.site + "/" }, ...items.map(([p, l], i) => ({ "@type": "ListItem", position: i + 2, name: l, item: d.site + p }))] });
/** add the brand to the browser title only while it still fits in a Google result (about 60 characters) */
export const brandTitle = (t: string) => (t.length <= 47 ? `${t} | IMI Design` : t);
const postUrl = (p: Post) => `/blog/${p.slug}/`;
const catUrl = (c: string) => `/blog/category/${slugify(c)}/`;
const readMins = (p: Post) => Math.max(1, Math.round(words(p.body_html) / 200));

function card(p: Post, h = 3) {
  const img = p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || p.title)}" width="${p.cover_w || 1200}" height="${p.cover_h || 630}" loading="lazy" decoding="async">` : "";
  return `<article class="post-card"><a href="${postUrl(p)}" class="post-card-link">${img}<div class="post-card-b"><p class="eyebrow">${esc(p.category)}</p><h${h}>${esc(p.title)}</h${h}><p>${esc(p.excerpt)}</p><p class="post-meta"><time datetime="${isoDate(p.publish_at)}">${dateLong(p.publish_at)}</time> · ${readMins(p)} min read</p></div></a></article>`;
}
function catNav(cats: string[], current?: string) {
  return `<nav class="cat-nav" aria-label="Blog categories"><ul class="chips"><li><a href="/blog/"${!current ? ' aria-current="page"' : ""}>All articles</a></li>${cats.map((c) => `<li><a href="${catUrl(c)}"${c === current ? ' aria-current="page"' : ""}>${esc(c)}</a></li>`).join("")}</ul></nav>`;
}
const cta = () => `<section class="band cta-band" aria-label="Contact IMI Design"><div class="wrap"><div><h2>Need help with a project like this?</h2><p class="muted" style="margin-top:10px">Send us your drawings and we'll tell you what your building needs. We reply within one working day.</p></div><div class="ctas" style="margin-top:0"><a class="btn red" href="/contact/">Request a quotation</a><a class="btn" href="https://wa.me/919405707777" target="_blank" rel="noopener">WhatsApp us</a></div></div></section>`;

function postPage(p: Post, all: Post[], d: SiteData) {
  const path = postUrl(p);
  const { html, toc } = withHeadings(tidyBody(p.body_html, d.site));
  const svcs = (p.services || []).map((s) => d.services.find((x) => x.path === s.replace(/^\/|\/?$/g, "") + "/" || "/" + x.path === s)).filter(Boolean) as SiteData["services"];
  const related = all.filter((x) => x.slug !== p.slug).map((x) => ({ x, score: (x.category === p.category ? 2 : 0) + x.tags.filter((t) => p.tags.includes(t)).length }))
    .sort((a, b) => b.score - a.score || b.x.publish_at.localeCompare(a.x.publish_at)).slice(0, 3).map((r) => r.x);
  const url = d.site + path, enc = encodeURIComponent;
  const share = `<div class="share" aria-label="Share this article"><span class="l">Share</span>
    <a href="https://wa.me/?text=${enc(p.title + " " + url)}" target="_blank" rel="noopener">WhatsApp</a>
    <a href="https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}" target="_blank" rel="noopener">LinkedIn</a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${enc(url)}" target="_blank" rel="noopener">Facebook</a>
    <a href="https://twitter.com/intent/tweet?url=${enc(url)}&amp;text=${enc(p.title)}" target="_blank" rel="noopener">X</a>
    <a href="mailto:?subject=${enc(p.title)}&amp;body=${enc(url)}">Email</a></div>`;
  const main = `<article class="post" itemscope itemtype="https://schema.org/BlogPosting">
<header class="page-hero post-hero"><div class="wrap">${crumbs([["/blog/", "Blog"], [catUrl(p.category), p.category], [path, p.title]])}
  <div class="post-head"><p class="eyebrow"><a href="${catUrl(p.category)}">${esc(p.category)}</a></p><h1 itemprop="headline">${esc(p.title)}</h1>
  <p class="lede" itemprop="description">${esc(p.excerpt)}</p>
  <p class="post-meta">By <span itemprop="author">${esc(p.author || "IMI Design Engineering Team")}</span> · <time itemprop="datePublished" datetime="${isoDate(p.publish_at)}">${dateLong(p.publish_at)}</time>${p.updated_at && p.updated_at.slice(0, 10) > p.publish_at.slice(0, 10) ? ` · Updated <time itemprop="dateModified" datetime="${isoDate(p.updated_at)}">${dateLong(p.updated_at)}</time>` : ""} · ${readMins(p)} min read</p></div>
</div></header>
<div class="wrap post-wrap">
  ${p.cover_url ? `<figure class="post-cover"><img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || p.title)}" width="${p.cover_w || 1200}" height="${p.cover_h || 630}" fetchpriority="high" itemprop="image"></figure>` : ""}
  <div class="split post-split">
    <div class="prose post-body" itemprop="articleBody">${html}
      ${p.tags.length ? `<p class="tags"><span class="l">Tags</span> ${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join(" ")}</p>` : ""}
      ${share}
    </div>
    <aside class="aside" aria-label="In this article and related services">
      ${toc.length > 2 ? `<nav class="aside-card toc" aria-label="In this article"><h2>In this article</h2><ul>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ul></nav>` : ""}
      ${svcs.length ? `<div class="aside-card"><h2>Related services</h2><ul>${svcs.map((s) => `<li><a href="/${s.path}">${esc(s.name)}</a></li>`).join("")}</ul></div>` : ""}
      <div class="aside-card"><h2>Talk to an engineer</h2><p>Questions about your own project? Send us the drawings.</p><p><a href="tel:+919405707777"><b>+91 94057 07777</b></a><br><a href="mailto:projects@imidesign.in">projects@imidesign.in</a></p><a class="btn red" href="/contact/">Request a quotation</a></div>
    </aside>
  </div>
</div>
</article>
${related.length ? `<section class="block rule-top" aria-labelledby="rel-h"><div class="wrap"><div class="head"><div><p class="eyebrow">Keep reading</p><h2 id="rel-h">Related articles</h2></div><p><a href="/blog/">All articles →</a></p></div><div class="post-grid">${related.map((p) => card(p, 3)).join("")}</div></div></section>` : ""}
${cta()}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "BlogPosting", "@id": url + "#article", headline: p.title.slice(0, 110), description: p.excerpt, url, mainEntityOfPage: url, inLanguage: "en-IN",
      image: p.cover_url ? { "@type": "ImageObject", url: absolute(d.site, p.cover_url), width: p.cover_w || 1200, height: p.cover_h || 630, caption: p.cover_alt || p.title } : undefined,
      datePublished: isoDate(p.publish_at), dateModified: isoDate(p.updated_at || p.publish_at),
      author: { "@type": "Organization", name: p.author || "IMI Design Engineering Team", url: d.site + "/about/" },
      publisher: { "@id": d.business_id }, articleSection: p.category, keywords: p.keywords || p.tags.join(", "), wordCount: words(p.body_html),
      isPartOf: { "@id": d.site + "/blog/#blog" }, about: svcs.map((s) => ({ "@type": "Service", name: s.name, url: d.site + "/" + s.path })) },
    crumbLd(d, path, [["/blog/", "Blog"], [catUrl(p.category), p.category], [path, p.title]]),
    { "@type": "ProfessionalService", "@id": d.business_id, name: "IMI Design", url: d.site + "/", logo: d.site + "/icon-512.png", image: d.site + "/og-image.png", telephone: "+919405707777",
      address: { "@type": "PostalAddress", streetAddress: "S6, Second Floor, Karma Point", addressLocality: "Vasco da Gama", addressRegion: "Goa", postalCode: "403802", addressCountry: "IN" } },
  ] };
  const extra = `<meta property="article:published_time" content="${isoDate(p.publish_at)}"><meta property="article:modified_time" content="${isoDate(p.updated_at || p.publish_at)}"><meta property="article:section" content="${esc(p.category)}">${p.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`).join("")}<link rel="alternate" type="application/rss+xml" title="IMI Design blog" href="${d.site}/blog/feed.xml">`;
  return { main, head: head(d, { title: brandTitle(p.seo_title || p.title), desc: p.excerpt, keywords: p.keywords || p.tags.join(", "), path, ogType: "article", image: p.cover_url || undefined, imageAlt: p.cover_alt || p.title, extra, jsonld: ld }) };
}

function listPage(posts: Post[], cats: string[], d: SiteData, o: { path: string; page: number; pages: number; category?: string }) {
  const title = o.category ? `${o.category} articles` : "Engineering insights";
  const cg = o.category ? d.categories?.[o.category] : undefined;
  const intro = cg?.intro || (o.category ? `Articles from IMI Design on ${o.category.toLowerCase()}: practical guidance for architects, developers, contractors and building owners.` : (d.blog_intro || "Practical articles on MEP, fire protection, structural and PEB design and BIM coordination from IMI Design's engineers."));
  const base = o.category ? catUrl(o.category) : "/blog/";
  const pager = o.pages > 1 ? `<nav class="pager" aria-label="Pages">${o.page > 1 ? `<a class="btn" rel="prev" href="${o.page === 2 ? base : `${base}page/${o.page - 1}/`}">← Newer</a>` : "<span></span>"}<span class="mono">Page ${o.page} of ${o.pages}</span>${o.page < o.pages ? `<a class="btn" rel="next" href="${base}page/${o.page + 1}/">Older →</a>` : "<span></span>"}</nav>` : "";
  const trail: [string, string][] = o.category ? [["/blog/", "Blog"], [base, o.category]] : [["/blog/", "Blog"]];
  if (o.page > 1) trail.push([o.path, `Page ${o.page}`]);
  const main = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<div class="head-row"><div><p class="eyebrow">${o.category ? "Blog · " + esc(o.category) : "Blog"}</p><h1>${esc(title)}</h1></div><div><p class="lede">${esc(intro)}</p><p class="ctas"><a class="btn sm" href="/blog/feed.xml">RSS feed</a></p></div></div></div></section>
<section class="block"><div class="wrap">${catNav(cats, o.category)}${posts.length ? `<div class="post-grid">${posts.map((p) => card(p, 2)).join("")}</div>` : `<p class="note">No articles here yet.</p>`}${pager}</div></section>${cg?.guide && o.page === 1 ? `<section class="block alt"><div class="wrap"><div class="prose">${cg.guide}</div></div></section>` : ""}${cta()}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": o.category ? "CollectionPage" : "Blog", "@id": d.site + (o.category ? o.path : "/blog/") + (o.category ? "#page" : "#blog"), name: o.category ? `${o.category} · IMI Design blog` : "IMI Design blog", url: d.site + o.path, description: intro,
      publisher: { "@id": d.business_id }, inLanguage: "en-IN", blogPost: posts.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: d.site + postUrl(p), datePublished: isoDate(p.publish_at) })) },
    crumbLd(d, o.path, trail)] };
  const t = o.category ? `${o.category} Articles | IMI Design Blog` : "Blog: MEP, Structural & BIM Insights | IMI Design";
  return { main, head: head(d, { title: t + (o.page > 1 ? ` (page ${o.page})` : ""), desc: intro, keywords: o.category ? `${o.category}, engineering design Goa, IMI Design blog` : "MEP blog, electrical design, plumbing design, HVAC design, fire protection design, building services Goa, IMI Design", path: o.path,
    robots: o.page > 1 ? "noindex, follow" : undefined, extra: `<link rel="alternate" type="application/rss+xml" title="IMI Design blog" href="${d.site}/blog/feed.xml">`, jsonld: ld }) };
}

/** every blog file: path -> contents */
export function renderBlog(input: Post[], shell: string, d: SiteData): Files {
  const posts = input.slice().sort((a, b) => b.publish_at.localeCompare(a.publish_at));
  const cats = [...new Set(posts.map((p) => p.category))].sort();
  const per = d.per_page || 12, files: Files = {};
  const page = (path: string, r: { main: string; head: Record<string, string> }) => { files[path + "index.html"] = fillShell(shell, { ...r.head, MAIN: r.main }); };
  for (const p of posts) page(postUrl(p), postPage(p, posts, d));
  const lists = (list: Post[], base: string, category?: string) => {
    const pages = Math.max(1, Math.ceil(list.length / per));
    for (let i = 1; i <= pages; i++) { const path = i === 1 ? base : `${base}page/${i}/`; page(path, listPage(list.slice((i - 1) * per, i * per), cats, d, { path, page: i, pages, category })); }
  };
  lists(posts, "/blog/");
  for (const c of cats) lists(posts.filter((p) => p.category === c), catUrl(c), c);
  const last = posts[0]?.updated_at || posts[0]?.publish_at || new Date().toISOString();
  files["/blog/feed.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>IMI Design blog</title><link>${d.site}/blog/</link><description>MEP engineering articles from IMI Design, Goa: electrical, plumbing, HVAC and fire protection.</description><language>en-in</language><lastBuildDate>${new Date(last).toUTCString()}</lastBuildDate><atom:link href="${d.site}/blog/feed.xml" rel="self" type="application/rss+xml"/>` +
    posts.slice(0, 30).map((p) => `<item><title>${esc(p.title)}</title><link>${d.site}${postUrl(p)}</link><guid isPermaLink="true">${d.site}${postUrl(p)}</guid><pubDate>${new Date(p.publish_at).toUTCString()}</pubDate><category>${esc(p.category)}</category><description>${esc(p.excerpt)}</description></item>`).join("") + `</channel></rss>\n`;
  const sm = [`<url><loc>${d.site}/blog/</loc><lastmod>${last.slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
    ...cats.map((c) => `<url><loc>${d.site}${catUrl(c)}</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>`),
    ...posts.map((p) => `<url><loc>${d.site}${postUrl(p)}</loc><lastmod>${(p.updated_at || p.publish_at).slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>${p.cover_url ? `<image:image><image:loc>${absolute(d.site, p.cover_url)}</image:loc></image:image>` : ""}</url>`)];
  files["/sitemap-blog.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${sm.join("\n")}\n</urlset>\n`;
  return files;
}

/* ============================== projects (Website → Projects in the app) ============================== */
export type Project = {
  slug: string; sort_order?: number | null; title: string; short?: string | null; heading?: string | null; seo_title?: string | null; excerpt: string; keywords?: string | null;
  location?: string | null; summary: string; lede?: string | null; services?: string[]; facts?: [string, string][]; faqs?: [string, string][];
  cover_url?: string | null; cover_alt?: string | null; cover_w?: number | null; cover_h?: number | null; body_html: string; updated_at?: string | null;
};
const projUrl = (p: Project) => `/projects/${p.slug}/`;
const PROFILE_PDF = "/IMI-Design-Company-Profile.pdf";

/** a paragraph holding only an image becomes a framed drawing with its caption (the image title) */
function projectBody(html: string, site: string) {
  return tidyBody(html, site)
    .replace(/<p>\s*(?:<a [^>]*>)?\s*<img ([^>]*?)\/?>\s*(?:<\/a>)?\s*<\/p>/g, (_m, attrs: string) => {
      const src = (attrs.match(/src="([^"]+)"/) || [])[1] || "", title = (attrs.match(/title="([^"]*)"/) || [])[1] || "";
      const clean = attrs.replace(/\s*title="[^"]*"/, "");
      return `<figure class="dwg"><a href="${src}" target="_blank" rel="noopener"><img ${clean}></a>${title ? `<figcaption>${title}</figcaption>` : ""}</figure>`;
    })
    .replace(/<ul>/g, '<ul class="ticks">');
}
const projAside = (all: Project[], cur?: string) => `<aside class="aside" aria-label="Projects and contact">
  <div class="aside-card"><h2>Projects</h2><ul><li><a href="/projects/">All projects</a></li>${all.map((p) => `<li><a href="${projUrl(p)}"${p.slug === cur ? ' aria-current="page"' : ""}>${esc(p.short || p.title)}</a></li>`).join("")}</ul></div>
  <div class="aside-card"><h2>Have a similar project?</h2><p>Send the architectural drawings and location. An engineer replies within one working day.</p>
    <p><a href="tel:+919405707777"><b>+91 94057 07777</b></a><br><a href="mailto:projects@imidesign.in">projects@imidesign.in</a></p><a class="btn red" href="/contact/">Request a quotation</a></div>
  <div class="aside-card"><h2>In Goa</h2><ul><li><a href="/mep-consultants-goa/">MEP consultants in Goa</a></li><li><a href="/mep-consultants-goa/vasco-da-gama/">Our Vasco da Gama office</a></li></ul></div>
</aside>`;
const projCta = (title: string, text: string) => `<section class="band cta-band" aria-label="Contact IMI Design"><div class="wrap"><div><h2>${title}</h2><p class="muted" style="margin-top:10px">${text}</p></div><div class="ctas" style="margin-top:0"><a class="btn red" href="/contact/">Request a quotation</a><a class="btn" href="https://wa.me/919405707777" target="_blank" rel="noopener">WhatsApp us</a></div></div></section>`;
const projHero = (trail: [string, string][], h1: string, lede: string) => `<section class="page-hero"><div class="wrap">${crumbs(trail)}
  <div class="head-row"><div><h1>${esc(h1)}</h1></div><div><p class="lede">${esc(lede)}</p><div class="ctas"><a class="btn red" href="/contact/">Request a quotation</a><a class="btn" href="https://wa.me/919405707777" target="_blank" rel="noopener">WhatsApp us</a></div></div></div>
</div></section>`;
/** the shared layout highlights Blog in the menu; on project pages highlight Projects instead */
const projShell = (shell: string) => shell.replace(/(href="\/blog\/") aria-current="page"/g, "$1").replace('class="nav-link full-only" href="/projects/"', 'class="nav-link full-only" href="/projects/" aria-current="page"');

function projectPage(p: Project, all: Project[], d: SiteData) {
  const path = projUrl(p), url = d.site + path;
  const trail: [string, string][] = [["/projects/", "Projects"], [path, p.short || p.title]];
  const svcs = (p.services || []).map((s) => d.services.find((x) => x.path === s.replace(/^\/|\/?$/g, "") + "/")).filter(Boolean) as SiteData["services"];
  const facts = (p.facts || []).filter((f) => f[0] && f[1]);
  const faqs = (p.faqs || []).filter((f) => f[0] && f[1]);
  const more = [...svcs.map((s) => `our <a href="/${s.path}">${esc(s.name.toLowerCase())}</a> service`), ((p.services || []).some((s) => s.replace(/^\/|\/$/g, "") === "marine") ? `our <a href="/marine/">Marine and Subsea Engineering</a> page` : `our page for <a href="/mep-consultants-goa/">MEP consultants in Goa</a>`), `<a href="/projects/">more of our projects</a>`];
  const main = projHero(trail, p.heading || p.title, p.lede || p.summary) + `
<section class="block"><div class="wrap split"><div class="prose">${facts.length ? `<dl class="facts-row">${facts.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join("")}</dl>` : ""}
${projectBody(p.body_html, d.site)}
<p>Planning something similar? See ${more.slice(0, -1).join(", ")}, or ${more[more.length - 1]}.</p>
</div>${projAside(all, p.slug)}</div></section>
${faqs.length ? `<section class="block rule-top" aria-labelledby="faq-h"><div class="wrap"><div class="head"><div><h2 id="faq-h">Frequently asked questions</h2></div><p>Something else you'd like to know? <a href="/contact/">Ask us</a>.</p></div><div class="faq">${faqs.map(([q, a]) => `<details><summary>${esc(q)}</summary><div class="a"><p>${esc(a)}</p></div></details>`).join("")}</div></div></section>` : ""}
${projCta("Have drawings for a similar building? Send them over.", "Share the location, building type and what you need. We reply within one working day.")}`;
  const graph: unknown[] = [
    { "@type": "WebPage", "@id": url + "#webpage", url, name: brandTitle(p.seo_title || p.title), description: p.excerpt, inLanguage: "en-IN", isPartOf: { "@id": d.site + "/#website" }, about: { "@id": d.business_id },
      breadcrumb: { "@id": url + "#breadcrumb" }, primaryImageOfPage: p.cover_url ? { "@type": "ImageObject", url: absolute(d.site, p.cover_url), caption: p.cover_alt || p.title } : undefined, dateModified: isoDate(p.updated_at || new Date().toISOString()) },
    crumbLd(d, path, trail),
    { "@type": "ProfessionalService", "@id": d.business_id, name: "IMI Design", url: d.site + "/", telephone: "+919405707777", image: d.site + "/og-image.png",
      address: { "@type": "PostalAddress", streetAddress: "S6, Second Floor, Karma Point", addressLocality: "Vasco da Gama", addressRegion: "Goa", postalCode: "403802", addressCountry: "IN" } },
  ];
  if (faqs.length) graph.push({ "@type": "FAQPage", "@id": url + "#faq", mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
  return { main, head: head(d, { title: brandTitle(p.seo_title || p.title), desc: p.excerpt, keywords: p.keywords || "", path, image: p.cover_url || undefined, imageAlt: p.cover_alt || p.title, jsonld: { "@context": "https://schema.org", "@graph": graph } }) };
}

function projectsIndex(all: Project[], d: SiteData) {
  const path = "/projects/", trail: [string, string][] = [[path, "Projects"]];
  const cardP = (p: Project) => `<a class="proj-card" href="${projUrl(p)}"><span class="proj-img">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || p.title)}" loading="lazy" decoding="async" width="${p.cover_w || 1200}" height="${p.cover_h || 900}">` : ""}</span><span class="proj-meta">${esc(p.location || "")}</span><h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p><span class="more">View project</span></a>`;
  const intro = "Recent commissions in Goa. The drawings on each page are taken from the packages we issued.";
  const main = projHero(trail, "Projects", intro) + `
<section class="block"><div class="wrap">${all.length ? `<div class="proj-grid">${all.map(cardP).join("")}</div>` : `<p class="note">Projects will appear here soon.</p>`}</div></section>
${projCta("Want to know more about us?", `<a href="${PROFILE_PDF}" style="color:#fff;font-weight:700">Download our company profile (PDF)</a>, or send us your project for a quotation.`)}`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": d.site + path + "#webpage", url: d.site + path, name: "Projects | IMI Design", description: intro, inLanguage: "en-IN", about: { "@id": d.business_id }, breadcrumb: { "@id": d.site + path + "#breadcrumb" },
      hasPart: all.map((p) => ({ "@type": "WebPage", name: p.title, url: d.site + projUrl(p) })) },
    crumbLd(d, path, trail)] };
  return { main, head: head(d, { title: "Projects | MEP, Fire & Infrastructure Design in Goa", desc: "Recent IMI Design projects in Goa: fire protection, plumbing and infrastructure design for buildings, villas and plotted developments, with drawings.",
    keywords: "MEP projects Goa, fire protection project Goa, plumbing design projects, infrastructure design Goa, IMI Design portfolio", path, image: all[0]?.cover_url || undefined, jsonld: ld }) };
}

/** every project file: path -> contents */
export function renderProjects(input: Project[], shell: string, d: SiteData): Files {
  const all = input.slice().sort((a, b) => (a.sort_order ?? 100) - (b.sort_order ?? 100) || a.title.localeCompare(b.title));
  const sh = projShell(shell), files: Files = {};
  const page = (path: string, r: { main: string; head: Record<string, string> }) => { files[path + "index.html"] = fillShell(sh, { ...r.head, MAIN: r.main }); };
  page("/projects/", projectsIndex(all, d));
  for (const p of all) page(projUrl(p), projectPage(p, all, d));
  // marine projects for the "Recent marine projects" list on /marine/
  files["/marine/projects.json"] = JSON.stringify(all.filter((p) => (p.services || []).some((s) => s.replace(/^\/|\/$/g, "") === "marine"))
    .map((p) => ({ slug: p.slug, title: p.short || p.title, location: p.location || "", summary: p.summary || "", cover_url: p.cover_url || "", cover_alt: (p as any).cover_alt || "" })));
  const today = new Date().toISOString().slice(0, 10);
  files["/sitemap-projects.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    [`<url><loc>${d.site}/projects/</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`,
     ...all.map((p) => `<url><loc>${d.site}${projUrl(p)}</loc><lastmod>${(p.updated_at || today).slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority>${p.cover_url ? `<image:image><image:loc>${absolute(d.site, p.cover_url)}</image:loc></image:image>` : ""}</url>`)].join("\n") + `\n</urlset>\n`;
  return files;
}

/* ============================== publishing ============================== */
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b, null, 1), { status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret" } });
async function sha1(data: Uint8Array) { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", data as BufferSource))).map((b) => b.toString(16).padStart(2, "0")).join(""); }
const enc = new TextEncoder();
/** files this function owns: the blog (but not images), the project pages, and their sitemaps.
 *  Drawing images under /projects/ come with the website upload and are kept. */
const isRendered = (path: string) => path === "/sitemap-blog.xml" || path === "/sitemap-projects.xml" || path === "/marine/projects.json" || (path.startsWith("/blog/") && !path.startsWith("/blog/media/"))
  || (path.startsWith("/projects/") && path.endsWith(".html"));

/** Commit the rendered pages to the website repo (files live under site/). Only changed files are written;
 *  pages this function owns that are no longer published are removed. Netlify deploys the commit itself. */
export async function publishToGitHub(tok: string, repo: string, branch: string, files: Files, owned: (p: string) => boolean, by: string) {
  const gh = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { ...init, headers: { Authorization: `Bearer ${tok}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "imi-publish-site", ...(init.headers || {}) } });
    if (!r.ok) throw new Error(`GitHub refused ${init.method || "GET"} ${path.split("?")[0]} (${r.status}): ` + (await r.text()).slice(0, 160));
    return r.json();
  };
  const ref = await gh(`/git/ref/heads/${branch}`), head = ref.object.sha;
  const commit = await gh(`/git/commits/${head}`);
  const tree = await gh(`/git/trees/${commit.tree.sha}?recursive=1`);
  if (tree.truncated) throw new Error("The website repo is too large to read in one go.");
  const existing: Record<string, string> = {};
  for (const t of tree.tree) if (t.type === "blob" && t.path.startsWith("site/")) existing[t.path.slice(4)] = t.sha;
  const b64 = (u8: Uint8Array) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const entries: { path: string; mode: string; type: string; sha: string | null }[] = [];
  for (const [path, body] of Object.entries(files)) {
    const bytes = typeof body === "string" ? enc.encode(body) : body;
    const head_ = enc.encode(`blob ${bytes.length}\0`), all = new Uint8Array(head_.length + bytes.length); all.set(head_); all.set(bytes, head_.length);
    if (existing[path] === await sha1(all)) continue; // unchanged
    const blob = await gh("/git/blobs", { method: "POST", body: JSON.stringify({ content: b64(bytes), encoding: "base64" }) });
    entries.push({ path: "site" + path, mode: "100644", type: "blob", sha: blob.sha });
  }
  for (const path of Object.keys(existing)) if (owned(path) && !(path in files)) entries.push({ path: "site" + path, mode: "100644", type: "blob", sha: null });
  if (!entries.length) return { changed: 0, commit: head };
  const nt = await gh("/git/trees", { method: "POST", body: JSON.stringify({ base_tree: commit.tree.sha, tree: entries }) });
  const nc = await gh("/git/commits", { method: "POST", body: JSON.stringify({ message: `Website: blog and projects published by ${by}`, tree: nt.sha, parents: [head] }) });
  await gh(`/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: nc.sha }) });
  return { changed: entries.length, commit: nc.sha };
}

async function serve(req: Request) {
  if (req.method === "OPTIONS") return json("ok");
  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); key = k.default || (Object.values(k)[0] as string) || key; } catch { /* legacy */ }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  // who is asking: an admin/manager signed in to the app, or the daily job
  const cron = Deno.env.get("CRON_SECRET"), given = req.headers.get("x-cron-secret");
  let by = "daily job";
  if (!(cron && given && given === cron)) {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = token ? await db.auth.getUser(token) : { data: null as any };
    if (!u?.user) return json({ error: "Please sign in again." }, 401);
    const { data: m } = await db.from("members").select("name, role").eq("user_id", u.user.id).eq("active", true).maybeSingle();
    if (!m || !["admin", "manager"].includes(m.role)) return json({ error: "Only admins and managers can publish the website." }, 403);
    by = m.name;
  }
  const site = (Deno.env.get("SITE_URL") || "https://imidesign.in").replace(/\/+$/, "");
  const ghToken = Deno.env.get("GITHUB_TOKEN"), ghRepo = Deno.env.get("GITHUB_REPO") || "", ghBranch = Deno.env.get("GITHUB_BRANCH") || "main";
  const token = Deno.env.get("NETLIFY_TOKEN"), siteId = Deno.env.get("NETLIFY_SITE_ID");
  if (!dry && !(ghToken && ghRepo) && (!token || !siteId)) return json({ error: "Publishing isn't set up yet: add GITHUB_TOKEN and GITHUB_REPO (or NETLIFY_TOKEN and NETLIFY_SITE_ID) in Supabase secrets (see the setup guide)." }, 500);
  const api = Deno.env.get("NETLIFY_API_URL") || "https://api.netlify.com/api/v1";
  const nf = (path: string, init: RequestInit = {}) => fetch(api + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
  const log = (status: string, message: string, files = 0) => dry ? Promise.resolve() : db.from("site_publishes").insert({ status, message, files, by_name: by });

  try {
    const { data: rows, error } = await db.from("blog_posts").select("*").eq("status", "published").lte("publish_at", new Date().toISOString());
    if (error) throw new Error(error.message);
    // projects are optional: if the table hasn't been created yet, the project pages from the website upload are left alone
    const pr = await db.from("site_projects").select("*").eq("status", "published");
    const projRows = pr.error ? null : (pr.data || []);
    const [shell, data] = await Promise.all([
      fetch(site + "/_tpl/blog-shell.html").then((r) => { if (!r.ok) throw new Error("Couldn't read the website's blog layout (" + site + "/_tpl/blog-shell.html). Upload the latest website first."); return r.text(); }),
      fetch(site + "/_tpl/site.json").then((r) => { if (!r.ok) throw new Error("Couldn't read " + site + "/_tpl/site.json"); return r.json(); }),
    ]);
    // images uploaded from the app live in Supabase storage; copy them onto the website so pages don't depend on it
    const storagePrefix = url + "/storage/v1/object/public/site-media/";
    const media: Record<string, string> = {};
    const localiseTo = (dir: string) => (u?: string | null) => { if (!u || !u.startsWith(storagePrefix)) return u; const name = u.slice(storagePrefix.length).replace(/[^\w.\-]/g, "_"); media[dir + name] = u; return dir + name; };
    const localise = localiseTo("/blog/media/");
    const inBody = (html: string, loc: (u: string) => string | null | undefined) => String(html || "").replace(new RegExp(storagePrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^\"')\\s]+", "g"), (m: string) => loc(m)!);
    const posts: Post[] = (rows || []).map((r: any) => ({ ...r, tags: r.tags || [], services: r.services || [], cover_url: localise(r.cover_url),
      body_html: inBody(r.body_html, localise) }));
    const files: Files = renderBlog(posts, shell, data);
    let projects: Project[] = [];
    if (projRows) {
      const lp = localiseTo("/projects/media/");
      projects = projRows.map((r: any) => ({ ...r, services: r.services || [], facts: r.facts || [], faqs: r.faqs || [], cover_url: lp(r.cover_url), body_html: inBody(r.body_html, lp) }));
      Object.assign(files, renderProjects(projects, shell, data));
    }
    for (const [path, src] of Object.entries(media)) { const r = await fetch(src); if (!r.ok) throw new Error("Couldn't copy image " + src); files[path] = new Uint8Array(await r.arrayBuffer()); }
    if (dry) return json({ dry: true, posts: posts.length, projects: projects.length, files: Object.keys(files).sort() });

    if (ghToken && ghRepo) {
      const r = await publishToGitHub(ghToken, ghRepo, ghBranch, files, (p) => isRendered(p) && (!!projRows || !(p.startsWith("/projects/") || p === "/sitemap-projects.xml")), by);
      const msg = `${posts.length} article${posts.length === 1 ? "" : "s"}${projRows ? ` and ${projects.length} project${projects.length === 1 ? "" : "s"}` : ""} live; ` +
        (r.changed ? `${r.changed} file${r.changed === 1 ? "" : "s"} changed, on the website in about a minute` : "nothing had changed");
      await log("published", msg, r.changed);
      return json({ ok: true, state: "ready", commit: r.commit, posts: posts.length, uploaded: r.changed, message: msg });
    }

    // merge with what's live: keep every other file, replace the blog
    const cur = await nf(`/sites/${siteId}/files`); if (!cur.ok) throw new Error("Netlify didn't accept the token or site ID (" + cur.status + ")");
    const live: { path: string; sha: string }[] = await cur.json();
    const digest: Record<string, string> = {}, bySha: Record<string, Uint8Array> = {}, byShaPath: Record<string, string> = {};
    const owned = (p: string) => isRendered(p) && (projRows || !(p.startsWith("/projects/") || p === "/sitemap-projects.xml"));
    for (const f of live) if (!owned(f.path) && !(f.path in files)) digest[f.path] = f.sha;
    for (const [path, body] of Object.entries(files)) { const bytes = typeof body === "string" ? enc.encode(body) : body; const h = await sha1(bytes); digest[path] = h; bySha[h] = bytes; byShaPath[h] = path; }
    const dep = await nf(`/sites/${siteId}/deploys`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: digest, title: `Blog published by ${by}` }) });
    if (!dep.ok) throw new Error("Netlify refused the deploy (" + dep.status + "): " + (await dep.text()).slice(0, 200));
    const d = await dep.json();
    for (const h of d.required || []) {
      if (!bySha[h]) throw new Error("Netlify asked for a file this function doesn't have: " + h);
      const path = byShaPath[h].split("/").map(encodeURIComponent).join("/");
      let ok = false;
      for (let t = 0; t < 3 && !ok; t++) ok = (await nf(`/deploys/${d.id}/files${path}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: bySha[h] as BodyInit })).ok;
      if (!ok) throw new Error("Couldn't upload " + byShaPath[h]);
    }
    let state = d.state || "";
    for (let i = 0; i < 15 && !["ready", "error"].includes(state); i++) { await new Promise((r) => setTimeout(r, 1000)); state = (await (await nf(`/deploys/${d.id}`)).json()).state; }
    if (state === "error") throw new Error("Netlify reported an error while processing the deploy.");
    const msg = `${posts.length} article${posts.length === 1 ? "" : "s"}${projRows ? ` and ${projects.length} project${projects.length === 1 ? "" : "s"}` : ""} live; ${(d.required || []).length} file${(d.required || []).length === 1 ? "" : "s"} uploaded`;
    await log(state === "ready" ? "published" : "processing", msg, (d.required || []).length);
    return json({ ok: true, state, deploy_id: d.id, posts: posts.length, uploaded: (d.required || []).length, message: msg });
  } catch (e) {
    await log("failed", (e as Error).message);
    return json({ error: (e as Error).message }, 502);
  }
}

if (!Deno.env.get("PL_RENDER_CLI")) Deno.serve(serve);
