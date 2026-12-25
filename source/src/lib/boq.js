// Bill of quantities from a project's calculation sheets. Each sheet contributes the items it sizes: pipes by size and length, cables,
// fittings and outlets, equipment. Items with the same key from several sheets are added together. Quantities the sheets can't know
// (duct lengths, conduit runs) come through with no quantity, to be measured from the layouts and typed in.
import * as C from "./mepcalc.js";
import { points, ITEMS } from "./elecpoints.js";

const DISC = { P: "Plumbing", FP: "Fire protection", E: "Electrical", M: "HVAC" };
export const DISC_ORDER = ["Plumbing", "Fire protection", "Electrical", "HVAC"];
const R = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

function itemsOf(c) {
  const inp = c.inputs || {}, k = c.kind, out = [];
  // equipment that serves the whole building (transformer, DG, fire pumps, STP) is counted once even when two sheets both size it
  const ONCE = /^(tx-|dg-|fire-|diesel-|spr-pump|hyd-pump|stp-|inv-|erv-|fa-panel|booster|pump-|spr-iv|pv-acdb|dg-tank|dg-earth|spd-1)/;
  const add = (key, item, unit, qty, spec = "") => { if (qty === null || qty > 0) out.push({ key, item, unit, qty: qty === null ? null : R(qty, unit === "nos" || unit === "set" ? 0 : 1), spec, once: ONCE.test(key) }); };
  const pipeName = m => (C.PIPES[m] || C.PIPES.cpvc).name.split(" (")[0];
  try {
    if (k === "water") { const o = C.waterDemand(inp);
      add("tank-ug", "Underground sump, RCC, two compartments", "L", o.ug); add("tank-oh", "Overhead tank, two compartments", "L", o.oh);
      if (o.pumpM3h) add(`pump-transfer-${R(o.pumpM3h)}`, `Transfer pump set, ${R(o.pumpM3h)} m³/h, 1 working + 1 standby, with level controls`, "set", 1);
      if (o.solar) add("solar-water", `Solar or heat pump water heater, ${o.solar} L/day`, "set", 1); }
    if (k === "pipe") { const o = C.pipeSizing(inp); const kf = 1 + C.n(inp.fittings_pct) / 100;
      for (const x of o.rows) if (x.dn) add(`pipe-${inp.material}-${x.dn}`, `${pipeName(inp.material)} pipe, ${x.dn} mm, with fittings`, "m", C.n(x.length) ? C.n(x.length) * kf : null); }
    if (k === "riser") { const o = C.riser(inp);
      for (const x of o.rows) if (x.dn) add(`pipe-${inp.material}-${x.dn}`, `${pipeName(inp.material)} pipe, ${x.dn} mm, with fittings`, "m", x.len * o.risers);
      if (o.header.dn) add(`pipe-${inp.material}-${o.header.dn}`, `${pipeName(inp.material)} pipe, ${o.header.dn} mm, with fittings`, "m", C.n(inp.header_length));
      if (o.branch.dn) add(`pipe-${inp.material}-${o.branch.dn}`, `${pipeName(inp.material)} pipe, ${o.branch.dn} mm, with fittings`, "m", C.n(inp.branch_length) * o.floors * o.risers);
      if (o.prv.length) add("prv", "Pressure reducing valve station", "nos", o.prv.length * o.risers);
      if (o.booster) add("booster", `Booster pump set for floors ${o.booster.floors.join(", ")}`, "set", 1); }
    if (k === "pump") { const o = C.pumpHead(inp); if (o.m3h) add(`pump-${R(o.m3h)}-${R(o.design)}`, `${inp.purpose || "Pump"}: ${R(o.m3h)} m³/h at ${R(o.design)} m, ${o.motor} kW`, "set", 1); }
    if (k === "drain") { const o = C.drainage(inp);
      for (const x of o.rows) if (x.dn) add(`drain-${x.dn}`, `uPVC SWR drainage pipe, ${x.dn} mm, with fittings`, "m", x.type === "stack" ? (C.n(x.storeys) || 1) * 3.2 : C.n(x.length) || null); }
    if (k === "fire") { const o = C.fire(inp);
      add("spr-head", "Sprinkler, 15 mm K80, quartzoid bulb 68 °C", "nos", o.heads); add("lv", "Single-headed landing valve, 63 mm, with hose box and 2 × 15 m RRL hoses", "nos", o.lv);
      add("hr", "First-aid hose reel, 19 mm × 30 m", "nos", o.hr); add("yh", "Yard hydrant with hose cabinet", "nos", o.yard); }
    if (k === "firereq") { const o = C.fireReq(inp);
      if (o.w) { add("fire-tank", "Fire water tank", "L", o.w.water); add(`fire-main-${o.w.pump}`, `Main electric fire pump, ${o.w.pump} L/min at ${Math.round(o.head)} m`, "nos", 1);
        add(`fire-diesel-${o.w.pump}`, `Diesel fire pump, ${o.w.pump} L/min at ${Math.round(o.head)} m`, "nos", 1); add("fire-jockey", "Jockey pump, 180 L/min", "nos", 1); } }
    if (k === "hydraulic") { const o = C.hydraulic(inp);
      for (const r of [o.rs, o.rh]) if (r) for (const x of r.rows) if (x.id) add(`ms-${x.dn}`, `MS heavy fire main (IS 1239 / IS 3589), ${x.dn} mm, painted red`, "m", C.n(x.length));
      if (o.rs) add(`spr-pump-${o.rs.ratedFlow}`, `Sprinkler pump, ${o.rs.ratedFlow} L/min at ${Math.round(o.rs.design)} m, ${o.rs.motor} kW`, "nos", 1);
      if (o.rh) add(`hyd-pump-${o.rh.ratedFlow}`, `Main hydrant pump, ${o.rh.ratedFlow} L/min at ${Math.round(o.rh.design)} m, ${o.rh.motor} kW`, "nos", 1);
      const big = [o.rs, o.rh].filter(Boolean).sort((a, b) => b.ratedFlow - a.ratedFlow)[0];
      if (big) { add(`diesel-${big.ratedFlow}`, `Diesel standby pump, ${big.ratedFlow} L/min at ${Math.round(big.design)} m`, "nos", 1); add("fire-jockey", "Jockey pump, 180 L/min", "nos", 1); }
      if (o.spr) add("spr-iv", "Sprinkler installation control valve set with alarm gong", "set", 1); }
    if (k === "alarm") { const o = C.alarm(inp);
      add("fa-det", "Automatic detector (smoke / heat as layout) with base", "nos", o.det); add("fa-mcp", "Manual call point", "nos", o.mcp); add("fa-snd", "Sounder / hooter", "nos", o.snd);
      if (o.det || o.mcp) add(`fa-panel-${Math.max(1, o.zones)}`, `Fire alarm panel, ${Math.max(1, o.zones)} zone${Math.max(1, o.zones) === 1 ? "" : "s"}${inp.addressable ? ", addressable" : ""}, with ${o.battery || ""} Ah batteries`, "nos", 1);
      add("fa-cable", "FRLS fire survival cable, 2 core 1.5 mm²", "m", null); }
    if (k === "points") { const o = points(inp);
      const units = {}; for (const f of o.floors) for (const g of f.groups) units[g.t.u.id] = (units[g.t.u.id] || 0) + g.count;
      for (const t of o.types) { const nU = units[t.u.id] || 0; if (!nU) continue;
        for (const b of t.boards) for (const p of b.parts) add(`acc-${p.type}`, `${ITEMS[p.type].label}: ${ITEMS[p.type].rating}`, "nos", p.q * nU);
        for (const b of t.boards) if (b.box) add(`box-${b.box}`, `Modular box and plate, ${b.box} module`, "nos", nU);
        for (const cc of t.circuits) { add(`mcb-${cc.In}`, `MCB, ${cc.In} A, C curve`, "nos", nU); add(`wire-${cc.wire}`, `FRLS copper wire, ${cc.wire} mm², phase + neutral + earth in conduit`, "m", null); }
        add(`db-${t.three ? "tpn" : "spn"}-${t.ways}`, `${t.three ? "TPN" : "SPN"} distribution board, ${t.ways} way, with ${t.incomer} A incomer and ${t.rccb} A 30 mA RCCB`, "nos", nU); }
      for (const f of o.floors) for (const g of f.groups) if (g.sm.mm) add(`sub-${g.sm.mm}-${g.t.three ? 4 : 2}`, `Submain cable, ${g.t.three ? "4" : "2"} core ${g.sm.mm} mm² Cu XLPE armoured, with ${g.pe} mm² earth`, "m", g.L * g.count);
      add("meters", "Energy meter with MCB in the meter room", "nos", o.meters);
      if (o.tx) add(`tx-${o.tx}`, `Transformer, ${o.tx} kVA, 11/0.433 kV, with HT and LT panels`, "nos", 1);
      if (o.dg) add(`dg-${o.dg}`, `DG set, ${o.dg} kVA, acoustic enclosure, AMF panel`, "nos", 1);
      if (o.earth) add("earth-pits", "Earth pit, pipe electrode with chamber", "nos", o.earth.pits ?? o.earth.total ?? null); }
    if (k === "elecload") { const o = C.elecLoad(inp);
      if (o.tx) add(`tx-${o.tx}`, `Transformer, ${o.tx} kVA, 11/0.433 kV, with HT and LT panels`, "nos", 1);
      if (o.dg) add(`dg-${o.dg}`, `DG set, ${o.dg} kVA, acoustic enclosure, AMF panel`, "nos", 1); }
    if (k === "cable") { const o = C.cable(inp); if (o.pick) add(`cab-${o.pick.mm}-${o.three ? 4 : 2}-${inp.material}`, `Cable, ${o.three ? "3½ / 4" : "2"} core ${o.pick.mm} mm² ${o.al ? "Al" : "Cu"} ${inp.insulation === "pvc" ? "PVC" : "XLPE"} armoured`, "m", o.L); }
    if (k === "lighting") { const o = C.lighting(inp);
      for (const x of o.rows) if (x.N) add(`lum-${x.phi}-${x.w}`, `Luminaire, ${Math.round(x.phi)} lm, ${Math.round(x.w)} W LED`, "nos", x.N * x.rep); }
    if (k === "earthing") { const o = C.earthing(inp);
      add("earth-pits", "Earth pit, pipe electrode with chamber", "nos", o.count); if (o.size) add(`earth-cond-${o.mat}-${o.size}`, `Earth conductor, ${o.size} mm² ${C.K_EARTH[o.mat][0].toLowerCase()}`, "m", null); }
    if (k === "hvacload") { const o = C.hvacLoad(inp); if (o.tr) add("ac-tr", "Air conditioning, capacity to the cooling load (split / VRF / chilled water as selected)", "TR", o.tr); }
    if (k === "vent") { const o = C.vent(inp);
      for (const x of o.rows) if (x.m3h) add(`fan-${Math.round(x.m3h / 100) * 100}`, `${x.type === "carpark" ? "Jet / extract fan rated for smoke" : "Exhaust fan"}, about ${Math.round(x.m3h / 100) * 100} m³/h${x.name ? ` (${x.name})` : ""}`, "nos", x.rep); }
    if (k === "duct") { const o = C.duct(inp);
      for (const x of o.rows) if (x.D) add(`duct-${x.ra}x${x.rb}`, `GI duct, ${x.ra} × ${x.rb} mm, insulated where supply`, "m", null); }
    if (k === "erv") { const o = C.erv(inp);
      if (o.vot) { add(`erv-${Math.round(o.vot)}`, `${inp.doas ? "Dedicated outdoor air unit" : "Energy recovery ventilator"}, ${Math.round(o.vot)} L/s, ${o.pick.name.split(" (")[0]}${inp.doas ? `, coil ${R(o.doas.tr)} TR to ${o.doas.dp} °C dew point` : ""}`, "nos", 1);
        add("filters", "Filter set: ISO coarse pre-filter and ePM1 60% fine filter, with pressure gauge", "set", 1); add("rain-louvre", "Rain-defence louvre and bird screen", "nos", 1); } }
    if (k === "lightning") { const o = C.lightning(inp);
      if (o.lps) { const s = parseInt(o.need.mesh) || 20;
        add("lp-down", "Down conductor, 25 × 3 mm Cu tape (or equivalent), with test joint", "m", o.lps.downs * (o.H + 2));
        add("lp-roof", `Roof conductor mesh, ${o.need.mesh} m, 25 × 3 mm Cu tape`, "m", o.L * (Math.ceil(o.W / s) + 1) + o.W * (Math.ceil(o.L / s) + 1));
        add("lp-earth", "Lightning earth electrode with test chamber", "nos", o.lps.downs); add("lp-rod", "Air termination rod, 1 m, with base", "nos", o.lps.downs * 2); }
      add("spd-1", "Surge protection device, type 1 (or 1+2) at the main incomer", "set", 1); add("spd-2", "Surge protection device, type 2 at distribution boards", "nos", null); }
    if (k === "solar") { const o = C.solar(inp);
      if (o.modules) { add(`pv-${o.wp}`, `Solar PV module, ${o.wp} Wp, IEC 61215 / 61730 / 61701 salt mist`, "nos", o.modules); add(`inv-${o.inverter}`, `Grid-tied inverter, ${o.inverter} kW`, "nos", 1);
        add("pv-struct", "Module mounting structure, aluminium or HDG with stainless fasteners", "kWp", o.kwp); add("pv-acdb", "ACDB and DCDB with SPDs, net meter, earthing", "set", 1); add("pv-cable", "DC solar cable, 4 / 6 mm² (IEC 62930)", "m", null); } }
    if (k === "dg") { const o = C.dg(inp);
      if (o.set) { add(`dg-${o.set}`, `DG set, ${o.set} kVA, CPCB IV+, acoustic enclosure, AMF panel`, "nos", 1); add("dg-stack", `Exhaust stack to ${R(o.stack)} m above ground`, "m", null); add("dg-tank", `Day tank, ${o.tank} L`, "nos", 1); add("dg-earth", "Earth pits for DG neutral and body", "nos", 4); } }
    if (k === "stp") { const o = C.stp(inp);
      if (o.plant) { add(`stp-${o.plant}`, `Sewage treatment plant, ${o.plant} KLD MBBR, with screens, blowers, settler, filters, dosing and controls`, "set", 1);
        add("stp-civil", "STP tanks, RCC (equalisation, MBBR, settler, contact, sludge, treated water)", "m³", o.vol); } }
    if (k === "rwh") { const o = C.rwh(inp);
      if (o.tank) add("rwh-tank", "Rainwater storage tank, with first-flush diverter and filter", "L", o.tank);
      if (o.pits) add("rwh-pit", `Recharge pit, ${C.n(inp.pit_dia) || 1.5} m dia × ${C.n(inp.pit_depth) || 3} m, graded filter media, silt chamber`, "nos", o.pits);
      for (const p of o.pipes) add(`rwp-${o.dp}`, `Rainwater downpipe, uPVC ${o.dp} mm`, "nos", p.n); }
  } catch (e) { console.error(e); }
  const disc = DISC[(C.KINDS[k] || {}).role] || "Other";
  return out.map(x => ({ ...x, disc, sources: [c.number || ""] }));
}

/** all items of a project's calculation sheets, merged by key */
export function boqFor(sheets) {
  const map = new Map();
  for (const c of sheets) for (const x of itemsOf(c)) {
    const id = x.disc + "|" + x.key;
    const cur = map.get(id);
    if (!cur) map.set(id, { ...x, id });
    else if (cur.once) { cur.qty = Math.max(cur.qty ?? 0, x.qty ?? 0) || null; if (!cur.sources.includes(x.sources[0])) cur.sources.push(x.sources[0]); }
    else { cur.qty = cur.qty === null || x.qty === null ? (cur.qty ?? x.qty) : R(cur.qty + x.qty, cur.unit === "nos" || cur.unit === "set" ? 0 : 1); if (!cur.sources.includes(x.sources[0])) cur.sources.push(x.sources[0]); }
  }
  return [...map.values()].sort((a, b) => DISC_ORDER.indexOf(a.disc) - DISC_ORDER.indexOf(b.disc) || a.item.localeCompare(b.item, undefined, { numeric: true }));
}
