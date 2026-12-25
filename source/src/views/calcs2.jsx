// Forms and printed sheets for the newer calculations: fire hydraulics, lightning risk, solar PV, DG set, STP, rainwater harvesting,
// and fresh air with ERV / HRV / DOAS. Same layout and helpers as calcs.jsx.
import { Button, Field, Input, NumInput, Select, Panel, Check, cx, FIELD_INFO } from "../components/ui.jsx";
import { PANEL_INFO } from "../lib/calcinfo.js";
import * as C from "../lib/mepcalc.js";

const f0 = v => Math.round(v).toLocaleString("en-IN");
const f1 = v => C.r(v, 1).toLocaleString("en-IN", { maximumFractionDigits: 1 });
const f2 = v => C.r(v, 2).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const sci = v => (v > 0 ? v.toExponential(2).replace("e-", " × 10⁻").replace(/⁻(\d+)/, (m, d) => "⁻" + [...d].map(c => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join("")) : "0");
const upd = (setInp, k, i, key, v) => setInp(o => ({ ...o, [k]: o[k].map((x, j) => (j === i ? { ...x, [key]: v } : x)) }));
const del = (setInp, k, i) => setInp(o => ({ ...o, [k]: o[k].filter((_, j) => j !== i) }));
const add = (setInp, k, row) => setInp(o => ({ ...o, [k]: [...(o[k] || []), row] }));
const NI = ({ v, on, label }) => <NumInput aria-label={label} class="calc-num" value={v} onValue={on} />;
const RowDel = ({ onClick }) => <button type="button" class="link sm" onClick={onClick} aria-label="Remove row">Remove</button>;
const Num = ({ id, label, hint, inp, set, k, wide }) => <Field label={label} id={id} hint={hint} wide={wide}><NumInput id={id} value={inp[k]} onValue={v => set(k, v)} /></Field>;
const KV = ({ rows }) => <table class="doc-lines calc-kv"><tbody>{rows.filter(Boolean).map(([k, v]) => <tr><td>{k}</td><td class="num"><b>{v}</b></td></tr>)}</tbody></table>;
const Basis = ({ children }) => <section class="doc-sec"><h3>Design basis</h3><p class="small">{children}</p></section>;
const Result = ({ rows }) => <section class="calc-result"><h3>Result</h3><KV rows={rows} /></section>;
const Sec = ({ title, children }) => <section class="doc-sec"><h3>{title}</h3>{children}</section>;

// ================================================================== fresh air, ERV / HRV, DOAS
function ErvForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Spaces" info={PANEL_INFO["ErvForm|Spaces"]} actions={<Button size="small" onClick={() => add(setInp, "rows", { name: "", type: "office", area: "", people: "", rp: "", ra: "" })}>Add space</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => {
          const s = C.OA[x.type] || C.OA.other;
          return (
            <div class="calc-row">
              <Input aria-label="Space" value={x.name} onValue={v => upd(setInp, "rows", i, "name", v)} placeholder="e.g. Open office" />
              <Select aria-label="Type of space" value={x.type} onValue={v => upd(setInp, "rows", i, "type", v)} options={C.OA_SPACES.map(([k, l]) => [k, l])} />
              <label class="calc-inl"><NI label="Floor area" v={x.area} on={v => upd(setInp, "rows", i, "area", v)} /><span>m²</span></label>
              <label class="calc-inl"><NI label={`People, blank for ${s.dens} per 100 m²`} v={x.people} on={v => upd(setInp, "rows", i, "people", v)} /><span>people</span></label>
              <label class="calc-inl"><NI label={`People rate, blank for ${s.rp}`} v={x.rp} on={v => upd(setInp, "rows", i, "rp", v)} /><span>L/s·person (blank {s.rp})</span></label>
              <label class="calc-inl"><NI label={`Area rate, blank for ${s.ra}`} v={x.ra} on={v => upd(setInp, "rows", i, "ra", v)} /><span>L/s·m² (blank {s.ra})</span></label>
              {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, "rows", i)} />}
            </div>); })}</div>
        <p class="hint">ASHRAE 62.1 Table 6-1: breathing-zone outdoor air = people rate × people + area rate × floor area. Leave people blank to use the standard's default density.</p>
      </Panel>
      <Panel title="Design conditions" info={PANEL_INFO["ErvForm|Design conditions"]}>
        <div class="fields">
          <Num id="er-to" label="Outdoor dry bulb" hint="°C; Goa humid design about 32" inp={inp} set={set} k="t_out" />
          <Num id="er-wo" label="Outdoor wet bulb" hint="°C; Goa about 27" inp={inp} set={set} k="wb_out" />
          <Num id="er-ti" label="Indoor temperature" hint="°C" inp={inp} set={set} k="t_in" />
          <Num id="er-ri" label="Indoor humidity" hint="% RH" inp={inp} set={set} k="rh_in" />
          <Num id="er-ez" label="Air distribution effectiveness Ez" hint="1.0 ceiling supply of cool air; 0.8 warm air" inp={inp} set={set} k="ez" />
        </div>
      </Panel>
      <Panel title="Energy recovery" info={PANEL_INFO["ErvForm|Energy recovery"]}>
        <div class="fields">
          <Field label="Recovery device" id="er-rd"><Select id="er-rd" value={inp.recovery} onValue={v => set("recovery", v)} options={[["erv", "ERV: heat and moisture"], ["hrv", "HRV: heat only"], ["none", "None"]]} /></Field>
          <Num id="er-ex" label="Exhaust through the unit" hint="% of outdoor air; 100 for a balanced unit" inp={inp} set={set} k="exhaust_pct" />
          <Num id="er-hs" label="HRV sensible effectiveness" hint="%" inp={inp} set={set} k="hrv_eff" />
          <Num id="er-es" label="ERV sensible effectiveness" hint="%" inp={inp} set={set} k="erv_sens" />
          <Num id="er-el" label="ERV latent effectiveness" hint="%" inp={inp} set={set} k="erv_lat" />
          <Num id="er-sf" label="Extra fan power" hint="W per L/s, both fans together" inp={inp} set={set} k="sfp" />
        </div>
      </Panel>
      <Panel title="DOAS" info={PANEL_INFO["ErvForm|DOAS"]}>
        <div class="fields">
          <Field label="Dedicated outdoor air system" id="er-do"><Check id="er-do" checked={inp.doas} onValue={v => set("doas", v)}>Cool and dry the fresh air in its own unit</Check></Field>
          {inp.doas && <><Num id="er-dp" label="Leaving dew point" hint="°C; 12 to 13 keeps rooms at 50% RH" inp={inp} set={set} k="dew" />
            <Field label="Reheat" id="er-rh"><Select id="er-rh" value={inp.reheat} onValue={v => set("reheat", v)} options={[["heatpipe", "Heat pipe (free)"], ["condenser", "Condenser heat (free)"], ["none", "None: deliver cold"]]} /></Field></>}
        </div>
      </Panel>
      <Panel title="Running cost" info={PANEL_INFO["ErvForm|Running cost"]}>
        <div class="fields">
          <Num id="er-at" label="Average outdoor dry bulb" hint="°C over operating hours; Goa about 29" inp={inp} set={set} k="avg_t" />
          <Num id="er-aw" label="Average outdoor wet bulb" hint="°C; Goa about 25.5" inp={inp} set={set} k="avg_wb" />
          <Num id="er-h" label="Hours a day" inp={inp} set={set} k="hours" />
          <Num id="er-d" label="Days a year" inp={inp} set={set} k="days" />
          <Num id="er-c" label="Cooling plant COP" hint="VRF about 3.2, chilled water 4 to 5" inp={inp} set={set} k="cop" />
          <Num id="er-tf" label="Electricity tariff" hint="₹ per kWh" inp={inp} set={set} k="tariff" />
        </div>
      </Panel>
    </>
  );
}
function ErvSheet({ inp }) {
  const o = C.erv(inp);
  const T = Object.fromEntries(C.OA_SPACES.map(([k, l]) => [k, l]));
  const st = (x, w) => `${f1(x.t)} °C, ${f1(w * 1000)} g/kg, ${f0(C.rhOf(x.t, w) * 100)}% RH, ${f1(C.enthalpy(x.t, w))} kJ/kg`;
  return (
    <>
      <Basis>Outdoor air by ASHRAE 62.1 ventilation rate procedure: Vbz = Rp × Pz + Ra × Az, Voz = Vbz ÷ Ez (Ez {f2(o.ez)}). Psychrometric states at sea level. Recovery: supply = outdoor − ε × (outdoor − indoor) for temperature (sensible ε) and moisture (latent ε), scaled by the exhaust passing through the unit ({f0(o.ratio * 100)}% of outdoor air). Air density 1.15 kg/m³. Yearly figures at the average outdoor condition over {f0(o.hours)} operating hours, cooling plant COP {f1(o.cop)}, ₹{f1(o.tariff)} per kWh.</Basis>
      <table class="doc-lines"><thead><tr><th>Space</th><th>Type</th><th class="num">m²</th><th class="num">People</th><th class="num">Rp · Ra</th><th class="num">Outdoor air L/s</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}</td><td>{T[x.type]}</td><td class="num">{f0(x.A)}</td><td class="num">{f0(x.P)}{x.auto ? <div class="small">default</div> : null}</td><td class="num">{f1(x.rp)} · {f2(x.ra)}</td><td class="num"><b>{f0(x.vbz / o.ez)}</b></td></tr>)}</tbody>
        <tfoot><tr><td colSpan={5}>Total outdoor air</td><td class="num">{f0(o.vot)} L/s · {f0(o.m3h)} m³/h · {f0(o.cfm)} cfm</td></tr></tfoot></table>
      <KV rows={[["Outdoor design state", st(o.out, o.out.w)], ["Indoor state", st(o.ins, o.ins.w)],
        ["Fresh air load", `${f1(o.m)} kg/s × (${f1(o.out.h)} − ${f1(o.ins.h)}) kJ/kg = ${f1(o.load.total)} kW = ${f1(o.load.total / 3.517)} TR`],
        ["of which", `sensible ${f1(o.load.sens)} kW, latent (moisture) ${f1(o.load.lat)} kW (${f0(o.load.lat / o.load.total * 100 || 0)}%)`]]} />
      <Sec title="Energy recovery options">
        <table class="doc-lines"><thead><tr><th>Option</th><th>Air leaving the unit</th><th class="num">Recovered TR</th><th class="num">Load left TR</th><th class="num">Net kWh/yr saved</th><th class="num">₹/yr</th></tr></thead>
          <tbody>{["none", "hrv", "erv"].map(k => { const x = o.cmp[k]; return <tr class={cx(o.pick === x && "on")}><td>{x.name}{o.pick === x ? <div class="small">Chosen</div> : null}</td><td class="small">{st(x.sa, x.sa.w)}</td><td class="num">{f1(x.tr)}</td><td class="num">{f1(x.left / 3.517)}</td><td class="num">{f0(x.net)}</td><td class="num"><b>{f0(x.rupees)}</b></td></tr>; })}</tbody></table>
        <p class="small">Net saving is after the recovery unit's extra fan power ({f2(o.fanKw)} kW). In a humid climate the latent part is the larger share of the fresh air load, which an HRV cannot recover.</p>
      </Sec>
      {o.doas && <Sec title="DOAS cooling coil">
        <KV rows={[["Leaving air", `${f1(o.doas.tl)} °C, dew point ${f1(o.doas.dp)} °C, ${f1(o.doas.wl * 1000)} g/kg (${f0(o.doas.rh * 100)}% RH)`],
          ["Coil load after recovery", `${f1(o.doas.coil)} kW = ${f1(o.doas.tr)} TR`],
          ["Room moisture the dry air absorbs", `${f2(o.doas.roomLat)} kW of room latent load`],
          ["Room cooling the fresh air provides", `${f1(o.doas.roomSens)} kW sensible, so room units are smaller${o.doas.reheat === "none" ? "; deliver through diffusers that suit cold air" : ""}`],
          ["Reheat", o.doas.reheat === "heatpipe" ? "Heat pipe wrap-around: pre-cools before the coil and reheats after, no energy input" : o.doas.reheat === "condenser" ? "Condenser heat recovery reheat" : "None"]]} />
      </Sec>}
      <Result rows={[["Outdoor air", `${f0(o.vot)} L/s (${f0(o.m3h)} m³/h)`], ["Recovery", `${o.pick.name}: ${f1(o.pick.tr)} TR recovered at design, about ₹${f0(o.pick.rupees)} a year`],
        o.doas ? ["DOAS coil", `${f1(o.doas.tr)} TR, leaving at ${f1(o.doas.dp)} °C dew point`] : ["Dehumidification", "By the room units; check part-load humidity in the monsoon"],
        ["Filters", "Coarse or ePM10 pre-filter and ePM1 60% or better (ISO 16890) before the core and coil, with pressure monitoring"]]} />
    </>
  );
}

