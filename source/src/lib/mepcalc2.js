// More design calculations: lightning protection risk (IS/IEC 62305-2), fresh air with energy recovery and DOAS (ASHRAE 62.1),
// sprinkler and hydrant hydraulics with pump head, sewage treatment plant, rainwater harvesting, rooftop solar PV and DG sets.
// Imported values from mepcalc.js are only used inside functions (the two modules import each other).
import { n, r, MOTORS, DG_SETS, hwLoss, velocity } from "./mepcalc.js";

const ceilTo = (v, step) => Math.ceil(v / step - 1e-9) * step;
const pickUp = (list, v) => list.find(x => x >= v - 1e-9) ?? null;
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const dv = (v, d) => (v === "" || v == null ? d : n(v));     // a value, or the default when left blank

export const KINDS2 = {
  hydraulic: { name: "Sprinkler and hydrant hydraulics, pump head and power", role: "FP", short: "Fire hydraulics" },
  lightning: { name: "Lightning protection risk assessment (IS/IEC 62305-2)", role: "E", short: "Lightning risk" },
  solar: { name: "Rooftop solar PV", role: "E", short: "Solar PV" },
  dg: { name: "DG set sizing with motor starting", role: "E", short: "DG set" },
  stp: { name: "Sewage treatment plant (MBBR)", role: "P", short: "STP" },
  rwh: { name: "Rainwater harvesting and downpipes", role: "P", short: "Rainwater" },
  erv: { name: "Fresh air, energy recovery (ERV / HRV) and DOAS", role: "M", short: "Fresh air & ERV" }
};
export const HINTS2 = {
  hydraulic: "Sprinkler design flow and remote-head pressure, hydrant flow and residual pressure, pipe friction along the run, pump duty, head, motor and jockey",
  lightning: "Risk of loss of life R1 against the tolerable 10⁻⁵, the protection class needed, air terminations, down conductors, earthing and surge protection",
  solar: "Plant size from roof area, consumption and sanctioned load; modules, inverter, yearly generation, savings and payback",
  dg: "Running and motor-starting kVA, DG rating, fuel, day tank, CPCB stack height and breaker",
  stp: "Sewage flow, peak, equalisation, MBBR reactor and media, air and blower, settler, chlorine contact, treated water reuse",
  rwh: "Run-off from roofs and paving, peak flow and downpipes, storage tank, recharge pits and yearly harvest",
  erv: "Outdoor air by ASHRAE 62.1, the fresh air load at Goa's humid design day, what an HRV or ERV recovers, DOAS coil, and yearly savings"
};

// ================================================================== psychrometrics (sea level)
const P_ATM = 101.325;
export const pws = t => 0.61078 * Math.exp(17.27 * t / (t + 237.3));                        // kPa, Tetens
export const wFromRh = (t, rh) => { const pw = rh * pws(t); return 0.622 * pw / (P_ATM - pw); };
export const wFromWb = (t, wb) => { const ws = wFromRh(wb, 1); return ((2501 - 2.326 * wb) * ws - 1.006 * (t - wb)) / (2501 + 1.86 * t - 4.186 * wb); };
export const enthalpy = (t, w) => 1.006 * t + w * (2501 + 1.86 * t);                      // kJ/kg dry air
export const rhOf = (t, w) => { const pw = w * P_ATM / (0.622 + w); return pw / pws(t); };
export const dewOf = w => { const pw = w * P_ATM / (0.622 + w); const a = Math.log(pw / 0.61078); return 237.3 * a / (17.27 - a); };

