// EPC (supply, installation, testing and commissioning) quotations: the standard item library for fire protection, HVAC, plumbing,
// electrical and high-rise civil works, approved makes, terms, payment milestones and totals.
// Rates are not built in: they come from the firm's own rate library (settings.epc_rates), which the quote editor can update.
import { num, round2 } from "./format.js";

export const DISCIPLINES = {
  FP: { name: "Fire protection", short: "Fire" },
  M: { name: "HVAC", short: "HVAC" },
  P: { name: "Plumbing and drainage", short: "Plumbing" },
  E: { name: "Electrical", short: "Electrical" },
  C: { name: "Civil and structure (high-rise)", short: "Civil" }
};
export const DISC_KEYS = Object.keys(DISCIPLINES);

// [code, description, unit]; sections in the order they are usually priced
const L = (sec, items) => ({ sec, items: items.map(([code, item, unit]) => ({ code, item, unit })) });
export const LIBRARY = {
  FP: [
    L("Fire pumps and pump room", [
      ["FP-101", "Main electric fire pump set, horizontal split-casing, with motor, base frame, coupling guard and starter (flow and head as design)", "set"],
      ["FP-102", "Diesel engine driven standby fire pump set with battery, fuel tank, exhaust and controls (same duty as main pump)", "set"],
      ["FP-103", "Jockey pump set, multistage, with motor and starter", "set"],
      ["FP-104", "Fire pump control panel with auto-start, pressure switches and indication", "nos"],
      ["FP-105", "Pressure gauges, pressure switches and test header with flow meter", "set"],
      ["FP-106", "Suction and delivery manifolds in the pump room with valves, strainers and flexible connectors", "lot"]]),
    L("Fire mains: MS heavy pipes (IS 1239 / IS 3589), with fittings, supports and red enamel paint", [
      ["FP-201", "25 mm pipe", "m"], ["FP-202", "32 mm pipe", "m"], ["FP-203", "40 mm pipe", "m"], ["FP-204", "50 mm pipe", "m"], ["FP-205", "65 mm pipe", "m"],
      ["FP-206", "80 mm pipe", "m"], ["FP-207", "100 mm pipe", "m"], ["FP-208", "150 mm pipe", "m"], ["FP-209", "200 mm pipe", "m"],
      ["FP-210", "Butterfly valve with tamper switch, 100 mm", "nos"], ["FP-211", "Butterfly valve, 150 mm", "nos"], ["FP-212", "Non-return valve, 100/150 mm", "nos"],
      ["FP-213", "Automatic air release valve, 25 mm", "nos"]]),
    L("Hydrants and hose reels", [
      ["FP-301", "Single-headed landing valve, 63 mm, gunmetal, with blank cap (IS 5290)", "nos"],
      ["FP-302", "Hose cabinet with 2 nos. 63 mm × 15 m RRL type B hoses (IS 636) and branch pipe with nozzle", "nos"],
      ["FP-303", "First-aid hose reel, 19 mm × 30 m, swinging type, with shut-off nozzle (IS 884)", "nos"],
      ["FP-304", "External yard hydrant, double-headed, with hose box", "nos"],
      ["FP-305", "Fire brigade inlet, 4-way, with non-return valve", "nos"]]),
    L("Automatic sprinkler system", [
      ["FP-401", "Sprinkler, 15 mm K80, quartzoid bulb 68 °C, pendent / upright / sidewall (UL/FM listed)", "nos"],
      ["FP-402", "Installation control valve set with alarm valve, water motor gong and pressure switch, 150 mm", "set"],
      ["FP-403", "Floor control valve assembly with butterfly valve, flow switch and test-and-drain, 100 mm", "set"],
      ["FP-404", "Spare sprinklers in a cabinet with spanner", "set"]]),
    L("Fire detection and alarm (IS 2189)", [
      ["FP-501", "Fire alarm control panel, addressable, with batteries (loops as design)", "nos"],
      ["FP-502", "Smoke detector, optical, with base", "nos"], ["FP-503", "Heat detector, rate-of-rise, with base", "nos"],
      ["FP-504", "Manual call point, break-glass", "nos"], ["FP-505", "Hooter with strobe", "nos"], ["FP-506", "Response indicator", "nos"],
      ["FP-507", "Monitor / control module", "nos"],
      ["FP-508", "Fire survival cable, 2 core × 1.5 mm² Cu, in GI / PVC conduit", "m"]]),
    L("Extinguishers and signage", [
      ["FP-601", "ABC dry powder extinguisher, 6 kg, stored pressure (IS 15683)", "nos"], ["FP-602", "CO₂ extinguisher, 4.5 kg", "nos"],
      ["FP-603", "Photoluminescent exit and fire safety signs (IS 12349)", "nos"]]),
    L("Testing and handover", [
      ["FP-701", "Hydrostatic testing, flushing, testing and commissioning of the complete system", "lot"],
      ["FP-702", "As-built drawings, O&M manuals and assistance at the fire department's inspection", "lot"]])
  ],
  M: [
    L("Air conditioning equipment", [
      ["M-101", "VRF outdoor unit, inverter (capacity in HP as design)", "HP"],
      ["M-102", "VRF indoor unit, 4-way cassette", "nos"], ["M-103", "VRF indoor unit, ducted (medium static)", "nos"], ["M-104", "VRF indoor unit, high wall", "nos"],
      ["M-105", "Split air conditioner, inverter, high wall, 1.5 TR, BEE 5-star", "nos"],
      ["M-106", "Ductable split unit with outdoor unit (capacity in TR)", "TR"],
      ["M-107", "Central controller with web access", "nos"], ["M-108", "Wired remote controller", "nos"]]),
    L("Refrigerant and drain piping", [
      ["M-201", "Copper refrigerant pipe pair with nitrile insulation, 6.35 + 12.7 mm", "m"],
      ["M-202", "Copper refrigerant pipe pair with nitrile insulation, 9.52 + 15.88 mm", "m"],
      ["M-203", "Copper refrigerant pipe pair with nitrile insulation, 12.7 + 19.05 mm", "m"],
      ["M-204", "Copper refrigerant pipe pair with nitrile insulation, 15.88 + 28.58 mm", "m"],
      ["M-205", "Refnet joints / headers", "nos"],
      ["M-206", "Condensate drain pipe, uPVC 25/32 mm, with insulation", "m"],
      ["M-207", "Control and communication cable, 2 core shielded", "m"],
      ["M-208", "Additional refrigerant charging", "kg"]]),
    L("Fresh air and ventilation", [
      ["M-301", "Energy recovery ventilator / DOAS unit with filters (airflow as design)", "nos"],
      ["M-302", "Inline exhaust fan for toilets", "nos"], ["M-303", "Car park jet fan, reversible, 250 °C / 2 h rated", "nos"],
      ["M-304", "Axial smoke extraction fan, 250 °C / 2 h rated, with motor", "nos"],
      ["M-305", "Staircase pressurisation fan with pressure sensor", "nos"]]),
    L("Ducting and air distribution", [
      ["M-401", "GI sheet metal ducting with supports (gauge as SMACNA / IS 655)", "m²"],
      ["M-402", "Duct thermal insulation, 13 mm closed-cell nitrile rubber", "m²"],
      ["M-403", "Acoustic lining, 25 mm", "m²"], ["M-404", "Supply / return grille or diffuser, powder-coated aluminium", "nos"],
      ["M-405", "Volume control damper", "nos"], ["M-406", "Motorised fire damper, 90 min, UL listed", "nos"],
      ["M-407", "Flexible insulated duct", "m"]]),
    L("Testing and handover", [
      ["M-501", "Pressure testing, evacuation, testing, air balancing and commissioning", "lot"],
      ["M-502", "As-built drawings and O&M manuals", "lot"]])
  ],
  P: [
    L("Water supply", [
      ["P-101", "CPVC pipe SDR 11, 15 mm, with fittings, clamps and testing", "m"], ["P-102", "CPVC pipe SDR 11, 20 mm", "m"], ["P-103", "CPVC pipe SDR 11, 25 mm", "m"],
      ["P-104", "CPVC pipe SDR 11, 32 mm", "m"], ["P-105", "CPVC pipe SDR 11, 40 mm", "m"], ["P-106", "CPVC pipe SDR 11, 50 mm", "m"],
      ["P-107", "CPVC pipe Sch 80, 65 mm", "m"], ["P-108", "CPVC pipe Sch 80, 80 mm", "m"],
      ["P-109", "Ball valve, brass / CPVC, 15 to 50 mm", "nos"], ["P-110", "Pressure reducing valve station", "nos"], ["P-111", "Water meter, multi-jet", "nos"]]),
    L("Pumps and tanks", [
      ["P-201", "Transfer pump set, 1 working + 1 standby, with level controller and starter (duty as design)", "set"],
      ["P-202", "Hydropneumatic pressure booster system with VFD and pressure vessel", "set"],
      ["P-203", "Sump suction and delivery piping, valves and header in the pump room", "lot"]]),
    L("Soil, waste and rainwater", [
      ["P-301", "uPVC SWR pipe, 75 mm, type B, with fittings and clamps", "m"], ["P-302", "uPVC SWR pipe, 110 mm, type B", "m"],
      ["P-303", "uPVC rainwater pipe, 110 mm", "m"], ["P-304", "Floor trap / Nahani trap with SS grating", "nos"], ["P-305", "Cleanout plug", "nos"],
      ["P-306", "Roof drain / khurrah with grating", "nos"]]),
    L("External drainage", [
      ["P-401", "uPVC / SWR external sewer pipe, 160 mm, laid in trench with bedding", "m"], ["P-402", "External sewer pipe, 200 mm", "m"],
      ["P-403", "Inspection chamber, 600 × 600 mm, brick / RCC, with CI cover", "nos"], ["P-404", "Manhole, 900 mm dia, with heavy-duty cover", "nos"],
      ["P-405", "Gully trap with chamber", "nos"]]),
    L("Sanitary fixtures and CP fittings", [
      ["P-501", "Wall-hung water closet with concealed cistern and seat cover", "nos"], ["P-502", "Wash basin, counter-top / wall-hung, with pillar cock and bottle trap", "nos"],
      ["P-503", "Single-lever diverter and overhead shower set", "set"], ["P-504", "Health faucet with hose", "nos"], ["P-505", "Kitchen sink, stainless steel, with sink cock", "nos"],
      ["P-506", "Urinal with sensor flush", "nos"], ["P-507", "Bathroom accessories (towel rail, soap dish, robe hook)", "set"]]),
    L("Hot water, treatment and recharge", [
      ["P-601", "Solar water heater, ETC / FPC (capacity in LPD)", "LPD"], ["P-602", "Heat pump water heater (capacity as design)", "nos"],
      ["P-603", "Sewage treatment plant, MBBR, complete with civil works (capacity in KLD)", "KLD"],
      ["P-604", "Rainwater recharge pit with filter media and silt chamber", "nos"]]),
    L("Testing and handover", [["P-701", "Pressure testing, flushing, disinfection and commissioning", "lot"], ["P-702", "As-built drawings and O&M manuals", "lot"]])
  ],
  E: [
    L("HT, transformer and DG", [
      ["E-101", "Transformer, 11/0.433 kV, ONAN (rating in kVA as design)", "nos"], ["E-102", "11 kV VCB / RMU panel", "nos"],
      ["E-103", "DG set, CPCB IV+, in acoustic enclosure, with AMF panel (rating in kVA as design)", "nos"],
      ["E-104", "Earthing for transformer and DG: 4 pits with interconnection", "set"]]),
    L("LT panels and metering", [
      ["E-201", "Main LT panel with ACB / MCCB incomers and outgoings, cubicle type", "nos"], ["E-202", "Automatic power factor correction panel (kVAr as design)", "nos"],
      ["E-203", "Meter panel with energy meters and MCBs", "nos"], ["E-204", "Rising main busbar, aluminium, with tap-off boxes", "m"],
      ["E-205", "Pump / lift / common services sub-panel", "nos"]]),
    L("Cables and cable support", [
      ["E-301", "Cable, 4 core × 6 mm² Cu, XLPE armoured (IS 7098), laid and terminated", "m"], ["E-302", "Cable, 4 core × 16 mm² Cu, XLPE armoured", "m"],
      ["E-303", "Cable, 3.5 core × 35 mm² Al, XLPE armoured", "m"], ["E-304", "Cable, 3.5 core × 70 mm² Al, XLPE armoured", "m"],
      ["E-305", "Cable, 3.5 core × 120 mm² Al, XLPE armoured", "m"], ["E-306", "Cable, 3.5 core × 240 mm² Al, XLPE armoured", "m"],
      ["E-307", "Perforated GI cable tray, 300 mm, with supports", "m"], ["E-308", "Cable glands, lugs and termination", "set"]]),
    L("Distribution boards", [
      ["E-401", "TPN distribution board, 8 way, with MCCB / MCB incomer and RCCB", "nos"], ["E-402", "SPN distribution board, 12 way, with MCB incomer and 30 mA RCCB", "nos"],
      ["E-403", "MCB, 6 to 32 A, C curve", "nos"]]),
    L("Point wiring (FRLS Cu wires in rigid PVC conduit, modular switches and plates)", [
      ["E-501", "Light point", "pt"], ["E-502", "Fan point with regulator", "pt"], ["E-503", "6 A socket point", "pt"], ["E-504", "16 A power point", "pt"],
      ["E-505", "AC point, 20 A DP switch with socket", "pt"], ["E-506", "Geyser point, 20 A DP switch", "pt"], ["E-507", "EV charger point, 40 A isolator", "pt"],
      ["E-508", "Circuit mains, 2 × 2.5 + 1.5 mm² FRLS in conduit", "m"], ["E-509", "Circuit mains, 2 × 4 + 2.5 mm² FRLS in conduit", "m"]]),
    L("Lighting", [
      ["E-601", "LED panel, 600 × 600, 36 W", "nos"], ["E-602", "LED downlight, 12 W", "nos"], ["E-603", "LED batten, 20 W", "nos"],
      ["E-604", "Street light, LED 45 W, with 6 m pole and foundation", "nos"], ["E-605", "Emergency / exit light with battery backup", "nos"]]),
    L("Earthing and lightning protection", [
      ["E-701", "Earth pit, copper-bonded / GI pipe electrode with chamber and treatment (IS 3043)", "nos"], ["E-702", "Earth strip, GI 50 × 6 mm", "m"],
      ["E-703", "Earth strip, Cu 25 × 3 mm", "m"], ["E-704", "Lightning air termination and roof conductor (IS/IEC 62305)", "m"],
      ["E-705", "Down conductor with test joint", "m"], ["E-706", "Surge protection device, type 1+2, at the main incomer", "set"]]),
    L("Low voltage systems and solar", [
      ["E-801", "CCTV IP camera, 4 MP, with PoE switch share", "nos"], ["E-802", "NVR with storage", "nos"], ["E-803", "Video door phone, indoor and outdoor units", "set"],
      ["E-804", "Data point, Cat 6, with outlet and patching", "pt"], ["E-805", "Rooftop solar PV, grid-tied, with structure, inverter and net meter (in kWp)", "kWp"]]),
    L("Testing and handover", [["E-901", "Testing, commissioning and Electrical Inspectorate approval support", "lot"], ["E-902", "As-built drawings, test certificates and O&M manuals", "lot"]])
  ],
  C: [
    L("Preliminaries", [
      ["C-001", "Site establishment, site office, stores, labour hutments, utilities and demobilisation", "lot"],
      ["C-002", "Safety: barricading, scaffolding, safety nets, PPE and safety officer for high-rise works", "lot"],
      ["C-003", "Contractor's all-risk insurance and workmen's compensation", "lot"]]),
    L("Earthwork", [
      ["C-101", "Excavation in all soils including soft and hard laterite, lift up to 1.5 m, with disposal", "m³"], ["C-102", "Excavation in rock, with controlled breaking", "m³"],
      ["C-103", "Backfilling with excavated earth in layers, watered and compacted", "m³"], ["C-104", "Anti-termite treatment, pre-construction (IS 6313)", "m²"],
      ["C-105", "Dewatering during foundation works", "lot"]]),
    L("Concrete and reinforcement", [
      ["C-201", "PCC M15 below foundations and floors", "m³"], ["C-202", "RCC M25 in footings, rafts and pile caps", "m³"],
      ["C-203", "RCC M30 in columns and shear walls", "m³"], ["C-204", "RCC M25 in beams, slabs and staircases", "m³"],
      ["C-205", "Reinforcement, TMT Fe 500D, cut, bent and placed, including binding wire and cover blocks", "MT"],
      ["C-206", "Formwork for foundations", "m²"], ["C-207", "Formwork for columns and shear walls (aluminium / system formwork for typical floors)", "m²"],
      ["C-208", "Formwork for beams, slabs and staircases, with propping", "m²"]]),
    L("Masonry and plaster", [
      ["C-301", "AAC block masonry, 200 mm, in thin-bed mortar", "m²"], ["C-302", "AAC block masonry, 100 mm", "m²"],
      ["C-303", "Internal plaster / gypsum plaster, 12 mm", "m²"], ["C-304", "External plaster, 20 mm in two coats with waterproofing admixture", "m²"]]),
    L("Waterproofing", [
      ["C-401", "Terrace waterproofing with membrane, screed to falls and protection", "m²"], ["C-402", "Toilet and balcony waterproofing, cementitious / PU", "m²"],
      ["C-403", "Basement and retaining wall waterproofing membrane with protection board", "m²"]]),
    L("Flooring and finishes", [
      ["C-501", "Vitrified tile flooring, 600 × 600 / 800 × 800, with skirting", "m²"], ["C-502", "Granite flooring in lobbies and staircase treads", "m²"],
      ["C-503", "Ceramic wall dado in toilets and kitchens", "m²"], ["C-504", "Trimix / VDF floor in parking, with hardener", "m²"],
      ["C-505", "Internal acrylic emulsion over putty and primer", "m²"], ["C-506", "External weatherproof acrylic paint", "m²"], ["C-507", "Gypsum false ceiling", "m²"]]),
    L("Doors, windows and railings", [
      ["C-601", "Main door, solid core, with frame and hardware", "nos"], ["C-602", "Flush door with frame and hardware", "nos"], ["C-603", "Fire-rated door, 2 h, with panic bar", "nos"],
      ["C-604", "uPVC / aluminium windows with glazing", "m²"], ["C-605", "MS railing for staircases and balconies", "m"]]),
    L("Lifts and external works", [
      ["C-701", "Passenger lift, machine-room-less, 8 / 13 passenger (stops as design)", "nos"], ["C-702", "Fire lift as per NBCS, 8 passenger", "nos"],
      ["C-703", "Paver block, 80 mm, on compacted base", "m²"], ["C-704", "Compound wall with gate", "m"], ["C-705", "Storm water drain, RCC U-drain with grating", "m"]])
  ]
};

