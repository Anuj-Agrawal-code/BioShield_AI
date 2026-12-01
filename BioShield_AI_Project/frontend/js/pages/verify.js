import { api } from "../api.js";
import * as u from "../ui.js";
const load = src => new Promise((ok, no) => { const e = document.createElement("script"); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); no(); }; document.head.append(e); });
let stream = null, raf = 0;
export function stopScan() { stream?.getTracks().forEach(t => t.stop()); stream = null; cancelAnimationFrame(raf); }
// QR content may be a bare batch ID, JSON {"batch_id":...}, or a URL ending in the batch ID
export function parseCode(text) {
  const t = String(text).trim();
  try { const j = JSON.parse(t); if (j.batch_id || j.batch_code) return String(j.batch_id || j.batch_code); } catch { /* not JSON */ }
  if (/^https?:\/\//i.test(t)) { const url = new URL(t); return url.searchParams.get("batch") || decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || ""); }
  return t;
}

export default async function (el, ctx) {
  const ships = await api.shipments();
  if (!ctx.alive()) return;
  el.innerHTML = `<div class="grid"><section class="card"><h2>Check a batch</h2><p class="sub">Enter the batch ID or QR content, or look up by shipment ID.</p>
    <form id="form" class="bar"><label class="f">Search by<select id="mode"><option value="batch">Batch ID / QR content</option><option value="ship">Shipment ID</option></select></label>
    <label class="f grow">Value<input id="code" list="codes" autocomplete="off" required></label><button>Verify</button></form>
    <datalist id="codes">${ships.map(s => `<option value="${u.esc(s.batch_id)}">`).join("")}</datalist></section>
    <section class="card"><h2>QR scanner</h2><p class="sub">The camera starts only when you choose, and your browser will ask permission.</p><button class="ghost" id="scan">${u.icon("qr")} Scan with camera</button></section></div>
    <div id="res" aria-live="polite"></div>`;
  const res = u.$("#res", el), input = u.$("#code", el);
  const verify = async code => {
    res.innerHTML = u.loading("Checking batch…");
    // the backend match is case-sensitive; use the stored spelling when it is known
    const match = ships.find(s => s.batch_id.toLowerCase() === code.toLowerCase());
    try {
      const r = await api.verify(match?.batch_id ?? code), good = r.verification_status === "No recorded excursion";
      const s = ships.find(x => x.batch_id === r.batch_code);
      res.innerHTML = `<section class="card ${good ? "ok" : "warn"}"><div class="note ${good ? "ok" : "warn"}"><h2>${u.esc(r.verification_status)}</h2>${good ? "The recorded readings stayed within the allowed range. This does not confirm that the medicine is clinically safe." : "A reading outside the allowed range was recorded. Ask a pharmacist to assess this medicine before use."}</div><p></p>
        ${u.facts([["Batch ID", u.esc(r.batch_code)], ["Product", u.esc(r.product)], ["Medicine type", u.esc(r.drug_type)], ["Highest recorded", u.temp(r.highest_temperature, 2)], ["Lowest recorded", u.temp(r.lowest_temperature, 2)], ["Excursion time", u.mins(r.total_excursion_minutes)], ["Readings checked", r.readings_checked], ["Allowed range", s ? `${u.temp(s.min_temp)} to ${u.temp(s.max_temp)}` : "—"]])}</section>`;
    } catch (e) { res.innerHTML = `<section class="card"><div class="note bad" role="alert"><b>${u.esc(e.message)}</b><br>${e.status === 404 ? "Check the code on the pack. An unverified pack should be shown to a pharmacist." : "The check could not be completed."}</div></section>`; }
  };
  u.$("#form", el).onsubmit = e => { e.preventDefault(); const v = input.value.trim(); if (!v) return;
    if (u.$("#mode", el).value === "ship") { const s = ships.find(x => x.id === +v); if (!s) { res.innerHTML = `<section class="card"><div class="note bad">No shipment with ID ${u.esc(v)}.</div></section>`; return; } verify(s.batch_id); }
    else verify(parseCode(v)); };
  u.$("#scan", el).onclick = async () => {
    const body = u.modal("Scan QR code", `<video playsinline muted></video><p class="sub" id="ss">Waiting for camera permission…</p>`), video = body.querySelector("video"), say = t => body.querySelector("#ss").textContent = t;
    u.$("#dlg").addEventListener("close", stopScan, { once: true });
    try { const m = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }); if (!u.$("#dlg").open) return m.getTracks().forEach(t => t.stop()); stream = m; video.srcObject = m; await video.play(); }
    catch { return say("Camera unavailable. Allow access (page must be on localhost or HTTPS), or type the code instead."); }
    let det = null;
    if ("BarcodeDetector" in window) try { det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch { /* fall back */ }
    if (!det && !window.jsQR) try { await load("https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js"); } catch { return say("Scanner library failed to load. Type the code instead."); }
    say("Point the camera at the QR code.");
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    const loop = async () => { if (!stream) return; let value = null;
      if (video.readyState >= 2) try { if (det) value = (await det.detect(video))[0]?.rawValue; else { c.width = video.videoWidth; c.height = video.videoHeight; g.drawImage(video, 0, 0); value = window.jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data; } } catch { /* keep scanning */ }
      if (value) { stopScan(); u.$("#dlg").close(); u.$("#mode", el).value = "batch"; input.value = parseCode(value); verify(input.value); } else raf = requestAnimationFrame(loop); };
    loop();
  };
  if (ctx.param) { input.value = decodeURIComponent(ctx.param); verify(input.value); }
}
