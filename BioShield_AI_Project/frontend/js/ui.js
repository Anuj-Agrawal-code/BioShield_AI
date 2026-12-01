// Shared formatting and components. All backend text goes through esc().
import { settings, session } from "./store.js";

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const conv = c => c == null ? null : settings.unit === "F" ? c * 9 / 5 + 32 : +c;
export const unit = () => "°" + settings.unit;
export const temp = (c, d = 1) => c == null ? "—" : conv(c).toFixed(d) + " " + unit();
export const pct = p => p == null ? "—" : (p * 100).toFixed(2) + "%";
export const num = (v, d = 1) => v == null ? "—" : (+v).toFixed(d);
export const mins = m => m == null ? "—" : `${Math.round(m)} min`;
// SQLite CURRENT_TIMESTAMP is UTC without a zone marker
export const date = v => v ? new Date(/[zZ]|[+-]\d\d:\d\d$/.test(v) ? v : v.replace(" ", "T") + "Z") : null;
export const when = v => date(v)?.toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) ?? "—";

const P = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z", box: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8",
  brain: "M12 2l2.2 6.3L21 10l-6.8 1.7L12 18l-2.2-6.3L3 10l6.8-1.7zM19 16l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z",
  therm: "M14 14.8V5a2 2 0 10-4 0v9.8a4.5 4.5 0 104 0z", map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  bell: "M18 9a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 21h4", qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z",
  flask: "M9 3h6M10 3v6l-6 10a1.5 1.5 0 001.3 2h13.4a1.5 1.5 0 001.3-2L14 9V3M7 15h10", chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  gear: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0M14 4v4M6 10v4M16 16v4", refresh: "M20 11a8 8 0 10-2 6M20 4v7h-7",
  moon: "M21 13A9 9 0 1111 3a7 7 0 0010 10z", menu: "M4 6h16M4 12h16M4 18h16", shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  warn: "M12 3l10 18H2zM12 10v5M12 18v.5", check: "M4 12l5 5L20 6", truck: "M2 6h12v11H2zM14 10h5l3 4v3h-8M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z",
};
export const icon = (n, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;

export const card = (title, body, sub = "") => `<section class="card"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : "<p class='sub'></p>"}${body}</section>`;
export const kpi = (label, value, ic, { cls = "", note = "", href = "" } = {}) =>
  `<${href ? `a href="${href}"` : "div"} class="card kpi ${cls}"><div class="ic">${icon(ic)}</div><div><span>${label}</span><b class="big">${value}</b><small>${note}</small></div></${href ? "a" : "div"}>`;
export const empty = msg => `<div class="state">${msg}</div>`;
export const loading = (msg = "Loading…") => `<div class="state"><span class="spin"></span> ${msg}</div>`;
export const needExt = what => `<div class="note warn">${what} needs the optional backend routes. Start the API with <code>uvicorn backend.app_v2:app</code>.</div>`;
export const facts = rows => `<dl class="facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
export const sevClass = s => ({ high: "bad", critical: "bad", medium: "warn", low: "ok" }[String(s).toLowerCase()] || "none");
export const badge = (text, cls = "none") => `<span class="badge ${cls}">${esc(text)}</span>`;

// "Moderate" (half the threshold up to the threshold) is a display band only; the model flags at the threshold.
export function riskBand(p) {
  if (!p) return { key: "none", label: "Not predicted", cls: "none" };
  if (p.risk_flag) return { key: "high", label: "High", cls: "bad" };
  return p.risk_probability >= p.risk_threshold / 2 ? { key: "moderate", label: "Moderate", cls: "warn" } : { key: "low", label: "Low", cls: "ok" };
}
export const riskBadge = p => { const b = riskBand(p); return badge(p ? `${b.label} ${pct(p.risk_probability)}` : b.label, b.cls); };
export function latestByShipment(list) { // list is newest first
  const m = new Map(); (list || []).forEach(p => m.has(p.shipment_id) || m.set(p.shipment_id, p)); return m;
}

export function toast(msg, cls = "") {
  const t = document.createElement("div"); t.className = "toast " + cls; t.textContent = msg;
  $("#toasts").append(t); setTimeout(() => t.remove(), 4500);
}
export function modal(title, html, width) {
  const d = $("#dlg"); d.style.setProperty("--w", (width || 520) + "px");
  d.innerHTML = `<div class="dh"><h2>${title}</h2><button class="ghost small" data-close>Close</button></div><div class="body">${html}</div>`;
  $("[data-close]", d).onclick = () => d.close(); if (!d.open) d.showModal(); return $(".body", d);
}
export async function busy(button, fn) {
  const html = button.innerHTML; button.disabled = true; button.innerHTML = '<span class="spin"></span> Working';
  try { return await fn(); } catch (e) { toast(e.message, "bad"); } finally { button.disabled = false; button.innerHTML = html; }
}
export const options = (list, selected, label = x => x, value = x => x) =>
  list.map(x => `<option value="${esc(value(x))}" ${String(value(x)) === String(selected) ? "selected" : ""}>${esc(label(x))}</option>`).join("");
export const picker = (ships, id) => `<label class="f grow">Shipment<select id="pick">${options(ships, id, s => `#${s.id} · ${s.batch_id} · ${s.product} · ${s.destination ?? "—"}`, s => s.id)}</select></label>`;
export function choose(ships, param) {
  const id = +(param || session.shipment);
  const s = ships.find(x => x.id === id) || ships[0]; if (s) session.shipment = s.id; return s;
}

// Sortable, paginated table. cols: {label, value(row), html?(row)}
export function table(el, cols, rows, st, { size = 10, rowClass, emptyText = "No records.", onDraw } = {}) {
  const draw = () => {
    let list = [...rows];
    if (st.sort != null) {
      const f = cols[st.sort].value;
      list.sort((a, b) => { const x = f(a), y = f(b); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * st.dir; });
    }
    const pages = Math.max(1, Math.ceil(list.length / size)); st.page = Math.min(st.page || 0, pages - 1);
    const view = list.slice(st.page * size, (st.page + 1) * size);
    el.innerHTML = !list.length ? empty(emptyText) : `<div class="scroll"><table><thead><tr>${cols.map((c, i) => `<th ${st.sort === i ? `aria-sort="${st.dir > 0 ? "ascending" : "descending"}"` : ""}><button data-s="${i}">${c.label}${st.sort === i ? (st.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`).join("")}</tr></thead>
      <tbody>${view.map(r => `<tr class="${rowClass?.(r) || ""}">${cols.map(c => `<td>${c.html ? c.html(r) : esc(c.value(r) ?? "—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div class="pager"><span>${list.length} records · page ${st.page + 1} of ${pages}</span><button class="ghost small" data-p="-1" ${st.page ? "" : "disabled"}>Previous</button><button class="ghost small" data-p="1" ${st.page < pages - 1 ? "" : "disabled"}>Next</button></div>`;
    $$("[data-s]", el).forEach(b => b.onclick = () => { const i = +b.dataset.s; st.dir = st.sort === i ? -st.dir : 1; st.sort = i; draw(); });
    $$("[data-p]", el).forEach(b => b.onclick = () => { st.page += +b.dataset.p; draw(); });
    onDraw?.(el, view);
  };
  draw();
}
export function csv(name, rows) {
  if (!rows?.length) return toast("There is nothing to export.", "warn");
  const keys = Object.keys(rows[0]);
  const cell = v => { let s = String(v ?? ""); if (/^[=+@\t\r]/.test(s) || /^-[^\d.]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([[keys.join(","), ...rows.map(r => keys.map(k => cell(r[k])).join(","))].join("\n")], { type: "text/csv" }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
