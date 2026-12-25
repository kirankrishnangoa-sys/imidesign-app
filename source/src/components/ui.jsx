import { useEffect, useRef, useState } from "preact/hooks";
import { clamp, pct, moneyC, initials, num } from "../lib/format.js";
import { STATUS, HEALTH, healthOf } from "../lib/calc.js";

export const cx = (...a) => a.filter(Boolean).join(" ");

export function Button({ kind, size, class: c, children, ...p }) {
  return <button type="button" class={cx("btn", kind, size, c)} {...p}>{children}</button>;
}

/** help texts for fields, by field id (filled by the calculation sheets) */
export const FIELD_INFO = {};
/** an "i" button that shows a short explanation on hover, focus or tap */
export function Info({ text, label }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <span class={cx("info", open && "open")} onMouseLeave={() => setOpen(false)}>
      <button type="button" class="info-btn" aria-label={`About ${label || "this value"}`} aria-expanded={open} onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }} onBlur={() => setOpen(false)}>i</button>
      <span class="info-pop" role="tooltip">{text}</span>
    </span>
  );
}
export function Field({ label, hint, error, wide, children, id, info }) {
  const tip = info ?? FIELD_INFO[id];
  return (
    <div class={cx("field", wide && "wide")}>
      {label && <div class="label-row"><label class="label" for={id}>{label}</label>{tip && <Info text={tip} label={label} />}</div>}
      {children}
      {error ? <span class="field-err">{error}</span> : hint ? <span class="hint">{hint}</span> : null}
    </div>
  );
}

/** text input bound to a value; onValue gets the string */
export function Input({ value, onValue, class: c, ...p }) {
  return <input class={cx("input", c)} value={value ?? ""} onInput={e => onValue?.(e.currentTarget.value)} {...p} />;
}
export function NumInput({ value, onValue, class: c, ...p }) {
  return <input class={cx("input mono", c)} inputMode="decimal" autocomplete="off" value={value ?? ""} onInput={e => onValue?.(e.currentTarget.value.replace(/[^\d.\-]/g, ""))} {...p} />;
}
export function Select({ value, onValue, options, class: c, placeholder, ...p }) {
  return (
    <select class={cx("input", c)} value={value ?? ""} onChange={e => onValue?.(e.currentTarget.value)} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(o => Array.isArray(o) ? <option value={o[0]}>{o[1]}</option> : <option value={o}>{o}</option>)}
    </select>
  );
}
export function Textarea({ value, onValue, class: c, ...p }) {
  return <textarea class={cx("input", c)} value={value ?? ""} onInput={e => onValue?.(e.currentTarget.value)} {...p} />;
}
export function Check({ checked, onValue, children, id }) {
  return <label class="check" for={id}><input id={id} type="checkbox" checked={!!checked} onChange={e => onValue?.(e.currentTarget.checked)} /> <span>{children}</span></label>;
}

let openModals = 0;
export function Modal({ title, onClose, children, footer, size }) {
  const ref = useRef();
  useEffect(() => {
    openModals++; document.documentElement.classList.add("modal-open");
    const k = e => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); if (--openModals <= 0) { openModals = 0; document.documentElement.classList.remove("modal-open"); } };
  }, []);
  return (
    <div class="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div class="scrim" onClick={onClose} />
      <div class={cx("sheet", size)} ref={ref}>
        <div class="sheet-h"><h2>{title}</h2><button type="button" class="icon-btn" aria-label="Close" onClick={onClose}>×</button></div>
        <div class="sheet-b">{children}</div>
        {footer && <div class="sheet-f">{footer}</div>}
      </div>
    </div>
  );
}

export function Chip({ tone, children, plain }) { return <span class={cx("chip", tone, plain && "plain")}>{children}</span>; }
export function StatusChip({ status }) { const [l, t] = STATUS[status] || STATUS.active; return <Chip tone={t}>{l}</Chip>; }
export function HealthChip({ h }) { return <Chip tone={h === "none" ? "" : h}>{HEALTH[h]}</Chip>; }
export const INV_STATE = {
  draft: ["Draft", ""], unpaid: ["Awaiting payment", "accent"], partial: ["Part paid", "accent"], overdue: ["Overdue", "bad"],
  "partial-overdue": ["Part paid, overdue", "bad"], paid: ["Paid", "good"], cancelled: ["Cancelled", ""]
};
export function InvChip({ state }) { const [l, t] = INV_STATE[state] || INV_STATE.draft; return <Chip tone={t}>{l}</Chip>; }

/** fee burn: fill = share of fee spent, tick = share of schedule elapsed */
export function Burn({ spent, fee, el, lg }) {
  const h = healthOf(fee, spent, el ?? null), w = fee ? clamp(spent / fee, 0, 1) * 100 : 0;
  const t = `${pct(fee ? spent / fee : null)} of fee spent${el != null ? `, ${pct(el)} of schedule elapsed` : ""}`;
  return (
    <div class={cx("burn", h, lg && "lg")} title={t} role="img" aria-label={t}>
      <span class="burn-fill" style={{ width: w + "%" }} />
      {el != null && <span class="burn-tick" style={{ left: el * 100 + "%" }} />}
    </div>
  );
}
export function Meter({ value, tone }) {
  return <div class={cx("burn", tone || "good")}><span class="burn-fill" style={{ width: clamp(num(value), 0, 1) * 100 + "%" }} /></div>;
}

