// Electrical points, circuits and risers: the input form and the printed sheet.
import { useState } from "preact/hooks";
import { Button, Field, Input, NumInput, Select, Panel, cx } from "../components/ui.jsx";
import * as E from "../lib/elecpoints.js";
import * as B from "../lib/building.js";
import { PANEL_INFO } from "../lib/calcinfo.js";
import { n, r, SOILS } from "../lib/mepcalc.js";
const C = { SOILS };

const f0 = v => Math.round(v).toLocaleString("en-IN");
const f1 = v => r(v, 1).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const f2 = v => r(v, 2).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const ITEM_OPTIONS = Object.entries(E.ITEMS).map(([k, v]) => [k, `${v.label}${v.m ? ` (${v.m}M)` : ""}`]);
const ROOM_OPTIONS = Object.entries(E.ROOMS).map(([k, v]) => [k, v[0]]);
const UNIT_OPTIONS = Object.entries(E.UNIT_TEMPLATES).map(([k, v]) => [k, v[0]]);
const RowDel = ({ onClick, label = "Remove" }) => <button type="button" class="link sm" onClick={onClick}>{label}</button>;
const NI = ({ v, on, label, w, ph }) => <NumInput aria-label={label} class={cx("calc-num", w)} value={v} placeholder={ph} onValue={on} />;