// ================================================================== fresh air, ERV / HRV and DOAS
// ASHRAE 62.1 Table 6-1: people rate Rp (L/s per person), area rate Ra (L/s per m²), default occupancy per 100 m².
export const OA_SPACES = [
  ["office", "Office space", 2.5, 0.3, 5], ["conf", "Conference / meeting room", 2.5, 0.3, 50], ["reception", "Reception / lobby", 2.5, 0.3, 30],
  ["class", "Classroom (age 9 and over)", 5.0, 0.6, 35], ["lecture", "Lecture hall", 3.8, 0.3, 65], ["library", "Library", 2.5, 0.6, 10],
  ["retail", "Retail sales floor", 3.8, 0.6, 15], ["mall", "Mall common area", 3.8, 0.3, 40], ["dining", "Restaurant dining", 3.8, 0.9, 70],
  ["cafe", "Cafeteria / fast food", 3.8, 0.9, 100], ["hotelroom", "Hotel bedroom", 2.5, 0.3, 10], ["hotellobby", "Hotel lobby", 3.8, 0.3, 30],
  ["gym", "Gym / health club", 10, 0.3, 40], ["bank", "Bank / clinic waiting", 3.8, 0.3, 15], ["other", "Other (enter rates)", 2.5, 0.3, 10]
];
export const OA = Object.fromEntries(OA_SPACES.map(([k, l, rp, ra, d]) => [k, { label: l, rp, ra, dens: d }]));
const recover = (o, i, es, el, ratio) => {
  const k = Math.min(1, Math.max(0, ratio));
  const t = o.t - es * k * (o.t - i.t), w = o.w - el * k * (o.w - i.w);
  return { t, w, h: enthalpy(t, w) };
};
export function erv(i) {
  const rows = (i.rows || []).map(x => {
    const s = OA[x.type] || OA.other;
    const A = n(x.area), rp = x.rp !== "" && x.rp != null ? n(x.rp) : s.rp, ra = x.ra !== "" && x.ra != null ? n(x.ra) : s.ra;
    const P = x.people !== "" && x.people != null ? n(x.people) : Math.round(A * s.dens / 100);
    const vbz = rp * P + ra * A;
    return { ...x, A, P, rp, ra, vbz, auto: !(x.people !== "" && x.people != null) };
  });
  const ez = n(i.ez) || 1;
  const vbz = sum(rows, x => x.vbz), vot = vbz / ez;
  const out = { t: n(i.t_out) || 32 }; out.w = wFromWb(out.t, n(i.wb_out) || 27); out.h = enthalpy(out.t, out.w);
  const ins = { t: n(i.t_in) || 24 }; ins.w = wFromRh(ins.t, (n(i.rh_in) || 50) / 100); ins.h = enthalpy(ins.t, ins.w);
  const m = vot / 1000 * 1.15;                                   // kg/s dry air (ρ ≈ 1.15 kg/m³ warm and humid)
  const load = { total: m * (out.h - ins.h), sens: m * 1.02 * (out.t - ins.t) }; load.lat = load.total - load.sens;
  const ratio = vot > 0 ? (n(i.exhaust_pct) || 0) / 100 : 0;      // exhaust air through the recovery core, as a share of outdoor air
  const opts = {
    none: { name: "No energy recovery", es: 0, el: 0 },
    hrv: { name: "HRV (sensible only)", es: (n(i.hrv_eff) || 70) / 100, el: 0 },
    erv: { name: "ERV (sensible and latent)", es: (n(i.erv_sens) || 70) / 100, el: (n(i.erv_lat) || 60) / 100 }
  };
  // yearly: the recovery at the average outdoor condition over the operating hours
  const avg = { t: n(i.avg_t) || 29 }; avg.w = wFromWb(avg.t, n(i.avg_wb) || 25.5); avg.h = enthalpy(avg.t, avg.w);
  const hours = (n(i.hours) || 10) * (n(i.days) || 300), cop = n(i.cop) || 3.2, tariff = n(i.tariff) || 9;
  const fanKw = vot * (n(i.sfp) || 1.0) / 1000;                   // extra fan power for the recovery unit (both fans), kW
  const cmp = Object.fromEntries(Object.entries(opts).map(([k, o]) => {
    const sa = recover(out, ins, o.es, o.el, ratio);
    const rec = Math.max(0, m * (out.h - sa.h));
    const saAvg = recover(avg, ins, o.es, o.el, ratio);
    const recAvg = Math.max(0, m * (avg.h - saAvg.h));
    const kwh = recAvg / cop * hours, fanKwh = k === "none" ? 0 : fanKw * hours;
    return [k, { ...o, sa, rec, tr: rec / 3.517, kwh, fanKwh, net: kwh - fanKwh, rupees: (kwh - fanKwh) * tariff, left: load.total - rec }];
  }));
  const pick = cmp[i.recovery] || cmp.erv;
  // DOAS: cool the air leaving the recovery unit to the dew point the rooms need, delivered about 1 K above it
  let doas = null;
  if (i.doas) {
    const dp = n(i.dew) || 12.5, wl = Math.min(pick.sa.w, wFromRh(dp, 1)), tl = dp + 1;
    const hl = enthalpy(tl, wl), coil = Math.max(0, m * (pick.sa.h - hl));
    const roomLat = m * 2501 * Math.max(0, ins.w - wl), roomSens = m * 1.02 * (ins.t - tl);
    doas = { dp, wl, tl, rh: rhOf(tl, wl), coil, tr: coil / 3.517, roomLat, roomSens, reheat: i.reheat || "none" };
  }
  return { rows, ez, vbz, vot, m3h: vot * 3.6, cfm: vot * 2.119, out, ins, avg, m, load, ratio, cmp, pick, doas, hours, cop, tariff, fanKw };
}

