// Building floors, shared by every calculation of a project.
// A building is a list of floors from the lowest up. Each floor has a name, a floor-to-floor height (to the floor above)
// and, optionally, "same as" another floor: it then takes that floor's layout (units, rooms, detectors …) in every
// calculation, so a G + 10 building with floors 2 to 10 like floor 1 is entered once. Levels follow from the heights,
// starting at the level of the lowest floor, so changing one floor's height moves every floor above it.
const num = v => { const x = typeof v === "number" ? v : parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(x) ? x : 0; };
let seq = 0;
export const fid = () => "f" + Date.now().toString(36) + (seq++).toString(36);

export const hasFloors = b => !!(b && Array.isArray(b.floors) && b.floors.length);

/** quick set-up: basements, ground (or stilt), upper floors, each with its height; upper floors after the first can be made the same as it */
export function generate({ basements = 0, bh = 3.5, ground = "Ground floor", gh = 3.5, upper = 0, h = 3, typical = true, terrace = false }) {
  const floors = [];
  for (let i = Math.round(num(basements)); i >= 1; i--) floors.push({ id: fid(), name: Math.round(num(basements)) > 1 ? `Basement ${i}` : "Basement", h: num(bh) || 3.5, same: "" });
  floors.push({ id: fid(), name: ground || "Ground floor", h: num(gh) || 3.5, same: "" });
  let first = null;
  for (let i = 1; i <= Math.round(num(upper)); i++) {
    const f = { id: fid(), name: `Floor ${i}`, h: num(h) || 3, same: typical && first ? first : "" };
    if (i === 1) first = f.id;
    floors.push(f);
  }
  if (terrace) floors.push({ id: fid(), name: "Terrace", h: 3, same: "" });
  return { base: -Math.round(num(basements)) * (num(bh) || 3.5) || 0, floors };
}

/** the floor whose layout a floor uses (follows "same as" links; stops at loops) */
export function sourceOf(b, id) {
  const by = Object.fromEntries((b?.floors || []).map(f => [f.id, f]));
  let cur = by[id], seen = new Set();
  while (cur && cur.same && by[cur.same] && !seen.has(cur.id)) { seen.add(cur.id); cur = by[cur.same]; }
  return cur ? cur.id : id;
}

/** every floor with its level and source; the roof (top of the highest floor) and the building height above ground */
export function levels(b) {
  const out = []; let lvl = num(b?.base);
  for (const f of b?.floors || []) { out.push({ ...f, h: num(f.h) || 3, level: lvl, src: sourceOf(b, f.id) }); lvl += num(f.h) || 3; }
  const low = out.length ? out[0].level : num(b?.base);
  return { floors: out, roof: lvl, low, aboveGround: Math.max(0, lvl), riser: lvl - Math.min(0, low), count: out.length };
}

/** the floors that have their own layout, each with how many floors use it (itself + the floors "same as" it) */
export function owners(b) {
  const L = levels(b).floors;
  return L.filter(f => f.src === f.id).map(f => {
    const like = L.filter(x => x.src === f.id);
    return { ...f, rep: like.length, like, label: like.length > 1 ? `${f.name} (also ${rangeText(like.filter(x => x.id !== f.id).map(x => x.name))})` : f.name };
  });
}
/** "Floor 2 to Floor 10" for a run, or a list */
export function rangeText(names) {
  if (!names.length) return "";
  if (names.length <= 2) return names.join(" and ");
  const m = names.map(s => /^(.*?)(\d+)$/.exec(s));
  if (m.every(x => x && x[1] === m[0][1]) && m.every((x, i) => i === 0 || +x[2] === +m[i - 1][2] + 1)) return `${names[0]} to ${names[names.length - 1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** how many floors a row placed on floor `id` stands for (1 when there are no floors or no floor is chosen) */
export function repOf(b, id) {
  if (!hasFloors(b) || !id) return 1;
  const src = sourceOf(b, id);
  return levels(b).floors.filter(f => f.src === src).length || 1;
}
export const floorName = (b, id) => (b?.floors || []).find(f => f.id === id)?.name || "";

/** move a sheet onto another set of floors (e.g. the project's): floor references are matched by floor name */
export function remapTo(inp, nb) {
  const old = inp.bldg;
  if (!hasFloors(old)) return { ...inp, bldg: nb };
  const byName = Object.fromEntries((nb.floors || []).map(f => [f.name.trim().toLowerCase(), f.id]));
  const ids = new Set((nb.floors || []).map(f => f.id));
  const m = Object.fromEntries((old.floors || []).map(f => [f.id, ids.has(f.id) ? f.id : byName[f.name.trim().toLowerCase()] || ""]));
  const fdata = {}; for (const [k, v] of Object.entries(inp.fdata || {})) { const t = ids.has(k) ? k : m[k]; if (t) fdata[t] = v; }
  const rows = Array.isArray(inp.rows) ? inp.rows.map(r => r.floor && !ids.has(r.floor) && m[r.floor] !== undefined ? { ...r, floor: m[r.floor] } : r) : inp.rows;
  return { ...inp, bldg: nb, fdata, ...(rows ? { rows } : {}) };
}

/** turn older per-sheet floor rows ({ name, level } or { name, h, repeat, from }) into building floors; returns the building and a map old row index -> floor ids */
export function fromRows(rows, base) {
  const floors = [], map = [];
  let lvlPrev = null;
  (rows || []).forEach((r, i) => {
    const rep = Math.max(1, Math.round(num(r.repeat) || 1));
    let h = num(r.h);
    if (!h) { const nxt = rows[i + 1]; h = nxt && nxt.level !== undefined && nxt.level !== "" && r.level !== undefined && r.level !== "" ? Math.max(0.1, num(nxt.level) - num(r.level)) : 3; }
    const from = r.from === undefined || r.from === "" ? 1 : num(r.from);
    const ids = [];
    for (let k = 0; k < rep; k++) { const f = { id: fid(), name: rep > 1 ? `${r.name || "Floor"} ${from + k}` : (r.name || `Floor ${floors.length + 1}`), h, same: k > 0 ? ids[0] : "" }; ids.push(f.id); floors.push(f); }
    map.push(ids);
    if (lvlPrev === null) lvlPrev = r.level;
  });
  const b0 = (rows || [])[0];
  const baseLevel = b0 && (b0.h === undefined || b0.h === "") && b0.level !== undefined && b0.level !== "" ? num(b0.level) : num(base);
  return { b: { base: baseLevel, floors }, map };
}