export const MAKES = {
  FP: "Fire pumps: Kirloskar, Mather+Platt, Grundfos. Sprinklers: Tyco, Viking, HD Fire (UL/FM). Valves and hydrant equipment: HD Fire, Newage, Omex. MS pipes: Tata, Jindal, APL Apollo. Fire alarm: Honeywell (Notifier, Morley), Bosch, Edwards. Extinguishers: Ceasefire, Safex.",
  M: "VRF and split units: Daikin, Mitsubishi Electric, Carrier, Blue Star, Voltas, Hitachi. Copper pipe: Mandev, Rajco. Insulation: Armaflex, K-Flex. Fans: Kruger, Systemair, Nicotra. Grilles and dampers: Ravistar, Caryaire. GI sheet: Tata, JSW.",
  P: "CPVC and uPVC: Astral, Ashirvad, Supreme, Prince. Pumps: Grundfos, Kirloskar, CRI, Wilo. Sanitaryware and CP fittings: Jaquar, Kohler, Hindware, Grohe. Valves: Zoloto, Leader. STP: as approved.",
  E: "Transformers: Kirloskar Electric, Schneider, Voltamp. DG: Cummins, Kirloskar, Mahindra Powerol. Switchgear: Schneider, Lauritz Knudsen, ABB, Siemens. Cables: Polycab, KEI, Havells, Finolex. Switches: Legrand, Schneider, Anchor Roma, Havells. Lighting: Signify (Philips), Wipro, Havells.",
  C: "Cement: UltraTech, ACC, Ambuja. Reinforcement: Tata Tiscon, JSW Neosteel, SAIL (Fe 500D). AAC blocks: Siporex, Magicrete, Biltech. Waterproofing: Dr. Fixit, Fosroc, Sika. Tiles: Kajaria, Somany, Johnson. Paint: Asian Paints, Berger. Lifts: Schindler, KONE, Otis, Johnson."
};
export const EXCLUSIONS = {
  FP: "Civil works for the fire tank, pump room, pump foundations and core cutting. Power supply up to the fire pump panel. Fire department fees.",
  M: "Civil works, false ceiling cutting and making good, outdoor unit platforms. Power supply up to the isolators near the units. Fresh air shafts.",
  P: "Civil works for sumps, overhead tanks, chambers (unless listed), and chasing and making good of walls. Municipal connection charges.",
  E: "Electricity Department supply and deposit charges, cable laying outside the plot, and civil works for the substation and DG platform unless listed.",
  C: "Statutory approval fees, municipal and planning charges, land survey, soil investigation, and items not listed in the schedule."
};
export const TERMS = `1. Prices are for supply, installation, testing and commissioning at the site, as described in the schedule, with materials of the makes listed or approved equivalent.
2. GST is extra at the rate applicable on the date of each invoice.
3. Quantities are as stated or as per the client's bill of quantities. Billing will be on actual quantities measured jointly at site (IS 1200), at the quoted rates.
4. Rates for copper, cables, steel and pipes are based on prices on the quotation date. Variations of more than 5% at the time of order or delivery will be adjusted against documentary evidence.
5. Completion time runs from receipt of the advance, approved drawings and a site ready for work. Delays caused by others extend it accordingly.
6. The client provides free power and water at site, secure storage space, access and working fronts, and completes the civil works noted under Not included.
7. Any item not in the schedule will be priced separately and carried out only after written approval.
8. Defects liability: 12 months from handover. Equipment carries the manufacturer's warranty.
9. Payments are due within 7 days of each invoice. Retention, where applicable, is released at the end of the defects liability period, or against a bank guarantee.
10. Disputes are subject to the jurisdiction of the courts in Goa.`;
export const PAYMENT = [
  { name: "Advance with the work order", kind: "advance", pct: 20, deliverables: "" },
  { name: "Supply of materials at site (pro rata)", kind: "stage", pct: 50, deliverables: "Against delivery and joint inspection of materials" },
  { name: "Installation (pro rata)", kind: "stage", pct: 20, deliverables: "Against measured progress of installation" },
  { name: "Testing, commissioning and handover", kind: "stage", pct: 5, deliverables: "Test certificates, as-built drawings and O&M manuals" },
  { name: "Retention after the defects liability period", kind: "stage", pct: 5, deliverables: "Released after 12 months, or against a bank guarantee" }
];

