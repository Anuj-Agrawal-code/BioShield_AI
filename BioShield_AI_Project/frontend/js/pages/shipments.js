import { api } from "../api.js";
import { session, PROFILES } from "../store.js";
import * as u from "../ui.js";
import { lineChart } from "../charts.js";
const st = { q: "", type: "", status: "", risk: "", sort: null, dir: 1, page: 0 };

export function createForm(done) {
  const body = u.modal("Create simulated shipment", `<form class="facts" style="grid-template-columns:1fr">
    <label class="f">Medicine type<select name="drug_type">${u.options(Object.keys(PROFILES), "", k => `${k} (${PROFILES[k].min} to ${PROFILES[k].max} °C, target ${PROFILES[k].target} °C)`)}</select></label>
    <label class="f">Product name (optional)<input name="product" maxlength="60"></label>
    <label class="f">Origin<select name="origin">${u.options(session.towns, "Bhubaneswar")}</select></label>
    <label class="f">Destination<select name="destination">${u.options(session.towns, "Puri")}</select></label>
    <label class="f">Planned duration (minutes, 60 to 600)<input name="planned_duration_min" type="number" min="60" max="600" step="5" value="180" required></label>
    <button>Create shipment</button></form>`);
  const form = body.querySelector("form");
  form.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(form)); d.planned_duration_min = +d.planned_duration_min;
    u.busy(form.querySelector("button"), async () => { const r = await api.createShipment(d); u.$("#dlg").close(); u.toast(`Created ${r.batch_id}`, "ok"); done(r); }); };
}

async function detail(el, s, alive, reload) {
  const [readings, preds, alerts] = await Promise.all([api.history(s.id), api.predictions(), api.alerts()]);
  if (!alive()) return;
  const mine = (preds || []).filter(p => p.shipment_id === s.id), al = alerts.filter(a => a.shipment_id === s.id);
  el.innerHTML = `<div class="bar"><a class="btn ghost" href="#/shipments">← All shipments</a><span class="end"></span><a class="btn ghost" href="#/monitoring/${s.id}">Sensor analytics</a><a class="btn" href="#/ai/${s.id}">Run AI prediction</a></div>
  ${u.card(`${u.esc(s.batch_id)} · ${u.esc(s.product)}`, u.facts([["Shipment ID", s.id], ["Medicine type", u.esc(s.drug_type)], ["Safe range", `${u.temp(s.min_temp)} to ${u.temp(s.max_temp)}`], ["Current temperature", u.temp(s.current_temperature)], ["Status", u.esc(s.status)], ["Planned duration", u.mins(s.planned_duration_min)], ["Delay", u.mins(s.delay_minutes)], ["Created", u.when(s.created_at)], ["Latest risk", preds ? u.riskBadge(mine[0]) : "Needs extension"]]))}
  ${u.card("Temperature history", '<div id="c"></div>', `${readings.length} stored readings`)}
  ${u.card("Route", u.facts([["Origin", u.esc(s.origin ?? "—")], ["Destination", u.esc(s.destination ?? "—")], ["Current coordinates", s.current_lat == null ? "Not recorded" : `${u.num(s.current_lat, 4)}, ${u.num(s.current_lon, 4)}`]]) + `<p><a href="#/routes/${s.id}">Open on map</a></p>`)}
  ${u.card("Saved predictions", preds ? '<div id="p"></div>' : u.needExt("Prediction history"))}
  ${u.card("Alerts", al.length ? '<div id="a"></div>' : u.empty("No alerts for this shipment."))}
  ${u.card("Sensor readings", '<div id="r"></div>')}`;
  lineChart(u.$("#c", el), { xLabel: "Elapsed time (min)", yLabel: `Temperature (${u.unit()})`, series: [{ name: "Measured", color: "var(--blue)", points: readings.map(r => [r.elapsed_min, u.conv(r.temperature)]) }],
    refs: [{ name: "Maximum limit", y: u.conv(s.max_temp), color: "var(--bad)" }, { name: "Minimum limit", y: u.conv(s.min_temp), color: "var(--purple)" }, { name: "Target", y: u.conv((s.min_temp + s.max_temp) / 2), color: "var(--ok)" }] });
  if (preds) u.table(u.$("#p", el), [{ label: "ID", value: p => p.id }, { label: "Time", value: p => p.predicted_at, html: p => u.when(p.predicted_at) }, { label: "Risk", value: p => p.risk_probability, html: u.riskBadge }, ...[20, 30, 60].map(h => ({ label: `${h} min`, value: p => p[`temperature_${h}min`], html: p => u.temp(p[`temperature_${h}min`], 2) }))], mine, {}, { size: 5, emptyText: "No predictions saved for this shipment." });
  if (al.length) u.table(u.$("#a", el), [{ label: "Severity", value: a => a.severity, html: a => u.badge(a.severity, u.sevClass(a.severity)) }, { label: "Message", value: a => a.message }, { label: "Action", value: a => a.recommended_action }, { label: "Created", value: a => a.created_at, html: a => u.when(a.created_at) }], al, {}, { size: 5 });
  u.table(u.$("#r", el), [{ label: "Elapsed", value: r => r.elapsed_min }, { label: "Temperature", value: r => r.temperature, html: r => u.temp(r.temperature, 2) }, { label: "Ambient", value: r => r.ambient_temp, html: r => u.temp(r.ambient_temp) }, { label: "Humidity %", value: r => r.humidity }, { label: "Excursion", value: r => r.excursion_occurred, html: r => r.excursion_occurred ? u.badge("Yes", "bad") : u.badge("No", "ok") }, { label: "Recorded", value: r => r.recorded_at, html: r => u.when(r.recorded_at) }], [...readings].reverse(), {}, { emptyText: "No readings stored." });
}