// ================================================================== sprinkler and hydrant hydraulics
// Hazards: density (mm/min) and assumed area of operation (m²) as IS 15105 / EN 12845; coverage per head and minimum pressure as EN 12845.
export const SPR_HAZ = {
  LH: ["Light hazard", 2.25, 84, 21, 0.7], OH1: ["Ordinary hazard 1", 5, 72, 12, 0.35], OH2: ["Ordinary hazard 2", 5, 144, 12, 0.35],
  OH3: ["Ordinary hazard 3", 5, 216, 12, 0.35], OH4: ["Ordinary hazard 4", 5, 360, 12, 0.35], HHP1: ["High hazard process 1", 7.5, 260, 9, 0.5], HHP2: ["High hazard process 2", 10, 260, 9, 0.5]
};
// steel fire mains: nominal → internal diameter (mm); IS 1239 heavy up to 150, IS 3589 6.3 mm wall above
export const FIRE_PIPES = [[25, 25.9], [32, 34.4], [40, 40.3], [50, 51.3], [65, 67.0], [80, 79.0], [100, 103.4], [125, 128.9], [150, 154.1], [200, 206.5], [250, 260.4]];
export const FIRE_PUMPS = [180, 380, 450, 600, 900, 1200, 1350, 1620, 2280, 2850, 3200, 4500, 5700, 7600];        // L/min, common rated flows
const BAR = 10.197;     // m of water per bar
export function hydraulic(i) {
  const C = n(i.c_factor) || 120, vmax = n(i.vmax) || 5, eff = (n(i.efficiency) || 65) / 100, margin = dv(i.margin_pct, 10) / 100;
  const hz = SPR_HAZ[i.hazard] || SPR_HAZ.OH1;
  const density = i.density !== "" && i.density != null ? n(i.density) : hz[1], area = i.design_area !== "" && i.design_area != null ? n(i.design_area) : hz[2];
  const perHead = i.head_area !== "" && i.head_area != null ? n(i.head_area) : hz[3], pmin = i.p_min !== "" && i.p_min != null ? n(i.p_min) : hz[4];
  const K = n(i.k_factor) || 80;
  const spr = i.sprinklers === false ? null : (() => {
    const heads = Math.ceil(area / perHead - 1e-9), q = density * perHead;
    const pHead = Math.max(pmin, (q / K) ** 2);
    const flow = heads * q * (1 + dv(i.imbalance_pct, 15) / 100) + n(i.hose_lpm);
    return { heads, q, pHead, flow, termM: pHead * BAR };
  })();
  const hyd = i.hydrants === false ? null : { flow: n(i.hyd_flow) || 2280, termM: (n(i.hyd_residual) || 3.5) * BAR };
  const run = sys => {
    const S = sys === "spr" ? spr : hyd;
    if (!S) return null;
    const rows = (i.rows || []).filter(x => (x.system || "spr") === sys).map(x => {
      const lpm = n(x.flow) || S.flow, lps = lpm / 60;
      const dn = n(x.dn), id = (FIRE_PIPES.find(p => p[0] === dn) || [])[1];
      if (!id) return { ...x, lpm, dn, err: "Choose a pipe size" };
      const len = n(x.length) + n(x.fittings), loss100 = hwLoss(lps, id, C), fric = loss100 / 100 * len, v = velocity(lps, id);
      return { ...x, lpm, dn, id, v, loss100, len, fric, rise: n(x.rise), fast: v > vmax };
    });
    const fric = sum(rows, x => x.fric || 0), rise = sum(rows, x => x.rise || 0);
    const suction = n(i.suction_lift);                         // + pump above the lowest water level (suction lift), − flooded suction
    const head = S.termM + fric + rise + suction;
    const design = head * (1 + margin);
    const ratedFlow = pickUp(FIRE_PUMPS, S.flow) || ceilTo(S.flow, 100);
    const kw = 1000 * 9.81 * ratedFlow / 60000 * design / eff / 1000;
    const motor = pickUp(MOTORS, kw * 1.1) || ceilTo(kw * 1.1, 10);
    return { rows, fric, rise, suction, head, design, bar: design / BAR, ratedFlow, kw, motor, flow: S.flow };
  };
  const rs = run("spr"), rh = run("hyd");
  const mainHead = Math.max(rs?.design || 0, rh?.design || 0);
  const jockey = { flow: 180, head: mainHead + 10 };
  jockey.kw = 1000 * 9.81 * jockey.flow / 60000 * jockey.head / 0.5 / 1000; jockey.motor = pickUp(MOTORS, jockey.kw * 1.1);
  const tSpr = n(i.spr_minutes) || 60, tHyd = n(i.hyd_minutes) || 60;
  const water = (spr ? spr.flow * tSpr : 0) + (hyd ? hyd.flow * tHyd : 0);
  return { C, vmax, eff, margin, hz, density, area, perHead, pmin, K, spr, hyd, rs, rh, jockey, tSpr, tHyd, water, fast: [...(rs?.rows || []), ...(rh?.rows || [])].some(x => x.fast) };
}