// ================================================================== sprinkler and hydrant hydraulics
const DNS = C.FIRE_PIPES.map(([d]) => [String(d), `${d} mm`]);
function HydraulicForm({ inp, set, setInp }) {
  const hz = C.SPR_HAZ[inp.hazard] || C.SPR_HAZ.OH1;
  return (
    <>
      <Panel title="Sprinklers" info={PANEL_INFO["HydraulicForm|Sprinklers"]}>
        <div class="fields">
          <Field label="Sprinkler system" id="hy-s"><Check id="hy-s" checked={inp.sprinklers !== false} onValue={v => set("sprinklers", v)}>Include sprinklers</Check></Field>
          {inp.sprinklers !== false && <>
            <Field label="Hazard class" id="hy-hz"><Select id="hy-hz" value={inp.hazard} onValue={v => set("hazard", v)} options={Object.entries(C.SPR_HAZ).map(([k, v]) => [k, v[0]])} /></Field>
            <Num id="hy-de" label="Design density" hint={`mm/min; blank for ${hz[1]}`} inp={inp} set={set} k="density" />
            <Num id="hy-da" label="Area of operation" hint={`m²; blank for ${hz[2]}`} inp={inp} set={set} k="design_area" />
            <Num id="hy-ha" label="Area per sprinkler" hint={`m²; blank for ${hz[3]}`} inp={inp} set={set} k="head_area" />
            <Num id="hy-k" label="K-factor" hint="L/min/bar½; 80 for 15 mm heads" inp={inp} set={set} k="k_factor" />
            <Num id="hy-pm" label="Minimum pressure at a head" hint={`bar; blank for ${hz[4]}`} inp={inp} set={set} k="p_min" />
            <Num id="hy-im" label="Hydraulic imbalance allowance" hint="%; heads nearer the pump flow more" inp={inp} set={set} k="imbalance_pct" />
            <Num id="hy-hs" label="Hose allowance" hint="L/min, if any" inp={inp} set={set} k="hose_lpm" />
          </>}
        </div>
      </Panel>
      <Panel title="Hydrants and risers" info={PANEL_INFO["HydraulicForm|Hydrants and risers"]}>
        <div class="fields">
          <Field label="Hydrant system" id="hy-h"><Check id="hy-h" checked={inp.hydrants !== false} onValue={v => set("hydrants", v)}>Include wet riser / hydrants</Check></Field>
          {inp.hydrants !== false && <>
            <Num id="hy-hf" label="Hydrant design flow" hint="L/min; from the NBCS fire requirements sheet" inp={inp} set={set} k="hyd_flow" />
            <Num id="hy-hr" label="Residual pressure at the remote outlet" hint="bar; 3.5 at the topmost landing valve" inp={inp} set={set} k="hyd_residual" />
          </>}
        </div>
      </Panel>
      <Panel title="Pipe runs" info={PANEL_INFO["HydraulicForm|Pipe runs"]} actions={<Button size="small" onClick={() => add(setInp, "rows", { name: "", system: "spr", flow: "", dn: 100, length: "", fittings: "", rise: "" })}>Add pipe</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Pipe" value={x.name} onValue={v => upd(setInp, "rows", i, "name", v)} placeholder="e.g. Cross main" />
            <Select aria-label="System" value={x.system || "spr"} onValue={v => upd(setInp, "rows", i, "system", v)} options={[["spr", "Sprinkler"], ["hyd", "Hydrant / riser"]]} />
            <Select aria-label="Pipe size" value={String(x.dn)} onValue={v => upd(setInp, "rows", i, "dn", v)} options={DNS} />
            <label class="calc-inl"><NI label="Flow, blank for the system flow" v={x.flow} on={v => upd(setInp, "rows", i, "flow", v)} /><span>L/min (blank: system)</span></label>
            <label class="calc-inl"><NI label="Length" v={x.length} on={v => upd(setInp, "rows", i, "length", v)} /><span>m</span></label>
            <label class="calc-inl"><NI label="Fittings, equivalent length" v={x.fittings} on={v => upd(setInp, "rows", i, "fittings", v)} /><span>m fittings</span></label>
            <label class="calc-inl"><NI label="Rise towards the outlet, negative if it falls" v={x.rise} on={v => upd(setInp, "rows", i, "rise", v)} /><span>m rise</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, "rows", i)} />}
          </div>))}</div>
        <p class="hint">List the hydraulically most remote path for each system, from the outlet back to the pump. Rise is the height gained going from the pump towards the outlet. Equivalent lengths: about 3 m per 100 mm elbow, 6 m per tee through the branch, 1 m per gate valve; 6 to 9 m for an alarm valve.</p>
      </Panel>
      <Panel title="Pumps" info={PANEL_INFO["HydraulicForm|Pumps"]}>
        <div class="fields">
          <Num id="hy-sl" label="Suction lift" hint="m; pump above lowest water level +, flooded suction −" inp={inp} set={set} k="suction_lift" />
          <Num id="hy-c" label="Hazen-Williams C" hint="120 steel, 140 new GI or HDPE" inp={inp} set={set} k="c_factor" />
          <Num id="hy-v" label="Velocity limit" hint="m/s; flag above this" inp={inp} set={set} k="vmax" />
          <Num id="hy-ef" label="Pump efficiency" hint="%" inp={inp} set={set} k="efficiency" />
          <Num id="hy-mg" label="Head margin" hint="%" inp={inp} set={set} k="margin_pct" />
          <Num id="hy-ts" label="Sprinkler duration" hint="min" inp={inp} set={set} k="spr_minutes" />
          <Num id="hy-th" label="Hydrant duration" hint="min" inp={inp} set={set} k="hyd_minutes" />
        </div>
      </Panel>
    </>
  );
}
function PumpBlock({ t, r }) {
  if (!r) return null;
  return (
    <Sec title={t}>
      <table class="doc-lines"><thead><tr><th>Pipe</th><th class="num">DN</th><th class="num">L/min</th><th class="num">m/s</th><th class="num">m/100 m</th><th class="num">Length + fittings m</th><th class="num">Friction m</th><th class="num">Rise m</th></tr></thead>
        <tbody>{r.rows.map(x => <tr><td>{x.name || "—"}{x.fast ? <div class="small neg">Velocity above the limit</div> : null}{x.err ? <div class="small neg">{x.err}</div> : null}</td><td class="num">{x.dn}</td><td class="num">{f0(x.lpm)}</td><td class="num">{x.v ? f2(x.v) : "—"}</td><td class="num">{x.loss100 ? f1(x.loss100) : "—"}</td><td class="num">{x.len ? f1(x.len) : "—"}</td><td class="num">{x.fric ? f2(x.fric) : "—"}</td><td class="num">{f1(x.rise || 0)}</td></tr>)}</tbody>
        <tfoot><tr><td colSpan={6}>Total</td><td class="num">{f2(r.fric)}</td><td class="num">{f1(r.rise)}</td></tr></tfoot></table>
    </Sec>
  );
}
function HydraulicSheet({ inp }) {
  const o = C.hydraulic(inp);
  return (
    <>
      <Basis>Sprinklers to IS 15105 (density, area of operation and coverage as BS EN 12845 that it follows): flow per head q = density × area per head; pressure at the most remote head p = (q ÷ K)², not below the hazard's minimum; design flow = heads in the area of operation × q, plus {f0(C.n(inp.imbalance_pct) || 15)}% for hydraulic imbalance and any hose allowance. Hydrants: design flow with {f1(C.n(inp.hyd_residual) || 3.5)} bar residual at the remote outlet. Friction by Hazen-Williams, C = {f0(o.C)}, steel fire mains IS 1239 heavy / IS 3589. Pump head = outlet pressure + friction + rise + suction lift, plus {f0(o.margin * 100)}% margin; power = ρgQH ÷ η (η {f0(o.eff * 100)}%). 1 bar = 10.2 m.</Basis>
      {o.spr && <KV rows={[["Sprinkler hazard", `${o.hz[0]}: ${f2(o.density)} mm/min over ${f0(o.area)} m², ${f1(o.perHead)} m² per head`],
        ["Heads operating", `${f0(o.area)} ÷ ${f1(o.perHead)} → ${o.spr.heads}`], ["Flow per head", `${f2(o.density)} × ${f1(o.perHead)} = ${f1(o.spr.q)} L/min`],
        ["Pressure at the remote head", `(${f1(o.spr.q)} ÷ ${f0(o.K)})² = ${f2((o.spr.q / o.K) ** 2)} bar → ${f2(o.spr.pHead)} bar used`],
        ["Sprinkler design flow", `${f0(o.spr.flow)} L/min`]]} />}
      <PumpBlock t="Sprinkler: remote path" r={o.rs} />
      <PumpBlock t="Hydrant / riser: remote path" r={o.rh} />
      <Result rows={[
        o.rs ? ["Sprinkler pump", `${f0(o.rs.ratedFlow)} L/min at ${f0(o.rs.design)} m (${f1(o.rs.bar)} bar); ${f1(o.rs.kw)} kW shaft → ${o.rs.motor} kW motor`] : null,
        o.rh ? ["Main hydrant pump", `${f0(o.rh.ratedFlow)} L/min at ${f0(o.rh.design)} m (${f1(o.rh.bar)} bar); ${f1(o.rh.kw)} kW shaft → ${o.rh.motor} kW motor`] : null,
        ["Standby", "Diesel pump of the same duty as the largest main pump"],
        ["Jockey pump", `${f0(o.jockey.flow)} L/min at ${f0(o.jockey.head)} m → ${o.jockey.motor} kW`],
        ["Fire water", `${o.spr ? `${f0(o.spr.flow)} × ${f0(o.tSpr)} min` : ""}${o.spr && o.hyd ? " + " : ""}${o.hyd ? `${f0(o.hyd.flow)} × ${f0(o.tHyd)} min` : ""} = ${f0(o.water)} L; check against the NBCS table, which governs`],
        o.fast ? ["Check", `Some pipes run above ${f1(o.vmax)} m/s: increase their size`] : null]} />
    </>
  );
}

