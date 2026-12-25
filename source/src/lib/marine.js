// Marine and subsea engineering quotations: services to tick, the stages and scope they bring,
// and marine exclusions and terms. Everything is a starting point and can be edited in the quotation.

export const MARINE_SERVICES = [
  { id: "desk", name: "Desktop study and route options", stage: "Desktop study and route options", weeks: 3,
    deliverables: "Desktop study report with route options and constraints map",
    scope: "Desktop study: review of available bathymetry, geology, metocean data, existing cables and pipelines, anchorages, fishing and shipping activity, protected areas and coastal zone constraints; route options compared, with a recommended route corridor." },
  { id: "survey", name: "Survey specification and review", stage: "Survey specification and review", weeks: 2,
    deliverables: "Survey scope of work; survey results review note",
    scope: "Survey specification: scope of the geophysical and geotechnical route survey (bathymetry, side-scan sonar, sub-bottom profiling, magnetometer, sampling and in-situ testing) and review of the survey results against the design needs." },
  { id: "route", name: "Route engineering", stage: "Route engineering", weeks: 4,
    deliverables: "Route position list (RPL) and route drawings; crossing designs",
    scope: "Route engineering: final engineered route and route position list, alignment drawings, seabed features and hazards along the route, and crossing designs for existing cables and pipelines." },
  { id: "burial", name: "Burial and protection assessment", stage: "Burial and protection assessment", weeks: 3,
    deliverables: "Burial assessment report with target burial depth and protection schedule",
    scope: "Burial and protection: assessment of the threats along the route (anchors, fishing, dredging, scour), target depth of burial by section, burial tool suitability, and rock, mattress or duct protection where burial isn't achievable." },
  { id: "landfall", name: "Shore landing (HDD or open trench)", stage: "Shore landing design", weeks: 4,
    deliverables: "Landfall design report, HDD profile and duct drawings, beach joint pit layout",
    scope: "Shore landing: landfall option study, HDD profile or open-trench design, duct sizing, pulling load and bend radius checks, beach joint pit layout and the engineering inputs for the coastal (CRZ) clearance." },
  { id: "install", name: "Installation engineering", stage: "Installation engineering", weeks: 4,
    deliverables: "Installation analysis report, procedures and method statements",
    scope: "Installation engineering: lay and pull-in analysis, tension and bend limits, vessel and equipment requirements, installation procedures and method statements for review by the owner and the authorities." },
  { id: "pipe", name: "Pipeline design checks", stage: "Pipeline design checks", weeks: 4,
    deliverables: "Pipeline design report: wall thickness, stability, spans and crossings",
    scope: "Pipeline design checks: wall thickness, on-bottom stability, free spans, pipe–soil interaction and crossings, to DNV-ST-F101 and the related DNV recommended practices." },
  { id: "outfall", name: "Outfall or intake design", stage: "Outfall / intake design", weeks: 5,
    deliverables: "Hydraulic design report, route and diffuser or intake head drawings",
    scope: "Outfall or intake design: hydraulics, pipe sizing, diffuser or intake head layout, route and installation method for the seawater intake or outfall pipeline." },
  { id: "asl", name: "As-laid documentation", stage: "As-laid documentation", weeks: 2,
    deliverables: "As-laid route, depth of burial records and close-out report",
    scope: "As-laid documentation: review of the installation records and the as-laid route, depth of burial and protection, and a close-out report for the owner." }
];

export const MARINE_SUPERVISION = "Site and offshore supervision, if required, is charged per engineer per day at the rate agreed in writing, plus travel, boarding and lodging. Days on a vessel are counted from mobilisation to demobilisation.";

export const MARINE_EXCLUSIONS = [
  "Geophysical and geotechnical survey works, vessels and equipment",
  "Installation, burial and protection works, vessels and equipment",
  "Statutory, port and clearance fees, and the applications themselves",
  "Environmental impact assessment and marine ecology studies",
  "Metocean measurement campaigns",
  "Cable, pipe and accessory supply, and factory acceptance tests"
].join("\n");

export const MARINE_TERMS = [
  "1. The fee is for the services and deliverables listed. Work outside this scope is charged separately, agreed in writing before it starts.",
  "2. The design relies on the survey data, client data and third-party information supplied; we are not responsible for errors in that data.",
  "3. " + MARINE_SUPERVISION,
  "4. Each deliverable includes one round of client comments. Further revisions are charged separately.",
  "5. Programme dates run from receipt of the advance and the data needed for each stage.",
  "6. GST is extra at the applicable rate. Invoices are payable within 15 days.",
  "7. Our liability is limited to the fee for the stage concerned.",
  "8. Disputes are subject to the jurisdiction of the courts in Goa."
].join("\n");

/** stages for the chosen services: a 20% advance, then the rest split by weeks of work */
export function marineStages(ids, revisions = 1) {
  const chosen = MARINE_SERVICES.filter(s => ids.includes(s.id));
  if (!chosen.length) return [];
  const weeks = chosen.reduce((a, s) => a + s.weeks, 0);
  let left = 80;
  const st = chosen.map((s, i) => {
    const pct = i === chosen.length - 1 ? left : Math.round(80 * s.weeks / weeks);
    left -= pct;
    return { name: s.stage, kind: "stage", pct, weeks: s.weeks, revisions, deliverables: s.deliverables };
  });
  return [{ name: "Advance on order confirmation", kind: "advance", pct: 20, weeks: 0, revisions: 0 }, ...st];
}
export const marineScope = ids => MARINE_SERVICES.filter(s => ids.includes(s.id)).map(s => s.scope).join("\n\n");
