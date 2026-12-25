// Riser (schematic) diagrams generated from calculation sheets: water supply risers, fire hydrant / sprinkler risers,
// fire alarm risers and electrical rising mains. Each builds a small drawing model in millimetres (levels at their real
// height, 1 m = 1000 units) that is rendered as SVG on the sheet and exported as an AutoCAD R12 DXF for the drafting team.
import * as C from "./mepcalc.js";
import * as EP from "./elecpoints.js";
import { hasFloors, levels as bLevels } from "./building.js";
const E_ELV = EP.ELV, E_ITEMS = EP.ITEMS;

const n = C.n;
// layer name, AutoCAD colour, SVG stroke width (mm on paper at 1:100 is 1/100 of units, so widths are in units)
// [AutoCAD colour, SVG stroke width, SVG colour (optional), dashed (optional)]
export const LAYERS = {
  "M-LEVEL": [8, 12, null, true], "M-TEXT": [7, 0], "P-PIPE": [5, 45], "F-PIPE": [1, 45], "F-SPRK": [1, 25], "F-ALRM": [3, 25], "E-POWR": [6, 45], "M-EQPT": [4, 25], "M-ANNO": [2, 15],
  // wiring diagrams: one layer per wire size, so each prints in its own colour (as in the legend)
  "E-W15": [5, 20, "#2563eb"], "E-W25": [6, 20, "#b026b8"], "E-W4": [3, 24, "#15803d"], "E-W6": [1, 28, "#dc2626"], "E-SUBM": [30, 40, "#ea580c"],
  "E-ELV": [8, 16, "#6b7280", true], "E-EARTH": [94, 22, "#0d9488", true], "E-SYMB": [7, 16], "M-HIDN": [8, 14, "#64748b", true], "M-BORD": [7, 30]
};
/** IEC 60617 earth symbol: a stem and three bars getting shorter, top at (x, y) */
function earthSym(M, x, y, layer = "E-EARTH") { M.line(x, y, x, y - 260, layer); M.line(x - 200, y - 260, x + 200, y - 260, layer); M.line(x - 130, y - 340, x + 130, y - 340, layer); M.line(x - 60, y - 420, x + 60, y - 420, layer); }
const wireLayer = mm => mm <= 1.5 ? "E-W15" : mm <= 2.5 ? "E-W25" : mm <= 4 ? "E-W4" : "E-W6";

const TS = 1.4;   // text scale, so labels stay legible when a tall riser is fitted to one A4 page
function model() {
  const items = [];
  const M = {
    items,
    line: (x1, y1, x2, y2, layer = "M-ANNO") => items.push({ t: "line", x1, y1, x2, y2, layer }),
    rect: (x, y, w, h, layer = "M-EQPT") => { M.line(x, y, x + w, y, layer); M.line(x + w, y, x + w, y + h, layer); M.line(x + w, y + h, x, y + h, layer); M.line(x, y + h, x, y, layer); },
    circle: (x, y, r, layer = "M-EQPT") => items.push({ t: "circle", x, y, r, layer }),
    text: (x, y, s, h = 220, align = "left", layer = "M-TEXT") => items.push({ t: "text", x, y, s: String(s), h: h * TS, align, layer }),
    /** a labelled equipment box, text centred */
    box: (x, y, w, h, lines, layer = "M-EQPT", th = 200) => { const ls = [].concat(lines); w = Math.max(w, Math.max(...ls.map(t => String(t).length)) * th * TS * 0.6 + 300); M.rect(x, y, w, h, layer); ls.forEach((s, i) => M.text(x + w / 2, y + h / 2 + (ls.length - 1) * th * TS * 0.65 - i * th * TS * 1.3 - th * TS * 0.35, s, th, "center")); },
    /** a labelled round symbol */
    sym: (x, y, r, label, layer = "M-EQPT", th = 150) => { M.circle(x, y, r, layer); M.text(x, y - th * TS * 0.35, label, th, "center"); },
    /** a level line with its name and height */
    level: (y, name, x1, x2) => { M.line(x1, y, x2, y, "M-LEVEL"); M.text(x1, y + 80, `${name}`, 220, "left"); M.text(x1, y - 300, `${y >= 0 ? "+" : ""}${(y / 1000).toFixed(2)} m`, 180, "left"); }
  };
  return M;
}

export function extents(items) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const it of items) {
    if (it.t === "line") { take(it.x1, it.y1); take(it.x2, it.y2); }
    else if (it.t === "circle") { take(it.x - it.r, it.y - it.r); take(it.x + it.r, it.y + it.r); }
    else if (it.t === "text") { const w = it.s.length * it.h * 0.6; const xs = it.align === "center" ? it.x - w / 2 : it.align === "right" ? it.x - w : it.x; take(xs, it.y); take(xs + w, it.y + it.h); }
  }
  return { x0, y0, x1, y1 };
}

// ------------------------------------------------------------------ water supply riser (from the riser sheet)
function water(inp) {
  const o = C.riser(inp);
  if (!o.floors) return null;
  const M = model();
  const out = o.out * 1000, oh = n(inp.outlet_height) * 1000;
  const terrace = o.terrace * 1000;
  const X0 = -2500, X1 = 13000, RX = 5000;
  M.level(0, "Ground", X0, X1);
  for (const r of o.rows) M.level(r.level * 1000, `Floor ${r.floor}`, X0, X1);
  M.level(terrace, "Terrace", X0, X1);
  // overhead tank and header
  M.box(0, out, 3000, 1800, ["Overhead tank", "domestic"]);
  M.line(3000, out + 150, RX, out + 150, "P-PIPE");
  M.line(RX, out + 150, RX, out, "P-PIPE");
  M.text(3150, out + 300, `Header Ø${o.header.dn}`, 180);
  M.text(1500, out - 400, "From transfer pump", 160, "center");
  // riser, segment by segment
  const BL = RX + 1500;   // booster down line
  let y = out;
  for (const r of o.rows) {
    const yb = r.level * 1000 + oh;
    M.line(RX, y, RX, yb, "P-PIPE");
    M.text(RX + 150, (y + yb) / 2, `Ø${r.dn}`, 200);
    // branch to the flat
    if (r.low && o.booster) { M.line(BL, yb, RX + 3000, yb, "P-PIPE"); M.line(RX, yb, RX + 600, yb, "P-PIPE"); M.text(RX + 650, yb + 80, "capped", 130); }
    else M.line(RX, yb, RX + 3000, yb, "P-PIPE");
    let bx = RX + 3000;
    if (r.high) { M.sym(RX + 1800, yb, 250, "PRV", "M-EQPT", 120); }
    M.box(bx, yb - 500, 3000, 1000, [`Flat, Ø${o.branch.dn}`, `${r.p.toFixed(1)} m (${(r.p / 10.2).toFixed(2)} bar)`], "M-EQPT", 170);
    if (r.low) M.text(bx + 3200, yb - 80, o.booster ? "Fed by booster" : "Low pressure", 170);
    y = yb;
  }
  M.text(RX - 150, y - 500, `Typical of ${o.risers} riser${o.risers === 1 ? "" : "s"}`, 180, "right");
  if (o.booster) {
    // booster pump on the terrace with its own down line to the boosted floors
    const BX = BL - 700, lowB = Math.min(...o.rows.filter(r => r.low).map(r => r.level * 1000 + oh));
    M.sym(BX, out + 2500, 350, "BP", "M-EQPT", 160);
    M.line(3000, out + 900, BX, out + 900, "P-PIPE"); M.line(BX, out + 900, BX, out + 2150, "P-PIPE");
    M.line(BX + 350, out + 2500, BL, out + 2500, "P-PIPE"); M.line(BL, out + 2500, BL, lowB, "P-PIPE");
    M.text(BL + 200, out + 2400, `Booster ${o.booster.lps.toFixed(2)} L/s, +${o.booster.head.toFixed(1)} m`, 170);
    M.text(BL + 200, out + 2100, `Floors ${o.booster.floors.join(", ")} fed from the booster line`, 150);
  }
  return { model: M, title: "Water supply riser diagram", note: "Schematic, not to scale horizontally. Levels at true height." };
}