// ================================================================== lightning protection risk
function LightningForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Structure" info={PANEL_INFO["LightningForm|Structure"]}>
        <div class="fields">
          <Num id="lp-l" label="Length" hint="m" inp={inp} set={set} k="length" />
          <Num id="lp-w" label="Width" hint="m" inp={inp} set={set} k="width" />
          <Num id="lp-h" label="Height" hint="m, to the roof or highest point" inp={inp} set={set} k="height" />
          <Num id="lp-td" label="Thunderstorm days a year" hint="IMD data for the district" inp={inp} set={set} k="td" />
          <Num id="lp-ng" label="Flash density Ng" hint="flashes/km²/yr; blank for 0.1 × days" inp={inp} set={set} k="ng" />
          <Field label="Surroundings" id="lp-cd"><Select id="lp-cd" value={inp.cd} onValue={v => set("cd", v)} options={C.LP_CD} /></Field>
        </div>
      </Panel>
      <Panel title="Use and fire" info={PANEL_INFO["LightningForm|Use and fire"]}>
        <div class="fields">
          <Field label="Type of building" id="lp-u"><Select id="lp-u" value={inp.use} onValue={v => set("use", v)} options={Object.entries(C.LP_USE).map(([k, v]) => [k, v[0]])} /></Field>
          <Field label="Ground and floor surface" id="lp-rt"><Select id="lp-rt" value={inp.rt} onValue={v => set("rt", v)} options={C.LP_RT} /></Field>
          <Field label="Fire risk" id="lp-rf"><Select id="lp-rf" value={inp.rf} onValue={v => set("rf", v)} options={C.LP_RF} /></Field>
          <Field label="Fire protection" id="lp-rp"><Select id="lp-rp" value={inp.rp} onValue={v => set("rp", v)} options={C.LP_RP} /></Field>
          <Field label="Special hazard" id="lp-hz"><Select id="lp-hz" value={inp.hz} onValue={v => set("hz", v)} options={C.LP_HZ} /></Field>
          <Field label="Touch and step protection" id="lp-pta"><Select id="lp-pta" value={inp.pta} onValue={v => set("pta", v)} options={[["1", "None"], ["0.1", "Warning notices"], ["0.01", "Insulation of exposed down conductors"]]} /></Field>
        </div>
      </Panel>
      <Panel title="Incoming lines" info={PANEL_INFO["LightningForm|Incoming lines"]} actions={<Button size="small" onClick={() => add(setInp, "lines", { name: "", length: 1000, install: "buried", ce: "0.5", tx: false })}>Add line</Button>}>
        <div class="calc-rows">{(inp.lines || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Line" value={x.name} onValue={v => upd(setInp, "lines", i, "name", v)} placeholder="e.g. LT power cable" />
            <label class="calc-inl"><NI label="Length of line" v={x.length} on={v => upd(setInp, "lines", i, "length", v)} /><span>m (1,000 if unknown)</span></label>
            <Select aria-label="Installation" value={x.install} onValue={v => upd(setInp, "lines", i, "install", v)} options={[["buried", "Buried"], ["aerial", "Overhead"]]} />
            <Select aria-label="Environment" value={x.ce} onValue={v => upd(setInp, "lines", i, "ce", v)} options={C.LP_CE} />
            <label class="calc-inl"><input type="checkbox" checked={!!x.tx} onChange={e => upd(setInp, "lines", i, "tx", e.currentTarget.checked)} /><span>HV line with a transformer at the building</span></label>
            <RowDel onClick={() => del(setInp, "lines", i)} />
          </div>))}</div>
      </Panel>
    </>
  );
}
function LightningSheet({ inp }) {
  const o = C.lightning(inp);
  const sp = o.need.sphere ? o.need : C.LPL[1];
  return (
    <>
      <Basis>IS/IEC 62305-2: risk of loss of human life R1 for one zone covering the whole structure, people present all the time. Ng = 0.1 × thunderstorm days where not given. Collection area AD = L × W + 6H(L + W) + 9πH². ND = Ng × AD × CD × 10⁻⁶; for each line NL = Ng × 40 LL × CI × CE × CT × 10⁻⁶. R1 = RA + RB + RU + RV; LT = 10⁻², LF = {f2(o.LF)}. Tolerable risk RT = 10⁻⁵. Risks from explosion, hospitals with life support (RC, RM, RW, RZ) and losses L2 to L4 are not included: assess them separately where they apply.</Basis>
      <KV rows={[["Flash density Ng", `${f1(o.Ng)} flashes/km²/yr`], ["Collection area AD", `${f0(o.AD)} m²`], ["Dangerous events on the structure ND", `${f0(o.Ng)} × ${f0(o.AD)} × ${o.CD} × 10⁻⁶ = ${o.ND >= 0.001 ? o.ND.toFixed(4) : sci(o.ND)} /yr`],
        ...o.lines.map(x => [`Flashes to ${x.name || "line"} NL`, `${x.NL.toFixed(4)} /yr`]),
        ["Loss values", `LA = LU = rt × LT = ${sci(o.LA)}; LB = LV = rp × rf × hz × LF = ${sci(o.LB)}`]]} />
      <Sec title="Risk of loss of life by protection level">
        <table class="doc-lines"><thead><tr><th>Protection</th><th class="num">RA</th><th class="num">RB</th><th class="num">RU</th><th class="num">RV</th><th class="num">R1</th><th class="c">≤ 10⁻⁵</th></tr></thead>
          <tbody>{o.levels.map(x => <tr class={cx(x === o.need && "on")}><td>{x.name}{x.k !== "none" ? <div class="small">with matching SPDs</div> : null}</td><td class="num">{sci(x.RA)}</td><td class="num">{sci(x.RB)}</td><td class="num">{sci(x.RU)}</td><td class="num">{sci(x.RV)}</td><td class="num"><b>{sci(x.R1)}</b></td><td class="c">{x.ok ? "Yes" : "No"}</td></tr>)}</tbody></table>
      </Sec>
      <Result rows={o.tolerable
        ? [["Assessment", `R1 = ${sci(o.none.R1)} without protection: within 10⁻⁵, so an LPS is not required for loss of life`], ["Still advised", "Surge protection at the main incomer and on incoming telecom lines to protect equipment"]]
        : [["Assessment", `R1 = ${sci(o.none.R1)} without protection: above 10⁻⁵, so protection is required`],
          ["Protection needed", `${o.need.name} lightning protection system with coordinated surge protection${o.need.ok ? "" : " (still above 10⁻⁵: reduce the risk further, e.g. touch and step measures or fire protection)"}`],
          ["Air termination", `Rolling sphere radius ${sp.sphere} m, or a roof mesh of ${sp.mesh} m, with air rods on parapets, corners and roof equipment`],
          ["Down conductors", `At least ${o.lps?.downs ?? 2}, spaced not more than ${sp.down} m apart around the ${f0(o.lps?.perim || 0)} m perimeter, by the shortest route, test joint at 1 m`],
          ["Earthing", `Each down conductor to an earth electrode (type A, at least 5 m for class III and IV) or a ring earth electrode (type B), bonded to the main earth; total about 10 Ω`],
          ["Surge protection", "Type 1 SPD at the main incomer (lightning current), type 2 at distribution boards, and SPDs on telecom and data lines"],
          ["Materials", "Copper or aluminium tape, or GI to IS/IEC 62305-3 minimum sizes: 50 mm² round or tape for conductors in Goa's salt air, copper or hot-dip galvanised"]]} />
    </>
  );
}

