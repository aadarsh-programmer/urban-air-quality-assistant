/** UI layer: reads the form, calls api.js and logic.js, writes results with textContent only. */
import { LEVEL_NAMES, GROUPS, ACTIVITIES, DURATIONS, POLLUTANTS, validateQuery, assess, bestWindow, nextHours, levelIndex } from "./logic.js";
import { geocode, fetchAir } from "./api.js";

const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const state = { place: null, air: null };

function setStatus(msg, isErr = false) { const s = $("#status"); s.textContent = msg; s.classList.toggle("err", isErr); }
const friendly = e => e.name === "AbortError" ? null : (e instanceof TypeError ? "Can’t reach the data service. Check your connection and try again." : e.message);

function fillSelect(sel, items, fmt) {
  items.forEach(([k, v]) => { const o = el("option", null, fmt(v)); o.value = k; sel.appendChild(o); });
}
function readProfile() {
  return { group: $("#group").value, activity: $("#activity").value, minutes: Number($("#minutes").value) };
}
function saveProfile() { try { localStorage.setItem("uaqa.profile", JSON.stringify(readProfile())); } catch { /* storage may be unavailable */ } }
function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem("uaqa.profile") ?? "null");
    if (p && GROUPS[p.group]) $("#group").value = p.group;
    if (p && ACTIVITIES[p.activity]) $("#activity").value = p.activity;
    if (p && DURATIONS.includes(p.minutes)) $("#minutes").value = String(p.minutes);
  } catch { /* ignore corrupt storage */ }
}

async function runSearch(raw) {
  const v = validateQuery(raw);
  if (!v.ok) return setStatus(v.error, true);
  $("#choices").hidden = true;
  setStatus(`Looking up “${v.value}”…`);
  try {
    const places = await geocode(v.value);
    if (!places.length) return setStatus(`No place found for “${v.value}”. Check the spelling or try a larger nearby city.`, true);
    if (places.length > 1) {
      const box = $("#choices"); box.replaceChildren(el("span", null, "Other matches:"));
      places.slice(1).forEach(p => { const b = el("button", null, p.label); b.type = "button"; b.addEventListener("click", () => { box.hidden = true; loadPlace(p); }); box.appendChild(b); });
      box.hidden = false;
    }
    await loadPlace(places[0]);
  } catch (e) { const m = friendly(e); if (m) setStatus(m, true); }
}

async function loadPlace(p) {
  setStatus(`Fetching air quality for ${p.label}…`);
  try {
    const air = await fetchAir(p.lat, p.lon);
    if (air?.current?.us_aqi == null) return setStatus("No air quality data is available here yet. Try a larger nearby city.", true);
    state.place = p; state.air = air; setStatus(""); render();
    $("#verdict-title").focus();
  } catch (e) { const m = friendly(e); if (m) setStatus(m, true); }
}

function render() {
  const { place, air } = state; if (!air) return;
  const profile = readProfile(), c = air.current, aqi = Math.round(c.us_aqi);
  const hours = nextHours(air.hourly.time, air.hourly.us_aqi, c.time);
  const a = assess(profile, aqi);

  const band = $("#band"); band.className = `band lvl-${a.level}`;
  $("#aqi").textContent = aqi; $("#cat").textContent = LEVEL_NAMES[a.level];
  $("#where").textContent = `${place.label} · updated ${c.time.replace("T", " ")} local time`;

  const card = $("#verdict"); card.className = `verdict v-${a.verdict}`;
  $("#verdict-title").textContent = a.title; $("#verdict-sum").textContent = a.summary;
  const list = $("#actions"); list.replaceChildren(...a.actions.map(t => el("li", null, t)));
  $("#profile-line").textContent = `For: ${GROUPS[profile.group].label} · ${ACTIVITIES[profile.activity].label.toLowerCase()} · ${profile.minutes} min`;

  const best = $("#best"), w = bestWindow(hours, profile.minutes);
  if (!w) best.textContent = "No clear window found in waking hours (5 am to 10 pm).";
  else {
    const now = hours[0] && bestWindow(hours.slice(0, Math.ceil(profile.minutes / 60)), profile.minutes, 0, 24);
    const hh = t => t.slice(11, 16);
    best.textContent = `Cleanest ${profile.minutes}-minute slot: starting ${hh(w.start)} (average AQI about ${Math.round(w.avg)}).` +
      (now && w.start === now.start ? " That is right now." : "");
  }
  drawChart(hours);
  fillTable(hours);

  const pol = $("#pol"); pol.replaceChildren();
  POLLUTANTS.forEach(p => {
    const v = c[p.key], row = el("div", "row"), track = el("div", "track"), fill = el("div", "fill");
    if (v != null) { fill.style.width = `${Math.min(100, v / p.ref * 100)}%`; if (v > p.ref) fill.classList.add("over"); }
    track.appendChild(fill);
    const name = el("div"); name.append(el("b", null, p.label), el("span", "note", ` ${p.note}`));
    row.append(name, track, el("div", "val", v == null ? "no data" : `${Math.round(v * 10) / 10} µg/m³ · ${Math.round(v / p.ref * 100)}% of limit`));
    pol.appendChild(row);
  });
  $("#out").hidden = false;
}