// ================================================================== lightning protection risk, IS/IEC 62305-2 (single zone, loss of human life R1)
export const LP_CD = [["0.25", "Surrounded by higher objects or trees"], ["0.5", "Surrounded by objects of the same height or smaller"], ["1", "Isolated: no other objects nearby"], ["2", "Isolated on a hilltop or knoll"]];
export const LP_CE = [["1", "Rural"], ["0.5", "Suburban"], ["0.1", "Urban"], ["0.01", "Urban with buildings over 20 m"]];
export const LP_RT = [["1e-2", "Agricultural soil, concrete"], ["1e-3", "Marble, ceramic tiles"], ["1e-4", "Gravel, moquette, carpet"], ["1e-5", "Asphalt, linoleum, wood"]];
export const LP_RF = [["0.1", "High fire risk (e.g. timber, stores of combustibles)"], ["0.01", "Ordinary fire risk"], ["0.001", "Low fire risk"], ["0", "No fire risk"]];
export const LP_RP = [["1", "No fire protection provisions"], ["0.5", "Extinguishers, hydrants, manual alarm, escape routes"], ["0.2", "Automatic sprinklers or automatic fire alarm"]];
export const LP_HZ = [["1", "No special hazard"], ["2", "Low panic: up to 2 floors and 100 people"], ["5", "Average panic or difficult evacuation (hospitals, 100 to 1,000 people)"], ["10", "High panic: over 1,000 people"]];
export const LP_USE = { res: ["Residential, other", 0.01], office: ["Office, commercial, industrial", 0.02], public: ["Entertainment, place of worship, museum", 0.05], hotel: ["Hotel, school, hospital, civic building", 0.1] };
export const LPL = [
  { k: "none", name: "No LPS", PB: 1, PEB: 1 },
  { k: "IV", name: "Class IV", PB: 0.2, PEB: 0.05, sphere: 60, mesh: "20 × 20", down: 20 },
  { k: "III", name: "Class III", PB: 0.1, PEB: 0.05, sphere: 45, mesh: "15 × 15", down: 15 },
  { k: "II", name: "Class II", PB: 0.05, PEB: 0.02, sphere: 30, mesh: "10 × 10", down: 10 },
  { k: "I", name: "Class I", PB: 0.02, PEB: 0.01, sphere: 20, mesh: "5 × 5", down: 10 }
];
export function lightning(i) {
  const L = n(i.length), W = n(i.width), H = n(i.height);
  const Ng = n(i.ng) || 0.1 * (n(i.td) || 0);
  const AD = L * W + 2 * 3 * H * (L + W) + Math.PI * (3 * H) ** 2;
  const CD = n(i.cd) || 0.5;
  const ND = Ng * AD * CD * 1e-6;
  const lines = (i.lines || []).map(x => {
    const LL = n(x.length) || 1000, CI = x.install === "buried" ? 0.5 : 1, CT = x.tx ? 0.2 : 1, CE = n(x.ce) || n(i.ce) || 0.5;
    return { ...x, LL, AL: 40 * LL, CI, CT, CE, NL: Ng * 40 * LL * CI * CE * CT * 1e-6 };
  });
  const NL = sum(lines, x => x.NL);
  const rt = n(i.rt) || 1e-2, LT = 1e-2, LF = (LP_USE[i.use] || LP_USE.res)[1], rp = n(i.rp) || 0.5, rf = i.rf === "0" ? 0 : (n(i.rf) || 0.01), hz = n(i.hz) || 1;
  const PTA = n(i.pta) || 1, PTU = n(i.ptu) || 1;
  const LA = rt * LT, LU = rt * LT, LB = rp * rf * hz * LF, LV = LB;
  const RT = 1e-5;
  const levels = LPL.map(p => {
    const PA = PTA * p.PB, PU = PTU * p.PEB, PV = p.PEB;
    const RA = ND * PA * LA, RB = ND * p.PB * LB, RU = NL * PU * LU, RV = NL * PV * LV;
    const R1 = RA + RB + RU + RV;
    return { ...p, RA, RB, RU, RV, R1, ok: R1 <= RT };
  });
  const need = levels.find(x => x.ok) || levels[levels.length - 1];
  const perim = 2 * (L + W);
  const lps = need.k === "none" ? null : { ...need, downs: Math.max(2, Math.ceil(perim / need.down - 1e-9)), perim };
  return { L, W, H, Ng, AD, CD, ND, lines, NL, rt, LT, LF, rp, rf, hz, LA, LB, LU, LV, RT, levels, none: levels[0], need, lps, tolerable: levels[0].ok };
}