export default async function (el, ctx) {
  const [ships, preds] = await Promise.all([api.shipments(), api.predictions()]);
  if (!ctx.alive()) return;
  if (ctx.param) { const s = ships.find(x => x.id === +ctx.param); if (s) { session.shipment = s.id; return detail(el, s, ctx.alive, ctx.reload); } el.innerHTML = u.empty('Shipment not found. <a href="#/shipments">Back to list</a>'); return; }
  const latest = u.latestByShipment(preds);
  el.innerHTML = `<section class="card"><div class="bar"><label class="f grow">Search<input id="q" type="search" placeholder="ID, batch, product or town" value="${u.esc(st.q)}"></label>
    <label class="f">Medicine type<select id="type"><option value="">All</option>${u.options(["Refrigerated", "Frozen"], st.type)}</select></label>
    <label class="f">Status<select id="status"><option value="">All</option>${u.options([...new Set(ships.map(s => s.status))], st.status)}</select></label>
    <label class="f">Risk<select id="risk" ${preds ? "" : "disabled"}><option value="">All</option>${u.options(["low", "moderate", "high", "none"], st.risk, k => k === "none" ? "Not predicted" : k[0].toUpperCase() + k.slice(1))}</select></label>
    <button id="new" ${session.ext ? "" : 'disabled title="Needs the extension routes"'}>New shipment</button><button class="ghost" id="reload">Refresh</button></div></section>
    <section class="card"><div id="t"></div></section>`;
  const draw = () => u.table(u.$("#t", el), [
    { label: "ID", value: s => s.id }, { label: "Batch", value: s => s.batch_id, html: s => `<a href="#/shipments/${s.id}"><b>${u.esc(s.batch_id)}</b></a>` },
    { label: "Product", value: s => s.product }, { label: "Type", value: s => s.drug_type }, { label: "Origin", value: s => s.origin }, { label: "Destination", value: s => s.destination },
    { label: "Temp", value: s => s.current_temperature, html: s => s.current_temperature == null ? "—" : u.badge(u.temp(s.current_temperature), s.current_temperature > s.max_temp || s.current_temperature < s.min_temp ? "bad" : "ok") },
    { label: "Status", value: s => s.status }, { label: "Duration", value: s => s.planned_duration_min, html: s => u.mins(s.planned_duration_min) },
    { label: "Latest risk", value: s => latest.get(s.id)?.risk_probability, html: s => preds ? u.riskBadge(latest.get(s.id)) : "—" },
    { label: "", value: () => "", html: s => `<a class="btn ghost" href="#/shipments/${s.id}">View</a>` }],
    ships.filter(s => (!st.type || s.drug_type === st.type) && (!st.status || s.status === st.status) && (!st.risk || u.riskBand(latest.get(s.id)).key === st.risk) && `${s.id} ${s.batch_id} ${s.product} ${s.origin} ${s.destination}`.toLowerCase().includes(st.q.toLowerCase())),
    st, { emptyText: "No shipments match these filters." });
  draw();
  ["q", "type", "status", "risk"].forEach(k => u.$("#" + k, el).oninput = e => { st[k] = e.target.value; st.page = 0; draw(); });
  u.$("#new", el).onclick = () => createForm(r => ctx.go(`#/shipments/${r.shipment_id}`));
  u.$("#reload", el).onclick = ctx.reload;
}
