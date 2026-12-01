import { api } from "../api.js";
import { session } from "../store.js";
import * as u from "../ui.js";
import { lineChart } from "../charts.js";
const fresh = new Map(); // responses received this session, keyed by shipment id
const HZ = [20, 30, 60];
const fromRow = p => ({ prediction_id: p.id, risk_probability: p.risk_probability, risk_threshold: p.risk_threshold, risk_flag: !!p.risk_flag, threshold_status: p.threshold_status, version: p.model_package_version, at: p.predicted_at,
  temperature_forecasts: Object.fromEntries(HZ.map(h => [`${h}_min`, p[`temperature_${h}min`]])) });

export default async function (el, ctx) {
  const ships = await api.shipments();
  if (!ctx.alive()) return;
  const s = u.choose(ships, ctx.param);
  if (!s) { el.innerHTML = u.empty("No shipments yet. Seed the database or create one in the Simulation Lab."); return; }
  const [readings, preds] = await Promise.all([api.history(s.id), api.predictions()]);
  if (session.ext && !session.model) session.model = await api.modelInfo().catch(() => null);
  if (!ctx.alive()) return;
  const saved = (preds || []).filter(p => p.shipment_id === s.id).map(fromRow);
  let current = fresh.get(s.id);
  if (!current || (saved[0] && saved[0].prediction_id >= current.prediction_id)) current = saved[0] || current;
  const last = readings.at(-1), prior = readings.at(-4);
  const ready = readings.length >= 7 && last.elapsed_min - readings[0].elapsed_min >= 30;

  el.innerHTML = `<section class="card"><div class="bar">${u.picker(ships, s.id)}<button id="run" ${ready ? "" : "disabled"}>${u.icon("brain")} Run prediction</button></div>
    ${ready ? "" : `<p class="note warn">The models need at least 7 readings spanning 30 minutes. This shipment has ${readings.length}.</p>`}<p id="err" class="note bad" hidden role="alert"></p></section><div id="out" style="display:contents"></div>`;
  u.$("#pick", el).onchange = e => ctx.go(`#/ai/${e.target.value}`);

  const show = (p) => {
    const out = u.$("#out", el);
    let risk = u.card("Predicted shipment risk", u.empty("No saved prediction for this shipment. Select “Run prediction”."));
    if (p) {
      const cls = u.riskBand(p).cls, stale = p.at && last && u.date(last.recorded_at) > u.date(p.at);
      risk = `<section class="card ${cls}"><h2>Predicted shipment risk</h2><p class="sub">Probability that a temperature excursion occurs later in this journey, before arrival.</p>
        <div class="risk"><div><div class="big pct">${u.pct(p.risk_probability)}</div>${u.badge(p.risk_flag ? "At or above configured threshold" : "Below configured threshold", cls)}</div>
        <div><div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${(p.risk_probability * 100).toFixed(2)}" aria-label="Risk probability"><i style="width:${p.risk_probability * 100}%"></i><b style="left:${p.risk_threshold * 100}%" data-l="Threshold ${(p.risk_threshold * 100).toFixed(0)}%"></b></div><div class="bar"><small>0%</small><small class="end">100%</small></div></div></div>
        ${u.facts([["Risk probability", u.pct(p.risk_probability)], ["Configured threshold", u.pct(p.risk_threshold)], ["Risk flag", p.risk_flag ? "Raised" : "Not raised"], ["Threshold status", u.esc(p.threshold_status ?? "—")], ["Model", u.esc(session.model?.risk_model ?? "Gradient Boosting classifier")], ["Prediction time", p.at ? u.when(p.at) : "Just now"], ["Prediction ID", p.prediction_id], ["Package version", u.esc(p.version ?? session.model?.package_version ?? "—")]])}
        <p class="sub">The threshold is provisional and not clinically validated.${stale ? " <b>Newer sensor readings exist; run a new prediction.</b>" : ""}</p></section>`;
    }
    const now = last?.temperature, target = (s.min_temp + s.max_temp) / 2;
    out.innerHTML = `${risk}${p ? `<div class="grid">${HZ.map(h => { const v = p.temperature_forecasts[`${h}_min`], out_ = v > s.max_temp || v < s.min_temp;
      return `<section class="card"><h2>${h}-minute forecast</h2><p class="sub">Random Forest · one predicted point</p><div class="bar"><b class="big" style="font-size:28px">${u.temp(v, 2)}</b>${u.badge(out_ ? "Outside range" : "Within range", out_ ? "bad" : "ok")}</div><div id="f${h}"></div></section>`; }).join("")}</div>
      <p class="sub">The dashed connector only links the measurement to the single forecast point. No values in between are predicted.</p>` : ""}
    ${u.card("Model input context", last ? u.facts([["Current temperature", u.temp(now, 2)], ["Change over last 15 min", prior ? `${(u.conv(now) - u.conv(prior.temperature) >= 0 ? "+" : "")}${(u.conv(now) - u.conv(prior.temperature)).toFixed(2)} ${u.unit()}` : "—"], ["Ambient", u.temp(last.ambient_temp)], ["Humidity", u.num(last.humidity) + " %"], ["Cooling", last.cooling_status == null ? "—" : last.cooling_status ? "Operating" : "Failed"], ["Door", last.door_open ? "Open" : "Closed"], ["Excursion so far", u.mins(last.excursion_minutes_so_far)], ["Degree-minutes", u.num(last.cumulative_degree_minutes, 2)], ["Remaining planned time", u.mins(Math.max(0, s.planned_duration_min - last.elapsed_min))]]) : u.empty("No sensor readings."), "Latest values available to the models. These are inputs, not an explanation of what caused a prediction.")}
    ${u.card("Prediction history", preds ? '<div id="hc"></div><div id="ht"></div>' : u.needExt("Prediction history"))}`;
    if (p) HZ.forEach(h => {
      // forecast is measured from the latest reading at the time of prediction
      const base = p.at ? [...readings].reverse().find(r => u.date(r.recorded_at) <= u.date(p.at)) : null;
      const upto = readings.filter(r => !base || r.elapsed_min <= base.elapsed_min);
      const anchor = upto.at(-1) || last; if (!anchor) return;
      const recent = upto.slice(-7), t0 = anchor.elapsed_min;
      lineChart(u.$("#f" + h, out), { height: 230, xLabel: "Minutes from latest measurement", yLabel: u.unit(), xFmt: v => v > 0 ? "+" + v : v,
        series: [{ name: "Measured", color: "var(--blue)", dots: true, points: recent.map(r => [r.elapsed_min - t0, u.conv(r.temperature)]) },
          { name: "Connector", color: "var(--mute)", dash: "3 5", points: [[0, u.conv(anchor.temperature)], [h, u.conv(p.temperature_forecasts[`${h}_min`])]] },
          { name: "Predicted", color: "var(--warn)", dots: true, line: false, points: [[h, u.conv(p.temperature_forecasts[`${h}_min`])]] }],
        refs: [{ name: "Max", y: u.conv(s.max_temp), color: "var(--bad)" }, { name: "Min", y: u.conv(s.min_temp), color: "var(--purple)" }, { name: "Target", y: u.conv(target), color: "var(--ok)" }] });
    });
    if (preds) {
      const asc = [...saved].reverse();
      lineChart(u.$("#hc", out), { zero: true, height: 220, xLabel: "Prediction ID", yLabel: "Risk (%)", series: [{ name: "Risk probability", color: "var(--blue)", dots: true, points: asc.map(r => [r.prediction_id, r.risk_probability * 100]) }, { name: "Threshold", color: "var(--bad)", dash: "5 4", points: asc.map(r => [r.prediction_id, r.risk_threshold * 100]) }] });
      u.table(u.$("#ht", out), [{ label: "ID", value: r => r.prediction_id }, { label: "Time", value: r => r.at, html: r => u.when(r.at) }, { label: "Risk", value: r => r.risk_probability, html: u.riskBadge }, ...HZ.map(h => ({ label: `${h} min`, value: r => r.temperature_forecasts[`${h}_min`], html: r => u.temp(r.temperature_forecasts[`${h}_min`], 2) })), { label: "", value: () => "", html: r => `<button class="ghost small" data-id="${r.prediction_id}">Inspect</button>` }], saved, {}, { size: 5, emptyText: "No saved predictions.",
        onDraw: t => u.$$("[data-id]", t).forEach(b => b.onclick = () => { show(saved.find(r => r.prediction_id === +b.dataset.id)); window.scrollTo({ top: 0 }); }) });
    }
  };
  show(current);
  u.$("#run", el).onclick = e => u.busy(e.currentTarget, async () => {
    u.$("#err", el).hidden = true;
    try {
      const r = await api.predict(s.id);
      fresh.set(s.id, r); u.toast(`Prediction ${r.prediction_id} saved${r.alert_created ? " and an alert was created" : ""}.`, r.risk_flag ? "warn" : "ok");
      ctx.reload();
    } catch (err) { const box = u.$("#err", el); box.textContent = err.message; box.hidden = false; throw err; }
  });
}