function drawChart(h) {
  const svg = $("#chart"); svg.replaceChildren(); if (!h.length) return;
  const W = 720, H = 220, pl = 34, pr = 8, pt = 10, pb = 28, n = h.length;
  const max = Math.max(100, ...h.map(x => x.v)) * 1.1, bw = (W - pl - pr) / n, NS = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs, txt) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
  [0, 50, 100, 150, 200, 300].filter(g => g <= max).forEach(g => {
    const y = pt + (H - pt - pb) * (1 - g / max);
    mk("line", { x1: pl, x2: W - pr, y1: y, y2: y, class: "grid" }); mk("text", { x: pl - 6, y: y + 4, "text-anchor": "end" }, g);
  });
  h.forEach((x, i) => {
    const bh = (H - pt - pb) * x.v / max, lv = levelIndex(x.v);
    const r = mk("rect", { x: pl + i * bw + 1.5, y: H - pb - bh, width: Math.max(2, bw - 3), height: bh, rx: 2, class: `bar lvl-${lv}` });
    const t = document.createElementNS(NS, "title"); t.textContent = `${x.t.slice(11, 16)} · AQI ${Math.round(x.v)} · ${LEVEL_NAMES[lv]}`; r.appendChild(t);
    if (i % 4 === 0) mk("text", { x: pl + i * bw + bw / 2, y: H - 8, "text-anchor": "middle" }, `${x.t.slice(11, 13)}:00`);
  });
}
function fillTable(h) {
  const body = $("#tbody"); body.replaceChildren(...h.map(x => { const tr = el("tr"); tr.append(el("td", null, x.t.slice(11, 16)), el("td", null, String(Math.round(x.v))), el("td", null, LEVEL_NAMES[levelIndex(x.v)])); return tr; }));
}

function init() {
  fillSelect($("#group"), Object.entries(GROUPS), g => g.label);
  fillSelect($("#activity"), Object.entries(ACTIVITIES), a => a.label);
  fillSelect($("#minutes"), DURATIONS.map(d => [String(d), d]), d => d >= 60 ? `${d / 60} hour${d > 60 ? "s" : ""}` : `${d} minutes`);
  $("#activity").value = "walk"; $("#minutes").value = "60";
  loadProfile();
  $("#f").addEventListener("submit", e => { e.preventDefault(); runSearch($("#q").value); });
  ["group", "activity", "minutes"].forEach(id => $("#" + id).addEventListener("change", () => { saveProfile(); render(); }));
  $("#geo").addEventListener("click", () => {
    if (!navigator.geolocation) return setStatus("Your browser doesn’t support location. Search for a city instead.", true);
    setStatus("Waiting for your location…");
    navigator.geolocation.getCurrentPosition(p => loadPlace({ lat: p.coords.latitude, lon: p.coords.longitude, label: "Your location" }),
      () => setStatus("Location permission was denied. Search for a city instead.", true), { timeout: 10000 });
  });
  runSearch("Delhi");
}
init();