// ------------------------------------------------------------------ fire hydrant and sprinkler riser (from the NBCS requirements sheet)
function fire(inp) {
  const o = C.fireReq(inp);
  if (!o.r) return null;
  const ffh = n(inp.dwg_ffh) || 3;
  const above = Math.max(1, Math.round(n(inp.dwg_floors) || Math.floor(n(inp.height) / ffh) + 1));
  const below = Math.max(0, Math.round(inp.dwg_basements === "" || inp.dwg_basements == null ? (inp.basement ? 1 : 0) : n(inp.dwg_basements)));
  const M = model();
  const levels = [];   // [name, level mm, below ground, floor height mm]
  let terrace;
  if (hasFloors(inp.bldg)) { const L = bLevels(inp.bldg); L.floors.forEach(f => levels.push([f.name, f.level * 1000, f.level < 0, f.h * 1000])); terrace = L.roof * 1000; }
  else {
    for (let b = below; b >= 1; b--) levels.push([`Basement ${b}`, -b * ffh * 1000, true, ffh * 1000]);
    for (let f = 0; f < above; f++) levels.push([f === 0 ? "Ground" : `Floor ${f}`, f * ffh * 1000, false, ffh * 1000]);
    terrace = above * ffh * 1000;
  }
  const X0 = -3000, X1 = 13500, RX = 6000;
  levels.forEach(([nm, y]) => M.level(y, nm, X0, X1));
  M.level(terrace, "Terrace", X0, X1);
  const lowest = levels[0][1];
  const wet = o.r.wr || o.r.yh, dc = o.r.dc && !o.r.wr;
  const spr = o.r.spr, sprBasementOnly = typeof spr === "string" && /basement/i.test(spr);
  if (wet) {
    // pump room at the lowest level
    const HY = lowest + levels[0][3] - 700;   // pump delivery header, under the slab
    M.box(-2500, lowest + 300, 3000, 1600, ["Fire water tank", o.w ? `${Math.round(o.w.water / 1000)} m³` : ""]);
    M.line(500, lowest + 450, 3800, lowest + 450, "F-PIPE");
    [["MP"], ["SP"], ["JP"]].forEach(([s], i) => { const px = 1400 + i * 1200; M.line(px, lowest + 450, px, lowest + 650, "F-PIPE"); M.sym(px, lowest + 1000, 350, s, "M-EQPT", 160); M.line(px, lowest + 1350, px, HY, "F-PIPE"); });
    M.line(1400, HY, RX, HY, "F-PIPE");
    M.text(1400, lowest - 400, o.w ? `Pumps ${o.w.pump} L/min each at ${o.head.toFixed(0)} m; jockey to suit` : `Pump head ${o.head.toFixed(0)} m`, 170);
    M.text(1400, lowest - 700, "MP main, SP standby of equal capacity, JP jockey", 150);
    M.line(RX, HY, RX, terrace - 600, "F-PIPE");
    M.text(RX + 150, (lowest + terrace) / 2, `Wet riser Ø${o.main || 150}`, 220);
    M.sym(RX, terrace - 300, 220, "AV", "M-EQPT", 110);
    M.text(RX + 350, terrace - 380, "Air release valve", 150);
    // fire service inlet at ground
    M.line(RX, 400, X0 + 2800, 400, "F-PIPE"); M.sym(X0 + 2580, 400, 220, "FI", "M-EQPT", 110);
    M.text(X0 + 2300, 750, "Fire service inlet", 150);
    if (o.r.yh) { M.line(RX, 400, X1 - 800, 400, "F-PIPE"); M.text(X1 - 800, 550, "To yard hydrant ring", 170, "right"); }
  } else if (dc) {
    M.box(RX - 1600, terrace + 300, 3200, 1400, ["Terrace tank", "with terrace pump"]);
    M.line(RX, terrace + 300, RX, levels[0][1] + 900, "F-PIPE");
    M.text(RX + 150, (lowest + terrace) / 2, `Downcomer Ø${o.main || 100}`, 220);
  }
  // each floor: landing valve, hose reel, sprinkler valve
  levels.forEach(([nm, y, base, hh]) => {
    const yv = y + 900;
    if ((wet || dc) && (o.r.wr || o.r.dc)) { M.line(RX, yv, RX - 1200, yv, "F-PIPE"); M.sym(RX - 1450, yv, 250, "LV", "M-EQPT", 120); }
    if (o.r.reel) { M.line(RX, yv + 600, RX - 700, yv + 600, "F-PIPE"); M.sym(RX - 950, yv + 600, 250, "HR", "M-EQPT", 120); }
    if (spr && (!sprBasementOnly || base) && (wet || dc)) {
      M.line(RX, yv + 300, RX + 1500, yv + 300, "F-PIPE"); M.sym(RX + 1750, yv + 300, 250, "ICV", "M-EQPT", 100);
      M.line(RX + 2000, yv + 300, RX + 2400, yv + 300, "F-SPRK"); M.line(RX + 2400, yv + 300, RX + 2400, y + hh - 400, "F-SPRK");
      M.line(RX + 2400, y + hh - 400, X1 - 800, y + hh - 400, "F-SPRK");
      for (let x = RX + 3200; x < X1 - 800; x += 1600) M.line(x, y + hh - 400, x, y + hh - 650, "F-SPRK");
    }
  });
  M.text(X1 - 800, terrace + 600, `${o.level}: ${C.OCC[o.occ].label}`, 200, "right");
  return { model: M, title: "Fire hydrant and sprinkler riser diagram", note: "LV landing valve, HR hose reel, ICV installation control valve with flow switch, AV air release valve, FI fire service inlet. Schematic; levels at true height." };
}

