// TDS receivable: tax clients deducted from our fees, quarter by quarter, until it shows in Form 26AS / AIS
// and the Form 16A certificate arrives. TDS that never reaches 26AS can't be claimed in the income tax return.
import { useState } from "preact/hooks";
import { useStore, db } from "../lib/store.js";
import { money2, plain2, fmtDate, fmtDateShort, todayIso, num, iso, round2, downloadCsv } from "../lib/format.js";
import { Panel, Table, Stat, Select, Button, Chip, cx } from "../components/ui.jsx";
import { WhatsAppButton, clientPhone, firmName } from "../components/share.jsx";

export const TDS_STATUS = { pending: ["Not checked", ""], in_26as: ["In 26AS / AIS", "good"], certificate: ["Form 16A received", "good"] };

/** the deductor's quarter for a payment date, the TDS return due date and when it should be visible to us */
export function tdsQuarter(d, fsm = 4) {
  const dt = new Date(d), y = dt.getMonth() >= fsm - 1 ? dt.getFullYear() : dt.getFullYear() - 1;
  const q = Math.floor(((dt.getMonth() - (fsm - 1) + 12) % 12) / 3) + 1;
  // TDS returns (26Q): 31 Jul, 31 Oct, 31 Jan, 31 May. Form 16A follows within 15 days.
  const ret = [iso(new Date(y, 6, 31)), iso(new Date(y, 9, 31)), iso(new Date(y + 1, 0, 31)), iso(new Date(y + 1, 4, 31))][q - 1];
  const r = new Date(ret);
  return { q, fy: `${y}-${String(y + 1).slice(2)}`, label: `Q${q} FY ${y}-${String(y + 1).slice(2)}`, returnDue: ret,
    visibleBy: iso(new Date(r.getFullYear(), r.getMonth(), r.getDate() + 10)), certBy: iso(new Date(r.getFullYear(), r.getMonth(), r.getDate() + 15)) };
}

