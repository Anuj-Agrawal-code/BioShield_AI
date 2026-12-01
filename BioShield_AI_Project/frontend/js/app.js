// Router, header, connection status, refresh and notifications.
import { api } from "./api.js";
import { settings, saveSettings, session } from "./store.js";
import * as u from "./ui.js";
import overview from "./pages/overview.js";
import shipments from "./pages/shipments.js";
import ai from "./pages/ai.js";
import monitoring from "./pages/monitoring.js";
import routes from "./pages/routes.js";
import alerts from "./pages/alerts.js";
import verify, { stopScan } from "./pages/verify.js";
import simulation, { stopSim } from "./pages/simulation.js";
import analytics from "./pages/analytics.js";
import settingsPage from "./pages/settings.js";

// [render, icon, title, description, autoRefresh]
const PAGES = {
  overview: [overview, "grid", "Command Center", "Operational status of the cold chain", true],
  shipments: [shipments, "box", "Shipment Management", "Search, inspect and create shipments", true],
  ai: [ai, "brain", "AI Intelligence", "Excursion risk and temperature forecasts", true],
  monitoring: [monitoring, "therm", "Temperature Monitoring", "Sensor history and excursion analysis", true],
  routes: [routes, "map", "Odisha Route Tracking", "Planned routes and recorded positions"],
  alerts: [alerts, "bell", "Alerts & Notifications", "Saved alerts and recommended actions", true],
  verify: [verify, "qr", "Medicine Verification", "Check a batch by code or QR"],
  simulation: [simulation, "flask", "Simulation Lab", "Generate simulated sensor data and events"],
  analytics: [analytics, "chart", "Analytics & Reports", "Trends, distributions and exports"],
  settings: [settingsPage, "gear", "Settings", "Connection, display and system information"],
};
const view = u.$("#view");
let token = 0, lastLoad = Date.now(), loading = false, seenAlert = null;

u.$("#logo").innerHTML = u.icon("shield", 22);
u.$("#menu").innerHTML = u.icon("menu"); u.$("#refresh").innerHTML = u.icon("refresh"); u.$("#theme").innerHTML = u.icon("moon");
u.$("#nav").innerHTML = Object.entries(PAGES).map(([k, p]) => `<a href="#/${k}">${u.icon(p[1])}${p[2]}</a>`).join("");

const route = () => { const [name, param] = location.hash.replace(/^#\/?/, "").split("/"); return PAGES[name] ? [name, param] : ["overview"]; };
const go = hash => location.hash === hash ? render() : (location.hash = hash);

async function connect() {
  const conn = u.$("#conn");
  try {
    await api.health();
    const cap = await api.capabilities().catch(() => null);
    session.ext = !!cap?.extensions; session.towns = cap?.towns || [];
    conn.className = "pill ok"; conn.textContent = session.ext ? "● Backend connected" : "● Connected (core only)";
  } catch { conn.className = "pill bad"; conn.textContent = "● Backend offline"; }
}
async function notifications() {
  try {
    const list = await api.alerts(), open = list.filter(a => !a.acknowledged).length, max = Math.max(0, ...list.map(a => a.id));
    u.$("#bell").innerHTML = u.icon("bell") + (open ? `<i>${open > 99 ? "99+" : open}</i>` : "");
    u.$("#bell").setAttribute("aria-label", `${open} unacknowledged alerts`);
    if (settings.notify && seenAlert !== null) list.filter(a => a.id > seenAlert).slice(0, 3).forEach(a => u.toast(`New ${a.severity} alert: ${a.batch_id}`, u.sevClass(a.severity)));
    seenAlert = max;
  } catch { u.$("#bell").innerHTML = u.icon("bell"); }
}
async function render(quiet = false) {
  const mine = ++token, [name, param] = route(), [page, , title, desc] = PAGES[name];
  stopSim(); stopScan(); if (u.$("#dlg").open) u.$("#dlg").close();
  u.$("#title").textContent = title; u.$("#desc").textContent = desc; document.title = `${title} · BioShield AI`;
  u.$$("#nav a").forEach(a => a.getAttribute("href") === `#/${name}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.body.classList.remove("menu");
  const box = document.createElement("div"); box.style.display = "contents";
  const y = window.scrollY;
  if (!quiet) { view.innerHTML = u.loading(); window.scrollTo(0, 0); }
  loading = true;
  // Pages fill `box` after their data arrives; it is attached first so charts can measure width.
  const proxy = new Proxy(box, { set(t, k, v) { if (k === "innerHTML") { if (mine !== token) return true; if (!t.isConnected) view.replaceChildren(t); } t[k] = v; return true; },
    get(t, k) { const v = t[k]; return typeof v === "function" ? v.bind(t) : v; } });
  try {
    await page(proxy, { param, go, alive: () => mine === token, reload: () => render(true), applySettings });
    if (quiet) window.scrollTo(0, y);
  } catch (e) {
    if (mine !== token) return;
    if (quiet) u.toast("Refresh failed: " + e.message, "bad");
    else { view.innerHTML = `<section class="card"><div class="state err" role="alert"><h2>Could not load this page</h2><p>${u.esc(e.message)}</p><button id="retry">Try again</button> <a class="btn ghost" href="#/settings">Check settings</a></div></section>`; u.$("#retry").onclick = refresh; }
  } finally { if (mine === token) { loading = false; lastLoad = Date.now(); } }
}
async function refresh() { await connect(); await Promise.all([render(true), notifications()]); }
function applyTheme() { document.documentElement.dataset.theme = settings.theme; }
async function applySettings() { applyTheme(); session.model = null; await refresh(); }

u.$("#refresh").onclick = refresh;
u.$("#theme").onclick = () => { saveSettings({ theme: settings.theme === "light" ? "dark" : "light" }); applyTheme(); render(true); };
u.$("#menu").onclick = e => { e.stopPropagation(); document.body.classList.toggle("menu"); };
document.addEventListener("click", e => { if (!e.target.closest("#side")) document.body.classList.remove("menu"); });
window.addEventListener("hashchange", () => render());
setInterval(() => {
  if (!settings.refresh || document.hidden || loading || Date.now() - lastLoad < settings.refresh * 1000) return;
  const busy = u.$("#dlg").open || view.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
  lastLoad = Date.now(); notifications();
  if (PAGES[route()[0]][4] && !busy) connect().then(() => render(true));
}, 1000);

await connect(); notifications(); render();