// ================================================================== rooftop solar PV
function SolarForm({ inp, set }) {
  return (
    <>
      <Panel title="Roof and modules" info={PANEL_INFO["SolarForm|Roof and modules"]}>
        <div class="fields">
          <Num id="so-ra" label="Roof area" hint="m², shade-free" inp={inp} set={set} k="roof_area" />
          <Num id="so-up" label="Usable share" hint="% after tanks, lift room, walkways and setbacks" inp={inp} set={set} k="usable_pct" />
          <Num id="so-wp" label="Module rating" hint="Wp" inp={inp} set={set} k="module_wp" />
          <Num id="so-ma" label="Module area" hint="m²" inp={inp} set={set} k="module_area" />
          <Num id="so-sp" label="Spacing factor" hint="1.2 to 1.5 for tilted rows and walkways" inp={inp} set={set} k="spacing" />
          <Num id="so-y" label="Yearly yield" hint="kWh per kWp; Goa about 1,350 to 1,450" inp={inp} set={set} k="yield" />
        </div>
      </Panel>
      <Panel title="Size limits and money" info={PANEL_INFO["SolarForm|Size limits and money"]}>
        <div class="fields">
          <Num id="so-ak" label="Yearly consumption" hint="kWh; from the bills, blank for no limit" inp={inp} set={set} k="annual_kwh" />
          <Num id="so-of" label="Share to cover" hint="%" inp={inp} set={set} k="offset_pct" />
          <Num id="so-sk" label="Sanctioned load" hint="kW; net metering is usually up to this" inp={inp} set={set} k="sanctioned_kw" />
          <Num id="so-dc" label="DC to AC ratio" hint="1.1 to 1.25" inp={inp} set={set} k="dc_ac" />
          <Num id="so-t" label="Tariff saved" hint="₹ per kWh" inp={inp} set={set} k="tariff" />
          <Num id="so-c" label="Installed cost" hint="₹ per kWp" inp={inp} set={set} k="cost_kwp" />
          <Num id="so-s" label="Subsidy" hint="₹, if any (e.g. PM Surya Ghar for homes)" inp={inp} set={set} k="subsidy" />
          <Num id="so-co" label="Grid emission factor" hint="kg CO₂ per kWh" inp={inp} set={set} k="co2" />
        </div>
      </Panel>
    </>
  );
}
function SolarSheet({ inp }) {
  const o = C.solar(inp);
  const why = { roof: "roof area", use: "yearly consumption", sanction: "sanctioned load" }[o.governs];
  return (
    <>
      <Basis>Plant size is the smallest of: what the usable roof holds ({f0(o.roof)} m² ÷ ({f2(o.ma)} m² × {f2(o.sf)}) per module), what covers the chosen share of consumption at {f0(o.yieldK)} kWh/kWp a year, and the sanctioned load. Inverter at a DC to AC ratio of about {f2(o.ratio)}. Yield is a typical figure for Goa; confirm with PVGIS or PVWatts for the site, tilt and shading.</Basis>
      <KV rows={[["By roof", `${f1(o.byRoof)} kWp`], ["By consumption", isFinite(o.byUse) ? `${f1(o.byUse)} kWp` : "No limit entered"], ["By sanctioned load", isFinite(o.bySanction) ? `${f1(o.bySanction)} kWp` : "No limit entered"]]} />
      <Result rows={[["Plant", `${o.modules} × ${f0(o.wp)} Wp = ${f2(o.kwp)} kWp (limited by ${why})`], ["Inverter", `${o.inverter} kW AC${o.kwp > 0 ? ` (${f2(o.kwp / o.inverter)} DC/AC)` : ""}`],
        ["Roof used", `about ${f0(o.area)} m²`], ["Generation", `${f0(o.gen)} kWh a year, about ${f0(o.daily)} kWh a day on average`],
        ["Savings", `₹${f0(o.savings)} a year; cost ₹${f0(o.cost)}${o.subsidy ? ` less ₹${f0(o.subsidy)} subsidy` : ""}; simple payback ${f1(o.payback)} years`],
        ["Carbon", `about ${f1(o.co2)} tonnes of CO₂ avoided a year`],
        ["Roof load", `about ${f0(o.weight / Math.max(1, o.area))} kg/m² with mounting: confirm with the structural engineer; anchor for Goa's wind`],
        ["Coast", "Salt-mist rated modules (IEC 61701), aluminium or hot-dip galvanised structures with stainless fasteners, and DC cables to IEC 62930"]]} />
    </>
  );
}

