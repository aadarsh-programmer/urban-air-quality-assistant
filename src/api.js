/** Network layer: Open-Meteo only, with a short cache and cancellation of stale requests. */
import { validCoords } from "./logic.js";

const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const AIR = "https://air-quality-api.open-meteo.com/v1/air-quality";
const TTL_MS = 10 * 60 * 1000;
const cache = new Map();
let controller = null;

async function getJSON(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  controller?.abort();
  controller = new AbortController();
  const res = await fetch(url, { signal: controller.signal, referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`The data service returned an error (${res.status}).`);
  const data = await res.json();
  cache.set(url, { at: Date.now(), data });
  return data;
}

export async function geocode(name) {
  const d = await getJSON(`${GEO}?name=${encodeURIComponent(name)}&count=5&language=en&format=json`);
  return (d.results ?? []).filter(p => validCoords(p.latitude, p.longitude)).map(p => ({
    lat: p.latitude, lon: p.longitude, label: [p.name, p.admin1, p.country].filter(Boolean).join(", ")
  }));
}

export async function fetchAir(lat, lon) {
  if (!validCoords(lat, lon)) throw new Error("Those coordinates are not valid.");
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4),
    current: "us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide,carbon_monoxide",
    hourly: "us_aqi", forecast_days: "2", timezone: "auto"
  });
  return getJSON(`${AIR}?${q}`);
}