// ------------------------------------------------------------------ fire alarm riser (from the alarm sheet)
function alarm(inp) {
  const o = C.alarm(inp);
  if (!o.floors.length) return null;
  const M = model();
  const H = 3000, X0 = -2500, X1 = 12000, CX = 3000;
  o.floors.forEach((f, i) => {
    const y = i * H;
    M.level(y, f.rep > 1 ? `${f.name} (× ${f.rep} floors)` : f.name, X0, X1);
    const det = o.areas.filter(a => (a.floor === f.name || (f.id && a.floor === f.id)) && !a.note).reduce((s, a) => s + a.det, 0);
    const snd = o.areas.filter(a => (a.floor === f.name || (f.id && a.floor === f.id))).reduce((s, a) => s + (a.snd || 0), 0);
    M.line(CX, y + 1200, CX + 1500, y + 1200, "F-ALRM");
    M.box(CX + 1500, y + 600, 6500, 1200, [`${det} detector${det === 1 ? "" : "s"}, ${f.mcp} call point${f.mcp === 1 ? "" : "s"}, ${snd} sounder${snd === 1 ? "" : "s"}`, `${f.zones} zone${f.zones === 1 ? "" : "s"}`], "M-EQPT", 190);
  });
  const topY = (o.floors.length - 1) * H + 1200;
  M.line(CX, 1200, CX, topY, "F-ALRM");
  M.box(-500, 300, 2500, 1500, ["Fire alarm", "panel"]);
  M.line(2000, 1050, CX, 1050, "F-ALRM"); M.line(CX, 1050, CX, 1200, "F-ALRM");
  M.text(CX - 150, topY + 300, inp.addressable || o.intl ? "Loop / riser cable, fire-rated" : "Zone cables, fire-rated", 180, "right");
  M.text(-500, -500, `Battery ${o.battery ? o.battery + " Ah" : "to be split"}; ${o.zones} zones in total`, 170);
  return { model: M, title: "Fire alarm riser diagram", note: "Floors drawn at equal spacing in the order listed on the sheet (first floor listed at the bottom)." };
}

// ------------------------------------------------------------------ electrical rising main (from the load sheet)
function elec(inp) {
  const o = C.elecLoad(inp);
  const floors = Math.max(0, Math.round(n(inp.dwg_floors)));
  if (!o.md) return null;
  const M = model();
  const H = 3000, X0 = -3000, X1 = 15000, BX = 6000;
  const inc = C.BREAKERS.find(b => b >= o.amps) || Math.ceil(o.amps / 100) * 100;
  // tap-off levels: the building's floors above ground when set, else evenly spaced
  const taps = [];
  if (hasFloors(inp.bldg)) { const L = bLevels(inp.bldg); L.floors.forEach(f => { M.level(f.level * 1000, f.name, X0, X1); if (f.level > 0) taps.push([f.name, f.level * 1000]); }); M.level(L.roof * 1000, "Terrace", X0, X1); }
  else { M.level(0, "Ground", X0, X1); for (let f = 1; f <= floors; f++) { M.level(f * H, `Floor ${f}`, X0, X1); taps.push([`Floor ${f}`, f * H]); } if (floors) M.level((floors + 1) * H, "Terrace", X0, X1); }
  // supply side
  if (o.lt) { M.box(-2800, 1000, 2600, 1000, ["LT supply", "from utility"], "E-POWR", 150); } else { M.sym(-1500, 1500, 450, "TX", "E-POWR", 170); M.text(-1500, 2150, o.tx ? `${o.tx} kVA` : "HT supply", 170, "center"); }
  if (o.dg) { M.sym(-1500, -1200, 450, "DG", "E-POWR", 170); M.text(-1500, -1950, `${o.dg} kVA DG`, 170, "center"); }
  M.box(0, 500, 3500, 2000, ["Main LT panel", `${inc} A incomer`, o.dg ? "AMF changeover" : ""], "E-POWR", 180);
  M.line(-1050, 1500, 0, 1500, "E-POWR");
  if (o.dg) { M.line(-1050, -1200, -500, -1200, "E-POWR"); M.line(-500, -1200, -500, 1000, "E-POWR"); M.line(-500, 1000, 0, 1000, "E-POWR"); }
  // essential and general outgoing
  const ess = o.rows.filter(x => x.essential);
  ess.forEach((x, i) => { const y = 400 - i * 600; M.line(3500, 900, 4200, 900, "E-POWR"); M.line(4200, 900, 4200, y - 900, "E-POWR"); M.line(4200, y - 900, 5200, y - 900, "E-POWR"); M.text(5300, y - 980, `${x.name || "Essential load"} (${x.conn.toFixed(1)} kW)`, 160); });
  if (taps.length) {
    const topT = Math.max(...taps.map(t => t[1]));
    M.line(3500, 2000, BX, 2000, "E-POWR");
    M.line(BX, 2000, BX, topT + 1500, "E-POWR");
    M.text(BX + 150, topT + 1700, `Rising main ${inc} A, ${taps.length} tap-offs`, 190);
    taps.forEach(([nm, yy]) => { const y = yy + 1200; M.line(BX, y, BX + 1500, y, "E-POWR"); M.box(BX + 1500, y - 450, 3800, 900, [`${nm} DB / meters`], "M-EQPT", 170); });
  }
  M.text(0, -2600, `Maximum demand ${o.md.toFixed(1)} kW, ${o.kva.toFixed(1)} kVA, ${Math.round(o.amps)} A`, 180);
  return { model: M, title: "Electrical single-line riser", note: "Schematic. TX transformer, DG standby generator. Size cables with the cable sizing sheet." };
}