// ================================================================== DG set
function DgForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Loads on the DG" info={PANEL_INFO["DgForm|Loads on the DG"]} actions={<Button size="small" onClick={() => add(setInp, "rows", { name: "", kw: "", qty: 1, pf: "", start: "none" })}>Add load</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Load" value={x.name} onValue={v => upd(setInp, "rows", i, "name", v)} placeholder="e.g. Lift" />
            <label class="calc-inl"><NI label="Number" v={x.qty} on={v => upd(setInp, "rows", i, "qty", v)} /><span>×</span></label>
            <label class="calc-inl"><NI label="kW each" v={x.kw} on={v => upd(setInp, "rows", i, "kw", v)} /><span>kW each</span></label>
            <label class="calc-inl"><NI label="Power factor, blank for 0.8 motors or 0.9 others" v={x.pf} on={v => upd(setInp, "rows", i, "pf", v)} /><span>pf</span></label>
            <Select aria-label="Starting" value={x.start} onValue={v => upd(setInp, "rows", i, "start", v)} options={Object.entries(C.STARTS).map(([k, v]) => [k, v[0]])} />
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, "rows", i)} />}
          </div>))}</div>
        <p class="hint">Enter only the loads the DG must carry. The electrical load sheet's DG figure is a quick check; this sheet adds motor starting.</p>
      </Panel>
      <Panel title="Rating and site" info={PANEL_INFO["DgForm|Rating and site"]}>
        <div class="fields">
          <Num id="dg-l" label="Running load limit" hint="% of rating; 80 usual" inp={inp} set={set} k="loading" />
          <Num id="dg-t" label="Starting capability" hint="× rating for about 15–20% voltage dip; 2 typical, check maker" inp={inp} set={set} k="transient" />
          <Num id="dg-f" label="Fuel use" hint="L per kWh; 0.25 to 0.3" inp={inp} set={set} k="sfc" />
          <Num id="dg-h" label="Day tank for" hint="hours" inp={inp} set={set} k="hours" />
          <Num id="dg-b" label="Building height near the DG" hint="m, for the stack" inp={inp} set={set} k="bldg_height" />
        </div>
      </Panel>
    </>
  );
}
function DgSheet({ inp }) {
  const o = C.dg(inp);
  const S = Object.fromEntries(Object.entries(C.STARTS).map(([k, v]) => [k, v[0]]));
  return (
    <>
      <Basis>Running kVA = kW ÷ pf. The set must carry the running load within {f0(o.loading * 100)}% of its rating, and accept the largest motor starting with everything else running, taking the set's short-time capability as {f1(o.trans)} × rating (about 15 to 20% voltage dip; confirm with the maker's transient data). Starting kVA ≈ running kVA × 6 direct on line, 2.5 star-delta, 3 soft starter, 1.5 drive. Stack height to CPCB: H = h + 0.2 √kVA.</Basis>
      <table class="doc-lines"><thead><tr><th>Load</th><th class="num">kW</th><th class="num">pf</th><th class="num">Running kVA</th><th>Starting</th><th class="num">Starting kVA</th></tr></thead>
        <tbody>{o.rows.map(x => <tr><td>{x.name || "—"}{x.q > 1 ? <div class="small">{x.q} × {f1(x.kwEach)} kW</div> : null}</td><td class="num">{f1(x.kw)}</td><td class="num">{f2(x.pf)}</td><td class="num">{f1(x.kva)}</td><td>{S[x.start] || "—"}</td><td class="num">{x.startKva ? f1(x.startKva) : "—"}</td></tr>)}</tbody>
        <tfoot><tr><td>Total</td><td class="num">{f1(o.kw)}</td><td /><td class="num">{f1(o.kva)}</td><td colSpan={2} /></tr></tfoot></table>
      <KV rows={[["By running load", `${f1(o.kva)} ÷ ${f2(o.loading)} = ${f1(o.byRun)} kVA`], o.big ? ["By motor starting", `${f1(o.step)} kVA with ${o.big.name || "the largest motor"} starting, ÷ ${f1(o.trans)} = ${f1(o.byStart)} kVA`] : null]} />
      <Result rows={[["DG set", o.set ? `${o.set} kVA, 415 V, 0.8 pf (governed by ${o.governs === "start" ? "motor starting" : "running load"})` : "Above 2,000 kVA: sets in parallel"],
        ["Breaker", `about ${f0(o.amps)} A full load: ${o.amps > 100 ? "MCCB" : "MCB/MCCB"} with earth fault protection, and a 4-pole changeover (AMF panel)`],
        ["Fuel", `about ${f1(o.fuelLh)} L/h at the running load; day tank ${f0(o.tank)} L for ${f0(o.hours)} h`],
        ["Stack", `at least ${f1(o.stack)} m above ground (CPCB: building height + 0.2√kVA)`],
        ["Emissions and noise", "CPCB IV+ compliant set in an acoustic enclosure (75 dB(A) at 1 m); install with anti-vibration mounts and a drip tray"],
        ["Earthing", "Two pits for the neutral and two for the body, separate from each other"]]} />
    </>
  );
}

// ================================================================== sewage treatment plant
function StpForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Sewage flow" info={PANEL_INFO["StpForm|Sewage flow"]} actions={<Button size="small" onClick={() => add(setInp, "rows", { use: "res", label: C.USE.res.label, count: "", lpcd: 135 })}>Add row</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Select aria-label="Use" value={x.use} onValue={v => setInp(o => ({ ...o, rows: o.rows.map((y, j) => (j === i ? { ...y, use: v, label: C.USE[v].label, lpcd: C.USE[v].lpcd || y.lpcd } : y)) }))} options={C.USES.map(([k, l]) => [k, l])} />
            <Input aria-label="Description" value={x.label} onValue={v => upd(setInp, "rows", i, "label", v)} />
            <label class="calc-inl"><NI label="Number" v={x.count} on={v => upd(setInp, "rows", i, "count", v)} /><span>{(C.USE[x.use] || C.USE.res).per}s</span></label>
            <label class="calc-inl"><NI label="Litres per day each" v={x.lpcd} on={v => upd(setInp, "rows", i, "lpcd", v)} /><span>L/day each</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, "rows", i)} />}
          </div>))}</div>
        <div class="fields">
          <Num id="st-x" label="Other water" hint="L/day" inp={inp} set={set} k="extra_lpd" />
          <Num id="st-sp" label="Sewage as share of water" hint="%; 80 usual" inp={inp} set={set} k="sewage_pct" />
          <Num id="st-pk" label="Peak factor" hint="3 for small schemes (CPHEEO)" inp={inp} set={set} k="peak" />
        </div>
      </Panel>
      <Panel title="Quality and process" info={PANEL_INFO["StpForm|Quality and process"]}>
        <div class="fields">
          <Num id="st-bi" label="Raw BOD" hint="mg/L; 250 to 300 domestic" inp={inp} set={set} k="bod_in" />
          <Num id="st-bo" label="Treated BOD" hint="mg/L; per the Goa SPCB consent" inp={inp} set={set} k="bod_out" />
          <Num id="st-eq" label="Equalisation" hint="hours of daily flow" inp={inp} set={set} k="eq_hours" />
          <Num id="st-sa" label="Media loading" hint="g BOD per m² of media a day; 4 to 8" inp={inp} set={set} k="salr" />
          <Num id="st-ss" label="Media surface" hint="m² per m³ of media" inp={inp} set={set} k="media_ssa" />
          <Num id="st-fi" label="Media fill" hint="% of reactor volume" inp={inp} set={set} k="fill_pct" />
          <Num id="st-o2" label="Oxygen" hint="kg O₂ per kg BOD; 2 with nitrification" inp={inp} set={set} k="o2_per_bod" />
          <Num id="st-se" label="Transfer efficiency" hint="% fine bubble at 4 m, about 15" inp={inp} set={set} k="sote" />
          <Num id="st-d" label="Water depth" hint="m" inp={inp} set={set} k="depth" />
          <Num id="st-so" label="Settler loading" hint="m³/m²·h at peak; tube settler 1 to 1.5" inp={inp} set={set} k="sor" />
          <Num id="st-ct" label="Chlorine contact" hint="minutes" inp={inp} set={set} k="cct_min" />
          <Num id="st-td" label="Treated water storage" hint="days" inp={inp} set={set} k="treated_days" />
        </div>
      </Panel>
      <Panel title="Reuse" info={PANEL_INFO["StpForm|Reuse"]}>
        <div class="fields">
          <Num id="st-fp" label="People using flushing water" inp={inp} set={set} k="flush_people" />
          <Num id="st-fl" label="Flushing water" hint="L per person a day" inp={inp} set={set} k="flush_lpcd" />
          <Num id="st-g" label="Garden area" hint="m²" inp={inp} set={set} k="garden_m2" />
          <Num id="st-gl" label="Garden watering" hint="L per m² a day" inp={inp} set={set} k="garden_lpm2" />
        </div>
      </Panel>
    </>
  );
}
function StpSheet({ inp }) {
  const o = C.stp(inp);
  return (
    <>
      <Basis>Sewage = {f0(C.n(inp.sewage_pct) || 80)}% of the water supplied, peak factor {f1(o.peak)}. Moving bed biofilm reactor (MBBR): media area = BOD removed ÷ surface loading; reactor = media ÷ fill. Air = oxygen ÷ (0.232 × 1.2 kg/m³ × transfer efficiency), plus coarse-bubble mixing of the equalisation tank. Tube settler sized on peak flow. Raw and treated quality as entered; confirm discharge standards with the Goa State Pollution Control Board consent and CPCB norms.</Basis>
      <KV rows={[["Water", `${f0(o.water)} L/day`], ["Sewage", `${f1(o.Q)} m³/day → ${o.plant} KLD plant`], ["Flow", `${f2(o.qh)} m³/h average, ${f2(o.qpk)} m³/h peak`],
        ["BOD removed", `${o.plant} × (${f0(o.bodIn)} − ${f0(o.bodOut)}) ÷ 1000 = ${f2(o.load)} kg/day`]]} />
      <Sec title="Units">
        <table class="doc-lines"><thead><tr><th>Unit</th><th>Basis</th><th class="num">Size</th></tr></thead><tbody>
          <tr><td>Bar screen and oil and grease trap</td><td>Peak flow</td><td class="num">{f2(o.qpk)} m³/h</td></tr>
          <tr><td>Equalisation tank</td><td>{f0(C.n(inp.eq_hours) || 8)} h of daily flow</td><td class="num">{f1(o.eq)} m³</td></tr>
          <tr><td>MBBR reactor</td><td>{f0(o.mediaArea)} m² media at {f1(o.salr)} g/m²·d = {f2(o.media)} m³ media at {f0(o.fill * 100)}% fill</td><td class="num">{f1(o.reactor)} m³</td></tr>
          <tr><td>Air</td><td>{f1(o.o2)} kg O₂/day; process {f0(o.procAir)} + mixing {f0(o.eqAir)} m³/h</td><td class="num">{f0(o.airM3h)} m³/h</td></tr>
          <tr><td>Blowers</td><td>1 working + 1 standby, {f1(o.depth)} m water depth</td><td class="num">{o.blower} kW each</td></tr>
          <tr><td>Tube settler</td><td>{f2(o.qpk)} m³/h ÷ {f1(C.n(inp.sor) || 1)} m/h</td><td class="num">{f1(o.settler)} m²</td></tr>
          <tr><td>Chlorine contact tank</td><td>{f0(C.n(inp.cct_min) || 30)} minutes</td><td class="num">{f2(o.cct)} m³</td></tr>
          <tr><td>Pressure sand and activated carbon filters</td><td>Treated flow over 20 h</td><td class="num">{f2(o.plant / 20)} m³/h</td></tr>
          <tr><td>Sludge holding</td><td>{f1(o.sludgeKg)} kg/day at 2% solids, {f0(C.n(inp.sludge_days) || 7)} days</td><td class="num">{f1(o.holding)} m³</td></tr>
          <tr><td>Treated water tank</td><td>{f1(C.n(inp.treated_days) || 1)} day</td><td class="num">{f1(o.treated)} m³</td></tr>
        </tbody></table>
      </Sec>
      <Result rows={[["STP", `${o.plant} KLD MBBR, treated BOD ≤ ${f0(o.bodOut)} mg/L`], ["Tank volume", `about ${f0(o.vol)} m³; plan area about ${f0(o.footprint)} m² at 3.5 m depth with the plant room`],
        ["Reuse", `${f1(o.flush)} m³/day flushing + ${f1(o.garden)} m³/day gardening = ${f1(o.reuse)} m³/day of ${o.plant} m³ treated${o.reuse > o.plant ? ": more than the plant produces, top up from the supply" : `: ${f1(o.plant - o.reuse)} m³/day spare`}`],
        ["Notes", "Dual plumbing for flushing; odour control and ventilation of the STP room; access for desludging; online flow meter as the consent requires"]]} />
    </>
  );
}