export function PointsForm({ inp, set, setInp }) {
  const units = inp.units || [];
  const lib = inp.typical || [];
  const [sel, setSel] = useState(units[0]?.id || "");
  const [newUnit, setNewUnit] = useState("2bhk");
  const [newRoom, setNewRoom] = useState("bedroom");
  const u = units.find(x => x.id === sel) || units[0];
  const o = E.points(inp);
  const ud = u ? o.T[u.id] : null;
  // immutable updates down the tree; a room linked to a typical room edits the typical room (and so every room using it)
  const setUnit = fn => setInp(s => ({ ...s, units: s.units.map(x => x.id === u.id ? fn(x) : x) }));
  const setRoom = (rid, fn) => setUnit(x => ({ ...x, rooms: x.rooms.map(rm => rm.id === rid ? fn(rm) : rm) }));
  const setOwner = (rm, fn) => rm.typ ? setInp(s => ({ ...s, typical: (s.typical || []).map(t => t.id === rm.typ ? fn(t) : t) })) : setRoom(rm.id, fn);
  const boardsOf = rm => rm.typ ? (lib.find(t => t.id === rm.typ)?.boards || []) : (rm.boards || []);
  const setBoard = (rm, bid, fn) => setOwner(rm, x => ({ ...x, boards: x.boards.map(bd => bd.id === bid ? fn(bd) : bd) }));
  const setItem = (rm, bid, i, k, v) => setBoard(rm, bid, bd => ({ ...bd, items: bd.items.map((it, j) => j === i ? { ...it, [k]: v } : it) }));
  const addUnit = () => { const nu = E.unitFrom(newUnit); setInp(s => ({ ...s, units: [...(s.units || []), nu] })); setSel(nu.id); };
  const addRoom = () => {
    if (newRoom.startsWith("typ:")) { const t = lib.find(x => x.id === newRoom.slice(4)); if (t) setUnit(x => ({ ...x, rooms: [...x.rooms, { id: E.uid(), name: t.name, typ: t.id }] })); return; }
    setUnit(x => ({ ...x, rooms: [...x.rooms, E.roomFrom(newRoom)] }));
  };
  const makeTypical = rm => { const t = { id: E.uid(), name: rm.name, boards: JSON.parse(JSON.stringify(rm.boards || [])) }; setInp(s => ({ ...s, typical: [...(s.typical || []), t], units: s.units.map(x => x.id === u.id ? { ...x, rooms: x.rooms.map(y => y.id === rm.id ? { id: y.id, name: y.name, typ: t.id } : y) } : x) })); };
  const unlink = rm => setRoom(rm.id, x => ({ id: x.id, name: x.name, boards: JSON.parse(JSON.stringify(boardsOf(rm))).map(bd => ({ ...bd, id: E.uid() })) }));
  const usage = id => units.reduce((a, x) => a + (x.rooms || []).filter(rm => rm.typ === id).length, 0);
  const lv = E.expandFloors(inp.floors, inp.base_level);
  const updF = (i, k, v) => setInp(s => ({ ...s, floors: s.floors.map((y, j) => j === i ? { ...y, [k]: v } : y) }));
  // rows written before floor heights existed have a level only: give them heights so the levels carry on correctly
  const rows = (inp.floors || []);
  const oldStyle = rows.some(r => (r.h === undefined || r.h === "") && r.level !== undefined && r.level !== "");
  const convert = () => setInp(s => { const fl = s.floors || []; const base = fl.length ? n(fl[0].level) : 0; return { ...s, base_level: base, floors: fl.map((r, i) => ({ ...r, h: i < fl.length - 1 ? Math.max(0.1, n(fl[i + 1].level) - n(r.level)) : 3, level: undefined })) }; });
  return (
    <>
      <Panel title="Supply and building" info={PANEL_INFO["PointsForm|Supply and building"]}>
        <div class="fields">
          <Field label="Power factor" id="pt-pf"><NumInput id="pt-pf" value={inp.pf} onValue={v => set("pf", v)} /></Field>
          <Field label="Demand factor in a unit" id="pt-df" hint="% of its connected load in use at once"><NumInput id="pt-df" value={inp.unit_df} onValue={v => set("unit_df", v)} /></Field>
          <Field label="Diversity between units" id="pt-dv" hint="% applied to the sum of the units"><NumInput id="pt-dv" value={inp.diversity} onValue={v => set("diversity", v)} /></Field>
          <Field label="Spare for growth" id="pt-sp" hint="%"><NumInput id="pt-sp" value={inp.spare_pct} onValue={v => set("spare_pct", v)} /></Field>
          <Field label="HT supply and transformer above" id="pt-ht" hint="kVA; below this the utility gives an LT supply"><NumInput id="pt-ht" value={inp.ht_kva} onValue={v => set("ht_kva", v)} /></Field>
          <Field label="Three-phase supply above" id="pt-3p" hint="kW connected per unit; confirm with the utility"><NumInput id="pt-3p" value={inp.three_phase_kw} onValue={v => set("three_phase_kw", v)} /></Field>
          <Field label="Meters" id="pt-mt"><Select id="pt-mt" value={inp.meters || "room"} onValue={v => set("meters", v)} options={[["room", "Meter room on the ground floor"], ["floor", "Meter boxes on each floor, fed by a rising main"]]} /></Field>
          <Field label="Run from the riser to each DB" id="pt-hz" hint="m, horizontal"><NumInput id="pt-hz" value={inp.horizontal} onValue={v => set("horizontal", v)} /></Field>
          {(inp.meters || "room") === "room" && <Field label="Run inside the meter room" id="pt-mr" hint="m, meter to the riser"><NumInput id="pt-mr" value={inp.meter_run} onValue={v => set("meter_run", v)} /></Field>}
          <Field label="Voltage drop allowed, meter to DB" id="pt-vd" hint="%"><NumInput id="pt-vd" value={inp.vd_limit} onValue={v => set("vd_limit", v)} /></Field>
          <Field label="Smallest submain" id="pt-ms" hint="mm² copper"><NumInput id="pt-ms" value={inp.min_submain} onValue={v => set("min_submain", v)} /></Field>
          <Field label="Transformer loading" id="pt-tl" hint="% of rating"><NumInput id="pt-tl" value={inp.tx_loading} onValue={v => set("tx_loading", v)} /></Field>
          <Field label="DG set loading" id="pt-dl" hint="% of rating"><NumInput id="pt-dl" value={inp.dg_loading} onValue={v => set("dg_loading", v)} /></Field>
          <Field label="DG backup for the units" id="pt-db" hint="% of the units' demand; 0 for common services only"><NumInput id="pt-db" value={inp.dg_flats_pct} onValue={v => set("dg_flats_pct", v)} /></Field>
        </div>
        <details class="calc-units"><summary>Load of each point</summary>
          <div class="calc-unit-grid">{Object.entries(E.ITEMS).filter(([, t]) => t.w).map(([k, t]) => <label><span>{t.label}, W{t.pts ? " per light point" : ""}</span><NumInput aria-label={`${t.label} watts`} value={(inp.loads || {})[k] ?? t.w} onValue={v => set("loads", { ...(inp.loads || {}), [k]: v })} /></label>)}</div>
          {Object.keys(inp.loads || {}).length > 0 && <button type="button" class="link sm" onClick={() => set("loads", {})}>Back to the default loads</button>}
        </details>
      </Panel>

      <Panel title="Earthing" info={PANEL_INFO["PointsForm|Earthing"]}>
        <div class="fields">
          <Field label="Soil resistivity" id="pt-er" hint="Ω·m, from a Wenner test on site"><NumInput id="pt-er" value={inp.e_rho ?? 100} onValue={v => set("e_rho", v)} /></Field>
          <Field label="Typical soils" id="pt-es"><Select id="pt-es" value="" placeholder="Pick to fill in" onValue={v => v && set("e_rho", +v)} options={C.SOILS} /></Field>
          <Field label="Electrode length" id="pt-el" hint="m driven"><NumInput id="pt-el" value={inp.e_len ?? 3} onValue={v => set("e_len", v)} /></Field>
          <Field label="Electrode diameter" id="pt-ed" hint="mm; 40 GI pipe, 16 Cu-bonded rod"><NumInput id="pt-ed" value={inp.e_dia ?? 40} onValue={v => set("e_dia", v)} /></Field>
          <Field label="Earth resistance required" id="pt-et" hint="Ω for the whole earth grid"><NumInput id="pt-et" value={inp.e_target ?? 2} onValue={v => set("e_target", v)} /></Field>
          <Field label="Reduction from pit treatment" id="pt-etr" hint="%; 0 for plain pits"><NumInput id="pt-etr" value={inp.e_treat ?? 0} onValue={v => set("e_treat", v)} /></Field>
          <Field label="Earth grid and riser conductor" id="pt-em"><Select id="pt-em" value={inp.e_mat || "gi"} onValue={v => set("e_mat", v)} options={[["gi", "GI strip"], ["cu", "Copper"]]} /></Field>
          <Field label="Earth fault current" id="pt-ef" hint={`kA; blank for ${o.earth.autoKa.toFixed(1)} kA ${o.tx ? "from the transformer" : "for an LT supply"}`}><NumInput id="pt-ef" value={inp.e_fault_ka} placeholder={o.earth.autoKa.toFixed(1)} onValue={v => set("e_fault_ka", v)} /></Field>
          <Field label="Fault duration" id="pt-eti" hint="s"><NumInput id="pt-eti" value={inp.e_time ?? 1} onValue={v => set("e_time", v)} /></Field>
        </div>
        <p class="small">{o.earth.total} earth pits on an interconnected grid, about {o.earth.Rgrid.toFixed(1)} Ω; grid and riser {o.earth.mainText}.</p>
      </Panel>

      <Panel title="Unit types" info={PANEL_INFO["PointsForm|Unit types"]} actions={<div class="row"><Select aria-label="New unit type" value={newUnit} onValue={setNewUnit} options={UNIT_OPTIONS} /><Button size="small" onClick={addUnit}>Add unit type</Button></div>}>
        <div class="pt-tabs" role="tablist">{units.map(x => <button type="button" role="tab" aria-selected={x.id === u?.id} class={cx("pt-tab", x.id === u?.id && "on")} onClick={() => setSel(x.id)}>{x.name}<small>{f1((o.T[x.id]?.conn || 0) / 1000)} kW</small></button>)}</div>
        {!units.length && <p class="note">Start by adding the unit types in this building: a 2 BHK flat, a shop, a villa, basement parking, the common areas, or a blank unit you build room by room. Each starts with typical rooms and switchboards that you then change to match the electrical layout.</p>}
        {u && <>
          <div class="fields">
            <Field label="Name" id="pt-un" wide><Input id="pt-un" value={u.name} onValue={v => setUnit(x => ({ ...x, name: v }))} /></Field>
          </div>
          {ud && <p class="small">{ud.circuits.length} circuits, {f0(ud.conn)} W connected, {ud.three ? "three-phase (TPN DB)" : "single-phase (SPN DB)"}, {ud.modules} modules on {ud.boards.filter(x => x.mods).length} switchboards.{" "}<RowDel label="Duplicate this unit type" onClick={() => { const c = E.cloneUnit(u); setInp(s => ({ ...s, units: [...s.units, c] })); setSel(c.id); }} />{units.length > 1 && <> <RowDel label="Delete this unit type" onClick={() => { if (confirm(`Delete ${u.name}?`)) { setInp(s => ({ ...s, units: s.units.filter(x => x.id !== u.id), floors: (s.floors || []).map(f => { const c = { ...(f.counts || {}) }; delete c[u.id]; return { ...f, counts: c }; }) })); setSel(""); } }} /></>}</p>}
          {(u.rooms || []).map(rm => {
            const mods = (ud?.boards || []).filter(x => x.room === rm.name).reduce((a, x) => a + x.mods, 0);
            const bds = boardsOf(rm), typ = rm.typ ? lib.find(t => t.id === rm.typ) : null;
            return (
              <details class="pt-room" key={rm.id}><summary><b>{rm.name}</b>{typ && <span class="pt-typ">Typical: {typ.name}</span>}<span class="small muted">{bds.length} board{bds.length === 1 ? "" : "s"} · {mods} modules</span></summary>
                <div class="row pt-roomhead"><Input aria-label="Room name" value={rm.name} onValue={v => setRoom(rm.id, x => ({ ...x, name: v }))} />
                  <Button size="small" onClick={() => setOwner(rm, x => ({ ...x, boards: [...(x.boards || []), { id: E.uid(), name: `Board ${(x.boards || []).length + 1}`, items: [{ type: "sw_light", qty: 1 }] }] }))}>Add switchboard</Button>
                  {typ ? <RowDel label="Make it its own room" onClick={() => unlink(rm)} /> : <RowDel label="Save as a typical room" onClick={() => makeTypical(rm)} />}
                  <RowDel label="Copy" onClick={() => setUnit(x => { const at = x.rooms.findIndex(y => y.id === rm.id); const c = rm.typ ? { id: E.uid(), name: `${rm.name} (copy)`, typ: rm.typ } : E.cloneRoom(rm); const r2 = [...x.rooms]; r2.splice(at + 1, 0, c); return { ...x, rooms: r2 }; })} />
                  <RowDel label="Remove" onClick={() => setUnit(x => ({ ...x, rooms: x.rooms.filter(y => y.id !== rm.id) }))} /></div>
                {typ && <p class="hint pt-typnote">This room uses the typical room "{typ.name}", used in {usage(typ.id)} room{usage(typ.id) === 1 ? "" : "s"}. Changes to its switchboards apply to all of them.</p>}
                {bds.map(bd => {
                  const B = (ud?.boards || []).find(x => x.room === rm.name && x.name === bd.name);
                  return (
                    <div class="pt-board" key={bd.id}>
                      <div class="row pt-boardhead"><Input aria-label="Switchboard name" value={bd.name} onValue={v => setBoard(rm, bd.id, x => ({ ...x, name: v }))} />
                        <span class="small">{B ? (B.mods ? `${B.mods} modules → ${B.box}M box` : "No switch box") : ""}</span>
                        <RowDel label="Remove board" onClick={() => setOwner(rm, x => ({ ...x, boards: x.boards.filter(y => y.id !== bd.id) }))} /></div>
                      {bd.items.map((it, i) => {
                        const t = E.ITEMS[it.type] || {};
                        return (
                          <div class="calc-row pt-item">
                            <Select aria-label="Point" value={it.type} onValue={v => setItem(rm, bd.id, i, "type", v)} options={ITEM_OPTIONS} />
                            <label class="calc-inl"><NI label="Number" v={it.qty} on={v => setItem(rm, bd.id, i, "qty", v)} /><span>no.</span></label>
                            {t.pts && <label class="calc-inl"><NI label="Light points on each switch" v={it.pts} ph="1" on={v => setItem(rm, bd.id, i, "pts", v)} /><span>lights each</span></label>}
                            {t.w > 0 && <label class="calc-inl"><NI label="Watts, blank for the default" v={it.w} ph={String((inp.loads || {})[it.type] ?? t.w)} on={v => setItem(rm, bd.id, i, "w", v)} /><span>W{t.pts ? " per light" : ""}</span></label>}
                            <RowDel onClick={() => setBoard(rm, bd.id, x => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} />
                          </div>);
                      })}
                      <button type="button" class="link sm" onClick={() => setBoard(rm, bd.id, x => ({ ...x, items: [...x.items, { type: "s6", qty: 1 }] }))}>Add a point</button>
                    </div>);
                })}
              </details>);
          })}
          <div class="row pt-addroom"><Select aria-label="Room type" value={newRoom} onValue={setNewRoom} options={[...lib.map(t => [`typ:${t.id}`, `Typical: ${t.name}`]), ...ROOM_OPTIONS]} /><Button size="small" onClick={addRoom}>Add room</Button></div>
          <p class="hint">Each room starts with typical switchboards; change the points to match the electrical layout. Rooms that repeat (every bedroom, every toilet) can be saved as a typical room once and reused in any unit: edit it once and every copy follows.</p>
        </>}
        {lib.length > 0 && <div class="pt-lib"><h4>Typical rooms in this sheet</h4>
          {lib.map(t => <div class="row pt-librow"><Input aria-label="Typical room name" value={t.name} onValue={v => setInp(s => ({ ...s, typical: s.typical.map(x => x.id === t.id ? { ...x, name: v } : x) }))} />
            <span class="small muted">used in {usage(t.id)} room{usage(t.id) === 1 ? "" : "s"}</span>
            {usage(t.id) === 0 && <RowDel onClick={() => setInp(s => ({ ...s, typical: s.typical.filter(x => x.id !== t.id) }))} />}</div>)}
        </div>}
      </Panel>

      {B.hasFloors(inp.bldg) ? (
        <Panel title="Units on each floor" info={PANEL_INFO["PointsForm|Units on each floor"]}>
          {!units.length && <p class="note">Add the unit types first, then say how many of each are on each floor.</p>}
          <div class="calc-rows">{B.levels(inp.bldg).floors.slice().reverse().map(fl => {
            const own = fl.src === fl.id, src = inp.bldg.floors.find(x => x.id === fl.src);
            if (!own) return <div class="calc-row pt-floor same"><b>{fl.name}</b><span class="small muted">Same as {src?.name}: {units.filter(x => n(inp.fdata?.[fl.src]?.counts?.[x.id]) > 0).map(x => `${n(inp.fdata[fl.src].counts[x.id])} × ${x.name}`).join(", ") || "no units"}</span></div>;
            const like = B.owners(inp.bldg).find(x => x.id === fl.id);
            return (
              <div class="calc-row pt-floor">
                <b>{fl.name}</b><span class="small muted">{like?.rep > 1 ? `also used by ${like.rep - 1} other floor${like.rep === 2 ? "" : "s"}` : ""}</span>
                <div class="pt-counts">{units.map(x => <label class="calc-inl"><NI label={`${x.name} on ${fl.name}`} v={inp.fdata?.[fl.id]?.counts?.[x.id]} on={v => setInp(s => ({ ...s, fdata: { ...(s.fdata || {}), [fl.id]: { ...(s.fdata?.[fl.id] || {}), counts: { ...(s.fdata?.[fl.id]?.counts || {}), [x.id]: v } } } }))} /><span>× {x.name}</span></label>)}</div>
              </div>);
          })}</div>
          <p class="small">{o.units} unit{o.units === 1 ? "" : "s"} in the building. Floors set "Same as" another floor in Building floors take its units automatically.</p>
        </Panel>
      ) : (inp.floors || []).length ? (
        <><p class="note">These floors were entered on this sheet before the building floors existed. <button type="button" class="link" onClick={() => { const { b, map } = B.fromRows(inp.floors, inp.base_level); const fdata = {}; map.forEach((ids, i) => { fdata[ids[0]] = { counts: { ...(inp.floors[i].counts || {}) } }; }); setInp(s => ({ ...s, bldg: b, fdata, floors: [] })); }}>Move them to the building floors</button> to make floors the same as each other and edit heights in one place.</p>
      <Panel title="Floors" info={PANEL_INFO["PointsForm|Floors"]} actions={<div class="row">
        <Button size="small" onClick={() => setInp(s => { const fl = s.floors || []; const last = fl[fl.length - 1]; return { ...s, floors: [...fl, { name: fl.length ? `Floor ${lv.floors.length}` : "Ground floor", h: last?.h || 3, repeat: 1, counts: { ...(last?.counts || {}) } }] }; })}>Add floor</Button>
        <Button size="small" onClick={() => setInp(s => { const fl = s.floors || []; const last = fl[fl.length - 1]; return { ...s, floors: [...fl, { name: "Floor", from: Math.max(1, lv.floors.length), repeat: 5, h: last?.h || 3, counts: { ...(last?.counts || {}) } }] }; })}>Add typical floors</Button></div>}>
        {oldStyle && <p class="note">These floors were entered as levels. <button type="button" class="link" onClick={convert}>Switch to floor-to-floor heights</button> to work with typical floors.</p>}
        <div class="fields"><Field label="Level of the lowest floor" id="pt-bl" hint="m from ground: 0 for the ground floor, negative for a basement"><NumInput id="pt-bl" value={inp.base_level} onValue={v => set("base_level", v)} /></Field></div>
        <div class="calc-rows">{rows.map((f, i) => {
          const fl = lv.floors.filter(x => x.group === i), first = fl[0], last = fl[fl.length - 1];
          return (
            <div class="calc-row pt-floor">
              <Input aria-label="Floor" value={f.name} onValue={v => updF(i, "name", v)} />
              <label class="calc-inl"><NI label="Typical floors" v={f.repeat ?? 1} on={v => updF(i, "repeat", v)} /><span>× floors</span></label>
              {n(f.repeat) > 1 && <label class="calc-inl"><span>numbered from</span><NI label="Numbered from" v={f.from ?? 1} on={v => updF(i, "from", v)} /></label>}
              <label class="calc-inl"><NI label="Floor-to-floor height" v={f.h} ph={f.level !== undefined && f.level !== "" ? "level" : "3"} on={v => updF(i, "h", v)} /><span>m floor height</span></label>
              <span class="pt-lvl small">{first ? (fl.length > 1 ? `${fl[0].name} to ${last.name}: +${f2(first.level)} to +${f2(last.level)} m` : `Level ${first.level >= 0 ? "+" : ""}${f2(first.level)} m`) : ""}</span>
              <div class="pt-counts">{units.map(x => <label class="calc-inl"><NI label={`${x.name} on each ${f.name}`} v={f.counts?.[x.id]} on={v => setInp(s => ({ ...s, floors: s.floors.map((y, j) => j === i ? { ...y, counts: { ...(y.counts || {}), [x.id]: v } } : y) }))} /><span>× {x.name}{n(f.repeat) > 1 ? " per floor" : ""}</span></label>)}</div>
              <span class="row"><RowDel label="Copy" onClick={() => setInp(s => { const fl2 = [...s.floors]; fl2.splice(i + 1, 0, JSON.parse(JSON.stringify(s.floors[i]))); return { ...s, floors: fl2 }; })} />{rows.length > 1 && <RowDel onClick={() => setInp(s => ({ ...s, floors: s.floors.filter((_, j) => j !== i) }))} />}</span>
            </div>);
        })}</div>
        {lv.floors.length > 0 && <p class="small">{lv.floors.length} floor{lv.floors.length === 1 ? "" : "s"} from {lv.low >= 0 ? "+" : ""}{f2(lv.low)} m; top of the last floor (terrace) at +{f2(lv.roof)} m; riser {f1(lv.roof - Math.min(0, lv.low))} m from the lowest floor. {o.units} unit{o.units === 1 ? "" : "s"} in all.</p>}
        <p class="hint">Enter each floor's floor-to-floor height and the levels follow. A row with typical floors stands for several identical floors (e.g. "Floor", 7 typical floors numbered from 1, 3.0 m each = Floors 1 to 7), so you enter them once. Unit numbers are per floor.</p>
      </Panel></>
      ) : <Panel title="Units on each floor"><p class="note">Set up the building floors above (for example G + 10, with floors 2 to 10 the same as floor 1), then enter the units on each floor that has its own layout.</p></Panel>}

      <Panel title="Common services" info={PANEL_INFO["PointsForm|Common services"]} actions={<Button size="small" onClick={() => setInp(s => ({ ...s, common: [...(s.common || []), { name: "", kw: "", qty: 1, df: 100, essential: false }] }))}>Add load</Button>}>
        <div class="calc-rows">{(inp.common || []).map((x, i) => {
          const up = (k, v) => setInp(s => ({ ...s, common: s.common.map((y, j) => j === i ? { ...y, [k]: v } : y) }));
          return (
            <div class="calc-row">
              <Input aria-label="Load" value={x.name} onValue={v => up("name", v)} placeholder="e.g. Lifts" />
              <label class="calc-inl"><NI label="Number" v={x.qty} on={v => up("qty", v)} /><span>no.</span></label>
              <label class="calc-inl"><NI label="kW each" v={x.kw} on={v => up("kw", v)} /><span>kW each</span></label>
              <label class="calc-inl"><NI label="Demand factor" v={x.df} on={v => up("df", v)} /><span>% demand</span></label>
              <label class="calc-inl"><input type="checkbox" checked={!!x.essential} onChange={e => up("essential", e.currentTarget.checked)} /><span>On DG</span></label>
              <RowDel onClick={() => setInp(s => ({ ...s, common: s.common.filter((_, j) => j !== i) }))} />
            </div>);
        })}</div>
      </Panel>
    </>
  );
}

// ------------------------------------------------------------------ printed sheet
const KV = ({ rows }) => <table class="doc-lines calc-kv"><tbody>{rows.filter(Boolean).map(([k, v]) => <tr><td>{k}</td><td class="num"><b>{v}</b></td></tr>)}</tbody></table>;
const partsText = parts => parts.map(p => `${p.q} × ${p.label.toLowerCase()}${p.pts > 1 ? ` (${p.pts} lights each)` : ""}`).join(", ");
export const wireText = c => `2 × ${c.wire} + ${c.wire} E mm² Cu FRLS`;
export function PointsSheet({ inp }) {
  const o = E.points(inp);
  const elvAny = E.ELV.filter(([k]) => o.elv[k] > 0);
  return (
    <>
      <section class="doc-sec"><h3>Design basis</h3><p class="small">Points listed room by room on each switchboard; box sizes are the next standard modular box (1, 2, 3, 4, 6, 8, 12, 16 or 18 modules). Points are grouped into final circuits: lighting (lights, fans, exhaust fans, bell) not more than 10 points and 800 W per circuit; 6 A sockets not more than 8 and 1,500 W; 16 A sockets not more than 2 per circuit; AC, geyser, kitchen appliance and washing machine points on a circuit each. MCB at least 1.25 × the circuit current; PVC-insulated FRLS copper wires in conduit, with an earth wire of the same size. Units above {f1(n(inp.three_phase_kw) || 5)} kW connected take a three-phase supply, with circuits balanced over the phases. Unit demand {f0(n(inp.unit_df) || 100)}% of connected load; {f0(n(inp.diversity) || 100)}% diversity between units; {f0(n(inp.spare_pct))}% spare. Submains from the meter to each DB in copper XLPE armoured cable, at least {f1(n(inp.min_submain) || 4)} mm², rated for the DB incomer, with voltage drop within {f1(o.limit)}%.</p></section>
      {o.types.map(t => (
        <section class="doc-sec pt-unit pdf-new-page">
          <h3>{t.u.name}</h3>
          <table class="doc-lines calc-small"><thead><tr><th>Room</th><th>Switchboard</th><th>Points</th><th class="num">Modules</th><th class="num">Box</th></tr></thead>
            <tbody>{t.boards.map(b => <tr><td>{b.room}</td><td>{b.name}</td><td>{partsText(b.parts) || "—"}</td><td class="num">{b.mods || "—"}</td><td class="num">{b.box ? `${b.box}M` : "—"}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={3}>{t.lightPts} light points, {t.fanPts} fan points</td><td class="num">{t.modules}</td><td /></tr></tfoot></table>
          <table class="doc-lines calc-small"><thead><tr><th>Circuit</th><th>Serves</th><th class="num">Points</th><th class="num">Load W</th>{t.three && <th>Phase</th>}<th class="num">MCB</th><th>Wiring</th></tr></thead>
            <tbody>{t.circuits.map(c => <tr><td class="nowrap">C{c.no} {c.label}</td><td>{c.rooms.join(", ")}</td><td class="num">{c.pts}</td><td class="num">{f0(c.w)}</td>{t.three && <td>{c.phase}</td>}<td class="num">{c.In} A</td><td>{wireText(c)}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={3}>Connected load</td><td class="num">{f0(t.conn)}</td>{t.three && <td>R {f1(t.ph.R / 1000)} · Y {f1(t.ph.Y / 1000)} · B {f1(t.ph.B / 1000)} kW</td>}<td colSpan={2} /></tr></tfoot></table>
          <KV rows={[["Demand", `${f1(t.conn / 1000)} kW × ${f0(n(inp.unit_df) || 100)}% = ${f1(t.demand / 1000)} kW, ${f1(t.I)} A ${t.three ? "per phase" : ""}`],
            ["Distribution board", `${t.three ? `TPN DB, ${t.ways} ways per phase` : `SPN DB, ${t.ways} ways`}: ${t.incomer} A ${t.three ? "4-pole" : "DP"} MCB incomer, ${t.rccb} A ${t.three ? "4-pole" : "2-pole"} RCCB 30 mA, ${t.circuits.length} outgoing circuits`],
            E.ELV.some(([k]) => t.elv[k]) ? ["Low-voltage points", E.ELV.filter(([k]) => t.elv[k]).map(([k, l]) => `${l} ${t.elv[k]}`).join(", ")] : null]} />
        </section>))}
      <section class="doc-sec"><h3>Floors, meters and submains</h3>
        <table class="doc-lines calc-small"><thead><tr><th>Floor</th><th>Units</th><th>Meter</th><th>Submain, meter to DB</th><th class="num">Length m</th><th class="num">Drop</th></tr></thead>
          <tbody>{o.floors.flatMap(f => f.groups.length ? f.groups.map((g, i) => <tr><td>{i === 0 ? `${f.name} (+${f1(n(f.level))} m)` : ""}</td><td>{g.count} × {g.t.u.name}</td><td>{g.meter}, {g.t.incomer} A</td><td>{g.sm.mm ? `${g.sm.cores} × ${g.sm.mm} mm² Cu XLPE armoured + 1C × ${g.pe} mm² Cu earth` : "Over 300 mm²: split the supply"}</td><td class="num">{f0(g.L)}</td><td class="num">{g.sm.vd != null ? `${f2(g.sm.vd)}%` : "—"}</td></tr>) : [<tr><td>{f.name}</td><td colSpan={5}>No units</td></tr>])}</tbody></table></section>
      <section class="doc-sec"><h3>Common services</h3>
        <table class="doc-lines calc-small"><thead><tr><th>Load</th><th class="num">Connected kW</th><th class="num">Demand %</th><th class="num">Demand kW</th><th>DG</th></tr></thead>
          <tbody>{o.common.map(x => <tr><td>{x.name || "—"}</td><td class="num">{f1(x.conn)}</td><td class="num">{f0(x.df === "" || x.df == null ? 100 : n(x.df))}</td><td class="num">{f1(x.demand)}</td><td>{x.essential ? "Yes" : ""}</td></tr>)}</tbody></table></section>
      <section class="doc-sec"><h3>Earthing</h3>
        <p class="small">{o.earth.e.intl ? "BS 7430 rod formula" : "IS 3043 cl. 9.2.2 rod or pipe formula"}: one {f1(n(inp.e_len ?? 3))} m electrode of {f0(n(inp.e_dia ?? 40))} mm in {f0(n(inp.e_rho ?? 100))} Ω·m soil is {f1(o.earth.e.R1)} Ω{n(inp.e_treat) ? `, ${f1(o.earth.R1)} Ω with pit treatment` : ""}. {o.earth.need} pit{o.earth.need === 1 ? "" : "s"} in parallel give {f1(o.earth.target)} Ω; all pits are interconnected into one earth grid, spaced at least their driven length apart, with at least two for each system so one can be tested. Conductors sized by S = I√t ÷ k for {f1(o.earth.ka)} kA for {f1(n(inp.e_time) || 1)} s (IEC 60364-5-54).</p>
        <table class="doc-lines calc-small"><thead><tr><th>Earth pits for</th><th class="num">Pits</th></tr></thead>
          <tbody>{o.earth.groups.map(g => <tr><td>{g[0]}</td><td class="num">{g[1]}</td></tr>)}</tbody>
          <tfoot><tr><td>Total, interconnected</td><td class="num">{o.earth.total}</td></tr></tfoot></table>
        <KV rows={[["Earth grid resistance", `about ${f1(o.earth.Rgrid)} Ω (${f1(o.earth.R1)} Ω ÷ ${o.earth.total} pits); measure after installation`],
          !o.lt ? ["Transformer and DG neutral earthing", o.earth.neutralText] : null,
          ["Earth grid and panel earth bus", o.earth.mainText],
          ["Earth riser in the electrical shaft", o.earth.riserText],
          ["Earth wire with each submain", "1C Cu, same as the phase up to 16 mm², 16 mm² up to 35 mm², half the phase above (as the floors table)"],
          ["Final circuits", "Protective conductor of the same size as the phase wire in every circuit, to the DB earth bar"]]} />
      </section>
      <section class="calc-result"><h3>Result</h3><KV rows={[
        ["Units", `${o.units} unit${o.units === 1 ? "" : "s"}; ${o.meters} meter${o.meters === 1 ? "" : "s"}${o.common.length ? " including common services" : ""}`],
        ["Maximum demand", `units ${f1(o.unitsDemand)} kW${o.div < 1 ? ` × ${f0(o.div * 100)}% diversity` : ""} = ${f1(o.flatsMd)} kW, + common services ${f1(o.commonDemand)} kW, + ${f0(n(inp.spare_pct))}% spare = ${f1(o.md)} kW, ${f1(o.kva)} kVA, ${f0(o.amps)} A`],
        ["Supply", o.lt ? `LT supply from the utility: ${f1(o.kva)} kVA is within the ${f0(n(inp.ht_kva) || 100)} kVA limit for an LT connection, so no consumer transformer` : o.tx ? `11 kV (HT) supply with a ${o.tx} kVA consumer transformer (${f0(o.kva / o.tx * 100)}% loaded)` : "Above 2,500 kVA: split between transformers"],
        ["DG set", o.dg ? `${o.dg} kVA for ${f1(o.ess)} kW of essential load` : "No loads on DG"],
        ["Main LT panel incomer", `${o.incomer} A, 4-pole ${o.incomer > 630 ? "ACB" : "MCCB"}${o.dg ? ", with AMF changeover for the essential loads" : ""}`],
        (inp.meters || "room") === "floor" ? ["Rising main", `${o.risingMain || "Over 1,600"} A TPN busbar rising main, with a tap-off and meter box on each floor`] : ["Meter room", `${o.meters} meters on the ground floor, a submain from each meter up the electrical shaft to its DB`],
        elvAny.length ? ["Low-voltage systems", elvAny.map(([k, l]) => `${l} ${o.elv[k]} points`).join(", ")] : null,
        ["Utility", "Confirm the supply voltage, the LT / HT limit and the meter arrangement with Goa Electricity Department"]]} /></section>
    </>
  );
}