// ================================================================== rooftop solar PV
export const INVERTERS = [1, 2, 3, 3.3, 4, 5, 6, 8, 10, 12, 15, 17, 20, 25, 30, 33, 40, 50, 60, 75, 80, 100, 110, 125, 150, 175, 200, 250, 330];
export function solar(i) {
  const roof = n(i.roof_area) * (n(i.usable_pct) || 70) / 100;
  const wp = n(i.module_wp) || 550, ma = n(i.module_area) || 2.58, sf = n(i.spacing) || 1.3;
  const byRoof = roof / (ma * sf) * wp / 1000;
  const yieldK = n(i.yield) || 1400;
  const byUse = n(i.annual_kwh) ? n(i.annual_kwh) * (n(i.offset_pct) || 100) / 100 / yieldK : Infinity;
  const bySanction = n(i.sanctioned_kw) || Infinity;
  const target = Math.min(byRoof, byUse, bySanction);
  const governs = target === byRoof ? "roof" : target === byUse ? "use" : "sanction";
  const modules = Math.max(0, Math.floor(target * 1000 / wp + 1e-9));
  const kwp = modules * wp / 1000;
  const ratio = n(i.dc_ac) || 1.15;
  const inverter = kwp > 0 ? (pickUp(INVERTERS, kwp / ratio) || ceilTo(kwp / ratio, 50)) : 0;
  const gen = kwp * yieldK, tariff = n(i.tariff) || 8, cost = kwp * (n(i.cost_kwp) || 50000);
  const subsidy = Math.min(cost, n(i.subsidy));
  const savings = gen * tariff, payback = savings > 0 ? (cost - subsidy) / savings : 0;
  return { roof, wp, ma, sf, byRoof, byUse, bySanction, governs, modules, kwp, area: modules * ma * sf, inverter, ratio, yieldK, gen, daily: gen / 365, tariff, cost, subsidy, savings, payback,
    co2: gen * (n(i.co2) || 0.72) / 1000, weight: modules * (n(i.module_kg) || 28) + kwp * 60 };
}

// ================================================================== DG set with motor starting
export const STARTS = { dol: ["Direct on line", 6], sd: ["Star-delta", 2.5], soft: ["Soft starter", 3], vfd: ["Variable speed drive", 1.5], none: ["Not a motor", 1] };
export function dg(i) {
  const rows = (i.rows || []).map(x => {
    const q = n(x.qty) || 1, kw = n(x.kw) * q, pf = n(x.pf) || (x.start && x.start !== "none" ? 0.8 : 0.9);
    const kva = kw / pf, mult = (STARTS[x.start] || STARTS.none)[1];
    const startKva = x.start && x.start !== "none" ? n(x.kw) / pf * mult : 0;     // one motor of the group starting
    return { ...x, q, kwEach: n(x.kw), kw, pf, kva, mult, startKva };
  });
  const kw = sum(rows, x => x.kw), kva = sum(rows, x => x.kva);
  const big = rows.reduce((a, x) => (x.startKva > (a?.startKva || 0) ? x : a), null);
  const loading = (n(i.loading) || 80) / 100, trans = n(i.transient) || 2;
  const byRun = kva / loading;
  const step = big ? kva - big.kva / big.q + big.startKva : 0;            // everything running, then the largest motor starts
  const byStart = big ? step / trans : 0;
  const need = Math.max(byRun, byStart);
  const set = pickUp(DG_SETS, need);
  const sfc = n(i.sfc) || 0.27, hours = n(i.hours) || 8;
  const fuelLh = kw * sfc, tank = ceilTo(fuelLh * hours, 50);
  const stack = n(i.bldg_height) + 0.2 * Math.sqrt(set || need);
  const amps = (set || need) * 1000 / (Math.sqrt(3) * (n(i.voltage) || 415));
  return { rows, kw, kva, big, loading, trans, byRun, step, byStart, need, set, governs: byStart > byRun ? "start" : "run", sfc, hours, fuelLh, tank, stack, amps };
}

