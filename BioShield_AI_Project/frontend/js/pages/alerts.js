import { api } from "../api.js";
import { session } from "../store.js";
import * as u from "../ui.js";
const st = { q: "", sev: "", ship: "", ack: "", sort: null, dir: 1, page: 0 };

export default async function (el, ctx) {
  const [alerts, preds] = await Promise.all([api.alerts(), api.predictions()]);
  if (!ctx.alive()) return;
  const byId = new Map((preds || []).map(p => [p.id, p])), risk = a => byId.get(a.prediction_id)?.risk_probability;
  const ships = [...new Map(alerts.map(a => [a.shipment_id, a.batch_id])).entries()];
  el.innerHTML = `<div class="kpis">${["High", "Medium", "Low"].map(s => u.kpi(`${s} severity`, alerts.filter(a => a.severity === s).length, "bell", { cls: u.sevClass(s) })).join("")}${u.kpi("Unacknowledged", alerts.filter(a => !a.acknowledged).length, "warn")}</div>
  <section class="card"><div class="bar"><label class="f grow">Search<input id="q" type="search" value="${u.esc(st.q)}" placeholder="Batch, type or message"></label>
  <label class="f">Severity<select id="sev"><option value="">All</option>${u.options(["High", "Medium", "Low"], st.sev)}</select></label>
  <label class="f">Shipment<select id="ship"><option value="">All</option>${u.options(ships, st.ship, x => `#${x[0]} ${x[1]}`, x => x[0])}</select></label>
  <label class="f">Acknowledgment<select id="ack"><option value="">All</option>${u.options(["0", "1"], st.ack, x => x === "1" ? "Acknowledged" : "Open")}</select></label><button class="ghost" id="exp">Export CSV</button></div></section>
  ${session.ext ? "" : u.needExt("Acknowledging alerts")}<section class="card"><div id="t"></div></section>`;
  let shown = [];
  const ack = (btn, a) => u.busy(btn, async () => { await api.acknowledge(a.id); u.toast(`Alert ${a.id} acknowledged.`, "ok"); u.$("#dlg").close(); ctx.reload(); });
  const open = a => { const body = u.modal(`Alert #${a.id}`, u.facts([["Shipment", `<a href="#/shipments/${a.shipment_id}">#${a.shipment_id} ${u.esc(a.batch_id)}</a>`], ["Product", u.esc(a.product)], ["Type", u.esc(a.alert_type)], ["Severity", u.badge(a.severity, u.sevClass(a.severity))], ["Risk probability", u.pct(risk(a))], ["Prediction ID", a.prediction_id ?? "—"], ["Created", u.when(a.created_at)], ["Status", a.acknowledged ? "Acknowledged" : "Open"]]) + `<p><b>Message</b><br>${u.esc(a.message)}</p><p><b>Recommended action</b><br>${u.esc(a.recommended_action)}</p>${!a.acknowledged && session.ext ? '<button id="ackd">Acknowledge</button>' : ""}`, 620);
    body.querySelector("a").onclick = () => u.$("#dlg").close(); const b = body.querySelector("#ackd"); if (b) b.onclick = () => ack(b, a); };
  const draw = () => {
    shown = alerts.filter(a => (!st.sev || a.severity === st.sev) && (!st.ship || a.shipment_id === +st.ship) && (st.ack === "" || !!a.acknowledged === (st.ack === "1")) && `${a.id} ${a.batch_id} ${a.product} ${a.alert_type} ${a.message}`.toLowerCase().includes(st.q.toLowerCase()));
    u.table(u.$("#t", el), [{ label: "ID", value: a => a.id }, { label: "Shipment", value: a => a.shipment_id }, { label: "Batch", value: a => a.batch_id }, { label: "Type", value: a => a.alert_type },
      { label: "Severity", value: a => ({ High: 3, Medium: 2, Low: 1 }[a.severity] || 0), html: a => u.badge(a.severity, u.sevClass(a.severity)) }, { label: "Risk", value: risk, html: a => u.pct(risk(a)) },
      { label: "Message", value: a => a.message }, { label: "Recommended action", value: a => a.recommended_action }, { label: "Created", value: a => a.created_at, html: a => u.when(a.created_at) },
      { label: "Status", value: a => a.acknowledged, html: a => u.badge(a.acknowledged ? "Acknowledged" : "Open", a.acknowledged ? "ok" : "warn") },
      { label: "", value: () => "", html: a => `<button class="ghost small" data-open="${a.id}">Details</button>${!a.acknowledged && session.ext ? ` <button class="small" data-ack="${a.id}">Acknowledge</button>` : ""}` }],
      shown, st, { rowClass: a => "sev-" + u.sevClass(a.severity), emptyText: "No alerts match. Alerts are created when a prediction reaches the risk threshold.",
        onDraw: t => { u.$$("[data-open]", t).forEach(b => b.onclick = () => open(alerts.find(a => a.id === +b.dataset.open))); u.$$("[data-ack]", t).forEach(b => b.onclick = () => ack(b, alerts.find(a => a.id === +b.dataset.ack))); } });
  };
  draw();
  ["q", "sev", "ship", "ack"].forEach(k => u.$("#" + k, el).oninput = e => { st[k] = e.target.value; st.page = 0; draw(); });
  u.$("#exp", el).onclick = () => u.csv("alerts.csv", shown);
}