// civil and structural works: monthly running account (RA) bills on measured quantities
export const CIVIL_PAY = { mob: 10, ret: 5, cert_days: 7, pay_days: 15, secured: 75 };
export const civilStages = cp => [
  ...(num(cp.mob) > 0 ? [{ name: "Mobilisation advance, recovered from the running bills", kind: "advance", pct: num(cp.mob), weeks: 0, revisions: 0, deliverables: "Against an advance bank guarantee, if required", ra: true }] : []),
  { name: "Monthly running account bills on measured work", kind: "stage", pct: round2(100 - num(cp.mob) - num(cp.ret)), weeks: 0, revisions: 0, deliverables: "Jointly measured quantities at the quoted rates, billed every month", ra: true },
  ...(num(cp.ret) > 0 ? [{ name: "Retention released after the defects liability period", kind: "stage", pct: num(cp.ret), weeks: 0, revisions: 0, deliverables: "Held from each running bill", ra: true }] : [])
];
export const hasMep = discs => (discs || []).some(d => d !== "C");
export const hasCivil = discs => (discs || []).includes("C");

const uid = () => Math.random().toString(36).slice(2, 10);
/** sections for the chosen disciplines, items with no quantity, rates from the firm's library */
export function sectionsFor(discs, rates = {}) {
  const out = [];
  for (const d of DISC_KEYS.filter(k => discs.includes(k)))
    for (const s of LIBRARY[d]) out.push({ id: uid(), disc: d, name: s.sec, items: s.items.map(x => ({ id: uid(), ...x, qty: "", rate: rates[x.code] ?? "" })) });
  return out;
}
export const blankItem = () => ({ id: uid(), code: "", item: "", unit: "nos", qty: "", rate: "" });
export const newSection = (disc, name) => ({ id: uid(), disc, name, items: [blankItem()] });

