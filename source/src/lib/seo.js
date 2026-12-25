// Blog helpers: Markdown, web addresses (slugs) and an SEO checklist for each article.
import { marked } from "marked";

marked.setOptions({ gfm: true, breaks: false });
export const mdToHtml = md => marked.parse(String(md || ""));

export const slugify = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "post";

export const SITE = "https://imidesign.in";
// the website's service pages (keep in step with SERVICES in the website's content.py)
const SERVICES_ON_SITE = [
  ["/services/mep-design/", "MEP design"], ["/services/electrical-design/", "Electrical design"], ["/services/plumbing-design/", "Plumbing design"],
  ["/services/hvac-design/", "HVAC design"], ["/services/fire-protection-design/", "Fire protection design"], ["/services/infrastructure-design/", "Infrastructure design"],
  ["/marine/", "Marine and Subsea Engineering"]
];
export const SITE_PAGES = [...SERVICES_ON_SITE, ["/services/", "All services"], ["/tools/", "Free calculators"], ["/mep-consultants-goa/", "MEP consultants in Goa"],
  ["/about/", "About us"], ["/contact/", "Contact"]];
export const SERVICE_PATHS = SERVICES_ON_SITE.map(([p, l]) => [p.slice(1), l]);
export const CATEGORIES = ["MEP & Fire", "BIM", "Structural & PEB", "Goa Projects"];

const textOf = html => String(html || "").replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;|&rsquo;/g, "'").replace(/&amp;/g, "&").replace(/&[a-z#0-9]+;/gi, " ");
export const wordCount = html => textOf(html).split(/\s+/).filter(Boolean).length;
const brandTitle = t => (t.length <= 47 ? `${t} | IMI Design` : t);

/** checks shown beside the editor: [ok, label, hint] */
export function seoChecks(p) {
  const html = mdToHtml(p.body_md);
  const title = brandTitle(p.seo_title || p.title || "");
  const desc = p.excerpt || "";
  const kw = String(p.keywords || "").split(",")[0].trim().toLowerCase();
  const first = (textOf(html).trim().split(/\s+/).slice(0, 120).join(" ")).toLowerCase();
  const words = wordCount(html);
  const links = (html.match(/<a href="\//g) || []).length;
  const imgs = html.match(/<img [^>]*>/g) || [];
  const noAlt = imgs.filter(i => !/alt="[^"]+"/.test(i)).length;
  const h2 = (html.match(/<h2[ >]/g) || []).length;
  const h1 = (html.match(/<h1[ >]/g) || []).length;
  return [
    [title.length >= 30 && title.length <= 60, `Page title ${title.length} characters`, "Aim for 30–60 so Google shows it in full."],
    [desc.length >= 110 && desc.length <= 160, `Meta description ${desc.length} characters`, "Aim for 110–160 characters that sum up the article."],
    [!!kw, "Focus keyword set", "Put the main search phrase first in Keywords, e.g. \"MEP consultant Goa\"."],
    [!!kw && title.toLowerCase().includes(kw), "Focus keyword in the title", "Use the exact phrase in the title or SEO title."],
    [!!kw && desc.toLowerCase().includes(kw), "Focus keyword in the description", "Mention the phrase in the meta description."],
    [!!kw && first.includes(kw), "Focus keyword near the start", "Use it in the first paragraph."],
    [words >= 600, `${words} words`, "Detailed articles of 600+ words rank better."],
    [h2 >= 2 && h1 === 0, `${h2} section headings`, h1 ? "Don't use # (H1) in the body; the title is the H1. Use ## for sections." : "Break the article into sections with ## headings."],
    [links >= 2, `${links} links to your own pages`, "Link to at least two service pages or articles (use Insert link)."],
    [!!p.cover_url && !!String(p.cover_alt || "").trim(), "Cover image with alt text", "Add a cover image and describe it for search engines and screen readers."],
    [noAlt === 0, imgs.length ? `${imgs.length - noAlt} of ${imgs.length} images have alt text` : "No images in the text", "Every image needs a short description (alt text)."],
    [/^[a-z0-9-]{3,80}$/.test(p.slug || ""), "Clean web address", "Lowercase words separated by hyphens."],
  ];
}
export const seoScore = p => { const c = seoChecks(p); return Math.round(100 * c.filter(x => x[0]).length / c.length); };
