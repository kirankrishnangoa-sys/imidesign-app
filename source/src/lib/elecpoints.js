// Electrical points, circuits and risers: from the switchboards in each room to the flat or shop DB, the meter, the rising
// main and the transformer and DG. Room by room the designer lists the switchboards and what is on them (light switches,
// fan switch and regulator, 6 A and 16 A sockets, AC, geyser, TV, data, CCTV …). The sheet groups the points into circuits,
// sizes each MCB and wire, the DB, the meter and the submain from the meter to the DB, and adds the units up floor by floor.
import { n, BREAKERS, CABLES, TRANSFORMERS, DG_SETS, earthing as earthCalc, EARTH_SIZES } from "./mepcalc.js";
import { hasFloors, levels as bLevels, generate as bGenerate } from "./building.js";

// point catalogue: modules on the plate, circuit group, default load in W
// groups: light (lighting circuit), s6 (6 A socket circuit), s16 (16 A power circuit), ded (a circuit of its own), elv (low voltage), none
export const ITEMS = {
  sw_light: { label: "Light switch", m: 1, g: "light", w: 20, pts: true, rating: "6 A one-way switch" },
  sw_2way: { label: "Light switch, two-way", m: 1, g: "light", w: 20, pts: true, rating: "6 A two-way switch" },
  sw_fan: { label: "Fan switch", m: 1, g: "light", w: 60, rating: "6 A switch for the fan point" },
  reg: { label: "Fan regulator", m: 2, g: "none", w: 0, rating: "Step or electronic regulator" },
  sw_exh: { label: "Exhaust fan switch", m: 1, g: "light", w: 40, rating: "6 A switch for the exhaust fan point" },
  bell: { label: "Bell push", m: 1, g: "light", w: 10, rating: "Bell push and bell point" },
  s6: { label: "6 A socket with switch", m: 3, g: "s6", w: 100, rating: "6 A 3-pin socket + 6 A switch" },
  usb: { label: "USB charging point", m: 2, g: "s6", w: 20, rating: "Twin USB charger" },
  s16: { label: "16 A socket with switch", m: 4, g: "s16", w: 1000, rating: "6/16 A socket + 16 A switch" },
  ac: { label: "AC point", m: 4, g: "ded", w: 1800, min: 20, rating: "20 A DP switch with indicator + 16 A socket" },
  geyser: { label: "Geyser point", m: 2, g: "ded", w: 2000, min: 20, rating: "20 A DP switch with indicator" },
  appl: { label: "Kitchen appliance point", m: 4, g: "ded", w: 2000, min: 16, rating: "16 A socket + switch (hob, oven, microwave)" },
  wm: { label: "Washing machine point", m: 4, g: "ded", w: 2000, min: 16, rating: "16 A socket + switch" },
  pump: { label: "Pump / motor point", m: 2, g: "ded", w: 1500, min: 16, rating: "20 A DP switch and starter for a pump or motor" },
  ev: { label: "EV charger point", m: 2, g: "ded", w: 7400, min: 40, rating: "40 A DP isolator to a 7.4 kW charger, RCD type A or B" },
  outdoor: { label: "Outdoor / garden light switch", m: 1, g: "light", w: 15, pts: true, rating: "6 A switch for weatherproof outdoor lights" },
  tv: { label: "TV outlet", m: 1, g: "elv", sys: "tv", rating: "Coaxial TV outlet" },
  data: { label: "Data outlet (RJ45)", m: 1, g: "elv", sys: "data", rating: "Cat 6 RJ45 outlet" },
  tel: { label: "Telephone outlet", m: 1, g: "elv", sys: "tel", rating: "RJ11 outlet" },
  vdp: { label: "Video door phone / intercom", m: 0, g: "elv", sys: "vdp", rating: "Indoor unit point" },
  cctv: { label: "CCTV camera point", m: 0, g: "elv", sys: "cctv", rating: "Camera point (PoE)" },
  sec: { label: "Security / alarm sensor", m: 0, g: "elv", sys: "sec", rating: "Sensor point" },
  blank: { label: "Blank or indicator", m: 1, g: "none", w: 0, rating: "Blank plate or indicator" }
};
export const ELV = [["tv", "TV"], ["data", "Data"], ["tel", "Telephone"], ["vdp", "Door phone"], ["cctv", "CCTV"], ["sec", "Security"]];
export const BOXES = [1, 2, 3, 4, 6, 8, 12, 16, 18];          // standard modular box sizes
export const RCCBS = [25, 40, 63, 80, 100];
export const SPN_WAYS = [4, 6, 8, 12, 16], TPN_WAYS = [4, 6, 8, 12];
// circuit groups: limits per circuit and the smallest MCB. Lighting: not more than 10 points and 800 W per circuit (IS 732 practice)
export const GROUPS = {
  light: { label: "Lighting", maxPts: 10, maxW: 800, min: 6, wire: 1.5 },
  s6: { label: "6 A sockets", maxPts: 8, maxW: 1500, min: 10, wire: 2.5 },
  s16: { label: "16 A power", maxPts: 2, maxW: 3000, min: 16, wire: 2.5 },
  ded: { label: "Dedicated", maxPts: 1, maxW: Infinity, min: 16, wire: 2.5 }
};

