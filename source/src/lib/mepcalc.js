import { points, blankPoints } from "./elecpoints.js";
import { repOf, hasFloors, owners as floorOwners, levels as floorLevels, generate as genFloors } from "./building.js";
// MEP design calculations: water demand and storage, water supply pipe sizing, pump head,
// drainage fixture units and pipe sizes, sprinklers and fire fighting counts.
// Every code value below is a default that the engineer can change on the sheet; each printed sheet lists the values it used.
// Sources: NBC 2016 Part 9 and IS 1172 (water demand, drainage), Hunter's method as tabulated in the IPC (water supply demand),
// IS 15105 (sprinklers; values as in the LPC rules / BS EN 12845 on which it is based), NFPA 13 (sprinklers, density/area method).

const ceilTo = (v, step) => Math.ceil(v / step - 1e-9) * step;
export const n = v => { const x = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(x) ? x : 0; };
export const r = (v, d = 2) => { const k = 10 ** d; return Math.round((v + Number.EPSILON) * k) / k; };

import { KINDS2, summary2, blank2, empty2 } from "./mepcalc2.js";
export * from "./mepcalc2.js";
export const KINDS = {
  water: { name: "Water demand and storage", role: "P", short: "Water demand" },
  pipe: { name: "Water supply pipe sizing", role: "P", short: "Pipe sizing" },
  riser: { name: "Water supply risers and floor pressures", role: "P", short: "Risers" },
  pump: { name: "Pump head and power", role: "P", short: "Pump head" },
  drain: { name: "Drainage fixture units and pipe sizes", role: "P", short: "Drainage" },
  fire: { name: "Sprinklers and fire fighting", role: "FP", short: "Sprinklers & fire" },
  alarm: { name: "Fire detection and alarm", role: "FP", short: "Fire alarm" },
  firereq: { name: "Fire protection requirements, pumps and tank (NBCS 2026)", role: "FP", short: "NBCS fire requirements" },
  points: { name: "Electrical points, circuits and risers", role: "E", short: "Electrical points" },
  elecload: { name: "Electrical load, maximum demand, transformer and DG", role: "E", short: "Electrical load" },
  cable: { name: "Cable sizing and voltage drop", role: "E", short: "Cable sizing" },
  lighting: { name: "Lighting design (lumen method)", role: "E", short: "Lighting" },
  earthing: { name: "Earthing: electrodes and conductor size", role: "E", short: "Earthing" },
  hvacload: { name: "HVAC cooling load", role: "M", short: "Cooling load" },
  vent: { name: "Ventilation: fresh air, exhaust and car parks", role: "M", short: "Ventilation" },
  duct: { name: "Duct sizing (equal friction)", role: "M", short: "Duct sizing" },
  ...KINDS2
};

// ------------------------------------------------------------------ building code editions cited on the sheets
// SP 7:2026 (National Building Construction Standards 2026) replaced SP 7:2016 (NBC 2016) on 30 April 2026. It is advisory until a
// State adopts it, so sheets can cite either. The default values below are the NBC 2016 / IS 1172 values; check them against
// SP 7:2026 Part E and Part F when your copy is to hand.
export const CODES = {
  nbcs2026: { name: "SP 7:2026 (NBCS 2026)", short: "NBCS 2026", plumb: "SP 7:2026 Part E (Plumbing Services)", fire: "SP 7:2026 Part F (Fire and Life Safety)" },
  nbc2016: { name: "NBC 2016 (SP 7:2016)", short: "NBC 2016", plumb: "NBC 2016 Part 9", fire: "NBC 2016 Part 4" }
};
export const codeOf = k => CODES[k] || CODES.nbcs2026;

// ------------------------------------------------------------------ water demand (IS 1172; NBC 2016 Part 9, Table 1)
export const USES = [
  ["res", "Residential, full flushing (MIG / LIG housing)", "person", 135],
  ["res_city", "Residential, city over 1 lakh population", "person", 150],
  ["hostel", "Hostel, nurses' home, medical quarters", "person", 135],
  ["hotel3", "Hotel, up to 3 star", "bed", 180],
  ["hotel4", "Hotel, 4 star and above", "bed", 320],
  ["hosp100", "Hospital, up to 100 beds", "bed", 340],
  ["hosp", "Hospital, over 100 beds", "bed", 450],
  ["office", "Office", "person", 45],
  ["shop", "Shop or mall, staff", "person", 45],
  ["visitor", "Shop or mall, visitors", "person", 15],
  ["opd", "Hospital outpatients", "visit", 15],
  ["club", "Clubhouse", "person", 45],
  ["foodcourt", "Food court", "seat", 35],
  ["rest", "Restaurant", "seat", 70],
  ["school", "School, day", "student", 45],
  ["boarding", "School or hostel, boarding", "person", 135],
  ["factory", "Factory, with bathrooms", "person", 45],
  ["factory_nb", "Factory, without bathrooms", "person", 30],
  ["cinema", "Cinema, auditorium", "seat", 15],
  ["other", "Other", "person", 0]
];
export const USE = Object.fromEntries(USES.map(([k, label, per, lpcd]) => [k, { label, per, lpcd }]));

export function waterDemand(i) {
  const rows = (i.rows || []).map(x => ({ ...x, litres: n(x.count) * n(x.lpcd) }));
  const daily = rows.reduce((a, x) => a + x.litres, 0);
  const step = n(i.round_to) || 500;
  const ugNeed = daily * n(i.ug_days) + n(i.fire_reserve);
  const ohNeed = daily * n(i.oh_days);
  const ug = ugNeed > 0 ? ceilTo(ugNeed, step) : 0, oh = ohNeed > 0 ? ceilTo(ohNeed, step) : 0;
  const fillH = n(i.fill_hours) || 1;
  const pumpM3h = oh / 1000 / fillH;
  const hot = n(i.hot_people) * n(i.hot_lpcd);
  return { rows, daily, ugNeed, ohNeed, ug, oh, pumpM3h, pumpLpm: pumpM3h * 1000 / 60, hot, solar: hot > 0 ? ceilTo(hot, 100) : 0 };
}

// ------------------------------------------------------------------ design basis: Indian or International
// Indian: NBC 2016 / SP 7:2026 practice with IS standards. International: IPC (plumbing), NFPA 13 and NFPA 14 (fire).
// Values marked "design" are engineering choices with no fixed code value; the sheet prints which is which.
export const BASES = {
  india: { name: "Indian (NBC 2016 / SP 7:2026, IS codes)", vmax: 1.8, min_pressure: 7, max_pressure: 35, min_wc_dn: 100, fire: "is15105" },
  intl: { name: "International (IPC, NFPA 13, NFPA 14)", vmax: 2.4, min_pressure: 10.5, max_pressure: 56, min_wc_dn: 75, fire: "nfpa13" }
};
export const basisOf = k => BASES[k] || BASES.india;
const PSI = 0.7031; // m of water per psi

// ------------------------------------------------------------------ water supply fixture units and demand
// [key, label, Indian private, Indian public, IPC private, IPC public]
// Indian: Hunter's fixture units as used in Indian practice. IPC: Table E103.3(2) totals (water closets: 1.6 gpf gravity tank).
export const WSFU = [
  ["wc", "Water closet (flush tank)", 3, 5, 2.2, 5],
  ["basin", "Wash basin", 1, 2, 0.7, 2],
  ["shower", "Shower", 2, 4, 1.4, 4],
  ["bath", "Bath tub", 2, 4, 1.4, 4],
  ["sink", "Kitchen sink", 2, 4, 1.4, 4],
  ["wm", "Washing machine", 2, 4, 1.4, 4],
  ["urinal", "Urinal (flush tank)", 3, 3, 3, 3],
  ["hose", "Hose bib / garden tap", 3, 5, 2.5, 2.5]
];
/** default fixture unit values for a basis and use */
export const wsfuDefaults = (basis, use) => Object.fromEntries(WSFU.map(r => [r[0], basis === "intl" ? (use === "public" ? r[5] : r[4]) : (use === "public" ? r[3] : r[2])]));
// Hunter's curve for systems with mostly flush tanks: fixture units → gpm (IPC Table E103.3(3))
const HUNTER = [[1, 3], [2, 5], [3, 6.5], [4, 8], [5, 9.4], [6, 10.7], [7, 11.8], [8, 12.8], [9, 13.7], [10, 14.6], [11, 15.4], [12, 16], [13, 16.5], [14, 17], [15, 17.5],
  [16, 18], [17, 18.4], [18, 18.8], [19, 19.2], [20, 19.6], [25, 21.5], [30, 23.3], [35, 24.9], [40, 26.3], [45, 27.7], [50, 29.1], [60, 32], [70, 35], [80, 38], [90, 41],
  [100, 43.5], [120, 48], [140, 52.5], [160, 57], [180, 61], [200, 65], [225, 70], [250, 75], [275, 80], [300, 85], [400, 105], [500, 124], [750, 170], [1000, 208]];
