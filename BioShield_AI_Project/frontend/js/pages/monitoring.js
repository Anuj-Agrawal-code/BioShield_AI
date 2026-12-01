import { api } from "../api.js";
import * as u from "../ui.js";
import { lineChart } from "../charts.js";
const st = {};

export default async function (el, ctx) {
  const ships = await api.shipments();
  if (!ctx.alive()) return;
  const s = u.choose(ships, ctx.param);
  if (!s) { el.innerHTML = u.empty("No shipments yet."); return; }
  const rs = await api.history(s.id);
  if (!ctx.alive()) return;
  const temps = rs.map(r => r.temperature), last = rs.at(-1);
  el.innerHTML = `<section class="card"><div class="bar">${u.picker(ships, s.id)}<button class="ghost" id="exp">Export CSV</button></div></section>
  <div class="kpis">${u.kpi("Latest", u.temp(last?.temperature, 2), "therm")}${u.kpi("Highest", u.temp(temps.length ? Math.max(...temps) : null, 2), "warn")}${u.kpi("Lowest", u.temp(temps.length ? Math.min(...temps) : null, 2), "therm")}${u.kpi("Excursion time", u.mins(last?.excursion_minutes_so_far), "bell", { cls: last?.excursion_minutes_so_far ? "bad" : "ok" })}</div>
  ${u.card("Temperature history", '<div id="t"></div>', `Safe range for ${u.esc(s.drug_type)}: ${u.temp(s.min_temp)} to ${u.temp(s.max_temp)}. Red points are excursions.`)}
  <div class="grid">${u.card("Ambient temperature", '<div id="a"></div>')}${u.card("Humidity", '<div id="h"></div>')}</div>
  ${u.card("Excursion severity", '<div id="x"></div>', "Degrees outside the allowed range at each reading.")}
  ${u.card("Cooling and door timeline", '<div id="e"></div>', "1 means active: cooling failed, or door open.")}
  ${u.card("Readings", '<div id="tbl"></div>')}`;
  const X = "Elapsed time (min)", pts = f => rs.map(r => [r.elapsed_min, f(r)]);
  lineChart(u.$("#t", el), { height: 300, xLabel: X, yLabel: `Temperature (${u.unit()})`, series: [{ name: "Measured", color: "var(--blue)", points: pts(r => u.conv(r.temperature)) }, { name: "Excursion", color: "var(--bad)", dots: true, line: false, points: pts(r => r.excursion_occurred ? u.conv(r.temperature) : null) }],
    refs: [{ name: "Maximum limit", y: u.conv(s.max_temp), color: "var(--bad)" }, { name: "Minimum limit", y: u.conv(s.min_temp), color: "var(--purple)" }, { name: "Target", y: u.conv((s.min_temp + s.max_temp) / 2), color: "var(--ok)" }] });
  lineChart(u.$("#a", el), { xLabel: X, yLabel: `Ambient (${u.unit()})`, series: [{ name: "Ambient", color: "var(--warn)", points: pts(r => u.conv(r.ambient_temp)) }] });
  lineChart(u.$("#h", el), { xLabel: X, yLabel: "Humidity (%)", series: [{ name: "Humidity", color: "var(--purple)", points: pts(r => r.humidity) }] });
  const k = u.unit() === "°F" ? 1.8 : 1;
  lineChart(u.$("#x", el), { zero: true, height: 200, xLabel: X, yLabel: `Outside range (${u.unit()})`, series: [{ name: "Excess", color: "var(--bad)", points: pts(r => Math.max(0, s.min_temp - r.temperature, r.temperature - s.max_temp) * k) }] });
  lineChart(u.$("#e", el), { zero: true, height: 170, xLabel: X, yLabel: "Active", yFmt: v => v ? "Yes" : "No", series: [{ name: "Cooling failed", color: "var(--bad)", points: pts(r => r.cooling_status == null ? null : r.cooling_status ? 0 : 1) }, { name: "Door open", color: "var(--warn)", dash: "6 3", points: pts(r => r.door_open ? 1 : 0) }] });
  u.table(u.$("#tbl", el), [{ label: "Timestamp", value: r => r.recorded_at, html: r => u.when(r.recorded_at) }, { label: "Elapsed", value: r => r.elapsed_min }, { label: "Temperature", value: r => r.temperature, html: r => u.temp(r.temperature, 2) }, { label: "Ambient", value: r => r.ambient_temp, html: r => u.temp(r.ambient_temp) }, { label: "Humidity %", value: r => r.humidity },
    { label: "Cooling", value: r => r.cooling_status, html: r => r.cooling_status == null ? "—" : u.badge(r.cooling_status ? "On" : "Failed", r.cooling_status ? "ok" : "bad") }, { label: "Door", value: r => r.door_open, html: r => u.badge(r.door_open ? "Open" : "Closed", r.door_open ? "warn" : "none") }, { label: "Excursion", value: r => r.excursion_occurred, html: r => u.badge(r.excursion_occurred ? "Yes" : "No", r.excursion_occurred ? "bad" : "ok") }, { label: "Excursion min", value: r => r.excursion_minutes_so_far }], [...rs].reverse(), st, { emptyText: "No readings stored." });
  u.$("#pick", el).onchange = e => { st.page = 0; ctx.go(`#/monitoring/${e.target.value}`); };
  u.$("#exp", el).onclick = () => u.csv(`${s.batch_id}_readings.csv`, rs);
}