const b = (id, name, items) => ({ id, name, items: items.map(([type, qty, pts]) => ({ type, qty, ...(pts ? { pts } : {}) })) });
export const ROOMS = {
  entrance: ["Entrance", [b("e1", "Main door", [["bell", 1], ["sw_light", 1]]), b("e2", "Points", [["vdp", 1], ["cctv", 0]])]],
  living: ["Living room", [b("l1", "Entry board", [["sw_light", 4], ["sw_fan", 1], ["reg", 1]]), b("l2", "TV wall", [["s6", 2], ["s16", 1], ["tv", 1], ["data", 1], ["usb", 1]]), b("l3", "AC", [["ac", 1]])]],
  dining: ["Dining", [b("d1", "Switchboard", [["sw_light", 2], ["sw_fan", 1], ["reg", 1], ["s6", 1]])]],
  bedroom: ["Bedroom", [b("b1", "Entry board", [["sw_light", 2], ["sw_fan", 1], ["reg", 1], ["s6", 1]]), b("b2", "Bedside", [["sw_2way", 1], ["s6", 1], ["usb", 1]]), b("b3", "AC", [["ac", 1]]), b("b4", "Study / TV", [["s6", 1], ["data", 1], ["tv", 0]])]],
  kitchen: ["Kitchen", [b("k1", "Entry board", [["sw_light", 2], ["sw_exh", 1], ["s6", 1]]), b("k2", "Counter", [["s16", 2], ["s6", 1]]), b("k3", "Appliances", [["appl", 1]])]],
  utility: ["Utility / wash", [b("u1", "Switchboard", [["sw_light", 1], ["wm", 1]])]],
  toilet: ["Toilet", [b("t1", "Outside door", [["sw_light", 2], ["sw_exh", 1], ["geyser", 1]]), b("t2", "Mirror", [["s6", 1]])]],
  balcony: ["Balcony", [b("y1", "Switchboard", [["sw_light", 1], ["s6", 1]])]],
  passage: ["Passage", [b("p1", "Switchboard", [["sw_2way", 2]])]],
  shop: ["Shop", [b("s1", "Entry board", [["sw_light", 4, 2], ["sw_fan", 1], ["reg", 1]]), b("s2", "Counter", [["s6", 2], ["s16", 1], ["data", 1], ["usb", 1]]), b("s3", "AC", [["ac", 1]]), b("s4", "Points", [["cctv", 1]])]],
  studio: ["Studio room", [b("st1", "Entry board", [["sw_light", 3], ["sw_fan", 1], ["reg", 1], ["s6", 1]]), b("st2", "Bed side", [["sw_2way", 1], ["s6", 1], ["usb", 1]]), b("st3", "TV / work", [["s6", 2], ["tv", 1], ["data", 1]]), b("st4", "AC", [["ac", 1]])]],
  master: ["Master bedroom", [b("m1", "Entry board", [["sw_light", 3], ["sw_fan", 1], ["reg", 1], ["s6", 1]]), b("m2", "Bed side", [["sw_2way", 2], ["s6", 2], ["usb", 1]]), b("m3", "AC", [["ac", 1]]), b("m4", "TV", [["s6", 2], ["tv", 1], ["data", 1]]), b("m5", "Dresser", [["sw_light", 1], ["s6", 1]])]],
  study: ["Study", [b("sd1", "Entry board", [["sw_light", 2], ["sw_fan", 1], ["reg", 1]]), b("sd2", "Desk", [["s6", 2], ["data", 1], ["usb", 1]])]],
  puja: ["Puja room", [b("pj1", "Switchboard", [["sw_light", 2], ["s6", 1]])]],
  store: ["Store", [b("sr1", "Switchboard", [["sw_light", 1]])]],
  servant: ["Servant room", [b("sv1", "Switchboard", [["sw_light", 1], ["sw_fan", 1], ["reg", 1], ["s6", 1]])]],
  stair: ["Staircase", [b("sc1", "Each landing", [["sw_2way", 2]])]],
  lobby: ["Lobby / corridor", [b("lb1", "Switchboard", [["sw_light", 4, 2], ["s6", 1]]), b("lb2", "Points", [["cctv", 1]])]],
  terrace: ["Terrace", [b("tr1", "Switchboard", [["sw_light", 2, 2], ["s16", 1]])]],
  garden: ["Garden / outdoor", [b("g1", "Switchboard", [["outdoor", 3, 2], ["s16", 1]]), b("g2", "Points", [["cctv", 2]])]],
  garage: ["Garage / car porch", [b("ga1", "Switchboard", [["sw_light", 2], ["s16", 1]]), b("ga2", "EV", [["ev", 0]])]],
  parking: ["Parking bay", [b("pk1", "Lighting panel", [["sw_light", 6, 4]]), b("pk2", "Power", [["s16", 2]]), b("pk3", "Points", [["cctv", 2]])]],
  ramp: ["Ramp", [b("rp1", "Switchboard", [["sw_light", 2, 3]])]],
  pumproom: ["Pump room", [b("pr1", "Switchboard", [["sw_light", 2], ["s16", 1]]), b("pr2", "Pumps", [["pump", 2]])]],
  liftroom: ["Lift machine room", [b("lm1", "Switchboard", [["sw_light", 2], ["sw_exh", 1], ["s16", 1]])]],
  security: ["Security cabin", [b("sy1", "Switchboard", [["sw_light", 1], ["sw_fan", 1], ["reg", 1], ["s6", 2]]), b("sy2", "Points", [["vdp", 1], ["cctv", 1]])]],
  office: ["Office / cabin", [b("o1", "Entry board", [["sw_light", 3, 2], ["sw_fan", 1], ["reg", 1]]), b("o2", "Desk", [["s6", 2], ["data", 2], ["usb", 1]]), b("o3", "AC", [["ac", 1]])]]
};
let seq = 0;
const uid = () => "x" + Date.now().toString(36) + (seq++).toString(36);
/** a room from its template, with fresh ids */
export function roomFrom(key, name) {
  const [label, boards] = ROOMS[key] || ROOMS.living;
  return { id: uid(), name: name || label, template: key, boards: boards.map(x => ({ ...JSON.parse(JSON.stringify(x)), id: uid() })) };
}
export const UNIT_TEMPLATES = {
  blank: ["Unit (add your own rooms)", []],
  studio: ["Studio apartment", [["entrance"], ["studio"], ["kitchen", "Kitchenette"], ["toilet", "Toilet"], ["balcony"]]],
  "1bhk": ["1 BHK flat", [["entrance"], ["living"], ["kitchen"], ["bedroom", "Bedroom"], ["toilet", "Toilet"], ["balcony"]]],
  "2bhk": ["2 BHK flat", [["entrance"], ["living"], ["dining"], ["kitchen"], ["utility"], ["bedroom", "Bedroom 1"], ["bedroom", "Bedroom 2"], ["toilet", "Toilet 1"], ["toilet", "Toilet 2"], ["balcony"], ["passage"]]],
  "3bhk": ["3 BHK flat", [["entrance"], ["living"], ["dining"], ["kitchen"], ["utility"], ["bedroom", "Bedroom 1"], ["bedroom", "Bedroom 2"], ["bedroom", "Bedroom 3"], ["toilet", "Toilet 1"], ["toilet", "Toilet 2"], ["toilet", "Toilet 3"], ["balcony"], ["passage"]]],
  "4bhk": ["4 BHK flat", [["entrance"], ["living"], ["dining"], ["kitchen"], ["utility"], ["master", "Master bedroom"], ["bedroom", "Bedroom 2"], ["bedroom", "Bedroom 3"], ["bedroom", "Bedroom 4"], ["toilet", "Toilet 1"], ["toilet", "Toilet 2"], ["toilet", "Toilet 3"], ["toilet", "Toilet 4"], ["balcony"], ["passage"], ["servant"]]],
  villa: ["Villa", [["entrance"], ["living"], ["dining"], ["kitchen"], ["utility"], ["puja"], ["master", "Master bedroom"], ["bedroom", "Bedroom 2"], ["bedroom", "Bedroom 3"], ["study"], ["toilet", "Toilet 1"], ["toilet", "Toilet 2"], ["toilet", "Toilet 3"], ["toilet", "Powder room"], ["stair", "Internal staircase"], ["terrace"], ["garden"], ["garage"], ["pumproom", "Pump and sump"], ["security"]]],
  house: ["Independent house", [["entrance"], ["living"], ["dining"], ["kitchen"], ["puja"], ["bedroom", "Bedroom 1"], ["bedroom", "Bedroom 2"], ["bedroom", "Bedroom 3"], ["toilet", "Toilet 1"], ["toilet", "Toilet 2"], ["store"], ["stair", "Staircase"], ["terrace"], ["garden", "Compound and gate"], ["garage", "Car porch"]]],
  shop: ["Shop", [["shop"], ["toilet", "Toilet"]]],
  office: ["Office", [["office", "Cabin"], ["office", "Workstations"], ["toilet", "Toilet"], ["kitchen", "Pantry"]]],
  basement: ["Basement parking", [["parking", "Parking zone 1"], ["parking", "Parking zone 2"], ["ramp"], ["lobby", "Lift lobby"], ["pumproom"], ["store", "Electrical room"]]],
  common: ["Common areas", [["lobby", "Entrance lobby"], ["stair", "Staircase 1"], ["stair", "Staircase 2"], ["lobby", "Floor corridors"], ["liftroom"], ["terrace"], ["security"]]]
};
export function unitFrom(key, name) {
  const [label, rooms] = UNIT_TEMPLATES[key] || UNIT_TEMPLATES["2bhk"];
  return { id: uid(), name: name || label, rooms: rooms.map(([r, nm]) => roomFrom(r, nm)) };
}