// ================================================================== sewage treatment plant (MBBR)
export const STP_SIZES = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 750, 1000];   // kL/day
export function stp(i) {
  const rows = (i.rows || []).map(x => ({ ...x, litres: n(x.count) * n(x.lpcd) }));
  const water = sum(rows, x => x.litres) + n(i.extra_lpd);
  const Q = water * (n(i.sewage_pct) || 80) / 100 / 1000;                   // kL/day = m³/day
  const plant = Q > 0 ? (pickUp(STP_SIZES, Q) || ceilTo(Q, 100)) : 0;
  const peak = n(i.peak) || 3;
  const qh = plant / 24, qpk = qh * peak;
  const bodIn = n(i.bod_in) || 300, bodOut = n(i.bod_out) || 10, tss = n(i.tss_in) || 300;
  const load = plant * (bodIn - bodOut) / 1000;                                // kg BOD removed / day
  const eq = plant * (n(i.eq_hours) || 8) / 24;
  const salr = n(i.salr) || 5, ssa = n(i.media_ssa) || 500, fill = (n(i.fill_pct) || 50) / 100;
  const mediaArea = load * 1000 / salr, media = mediaArea / ssa, reactor = media / fill;
  const o2 = load * (n(i.o2_per_bod) || 2.0);                                 // kg O₂ / day
  const sote = (n(i.sote) || 15) / 100;
  const procAir = o2 / 24 / (0.232 * 1.2 * sote);
  const eqAir = eq * (n(i.eq_air) || 0.7);                                      // coarse-bubble mixing of the equalisation tank, m³/h per m³
  const airM3h = procAir + eqAir;
  const depth = n(i.depth) || 4;
  const blowerKw = airM3h / 3600 * (depth * 9810 + 15000) / 0.55 / 1000;    // + 15 kPa for diffusers and pipes
  const settler = qpk / (n(i.sor) || 1.0);                                     // m², at peak flow
  const cct = plant * (n(i.cct_min) || 30) / 1440;
  const sludgeKg = load * (n(i.yield) || 0.4);
  const sludgeM3 = sludgeKg / (0.02 * 1000);                                  // at 2% solids
  const holding = sludgeM3 * (n(i.sludge_days) || 7);
  const treated = plant * (n(i.treated_days) || 1);
  const flush = n(i.flush_people) * (n(i.flush_lpcd) || 45) / 1000, garden = n(i.garden_m2) * (n(i.garden_lpm2) || 5) / 1000;
  const vol = eq + reactor + settler * 3.5 + cct + holding + treated;
  return { rows, water, Q, plant, peak, qh, qpk, bodIn, bodOut, tss, load, eq, salr, ssa, fill, mediaArea, media, reactor, o2, sote, procAir, eqAir, airM3h, depth, blowerKw,
    blower: pickUp(MOTORS, blowerKw * 1.15), settler, cct, sludgeKg, sludgeM3, holding, treated, flush, garden, reuse: flush + garden, vol, footprint: vol / 3.5 * 1.3 };
}