// ================================================================== rainwater harvesting
function RwhForm({ inp, set, setInp }) {
  return (
    <>
      <Panel title="Catchments" info={PANEL_INFO["RwhForm|Catchments"]} actions={<Button size="small" onClick={() => add(setInp, "rows", { name: "", type: "roof", area: "", c: "" })}>Add area</Button>}>
        <div class="calc-rows">{(inp.rows || []).map((x, i) => (
          <div class="calc-row">
            <Input aria-label="Area" value={x.name} onValue={v => upd(setInp, "rows", i, "name", v)} placeholder="e.g. Main roof" />
            <Select aria-label="Surface" value={x.type} onValue={v => upd(setInp, "rows", i, "type", v)} options={Object.entries(C.SURFACES).map(([k, v]) => [k, v[0]])} />
            <label class="calc-inl"><NI label="Area" v={x.area} on={v => upd(setInp, "rows", i, "area", v)} /><span>m²</span></label>
            <label class="calc-inl"><NI label={`Run-off coefficient, blank for ${(C.SURFACES[x.type] || C.SURFACES.roof)[1]}`} v={x.c} on={v => upd(setInp, "rows", i, "c", v)} /><span>run-off (blank {(C.SURFACES[x.type] || C.SURFACES.roof)[1]})</span></label>
            {inp.rows.length > 1 && <RowDel onClick={() => del(setInp, "rows", i)} />}
          </div>))}</div>
      </Panel>
      <Panel title="Rainfall and downpipes" info={PANEL_INFO["RwhForm|Rainfall and downpipes"]}>
        <div class="fields">
          <Num id="rw-i" label="Design intensity" hint="mm/h; check IMD data, Goa 75 to 100+" inp={inp} set={set} k="intensity" />
          <Num id="rw-a" label="Yearly rainfall" hint="mm; Goa about 2,900 to 3,200" inp={inp} set={set} k="annual_mm" />
          <Num id="rw-d" label="Downpipe size" hint="mm" inp={inp} set={set} k="dp_dia" />
          <Num id="rw-f" label="Downpipe filling" hint="0.2 conservative, 0.33 maximum" inp={inp} set={set} k="fill" />
        </div>
      </Panel>
      <Panel title="Storage and recharge" info={PANEL_INFO["RwhForm|Storage and recharge"]}>
        <div class="fields">
          <Num id="rw-ff" label="First flush" hint="mm diverted" inp={inp} set={set} k="first_flush" />
          <Num id="rw-s" label="Store the roof run-off of" hint="mm of rain" inp={inp} set={set} k="store_mm" />
          <Num id="rw-r" label="Recharge the run-off of" hint="mm of rain, all areas" inp={inp} set={set} k="recharge_mm" />
          <Num id="rw-pd" label="Recharge pit diameter" hint="m" inp={inp} set={set} k="pit_dia" />
          <Num id="rw-ph" label="Recharge pit depth" hint="m" inp={inp} set={set} k="pit_depth" />
          <Num id="rw-v" label="Voids in the filling" hint="%; gravel and pebbles about 40" inp={inp} set={set} k="voids" />
          <Num id="rw-p" label="Soil percolation" hint="mm/h in one hour; 0 to count storage only" inp={inp} set={set} k="perc" />
          <Num id="rw-e" label="Collection efficiency" hint="% over a year" inp={inp} set={set} k="eff_pct" />
        </div>
      </Panel>
    </>
  );
}
function RwhSheet({ inp }) {
  const o = C.rwh(inp);
  const S = Object.fromEntries(Object.entries(C.SURFACES).map(([k, v]) => [k, v[0]]));
  return (
    <>
      <Basis>Peak run-off Q = C × i × A ÷ 3,600 (L/s, i in mm/h). Vertical downpipe capacity by the Wyly-Eaton equation (BS EN 12056-3), filling {f2(o.f)}: {f1(o.cap)} L/s for {f0(o.dp)} mm. Storage holds the roof run-off of the chosen rainfall less the first flush; recharge pits take the run-off of the recharge rainfall from all areas, less what the tank holds. Yearly harvest at {f0(C.n(inp.eff_pct) || 80)}% collection efficiency. Confirm requirements with the planning authority's rainwater harvesting rules.</Basis>
      <table class="doc-lines"><thead><tr><th>Area</th><th>Surface</th><th class="num">m²</th><th class="num">C</th><th class="num">C × A</th><th class="num">Peak L/s</th><th class="num">Downpipes</th></tr></thead>
        <tbody>{o.rows.map(x => { const p = o.pipes.find(y => y === x || (y.name === x.name && y.area === x.area)); return <tr><td>{x.name || "—"}</td><td>{S[x.type]}</td><td class="num">{f0(x.A)}</td><td class="num">{f2(x.c)}</td><td class="num">{f0(x.ca)}</td><td class="num">{f1(x.ca * o.I / 3600)}</td><td class="num">{p ? `${p.n} × ${f0(o.dp)} mm` : "—"}</td></tr>; })}</tbody>
        <tfoot><tr><td colSpan={4}>Total</td><td class="num">{f0(o.CA)}</td><td class="num">{f1(o.peak)}</td><td /></tr></tfoot></table>
      <Result rows={[["Storage tank", `(${f0(C.n(inp.store_mm) || 25)} − ${f0(o.ff)}) mm × ${f0(o.roofCA)} m² = ${f0(o.store)} L → ${f0(o.tank)} L, with first-flush diverter and filter`],
        ["Recharge", `${f0(o.rech)} L → ${o.pits} pit${o.pits === 1 ? "" : "s"} of ${f1(C.n(inp.pit_dia) || 1.5)} m dia × ${f1(C.n(inp.pit_depth) || 3)} m (${f0(o.pitVol)} L each), filled with graded gravel and pebbles, with a silt chamber`],
        ["Drain to recharge", `Peak ${f1(o.peak)} L/s from all areas`],
        ["Yearly harvest", `about ${f0(o.annual)} kL a year`],
        ["Notes", "Keep recharge pits at least 6 m from foundations and away from septic tanks and soak pits; no recharge where the water table is high"]]} />
    </>
  );
}

