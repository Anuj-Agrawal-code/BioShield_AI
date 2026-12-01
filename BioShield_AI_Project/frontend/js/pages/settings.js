import { api } from "../api.js";
import { session, settings, saveSettings, APP_VERSION } from "../store.js";
import * as u from "../ui.js";

export default async function (el, ctx) {
  const health = await api.health().catch(e => ({ error: e.message }));
  if (session.ext) session.model = await api.modelInfo().catch(() => null);
  if (!ctx.alive()) return;
  const m = session.model;
  el.innerHTML = `<div class="grid">${u.card("Preferences", `<form id="f" class="facts" style="grid-template-columns:1fr">
    <label class="f">API base URL<input name="apiBase" type="url" required value="${u.esc(settings.apiBase)}"></label>
    <label class="f">Auto refresh<select name="refresh">${u.options([0, 15, 30, 60], settings.refresh, v => v ? `Every ${v} s` : "Off")}</select></label>
    <label class="f">Temperature unit<select name="unit">${u.options(["C", "F"], settings.unit, v => "°" + v)}</select></label>
    <label class="f">Theme<select name="theme">${u.options(["light", "dark"], settings.theme, v => v === "light" ? "Clinical light" : "Dark")}</select></label>
    <label><input type="checkbox" name="notify" ${settings.notify ? "checked" : ""}> Show in-app notifications for new alerts</label>
    <button>Save settings</button></form>`, "Saved in this browser only.")}
  ${u.card("System information", u.facts([["Backend", health.error ? u.esc(health.error) : u.esc(health.status)], ["Extension routes", session.ext ? "Available" : "Not loaded"], ["Model package version", u.esc(health.model_package ?? "—")], ["Risk threshold", m?.risk_threshold != null ? u.pct(m.risk_threshold) : "Shown with each prediction"], ["Threshold status", u.esc(m?.threshold_status ?? "Provisional")], ["Risk model", u.esc(m?.risk_model ?? "—")], ["Application version", APP_VERSION]]), "The threshold is set in the model package and is not editable here. It is not clinically validated.")}</div>`;
  u.$("#f", el).onsubmit = e => { e.preventDefault(); const d = new FormData(e.target);
    saveSettings({ apiBase: d.get("apiBase").trim(), refresh: +d.get("refresh"), unit: d.get("unit"), theme: d.get("theme"), notify: d.has("notify") });
    ctx.applySettings(); u.toast("Settings saved.", "ok"); };
}
