// Drawing sheets: puts a diagram on a proper engineering sheet (A0, A1, A2 or A3, landscape) with a border, zone grid,
// the firm's title block, revision table, notes and drawing number. One sheet model (paper millimetres, y down) is
// rendered both as SVG (for printing / saving as PDF from the browser) and as an AutoCAD R12 DXF at 1:1 paper size.
import { extents, LAYERS } from "./riserdwg.js";

export const PAPER = { a0: [1189, 841, "A0"], a1: [841, 594, "A1"], a2: [594, 420, "A2"], a3: [420, 297, "A3"] };
const NAVY = "#0e1a2b", RED = "#d71920", INK = "#1d2733", MUTED = "#5d6672", RULE = "#9aa3ad";

/** build one sheet. d = diagram { model, title, note }; o = { size, index, total, meta } */
export function sheetModel(d, o) {
  const [W, H, label] = PAPER[o.size] || PAPER.a1;
  const m = o.meta || {};
  const k = Math.min(1.12, Math.max(0.62, W / 841));          // scale of the title block and text with the paper
  const items = [];
  const L = (x1, y1, x2, y2, w = 0.25, c = INK, layer = "S-BORD") => items.push({ t: "line", x1, y1, x2, y2, w, c, layer });
  const R = (x, y, w, h, lw = 0.25, c = INK, layer = "S-BORD") => { L(x, y, x + w, y, lw, c, layer); L(x + w, y, x + w, y + h, lw, c, layer); L(x + w, y + h, x, y + h, lw, c, layer); L(x, y + h, x, y, lw, c, layer); };
  const F = (x, y, w, h, c, layer = "S-FILL") => items.push({ t: "fill", x, y, w, h, c, layer });
  const T = (x, y, s, size, opt = {}) => items.push({ t: "text", x, y, s: String(s ?? ""), size, weight: opt.weight || 400, c: opt.c || INK, anchor: opt.anchor || "start", font: opt.font || "sans", layer: opt.layer || "S-TEXT" });
  const wrap = (s, width, size) => { const per = Math.max(8, Math.floor(width / (size * 0.52))); const out = []; for (const para of String(s || "").split("\n")) { let line = ""; for (const w of para.split(/\s+/)) { if ((line + " " + w).trim().length > per) { if (line) out.push(line); line = w; } else line = (line + " " + w).trim(); } out.push(line); } return out; };

  // frames: 20 mm binding edge on the left, 10 mm elsewhere (7 mm on A3)
  const ml = o.size === "a3" ? 15 : 20, mo = o.size === "a3" ? 7 : 10, zone = 5 * k;
  const ox = ml, oy = mo, ow = W - ml - mo, oh = H - 2 * mo;
  R(ox, oy, ow, oh, 0.7);
  const ix = ox + zone, iy = oy + zone, iw = ow - 2 * zone, ih = oh - 2 * zone;
  R(ix, iy, iw, ih, 0.35);
  // zone grid: numbers along the top and bottom, letters down the sides
  const nx = Math.max(4, Math.round(iw / 100)), ny = Math.max(3, Math.round(ih / 100));
  for (let i = 0; i <= nx; i++) { const x = ix + iw * i / nx; L(x, oy, x, iy, 0.25); L(x, iy + ih, x, oy + oh, 0.25); if (i < nx) { const cx = ix + iw * (i + 0.5) / nx; T(cx, oy + zone * 0.72, i + 1, 2.6 * k, { anchor: "middle", c: MUTED }); T(cx, iy + ih + zone * 0.72, i + 1, 2.6 * k, { anchor: "middle", c: MUTED }); } }
  for (let j = 0; j <= ny; j++) { const y = iy + ih * j / ny; L(ox, y, ix, y, 0.25); L(ix + iw, y, ox + ow, y, 0.25); if (j < ny) { const cy = iy + ih * (j + 0.5) / ny + 1; const ch = String.fromCharCode(65 + j); T(ox + zone / 2, cy, ch, 2.6 * k, { anchor: "middle", c: MUTED }); T(ix + iw + zone / 2, cy, ch, 2.6 * k, { anchor: "middle", c: MUTED }); } }

  // title block: a strip down the right-hand side
  const sw = Math.min(200 * k, iw * 0.36), sx = ix + iw - sw, pad = 3 * k;
  L(sx, iy, sx, iy + ih, 0.5);
  let y = iy + ih;                         // build from the bottom up
  const cell = (x, yy, w, h, cap, val, vs = 3.6 * k, opt = {}) => { R(x, yy, w, h, 0.25); T(x + pad * 0.7, yy + 3.2 * k, cap, 2.1 * k, { c: MUTED }); T(x + pad * 0.7, yy + h - pad * 0.9, val, vs, { weight: opt.weight || 600, font: opt.font }); };
  // drawing number and revision
  const hNo = 17 * k; y -= hNo;
  const revW = sw * 0.2;
  cell(sx, y, sw - revW, hNo, "Drawing number", m.number || "—", Math.min(5.2 * k, (sw - revW - 2 * pad) / Math.max(10, String(m.number || "").length) * 1.75), { weight: 700, font: "mono" });
  cell(sx + sw - revW, y, revW, hNo, "Revision", m.rev || "P01", 5.2 * k, { weight: 700, font: "mono" });
  // scale, size, date / drawn, checked, approved
  const hRow = 10 * k, cw = sw / 3;
  y -= hRow; [["Drawn", m.drawn], ["Checked", m.checked], ["Approved", m.approved]].forEach(([c, v], i) => cell(sx + cw * i, y, cw, hRow, c, v || "", 2.9 * k));
  y -= hRow; [["Scale", "NTS"], ["Sheet", `${label} · ${o.index + 1} of ${o.total}`], ["Date", m.date || ""]].forEach(([c, v], i) => cell(sx + cw * i, y, cw, hRow, c, v, 2.9 * k));
  // drawing title
  const tl = wrap(d.title, sw - 2 * pad, 4.6 * k).slice(0, 3);
  const hTitle = 9 * k + tl.length * 6 * k; y -= hTitle;
  R(sx, y, sw, hTitle, 0.25); T(sx + pad, y + 3.6 * k, "Drawing title", 2.1 * k, { c: MUTED });
  tl.forEach((s, i) => T(sx + pad, y + 10 * k + i * 6 * k, s, 4.6 * k, { weight: 700, c: NAVY }));
  // consultant: navy band with the wordmark
  const hBrand = 34 * k; y -= hBrand;
  F(sx, y, sw, hBrand, NAVY);
  const words = String(m.firm || "IMI Design").toUpperCase().split(/\s+/);
  T(sx + pad * 1.4, y + 11.5 * k, words[0], 8.5 * k, { weight: 800, c: "#ffffff", layer: "S-BRANDW" });
  if (words.length > 1) T(sx + pad * 1.4 + words[0].length * 8.5 * k * 0.62 + 1.8 * k, y + 11.5 * k, words.slice(1).join(" "), 8.5 * k, { weight: 800, c: RED, layer: "S-BRAND" });
  F(sx + pad * 1.4, y + 14.5 * k, 22 * k, 0.9 * k, RED, "S-BRAND");
  wrap(m.tagline || "MEP Engineering", sw - 3 * pad, 2.5 * k).slice(0, 1).forEach(s => T(sx + pad * 1.4, y + 19.5 * k, s, 2.5 * k, { c: "#c9d3de", layer: "S-BRANDW" }));
  T(sx + pad * 1.4, y + 25 * k, m.address || "", 2.3 * k, { c: "#c9d3de", layer: "S-BRANDW" });
  T(sx + pad * 1.4, y + 29.5 * k, [m.phone, m.email, m.website].filter(Boolean).join("  ·  "), 2.3 * k, { c: "#c9d3de", layer: "S-BRANDW" });
  // client and project
  const hProj = 26 * k; y -= hProj;
  R(sx, y, sw, hProj, 0.25);
  T(sx + pad, y + 3.6 * k, "Client", 2.1 * k, { c: MUTED }); T(sx + pad, y + 8.4 * k, m.client || "—", 3.2 * k, { weight: 600 });
  T(sx + pad, y + 13.2 * k, "Project", 2.1 * k, { c: MUTED });
  wrap([m.project, m.location].filter(Boolean).join(", ") || "—", sw - 2 * pad, 3.2 * k).slice(0, 2).forEach((s, i) => T(sx + pad, y + 18 * k + i * 4.4 * k, s, 3.2 * k, { weight: 600 }));
  // status stamp
  const hStat = 12 * k; y -= hStat;
  R(sx, y, sw, hStat, 0.25); T(sx + pad, y + 3.6 * k, "Status", 2.1 * k, { c: MUTED });
  T(sx + pad, y + 9.4 * k, m.status || "S2 · Suitable for information", 3.6 * k, { weight: 700, c: /^A|^CR/.test(m.status || "") ? "#15803d" : RED });
  // signature and seal
  const hSig = 24 * k; y -= hSig;
  R(sx, y, sw, hSig, 0.25); L(sx + sw / 2, y, sx + sw / 2, y + hSig, 0.25);
  T(sx + pad, y + 3.6 * k, "Engineer's signature and seal", 2.1 * k, { c: MUTED }); T(sx + sw / 2 + pad, y + 3.6 * k, "Client / architect approval", 2.1 * k, { c: MUTED });
  // revisions table
  const revs = (m.revs || []).slice(-5), hr = 5.5 * k, hRevs = 6 * k + hr * Math.max(3, revs.length) + hr; y -= hRevs;
  R(sx, y, sw, hRevs, 0.25); T(sx + pad, y + 3.6 * k, "Revisions", 2.1 * k, { c: MUTED });
  const cols = [0, 0.12, 0.32, 0.86].map(f => sx + sw * f);
  const hy = y + 6 * k;
  L(sx, hy, sx + sw, hy, 0.18); ["Rev", "Date", "Description", "By"].forEach((h, i) => T(cols[i] + 1.5 * k, hy + hr - 1.6 * k, h, 2.3 * k, { weight: 700 }));
  for (let r = 0; r <= Math.max(3, revs.length); r++) L(sx, hy + hr * (r + 1), sx + sw, hy + hr * (r + 1), 0.13, RULE);
  cols.slice(1).forEach(x => L(x, hy, x, y + hRevs, 0.13, RULE));
  revs.slice().reverse().forEach((rv, r) => { const yy = hy + hr * (r + 2) - 1.6 * k; T(cols[0] + 1.5 * k, yy, rv.rev, 2.3 * k, { font: "mono" }); T(cols[1] + 1.5 * k, yy, rv.date, 2.3 * k); T(cols[2] + 1.5 * k, yy, String(rv.description || "").slice(0, 46), 2.3 * k); T(cols[3] + 1.5 * k, yy, rv.by || "", 2.3 * k); });
  // notes fill the rest of the strip
  const top = iy, hNotes = y - top;
  R(sx, top, sw, hNotes, 0.25);
  T(sx + pad, top + 5 * k, "Notes", 3 * k, { weight: 700, c: NAVY });
  let ny2 = top + 11 * k;
  (m.notes || []).forEach((nt, i) => { const ls = wrap(nt, sw - 2 * pad - 5 * k, 2.5 * k); ls.forEach((s, j) => { if (ny2 < top + hNotes - 3 * k) { if (j === 0) T(sx + pad, ny2, `${i + 1}.`, 2.5 * k, { c: MUTED }); T(sx + pad + 5 * k, ny2, s, 2.5 * k); } ny2 += 3.6 * k; }); ny2 += 1.2 * k; });

  // the drawing, scaled to fit the space left of the strip
  const ax = ix + 10 * k, ay = iy + 10 * k, aw = sx - ix - 20 * k, ah = ih - 20 * k;
  const e = extents(d.model.items), dw = e.x1 - e.x0 || 1, dh = e.y1 - e.y0 || 1;
  const s = Math.min(aw / dw, ah / dh);
  const offx = ax + (aw - dw * s) / 2, offy = ay + (ah - dh * s) / 2;
  const X = x => offx + (x - e.x0) * s, Y = yy => offy + (e.y1 - yy) * s;
  const lw = layer => Math.min(0.6, Math.max(0.13, ((LAYERS[layer] || [7, 15])[1] || 15) * s * 0.9));
  for (const it of d.model.items) {
    const Ld = LAYERS[it.layer] || [7, 15];
    if (it.t === "line") items.push({ t: "line", x1: X(it.x1), y1: Y(it.y1), x2: X(it.x2), y2: Y(it.y2), w: lw(it.layer), c: Ld[2] || INK, dash: !!Ld[3], layer: it.layer });
    else if (it.t === "circle") items.push({ t: "circle", x: X(it.x), y: Y(it.y), r: it.r * s, w: lw(it.layer), c: Ld[2] || INK, fill: it.fill, layer: it.layer });
    else if (it.t === "text") items.push({ t: "text", x: X(it.x), y: Y(it.y), s: it.s, size: it.h * s * 1.12, weight: 400, c: INK, anchor: it.align === "center" ? "middle" : it.align === "right" ? "end" : "start", font: "sans", layer: it.layer });
  }
  return { W, H, items, label, title: d.title };
}