export function hunterLps(fu) {
  if (fu <= 0) return 0;
  let gpm;
  if (fu <= HUNTER[0][0]) gpm = HUNTER[0][1];
  else if (fu >= HUNTER[HUNTER.length - 1][0]) gpm = HUNTER[HUNTER.length - 1][1] * fu / HUNTER[HUNTER.length - 1][0] ** 1; // beyond the table: proportional (conservative)
  else { const j = HUNTER.findIndex(([f]) => f >= fu); const [f0, g0] = HUNTER[j - 1], [f1, g1] = HUNTER[j]; gpm = g0 + (g1 - g0) * (fu - f0) / (f1 - f0); }
  return gpm * 0.0630902; // US gpm → L/s
}

// pipes: nominal size → internal diameter (mm), Hazen-Williams C
export const PIPES = {
  cpvc: { name: "CPVC (SDR 11 to 50 mm, Sch 80 above)", c: 150, id: [[15, 12.4], [20, 18.2], [25, 23.4], [32, 28.5], [40, 33.8], [50, 44.2], [65, 59.0], [80, 73.7], [100, 97.2]] },
  gi: { name: "GI medium class (IS 1239)", c: 120, id: [[15, 16.1], [20, 21.6], [25, 27.3], [32, 35.9], [40, 41.8], [50, 53.0], [65, 68.8], [80, 80.8], [100, 105.1], [125, 129.9], [150, 155.4]] },
  hdpe: { name: "HDPE PE100 PN10 (SDR 17)", c: 140, id: [[20, 16.0], [25, 21.0], [32, 28.0], [40, 35.2], [50, 44.0], [63, 55.4], [75, 66.0], [90, 79.2], [110, 96.8], [125, 110.2], [160, 141.0]] },
  ms: { name: "MS / black steel (IS 1239 heavy, fire)", c: 120, id: [[25, 25.9], [32, 34.4], [40, 40.3], [50, 51.3], [65, 67.0], [80, 79.0], [100, 103.4], [150, 154.1]] }
};
/** velocity (m/s) for flow (L/s) in internal diameter (mm) */
export const velocity = (lps, idmm) => (lps / 1000) / (Math.PI * (idmm / 1000) ** 2 / 4);
/** Hazen-Williams friction loss in m per 100 m */
export const hwLoss = (lps, idmm, c) => lps > 0 ? 100 * 10.67 * (lps / 1000) ** 1.852 / (c ** 1.852 * (idmm / 1000) ** 4.87) : 0;

export function pickPipe(material, lps, vmax) {
  const p = PIPES[material] || PIPES.cpvc;
  for (const [dn, id] of p.id) if (velocity(lps, id) <= vmax) return { dn, id, v: velocity(lps, id), loss: hwLoss(lps, id, p.c) };
  const [dn, id] = p.id[p.id.length - 1];
  return { dn, id, v: velocity(lps, id), loss: hwLoss(lps, id, p.c), over: true };
}

// Pipes are sized by velocity. If the rows are a run from a source (a tank or a pump) to the farthest outlet, in order, each row
// can also have a length and a rise (+) or drop (−); the pressure is then followed along the run:
//   pressure at the end of a pipe = start pressure − total rise so far − total friction so far (lengths × (1 + fittings)).
export function pipeSizing(i) {
  const b = basisOf(i.basis);
  const def = wsfuDefaults(i.basis, i.use);
  const units = Object.fromEntries(WSFU.map(([k]) => [k, n(i.units?.[k] ?? def[k])]));
  const vmax = n(i.vmax) || b.vmax;
  const k = 1 + n(i.fittings_pct) / 100;
  const path = !!i.path;
  let rise = 0, fric = 0;
  const minP = n(i.min_pressure), maxP = n(i.max_pressure);
  const rows = (i.rows || []).map(x => {
    const fu = WSFU.reduce((a, [kk]) => a + n(x[kk]) * units[kk], 0) + n(x.extra_fu);
    const lps = hunterLps(fu);
    const pk = pickPipe(i.material, lps, vmax);
    const f = pk.loss / 100 * n(x.length) * k;
    rise += n(x.rise); fric += f;
    const p = path ? n(i.start_head) - rise - fric : null;
    return { ...x, fu, lps, ...pk, fric: f, cumFric: fric, p, low: path && p < minP, high: path && maxP > 0 && p > maxP };
  });
  return { units, vmax, rows, path, minP, maxP, k };
}

// ------------------------------------------------------------------ risers fed by gravity from the overhead tank, floor by floor
// Each riser serves one flat per floor. Going down the building, each length of riser carries the fixture units of every floor
// below it, so it gets bigger; the static head grows by one floor height per floor while friction builds up. The pressure at
// each floor's highest outlet = (tank outlet level − outlet level) − friction from the tank to that outlet.
export function riser(i) {
  const def = wsfuDefaults(i.basis, i.use);
  const units = Object.fromEntries(WSFU.map(([k]) => [k, n(i.units?.[k] ?? def[k])]));
  const flat = i.flat || {};
  const flatFU = WSFU.reduce((a, [k]) => a + n(flat[k]) * units[k], 0);
  // floors with flats: from the building floors when set (a floor "same as" another follows it; by default every floor above ground), else evenly spaced
  const B = hasFloors(i.bldg) ? floorLevels(i.bldg) : null;
  const flatLv = B ? B.floors.filter(f => { const d = i.fdata?.[f.src]?.flats; return d === undefined ? f.level > 0 : !!d; }).map(f => f.level).sort((a, b) => a - b) : null;
  const floors = flatLv ? flatLv.length : Math.max(0, Math.round(n(i.floors))), ffh = n(i.ffh) || 3, first = n(i.first_level);
  const risers = Math.max(1, Math.round(n(i.risers) || 1)), oh = n(i.outlet_height);
  const out = n(i.oht_outlet) || (B ? B.roof + 1 : 0);
  const k = 1 + n(i.fittings_pct) / 100, vmax = n(i.vmax) || basisOf(i.basis).vmax, minP = n(i.min_pressure), maxP = n(i.max_pressure);
  const sec = (fu, len) => { const lps = hunterLps(fu); const pk = pickPipe(i.material, lps, vmax); return { fu, lps, len, ...pk, fric: pk.loss / 100 * len * k }; };
  const level = f => flatLv ? flatLv[f - 1] : first + (f - 1) * ffh;              // floor f, counted from the lowest flat floor
  const top = floors ? level(floors) : 0;
  const header = sec(flatFU * floors * risers, n(i.header_length));
  const branch = sec(flatFU, n(i.branch_length));
  const rows = []; let cum = header.fric;
  for (let f = floors; f >= 1; f--) {
    const len = f === floors ? Math.max(0, out - top) : level(f + 1) - level(f);
    const s = sec(flatFU * f, len);
    cum += s.fric;
    const outlet = level(f) + oh;
    const p = out - outlet - cum - branch.fric;
    rows.push({ floor: f, level: level(f), outlet, ...s, cum, p, low: p < minP, high: maxP > 0 && p > maxP });
  }
  const boosted = rows.filter(x => x.low);
  const booster = boosted.length ? { floors: boosted.map(x => x.floor).sort((a, b) => a - b), fu: flatFU * boosted.length * risers, lps: hunterLps(flatFU * boosted.length * risers),
    head: minP - Math.min(...boosted.map(x => x.p)) } : null;
  const prv = rows.filter(x => x.high).map(x => x.floor).sort((a, b) => a - b);
  return { units, flatFU, floors, risers, header, branch, rows, booster, prv, minP, maxP, vmax, out, top, terrace: B ? B.roof : top + ffh, fromBuilding: !!B };
}

// ------------------------------------------------------------------ pump head
export const MOTORS = [0.37, 0.55, 0.75, 1.1, 1.5, 2.2, 3.7, 5.5, 7.5, 9.3, 11, 15, 18.5, 22, 30, 37, 45, 55, 75, 90, 110];
export function pumpHead(i) {
  const m3h = n(i.flow_m3h), lps = m3h / 3.6;
  const p = PIPES[i.material] || PIPES.cpvc;
  let dn = n(i.dn), id = (p.id.find(([d]) => d === dn) || [])[1];
  let auto = false;
  if (!id) { const pk = pickPipe(i.material, lps, n(i.vmax) || 1.8); dn = pk.dn; id = pk.id; auto = true; }
  const v = velocity(lps, id), loss100 = hwLoss(lps, id, p.c);
  const eqLen = n(i.length) * (1 + n(i.fittings_pct) / 100);
  const friction = loss100 / 100 * eqLen;
  const has = v => v !== "" && v !== null && v !== undefined;
  const fromLevels = has(i.sump_level) && has(i.delivery_level);
  const stat = fromLevels ? n(i.delivery_level) - n(i.sump_level) : n(i.static);
  const head = stat + friction + n(i.residual);
  const design = head * (1 + n(i.margin_pct) / 100);
  const eff = Math.min(Math.max(n(i.efficiency) || 55, 10), 95) / 100;
  const kw = 9.81 * (lps / 1000) * design / eff;
  const motor = MOTORS.find(x => x >= kw * 1.1) || MOTORS[MOTORS.length - 1];
  return { m3h, lps, lpm: lps * 60, dn, id, auto, v, loss100, eqLen, friction, stat, fromLevels, head, design, kw, motor, hp: motor / 0.746 };
}