// ------------------------------------------------------------------ electrical points sheet: building riser, unit single-line diagrams, low-voltage riser
function ptsRiser(inp, o) {
  const M = model();
  const floors = o.floors.slice().sort((a, b) => n(a.level) - n(b.level));
  const X0 = -3000, SX = 9000, X1 = 30000, room = (inp.meters || "room") === "room";
  M.level(0, "Ground", X0, X1);
  floors.forEach(f => { if (n(f.level) > 0) M.level(n(f.level) * 1000, f.name, X0, X1); });
  if (o.roof > Math.max(0, ...floors.map(f => n(f.level)))) M.level(o.roof * 1000, "Terrace", X0, X1);
  const top = Math.max(3000, ...floors.map(f => n(f.level) * 1000));
  // supply
  if (o.lt) { M.box(-2800, 1300, 2600, 1000, ["LT supply", "from utility"], "E-POWR", 150); } else { M.sym(-1500, 1800, 450, "TX", "E-POWR", 170); M.text(-1500, 2450, o.tx ? `${o.tx} kVA` : "HT supply", 170, "center"); }
  if (o.dg) { M.sym(-1500, -1300, 450, "DG", "E-POWR", 170); M.text(-1500, -2050, `${o.dg} kVA DG`, 170, "center"); }
  M.box(0, 600, 3800, 2200, ["Main LT panel", `${o.incomer} A incomer`, o.dg ? "AMF changeover" : ""], "E-POWR", 180);
  M.line(-1050, 1800, 0, 1800, "E-POWR");
  if (o.dg) { M.line(-1050, -1300, -500, -1300, "E-POWR"); M.line(-500, -1300, -500, 1100, "E-POWR"); M.line(-500, 1100, 0, 1100, "E-POWR"); }
  // common services below the panel
  const cl = o.common.filter(x => x.conn > 0);
  cl.forEach((x, i) => { const y = -600 - i * 550; M.line(1900, 600, 1900, y + 80, "E-POWR"); M.line(1900, y + 80, 2600, y + 80, "E-POWR"); M.text(2700, y, `${x.name} ${x.conn.toFixed(1)} kW${x.essential ? " (DG)" : ""}`, 150); });
  // earthing: pits for each system on an interconnected earth grid, the main earth bus in the panel, an earth riser in the shaft
  const ea = o.earth;
  if (ea) {
    const busY = Math.min(-2600, -600 - cl.length * 550 - 700) - (o.dg ? 900 : 0), pitY = busY - 900;
    M.line(-3200, busY, SX + 300, busY, "E-EARTH");
    M.text(-3200, busY + 150, `Earth grid: ${ea.mainText}, all pits interconnected (about ${ea.Rgrid.toFixed(1)} Ω)`, 150);
    ea.groups.forEach((g, i) => { const x = -2800 + i * 2900; M.line(x, busY, x, pitY, "E-EARTH"); earthSym(M, x, pitY); M.text(x, pitY - 750, `${g[1]} pits`, 150, "center"); M.text(x, pitY - 1050, g[0], 120, "center"); });
    if (!o.lt) { M.line(-1950, 1800, -2500, 1800, "E-EARTH"); M.line(-2500, 1800, -2500, busY, "E-EARTH"); M.text(-2600, 1950, `Neutral earth ${ea.neutralText}`, 110, "right"); }
    if (o.dg) M.line(-1900, -1750, -1900, busY, "E-EARTH");
    M.line(300, 600, 300, busY, "E-EARTH"); M.text(400, 350, "Panel earth bus", 110);
    M.line(SX + 300, busY, SX + 300, top + 1200, "E-EARTH");
    M.text(SX + 450, top + 1500, `Earth riser: ${ea.riserText}`, 150);
  }
  if (room) {
    M.line(3800, 2000, 5000, 2000, "E-POWR");
    M.box(5000, 600, 3200, 2200, ["Meter room", `${o.meters} meters`], "M-EQPT", 180);
    M.line(8200, 1700, SX, 1700, "E-POWR"); M.line(SX, 1700, SX, top + 1200, "E-POWR");
    M.text(SX - 150, top + 1500, "Submains in the electrical shaft", 170, "right");
  } else {
    M.line(3800, 2000, SX, 2000, "E-POWR"); M.line(SX, 2000, SX, top + 1200, "E-POWR");
    M.text(SX - 150, top + 1500, `Rising main ${o.risingMain || ""} A TPN busbar`, 170, "right");
  }
  floors.forEach((f, fi) => {
    if (!f.groups.length) return;
    const y = n(f.level) * 1000;
    const fno = (String(f.name).match(/\d+/) || [n(f.level) > 0 ? String(fi + 1) : "G"])[0];
    let x = SX, k = 0;
    if (!room) { M.line(SX, y + 900, SX + 600, y + 900, "E-POWR"); M.box(SX + 600, y + 450, 2400, 900, [`Meter box, ${f.units}`], "M-EQPT", 170); x = SX + 3000; }
    if (o.earth) M.line(SX + 300, y + 300, x, y + 300, "E-EARTH");
    f.groups.forEach(g => {
      M.text(x + 500, y + 1900, `${g.count} × ${g.t.u.name}: ${g.t.three ? "3Φ" : "1Φ"} meter ${g.t.incomer} A → ${g.sm.cores} × ${g.sm.mm || "?"} mm² Cu + ${g.pe || "?"} mm² Cu earth, ${Math.round(g.L)} m → ${g.t.three ? "TPN" : "SPN"} DB ${g.t.incomer} A + RCCB`, 190);
      const show = Math.min(g.count, 8);
      for (let i = 0; i < show; i++) {
        k++;
        const lab = i === show - 1 && g.count > show ? `+${g.count - show + 1} more` : `DB ${fno === "G" ? "G" : fno}${String(k).padStart(2, "0")}`;
        M.line(x, y + 900, x + 500, y + 900, "E-POWR");
        M.box(x + 500, y + 450, 1900, 900, [lab], "M-EQPT", 170);
        if (o.earth) { M.line(x, y + 300, x + (i < show - 1 ? 2400 : 1450), y + 300, "E-EARTH"); M.line(x + 1450, y + 300, x + 1450, y + 450, "E-EARTH"); }
        x += 2400;
      }
      x += 600;
    });
  });
  M.text(0, o.earth ? Math.min(-2600, -600 - cl.length * 550 - 700) - (o.dg ? 900 : 0) - 3300 : -600 - Math.max(1, o.common.length) * 550 - 600, `Maximum demand ${o.md.toFixed(1)} kW, ${o.kva.toFixed(1)} kVA`, 180);
  return { model: M, title: "Electrical riser diagram", note: `From the transformer${o.dg ? " and DG" : ""} through the main LT panel ${room ? "and the meter room" : "and the rising main"} to every unit's DB. Schematic; levels at true height.` };
}
function ptsSld(inp, o, t) {
  const M = model();
  const BX = 3000, step = 650, nC = t.circuits.length;
  M.text(0, 900, `${t.u.name}: ${t.three ? "TPN" : "SPN"} distribution board`, 260);
  M.text(0, 400, `From the meter: ${(o.floors.flatMap(f => f.groups).find(g => g.t === t)?.sm.mm) ? `${t.three ? "4C" : "2C"} × ${o.floors.flatMap(f => f.groups).find(g => g.t === t).sm.mm} mm² Cu XLPE armoured` : "submain"}`, 170);
  M.line(BX, 200, BX, -400, "E-POWR");
  M.box(BX - 1500, -1300, 3000, 900, [`${t.incomer} A ${t.three ? "4P" : "DP"} MCB`], "E-POWR", 170);
  M.line(BX, -1300, BX, -1700, "E-POWR");
  M.box(BX - 1500, -2600, 3000, 900, [`${t.rccb} A RCCB 30 mA`], "E-POWR", 170);
  M.line(BX, -2600, BX, -3000, "E-POWR");
  const yEnd = -3000 - nC * step;
  M.line(BX, -3000, BX, yEnd + step / 2, "E-POWR");   // busbar
  M.text(BX - 200, -3300, "Busbar", 150, "right");
  // earth: the incoming earth wire to the DB earth bar, which takes the protective conductor of every circuit
  const g0 = o.floors.flatMap(f => f.groups).find(g => g.t === t);
  if (g0?.pe) {
    const ex = BX - 2400;
    M.line(ex, 200, ex, yEnd - 450, "E-EARTH");
    M.rect(ex - 300, yEnd - 750, 4200, 300, "E-EARTH");
    M.text(ex + 4100, yEnd - 700, "Earth bar: protective conductor of every circuit, same size as its phase wire", 130);
    M.text(ex - 150, 250, `Earth ${g0.pe} mm² Cu`, 120, "right");
  }
  t.circuits.forEach((c, i) => {
    const y = -3000 - (i + 0.5) * step;
    M.line(BX, y, BX + 700, y, "E-POWR"); M.rect(BX + 700, y - 150, 600, 300, "E-POWR"); M.line(BX + 1300, y, BX + 2200, y, "E-POWR");
    M.text(BX + 2400, y - 60, `C${c.no}  ${c.In} A${c.phase ? " " + c.phase : ""}  ${c.wire} mm²  ${c.label}: ${c.rooms.join(", ")}  (${c.pts} pts, ${Math.round(c.w)} W)`, 150);
  });
  M.text(0, yEnd - 1300, `Connected ${(t.conn / 1000).toFixed(2)} kW, demand ${(t.demand / 1000).toFixed(2)} kW${t.three ? `; R ${(t.ph.R / 1000).toFixed(1)}, Y ${(t.ph.Y / 1000).toFixed(1)}, B ${(t.ph.B / 1000).toFixed(1)} kW` : ""}`, 170);
  return { model: M, title: `Single-line diagram: ${t.u.name}`, note: "Wiring: PVC-insulated FRLS copper in conduit, phase + neutral + earth of the size shown. MCBs type C." };
}
function ptsElv(inp, o) {
  const sys = E_ELV.filter(([k]) => o.elv[k] > 0);
  if (!sys.length) return null;
  const M = model();
  const floors = o.floors.slice().sort((a, b) => n(a.level) - n(b.level));
  const X0 = -3000, X1 = 6000 + sys.length * 4000;
  M.level(0, "Ground", X0, X1);
  floors.forEach(f => { if (n(f.level) > 0) M.level(n(f.level) * 1000, f.name, X0, X1); });
  const top = Math.max(3000, ...floors.map(f => n(f.level) * 1000));
  const HEAD = { tv: "TV head-end", data: "Network rack", tel: "Telephone box", vdp: "Intercom master", cctv: "NVR", sec: "Security panel" };
  sys.forEach(([k, l], i) => {
    const x = 3000 + i * 4000;
    M.box(x - 1300, -1900, 2600, 1100, [HEAD[k]], "F-ALRM", 150);
    M.line(x, -800, x, top + 1000, "F-ALRM");
    M.text(x, top + 1300, l, 190, "center");
    floors.forEach(f => { const c = f.elv[k]; if (!c) return; const y = n(f.level) * 1000 + 1000; M.line(x, y, x + 600, y, "F-ALRM"); M.circle(x + 750, y, 150, "F-ALRM"); M.text(x + 1000, y - 70, `${c}`, 170); });
  });
  return { model: M, title: "Low-voltage systems riser", note: "TV, data, telephone, door phone, CCTV and security points per floor (numbers at each tap). Head-end equipment on the ground floor unless shown otherwise." };
}