export const FORMS2 = { erv: ErvForm, hydraulic: HydraulicForm, lightning: LightningForm, solar: SolarForm, dg: DgForm, stp: StpForm, rwh: RwhForm };
export const SHEETS2 = { erv: ErvSheet, hydraulic: HydraulicSheet, lightning: LightningSheet, solar: SolarSheet, dg: DgSheet, stp: StpSheet, rwh: RwhSheet };

/** references for the sheets: [what, source, ok | std | design] */
export function refs2(kind) {
  if (kind === "erv") return [["Outdoor air rates", "ASHRAE 62.1 Table 6-1 (Rp, Ra, default occupancy)", "std"], ["Zone air distribution effectiveness", "ASHRAE 62.1 Table 6-4", "std"], ["Psychrometrics", "ASHRAE Fundamentals, sea level", "ok"], ["Recovery effectiveness", "Manufacturer's AHRI 1060 / EN 308 rated data", "design"], ["Filters", "ISO 16890; ASHRAE Position Document on Filtration and Air Cleaning", "std"], ["Average outdoor condition, COP, tariff", "Engineer's input", "design"]];
  if (kind === "hydraulic") return [["Densities, areas, coverage, minimum pressures", "IS 15105; values as BS EN 12845", "std"], ["Hydrant flow and residual pressure", "NBCS 2026 Part F / NBC 2016 Part 4; IS 3844", "std"], ["Friction", "Hazen-Williams, C = 120 steel", "std"], ["Imbalance allowance, margin", "Engineer's allowance; replace with a full node-by-node hydraulic calculation for the final design", "design"]];
  if (kind === "lightning") return [["Risk method and factors", "IS/IEC 62305-2:2010 Annexes A, B and C", "std"], ["Tolerable risk 10⁻⁵", "IS/IEC 62305-2 Table 4", "ok"], ["Rolling sphere, mesh, down conductor spacing", "IS/IEC 62305-3 Tables 2 and 4", "ok"], ["Thunderstorm days", "IMD data for the district", "design"]];
  if (kind === "solar") return [["Yield", "PVGIS / NREL PVWatts for the site", "design"], ["Net metering limits", "JERC (Goa and UTs) net metering regulations and the utility", "std"], ["Modules and cables", "IEC 61215, IEC 61730, IEC 61701 salt mist, IEC 62930", "std"], ["Emission factor", "CEA CO₂ baseline database", "std"]];
  if (kind === "dg") return [["Stack height", "CPCB: H = h + 0.2 √kVA", "ok"], ["Emission and noise", "CPCB IV+ norms for gensets up to 800 kW; acoustic enclosure", "std"], ["Starting multipliers, transient capability", "Typical values; confirm with the maker's data", "design"], ["Installation", "IS 10118, CEA Safety Regulations", "std"]];
  if (kind === "stp") return [["Sewage flow, peak factor", "CPHEEO Manual on Sewerage and Sewage Treatment (2013)", "std"], ["Discharge standards", "Goa SPCB consent conditions; CPCB / MoEF STP norms", "std"], ["MBBR loading, oxygen, transfer efficiency", "Design practice; confirm with the process supplier", "design"]];
  if (kind === "rwh") return [["Run-off coefficients", "CPWD / CGWB rainwater harvesting manuals", "std"], ["Downpipe capacity", "BS EN 12056-3, Wyly-Eaton", "std"], ["Intensity, rainfall", "IMD data for the site", "design"], ["Storage and recharge requirement", "Planning authority and building bye-laws", "design"]];
  return [];
}

