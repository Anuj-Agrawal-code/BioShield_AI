// The only file that talks to the backend.
import { settings, session } from "./store.js";

export class ApiError extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function request(path, body, method) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);
  let res, data;
  try {
    res = await fetch(settings.apiBase.replace(/\/+$/, "") + path, {
      method: method || (body === undefined ? "GET" : "POST"), signal: ctl.signal,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    data = await res.json().catch(() => null);
  } catch (e) {
    throw new ApiError(e.name === "AbortError" ? "The backend took too long to respond." : `Cannot reach the backend at ${settings.apiBase}.`, 0);
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    const d = data?.detail;
    throw new ApiError(typeof d === "string" ? d : Array.isArray(d) ? d.map(x => x.msg).join("; ") : `Request failed (HTTP ${res.status}).`, res.status);
  }
  if (data === null) throw new ApiError("The backend returned a response that is not JSON.", res.status);
  // /history reports a missing shipment as HTTP 200 with {"error": ...}
  if (data.error) throw new ApiError(data.error, 404);
  return data;
}

export const api = {
  health: () => request("/health"),
  shipments: async () => (await request("/api/shipments")).shipments,
  history: async id => (await request(`/api/shipments/${encodeURIComponent(id)}/history`)).readings,
  alerts: async () => (await request("/api/alerts")).alerts,
  verify: code => request(`/api/verify/${encodeURIComponent(code)}`),
  predict: id => request("/api/predict", { shipment_id: id }),
  // optional routes from backend/extensions.py
  capabilities: () => request("/api/ext/capabilities"),
  predictions: async () => session.ext ? (await request("/api/ext/predictions")).predictions : null,
  verifications: async () => session.ext ? (await request("/api/ext/verifications")).verifications : null,
  events: async id => (await request(`/api/ext/events/${id}`)).events,
  modelInfo: () => request("/api/ext/model-info"),
  acknowledge: id => request(`/api/ext/alerts/${id}/acknowledge`, undefined, "POST"),
  createShipment: data => request("/api/ext/shipments", data),
  simEvent: (id, event_type, value) => request(`/api/ext/simulate/${id}/event`, { event_type, value }),
  simStep: id => request(`/api/ext/simulate/${id}/step`, undefined, "POST"),
  histories: async list => {
    const out = new Map(), queue = [...list];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let s; (s = queue.shift());) out.set(s.id, await api.history(s.id));
    }));
    return out;
  },
};
