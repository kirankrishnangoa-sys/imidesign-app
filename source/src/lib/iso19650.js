// ISO 19650 information management conventions for the drawing register.
// Field order, status (suitability) codes and revision codes follow ISO 19650-2 and its UK National Annex,
// which is the version most clients and architects in India recognise.

/** status (suitability) codes. state = the common data environment (CDE) state the code belongs to */
export const SUIT = {
  S0: { label: "Work in progress", state: "wip" },
  S1: { label: "Suitable for coordination", state: "shared" },
  S2: { label: "Suitable for information", state: "shared" },
  S3: { label: "Suitable for review and comment", state: "shared" },
  S4: { label: "Suitable for stage approval", state: "shared" },
  A1: { label: "Approved for construction (stage 1)", state: "published" },
  A2: { label: "Approved for construction (stage 2)", state: "published" },
  A3: { label: "Approved for construction (stage 3)", state: "published" },
  B1: { label: "Approved with comments", state: "published" },
  CR: { label: "As-built record", state: "published" }
};
export const SUIT_OPTIONS = Object.entries(SUIT).map(([k, v]) => [k, `${k} · ${v.label}`]);

/** the four CDE states */
export const CDE = {
  wip: ["Work in progress", ""],
  shared: ["Shared", "warn"],
  published: ["Published", "good"],
  archived: ["Archived", ""]
};
/** CDE state of a drawing: archived if superseded, otherwise from the latest revision's status code (or the old status) */
export function cdeState(d, rev) {
  if (d.status === "superseded") return "archived";
  if (rev?.suitability && SUIT[rev.suitability]) return SUIT[rev.suitability].state;
  return { in_progress: "wip", for_approval: "shared", approved: "shared", for_construction: "published" }[d.status] || "wip";
}
/** the register's existing drawing status that matches a status code */
export function statusFor(code, current) {
  const st = SUIT[code]?.state;
  if (st === "wip") return "in_progress";
  if (st === "published") return "for_construction";
  if (st === "shared") return current === "approved" ? "approved" : "for_approval";
  return current;
}

/** information container types */
export const TYPES = [["DR", "Drawing"], ["M3", "3D model"], ["SH", "Schedule"], ["CA", "Calculations"], ["SP", "Specification"], ["RP", "Report"], ["BQ", "Bill of quantities"], ["SK", "Sketch"], ["SU", "Survey"], ["DB", "Design basis"]];
/** suggested level codes */
export const LEVELS = [["ZZ", "Several levels"], ["XX", "No level"], ["B1", "Basement 1"], ["00", "Ground floor"], ["01", "First floor"], ["02", "Second floor"], ["03", "Third floor"], ["RF", "Roof"], ["ST", "Stilt / parking"]];
/** suggested volume (zone) codes */
export const VOLUMES = [["ZZ", "All zones"], ["XX", "No zone"], ["01", "Block / zone 1"], ["02", "Block / zone 2"], ["EX", "External works"]];
/** role codes. The UK annex reserves F for facilities managers, so fire protection uses FP */
const ROLE_OF = { F: "FP", PEB: "S", B: "Z", G: "Z" };
export const roleFor = discipline => ROLE_OF[discipline] || String(discipline || "Z").slice(0, 2).toUpperCase();

const clean = (v, max) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, max);
/** project code: the one set on the project, otherwise built from the project number */
export const projectCode = p => clean(p?.info_code, 6) || clean(p?.number, 6) || "PRJ";
export const originatorCode = s => clean(s?.originator_code, 6) || "IMI";

/** the field values of a name, cleaned */
export function nameParts(p, s, f) {
  return { project: projectCode(p), originator: originatorCode(s), volume: clean(f.volume, 3) || "ZZ", level: clean(f.level, 3) || "ZZ", type: clean(f.doc_type, 2) || "DR", role: clean(f.role, 2) || "Z", seq: clean(f.seq, 6) || "0001" };
}
/** e.g. 2601-IMI-ZZ-00-DR-P-0001 */
export function isoName(p, s, f) {
  const n = nameParts(p, s, f);
  return [n.project, n.originator, n.volume, n.level, n.type, n.role, n.seq].join("-");
}
/** problems with a name's fields, in plain words (empty when the name is fine) */
export function nameProblems(f) {
  const out = [];
  if (!/^[A-Z0-9]{2,3}$/i.test(f.volume || "")) out.push("Zone needs 2 letters or numbers, e.g. ZZ.");
  if (!/^[A-Z0-9]{2,3}$/i.test(f.level || "")) out.push("Level needs 2 letters or numbers, e.g. 00 or ZZ.");
  if (!/^[A-Z0-9]{2}$/i.test(f.doc_type || "")) out.push("Type needs 2 letters, e.g. DR.");
  if (!/^[A-Z]{1,2}$/i.test(f.role || "")) out.push("Discipline code needs 1 or 2 letters, e.g. P.");
  if (!/^\d{4,6}$/.test(f.seq || "")) out.push("Number needs 4 to 6 digits, e.g. 0001.");
  return out;
}
/** next free number for the same project, zone, level, type and discipline */
export function nextSeq(drawings, p, s, f, exceptId) {
  const n = nameParts(p, s, f);
  const pre = [n.project, n.originator, n.volume, n.level, n.type, n.role].join("-") + "-";
  const used = drawings.filter(d => d.project_id === p.id && d.id !== exceptId && String(d.number).startsWith(pre)).map(d => parseInt(String(d.number).slice(pre.length), 10)).filter(x => !isNaN(x));
  return String(used.length ? Math.max(...used) + 1 : 1).padStart(4, "0");
}

/** P for preliminary (status codes S0 to S4), C for contractual (A, B and CR) */
export const revClass = code => (SUIT[code]?.state === "published" ? "C" : "P");
/** next revision code for a status code, e.g. P01, P02 … then C01, C02 … */
export function nextRevCode(revs, code) {
  const cls = revClass(code);
  const nums = revs.map(r => /^([PC])(\d+)$/i.exec(String(r.rev || ""))).filter(m => m && m[1].toUpperCase() === cls).map(m => parseInt(m[2], 10));
  return cls + String(nums.length ? Math.max(...nums) + 1 : 1).padStart(2, "0");
}

/** transmittal purposes and the status code each one issues at */
export const PURPOSE_CODE = {
  "For coordination": "S1",
  "For information": "S2",
  "For review and comment": "S3",
  "For approval": "S4",
  "For tender": "S2",
  "For municipal submission": "S4",
  "For construction": "A1",
  "As built": "CR"
};
export const PURPOSES = Object.keys(PURPOSE_CODE);

/** a short key printed on transmittals, so the reader knows what the codes mean */
export const CODE_KEY = "Names, status codes and revisions follow ISO 19650 conventions. Status: S0 work in progress; S1 coordination; S2 information; S3 review and comment; S4 stage approval; A approved for construction; B approved with comments; CR as-built record. Revisions: P preliminary, C contractual (for construction).";