// ------------------------------------------------------------------ drainage
// [key, label, Indian, IPC private, IPC public] — IPC Table 709.1 (water closets 1.6 gpf or less)
export const DFU = [
  ["wc", "Water closet", 4, 3, 4],
  ["basin", "Wash basin", 1, 1, 1],
  ["shower", "Shower", 2, 2, 2],
  ["bath", "Bath tub", 2, 2, 2],
  ["sink", "Kitchen sink", 2, 2, 2],
  ["wm", "Washing machine", 2, 2, 3],
  ["urinal", "Urinal", 4, 4, 4],
  ["fd", "Floor trap / drain", 2, 2, 2]
];
export const dfuDefaults = (basis, use) => Object.fromEntries(DFU.map(r => [r[0], basis === "intl" ? (use === "public" ? r[4] : r[3]) : r[2]]));
// maximum fixture units: [pipe mm, horizontal branch, stack up to 3 storeys / branch intervals, stack total]
export const STACK_TABLES = {
  india: [[50, 6, 10, 24], [65, 12, 20, 42], [75, 20, 30, 60], [100, 160, 240, 500], [125, 360, 540, 1100], [150, 620, 960, 1900], [200, 1400, 2200, 3600]],
  intl: [[40, 3, 4, 8], [50, 6, 10, 24], [65, 12, 20, 42], [75, 20, 48, 72], [100, 160, 240, 500], [125, 360, 540, 1100], [150, 620, 960, 1900], [200, 1400, 2200, 3600]]   // IPC Table 710.1(2)
};
export const STACKS = STACK_TABLES.india;
// building drains and sewers: [pipe mm, max fixture units at a fall of 1 in 100, 1 in 50, 1 in 25] (IPC Table 710.1(1) for 1/8, 1/4 and 1/2 inch per foot)
export const DRAIN_TABLES = {
  india: [[100, 180, 216, 250], [125, 390, 480, 575], [150, 700, 840, 1000], [200, 1600, 1920, 2300], [250, 2900, 3500, 4200]],
  intl: [[50, 0, 21, 26], [65, 0, 24, 31], [75, 36, 42, 50], [100, 180, 216, 250], [125, 390, 480, 575], [150, 700, 840, 1000], [200, 1600, 1920, 2300], [250, 2900, 3500, 4200]]
};
export const DRAINS = DRAIN_TABLES.india;
export function drainage(i) {
  const intl = i.basis === "intl";
  const def = dfuDefaults(i.basis, i.use);
  const units = Object.fromEntries(DFU.map(([k]) => [k, n(i.units?.[k] ?? def[k])]));
  const minWc = n(i.min_wc_dn) || basisOf(i.basis).min_wc_dn;
  const stacks = STACK_TABLES[intl ? "intl" : "india"], drains = DRAIN_TABLES[intl ? "intl" : "india"];
  const rows = (i.rows || []).map(x => {
    const dfu = DFU.reduce((a, [k]) => a + n(x[k]) * units[k], 0) + n(x.extra_dfu);
    const wcs = n(x.wc);
    let dn = null, note = "";
    if (x.type === "drain") {
      const col = { "100": 1, "50": 2, "25": 3 }[String(x.slope || "100")] || 1;
      dn = (drains.find(row => row[col] >= dfu) || [null])[0];
    } else {
      const col = x.type === "branch" ? 1 : (n(x.storeys) > 3 ? 3 : 2);
      dn = (stacks.find(row => row[col] >= dfu) || [null])[0];
    }
    if (dn !== null && wcs > 0 && dn < minWc) { dn = minWc; note = `WC: not less than ${minWc} mm`; }
    // IPC: a 3-inch (75 mm) branch or drain takes at most 2 water closets, a 3-inch stack at most 6
    if (intl && dn === 75 && wcs > (x.type === "stack" ? 6 : 2)) { dn = 100; note = `More than ${x.type === "stack" ? 6 : 2} WCs on 75 mm: 100 mm`; }
    return { ...x, dfu, dn, note };
  });
  return { units, rows, minWc, stacks, intl };
}

// NFPA 14 Class I standpipes: 500 gpm for the first standpipe and 250 gpm for each additional, up to 1,000 gpm in a fully
// sprinklered building (1,250 gpm otherwise), with 100 psi residual at the hydraulically most remote 2½-inch outlet.
export function standpipe(count, sprinklered) {
  const c = Math.max(0, Math.round(n(count)));
  if (!c) return null;
  const gpm = Math.min(500 + 250 * (c - 1), sprinklered ? 1000 : 1250);
  return { gpm, lpm: gpm * 3.78541, residual: 100 * PSI };
}

// ------------------------------------------------------------------ sprinklers and fire fighting
// [key, label, coverage m² per head, max spacing m, density mm/min, area of operation m², duration min, hose allowance L/min]
export const HAZARDS = {
  is15105: { name: "IS 15105", list: [
    ["LH", "Light hazard", 21, 4.6, 2.25, 84, 30, 0],
    ["OH1", "Ordinary hazard group 1", 12, 4.0, 5.0, 72, 60, 0],
    ["OH2", "Ordinary hazard group 2", 12, 4.0, 5.0, 144, 60, 0],
    ["OH3", "Ordinary hazard group 3", 12, 4.0, 5.0, 216, 60, 0],
    ["OH4", "Ordinary hazard group 4", 12, 4.0, 5.0, 360, 60, 0],
    ["HH", "High hazard (process)", 9, 3.7, 7.5, 260, 90, 0]
  ] },
  nfpa13: { name: "NFPA 13", list: [
    ["LH", "Light hazard", 20.9, 4.6, 4.1, 139, 30, 379],
    ["OH1", "Ordinary hazard group 1", 12.1, 4.6, 6.1, 139, 60, 946],
    ["OH2", "Ordinary hazard group 2", 12.1, 4.6, 8.1, 139, 60, 946],
    ["EH1", "Extra hazard group 1", 9.3, 3.7, 12.2, 232, 90, 1893],
    ["EH2", "Extra hazard group 2", 9.3, 3.7, 16.3, 232, 120, 1893]
  ] }
};
export const hazardOf = (std, key) => {
  const h = (HAZARDS[std] || HAZARDS.is15105).list.find(x => x[0] === key) || (HAZARDS[std] || HAZARDS.is15105).list[0];
  return { key: h[0], label: h[1], cov: h[2], spacing: h[3], density: h[4], area: h[5], duration: h[6], hose: h[7] };
};
export function fire(i) {
  const std = HAZARDS[i.standard] ? i.standard : "is15105";
  const ov = i.overrides || {};
  const hz = key => ({ ...hazardOf(std, key), ...(ov[key] || {}) });
  const rows = (i.rows || []).map(x => {
    const h = hz(x.hazard);
    const L = n(x.length), W = n(x.width), A = n(x.area) || L * W;
    const byArea = A > 0 ? Math.ceil(A / n(h.cov) - 1e-9) : 0;
    const byGrid = L > 0 && W > 0 ? Math.ceil(L / n(h.spacing) - 1e-9) * Math.ceil(W / n(h.spacing) - 1e-9) : 0;
    return { ...x, h, A, byArea, byGrid, heads: Math.max(byArea, byGrid), rep: repOf(i.bldg, x.floor) };
  });
  const heads = rows.reduce((a, x) => a + x.heads * x.rep, 0);
  // water demand: the hazard needing the most water (flow plus hose allowance, for its duration) governs
  let gov = null;
  for (const x of rows) { const q = n(x.h.density) * n(x.h.area), w = (q + n(x.h.hose)) * n(x.h.duration); if (!gov || w > gov.w) gov = { q, w, h: x.h }; }
  const sprLpm = gov ? gov.q : 0, hoseLpm = gov ? n(gov.h.hose) : 0;
  const sprWater = gov ? (sprLpm + hoseLpm) * n(gov.h.duration) : 0;
  const floors = n(i.floors) || (hasFloors(i.bldg) ? floorLevels(i.bldg).count : 0), risers = n(i.risers);
  const lv = floors * risers, hr = floors * (n(i.reels_per_floor) || risers);
  const yard = n(i.perimeter) > 0 && n(i.yard_spacing) > 0 ? Math.ceil(n(i.perimeter) / n(i.yard_spacing) - 1e-9) : 0;
  // NFPA 14 standpipes (International) and the fire pump head they need
  const sp = std === "nfpa13" ? standpipe(risers, i.sprinklered !== false) : null;
  const pumpHead = sp ? sp.residual + n(i.top_outlet_height) + n(i.fire_friction) : 0;
  return { std, rows, heads, floors, gov, sprLpm, hoseLpm, sprWater, lv, hr, yard, sp, pumpHead };
}