export function TdsTracker() {
  const { data, X } = useStore();
  const s = X.s, fsm = num(s.fy_start_month) || 4, ti = todayIso();
  const all = data.payments.filter(p => num(p.tds) > 0).map(p => {
    const v = X.invoice[p.invoice_id], c = X.client[v?.client_id], q = tdsQuarter(p.paid_on, fsm), st = p.tds_status || "pending";
    return { p, v, c, q, st, late: st === "pending" && ti > q.visibleBy };
  });
  const fys = [...new Set(all.map(r => r.q.fy))].sort().reverse();
  const [fy, setFy] = useState(fys[0] || X.fy.short);
  const list = all.filter(r => r.q.fy === fy).sort((a, b) => String(a.c?.name).localeCompare(String(b.c?.name)) || a.p.paid_on.localeCompare(b.p.paid_on));
  const sum = rs => round2(rs.reduce((a, r) => a + num(r.p.tds), 0));
  const seen = list.filter(r => r.st !== "pending"), late = list.filter(r => r.late), certs = list.filter(r => r.st === "certificate");
  const setSt = (r, v) => db.update("payments", r.p.id, { tds_status: v, tds_checked_on: v === "pending" ? null : ti }, v === "pending" ? "Marked not checked" : `Marked ${TDS_STATUS[v][0]}`);
  const who = c => c?.contact_person || c?.name || "";
  const remind = r => `Dear ${who(r.c)}, for our invoice ${r.v?.number} you deducted TDS of ${money2(r.p.tds)} on ${fmtDate(r.p.paid_on)} (${r.q.label}). It isn't showing in our Form 26AS yet.${s.pan ? ` Could you please check that it is included in your TDS return (Form 26Q) against our PAN ${s.pan}` : " Could you please check that it is included in your TDS return (Form 26Q)"}, and send us the Form 16A?\n\nThank you, ${firmName()}`;
  const exportCsv = () => downloadCsv(`tds-receivable-${fy}.csv`, [["Client", "Client PAN / GSTIN", "Invoice", "Payment date", "Quarter", "TDS", "Status", "Checked on"],
    ...list.map(r => [r.c?.name || "", r.c?.pan || r.c?.gstin || "", r.v?.number || "", r.p.paid_on, r.q.label, num(r.p.tds), TDS_STATUS[r.st][0], r.p.tds_checked_on || ""])]);
  // by client, for the summary
  const byClient = {};
  for (const r of list) { const k = r.c?.id || "—"; const g = (byClient[k] ||= { c: r.c, tds: 0, seen: 0, late: 0 }); g.tds += num(r.p.tds); if (r.st !== "pending") g.seen += num(r.p.tds); if (r.late) g.late += num(r.p.tds); }
  return (
    <>
      <div class="toolbar"><Select aria-label="Financial year" value={fy} onValue={setFy} options={(fys.length ? fys : [X.fy.short]).map(f => [f, `FY ${f}`])} />
        <Button kind="ghost" onClick={exportCsv}>Export for the income tax return</Button></div>
      <div class="stats">
        <Stat label={`TDS deducted, FY ${fy}`} value={money2(sum(list))} sub={`${list.length} payment${list.length === 1 ? "" : "s"}`} />
        <Stat label="Confirmed in 26AS / AIS" value={money2(sum(seen))} sub={`${certs.length} Form 16A received`} />
        <Stat label="Should be showing by now" value={money2(sum(late))} tone={late.length ? "neg" : ""} sub={late.length ? "Check 26AS, then remind the client" : "Nothing overdue"} />
        <Stat label="Not due yet" value={money2(sum(list.filter(r => r.st === "pending" && !r.late)))} sub="Deductor's TDS return not yet due" />
      </div>
      {Object.keys(byClient).length > 1 && <Panel flush title="By client">
        <Table><thead><tr><th>Client</th><th class="num">TDS deducted</th><th class="num">Confirmed</th><th class="num">Missing</th></tr></thead><tbody>
          {Object.values(byClient).sort((a, b) => b.late - a.late || b.tds - a.tds).map(g => <tr><td>{g.c?.name || "—"}</td><td class="num">{plain2(g.tds)}</td><td class="num">{plain2(g.seen)}</td><td class={cx("num", g.late > 0 && "neg")}>{g.late ? plain2(g.late) : "—"}</td></tr>)}
        </tbody></Table></Panel>}
      <Panel flush title="Every TDS deduction" info="Clients deposit the TDS they deduct and report it in their quarterly TDS return (Form 26Q), due 31 July, 31 October, 31 January and 31 May. About ten days later it shows in your Form 26AS and AIS on incometax.gov.in. Check there, mark each deduction you can see, and remind clients whose TDS is missing: you can only claim TDS that appears in 26AS.">
        {list.length ? <Table><thead><tr><th>Client · invoice</th><th>Paid</th><th>Quarter</th><th class="num">TDS</th><th>Status</th><th /></tr></thead><tbody>
          {list.map(r => <tr>
            <td><b>{r.c?.name || "—"}</b><br /><small class="mono">{r.v ? <a href={"#/invoices/" + r.v.id}>{r.v.number}</a> : "—"}</small></td>
            <td class="nowrap">{fmtDateShort(r.p.paid_on)}</td>
            <td><small>{r.q.label}<br /><span class={cx(r.late ? "neg" : "muted")}>{r.st === "pending" ? (r.late ? `Should show since ${fmtDateShort(r.q.visibleBy)}` : `Expected by ${fmtDateShort(r.q.visibleBy)}`) : r.p.tds_checked_on ? `Checked ${fmtDateShort(r.p.tds_checked_on)}` : ""}</span></small></td>
            <td class="num">{plain2(r.p.tds)}</td>
            <td><Select aria-label={`TDS status for ${r.v?.number}`} value={r.st} onValue={v => setSt(r, v)} options={Object.entries(TDS_STATUS).map(([k, [l]]) => [k, l])} /></td>
            <td>{r.late && clientPhone(r.c?.id) ? <WhatsAppButton size="small" phone={clientPhone(r.c.id)} text={remind(r)} label="Remind" /> : r.late ? <Chip tone="bad">Missing</Chip> : null}</td>
          </tr>)}
        </tbody></Table> : <p class="note">No TDS recorded for FY {fy}. When a client pays less TDS, record it on the payment and it appears here.</p>}
      </Panel>
      <p class="hint">To check: incometax.gov.in → log in → e-File → Income Tax Returns → View Form 26AS, or the Annual Information Statement (AIS). Form 16A is due from the client within 15 days of their TDS return date.</p>
    </>
  );
}