/** the default sheet: the 2 BHK example, 7 floors of 4 flats over a stilt, with lifts, pumps and common lighting */
export function blankPoints() {
  const u = unitFrom("2bhk", "Type A (2 BHK)");
  return { basis: "india", voltage: 415, pf: 0.9, unit_df: 60, diversity: 50, spare_pct: 20, three_phase_kw: 5, ht_kva: 100, e_rho: 100, e_len: 3, e_dia: 40, e_target: 2, e_treat: 0, e_mat: "gi", e_time: 1, e_fault_ka: "", tx_loading: 80, dg_loading: 80, dg_flats_pct: 0,
    meters: "room", horizontal: 15, meter_run: 10, vd_limit: 3, min_submain: 4, loads: {},
    units: [u],
    typical: [], ...(() => { const bldg = bGenerate({ ground: "Stilt (parking)", gh: 3, upper: 7, h: 3, typical: true }); return { bldg, floors: [], fdata: { [bldg.floors[1].id]: { counts: { [u.id]: 4 } } } }; })(),
    common: [{ name: "Common lighting", kw: 4, qty: 1, df: 100, essential: true }, { name: "Lifts", kw: 7.5, qty: 2, df: 70, essential: true }, { name: "Water pumps", kw: 2.2, qty: 2, df: 100, essential: true }, { name: "Fire pumps (on DG)", kw: 0, qty: 1, df: 100, essential: true }] };
}