// ------------------------------------------------------------------ fire detection and alarm
// Indian: IS 2189:2008. Detectors so that no point is more than 7.5 m (smoke) or 5.3 m (heat) from one, cross-checked at one
// smoke detector per 100 m² and one heat detector per 50 m²; smoke 5 m above 7 m ceilings (beam or aspirating above 10 m), heat
// 3.5 m above 5 m (not above 7 m). Call points within 30 m of travel. Sounders 65 dB(A) or 5 dB(A) above other noise, 75 dB(A)
// at the bed head. Zones up to 2,000 m², one floor, up to 20 conventional detectors.
// International: NFPA 72. Smoke detectors at 30 ft (9.1 m), heat detectors at their listed spacing reduced for ceiling height
// (Table 17.6.3.5.1); every point within 0.7 × spacing. Call points within 200 ft (61 m) of travel. Sounders 15 dBA above
// ambient, 75 dBA in sleeping areas. Batteries: 24 h standby plus 5 min alarm (15 min with voice evacuation).
const HEAT_HEIGHT = [[3.05, 1], [3.66, 0.91], [4.27, 0.84], [4.88, 0.77], [5.49, 0.71], [6.10, 0.64], [6.71, 0.58], [7.32, 0.52], [7.92, 0.46], [8.53, 0.40], [9.14, 0.34]];
export const BATTERIES = [1.2, 2.3, 3.2, 7, 12, 17, 18, 24, 26, 33, 38, 40, 55, 65, 100];
export const DEVICE_CURRENTS = { panel: [150, 350], detector: [0.1, 0.1], mcp: [0.05, 0.05], sounder: [0, 25] };   // mA standby, alarm: typical; use the datasheets
export function detectorReach(intl, type, h, listing) {
  if (type === "none") return null;
  if (!intl) {
    if (type === "smoke") return h <= 7 ? { R: 7.5, cap: 100 } : h <= 10 ? { R: 5, cap: 100 } : { R: null, why: "Above 10 m: beam or aspirating smoke detection" };
    return h <= 5 ? { R: 5.3, cap: 50 } : h <= 7 ? { R: 3.5, cap: 50 } : { R: null, why: "Above 7 m: heat detectors not allowed" };
  }
  if (type === "smoke") return { S: 9.1, R: 0.7 * 9.1, cap: 0 };
  const f = (HEAT_HEIGHT.find(([hh]) => h <= hh) || [null, null])[1];
  if (f === null) return { R: null, why: "Above 9.1 m: heat detector spacing per the listing for high ceilings" };
  const S = (n(listing) || 15.2) * f;
  return { S, R: 0.7 * S, cap: 0, factor: f };
}
export function alarm(i) {
  const intl = i.basis === "intl";
  const sounderDb = n(i.sounder_db) || 100, ambient = n(i.ambient) || 55;
  // a floor row can stand for several identical (typical) floors: its rooms count once per floor
  const byBldg = hasFloors(i.bldg);
  const floors = byBldg
    ? floorOwners(i.bldg).map(f => ({ id: f.id, name: f.name, label: f.label, exits: i.fdata?.[f.id]?.exits ?? "", travel: i.fdata?.[f.id]?.travel ?? "", rep: f.rep, area: 0, det: 0, sounders: 0 }))
    : (i.floors || []).map(f => ({ ...f, rep: Math.max(1, Math.round(n(f.repeat) || 1)), area: 0, det: 0, sounders: 0 }));
  const fl = key => floors.find(f => (f.id && f.id === key) || f.name === key);
  const areas = (i.rows || []).map(x => {
    const L = n(x.length), W = n(x.width), A = n(x.area) || L * W, h = n(x.height) || 3;
    const reach = detectorReach(intl, x.type || "smoke", h, i.heat_listing);
    let det = 0, note = "";
    if (reach && reach.R) {
      const S = reach.S || reach.R * Math.SQRT2, R = reach.R;
      if (x.corridor && L > 0 && W > 0 && W < 2 * R) det = Math.max(1, Math.ceil(L / (2 * Math.sqrt(R * R - (W / 2) ** 2)) - 1e-9));
      else if (L > 0 && W > 0) det = Math.ceil(L / S - 1e-9) * Math.ceil(W / S - 1e-9);
      else if (A > 0) det = Math.ceil(A / (S * S) - 1e-9);
      if (reach.cap && A > 0) det = Math.max(det, Math.ceil(A / reach.cap - 1e-9));
    } else if (reach && !reach.R) note = reach.why;
    // sounders: free-field fall-off of 6 dB per doubling of distance from the sounder's level at 1 m
    const need = x.sleeping ? 75 : intl ? ambient + 15 : Math.max(65, ambient + 5);
    const r = sounderDb > need ? Math.min(10 ** ((sounderDb - need) / 20), n(i.sounder_max) || 25) : 0;
    const sq = r * Math.SQRT2;
    const snd = A > 0 ? (r ? (L > 0 && W > 0 ? Math.ceil(L / sq - 1e-9) * Math.ceil(W / sq - 1e-9) : Math.max(1, Math.ceil(A / (sq * sq) - 1e-9))) : null) : 0;
    const f = fl(x.floor); if (f) { f.area += A; f.det += det; f.sounders += snd || 0; }
    return { ...x, A, h, reach, det, note, need, r, snd };
  });
  const limit = intl ? 61 : 30;
  for (const f of floors) {
    const t = n(f.travel), exits = Math.max(0, Math.round(n(f.exits)));
    f.extra = t > limit ? Math.ceil(t / limit - 1e-9) - 1 : 0;
    f.mcp = exits + f.extra;
    f.zones = intl ? (f.area > 0 ? 1 : 0) : Math.max(f.area > 0 ? 1 : 0, Math.ceil(f.area / 2000 - 1e-9), i.addressable ? 0 : Math.ceil(f.det / 20 - 1e-9));
  }
  const repOf = name => fl(name)?.rep || 1;
  areas.forEach(x => { x.rep = repOf(x.floor); });
  const det = areas.reduce((a, x) => a + x.det * x.rep, 0), snd = areas.reduce((a, x) => a + (x.snd || 0) * x.rep, 0), mcp = floors.reduce((a, f) => a + f.mcp * f.rep, 0);
  const zones = floors.reduce((a, f) => a + f.zones * f.rep, 0);
  const floorCount = floors.reduce((a, f) => a + f.rep, 0);
  // standby battery
  const cur = { ...DEVICE_CURRENTS, ...(i.currents || {}) };
  const c = k => [n(cur[k]?.[0]), n(cur[k]?.[1])];
  const qty = { panel: 1, detector: det, mcp, sounder: snd };
  const Is = Object.keys(qty).reduce((a, k) => a + qty[k] * c(k)[0], 0) + n(i.other_standby);
  const Ia = Object.keys(qty).reduce((a, k) => a + qty[k] * c(k)[1], 0) + n(i.other_alarm);
  const hs = intl ? 24 : (n(i.standby_hours) || 24), am = intl ? (i.voice ? 15 : 5) : (n(i.alarm_minutes) || 30);
  const margin = n(i.margin_pct ?? (intl ? 20 : 25));
  const ah = (Is * hs + Ia * am / 60) / 1000 * (1 + margin / 100);
  const battery = BATTERIES.find(b => b >= ah) || null;
  return { intl, areas, floors, floorCount, det, snd, mcp, zones, limit, qty, cur, Is, Ia, hs, am, margin, ah, battery, sounderDb, ambient };
}