// ------------------------------------------------------------------ help texts
Object.assign(PANEL_INFO, {
  "ErvForm|Spaces": "Each space that gets fresh air. The type sets the ASHRAE 62.1 people and area rates and a default number of people; enter your own where you know them.",
  "ErvForm|Design conditions": "The humid design day sizes the fresh air load. In Goa the wet bulb, not the dry bulb, drives the load: most of it is moisture.",
  "ErvForm|Energy recovery": "How much heat and moisture the recovery core or wheel moves from the outdoor air to the exhaust. Use the maker's rated effectiveness at your airflow.",
  "ErvForm|DOAS": "A dedicated outdoor air system cools and dries the fresh air to a low dew point, so the room units only handle temperature.",
  "ErvForm|Running cost": "Average conditions over the hours the building runs, and what a unit of cooling costs, for the yearly saving.",
  "HydraulicForm|Sprinklers": "Hazard class and the design values that follow from it. Leave the values blank to use the class defaults.",
  "HydraulicForm|Hydrants and risers": "The hydrant or wet riser flow and the pressure required at the most remote (usually the top) outlet.",
  "HydraulicForm|Pipe runs": "The path from the pump to the most remote outlet of each system, pipe by pipe, with its size, length, fittings and rise.",
  "HydraulicForm|Pumps": "Suction conditions, pipe roughness, pump efficiency and margins.",
  "LightningForm|Structure": "Size and height of the building, the lightning flash density, and what surrounds it. Taller and more isolated buildings collect more strikes.",
  "LightningForm|Use and fire": "How people and fire would be affected by a strike: the use, floor surface, fire risk, fire protection and evacuation difficulty.",
  "LightningForm|Incoming lines": "Power and telecom lines entering the building, which bring lightning surges in. Use 1,000 m when the length is unknown.",
  "SolarForm|Roof and modules": "Usable roof area and the module chosen. The spacing factor allows for row gaps and walkways.",
  "SolarForm|Size limits and money": "The plant is limited by what you use and by the sanctioned load for net metering. Cost, tariff and subsidy give the payback.",
  "DgForm|Loads on the DG": "Only the loads the DG must carry, with how each motor starts. Starting current, not running load, often decides the set.",
  "DgForm|Rating and site": "Loading limit, the set's ability to take a motor start, fuel use and the building height for the CPCB stack.",
  "StpForm|Sewage flow": "Who uses water and how much. Sewage is taken as a share of the water supplied.",
  "StpForm|Quality and process": "Raw and treated sewage quality, and the MBBR design values. The treated BOD is set by the pollution control board's consent.",
  "StpForm|Reuse": "Where the treated water goes: flushing through dual plumbing, and garden watering.",
  "RwhForm|Catchments": "Every roof and paved area that drains to the system, with its run-off coefficient.",
  "RwhForm|Rainfall and downpipes": "Design rainfall intensity for peak flows and downpipes, and the yearly rainfall for the harvest.",
  "RwhForm|Storage and recharge": "How much roof water is stored for use, how much run-off is recharged to the ground, and the recharge pit size."
});
Object.assign(FIELD_INFO, {
  "er-to": "Outdoor dry bulb on the humid design day. For Goa about 32 °C with a 27 °C wet bulb; the hottest dry day (about 35 °C) has less moisture and a smaller fresh air load.",
  "er-wo": "Outdoor wet bulb on the humid design day; it sets the outdoor moisture. Goa about 27 °C (ASHRAE climatic data for Goa / Mormugao, 1% dehumidification).",
  "er-ti": "Indoor design temperature, usually 24 °C.",
  "er-ri": "Indoor relative humidity to hold, usually 50%. Below 60% avoids mould and damp smells.",
  "er-ez": "ASHRAE 62.1 zone air distribution effectiveness. 1.0 for cool air supplied at the ceiling, 0.8 for warm air supplied at the ceiling.",
  "er-rd": "ERV moves heat and moisture; HRV moves heat only. In Goa an ERV recovers several times more, because the fresh air load is mostly moisture.",
  "er-ex": "Exhaust air that passes through the recovery core, as a share of the outdoor air. 100% for a balanced unit; less where toilets and kitchens exhaust separately.",
  "er-hs": "Sensible effectiveness of an HRV plate core, typically 60 to 75%.",
  "er-es": "Sensible effectiveness of an ERV core or wheel, typically 65 to 80%.",
  "er-el": "Latent (moisture) effectiveness of an ERV, typically 50 to 70% for membrane cores and enthalpy wheels.",
  "er-sf": "Extra fan power because of the recovery unit, in W per L/s for both fans. 0.8 to 1.5 is typical.",
  "er-do": "Tick for a dedicated outdoor air system that cools and dries all the fresh air in one unit before it reaches the rooms.",
  "er-dp": "Dew point of the air leaving the DOAS coil. 12 to 13 °C lets the dry fresh air absorb the moisture from people, so rooms stay at about 50% RH.",
  "er-rh": "How the cold, dry air leaving the coil is reheated, if at all. A heat pipe or condenser heat does it without extra energy.",
  "er-at": "Average outdoor dry bulb over the hours the building runs, for the yearly saving. About 29 °C for daytime use in Goa.",
  "er-aw": "Average outdoor wet bulb over the operating hours. About 25 to 26 °C in Goa.",
  "er-h": "Hours a day the fresh air system runs.",
  "er-d": "Days a year it runs.",
  "er-c": "Average coefficient of performance of the cooling plant: kW of cooling per kW of electricity. VRF about 3 to 3.5, water-cooled chillers 4 to 5.",
  "er-tf": "What a unit of electricity costs, in ₹ per kWh, including demand charges if you can.",
  "hy-s": "Untick if the building has no sprinklers.",
  "hy-hz": "Sprinkler hazard class from IS 15105 / BS EN 12845: light hazard for offices and homes, ordinary hazard 1 to 4 for shops, car parks and light industry, high hazard for stores and processes.",
  "hy-de": "Design density in mm/min (= L/min per m²). Light hazard 2.25, ordinary 5, high hazard 7.5 to 12.5.",
  "hy-da": "Area of operation: the area over which all sprinklers are assumed to open, in m². Light 84, OH1 72, OH2 144, OH3 216, OH4 360, HHP 260.",
  "hy-ha": "Floor area covered by one sprinkler. Light hazard up to 21 m², ordinary 12 m², high hazard 9 m².",
  "hy-k": "Sprinkler K-factor in L/min per √bar. 57 for 10 mm, 80 for 15 mm, 115 for 20 mm heads.",
  "hy-pm": "Minimum pressure at any operating head, in bar. BS EN 12845: 0.7 light hazard, 0.35 ordinary, 0.5 high hazard.",
  "hy-im": "Extra flow because sprinklers nearer the pump get more pressure and discharge more than the remote one. 10 to 20% for a quick check; a node-by-node calculation gives the real figure.",
  "hy-hs": "Flow added for hose reels or hydrants used at the same time, if the code or insurer asks.",
  "hy-h": "Untick if there are no hydrants or wet risers.",
  "hy-hf": "Design flow of the hydrant system in L/min. Take it from the NBCS fire requirements sheet (main pump flow), e.g. 2,280 L/min for many residential buildings.",
  "hy-hr": "Residual pressure at the most remote outlet. 3.5 bar at the topmost landing valve is the usual requirement.",
  "hy-sl": "Height of the pump above the lowest water level in the tank (suction lift), in m. Negative where the pump is below the tank (flooded suction), which fire pumps should be.",
  "hy-c": "Hazen-Williams roughness. 120 for steel fire mains, 140 for new GI or HDPE.",
  "hy-v": "Velocity above which a pipe is flagged. 5 m/s is common practice for fire mains.",
  "hy-ef": "Pump efficiency at the duty point, from the pump curve. 60 to 75% is typical.",
  "hy-mg": "Margin added to the calculated head, usually 10%.",
  "hy-ts": "Minutes of sprinkler flow for the water storage; 60 for ordinary hazard.",
  "hy-th": "Minutes of hydrant flow for the water storage.",
  "lp-l": "Length of the building on plan, in m.",
  "lp-w": "Width of the building on plan, in m.",
  "lp-h": "Height of the building to the roof or the highest point, in m. The collection area grows with the square of the height.",
  "lp-td": "Thunderstorm days a year at the site, from IMD data. Ng = 0.1 × thunderstorm days if Ng is not entered.",
  "lp-ng": "Lightning ground flash density, flashes per km² per year, from a lightning density map if you have one. Leave blank to use 0.1 × thunderstorm days.",
  "lp-cd": "Location factor CD: how exposed the building is compared with what is around it.",
  "lp-u": "Use of the building, which sets the loss factor LF: hotels, schools and hospitals 0.1; entertainment and worship 0.05; offices, shops and industry 0.02; homes 0.01.",
  "lp-rt": "Surface of the ground outside and floors inside, which sets how dangerous touch and step voltages are (rt).",
  "lp-rf": "Fire risk of the building's contents (rf). Ordinary for most buildings.",
  "lp-rp": "Fire protection that limits the consequences of a fire started by lightning (rp).",
  "lp-hz": "Special hazard factor hz: how hard it is to evacuate the people inside.",
  "lp-pta": "Measures against touch and step voltages near down conductors (PTA).",
  "so-ra": "Shade-free roof area available for panels, in m².",
  "so-up": "Share of the roof that can actually take panels after the tanks, lift room, staircase head, walkways and edge setbacks. 60 to 75% is typical.",
  "so-wp": "Rated power of one module, in watt-peak. 540 to 580 Wp for current mono PERC or TOPCon modules.",
  "so-ma": "Area of one module, in m². About 2.6 m² for a 550 Wp module.",
  "so-sp": "Roof area per m² of module, allowing for row spacing and walkways. 1.2 for flat-mounted, 1.4 to 1.6 for tilted rows.",
  "so-y": "Energy produced in a year per kWp installed. About 1,350 to 1,450 kWh/kWp in Goa for a south-facing array, less with shading or a poor tilt. Check with PVGIS or PVWatts.",
  "so-ak": "Electricity used in a year, from 12 months of bills. Leave blank if the plant is limited only by the roof or the sanction.",
  "so-of": "Share of the yearly consumption the plant should cover. Over 100% usually earns little under net metering.",
  "so-sk": "Sanctioned (contracted) load. Net metering capacity is normally limited to this; check the current JERC regulations.",
  "so-dc": "Module (DC) capacity divided by inverter (AC) capacity. 1.1 to 1.25 is usual.",
  "so-t": "Tariff saved per unit generated, in ₹ per kWh.",
  "so-c": "Installed cost per kWp, in ₹. Get current quotes; it falls with plant size.",
  "so-s": "Any subsidy, in ₹. PM Surya Ghar gives a subsidy for homes; check the current scheme.",
  "so-co": "Grid emission factor, kg CO₂ per kWh, from the CEA CO₂ baseline database. About 0.7.",
  "dg-l": "Highest share of the set's rating for continuous running load. 80% is usual.",
  "dg-t": "How many times its rating the set can briefly supply while a motor starts, for an acceptable voltage dip. About 2 for many sets; check the maker's transient response data.",
  "dg-f": "Fuel used per kWh generated. 0.25 to 0.3 L/kWh at 50 to 75% load.",
  "dg-h": "Hours of running the day tank should hold.",
  "dg-b": "Height of the building (or tallest building) next to the DG, for the CPCB stack height.",
  "st-x": "Any other water that becomes sewage, in litres a day.",
  "st-sp": "Share of the water supplied that reaches the sewer. 80% is usual.",
  "st-pk": "Peak flow ÷ average flow. CPHEEO: 3 for small populations, 2.5 to 2.25 for larger.",
  "st-bi": "Raw sewage BOD, mg/L. 250 to 300 for domestic sewage.",
  "st-bo": "Treated BOD required, mg/L. Take it from the Goa SPCB consent; 10 to 30 depending on the norm applied.",
  "st-eq": "Hours of the daily flow the equalisation tank holds, to even out peaks. 6 to 8 is usual.",
  "st-sa": "BOD removed per m² of media surface a day, g/m²·d. 4 to 8 for MBBR; lower for a tighter treated BOD.",
  "st-ss": "Protected surface area of the MBBR media, m² per m³. 350 to 800 depending on the media.",
  "st-fi": "Share of the reactor filled with media. 40 to 60%.",
  "st-o2": "Oxygen needed per kg of BOD removed. About 1.5 for BOD only, 2 or more with nitrification.",
  "st-se": "Standard oxygen transfer efficiency of the diffusers. Fine bubble about 5 to 6% per metre of depth, so about 15% at 3 m submergence.",
  "st-d": "Water depth over the diffusers, in m. It sets the blower pressure.",
  "st-so": "Surface overflow rate of the settler at peak flow, m³ per m² per hour. Tube settlers 1 to 1.5.",
  "st-ct": "Contact time in the chlorine tank, in minutes. 30 is usual.",
  "st-td": "Days of treated water stored for reuse.",
  "st-fp": "Number of people whose toilets flush with treated water.",
  "st-fl": "Flushing water per person a day. About 45 L in homes (a third of 135 L).",
  "st-g": "Garden area watered with treated water, in m².",
  "st-gl": "Watering per m² a day. 3 to 6 L in the dry season.",
  "rw-i": "Design rainfall intensity for peak flows, mm/h. Use IMD data for a 1-hour storm; Goa receives very intense monsoon rain, so 75 to 100 mm/h or more.",
  "rw-a": "Average yearly rainfall, mm. About 2,900 to 3,200 mm along the Goa coast.",
  "rw-d": "Internal diameter of the rainwater downpipes, mm.",
  "rw-f": "Share of the pipe cross-section filled with water. 0.2 is conservative; 0.33 is the maximum in BS EN 12056-3.",
  "rw-ff": "Rain at the start of each storm diverted to waste to carry away dust and droppings, mm. 1 to 2 mm.",
  "rw-s": "The roof run-off of this much rain is stored for use, mm.",
  "rw-r": "The run-off of this much rain from all areas is recharged to the ground (less what the tank holds), mm.",
  "rw-pd": "Diameter of each recharge pit, m.",
  "rw-ph": "Depth of each recharge pit, m.",
  "rw-v": "Share of the pit volume that is empty space between the gravel and pebbles, %.",
  "rw-p": "Rate water soaks into the soil, mm/h, counted over one hour. Enter 0 to size the pits on storage alone.",
  "rw-e": "Share of the yearly rain that is actually collected, after spills, evaporation and first flush. 75 to 85%."
});
