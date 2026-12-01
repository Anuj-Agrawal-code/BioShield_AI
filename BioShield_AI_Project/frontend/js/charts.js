// Small dependency-free SVG charts: tooltips, legends, responsive, theme-aware, empty states.
import { esc, empty } from "./ui.js";

const watched = new Map();
const ro = new ResizeObserver(list => list.forEach(e => { const w = watched.get(e.target); if (w && Math.abs(w.width - e.contentRect.width) > 2) { w.width = e.contentRect.width; w.draw(); } }));
function mount(el, draw) {
  for (const k of watched.keys()) if (!k.isConnected) { ro.unobserve(k); watched.delete(k); }
  watched.set(el, { width: el.clientWidth, draw }); ro.observe(el); draw();
}
function ticks(lo, hi, n = 5) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const out = []; for (let v = Math.floor(lo / step) * step; v < hi + step * .999; v += step) out.push(+v.toFixed(6)); return out;
}
const legend = (items, hidden) => `<div class="legend">${items.map((s, i) => `<button type="button" data-i="${i}" class="${hidden.has(i) ? "off" : ""}" aria-pressed="${!hidden.has(i)}"><i style="background:${s.color}"></i>${esc(s.name)}</button>`).join("")}</div>`;
function hover(el, nodes) {
  const tip = el.querySelector(".tip");
  nodes.forEach(n => {
    n.onpointermove = n.onfocus = e => { const r = el.getBoundingClientRect(), b = n.getBoundingClientRect(); tip.innerHTML = n.dataset.tip; tip.hidden = false;
      tip.style.left = Math.max(0, Math.min((e.clientX ?? b.x) - r.x + 12, r.width - tip.offsetWidth)) + "px"; tip.style.top = Math.max(0, (e.clientY ?? b.y) - r.y - 44) + "px"; };
    n.onpointerleave = n.onblur = () => tip.hidden = true;
  });
}