// ------------------------------------------------------------------ NBCS 2026 (SP 7:2026) Part F: what a building needs, its pumps and its water
// Tables 7A (residential), 7E (business) and 7F (mercantile); water and pumps from Tables 7K and 7M; mains from Table 8;
// hydrant pressures from 5.1.1(f); sprinkler limits from 5.1.3. Taken from the BIS copy of Part F.
export const INSTALLS = [["ext", "Fire extinguishers"], ["reel", "First-aid hose reel"], ["dc", "Downcomer"], ["wr", "Wet riser"], ["yh", "Yard hydrant"], ["spr", "Automatic wet sprinkler system"], ["fa", "Automatic fire detection and alarm"], ["pa", "Public address and voice evacuation"]];
const RR = str => Object.fromEntries(INSTALLS.map(([k], j) => [k, str[j] === "R"]));
// [key, label, table, self-certification height limit (m)]
export const OCCUPANCIES = [
  ["A-I", "Lodging and rooming houses (A-I)", "7A", 24], ["A-II", "Dormitories (A-II)", "7A", 24], ["A-III", "Apartment houses (A-III)", "7A", 24],
  ["A-IV", "Hotels (A-IV)", "7A", 24], ["A-V", "Starred (franchise, 5 star) hotels (A-V)", "7A", 0], ["E", "Business buildings (E)", "7E", 15],
  ["F", "Mercantile buildings (F)", "7F", 15], ["F-UG", "Underground shopping complex (F)", "7F", 0]
];
export const OCC = Object.fromEntries(OCCUPANCIES.map(([k, l, t, sc]) => [k, { label: l, table: t, self: sc }]));
/** the row of Table 7A / 7E / 7F that applies; null with a reason where the table defers to hydraulic calculations */
export function nbcsRow(occ, h, a, star34) {
  const sc = OCC[occ]?.self;
  if (sc && a <= 500 && h < sc) return { self: true };
  switch (occ) {
    case "A-I": return a <= 1000 ? { level: "HL-1", r: RR("RRNNNNRN") } : { level: "HL-2", r: RR("RRRNNNRR") };
    case "A-II": return a <= 1000 ? { level: "HL-1", r: RR("RRNNNNNN") } : { level: "HL-2", r: RR("RRRNNNRN") };
    case "A-III": if (h > 60) return { level: "CL-4", r: RR("RRNRRRRR") }; return a <= 1000 ? { level: "HL-2", r: RR("RRRNNNNN") } : { level: "HL-3", r: RR("RRNRRNRR") };
    case "A-IV": if (h > 60) return { defer: "Above 60 m: hydraulic calculations with multi-level pumping and storage (Table 7A, Note 5)" };
      if (h >= 24 || star34) return { level: "CL-4", r: RR("RRNRRRRR") }; return a <= 1000 ? { level: "HL-3", r: RR("RRRNNNRN") } : { level: "CL-3", r: RR("RRNRNRRR") };
    case "A-V": return h > 60 ? { defer: "Above 60 m: hydraulic calculations (Table 7A, Note 5)" } : { level: "CL-5", r: RR("RRNRRRRR") };
    case "E": if (h > 60) return { defer: "Above 60 m: hydraulic calculations with multi-level pumping (Table 7E, Note 4)" }; if (h > 45) return { level: "CL-5", r: RR("RRNRRRRR") };
      return a <= 1000 ? { level: "CL-2", r: RR("RRRNNRRR") } : a <= 3000 ? { level: "CL-3", r: RR("RRNRRRRR") } : { level: "CL-4", r: RR("RRNRRRRR") };
    case "F": if (h > 30) return { defer: "Above 30 m: hydraulic calculations meeting the recommended system architecture (Table 7F, Note 5)" };
      return a <= 1000 ? { level: "HL-3", r: RR("RRRNNNRN") } : { level: "CL-4", r: RR("RRNRRRRN") };
    case "F-UG": return { level: "CL-5", r: RR("RRNRRRRR") };
  }
  return null;
}
// Table 7K: [level, hazard, density mm/min, area m², hose stream L/min at 3.5 bar, streams, pump L/min, duration min–max]
export const TABLE_7K = [["CL-1", "Extra low hazard 1", 2.25, 84, 50, 2, 379, 30, 60], ["CL-2", "Extra low hazard 2", 4.1, 140, 170, 2, 946, 30, 60], ["CL-3", "Low hazard", 6.1, 230, 285, 3, 1892, 30, 60],
  ["CL-4", "Moderate hazard 1", 8.1, 230, 285, 3, 2500, 60, 120], ["CL-5", "Moderate hazard 2", 12.2, 230, 475, 3, 3785, 60, 120], ["CL-6", "Extra hazard 1", 16.3, 230, 475, 3, 4731, 60, 120],
  ["CL-7", "Extra hazard 2", 18.3, 280, 670, 4, 7570, 60, 120], ["CL-8", "High hazard", 24.5, 280, 1050, 4, 9462, 60, 120]];
// Table 7M: [level, hazard, hose stream L/min, streams, pump L/min, duration min–max]
export const TABLE_7M = [["HL-1", "Extra light 1", 50, 4, 379, 30, 60], ["HL-2", "Extra light 2", 170, 4, 946, 30, 60], ["HL-3", "Low hazard", 270, 4, 1514, 30, 60],
  ["HL-4", "Moderate 1", 475, 4, 2839, 60, 120], ["HL-5", "Moderate 2", 670, 5, 4731, 60, 120], ["HL-6", "Extra hazard", 670, 6, 5677, 60, 120]];
export const STD_PUMPS = [379, 946, 1514, 1892, 2500, 2839, 3785, 4731, 5677, 7570];
/** Table 8: minimum size of mains (mm), or null where Table 8 does not list the case */
export function mainSize(occ, h) {
  const t = { "A-III": [[15, 100]], "A-IV": [[15, 100], [1e9, 150]], "A-V": [[1e9, 150]], "A-II": [[1e9, 100]], "E": [[15, 100], [1e9, 150]], "F": [[9, 100]] }[occ];
  if (!t) return null;
  const row = t.find(([hh]) => h <= hh);
  return row ? row[1] : null;
}
const lvlNum = l => parseInt(String(l).split("-")[1], 10) || 0;
export function fireReq(i) {
  const occ = OCC[i.occupancy] ? i.occupancy : "A-III";
  const h = n(i.height), a = n(i.floor_area);
  const row = nbcsRow(occ, h, a, !!i.star34);
  const notes = [];
  let level = row?.level || null, r = row?.r ? { ...row.r } : null;
  // notes common to Tables 7A, 7E and 7F
  if (r && i.basement_spr) { if (!level.startsWith("CL") || lvlNum(level) < 3) level = "CL-3"; if (r.spr !== true) r.spr = "basement"; notes.push("Sprinklered basement: protection level CL-3 at least (Note: basement to be protected with sprinklers)."); }
  if (r && i.ev) { if (!level.startsWith("CL") || lvlNum(level) < 5) level = "CL-5"; if (r.spr !== true) r.spr = r.spr === "basement" ? "basement and EV parking" : "EV parking areas"; notes.push("EV parking in podium or basement: sprinklers and protection level CL-5; rate-of-rise heat detection in EV parks and charging areas."); }
  if (r && occ === "A-I" && i.kitchen && level === "HL-1") { level = "HL-2"; notes.push("Building with a kitchen: protection level HL-2 (Table 7A, Note 1)."); }
  if (r && i.basement) notes.push("Smoke detectors in basements other than parking for fuel vehicles; CO sensors in parking for fuel vehicles to start the ventilation.");
  // water and pumps
  const cl = level && level.startsWith("CL"), t = level ? (cl ? TABLE_7K : TABLE_7M).find(x => x[0] === level) : null;
  let w = null;
  if (t) {
    const spr = cl ? t[2] * t[3] : 0, hose = cl ? t[4] * t[5] : t[2] * t[3], total = spr + hose;
    const overflow = cl ? 0.2 : 0.4, tablePump = cl ? t[6] : t[4];
    const formula = total * (1 + overflow) / 1.4;
    const dMin = cl ? t[7] : t[5], dMax = cl ? t[8] : t[6];
    const dur = Math.min(Math.max(n(i.duration) || dMin, dMin), dMax);
    w = { t, cl, spr, hose, total, overflow, formula, tablePump, pump: Math.max(tablePump, Math.ceil(formula / 10) * 10), dMin, dMax, dur, water: total * dur, pumpWater: tablePump * dur };
  }
  // pressures, clause 5.1.1(f): at least 3.5 bar at the hydraulically remote and highest hydrant, not more than 7.0 bar at any hydrant
  const BAR = 10.197;
  const top = n(i.top_hydrant), low = n(i.low_hydrant), fr = n(i.friction);
  const head = 3.5 * BAR + top + fr;
  const lowP = (head - low) / BAR;
  return { occ, h, a, row, level, r, notes, w, main: mainSize(occ, h), head, headBar: head / BAR, lowP, prv: lowP > 7, shutoff: n(i.shutoff_bar) > 12 };
}

