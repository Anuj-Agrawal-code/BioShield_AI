import { api } from "../api.js";
import * as u from "../ui.js";
const load = (tag, attrs) => new Promise((ok, no) => { const e = Object.assign(document.createElement(tag), attrs); e.onload = ok; e.onerror = () => { e.remove(); no(new Error("load failed")); }; document.head.append(e); });
let map;

export default async function (el, ctx) {
  const [ships, preds] = await Promise.all([api.shipments(), api.predictions()]);
  if (!ctx.alive()) return;
  const latest = u.latestByShipment(preds), has = (s, p) => s[p + "_lat"] != null && s[p + "_lon"] != null;
  const mapped = ships.filter(s => ["origin", "destination", "current"].some(p => has(s, p)));
  const sel = ships.find(s => s.id === +ctx.param);
  el.innerHTML = `<div class="note">Dashed lines are straight planned routes, not road paths. For <b>BS-</b> and <b>DEMO-</b> batches, current positions are simulated. Shipments without coordinates in the database are not plotted (${ships.length - mapped.length}).</div>
  <div class="grid wide"><section class="card"><div class="bar">${u.picker([{ id: "", batch_id: "All shipments", product: "", destination: "" }, ...ships], sel?.id ?? "")}</div><p class="sub">Marker colour shows the latest saved risk.</p><div id="map"></div></section>
  <section class="card"><h2>Shipment details</h2><p class="sub">Select a marker or a shipment.</p><div id="info">${u.empty("Nothing selected.")}</div></section></div>`;
  u.$("#pick", el).options[0].textContent = "All shipments";
  u.$("#pick", el).onchange = e => ctx.go(e.target.value ? `#/routes/${e.target.value}` : "#/routes");
  const info = s => u.$("#info", el).innerHTML = u.facts([["Batch", u.esc(s.batch_id)], ["Product", u.esc(s.product)], ["Route", `${u.esc(s.origin)} → ${u.esc(s.destination)}`], ["Temperature", u.temp(s.current_temperature)], ["Status", u.esc(s.status)], ["Risk", u.riskBadge(latest.get(s.id))]]) + `<p class="bar"><a class="btn" href="#/shipments/${s.id}">Open shipment</a></p>`;
  if (sel) info(sel);
  const box = u.$("#map", el);
  try {
    if (!window.L) {
      await load("link", { rel: "stylesheet", href: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" });
      await load("script", { src: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js" });
    }
  } catch { box.innerHTML = u.empty("The map library could not load. Check the internet connection, then refresh. Shipment details remain available from the list above."); return; }
  if (!ctx.alive()) return;
  map?.remove(); const L = window.L; map = L.map(box).setView([20.5, 84.5], 7);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" }).addTo(map);
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), bounds = [];
  (sel ? mapped.filter(s => s.id === sel.id) : mapped).forEach(s => {
    const pt = p => has(s, p) ? [s[p + "_lat"], s[p + "_lon"]] : null, o = pt("origin"), d = pt("destination"), c = pt("current");
    const colour = css({ ok: "--ok", warn: "--warn", bad: "--bad", none: "--mute" }[u.riskBand(latest.get(s.id)).cls]);
    const add = (point, opts, label) => { if (!point) return; bounds.push(point); L.circleMarker(point, opts).addTo(map).bindTooltip(u.esc(label)).on("click", () => info(s)); };
    if (o && d) L.polyline([o, d], { color: css("--blue"), weight: 2, dashArray: "6 7", opacity: .6 }).addTo(map).on("click", () => info(s));
    add(o, { radius: 4, color: css("--blue"), fillOpacity: 1 }, `Origin: ${s.origin}`);
    add(d, { radius: 5, color: css("--blue"), fillOpacity: .15 }, `Destination: ${s.destination}`);
    add(c, { radius: 9, color: "#fff", weight: 2, fillColor: colour, fillOpacity: 1 }, `${s.batch_id}: current position${/^(BS|DEMO)-/.test(s.batch_id) ? " (simulated)" : ""}`);
  });
  if (bounds.length) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 10 });
}