const wOf = (inp, type, item) => n(item.w) || n((inp.loads || {})[type]) || ITEMS[type]?.w || 0;
const breaker = (I, min) => BREAKERS.find(x => x >= Math.max(min || 6, I * 1.25)) || null;
const wireFor = (In, g) => In <= 6 ? 1.5 : In <= 10 ? (g === "light" ? 1.5 : 2.5) : In <= 16 ? 2.5 : In <= 25 ? 4 : In <= 32 ? 6 : In <= 40 ? 10 : 16;

/** floors from the floor rows: a row can stand for several typical floors (repeat), and each floor's level comes from the
 *  floor-to-floor heights below it, starting at the lowest floor's level. Older rows that only give a level keep it. */
export function expandFloors(rows, base) {
  let lvl = n(base);
  const floors = [];
  (rows || []).forEach((r, gi) => {
    const rep = Math.max(1, Math.round(n(r.repeat) || 1));
    const h = n(r.h) || 3;
    const own = (r.h === undefined || r.h === "" || r.h === null) && r.level !== undefined && r.level !== "";
    const start = own ? n(r.level) : lvl;
    const from = r.from === undefined || r.from === "" ? 1 : n(r.from);
    for (let k = 0; k < rep; k++) floors.push({ ...r, name: rep > 1 ? `${r.name || "Floor"} ${from + k}` : (r.name || `Floor ${floors.length + 1}`), level: start + k * h, h, group: gi, typical: rep > 1 });
    lvl = start + rep * h;
  });
  const low = floors.length ? Math.min(...floors.map(f => f.level)) : n(base);
  return { floors, roof: lvl, low, height: lvl - Math.max(0, Math.min(0, low)) };
}
/** a unit with its typical rooms filled in from the sheet's typical room list */
export function resolveUnit(inp, u) {
  const lib = Object.fromEntries((inp.typical || []).map(t => [t.id, t]));
  return { ...u, rooms: (u.rooms || []).map(rm => rm.typ && lib[rm.typ] ? { ...rm, boards: lib[rm.typ].boards || [] } : rm) };
}
/** a deep copy with fresh ids, for duplicating a room or a unit type */
export function cloneRoom(rm, name) { const c = JSON.parse(JSON.stringify(rm)); c.id = uid(); c.name = name || `${rm.name} (copy)`; (c.boards || []).forEach(b => { b.id = uid(); }); return c; }
export function cloneUnit(u, name) { return { id: uid(), name: name || `${u.name} (copy)`, rooms: (u.rooms || []).map(rm => ({ ...cloneRoom(rm, rm.name) })) }; }
export { uid };