// ------------------------------------------------------------------ typical wiring diagram for a unit type, room by room
// Each room is a dashed box; each switchboard is drawn module by module and labelled S/W1, S/W2 …; every light, fan,
// exhaust fan, bell, AC unit and water heater is drawn and wired back to the module that controls it, in the colour of
// its wire size; home runs climb from the DB, one line per circuit, and turn off at each board the circuit feeds.
const MW = 240, PH = 520;
const LOADSYM = { pump: "motor", ev: "ev", outdoor: "lamp", sw_light: "lamp", sw_2way: "lamp", sw_fan: "fan", sw_exh: "exh", bell: "bell", ac: "ac", geyser: "wh", vdp: "vdp", cctv: "cctv", sec: "sec" };
function glyph(M, type, x, w, y) {
  const cx = x + w / 2;
  const tog = (xx) => M.rect(xx - 40, y - 90, 80, 180, "E-SYMB");
  const pins = (xx, big) => { const r = big ? 34 : 24, d = big ? 120 : 90; M.circle(xx, y + d * 0.7, r, "E-SYMB"); M.circle(xx - d * 0.8, y - d * 0.5, r, "E-SYMB"); M.circle(xx + d * 0.8, y - d * 0.5, r, "E-SYMB"); };
  const small = (t) => M.text(cx, y - 50, t, 64, "center");
  switch (type) {
    case "sw_light": case "sw_fan": case "sw_exh": case "outdoor": tog(cx); break;
    case "pump": case "ev": M.text(cx, y - 50, "DP", 64, "center"); break;
    case "sw_2way": tog(cx); M.line(cx - 40, y + 130, cx + 40, y + 130, "E-SYMB"); break;
    case "bell": M.circle(cx, y, 60, "E-SYMB"); break;
    case "reg": M.circle(cx, y, 150, "E-SYMB"); M.line(cx, y, cx, y + 150, "E-SYMB"); break;
    case "s6": pins(x + MW, false); tog(x + MW * 2.5); break;
    case "s16": case "appl": case "wm": pins(x + MW * 1.5, true); tog(x + MW * 3.5); break;
    case "ac": M.text(x + MW * 0.5, y - 50, "DP", 64, "center"); pins(x + MW * 2.4, true); break;
    case "geyser": M.text(x + MW * 0.5, y - 50, "DP", 64, "center"); M.circle(x + MW * 1.5, y, 50, "E-SYMB"); break;
    case "usb": small("USB"); break;
    case "tv": small("TV"); break;
    case "data": small("LAN"); break;
    case "tel": small("TEL"); break;
  }
}
function loadSymbol(M, kind, x, y, layer) {
  // y = centre; returns the top of the symbol (where the wire lands)
  switch (kind) {
    case "lamp": M.circle(x, y, 170, "E-SYMB"); M.line(x - 120, y - 120, x + 120, y + 120, "E-SYMB"); M.line(x - 120, y + 120, x + 120, y - 120, "E-SYMB"); return y + 170;
    case "fan": M.rect(x - 130, y + 120, 260, 80, "E-SYMB"); M.line(x, y + 120, x, y, "E-SYMB"); M.line(x, y, x - 330, y - 110, "E-SYMB"); M.line(x, y, x + 330, y - 110, "E-SYMB"); M.line(x, y, x, y - 260, "E-SYMB"); M.circle(x, y, 50, "E-SYMB"); return y + 200;
    case "exh": M.circle(x, y, 170, "E-SYMB"); M.line(x - 120, y, x + 120, y, "E-SYMB"); M.line(x, y - 120, x, y + 120, "E-SYMB"); M.rect(x - 210, y - 210, 420, 420, "E-SYMB"); return y + 210;
    case "bell": M.rect(x - 150, y - 100, 300, 200, "E-SYMB"); M.text(x, y - 45, "BELL", 55, "center"); return y + 100;
    case "ac": M.rect(x - 520, y - 150, 1040, 300, "E-SYMB"); M.line(x - 440, y - 80, x + 440, y - 80, "E-SYMB"); M.text(x, y, "AC", 80, "center"); return y + 150;
    case "wh": M.rect(x - 220, y - 300, 440, 600, "E-SYMB"); M.text(x, y - 40, "WH", 80, "center"); return y + 300;
    case "vdp": M.rect(x - 220, y - 160, 440, 320, layer); M.text(x, y - 45, "VDP", 60, "center"); return y + 160;
    case "cctv": M.rect(x - 260, y - 120, 400, 240, layer); M.line(x + 140, y - 60, x + 260, y - 120, layer); M.line(x + 140, y + 60, x + 260, y + 120, layer); M.line(x + 260, y - 120, x + 260, y + 120, layer); M.text(x - 60, y - 40, "CCTV", 50, "center"); return y + 120;
    case "motor": M.circle(x, y, 220, "E-SYMB"); M.text(x, y - 60, "M", 110, "center"); return y + 220;
    case "ev": M.rect(x - 260, y - 300, 520, 600, "E-SYMB"); M.text(x, y - 50, "EV", 90, "center"); return y + 300;
    case "sec": M.circle(x, y, 150, layer); M.text(x, y - 40, "S", 70, "center"); return y + 150;
  }
  return y;
}
const SYM_W = { motor: 750, ev: 800, lamp: 650, fan: 900, exh: 700, bell: 600, ac: 1350, wh: 750, vdp: 700, cctv: 800, sec: 600 };