// ================================================================== rainwater harvesting
export const SURFACES = { roof: ["Roof (RCC, sheets, tiles)", 0.85], paved: ["Paved / concrete", 0.7], gravel: ["Gravel, paver blocks", 0.5], green: ["Lawn, garden", 0.2] };
// vertical downpipe capacity, Wyly-Eaton (BS EN 12056-3 eq. 13), filling ratio f, roughness 0.25 mm: Q (L/s)
export const downpipeLps = (d, f = 0.2) => 2.5e-4 * Math.pow(0.25, -1 / 6) * Math.pow(f, 5 / 3) * Math.pow(d, 8 / 3);
export const DOWNPIPES = [75, 100, 110, 150, 160];
export function rwh(i) {
  const rows = (i.rows || []).map(x => { const c = x.c !== "" && x.c != null ? n(x.c) : (SURFACES[x.type] || SURFACES.roof)[1]; return { ...x, A: n(x.area), c, ca: n(x.area) * c }; });
  const CA = sum(rows, x => x.ca), roofCA = sum(rows.filter(x => x.type === "roof"), x => x.ca);
  const I = n(i.intensity) || 100, f = n(i.fill) || 0.2, dp = n(i.dp_dia) || 100;
  const peak = CA * I / 3600, roofPeak = roofCA * I / 3600;                      // L/s
  const cap = downpipeLps(dp, f);
  const pipes = rows.filter(x => x.type === "roof").map(x => ({ ...x, q: x.ca * I / 3600, n: Math.max(1, Math.ceil(x.ca * I / 3600 / cap - 1e-9)) }));
  const ff = n(i.first_flush) || 2;
  const store = Math.max(0, (n(i.store_mm) || 25) - ff) * roofCA;                // litres
  const tank = store > 0 ? ceilTo(store, 1000) : 0;
  const rech = Math.max(0, (n(i.recharge_mm) || 50) * CA - tank);              // litres for recharge from the design storm
  const pd = n(i.pit_dia) || 1.5, ph = n(i.pit_depth) || 3, voids = (n(i.voids) || 40) / 100, kp = n(i.perc) || 0;   // perc: mm/h through the base and sides (0 = storage only)
  const pitVol = Math.PI * pd * pd / 4 * ph * voids * 1000 + kp / 1000 * (Math.PI * pd * pd / 4 + Math.PI * pd * ph) * 1000;
  const pits = rech > 0 ? Math.ceil(rech / pitVol - 1e-9) : 0;
  const annual = (n(i.annual_mm) || 3000) * CA * (n(i.eff_pct) || 80) / 100 / 1000;   // kL a year
  return { rows, CA, roofCA, I, f, dp, peak, roofPeak, cap, pipes, ff, store, tank, rech, pitVol, pits, annual };
}