// ================================================================== ELECTRICAL
export const TRANSFORMERS = [25, 63, 100, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500];   // kVA, standard ratings (IS 1180 range)
export const DG_SETS = [15, 20, 25, 30, 40, 62.5, 82.5, 100, 125, 160, 180, 200, 250, 320, 380, 400, 500, 625, 750, 1010, 1250, 1500, 2000];   // kVA
export const LOAD_KINDS = [["light", "Lighting", 100], ["power", "Sockets and small power", 60], ["hvac", "Air conditioning", 80], ["pump", "Pumps", 70], ["lift", "Lifts", 70], ["other", "Other", 100]];   // default demand factor %
export function elecLoad(i) {
  const pf = n(i.pf) || 0.9;
  const rows = (i.rows || []).map(x => {
    const conn = n(x.kw) || (n(x.area) * n(x.wpm2) / 1000) * (n(x.qty) || 1) || 0;
    const kw = n(x.kw) ? n(x.kw) * (n(x.qty) || 1) : conn;
    const df = x.df === "" || x.df == null ? (LOAD_KINDS.find(k => k[0] === x.kind) || [, , 100])[2] : n(x.df);
    return { ...x, conn: kw, df, demand: kw * df / 100 };
  });
  const conn = rows.reduce((a, x) => a + x.conn, 0);
  const demandSum = rows.reduce((a, x) => a + x.demand, 0);
  const div = n(i.diversity) || 100, spare = n(i.spare_pct);
  const md = demandSum * div / 100 * (1 + spare / 100);
  const kva = md / pf;
  const loading = (n(i.tx_loading) || 80) / 100;
  const lt = kva <= (n(i.ht_kva) || 100);
  const tx = lt ? null : (TRANSFORMERS.find(t => t * loading >= kva) || null);
  const ess = rows.filter(x => x.essential).reduce((a, x) => a + x.demand, 0) * div / 100 * (1 + spare / 100);
  const essKva = ess / pf, dgLoad = (n(i.dg_loading) || 80) / 100;
  const dg = ess > 0 ? (DG_SETS.find(d => d * dgLoad >= essKva) || null) : null;
  return { lt, rows, conn, demandSum, md, kva, pf, tx, loading, ess, essKva, dg, dgLoad, amps: kva * 1000 / (Math.sqrt(3) * (n(i.voltage) || 415)) };
}

// cables: copper, 3 or 4 core armoured, clipped direct / on tray — [mm², current A, mV/A/m three-phase]
// XLPE 90 °C and PVC 70 °C tables as in BS 7671 Tables 4E4A/4E4B and 4D4A/4D4B (reference method C); aluminium ≈ 0.78 × current, 1.64 × mV.
export const CABLES = {
  xlpe: [[1.5, 27, 27], [2.5, 36, 16], [4, 49, 10], [6, 62, 6.8], [10, 85, 4.0], [16, 110, 2.5], [25, 146, 1.65], [35, 180, 1.15], [50, 219, 0.87], [70, 279, 0.60], [95, 338, 0.45], [120, 392, 0.36], [150, 451, 0.30], [185, 515, 0.25], [240, 607, 0.21], [300, 698, 0.185]],
  pvc: [[1.5, 21, 25], [2.5, 28, 15], [4, 38, 9.5], [6, 49, 6.4], [10, 67, 3.8], [16, 89, 2.4], [25, 118, 1.5], [35, 145, 1.1], [50, 175, 0.81], [70, 222, 0.57], [95, 269, 0.42], [120, 310, 0.35], [150, 356, 0.29], [185, 405, 0.24], [240, 476, 0.21], [300, 547, 0.185]]
};
export const BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600];
export function cable(i) {
  const three = String(i.phases || "3") === "3";
  const V = n(i.voltage) || (three ? 415 : 230), pf = n(i.pf) || 0.9, kw = n(i.kw), L = n(i.length);
  const Ib = kw > 0 ? (three ? kw * 1000 / (Math.sqrt(3) * V * pf) : kw * 1000 / (V * pf)) : 0;
  const In = BREAKERS.find(b => b >= Ib) || null;
  const ca = n(i.ca) || 1, cg = n(i.cg) || 1, al = i.material === "al";
  const tab = (CABLES[i.insulation] || CABLES.xlpe).map(([mm, a, mv]) => [mm, al ? a * 0.78 : a, al ? mv * 1.64 : mv]).filter(([mm]) => !al || mm >= 16);
  const limit = n(i.vd_limit) || 5;
  const vdOf = mv => (three ? mv : mv * 2 / Math.sqrt(3)) * Ib * L / 1000 / V * 100;
  const needIz = In ? In / (ca * cg) : 0;
  let pick = null, byCurrent = null;
  for (const [mm, a, mv] of tab) {
    if (a < needIz) continue;
    if (!byCurrent) byCurrent = mm;
    if (vdOf(mv) <= limit) { pick = { mm, It: a, Iz: a * ca * cg, mv, vd: vdOf(mv) }; break; }
  }
  return { three, V, pf, kw, L, Ib, In, ca, cg, needIz, pick, byCurrent, limit, al };
}

// lighting: [key, label, lux Indian (IS 3646), lux International (EN 12464-1)]
export const LUX = [["office", "Office", 300, 500], ["drawing", "Drawing office / CAD", 500, 500], ["meeting", "Meeting room", 300, 500], ["corridor", "Corridor", 100, 100], ["stairs", "Staircase", 100, 150],
  ["toilet", "Toilet", 100, 200], ["kitchen_c", "Commercial kitchen", 300, 500], ["kitchen_d", "Home kitchen", 200, 200], ["living", "Living room", 150, 150], ["bedroom", "Bedroom", 100, 100],
  ["shop", "Shop sales area", 300, 300], ["classroom", "Classroom", 300, 300], ["carpark", "Car park", 50, 75], ["warehouse", "Store / warehouse", 150, 100], ["plant", "Plant room", 150, 200], ["ward", "Hospital ward", 100, 100]];
export function lighting(i) {
  const intl = i.basis === "intl";
  const rows = (i.rows || []).map(x => {
    const L = n(x.length), W = n(x.width), A = L * W || n(x.area), hm = n(x.hm) || 2.2;
    const preset = LUX.find(p => p[0] === x.type);
    const E = n(x.lux) || (preset ? preset[intl ? 3 : 2] : 0);
    const phi = n(x.lumens) || 3600, uf = n(x.uf) || 0.6, mf = n(x.mf) || 0.8, w = n(x.watts) || 36;
    const N = A > 0 && E > 0 ? Math.ceil(E * A / (phi * uf * mf) - 1e-9) : 0;
    const achieved = A > 0 ? N * phi * uf * mf / A : 0;
    const K = L > 0 && W > 0 ? L * W / (hm * (L + W)) : null;
    return { ...x, A, E, phi, uf, mf, w, N, achieved, K, lpd: A > 0 ? N * w / A : 0, rep: repOf(i.bldg, x.floor) };
  });
  return { rows, intl, total: rows.reduce((a, x) => a + x.N * x.rep, 0), watts: rows.reduce((a, x) => a + x.N * x.w * x.rep, 0) };
}

// earthing. Indian: IS 3043 cl. 9.2.2, R = (100ρ / 2πl) ln(4l/d), l and d in cm (same as ρ/2πL · ln(4L/d) in metres).
// International: BS 7430 / Dwight, R = ρ/2πL · (ln(8L/d) − 1). Electrodes spaced at least their length apart act in parallel.
export const SOILS = [["5", "Alluvium and lighter clays (5 Ω·m)"], ["10", "Clays (10 Ω·m)"], ["20", "Marls (20 Ω·m)"], ["50", "Porous limestone, chalk (50 Ω·m)"], ["100", "Porous sandstone (100 Ω·m)"], ["300", "Quartzite, compact limestone (300 Ω·m)"], ["1000", "Slates, granite (1,000 Ω·m)"]];
// k for protective conductors, IEC 60364-5-54 Table A.54.2 (bare, no risk of fire) and A.54.1 (PVC insulated)
export const K_EARTH = { cu: ["Copper, bare", 159], cu_pvc: ["Copper, PVC insulated", 143], al: ["Aluminium, bare", 105], gi: ["GI / steel, bare", 58] };
export const EARTH_SIZES = { cu: [2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240], cu_pvc: [2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240], al: [16, 25, 35, 50, 70, 95, 120, 150, 185, 240], gi: [60, 75, 100, 150, 192, 240, 300, 400, 500] };
export function earthing(i) {
  const intl = i.basis === "intl";
  const rho = n(i.rho) || 100, L = n(i.rod_length) || 3, d = (n(i.rod_dia) || 40) / 1000, target = n(i.target) || 2;
  const R1 = intl ? rho / (2 * Math.PI * L) * (Math.log(8 * L / d) - 1) : rho / (2 * Math.PI * L) * Math.log(4 * L / d);
  const count = Math.max(1, Math.ceil(R1 / target - 1e-9));
  const mat = K_EARTH[i.conductor] ? i.conductor : "cu", k = K_EARTH[mat][1];
  const I = n(i.fault_ka) * 1000, t = n(i.time) || 1;
  const S = I > 0 ? I * Math.sqrt(t) / k : 0;
  const size = S > 0 ? (EARTH_SIZES[mat].find(x => x >= S) || null) : null;
  return { intl, rho, L, d, target, R1, count, R: R1 / count, mat, k, I, t, S, size, spacing: L };
}

