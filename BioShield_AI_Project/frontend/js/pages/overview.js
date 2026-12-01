import { api } from "../api.js";
import { session } from "../store.js";
import * as u from "../ui.js";
import { lineChart, barChart, donut } from "../charts.js";
const st = { type: "Refrigerated" };

export default async function (el, { alive, go }) {
  const [ships, alerts, preds, vers] = await Promise.all([api.shipments(), api.alerts(), api.predictions(), api.verifications()]);
  const hist = await api.histories(ships.slice(0, 60));
  if (!alive()) return;
  const latest = u.latestByShipment(preds), bands = ships.map(s => u.riskBand(latest.get(s.id)).key);
  const avg = t => { const v = ships.filter(s => s.drug_type === t && s.current_temperature != null).map(s => s.current_temperature); return v.length ? v.reduce((a, b) => a + b) / v.length : null; };
  const high = ships.filter(s => latest.get(s.id)?.risk_flag);
  const list = (items, none) => items.length ? `<ul class="list">${items.join("")}</ul>` : u.empty(none);
  const row = (a, b, c) => `<li><div>${a}<small>${b}</small></div><div>${c}</div></li>`;

  el.innerHTML = `${ships.length ? "" : `<div class="note">The database has no shipments yet. Run <code>python -m backend.seed_demo</code> or create one in the Simulation Lab.</div>`}
  <div class="kpis">
    ${u.kpi("Total shipments", ships.length, "box", { href: "#/shipments" })}
    ${u.kpi("Active shipments", ships.filter(s => s.status === "In Transit").length, "truck", { href: "#/shipments", note: "Status: In Transit" })}
    ${u.kpi("High-risk shipments", preds ? high.length : "—", "warn", { cls: high.length ? "bad" : "", href: "#/ai", note: preds ? "Latest prediction flagged" : "Needs extension routes" })}
    ${u.kpi("Total alerts", alerts.length, "bell", { cls: alerts.length ? "warn" : "", href: "#/alerts", note: `${alerts.filter(a => !a.acknowledged).length} unacknowledged` })}
    ${u.kpi("Avg. refrigerated temp", u.temp(avg("Refrigerated")), "therm", { href: "#/monitoring", note: `Frozen: ${u.temp(avg("Frozen"))}` })}
    ${u.kpi("Completed verifications", vers ? vers.length : "—", "check", { cls: "ok", href: "#/verify", note: vers ? "Logged checks" : "Needs extension routes" })}
  </div>
  <section class="card"><h2>Temperature trend</h2><p class="sub">Mean, lowest and highest recorded temperature across shipments at each point in the journey.</p>
    <div class="bar" id="types">${["Refrigerated", "Frozen"].map(t => `<button class="ghost small ${st.type === t ? "on" : ""}" data-t="${t}">${t}</button>`).join("")}</div><div id="trend"></div></section>
  <div class="grid two">
    ${u.card("Shipment status", '<div id="cStatus"></div>', "Select a segment to open the shipment list.")}
    ${u.card("Risk categories", preds ? '<div id="cRisk"></div>' : u.needExt("Saved risk history"), `Latest saved prediction per shipment. High means flagged by the model; Moderate is half the threshold or more.`)}
    ${u.card("Medicine type", '<div id="cType"></div>', "Refrigerated compared with frozen.")}
    ${u.card("Alert severity", '<div id="cSev"></div>', "All saved alerts.")}
  </div>
  ${u.card("Shipment activity", '<div id="cAct"></div>', "Sensor readings stored per hour (local time), latest 24 active hours.")}
  <div class="grid">
    ${u.card("Recent shipments", list(ships.slice(0, 5).map(s => row(`<a href="#/shipments/${s.id}">${u.esc(s.batch_id)}</a>`, `${u.esc(s.product)} · ${u.esc(s.origin)} → ${u.esc(s.destination)}`, u.badge(s.status))), "No shipments."))}
    ${u.card("Latest alerts", list(alerts.slice(0, 5).map(a => row(`<a href="#/alerts">${u.esc(a.batch_id)}</a>`, `${u.esc(a.alert_type)} · ${u.when(a.created_at)}`, u.badge(a.severity, u.sevClass(a.severity)))), "No alerts."))}
    ${u.card("High-risk shipments", preds ? list(high.slice(0, 5).map(s => row(`<a href="#/ai/${s.id}">${u.esc(s.batch_id)}</a>`, u.esc(s.product), u.riskBadge(latest.get(s.id)))), "No shipment is currently flagged.") : u.needExt("Risk history"))}
    ${u.card("Latest predictions", preds ? list(preds.slice(0, 5).map(p => row(`<a href="#/ai/${p.shipment_id}">${u.esc(p.batch_id)}</a>`, u.when(p.predicted_at), u.riskBadge(p))), "No predictions yet. Run one in AI Intelligence.") : u.needExt("Prediction history"))}
    ${u.card("Recent verifications", vers ? list(vers.slice(0, 5).map(v => row(u.esc(v.batch_code), u.when(v.verified_at), u.badge(v.verification_status, v.verification_status === "No recorded excursion" ? "ok" : "warn"))), "No verifications yet.") : u.needExt("Verification history"))}
  </div>`;

  const trend = () => {
    const ids = ships.filter(s => s.drug_type === st.type), by = new Map();
    ids.forEach(s => (hist.get(s.id) || []).forEach(r => (by.get(r.elapsed_min) || by.set(r.elapsed_min, []).get(r.elapsed_min)).push(r.temperature)));
    const keys = [...by.keys()].sort((a, b) => a - b), pts = f => keys.map(k => [k, u.conv(f(by.get(k)))]);
    const p = ids[0] || (st.type === "Frozen" ? { min_temp: -20, max_temp: -15 } : { min_temp: 2, max_temp: 8 });
    lineChart(u.$("#trend", el), { height: 290, xLabel: "Elapsed journey time (min)", yLabel: `Temperature (${u.unit()})`,
      series: [{ name: "Mean", color: "var(--blue)", points: pts(a => a.reduce((x, y) => x + y) / a.length) }, { name: "Highest", color: "var(--warn)", points: pts(a => Math.max(...a)) }, { name: "Lowest", color: "var(--purple)", points: pts(a => Math.min(...a)) }],
      refs: [{ name: "Maximum limit", y: u.conv(p.max_temp), color: "var(--bad)" }, { name: "Minimum limit", y: u.conv(p.min_temp), color: "var(--ok)" }] });
  };
  trend();
  u.$$("#types button", el).forEach(b => b.onclick = () => { st.type = b.dataset.t; u.$$("#types button", el).forEach(x => x.classList.toggle("on", x === b)); trend(); });
  const count = (list, k) => list.filter(x => x === k).length;
  const palette = ["var(--blue)", "var(--ok)", "var(--warn)", "var(--purple)"];
  donut(u.$("#cStatus", el), [...new Set(ships.map(s => s.status))].map((n, i) => ({ name: n, value: count(ships.map(s => s.status), n), color: palette[i % 4] })), () => go("#/shipments"));
  if (preds) barChart(u.$("#cRisk", el), { labels: ["Low", "Moderate", "High", "None"], values: ["low", "moderate", "high", "none"].map(k => count(bands, k)), colors: ["var(--ok)", "var(--warn)", "var(--bad)", "var(--mute)"], xLabel: "Risk category (None = not predicted)", yLabel: "Shipments", onClick: () => go("#/shipments") });
  donut(u.$("#cType", el), ["Refrigerated", "Frozen"].map((n, i) => ({ name: n, value: count(ships.map(s => s.drug_type), n), color: ["var(--blue)", "var(--purple)"][i] })));
  const sevs = [...new Set(["High", "Medium", "Low", ...alerts.map(a => a.severity || "Unspecified")])];
  barChart(u.$("#cSev", el), { labels: sevs, values: sevs.map(s => count(alerts.map(a => a.severity || "Unspecified"), s)), colors: sevs.map(s => `var(--${{ bad: "bad", warn: "warn", ok: "ok", none: "mute" }[u.sevClass(s)]})`), xLabel: "Severity", yLabel: "Alerts", onClick: () => go("#/alerts") });
  const hours = new Map();
  [...hist.values()].flat().forEach(r => { const d = u.date(r.recorded_at); if (!d) return; d.setMinutes(0, 0, 0); hours.set(+d, (hours.get(+d) || 0) + 1); });
  const h = [...hours.keys()].sort((a, b) => a - b).slice(-24);
  barChart(u.$("#cAct", el), { labels: h.map(t => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })), values: h.map(t => hours.get(t)), xLabel: "Hour", yLabel: "Readings" });
}