// series: {name,color,points:[[x,y]],dash,dots,line:false}; refs: {name,y,color}
export function lineChart(el, { series, refs = [], xLabel = "", yLabel = "", xFmt = v => v, yFmt = v => (+v).toFixed(1), height = 260, zero = false }) {
  const hidden = new Set();
  if (!series.some(s => s.points.some(p => p[1] != null))) { el.innerHTML = empty("No data to plot yet."); return; }
  el.classList.add("chart");
  mount(el, () => {
    const all = [...series, ...refs.map(r => ({ ...r, ref: true, dash: "5 4" }))];
    const vis = all.filter((s, i) => !hidden.has(i));
    const xs = series.flatMap(s => s.points.map(p => p[0])), ys = vis.flatMap(s => s.ref ? [s.y] : s.points.map(p => p[1]).filter(v => v != null));
    if (zero) ys.push(0);
    let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; }
    let lo = Math.min(...ys, Infinity), hi = Math.max(...ys, -Infinity); if (!isFinite(lo)) { lo = 0; hi = 1; }
    if (hi - lo < 1) { hi += .5; lo -= .5; }
    const t = ticks(lo, hi); lo = t[0]; hi = t.at(-1);
    const W = Math.max(260, el.clientWidth), H = height, L = 50, R = 12, T = 10, B = 42;
    const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    let g = t.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`).join("");
    const n = Math.max(2, Math.floor(W / 120));
    ticks(x0, x1, n).filter(v => v >= x0 && v <= x1 && Number.isInteger(v)).forEach(v => { g += `<text x="${X(v)}" y="${H - B + 17}" text-anchor="middle">${esc(xFmt(v))}</text>`; });
    g += `<text x="${(W + L) / 2}" y="${H - 4}" text-anchor="middle">${esc(xLabel)}</text><text transform="translate(11 ${(H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text>`;
    all.forEach((s, i) => {
      if (hidden.has(i)) return;
      if (s.ref) { g += `<line x1="${L}" x2="${W - R}" y1="${Y(s.y)}" y2="${Y(s.y)}" stroke="${s.color}" stroke-width="1.5" stroke-dasharray="5 4"/>`; return; }
      if (s.line !== false) { let d = "", pen = false; s.points.forEach(([x, y]) => { if (y == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(x)},${Y(y)}`; pen = true; });
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""}/>`; }
      s.points.forEach(([x, y]) => { if (y == null) return; const show = s.dots || s.points.length === 1;
        g += `${show ? `<circle cx="${X(x)}" cy="${Y(y)}" r="5" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>` : ""}<circle cx="${X(x)}" cy="${Y(y)}" r="8" fill="transparent" data-tip="${esc(`<b>${esc(s.name)}</b><br>${esc(xFmt(x))}: ${yFmt(y)}`)}"/>`; });
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(yLabel + " against " + xLabel)}">${g}</svg><div class="tip" hidden></div>${legend(all, hidden)}`;
    hover(el, el.querySelectorAll("[data-tip]"));
    el.querySelectorAll(".legend button").forEach(b => b.onclick = () => { const i = +b.dataset.i; hidden.has(i) ? hidden.delete(i) : hidden.add(i); watched.get(el).draw(); });
  });
}

export function barChart(el, { labels, values, colors, xLabel = "", yLabel = "Count", height = 230, onClick }) {
  if (!values.some(v => v)) { el.innerHTML = empty("No data to plot yet."); return; }
  el.classList.add("chart");
  mount(el, () => {
    const W = Math.max(260, el.clientWidth), H = height, L = 46, R = 8, T = 18, B = 42, t = ticks(0, Math.max(...values), 4), hi = t.at(-1);
    const Y = v => T + (hi - v) / hi * (H - T - B), step = (W - L - R) / labels.length, every = Math.ceil(labels.length * 70 / (W - L));
    let g = t.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("");
    values.forEach((v, i) => { const w = Math.min(54, step * .65), x = L + step * i + (step - w) / 2;
      g += `<rect x="${x}" y="${Y(v)}" width="${w}" height="${Math.max(0, Y(0) - Y(v))}" rx="4" fill="${colors?.[i] || "var(--blue)"}" data-n="${i}" tabindex="0" style="cursor:${onClick ? "pointer" : "default"}" data-tip="${esc(`<b>${esc(labels[i])}</b><br>${esc(yLabel)}: ${v}`)}"/>`;
      if (i % every === 0) g += `<text x="${x + w / 2}" y="${H - B + 17}" text-anchor="middle">${esc(labels[i])}</text>`; });
    g += `<text x="${(W + L) / 2}" y="${H - 4}" text-anchor="middle">${esc(xLabel)}</text><text transform="translate(11 ${(H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(yLabel + " by " + xLabel)}">${g}</svg><div class="tip" hidden></div>`;
    hover(el, el.querySelectorAll("[data-tip]"));
    if (onClick) el.querySelectorAll("[data-n]").forEach(r => r.onclick = r.onkeydown = e => { if (!e.key || e.key === "Enter") onClick(+r.dataset.n); });
  });
}

// items: {name,value,color}
export function donut(el, items, onClick) {
  const total = items.reduce((a, s) => a + s.value, 0);
  if (!total) { el.innerHTML = empty("No data to plot yet."); return; }
  let at = 25;
  const arcs = items.map((s, i) => { if (!s.value) return ""; const share = s.value / total * 100;
    const c = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${s.color}" stroke-width="6" stroke-dasharray="${share} ${100 - share}" stroke-dashoffset="${at}" data-n="${i}" style="cursor:${onClick ? "pointer" : "default"}" data-tip="${esc(`<b>${esc(s.name)}</b><br>${s.value} (${share.toFixed(0)}%)`)}"/>`; at -= share; return c; }).join("");
  el.classList.add("chart");
  el.innerHTML = `<div class="donut"><svg viewBox="0 0 42 42" role="img" aria-label="${esc(items.map(s => `${s.name} ${s.value}`).join(", "))}">${arcs}<text x="21" y="23" text-anchor="middle" style="font:700 7px Inter;fill:var(--ink)">${total}</text></svg>
    <div class="legend">${items.map((s, i) => `<button type="button" data-n="${i}"><i style="background:${s.color}"></i>${esc(s.name)}: <b>${s.value}</b></button>`).join("")}</div></div><div class="tip" hidden></div>`;
  hover(el, el.querySelectorAll("[data-tip]"));
  if (onClick) el.querySelectorAll("[data-n]").forEach(n => n.onclick = () => onClick(+n.dataset.n));
}
