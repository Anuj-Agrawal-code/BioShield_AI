import { api } from "../api.js";
import { session } from "../store.js";
import * as u from "../ui.js";
import { lineChart } from "../charts.js";
import { createForm } from "./shipments.js";
let timer = null;
const st = { interval: 2000, autoPredict: false };
export function stopSim() { clearTimeout(timer); timer = null; }

export default async function (el, ctx) {
  if (!session.ext) { el.innerHTML = u.needExt("The Simulation Lab"); return; }
  const ships = (await api.shipments()).filter(s => /^(BS|DEMO)-/.test(s.batch_id));
  if (!ctx.alive()) return;
  const s = u.choose(ships, ctx.param);
  const newBtn = '<button class="ghost" id="new">Create demo shipment</button>';
  if (!s) { el.innerHTML = u.card("No simulated shipments", newBtn); u.$("#new", el).onclick = () => createForm(r => ctx.go(`#/simulation/${r.shipment_id}`)); return; }
  el.innerHTML = `<section class="card"><div class="bar">${u.picker(ships, s.id)}${newBtn}</div></section>
  <div class="grid wide"><section class="card"><h2>Live temperature</h2><p class="sub">Each step stores one reading, 5 simulated minutes apart.</p><div id="live"></div><div id="chart"></div></section>
  <section class="card"><h2>Controls</h2><p class="sub">Changes apply from the next generated reading.</p>
   <div class="bar"><button id="start">Start</button><button class="ghost" id="one">Generate one reading</button></div><p></p>
   <label class="f">Step every<select id="int">${u.options([1000, 2000, 5000], st.interval, v => v / 1000 + " s")}</select></label><p></p>
   <label><input type="checkbox" id="auto" ${st.autoPredict ? "checked" : ""}> Run model prediction every 3 steps</label><p></p>
   <label class="f">Ambient temperature: <output id="ao"></output><input type="range" id="amb" min="25" max="45" step="1"></label><p></p>
   <div class="bar"><button class="danger" data-e="cooling_failure">Fail cooling</button><button class="ghost" data-e="cooling_restore">Restore cooling</button><button class="ghost" data-e="door_open">Open door</button><button class="ghost" data-e="ice_pack">Add ice packs</button></div><p></p>
   <div class="bar"><label class="f">Delay (min)<input id="delay" type="number" min="5" max="120" step="5" value="30" style="width:100px"></label><button class="ghost" id="addDelay">Add delay</button></div></section></div>
  ${u.card("Event log", '<div id="log"></div>')}`;
  let steps = 0, working = false;
  const refresh = async () => {
    const [list, rs, ev] = await Promise.all([api.shipments(), api.history(s.id), api.events(s.id)]);
    if (!ctx.alive()) return;
    Object.assign(s, list.find(x => x.id === s.id));
    const last = rs.at(-1);
    u.$("#live", el).innerHTML = u.facts([["Temperature", u.temp(last?.temperature, 2)], ["Elapsed", u.mins(last?.elapsed_min)], ["Cooling", last?.cooling_status === 0 ? u.badge("Failed", "bad") : u.badge("Operating", "ok")], ["Excursion", u.mins(last?.excursion_minutes_so_far)], ["Delay", u.mins(s.delay_minutes)], ["Status", u.esc(s.status)]]);
    lineChart(u.$("#chart", el), { height: 280, xLabel: "Elapsed time (min)", yLabel: `Temperature (${u.unit()})`, series: [{ name: "Temperature", color: "var(--blue)", points: rs.map(r => [r.elapsed_min, u.conv(r.temperature)]) }], refs: [{ name: "Maximum limit", y: u.conv(s.max_temp), color: "var(--bad)" }, { name: "Minimum limit", y: u.conv(s.min_temp), color: "var(--purple)" }] });
    u.table(u.$("#log", el), [{ label: "Time", value: e => e.occurred_at, html: e => u.when(e.occurred_at) }, { label: "Event", value: e => e.event_type.replaceAll("_", " ") }, { label: "Value", value: e => e.event_value ?? "pending / —" }], ev, {}, { size: 6, emptyText: "No events yet." });
    const done = s.status !== "In Transit";
    u.$$("#one,#start,[data-e],#addDelay,#amb", el).forEach(b => b.disabled = done);
    if (done) halt();
    const amb = ev.find(e => e.event_type === "ambient")?.event_value ?? last?.ambient_temp ?? 35;
    if (document.activeElement !== u.$("#amb", el)) { u.$("#amb", el).value = amb; u.$("#ao", el).textContent = Math.round(amb) + " °C"; }
  };
  const halt = () => { stopSim(); const b = u.$("#start", el); if (b) b.textContent = "Start"; };
  const once = async () => {
    if (working) return; working = true;
    try { await api.simStep(s.id); steps++;
      if (st.autoPredict && steps % 3 === 0) { try { const r = await api.predict(s.id); u.toast(`Model risk: ${u.pct(r.risk_probability)}`, r.risk_flag ? "bad" : "ok"); } catch (e) { u.toast(e.message, "warn"); } }
      await refresh();
    } finally { working = false; }
  };
  const run = () => { timer = setTimeout(async () => { try { await once(); } catch (e) { u.toast(e.message, "bad"); halt(); return; } if (timer && ctx.alive()) run(); }, st.interval); };
  const send = (type, value) => api.simEvent(s.id, type, value).then(async () => { u.toast(`${type.replaceAll("_", " ")} recorded.`, "ok"); await refresh(); }).catch(e => u.toast(e.message, "bad"));
  await refresh();
  if (!ctx.alive()) return;
  u.$("#pick", el).onchange = e => ctx.go(`#/simulation/${e.target.value}`);
  u.$("#new", el).onclick = () => { halt(); createForm(r => ctx.go(`#/simulation/${r.shipment_id}`)); };
  u.$("#start", el).onclick = e => { if (timer) halt(); else { e.target.textContent = "Stop"; run(); } };
  u.$("#one", el).onclick = e => u.busy(e.currentTarget, once).then(refresh);
  u.$("#int", el).onchange = e => st.interval = +e.target.value;
  u.$("#auto", el).onchange = e => st.autoPredict = e.target.checked;
  u.$("#amb", el).oninput = e => u.$("#ao", el).textContent = e.target.value + " °C";
  u.$("#amb", el).onchange = e => send("ambient", +e.target.value);
  u.$$("[data-e]", el).forEach(b => b.onclick = () => send(b.dataset.e));
  u.$("#addDelay", el).onclick = () => send("delay", +u.$("#delay", el).value);
}