// ================================================================== one-line summaries and starting inputs
export function summary2(kind, inp) {
  const f0 = v => Math.round(v).toLocaleString("en-IN");
  if (kind === "erv") { const o = erv(inp); return o.vot ? `${f0(o.vot)} L/s fresh air · ${r(o.load.total / 3.517, 1)} TR · ${o.pick.name.split(" (")[0]} saves ${r(o.pick.tr, 1)} TR` : ""; }
  if (kind === "hydraulic") { const o = hydraulic(inp); const p = [o.rs && `sprinkler ${f0(o.rs.ratedFlow)} L/min at ${r(o.rs.design, 0)} m`, o.rh && `hydrant ${f0(o.rh.ratedFlow)} L/min at ${r(o.rh.design, 0)} m`].filter(Boolean); return p.length ? "Pumps: " + p.join(" · ") : ""; }
  if (kind === "lightning") { const o = lightning(inp); return o.AD && o.Ng ? (o.tolerable ? "Risk tolerable without an LPS" : `LPS ${o.need.name}${o.need.ok ? "" : " (still above 10⁻⁵)"} · R1 ${o.none.R1.toExponential(1)}`) : ""; }
  if (kind === "solar") { const o = solar(inp); return o.kwp ? `${r(o.kwp, 1)} kWp · ${o.modules} modules · ${f0(o.gen)} kWh/yr` : ""; }
  if (kind === "dg") { const o = dg(inp); return o.kw ? `${o.set || "Over 2,000"} kVA DG · ${f0(o.kw)} kW running` : ""; }
  if (kind === "stp") { const o = stp(inp); return o.plant ? `${o.plant} KLD STP · ${r(o.reactor, 1)} m³ MBBR · ${f0(o.airM3h)} m³/h air` : ""; }
  if (kind === "rwh") { const o = rwh(inp); return o.CA ? `${f0(o.tank)} L tank · ${o.pits} recharge pit${o.pits === 1 ? "" : "s"} · ${f0(o.annual)} kL/yr` : ""; }
  return "";
}
export function blank2(kind) {
  if (kind === "erv") return { t_out: 32, wb_out: 27, t_in: 24, rh_in: 50, ez: 1, recovery: "erv", exhaust_pct: 100, hrv_eff: 70, erv_sens: 70, erv_lat: 60, doas: true, dew: 12.5, reheat: "heatpipe",
    avg_t: 29, avg_wb: 25.5, hours: 10, days: 300, cop: 3.2, tariff: 9, sfp: 1.0, rows: [{ name: "Open office", type: "office", area: 1000, people: 100, rp: "", ra: "" }] };
  if (kind === "hydraulic") return { sprinklers: true, hydrants: true, hazard: "OH1", density: "", design_area: "", head_area: "", p_min: "", k_factor: 80, imbalance_pct: 15, hose_lpm: 0,
    hyd_flow: 2280, hyd_residual: 3.5, c_factor: 120, vmax: 5, suction_lift: -0.5, efficiency: 65, margin_pct: 10, spr_minutes: 60, hyd_minutes: 60,
    rows: [{ name: "Remote branch to cross main", system: "spr", flow: "", dn: 50, length: 18, fittings: 6, rise: 0 }, { name: "Cross main to installation valve", system: "spr", flow: "", dn: 100, length: 45, fittings: 15, rise: 0 },
      { name: "Sprinkler riser to the top floor", system: "spr", flow: "", dn: 150, length: 24, fittings: 6, rise: 21 }, { name: "Installation valve to pump", system: "spr", flow: "", dn: 150, length: 30, fittings: 12, rise: 0 }, { name: "Pump to top landing valve (wet riser)", system: "hyd", flow: "", dn: 150, length: 60, fittings: 20, rise: 24 }] };
  if (kind === "lightning") return { length: 30, width: 15, height: 24, td: 50, ng: "", cd: "0.5", use: "res", rt: "1e-2", rf: "0.01", rp: "0.5", hz: "1", pta: "1", ptu: "1",
    lines: [{ name: "Power supply (LT cable)", length: 1000, install: "buried", ce: "0.5", tx: false }, { name: "Telecom", length: 1000, install: "aerial", ce: "0.5", tx: false }] };
  if (kind === "solar") return { roof_area: 400, usable_pct: 70, module_wp: 550, module_area: 2.58, spacing: 1.3, yield: 1400, annual_kwh: 60000, offset_pct: 100, sanctioned_kw: 50, dc_ac: 1.15, tariff: 8, cost_kwp: 50000, subsidy: 0, co2: 0.72, module_kg: 28 };
  if (kind === "dg") return { voltage: 415, loading: 80, transient: 2, sfc: 0.27, hours: 8, bldg_height: 24,
    rows: [{ name: "Lifts", kw: 7.5, qty: 2, pf: "", start: "vfd" }, { name: "Water transfer pump", kw: 2.2, qty: 1, pf: "", start: "dol" }, { name: "Common lighting", kw: 4, qty: 1, pf: "", start: "none" }, { name: "Fire jockey pump", kw: 3.7, qty: 1, pf: "", start: "dol" }] };
  if (kind === "stp") return { rows: [{ use: "res", label: "Residents", count: 140, lpcd: 135 }], extra_lpd: 0, sewage_pct: 80, peak: 3, bod_in: 300, bod_out: 10, tss_in: 300, eq_hours: 8, salr: 5, media_ssa: 500, fill_pct: 50,
    o2_per_bod: 2, sote: 15, depth: 4, sor: 1, cct_min: 30, yield: 0.4, sludge_days: 7, treated_days: 1, flush_people: 140, flush_lpcd: 45, garden_m2: 300, garden_lpm2: 5 };
  if (kind === "rwh") return { intensity: 100, fill: 0.2, dp_dia: 100, first_flush: 2, store_mm: 25, recharge_mm: 50, pit_dia: 1.5, pit_depth: 3, voids: 40, perc: 0, annual_mm: 3000, eff_pct: 80,
    rows: [{ name: "Main roof", type: "roof", area: 450, c: "" }, { name: "Driveway and parking", type: "paved", area: 300, c: "" }] };
  return {};
}
export function empty2(kind) {
  const b = blank2(kind);
  if (kind === "erv") return { ...b, rows: [{ name: "", type: "office", area: "", people: "", rp: "", ra: "" }] };
  if (kind === "hydraulic") return { ...b, rows: [{ name: "", system: "spr", flow: "", dn: 50, length: "", fittings: "", rise: "" }, { name: "", system: "hyd", flow: "", dn: 150, length: "", fittings: "", rise: "" }] };
  if (kind === "lightning") return { ...b, length: "", width: "", height: "" };
  if (kind === "solar") return { ...b, roof_area: "", annual_kwh: "", sanctioned_kw: "" };
  if (kind === "dg") return { ...b, bldg_height: "", rows: [{ name: "", kw: "", qty: 1, pf: "", start: "none" }] };
  if (kind === "stp") return { ...b, rows: [{ use: "res", label: "", count: "", lpcd: 135 }], flush_people: "", garden_m2: "" };
  if (kind === "rwh") return { ...b, rows: [{ name: "", type: "roof", area: "", c: "" }] };
  return b;
}