// ------------------------------------------------------------------ SVG (paper millimetres)
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONTS = { sans: "Arial, Helvetica, sans-serif", mono: "'Courier New', monospace" };
export function sheetSvg(sh) {
  const f = v => (+v).toFixed(2);
  const out = sh.items.map(it => {
    if (it.t === "line") return `<line x1="${f(it.x1)}" y1="${f(it.y1)}" x2="${f(it.x2)}" y2="${f(it.y2)}" stroke="${it.c}" stroke-width="${f(it.w)}"${it.dash ? ` stroke-dasharray="${f(it.w * 9)} ${f(it.w * 5)}"` : ""}/>`;
    if (it.t === "circle") return `<circle cx="${f(it.x)}" cy="${f(it.y)}" r="${f(it.r)}" stroke="${it.c}" stroke-width="${f(it.w)}" fill="${it.fill ? it.c : "none"}"/>`;
    if (it.t === "fill") return `<rect x="${f(it.x)}" y="${f(it.y)}" width="${f(it.w)}" height="${f(it.h)}" fill="${it.c}"/>`;
    if (it.t === "text") return `<text x="${f(it.x)}" y="${f(it.y)}" font-size="${f(it.size)}" font-weight="${it.weight}" fill="${it.c}" text-anchor="${it.anchor}" font-family="${FONTS[it.font] || FONTS.sans}">${esc(it.s)}</text>`;
    return "";
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sh.W}mm" height="${sh.H}mm" viewBox="0 0 ${sh.W} ${sh.H}" stroke-linecap="round"><rect width="${sh.W}" height="${sh.H}" fill="#fff"/>${out.join("")}</svg>`;
}

// ------------------------------------------------------------------ DXF (R12), sheets side by side at 1:1 paper size
const ascii = s => String(s).replace(/Ø/g, "%%c").replace(/°/g, "%%d").replace(/²/g, "2").replace(/Φ/g, "ph").replace(/³/g, "3").replace(/×/g, "x").replace(/[–—]/g, "-").replace(/·/g, "-").replace(/→/g, "->").replace(/[^\x20-\x7e%]/g, "");
const SHEET_LAYERS = { "S-BORD": 7, "S-TEXT": 7, "S-FILL": 5, "S-BRAND": 1, "S-BRANDW": 7 };
export function sheetsDxf(sheets) {
  const L = [], p = (c, v) => L.push(String(c), String(v)), f = v => (+v).toFixed(2);
  const used = [...new Set(sheets.flatMap(s => s.items.map(i => i.layer)))];
  const W = sheets.reduce((a, s) => a + s.W + 50, 0), H = Math.max(...sheets.map(s => s.H));
  p(0, "SECTION"); p(2, "HEADER"); p(9, "$ACADVER"); p(1, "AC1009"); p(9, "$INSUNITS"); p(70, 4); p(9, "$EXTMIN"); p(10, 0); p(20, 0); p(9, "$EXTMAX"); p(10, f(W)); p(20, f(H)); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "TABLES");
  p(0, "TABLE"); p(2, "LTYPE"); p(70, 2); p(0, "LTYPE"); p(2, "CONTINUOUS"); p(70, 0); p(3, "Solid line"); p(72, 65); p(73, 0); p(40, 0);
  p(0, "LTYPE"); p(2, "DASHED"); p(70, 0); p(3, "Dashed __ __"); p(72, 65); p(73, 2); p(40, 4); p(49, 2.6); p(49, -1.4); p(0, "ENDTAB");
  p(0, "TABLE"); p(2, "STYLE"); p(70, 1); p(0, "STYLE"); p(2, "STANDARD"); p(70, 0); p(40, 0); p(41, 1); p(50, 0); p(71, 0); p(42, 2.5); p(3, "arial.ttf"); p(4, ""); p(0, "ENDTAB");
  p(0, "TABLE"); p(2, "LAYER"); p(70, used.length);
  for (const l of used) { const Ld = LAYERS[l]; p(0, "LAYER"); p(2, l); p(70, 0); p(62, SHEET_LAYERS[l] ?? (Ld ? Ld[0] : 7)); p(6, Ld && Ld[3] ? "DASHED" : "CONTINUOUS"); }
  p(0, "ENDTAB"); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "ENTITIES");
  let dx = 0;
  for (const sh of sheets) {
    const X = x => dx + x, Y = y => sh.H - y;
    for (const it of sh.items) {
      if (it.t === "line") { p(0, "LINE"); p(8, it.layer); p(10, f(X(it.x1))); p(20, f(Y(it.y1))); p(30, 0); p(11, f(X(it.x2))); p(21, f(Y(it.y2))); p(31, 0); }
      else if (it.t === "circle") { p(0, "CIRCLE"); p(8, it.layer); p(10, f(X(it.x))); p(20, f(Y(it.y))); p(30, 0); p(40, f(it.r)); }
      else if (it.t === "fill") { const x0 = X(it.x), x1 = X(it.x + it.w), y0 = Y(it.y), y1 = Y(it.y + it.h); p(0, "SOLID"); p(8, it.layer); p(10, f(x0)); p(20, f(y0)); p(30, 0); p(11, f(x1)); p(21, f(y0)); p(31, 0); p(12, f(x0)); p(22, f(y1)); p(32, 0); p(13, f(x1)); p(23, f(y1)); p(33, 0); }
      else if (it.t === "text" && it.s) {
        const h = it.anchor === "middle" ? 1 : it.anchor === "end" ? 2 : 0;
        p(0, "TEXT"); p(8, it.layer); p(10, f(X(it.x))); p(20, f(Y(it.y))); p(30, 0); p(40, f(it.size * 0.72)); p(1, ascii(it.s));
        if (h) { p(72, h); p(11, f(X(it.x))); p(21, f(Y(it.y))); p(31, 0); }
      }
    }
    dx += sh.W + 50;
  }
  p(0, "ENDSEC"); p(0, "EOF");
  return L.join("\r\n") + "\r\n";
}