/** one unit type: boards and their modules, circuits, DB */
export function unitDesign(inp, u0) {
  const u = resolveUnit(inp, u0);
  const pf = n(inp.pf) || 0.9;
  const boards = [], elv = Object.fromEntries(ELV.map(([k]) => [k, 0])), pointsByGroup = { light: [], s6: [], s16: [], ded: [] };
  let lightPts = 0, fanPts = 0;
  for (const room of u.rooms || []) for (const bd of room.boards || []) {
    let mods = 0; const parts = [];
    for (const it of bd.items || []) {
      const t = ITEMS[it.type]; const q = Math.max(0, Math.round(n(it.qty)));
      if (!t || !q) continue;
      mods += t.m * q;
      const pts = t.pts ? Math.max(1, Math.round(n(it.pts) || 1)) : 1;
      parts.push({ type: it.type, q, pts, label: t.label });
      if (t.g === "elv") { elv[t.sys] += q; continue; }
      if (t.g === "none") continue;
      const w = wOf(inp, it.type, it);
      if (it.type === "sw_fan") fanPts += q;
      if (t.pts) lightPts += q * pts;
      const bk = `${room.id}|${bd.id}`;
      if (t.g === "ded") for (let k = 0; k < q; k++) pointsByGroup.ded.push({ room: room.name, bk, type: it.type, n: 1, w, min: t.min });
      else pointsByGroup[t.g].push({ room: room.name, bk, type: it.type, n: q * pts, w: w * q * pts });
    }
    boards.push({ key: `${room.id}|${bd.id}`, roomId: room.id, room: room.name, name: bd.name, mods, box: mods ? (BOXES.find(x => x >= mods) || Math.ceil(mods / 18) * 18) : 0, parts });
  }
  // circuits: fill each circuit up to the group's limits, room by room
  const circuits = [];
  for (const g of ["light", "s6", "s16"]) {
    const G = GROUPS[g], mine = [];
    for (const p of pointsByGroup[g]) {
      let left = p.n; const wEach = p.w / p.n;
      while (left > 0) {
        // first circuit with room left (keeps rooms together, fills circuits before opening new ones)
        let cur = mine.find(c => c.pts < G.maxPts && c.w + wEach <= G.maxW);
        if (!cur) { cur = { g, label: G.label, rooms: [], boards: [], pts: 0, w: 0 }; mine.push(cur); }
        const fit = Math.max(1, Math.min(left, G.maxPts - cur.pts, Math.floor((G.maxW - cur.w) / (wEach || 1) + 1e-9)));
        cur.pts += fit; cur.w += fit * wEach; left -= fit;
        if (!cur.rooms.includes(p.room)) cur.rooms.push(p.room);
        if (!cur.boards.includes(p.bk)) cur.boards.push(p.bk);
      }
    }
    circuits.push(...mine);
  }
  for (const p of pointsByGroup.ded) circuits.push({ g: "ded", label: ITEMS[p.type].label.replace(" point", ""), rooms: [p.room], boards: [p.bk], pts: 1, w: p.w, min: p.min });
  const conn = circuits.reduce((a, c) => a + c.w, 0);
  const three = conn / 1000 > (n(inp.three_phase_kw) || 5);
  circuits.forEach((c, i) => {
    c.no = i + 1; c.I = c.w / (230 * pf);
    c.In = breaker(c.I, c.min || GROUPS[c.g].min);
    c.wire = Math.max(GROUPS[c.g].wire, wireFor(c.In, c.g));
  });
  // balance circuits over the phases, largest first
  const ph = { R: 0, Y: 0, B: 0 };
  if (three) [...circuits].sort((a, b) => b.w - a.w).forEach(c => { const p = Object.keys(ph).sort((a, b) => ph[a] - ph[b])[0]; c.phase = p; ph[p] += c.w; });
  const demand = conn * (n(inp.unit_df) || 100) / 100;
  const V = three ? 415 : 230;
  const I = three ? demand / (Math.sqrt(3) * 415 * pf) : demand / (230 * pf);
  const maxPh = three ? Math.max(ph.R, ph.Y, ph.B) * (n(inp.unit_df) || 100) / 100 / (230 * pf) : I;
  const incomer = breaker(Math.max(I, maxPh), three ? 16 : 25);
  const rccb = RCCBS.find(x => x >= incomer) || incomer;
  const ways = three ? (TPN_WAYS.find(x => x >= Math.ceil(circuits.length * 1.2 / 3)) || 12) : (SPN_WAYS.find(x => x >= Math.ceil(circuits.length * 1.2)) || 16);
  return { u, boards, circuits, elv, conn, demand, three, V, I, incomer, rccb, ways, ph, lightPts, fanPts, modules: boards.reduce((a, x) => a + x.mods, 0) };
}