/** the client's bill of quantities pasted from a spreadsheet: description, unit, quantity, optional rate; item numbers are kept */
export function parseBoq(text) {
  const rows = String(text || "").split(/\r?\n/).map(r => r.split("\t").map(c => c.trim())).filter(r => r.some(Boolean));
  const items = [];
  const isNum = c => /^[\d,]+(\.\d+)?$/.test(String(c).replace(/\s/g, ""));
  const isCode = c => /^[A-Za-z]{0,2}[\d.]*[A-Za-z]?$/.test(c) && c.length <= 6;
  for (const r of rows) {
    const cells = r.filter(c => c !== "");
    if (!cells.length) continue;
    if (cells.length === 1) { if (!isNum(cells[0])) items.push({ head: cells[0] }); continue; }
    if (cells.length === 2 && isCode(cells[0]) && !isNum(cells[1])) { items.push({ head: cells[1] }); continue; }
    let code = "";
    if (isCode(cells[0]) && cells.length >= 3) code = cells.shift();
    const desc = cells.shift();
    if (/^(description|item|particulars|sr|s\.? ?no)/i.test(desc)) continue;
    const unitIdx = cells.findIndex(c => !isNum(c));
    const unit = unitIdx >= 0 ? cells.splice(unitIdx, 1)[0] : "";
    const nums = cells.filter(isNum).map(c => num(String(c).replace(/,/g, "")));
    if (!nums.length && !unit) { items.push({ head: desc }); continue; }
    items.push({ id: uid(), code, item: desc, unit: unit || "nos", qty: nums[0] ?? "", rate: nums.length > 1 ? nums[1] : "" });
  }
  return items;
}