function ptsWiring(inp, o, t) {
  const M = model();
  const u = t.u, nC = t.circuits.length;
  const LANE = 300, GAP = 250, YB = 1150;   // YB: plate centre above the room's bottom line
  const byKey = Object.fromEntries(t.boards.map(b => [b.key, b]));
  const feeds = {};       // board key -> circuits
  t.circuits.forEach(c => (c.boards || []).forEach(k => (feeds[k] = feeds[k] || []).push(c)));
  // lay out each room (x relative to the room's left edge)
  const rooms = (u.rooms || []).filter(rm => (rm.boards || []).some(bd => (bd.items || []).some(it => n(it.qty) > 0)));
  const plan = rooms.map(rm => {
    let x = 700; const parts = [];
    for (const bd of rm.boards) {
      const B = byKey[`${rm.id}|${bd.id}`]; if (!B) continue;
      const items = (bd.items || []).filter(it => E_ITEMS[it.type] && n(it.qty) > 0);
      if (!items.length) continue;
      const cells = []; let mods = 0;
      for (const it of items) { const T = E_ITEMS[it.type]; for (let k = 0; k < Math.round(n(it.qty)); k++) if (T.m) { cells.push({ type: it.type, m: T.m, it }); mods += T.m; } }
      const pw = Math.max(B.box || mods || 1, 1) * MW, hasPlate = mods > 0;
      const loads = [];
      for (const it of items) {
        const kind = LOADSYM[it.type]; if (!kind) continue;
        const per = E_ITEMS[it.type].pts ? Math.max(1, Math.round(n(it.pts) || 1)) : 1;
        for (let k = 0; k < Math.round(n(it.qty)); k++) for (let j = 0; j < per; j++) loads.push({ kind, type: it.type, ci: cells.findIndex(c => c.it === it) + k, g: E_ITEMS[it.type].g });
      }
      const px = x;
      x += (hasPlate ? pw : 0) + 450;
      loads.forEach(l => { l.x = x + SYM_W[l.kind] / 2; x += SYM_W[l.kind]; });
      x += 500;
      parts.push({ B, bd, cells, pw, px, hasPlate, loads });
    }
    const maxLoads = Math.max(0, ...parts.map(pt => pt.loads.length));
    return { rm, parts, end: x, RH: Math.max(2600, YB + PH / 2 + 220 + maxLoads * 90 + 650) };
  });
  const RW = Math.max(9000, ...plan.map(p => p.end)) + 300;
  // one column of rooms for small units; two (either side of the home runs) for large ones, so the sheet stays landscape
  const two = plan.length > 8;
  let split = plan.length;
  if (two) { const tot = plan.reduce((a, p) => a + p.RH + GAP, 0); let acc = 0; split = plan.findIndex(p => (acc += p.RH + GAP) >= tot / 2) + 1; }
  const colA = 300, lanes0 = two ? colA + RW + 800 : 600, colB = lanes0 + nC * LANE + 600;
  const cols = two ? [[plan.slice(0, split), colA, "left"], [plan.slice(split), colB, "right"]] : [[plan, colB, "right"]];
  const boardFeed = [];   // { x, y, y0, side, circuits }
  let sw = 0, bottom = 0;
  cols.forEach(([list, X0, side]) => {
    let yTop = 0;
    list.forEach(({ rm, parts, RH }) => {
      const y0 = yTop - RH, yb = y0 + YB;
      M.rect(X0, y0, RW, RH, "M-HIDN");
      M.text(X0 + RW - 200, yTop - 330, rm.name, 190, "right");
      parts.forEach(pt => {
        sw++;
        const px = X0 + pt.px;
        if (pt.hasPlate) {
          M.rect(px, yb - PH / 2, pt.pw, PH, "E-SYMB");
          let cx = px;
          pt.cells.forEach((c, i) => { c.x = cx; glyph(M, c.type, cx, c.m * MW, yb); cx += c.m * MW; if (i < pt.cells.length - 1) M.line(cx, yb - PH / 2, cx, yb + PH / 2, "E-SYMB"); });
        }
        const fc = (feeds[pt.B.key] || []);
        M.text(px, yb - PH / 2 - 200, pt.hasPlate ? `S/W${sw}${pt.B.box ? ` ${pt.B.box}M` : ""}${fc.length ? `  ${fc.map(c => "C" + c.no).join(", ")}` : ""}` : pt.bd.name, 120);
        if (pt.hasPlate) M.text(px, yb - PH / 2 - 380, pt.bd.name, 100);
        pt.loads.forEach((l, j) => {
          const cell = pt.cells[l.ci] || pt.cells[0];
          const fromX = cell ? cell.x + cell.m * MW / 2 : px;
          const lx = X0 + l.x, lane = yb + PH / 2 + 220 + j * 90;
          const lay = l.g === "elv" ? "E-ELV" : l.g === "ded" ? wireLayer((fc.find(cc => cc.g === "ded") || { wire: 4 }).wire) : "E-W15";
          const topY = loadSymbol(M, l.kind, lx, yb, lay);
          if (cell) { M.line(fromX, yb + PH / 2, fromX, lane, lay); M.line(fromX, lane, lx, lane, lay); M.line(lx, lane, lx, topY, lay); }
        });
        if (fc.length && pt.hasPlate) boardFeed.push({ x: px, y: yb, y0, side, circuits: fc });
      });
      yTop = y0 - GAP;
    });
    bottom = Math.min(bottom, yTop);
  });
  // DB and the home runs: one vertical per circuit, a channel along the bottom of each room it serves, up into the board
  const dbTop = bottom - 900, dbY = dbTop - 1300;
  const dbW = Math.max(3600, nC * LANE + 600), dbX = lanes0 - 300;
  M.rect(dbX, dbY, dbW, 1300, "E-POWR");
  M.text(dbX + dbW / 2, dbY + 800, `DB ${u.name}`, 190, "center");
  M.text(dbX + dbW / 2, dbY + 330, `${t.three ? "TPN" : "SPN"}, ${t.incomer} A ${t.three ? "4P" : "DP"} MCB + ${t.rccb} A RCCB 30 mA, ${t.ways} ways`, 120, "center");
  const laneX = i => lanes0 + i * LANE;
  const roomKeys = [...new Set(boardFeed.map(b => `${b.side}|${b.y0}`))];
  const chan = {};
  roomKeys.forEach(rk => { const cs = [...new Set(boardFeed.filter(b => `${b.side}|${b.y0}` === rk).flatMap(b => b.circuits))]; cs.forEach((c, k) => { chan[`${rk}|${c.no}`] = +rk.split("|")[1] + 110 + k * 55; }); });
  t.circuits.forEach((c, i) => {
    const lay = wireLayer(c.wire), x = laneX(i);
    const mine = boardFeed.filter(b => b.circuits.includes(c));
    if (!mine.length) return;
    const top = Math.max(...mine.map(b => chan[`${b.side}|${b.y0}|${c.no}`]));
    M.line(x, dbY + 1300, x, top, lay);
    M.text(x, dbTop + 120, `C${c.no}`, 85, "center");
    roomKeys.forEach(rk => {
      const here = mine.filter(b => `${b.side}|${b.y0}` === rk); if (!here.length) return;
      const yc = chan[`${rk}|${c.no}`];
      const xs = here.map(b => b.x - 150 - b.circuits.indexOf(c) * 60);
      M.line(x, yc, rk.startsWith("left") ? Math.min(...xs) : Math.max(...xs), yc, lay);
      here.forEach(b => { const k = b.circuits.indexOf(c), xv = b.x - 150 - k * 60, yin = b.y - PH / 2 + 90 + k * 60; M.line(xv, yc, xv, yin, lay); M.line(xv, yin, b.x, yin, lay); });
    });
  });
  // incoming submain
  const sm = o.floors.flatMap(f => f.groups).find(g => g.t === t)?.sm;
  M.line(dbX + dbW / 2, dbY, dbX + dbW / 2, dbY - 1200, "E-SUBM");
  M.text(dbX + dbW / 2 + 150, dbY - 900, `From the meter: ${sm?.mm ? `${sm.cores} × ${sm.mm} mm² Cu XLPE armoured` : "submain"}`, 140);
  const pe = o.floors.flatMap(f => f.groups).find(g => g.t === t)?.pe;
  if (pe) { M.line(dbX + dbW / 2 - 400, dbY, dbX + dbW / 2 - 400, dbY - 1200, "E-EARTH"); M.text(dbX + dbW / 2 - 550, dbY - 900, `Earth ${pe} mm² Cu`, 140, "right"); }
  M.text(dbX + dbW / 2, dbY + 110, "Earth bar: a protective conductor runs with every circuit", 95, "center");
  // outer dashed box and title
  const right = colB + RW;
  M.rect(100, dbY - 1700, right + 300 - 100, -dbY + 1700 + 900, "M-HIDN");
  M.text(300, 450, `Typical wiring diagram: ${u.name}`, 260);
  // legend
  const LX = right + 1200; let ly = -300;
  M.text(LX, ly, "Legend", 200); ly -= 700;
  const row = (draw, label) => { draw(LX + 450, ly); M.text(LX + 1300, ly - 60, label, 110); ly -= 800; };
  row((x, y) => loadSymbol(M, "lamp", x, y), "Light point");
  row((x, y) => loadSymbol(M, "fan", x, y), "Ceiling fan with regulator");
  row((x, y) => loadSymbol(M, "exh", x, y), "Exhaust fan");
  row((x, y) => loadSymbol(M, "ac", x, y), "Air conditioner");
  row((x, y) => loadSymbol(M, "wh", x, y), "Water heater");
  row((x, y) => loadSymbol(M, "motor", x, y), "Pump / motor");
  row((x, y) => { M.rect(x - 120, y - 260, 240, 520, "E-SYMB"); glyph(M, "sw_light", x - 120, 240, y); }, "Switch, one module");
  row((x, y) => { M.rect(x - 360, y - 260, 720, 520, "E-SYMB"); glyph(M, "s6", x - 360, 720, y); }, "6 A socket with switch");
  row((x, y) => { M.rect(x - 480, y - 260, 960, 520, "E-SYMB"); glyph(M, "s16", x - 480, 960, y); }, "16 A socket with switch");
  row((x, y) => loadSymbol(M, "cctv", x, y, "E-ELV"), "CCTV camera");
  [["E-EARTH", "Earth (PE): with every circuit, same size as its phase wire"], ["E-W15", "1.5 mm² Cu: lighting"], ["E-W25", "2.5 mm² Cu: sockets"], ["E-W4", "4 mm² Cu: AC, water heater"], ["E-W6", "6 mm² Cu and above"], ["E-ELV", "Low-voltage cable (TV, data, CCTV)"], ["E-SUBM", "Submain from the meter"]]
    .forEach(([lay, label]) => { M.line(LX, ly, LX + 900, ly, lay); M.text(LX + 1300, ly - 60, label, 110); ly -= 500; });
  return { model: M, title: `Typical wiring diagram: ${u.name}`, note: "Each room's switchboards are drawn module by module (S/W numbers and box sizes), with every light, fan, exhaust fan, AC, water heater and pump wired to the module that switches it. Home runs from the DB are one line per circuit (C numbers), coloured by wire size. Schematic, not to scale." };
}