export function Stat({ label, value, sub, children, tone }) {
  return <div class={cx("stat", tone)}><span class="label">{label}</span><span class="v">{value}</span>{children}{sub && <small>{sub}</small>}</div>;
}
export function Empty({ title, children, action }) {
  return <div class="empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
export function PageHead({ title, sub, actions, back }) {
  return (
    <div class="page-head">
      <div class="ph-text">
        {back && <a class="back" href={back[0]}>← {back[1]}</a>}
        <h1>{title}</h1>
        {sub && <p class="muted">{sub}</p>}
      </div>
      {actions && <div class="row">{actions}</div>}
    </div>
  );
}
export function Seg({ value, onChange, options, label }) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map(([k, l]) => <button type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}
export function Panel({ title, actions, children, flush, class: c, info }) {
  return (
    <section class={cx("panel", c)}>
      {(title || actions) && <div class="panel-h"><h2>{title}{info && <Info text={info} label={title} />}</h2>{actions && <div class="row">{actions}</div>}</div>}
      <div class={flush ? "" : "panel-b"}>{children}</div>
    </section>
  );
}
export function Table({ children, class: c }) { return <div class="scroll"><table class={cx("tbl", c)}>{children}</table></div>; }

/** a destructive button that asks for a second tap */
export function ConfirmButton({ onConfirm, children, kind = "danger", size, confirmText = "Tap again to confirm" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  return <Button kind={cx(kind, armed && "armed")} size={size} onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}>{armed ? confirmText : children}</Button>;
}
export function Avatar({ name, size }) { return <span class={cx("avatar", size)} aria-hidden="true">{initials(name)}</span>; }
export const colorVar = c => `var(--p${clamp(parseInt(c) || 1, 1, 6)})`;
export function Dot({ color }) { return <i class="dot" style={{ background: colorVar(color) }} />; }

/** simple grouped bar chart: series = [{name, tone, values[]}], labels[] */
export function Bars({ labels, series, height = 180, format = moneyC }) {
  const max = Math.max(1, ...series.flatMap(s => s.values.map(num)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const W = Math.max(320, labels.length * 52), H = height, L = 52, B = 22, plotH = H - B - 8;
  const gw = (W - L) / labels.length, bw = Math.min(16, (gw - 10) / series.length);
  return (
    <div class="chart">
      <div class="legend">{series.map(s => <span><i class={cx("lg-sw", s.tone)} />{s.name}</span>)}</div>
      <div class="scroll">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={series.map(s => s.name).join(" and ") + " by month"}>
          {ticks.map(t => { const y = 8 + plotH - (t / top) * plotH; return <g><line x1={L} x2={W} y1={y} y2={y} class="grid" /><text x={L - 6} y={y + 4} class="axis" text-anchor="end">{format(t)}</text></g>; })}
          {labels.map((lab, i) => (
            <g>
              {series.map((s, j) => { const v = num(s.values[i]); const h = (v / top) * plotH; const x = L + i * gw + (gw - bw * series.length) / 2 + j * bw; return <rect x={x} y={8 + plotH - h} width={bw - 2} height={Math.max(0, h)} rx="2" class={cx("bar", s.tone)}><title>{`${s.name}, ${lab}: ${format(v)}`}</title></rect>; })}
              <text x={L + i * gw + gw / 2} y={H - 6} class="axis" text-anchor="middle">{lab}</text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
function niceTicks(max) {
  const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  const out = []; for (let v = 0; v <= max + step * 0.999; v += step) out.push(v);
  if (out.length < 2) out.push(step);
  return out;
}

/** a horizontally scrolling tab bar; tabs = [[key, label, count?]] */
export function Tabs({ value, onChange, tabs, label }) {
  return (
    <div class="tabbar" role="tablist" aria-label={label}>
      {tabs.map(([k, l, n]) => <button type="button" role="tab" aria-selected={value === k} class={cx(value === k && "on")} onClick={() => onChange(k)}>{l}{n ? <span class="tab-n">{n}</span> : null}</button>)}
    </div>
  );
}
export const PHASE_STATE = {
  locked: ["Locked", "bad"], open: ["In progress", "accent"], to_invoice: ["To invoice", "warn"],
  awaiting_payment: ["Awaiting payment", "warn"], closed: ["Paid", "good"]
};
export function PhaseChip({ state }) { const [l, t] = PHASE_STATE[state] || PHASE_STATE.open; return <Chip tone={t}>{l}</Chip>; }
export const MS_STATE = { pending: ["Not invoiced", ""], drafted: ["Invoice drafted", "warn"], awaiting: ["Awaiting payment", "accent"], paid: ["Paid", "good"] };
export function MsChip({ state }) { const [l, t] = MS_STATE[state] || MS_STATE.pending; return <Chip tone={t}>{l}</Chip>; }
export const Lock = () => <svg class="lock-ic" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>;