/** submain from the meter to the DB: XLPE armoured Cu (or 1-core FRLS in conduit for small sizes), Iz ≥ incomer, voltage drop within the limit */
export function submain(three, kw, In, L, pf, limit, minMm = 4) {
  const V = three ? 415 : 230;
  const Ib = kw > 0 ? (three ? kw * 1000 / (Math.sqrt(3) * V * pf) : kw * 1000 / (V * pf)) : 0;
  for (const [mm, a, mv] of CABLES.xlpe) {
    if (a < In || mm < minMm) continue;
    const vd = (three ? mv : mv * 2 / Math.sqrt(3)) * Ib * L / 1000 / V * 100;
    if (vd <= limit) return { mm, It: a, vd, Ib, L, cores: three ? "4C" : "2C" };
  }
  return { mm: null, Ib, L, cores: three ? "4C" : "2C" };
}
export const meterFor = (three, In) => three ? (In > 100 ? "3Φ CT-operated meter" : "3Φ whole-current meter") : (In > 60 ? "1Φ meter, over 60 A: check with the utility" : "1Φ whole-current meter");

// ------------------------------------------------------------------ earthing
// Earth pits by the IS 3043 electrode formula (BS 7430 on the international basis); at least two pits for each system so
// one can be tested or fail without losing the earth. Earth conductors by S = I√t ÷ k (IEC 60364-5-54); the earth wire run
// with each submain sized from the phase conductor (IEC 60364-5-54 Table 54.2: same size up to 16 mm², 16 mm² up to 35, half above).
export const GI_STRIPS = [[75, "25 × 3"], [150, "25 × 6"], [192, "32 × 6"], [240, "40 × 6"], [300, "50 × 6"], [500, "50 × 10"], [750, "75 × 10"]];
export const peSize = mm => mm <= 16 ? mm : mm <= 35 ? 16 : Math.ceil(mm / 2);
const conductorText = (mat, mm) => mat === "gi" ? `${(GI_STRIPS.find(g => g[0] >= mm) || GI_STRIPS[GI_STRIPS.length - 1])[1]} mm GI strip` : `${mm} mm² Cu`;
export function earthSystem(inp, o) {
  const tx = o.tx, dg = o.dg;
  const autoKa = tx ? tx * 1000 / (Math.sqrt(3) * 415 * 0.05) / 1000 : 10;     // transformer with 5% impedance; LT supplies about 10 kA
  const ka = n(inp.e_fault_ka) || Math.round(autoKa * 10) / 10;
  const mat = inp.e_mat === "cu" ? "cu" : "gi";
  const e = earthCalc({ basis: inp.basis, rho: inp.e_rho ?? 100, rod_length: inp.e_len ?? 3, rod_dia: inp.e_dia ?? 40, target: n(inp.e_target) || 2, conductor: mat, fault_ka: ka, time: n(inp.e_time) || 1 });
  // one pit's resistance, less any reduction from treating the pit (charcoal and salt, or an earth enhancing compound)
  const R1 = e.R1 * (1 - Math.min(80, n(inp.e_treat)) / 100), target = n(inp.e_target) || 2;
  const need = Math.max(1, Math.ceil(R1 / target - 1e-9));          // pits in parallel for the interconnected earth grid
  // every system gets at least two pits (one can be disconnected for testing); the rest go on the main earth grid
  const groups = [];
  if (tx) groups.push(["Transformer neutral", 2, "neutral"], ["Transformer body", 2, "body"]);
  if (dg) groups.push(["DG set neutral", 2, "neutral"], ["DG set body", 2, "body"]);
  groups.push([tx ? "Main LT panel earth grid" : "Main earth at the supply intake and LT panel", 2, "main"]);
  if ((o.common || []).some(x => /lift/i.test(x.name) && x.conn > 0)) groups.push(["Lift machine room", 2, "equip"]);
  if ((o.common || []).some(x => /pump/i.test(x.name) && x.conn > 0)) groups.push(["Pump room panel", 2, "equip"]);
  const base = groups.reduce((a, g) => a + g[1], 0);
  if (need > base) groups.find(g => g[2] === "main")[1] += need - base;
  const total = groups.reduce((a, g) => a + g[1], 0);
  const Rgrid = R1 / total;
  // copper for neutral earthing (k = 143), the chosen material for the earth grid and riser
  const I = ka * 1000, t = n(inp.e_time) || 1;
  const cuS = I * Math.sqrt(t) / 143, cuMm = EARTH_SIZES.cu.find(x => x >= cuS) || 240;
  const main = e.size || EARTH_SIZES[mat][EARTH_SIZES[mat].length - 1];
  return { e, R1, target, need, Rgrid, ka, autoKa, mat, groups, total, cuMm, main, mainText: conductorText(mat, main), neutralText: `${cuMm} mm² Cu (insulated)`, riserText: `2 runs of ${conductorText(mat, main)}` };
}

