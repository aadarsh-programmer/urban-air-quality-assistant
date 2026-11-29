/** Pure decision logic. No DOM, no network, so it is fully unit-testable. */

export const LEVEL_NAMES = ["Good", "Moderate", "Unhealthy for sensitive groups", "Unhealthy", "Very unhealthy", "Hazardous"];
const LEVEL_MAX = [50, 100, 150, 200, 300, Infinity]; // US EPA AQI breakpoints

/** @param {number} aqi @returns {number} index 0..5 into LEVEL_NAMES */
export function levelIndex(aqi) {
  if (!Number.isFinite(aqi) || aqi < 0) return 0;
  return LEVEL_MAX.findIndex(max => aqi <= max);
}

/** Who the advice is for. `sensitive` groups get stricter thresholds. */
export const GROUPS = {
  adult:     { label: "Healthy adult",                      sensitive: false },
  child:     { label: "Child",                              sensitive: true  },
  older:     { label: "Older adult (65+)",                  sensitive: true  },
  pregnant:  { label: "Pregnant",                           sensitive: true  },
  condition: { label: "Asthma, heart or lung condition",    sensitive: true  }
};

/** `exertion` raises breathing rate, so the same air is riskier. */
export const ACTIVITIES = {
  walk:    { label: "Walk or errands",        exertion: 1 },
  commute: { label: "Commute (bike or bus)",  exertion: 1 },
  run:     { label: "Run, cycle or workout",  exertion: 2 },
  rest:    { label: "Sit outside / airing out", exertion: 0 }
};

export const DURATIONS = [30, 60, 120];

export const POLLUTANTS = [
  { key: "pm2_5", label: "PM2.5", ref: 15,   note: "fine particles" },
  { key: "pm10",  label: "PM10",  ref: 45,   note: "coarse dust" },
  { key: "nitrogen_dioxide", label: "NO₂", ref: 25,   note: "traffic exhaust" },
  { key: "ozone", label: "Ozone", ref: 100,  note: "smog gas" },
  { key: "sulphur_dioxide",  label: "SO₂", ref: 40,   note: "industry and fuel" },
  { key: "carbon_monoxide",  label: "CO",  ref: 4000, note: "combustion" }
]; // ref = WHO 2021 24-hour guideline, µg/m³

/** Reject empty, oversized or odd-character city queries before any request is made. */
export function validateQuery(raw) {
  const q = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (q.length < 2) return { ok: false, error: "Enter at least 2 characters." };
  if (q.length > 80) return { ok: false, error: "That name is too long. Use 80 characters or fewer." };
  if (!/^[\p{L}\p{M}\p{N} .,'’()-]+$/u.test(q)) return { ok: false, error: "Use letters, numbers and basic punctuation only." };
  return { ok: true, value: q };
}

export function validCoords(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/**
 * Personalised risk score: AQI, plus exertion, plus sensitivity, plus long exposure.
 * Assumed weights (see README): +10 walking, +30 hard exercise, +40 if sensitive, +10 if 2 h or more.
 */
const EXERTION_POINTS = [0, 10, 30];
export function riskScore(profile, aqi) {
  const g = GROUPS[profile.group] ?? GROUPS.adult;
  const a = ACTIVITIES[profile.activity] ?? ACTIVITIES.walk;
  return aqi + EXERTION_POINTS[a.exertion] + (g.sensitive ? 40 : 0) + (profile.minutes >= 120 ? 10 : 0);
}

/** Turn a profile plus the current AQI into a decision with concrete actions. */
export function assess(profile, aqi) {
  const g = GROUPS[profile.group] ?? GROUPS.adult;
  const a = ACTIVITIES[profile.activity] ?? ACTIVITIES.walk;
  const score = riskScore(profile, aqi);
  const mask = aqi >= 150 || (g.sensitive && aqi >= 100);
  const actions = [];
  let verdict, title, summary;

  if (score <= 50) {
    verdict = "go"; title = "Good to go";
    summary = "Air is clean for what you plan to do.";
  } else if (score <= 100) {
    verdict = "go"; title = "Good to go";
    summary = "Air is acceptable. Most people will not notice an effect.";
    if (g.sensitive) actions.push("Watch for coughing or tightness and ease off if it starts.");
  } else if (score <= 150) {
    verdict = "adjust"; title = "Go, with changes";
    summary = "Air is borderline for this activity and person.";
    actions.push("Shorten the outing or keep the pace easy.", "Avoid busy roads; choose parks or side streets.");
  } else if (score <= 220) {
    verdict = "avoid"; title = "Better to skip it outdoors";
    summary = "Air is likely to irritate the lungs at this effort.";
    actions.push(a.exertion >= 2 ? "Move the workout indoors." : "Postpone non-essential outdoor trips.");
  } else {
    verdict = "stay"; title = "Stay indoors";
    summary = "Air is unhealthy for this person at any effort.";
    actions.push("Keep windows closed and run an air purifier if you have one.");
  }
  if (mask) actions.push("If you must go out, wear a fitted N95/FFP2 mask. Cloth and surgical masks do little against fine particles.");
  if (g.sensitive && verdict !== "go") actions.push("Keep reliever medicine with you and seek help if breathing becomes difficult.");
  return { verdict, title, summary, actions, mask, score, level: levelIndex(aqi) };
}

/**
 * Find the cleanest block of `minutes` (rounded up to whole hours) among waking hours.
 * @param {{t:string, v:number}[]} hours local-time ISO strings with AQI
 * @returns {{start:string, end:string, avg:number}|null}
 */
export function bestWindow(hours, minutes, from = 5, to = 22) {
  const n = Math.max(1, Math.ceil(minutes / 60));
  const ok = h => { const hr = Number(h.t.slice(11, 13)); return Number.isFinite(h.v) && hr >= from && hr < to; };
  let best = null;
  for (let i = 0; i + n <= hours.length; i++) {
    const w = hours.slice(i, i + n);
    if (!w.every(ok)) continue;
    const avg = w.reduce((s, h) => s + h.v, 0) / n;
    if (!best || avg < best.avg) best = { start: w[0].t, end: w[n - 1].t, avg };
  }
  return best;
}

/** Next 24 hourly values starting at the current hour. */
export function nextHours(times, values, nowIso, count = 24) {
  const from = nowIso.slice(0, 13) + ":00";
  let i0 = times.findIndex(t => t >= from);
  if (i0 < 0) i0 = 0;
  const out = [];
  for (let i = i0; i < Math.min(i0 + count, times.length); i++) if (values[i] != null) out.push({ t: times[i], v: values[i] });
  return out;
}