// ================================================================== HVAC
const SOLAR = { N: 120, NE: 350, E: 500, SE: 400, S: 250, SW: 400, W: 500, NW: 350 };   // W/m² peak solar on glass, about 15° N (simplified)
export function hvacLoad(i) {
  const tout = n(i.t_out) || 35, tin = n(i.t_in) || 24, dT = tout - tin, dW = n(i.dw) || 10, shgc = n(i.shgc) || 0.6;
  const intl = i.basis === "intl";
  const rows = (i.rows || []).map(x => {
    const A = n(x.area), ppl = n(x.people);
    const glass = n(x.glass) * shgc * (SOLAR[x.orient] || 300) + n(x.glass) * (n(i.u_glass) || 5.7) * dT;
    const wall = n(x.wall) * (n(i.u_wall) || 2.0) * (dT + 5);
    const roof = x.roof ? A * (n(i.u_roof) || 2.5) * (dT + 12) : 0;
    const peopleS = ppl * 75, peopleL = ppl * 55, lights = A * (n(x.lpd) || 10), equip = A * (n(x.epd) || 0);
    const oa = intl ? ppl * 2.5 + A * 0.3 : ppl * (n(i.oa_person) || 2.5) + A * 0.3;
    const oaS = 1.2 * oa * dT, oaL = 3.0 * oa * dW;
    const sens = glass + wall + roof + peopleS + lights + equip + oaS, lat = peopleL + oaL;
    const total = (sens + lat) * (1 + (n(i.safety) || 10) / 100);
    return { ...x, A, glass, wall, roof, peopleS, peopleL, lights, equip, oa, oaS, oaL, sens, lat, total, tr: total / 3517, sqftTr: total > 0 ? A * 10.764 / (total / 3517) : 0, rep: repOf(i.bldg, x.floor) };
  });
  const total = rows.reduce((a, x) => a + x.total * x.rep, 0);
  return { rows, dT, dW, total, tr: total / 3517 };
}

// ventilation: Indian defaults (air changes) are design values to be confirmed with NBCS 2026 Part D Section 3; car parks also need
// 12 ACH in a fire (NBCS 2026 Part F 4.6.2). International: ASHRAE 62.1 exhaust and outdoor-air rates.
export const VENT_TYPES = [
  ["carpark", "Basement car park", { ach: 6 }, { lpsm2: 3.7 }], ["toilet", "Toilet", { ach: 10 }, { lpsfix: 35 }], ["kitchen_c", "Commercial kitchen", { ach: 30 }, { lpsm2: 3.5 }],
  ["kitchen_d", "Home kitchen", { ach: 10 }, { lpsfix: 50 }], ["plant", "Plant / electrical room", { ach: 15 }, { ach: 15 }], ["office", "Office (fresh air)", { ach: 2 }, { lpsp: 2.5, lpsm2: 0.3 }], ["other", "Other", { ach: 6 }, { ach: 6 }]
];
export function vent(i) {
  const intl = i.basis === "intl";
  const rows = (i.rows || []).map(x => {
    const L = n(x.length), W = n(x.width), H = n(x.height) || 3, A = L * W || n(x.area), vol = A * H;
    const def = (VENT_TYPES.find(t => t[0] === x.type) || VENT_TYPES[VENT_TYPES.length - 1])[intl ? 3 : 2];
    const ach = x.ach !== "" && x.ach != null ? n(x.ach) : def.ach;
    let lps;
    if (ach) lps = vol * ach / 3.6;
    else lps = (def.lpsm2 || 0) * A + (def.lpsfix || 0) * n(x.fixtures) + (def.lpsp || 0) * n(x.people);
    const fire = x.type === "carpark" ? vol * 12 / 3.6 : 0;
    return { ...x, A, vol, ach: ach || (lps * 3.6 / (vol || 1)), lps, m3h: lps * 3.6, cfm: lps * 2.119, fire, fireM3h: fire * 3.6, vents: x.type === "carpark" ? A * 0.025 : 0, rep: repOf(i.bldg, x.floor) };
  });
  return { rows, intl, m3h: rows.reduce((a, x) => a + x.m3h * x.rep, 0) };
}

// ducts: equal friction; friction by Darcy-Weisbach with the Altshul-Tsal factor (ASHRAE Fundamentals), galvanised steel ε = 0.09 mm
const RHO = 1.2, NU = 1.51e-5, EPS = 0.00009;
export function ductLoss(lps, Dm) {
  const Q = lps / 1000, A = Math.PI * Dm * Dm / 4, v = Q / A, Re = v * Dm / NU;
  let f = 0.11 * Math.pow(EPS / Dm + 68 / Re, 0.25);
  if (f < 0.018) f = 0.85 * f + 0.0028;
  return { v, dp: f / Dm * RHO * v * v / 2 };
}
const ceil50 = x => Math.ceil(x / 50 - 1e-9) * 50;
export const rectEq = (a, b) => 1.30 * Math.pow(a * b, 0.625) / Math.pow(a + b, 0.25);
export function duct(i) {
  const rate = n(i.friction) || 0.8, vmain = n(i.v_main) || 7.5, vbranch = n(i.v_branch) || 5, aspect = n(i.aspect) || 2;
  const rows = (i.rows || []).map(x => {
    const lps = n(x.lps);
    if (!(lps > 0)) return { ...x, lps: 0 };
    let lo = 0.05, hi = 3;
    for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (ductLoss(lps, mid).dp > rate) lo = mid; else hi = mid; }
    let D = hi;
    const vmax = x.type === "branch" ? vbranch : vmain;
    const Dv = Math.sqrt(4 * lps / 1000 / (Math.PI * vmax));
    if (Dv > D) D = Dv;
    const Dr = Math.max(100, ceil50(D * 1000));
    // rectangular with the chosen aspect ratio and the same friction (Huebscher equivalent diameter)
    let b = 50; while (rectEq(aspect * b, b) < Dr) b += 5;
    const rb = ceil50(b), ra = ceil50(aspect * b);
    const r = ductLoss(lps, Dr / 1000);
    return { ...x, lps, D: Dr, v: r.v, dp: r.dp, ra, rb, rv: lps / 1000 / (ra / 1000 * rb / 1000) };
  });
  return { rows, rate, vmain, vbranch, aspect };
}

/** result summary in one line, for lists */
export function summary(kind, inp) {
  try {
    if (kind === "water") { const o = waterDemand(inp); return o.daily ? `${Math.round(o.daily).toLocaleString("en-IN")} L/day · UG ${o.ug.toLocaleString("en-IN")} L · OH ${o.oh.toLocaleString("en-IN")} L` : ""; }
    if (kind === "pipe") { const o = pipeSizing(inp); return o.rows.length ? `${o.rows.length} pipe${o.rows.length === 1 ? "" : "s"} sized` : ""; }
    if (kind === "riser") { const o = riser(inp); return o.rows.length ? `${o.floors} floors × ${o.risers} riser${o.risers === 1 ? "" : "s"}${o.booster ? ` · booster for floor${o.booster.floors.length === 1 ? "" : "s"} ${o.booster.floors.join(", ")}` : " · pressure OK"}` : ""; }
    if (kind === "pump") { const o = pumpHead(inp); return o.m3h ? `${r(o.m3h, 1)} m³/h at ${r(o.design, 1)} m · ${o.motor} kW` : ""; }
    if (kind === "drain") { const o = drainage(inp); return o.rows.length ? `${o.rows.length} stack${o.rows.length === 1 ? "" : "s"}/branch${o.rows.length === 1 ? "" : "es"} sized` : ""; }
    if (kind === "points") { const o = points(inp); return o.units ? `${o.units} unit${o.units === 1 ? "" : "s"} · ${Math.round(o.md)} kW · ${o.tx ? o.tx + " kVA transformer" : o.lt ? "LT supply" : ""}` : ""; }
    if (kind === "elecload") { const o = elecLoad(inp); return o.md ? `${Math.round(o.md)} kW · ${Math.round(o.kva)} kVA${o.tx ? ` · ${o.tx} kVA transformer` : ""}${o.dg ? ` · ${o.dg} kVA DG` : ""}` : ""; }
    if (kind === "cable") { const o = cable(inp); return o.pick ? `${o.pick.mm} mm² · ${o.In} A · ${o.pick.vd.toFixed(1)}% drop` : ""; }
    if (kind === "lighting") { const o = lighting(inp); return o.total ? `${o.total} fittings · ${Math.round(o.watts)} W` : ""; }
    if (kind === "earthing") { const o = earthing(inp); return `${o.count} electrode${o.count === 1 ? "" : "s"}${o.size ? ` · ${o.size} mm² conductor` : ""}`; }
    if (kind === "hvacload") { const o = hvacLoad(inp); return o.tr ? `${o.tr.toFixed(1)} TR` : ""; }
    if (kind === "vent") { const o = vent(inp); const t = o.rows.reduce((a, x) => a + x.m3h, 0); return t ? `${Math.round(t).toLocaleString("en-IN")} m³/h` : ""; }
    if (kind === "duct") { const o = duct(inp); return o.rows.filter(x => x.D).length ? `${o.rows.filter(x => x.D).length} ducts sized` : ""; }
    if (kind === "firereq") { const o = fireReq(inp); return o.row?.self ? "Self-certification" : o.level ? `${o.level}${o.w ? ` · pump ${o.w.pump.toLocaleString("en-IN")} L/min · ${Math.round(o.w.water).toLocaleString("en-IN")} L` : ""}` : (o.row?.defer ? "Hydraulic calculation needed" : ""); }
    if (kind === "alarm") { const o = alarm(inp); return o.det || o.mcp ? `${o.det} detectors · ${o.mcp} call points · ${o.snd} sounders${o.battery ? ` · ${o.battery} Ah` : ""}` : ""; }
    if (kind === "fire") { const o = fire(inp); return o.heads ? `${o.heads} sprinklers · ${o.lv} landing valves` : (o.lv ? `${o.lv} landing valves` : ""); }
    if (KINDS2[kind]) return summary2(kind, inp);
  } catch { /* incomplete inputs */ }
  return "";
}