/** the whole building */
export function points(inp) {
  const pf = n(inp.pf) || 0.9, limit = n(inp.vd_limit) || 3;
  const types = (inp.units || []).map(u => unitDesign(inp, u));
  const T = Object.fromEntries(types.map(t => [t.u.id, t]));
  // the building's floors when set (a floor "same as" another takes its units), else the sheet's own floor rows
  const lv = hasFloors(inp.bldg)
    ? (() => { const L = bLevels(inp.bldg); return { floors: L.floors.map(f => ({ ...f, counts: inp.fdata?.[f.src]?.counts || {} })), roof: L.roof, low: L.low, height: L.aboveGround }; })()
    : expandFloors(inp.floors, inp.base_level);
  const floors = lv.floors.map(f => {
    const groups = types.filter(t => n(f.counts?.[t.u.id]) > 0).map(t => {
      const count = Math.round(n(f.counts[t.u.id]));
      const L = inp.meters === "floor" ? n(inp.horizontal) || 15 : Math.max(0, n(f.level)) + (n(inp.horizontal) || 15) + (n(inp.meter_run) || 10);
      const sm = submain(t.three, t.demand / 1000, t.incomer, L, pf, limit, n(inp.min_submain) || 4);
      return { t, count, L, sm, meter: meterFor(t.three, t.incomer) };
    });
    const units = groups.reduce((a, x) => a + x.count, 0), demand = groups.reduce((a, x) => a + x.count * x.t.demand, 0);
    const elv = Object.fromEntries(ELV.map(([k]) => [k, groups.reduce((a, x) => a + x.count * x.t.elv[k], 0)]));
    return { ...f, groups, units, demand, elv };
  });
  const unitsDemand = floors.reduce((a, f) => a + f.demand, 0) / 1000;      // kW, sum of unit demands
  const units = floors.reduce((a, f) => a + f.units, 0);
  const units0 = floors.reduce((a, f) => a + f.units, 0);
  const div = units0 > 1 ? (n(inp.diversity) || 100) / 100 : 1, spare = n(inp.spare_pct) / 100;
  const common = (inp.common || []).map(x => ({ ...x, conn: n(x.kw) * (n(x.qty) || 1), demand: n(x.kw) * (n(x.qty) || 1) * (x.df === "" || x.df == null ? 100 : n(x.df)) / 100 }));
  const commonDemand = common.reduce((a, x) => a + x.demand, 0);
  const flatsMd = unitsDemand * div;
  const md = (flatsMd + commonDemand) * (1 + spare);
  const kva = md / pf, amps = kva * 1000 / (Math.sqrt(3) * 415);
  const txLoad = (n(inp.tx_loading) || 80) / 100, dgLoad = (n(inp.dg_loading) || 80) / 100;
  const lt = kva <= (n(inp.ht_kva) || 100);      // small loads: LT supply straight from the utility, no consumer transformer
  const tx = lt ? null : (TRANSFORMERS.find(t => t * txLoad >= kva) || null);
  const ess = (common.filter(x => x.essential).reduce((a, x) => a + x.demand, 0) + flatsMd * n(inp.dg_flats_pct) / 100) * (1 + spare);
  const dg = ess > 0 ? (DG_SETS.find(d => d * dgLoad >= ess / pf) || null) : null;
  const incomer = BREAKERS.find(x => x >= amps * 1.25) || Math.ceil(amps * 1.25 / 100) * 100;
  const flatsAmps = flatsMd * 1000 / (Math.sqrt(3) * 415 * pf);
  const risingMain = BREAKERS.find(x => x >= flatsAmps * 1.25) || null;
  const elv = Object.fromEntries(ELV.map(([k]) => [k, floors.reduce((a, f) => a + f.elv[k], 0)]));
  const meters = floors.reduce((a, f) => a + f.units, 0) + (common.length ? 1 : 0);
  const out0 = { lt, tx, dg, common };
  const earth = earthSystem(inp, { ...out0 });
  floors.forEach(f => f.groups.forEach(g => { g.pe = g.sm.mm ? peSize(g.sm.mm) : null; }));
  return { earth, lt, div, roof: lv.roof, low: lv.low, height: lv.height, types, T, floors, units, unitsDemand, flatsMd, common, commonDemand, md, kva, amps, tx, txLoad, dg, dgLoad, ess, incomer, risingMain, flatsAmps, elv, meters, pf, limit };
}