function pts(inp) {
  const o = EP.points(inp);
  if (!o.types.length) return [];
  const typed = o.types.filter(t => t.circuits.length);
  return [ptsRiser(inp, o), ...typed.map(t => ptsSld(inp, o, t)), ...typed.map(t => ptsWiring(inp, o, t)), ptsElv(inp, o)].filter(Boolean);
}

export const DIAGRAMS = { riser: water, firereq: fire, alarm, elecload: elec, points: pts };
export const hasDiagram = kind => !!DIAGRAMS[kind];
export function diagram(kind, inp) { const d = diagrams(kind, inp); return d[0] || null; }
/** all the diagrams a sheet draws (most draw one) */
export function diagrams(kind, inp) { try { const d = DIAGRAMS[kind]?.(inp); return (Array.isArray(d) ? d : [d]).filter(Boolean); } catch (e) { console.error(e); return []; } }
/** several diagrams side by side in one drawing, for a single DXF */
export function combine(list) {
  if (list.length === 1) return list[0];
  const items = []; let x = 0;
  for (const d of list) {
    const e = extents(d.model.items), dx = x - e.x0;
    for (const it of d.model.items) items.push(it.t === "line" ? { ...it, x1: it.x1 + dx, x2: it.x2 + dx } : { ...it, x: it.x + dx });
    items.push({ t: "text", x: x, y: e.y0 - 1200, s: d.title, h: 350, align: "left", layer: "M-TEXT" });
    x += e.x1 - e.x0 + 6000;
  }
  return { model: { items }, title: list[0].title.replace(/ diagram$/, "") + " and related diagrams" };
}