/** inputs a new sheet starts with */
export function blank(kind) {
  if (KINDS2[kind]) return blank2(kind);
  if (kind === "water") return { rows: [{ use: "res", label: USE.res.label, per: "person", count: "", lpcd: 135 }], ug_days: 1, oh_days: 0.5, fire_reserve: 0, round_to: 500, fill_hours: 1, hot_people: "", hot_lpcd: 40 };
  if (kind === "pipe") return { basis: "india", use: "private", material: "cpvc", vmax: 1.8, fittings_pct: 30, path: false, start_head: "", min_pressure: 7, max_pressure: 35, rows: [{ name: "Riser to first floor", length: "", rise: "" }] };
  if (kind === "riser") return { basis: "india", use: "private", material: "cpvc", vmax: 1.8, flat: { wc: 2, basin: 3, shower: 2, sink: 1, wm: 1 }, floors: 7, ffh: 3, first_level: 3, risers: 4,
    oht_outlet: 24.5, outlet_height: 2.1, header_length: 15, branch_length: 12, fittings_pct: 30, min_pressure: 7, max_pressure: 35 };
  if (kind === "pump") return { purpose: "Transfer pump, sump to overhead tank", flow_m3h: "", sump_level: "", delivery_level: "", static: "", length: "", fittings_pct: 30, residual: 0, material: "cpvc", dn: "", vmax: 1.8, efficiency: 55, margin_pct: 10 };
  if (kind === "drain") return { basis: "india", use: "private", min_wc_dn: 100, rows: [{ name: "Soil stack SS-1", type: "stack", storeys: 3 }] };
  if (kind === "points") return blankPoints();
  if (kind === "elecload") return { basis: "india", voltage: 415, pf: 0.9, diversity: 80, spare_pct: 20, tx_loading: 80, dg_loading: 80, dwg_floors: 7,
    rows: [{ name: "Flats: lighting and power", kind: "power", qty: 28, kw: 5, df: 60, essential: false }, { name: "Common lighting", kind: "light", qty: 1, kw: 4, df: 100, essential: true }, { name: "Lifts", kind: "lift", qty: 2, kw: 7.5, df: 70, essential: true }, { name: "Pumps", kind: "pump", qty: 2, kw: 2.2, df: 100, essential: true }] };
  if (kind === "cable") return { basis: "india", phases: "3", voltage: 415, kw: "", pf: 0.9, length: "", material: "cu", insulation: "xlpe", ca: 1, cg: 1, vd_limit: 5 };
  if (kind === "lighting") return { basis: "india", rows: [{ name: "Office", type: "office", length: "", width: "", hm: 2.2, lux: "", lumens: 3600, watts: 36, uf: 0.6, mf: 0.8 }] };
  if (kind === "earthing") return { basis: "india", rho: 100, rod_length: 3, rod_dia: 40, target: 2, conductor: "cu", fault_ka: 10, time: 1 };
  if (kind === "hvacload") return { basis: "india", t_out: 35, t_in: 24, dw: 10, shgc: 0.6, u_glass: 5.7, u_wall: 2.0, u_roof: 2.5, oa_person: 2.5, safety: 10,
    rows: [{ name: "Office", area: "", people: "", glass: "", orient: "W", wall: "", roof: false, lpd: 10, epd: 15 }] };
  if (kind === "vent") return { basis: "india", rows: [{ name: "Basement car park", type: "carpark", length: "", width: "", height: 3, ach: "", fixtures: "", people: "" }] };
  if (kind === "duct") return { friction: 0.8, v_main: 7.5, v_branch: 5, aspect: 2, rows: [{ name: "Main duct", type: "main", lps: "" }] };
  if (kind === "firereq") return { occupancy: "A-III", height: "", floor_area: "", star34: false, basement: false, basement_spr: false, ev: false, kitchen: false, duration: "", top_hydrant: "", low_hydrant: "", friction: 5, dwg_floors: "", dwg_basements: "", dwg_ffh: 3 };
  if (kind === "alarm") return { basis: "india", addressable: false, voice: false, ambient: 55, sounder_db: 100, sounder_max: 25, heat_listing: 15.2, standby_hours: 24, alarm_minutes: 30, margin_pct: 25,
    floors: [{ name: "Ground floor", exits: 2, travel: 25 }], rows: [{ name: "Shop", floor: "Ground floor", type: "smoke", length: "", width: "", height: 3, corridor: false, sleeping: false }] };
  if (kind === "fire") return { basis: "india", standard: "is15105", sprinklered: true, top_outlet_height: "", fire_friction: "", rows: [{ name: "Basement car park", hazard: "OH1", length: "", width: "" }], floors: "", risers: 1, reels_per_floor: "", perimeter: "", yard_spacing: 45 };
  return {};
}

/** a clean sheet: the design settings stay (code values, velocities, factors) but nothing about a particular building */
export function empty(kind) {
  if (KINDS2[kind]) return empty2(kind);
  const b = blank(kind);
  const clear = (row, keep = []) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, keep.includes(k) || typeof v === "boolean" ? v : typeof v === "number" || v === "" ? "" : k === "name" || k === "label" ? "" : v]));
  switch (kind) {
    case "points": return { ...b, units: [], floors: [], fdata: {}, bldg: undefined, common: [] };
    case "riser": return { ...b, flat: {}, floors: "", first_level: "", risers: "", oht_outlet: "", header_length: "", branch_length: "" };
    case "elecload": return { ...b, dwg_floors: "", rows: [{ name: "", kind: "power", qty: 1, kw: "", df: "", essential: false }] };
    case "alarm": return { ...b, floors: [{ name: "Ground floor", exits: "", travel: "" }], rows: [{ name: "", floor: "Ground floor", type: "smoke", length: "", width: "", height: 3, corridor: false, sleeping: false }] };
    case "fire": return { ...b, rows: [{ name: "", hazard: "OH1", length: "", width: "" }], risers: "" };
    case "water": return { ...b, rows: [{ ...b.rows[0], label: "", count: "" }] };
    case "pipe": case "drain": case "duct": return { ...b, rows: [clear(b.rows[0], ["type", "storeys"])] };
    case "lighting": return { ...b, rows: [{ ...b.rows[0], name: "" }] };
    case "hvacload": return { ...b, rows: [{ ...b.rows[0], name: "" }] };
    case "vent": return { ...b, rows: [{ ...b.rows[0], name: "", type: "toilet" }] };
    default: return b;
  }
}

/** inputs to reset when a sheet's design basis changes */
export function basisPatch(kind, basis) {
  const b = basisOf(basis);
  if (kind === "pipe" || kind === "riser") return { basis, units: {}, vmax: b.vmax, min_pressure: b.min_pressure, max_pressure: b.max_pressure };
  if (kind === "drain") return { basis, units: {}, min_wc_dn: b.min_wc_dn };
  if (kind === "fire") return { basis, standard: b.fire, overrides: {} };
  if (kind === "alarm") return { basis, margin_pct: basis === "intl" ? 20 : 25 };
  if (["points", "elecload", "cable", "lighting", "earthing", "hvacload", "vent"].includes(kind)) return { basis };
  return { basis };
}
