// Settings (saved in this browser) and app-wide constants.
export const APP_VERSION = "2.0.0";
const DEFAULTS = { apiBase: "http://127.0.0.1:8000", refresh: 30, unit: "C", theme: "light", notify: true };
let saved = {};
try { saved = JSON.parse(localStorage.getItem("bs.settings") || "{}"); } catch { /* storage unavailable */ }
export const settings = { ...DEFAULTS, ...saved };
export function saveSettings(patch) {
  Object.assign(settings, patch);
  try { localStorage.setItem("bs.settings", JSON.stringify(settings)); } catch { /* ignore */ }
}
export const PROFILES = { Refrigerated: { min: 2, max: 8, target: 5 }, Frozen: { min: -20, max: -15, target: -17.5 } };
export const session = { ext: false, towns: [], model: null, shipment: null };