/** totals: by section, by discipline, discount, GST */
// what the printed quotation shows: only items that are quoted, and only the heads that have some
export const quotedItem = (x, qtyMode) => qtyMode ? num(x.qty) > 0 : x.rate !== "" && x.rate != null && num(x.rate) > 0;
export function printable(e) {
  const qtyMode = (e.mode || "qty") === "qty";
  const sections = (e.sections || []).map(s => ({ ...s, items: s.items.filter(x => quotedItem(x, qtyMode)) })).filter(s => s.items.length);
  const discs = (e.discs || []).filter(d => sections.some(s => s.disc === d));
  if (!discs.length) return e;
  return { ...e, discs, sections, makes: Object.fromEntries(Object.entries(e.makes || {}).filter(([d]) => discs.includes(d))) };
}

export function epcTotals(e) {
  const qtyMode = (e.mode || "qty") === "qty";
  const secs = (e.sections || []).map(s => {
    const items = s.items.map(x => ({ ...x, amount: qtyMode && x.qty !== "" && x.rate !== "" ? round2(num(x.qty) * num(x.rate)) : null }));
    return { ...s, items, total: round2(items.reduce((a, x) => a + (x.amount || 0), 0)) };
  });
  const byDisc = DISC_KEYS.map(d => [d, round2(secs.filter(s => s.disc === d).reduce((a, s) => a + s.total, 0))]).filter(([d]) => secs.some(s => s.disc === d));
  const sub = round2(secs.reduce((a, s) => a + s.total, 0));
  const disc = round2(sub * num(e.discount_pct) / 100);
  const net = round2(sub - disc);
  const gst = round2(net * num(e.gst_pct ?? 18) / 100);
  const priced = secs.reduce((a, s) => a + s.items.filter(x => x.rate !== "" && x.rate != null).length, 0);
  const lines = secs.reduce((a, s) => a + s.items.length, 0);
  const civilSub = round2(secs.filter(x => x.disc === "C").reduce((a, x) => a + x.total, 0)), mepSub = round2(sub - civilSub);
  const k = 1 - num(e.discount_pct) / 100;
  return { qtyMode, secs, byDisc, sub, disc, net, gst, grand: round2(net + gst), priced, lines, civilSub, mepSub, civilNet: round2(civilSub * k), mepNet: round2(mepSub * k) };
}