// ------------------------------------------------------------------ SVG
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** fit: the largest size in px the drawing may take (it is scaled to fit, keeping its proportions) */
export function toSvg(d, fit = { w: 700, h: 960 }) {
  const e = extents(d.model.items), pad = 600;
  const w = e.x1 - e.x0 + pad * 2, h = e.y1 - e.y0 + pad * 2;
  const X = x => (x - e.x0 + pad).toFixed(0), Y = y => (e.y1 - y + pad).toFixed(0);
  const out = [];
  for (const it of d.model.items) {
    const L = LAYERS[it.layer] || [7, 15], lw = L[1] || 15;
    const st = `${L[2] ? ` stroke="${L[2]}"` : ""}${L[3] ? ` stroke-dasharray="${it.layer === "M-LEVEL" ? "200 120" : "260 140"}"${it.layer === "M-LEVEL" ? ' opacity=".55"' : ""}` : ""}`;
    if (it.t === "line") out.push(`<line x1="${X(it.x1)}" y1="${Y(it.y1)}" x2="${X(it.x2)}" y2="${Y(it.y2)}" stroke-width="${lw}"${st}/>`);
    else if (it.t === "circle") out.push(`<circle cx="${X(it.x)}" cy="${Y(it.y)}" r="${it.r}" stroke-width="${lw}"${st} fill="${it.fill ? (L[2] || "#1d2733") : "none"}"/>`);
    else if (it.t === "text") out.push(`<text x="${X(it.x)}" y="${Y(it.y)}" font-size="${it.h * 1.15}" text-anchor="${it.align === "center" ? "middle" : it.align === "right" ? "end" : "start"}" stroke="none" fill="#1d2733">${esc(it.s)}</text>`);
  }
  const k = Math.min(fit.w / w, fit.h / h);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * k)}" height="${Math.round(h * k)}" viewBox="0 0 ${w.toFixed(0)} ${h.toFixed(0)}" preserveAspectRatio="xMidYMid meet" stroke="#1d2733" color="#1d2733" stroke-linecap="round" font-family="Arial, Helvetica, sans-serif" role="img" aria-label="${esc(d.title)}">${out.join("")}</svg>`;
}

// ------------------------------------------------------------------ DXF (AutoCAD R12, ASCII). Units: millimetres.
const ascii = s => String(s).replace(/Ø/g, "%%c").replace(/°/g, "%%d").replace(/²/g, "2").replace(/Φ/g, "ph").replace(/³/g, "3").replace(/×/g, "x").replace(/[–—]/g, "-").replace(/[^\x20-\x7e%]/g, "");
export function toDxf(d, meta = {}) {
  const L = [];
  const p = (c, v) => L.push(String(c), String(v));
  const used = [...new Set(d.model.items.map(i => i.layer))];
  p(0, "SECTION"); p(2, "HEADER"); p(9, "$ACADVER"); p(1, "AC1009"); p(9, "$INSUNITS"); p(70, 4);
  const e = extents(d.model.items); p(9, "$EXTMIN"); p(10, e.x0); p(20, e.y0); p(9, "$EXTMAX"); p(10, e.x1); p(20, e.y1); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "TABLES");
  p(0, "TABLE"); p(2, "LTYPE"); p(70, 2); p(0, "LTYPE"); p(2, "CONTINUOUS"); p(70, 0); p(3, "Solid line"); p(72, 65); p(73, 0); p(40, 0);
  p(0, "LTYPE"); p(2, "DASHED"); p(70, 0); p(3, "Dashed __ __ __"); p(72, 65); p(73, 2); p(40, 400); p(49, 260); p(49, -140); p(0, "ENDTAB");
  p(0, "TABLE"); p(2, "LAYER"); p(70, used.length);
  for (const l of used) { p(0, "LAYER"); p(2, l); p(70, 0); p(62, (LAYERS[l] || [7])[0]); p(6, (LAYERS[l] || [])[3] ? "DASHED" : "CONTINUOUS"); }
  p(0, "ENDTAB"); p(0, "ENDSEC");
  p(0, "SECTION"); p(2, "ENTITIES");
  const f = v => (+v).toFixed(1);
  for (const it of d.model.items) {
    if (it.t === "line") { p(0, "LINE"); p(8, it.layer); p(10, f(it.x1)); p(20, f(it.y1)); p(30, 0); p(11, f(it.x2)); p(21, f(it.y2)); p(31, 0); }
    else if (it.t === "circle") { p(0, "CIRCLE"); p(8, it.layer); p(10, f(it.x)); p(20, f(it.y)); p(30, 0); p(40, f(it.r)); }
    else if (it.t === "text") {
      const h = it.align === "center" ? 1 : it.align === "right" ? 2 : 0;
      p(0, "TEXT"); p(8, it.layer); p(10, f(it.x)); p(20, f(it.y)); p(30, 0); p(40, f(it.h)); p(1, ascii(it.s));
      if (h) { p(72, h); p(11, f(it.x)); p(21, f(it.y)); p(31, 0); }
    }
  }
  // border and title block
  const B = { x0: e.x0 - 1500, y0: e.y0 - 6500, x1: e.x1 + 1500, y1: e.y1 + 1500 };
  const ln = (x1, y1, x2, y2) => { p(0, "LINE"); p(8, "M-BORD"); p(10, f(x1)); p(20, f(y1)); p(30, 0); p(11, f(x2)); p(21, f(y2)); p(31, 0); };
  const tx = (x, y, h, str) => { p(0, "TEXT"); p(8, "M-TEXT"); p(10, f(x)); p(20, f(y)); p(30, 0); p(40, h); p(1, ascii(str)); };
  ln(B.x0, B.y0, B.x1, B.y0); ln(B.x1, B.y0, B.x1, B.y1); ln(B.x1, B.y1, B.x0, B.y1); ln(B.x0, B.y1, B.x0, B.y0);
  const tbw = Math.min(16000, B.x1 - B.x0), tbx = B.x1 - tbw, tby = B.y0 + 4800;
  ln(tbx, B.y0, tbx, tby); ln(tbx, tby, B.x1, tby); ln(tbx, B.y0 + 3200, B.x1, B.y0 + 3200); ln(tbx, B.y0 + 1600, B.x1, B.y0 + 1600);
  tx(tbx + 300, tby - 700, 420, meta.firm || "IMI Design");
  tx(tbx + 300, tby - 1250, 220, "MEP engineering, Vasco da Gama, Goa");
  tx(tbx + 300, B.y0 + 2500, 320, d.title);
  tx(tbx + 300, B.y0 + 1900, 220, meta.project || "");
  tx(tbx + 300, B.y0 + 800, 220, `${meta.ref ? "Ref " + meta.ref + "   " : ""}${meta.date ? "Date " + meta.date + "   " : ""}Scale NTS   Units mm`);
  tx(B.x0 + 500, B.y0 + 800, 200, "Generated from the calculation sheet. Check against the architectural layouts before issue.");
  p(0, "ENDSEC"); p(0, "EOF");
  return L.join("\r\n") + "\r\n";
}
