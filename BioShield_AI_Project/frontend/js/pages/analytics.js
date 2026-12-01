import { api } from "../api.js";
import { session } from "../store.js";
import * as u from "../ui.js";
import { barChart, donut, lineChart } from "../charts.js";
const st = { from: "", to: "" };

export default async function (el, ctx) {
  const [allShips, allAlerts, allPreds] = await Promise.all([api.shipments(), api.alerts(), api.predictions()]);
  const hist = await api.histories(allShips);
  if (session.ext) session.model = await api.modelInfo().catch(() => null);
  if (!ctx.alive()) return;
  const day = v => { const d = u.date(v); return d ? d.toLocaleDateString("en-CA") : ""; };
  const inRange = v => (!st.from || day(v) >= st.from) && (!st.to || day(v) <= st.to);
  const ships = allShips.filter(s => inRange(s.created_at)), alerts = allAlerts.filter(a => inRange(a.created_at)), preds = allPreds?.filter(p => inRange(p.predicted_at));
  const stats = ["Refrigerated", "Frozen"].map(type => { const list = ships.filter(s => s.drug_type === type), rows = list.map(s => hist.get(s.id) || []);
    return { type, shipments: list.length, readings: rows.flat().length, excursion_readings: rows.flat().filter(r => r.excursion_occurred).length, shipments_with_excursion: rows.filter(r => r.some(x => x.excursion_occurred)).length, excursion_minutes: rows.reduce((a, r) => a + (r.at(-1)?.excursion_minutes_so_far || 0), 0), delivered: list.filter(s => s.status === "Delivered").length }; });
  const models = session.model?.forecasters;
  el.innerHTML = `<section class="card"><div class="bar"><label class="f">From<input type="date" id="from" value="${st.from}"></label><label class="f">To<input type="date" id="to" value="${st.to}"></label><button class="ghost" id="clear">Clear dates</button><span class="end"></span><button class="ghost" data-x="shipments">Export shipments</button><button class="ghost" data-x="alerts">Export alerts</button><button class="ghost" data-x="predictions" ${preds ? "" : "disabled"}>Export predictions</button></div><p class="sub">Dates filter shipments by creation, alerts by creation and predictions by prediction time.</p></section>
  <div class="grid">${u.card("Medicine type comparison", '<div id="type"></div>', "Shipments per type")}${u.card("Excursions by type", '<div id="ex"></div>', "Shipments with at least one excursion")}${u.card("Excursion time", '<div id="exm"></div>', "Total recorded minutes")}${u.card("Completion", '<div id="done"></div>', "Shipment status")}
  ${u.card("Risk probability distribution", preds ? '<div id="dist"></div>' : u.needExt("Prediction history"), "All saved predictions in range")}${u.card("Alert severity", '<div id="sev"></div>')}</div>
  ${u.card("Comparison table", '<div id="tbl"></div>')}
  ${u.card("Prediction history", preds ? '<div id="ph"></div><div id="pt"></div>' : u.needExt("Prediction history"))}
  ${u.card("Forecaster performance", models && Object.keys(models).length ? '<div id="m"></div>' : u.empty("No stored evaluation metrics available."), "Read from the model package. These come from evaluation on simulated data. The package stores no metrics for the risk classifier.")}`;
  barChart(u.$("#type", el), { labels: stats.map(s => s.type), values: stats.map(s => s.shipments), colors: ["var(--blue)", "var(--purple)"], xLabel: "Medicine type", yLabel: "Shipments" });
  barChart(u.$("#ex", el), { labels: stats.map(s => s.type), values: stats.map(s => s.shipments_with_excursion), colors: ["var(--bad)", "var(--warn)"], xLabel: "Medicine type", yLabel: "Shipments" });
  barChart(u.$("#exm", el), { labels: stats.map(s => s.type), values: stats.map(s => s.excursion_minutes), colors: ["var(--bad)", "var(--warn)"], xLabel: "Medicine type", yLabel: "Minutes" });
  donut(u.$("#done", el), [...new Set(ships.map(s => s.status))].map((n, i) => ({ name: n, value: ships.filter(s => s.status === n).length, color: ["var(--blue)", "var(--ok)", "var(--warn)"][i % 3] })));
  donut(u.$("#sev", el), [...new Set(alerts.map(a => a.severity || "Unspecified"))].map(n => ({ name: n, value: alerts.filter(a => (a.severity || "Unspecified") === n).length, color: `var(--${{ bad: "bad", warn: "warn", ok: "ok", none: "mute" }[u.sevClass(n)]})` })));
  u.table(u.$("#tbl", el), Object.keys(stats[0]).map(k => ({ label: k.replaceAll("_", " "), value: r => r[k] })), stats, {});
  if (preds) {
    const bins = Array.from({ length: 10 }, (_, i) => preds.filter(p => Math.min(9, Math.floor(p.risk_probability * 10)) === i).length);
    barChart(u.$("#dist", el), { labels: bins.map((_, i) => `${i * 10}–${i * 10 + 10}`), values: bins, xLabel: "Risk probability (%)", yLabel: "Predictions" });
    const asc = [...preds].reverse();
    lineChart(u.$("#ph", el), { zero: true, xLabel: "Prediction ID", yLabel: "Risk (%)", series: [{ name: "Risk probability", color: "var(--blue)", dots: true, line: false, points: asc.map(p => [p.id, p.risk_probability * 100]) }] });
    u.table(u.$("#pt", el), [{ label: "ID", value: p => p.id }, { label: "Batch", value: p => p.batch_id, html: p => `<a href="#/ai/${p.shipment_id}">${u.esc(p.batch_id)}</a>` }, { label: "Time", value: p => p.predicted_at, html: p => u.when(p.predicted_at) }, { label: "Risk", value: p => p.risk_probability, html: u.riskBadge }, { label: "Version", value: p => p.model_package_version }], preds, {}, { emptyText: "No predictions in this range." });
  }
  if (models && u.$("#m", el)) {
    const keys = [...new Set(Object.values(models).flatMap(m => Object.keys(m.metrics)))];
    u.table(u.$("#m", el), [{ label: "Metric", value: k => k.replaceAll("_", " ") }, ...Object.entries(models).map(([h, m]) => ({ label: h.replace("_", " "), value: k => m.metrics[k], html: k => u.num(m.metrics[k], 4) }))], keys, {}, { size: 12, emptyText: "The model package stores no metrics." });
  }
  ["from", "to"].forEach(k => u.$("#" + k, el).onchange = e => { st[k] = e.target.value; ctx.reload(); });
  u.$("#clear", el).onclick = () => { st.from = st.to = ""; ctx.reload(); };
  const data = { shipments: ships, alerts, predictions: preds };
  u.$$("[data-x]", el).forEach(b => b.onclick = () => u.csv(`bioshield_${b.dataset.x}.csv`, data[b.dataset.x]));
}
