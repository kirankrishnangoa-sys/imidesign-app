// The building's floors, shown on every calculation that works floor by floor. Linked to a project, the floors belong to
// the project and every calculation of that project uses them; otherwise they are kept on the sheet.
import { useState } from "preact/hooks";
import { Button, Field, Input, NumInput, Select, Panel, cx } from "../components/ui.jsx";
import * as B from "../lib/building.js";

const f2 = v => (Math.round(v * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sign = v => (v >= 0 ? "+" : "") + f2(v);

export function BuildingPanel({ b, onChange, shared, projectName }) {
  const has = B.hasFloors(b);
  const [setup, setSetup] = useState(!has);
  const [g, setG] = useState({ basements: 0, bh: 3.5, ground: "Ground floor", gh: 3.5, upper: 4, h: 3, typical: true });
  const [bulk, setBulk] = useState({ from: "", to: "", like: "" });
  const L = B.levels(b);
  const floors = b?.floors || [];
  const up = (i, k, v) => onChange({ ...b, floors: floors.map((f, j) => j === i ? { ...f, [k]: v } : f) });
  const opts = id => [["", "Its own layout"], ...floors.filter(f => f.id !== id && B.sourceOf(b, f.id) !== id).map(f => [f.id, `Same as ${f.name}`])];
  const applyBulk = () => {
    const i0 = floors.findIndex(f => f.id === bulk.from), i1 = floors.findIndex(f => f.id === bulk.to);
    if (i0 < 0 || i1 < 0 || !bulk.like) return;
    const [a, z] = i0 <= i1 ? [i0, i1] : [i1, i0];
    onChange({ ...b, floors: floors.map((f, j) => j >= a && j <= z && f.id !== bulk.like ? { ...f, same: bulk.like } : f) });
  };
  return (
    <Panel title="Building floors" class="bldg" info={`The floors of the building, from the lowest up, with each floor's floor-to-floor height. Set a floor "Same as" another floor and it takes that floor's layout in every calculation, so you enter repeated floors once. Change any floor's height and the levels above it move.${shared ? " These floors belong to the project and are shared by all its calculations." : ""}`}
      actions={has && <Button size="small" onClick={() => setSetup(s => !s)}>{setup ? "Close set-up" : "Set up again"}</Button>}>
      {shared ? <p class="small muted">Shared by every calculation of {projectName || "this project"}: changes here apply to all of them.</p> : <p class="small muted">Kept on this sheet. Link the sheet to a project to share the floors with its other calculations.</p>}
      {setup && (
        <div class="bldg-setup">
          <div class="fields">
            <Field label="Basements" id="bg-b" info="Number of basement floors below ground."><NumInput id="bg-b" value={g.basements} onValue={v => setG({ ...g, basements: v })} /></Field>
            {+g.basements > 0 && <Field label="Basement height" id="bg-bh" hint="m floor to floor" info="Floor-to-floor height of each basement, in metres."><NumInput id="bg-bh" value={g.bh} onValue={v => setG({ ...g, bh: v })} /></Field>}
            <Field label="Ground floor called" id="bg-gn" info="Name of the floor at ground level, e.g. Ground floor, Stilt or Podium."><Input id="bg-gn" value={g.ground} onValue={v => setG({ ...g, ground: v })} /></Field>
            <Field label="Ground floor height" id="bg-gh" hint="m floor to floor" info="Floor-to-floor height of the ground floor, in metres; stilts and shops are often higher than flats."><NumInput id="bg-gh" value={g.gh} onValue={v => setG({ ...g, gh: v })} /></Field>
            <Field label="Upper floors" id="bg-u" hint="the N in G + N" info="Number of floors above the ground floor: 10 for a G + 10 building."><NumInput id="bg-u" value={g.upper} onValue={v => setG({ ...g, upper: v })} /></Field>
            <Field label="Upper floor height" id="bg-h" hint="m floor to floor" info="Floor-to-floor height of the upper floors, in metres. You can change any single floor afterwards."><NumInput id="bg-h" value={g.h} onValue={v => setG({ ...g, h: v })} /></Field>
            <div class="field wide"><label class="check" for="bg-t"><input id="bg-t" type="checkbox" checked={g.typical} onChange={e => setG({ ...g, typical: e.currentTarget.checked })} /> <span>Floors 2 and above are the same as Floor 1 (you can change any of them afterwards)</span></label></div>
          </div>
          <Button kind="primary" size="small" onClick={() => { if (has && !confirm("Replace the floors? Layouts entered for floors that no longer exist will be lost.")) return; onChange(B.generate(g)); setSetup(false); }}>{has ? "Replace the floors" : "Create the floors"}</Button>
        </div>
      )}
      {has && <>
        <div class="fields"><Field label="Level of the lowest floor" id="bg-base" hint="m from ground; negative for basements" info="Level of the lowest floor in the list, in metres from ground: 0 when it is the ground floor, -3.5 for one 3.5 m basement. All other levels follow from the floor heights."><NumInput id="bg-base" value={b.base} onValue={v => onChange({ ...b, base: v })} /></Field></div>
        <div class="bldg-list">{L.floors.slice().reverse().map(fl => {
          const i = floors.findIndex(f => f.id === fl.id);
          const src = fl.src !== fl.id ? floors.find(f => f.id === fl.src) : null;
          return (
            <div class={cx("bldg-row", src && "same")}>
              <Input aria-label="Floor name" value={fl.name} onValue={v => up(i, "name", v)} />
              <label class="calc-inl"><NumInput aria-label={`${fl.name} floor-to-floor height`} class="calc-num" value={floors[i].h} onValue={v => up(i, "h", v)} /><span>m</span></label>
              <span class="bldg-lvl mono small">{sign(fl.level)}</span>
              <Select aria-label={`${fl.name} layout`} value={floors[i].same || ""} onValue={v => up(i, "same", v)} options={opts(fl.id)} />
              <span class="row bldg-acts">
                <button type="button" class="link sm" title="Add a floor above this one" onClick={() => { const m = /^(.*?)(\d+)$/.exec(fl.name); const nf = { id: B.fid(), name: m ? `${m[1]}${+m[2] + 1}` : `${fl.name} (upper)`, h: floors[i].h, same: floors[i].same || floors[i].id }; const fl2 = [...floors]; fl2.splice(i + 1, 0, nf); onChange({ ...b, floors: fl2 }); }}>Add above</button>
                {floors.length > 1 && <button type="button" class="link sm" onClick={() => onChange({ ...b, floors: floors.filter(f => f.id !== fl.id).map(f => f.same === fl.id ? { ...f, same: "" } : f) })}>Remove</button>}
              </span>
            </div>);
        })}</div>
        <div class="bldg-bulk">
          <span class="small">Make floors</span>
          <Select aria-label="From floor" value={bulk.from} placeholder="from" onValue={v => setBulk({ ...bulk, from: v })} options={floors.map(f => [f.id, f.name])} />
          <span class="small">to</span>
          <Select aria-label="To floor" value={bulk.to} placeholder="to" onValue={v => setBulk({ ...bulk, to: v })} options={floors.map(f => [f.id, f.name])} />
          <span class="small">the same as</span>
          <Select aria-label="Same as floor" value={bulk.like} placeholder="floor" onValue={v => setBulk({ ...bulk, like: v })} options={floors.map(f => [f.id, f.name])} />
          <Button size="small" onClick={applyBulk}>Apply</Button>
        </div>
        <p class="small"><b>{L.count} floor{L.count === 1 ? "" : "s"}</b>, {B.owners(b).length} with their own layout. Lowest floor {sign(L.low)} m; top of the highest floor (terrace) {sign(L.roof)} m; building height above ground {f2(L.aboveGround)} m; riser height {f2(L.riser)} m.</p>
      </>}
    </Panel>
  );
}

/** pick the floor a row belongs to; only floors with their own layout are offered, with what they stand for */
export function FloorSelect({ b, value, onValue, label = "Floor" }) {
  if (!B.hasFloors(b)) return null;
  return <Select aria-label={label} value={value || ""} placeholder="Floor…" onValue={onValue} options={B.owners(b).map(f => [f.id, f.rep > 1 ? `${f.name} (× ${f.rep} floors)` : f.name])} />;
}
