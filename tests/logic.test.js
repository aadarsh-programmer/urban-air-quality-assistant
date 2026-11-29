import test from "node:test";
import assert from "node:assert/strict";
import { levelIndex, validateQuery, validCoords, riskScore, assess, bestWindow, nextHours } from "../src/logic.js";

test("levelIndex follows US EPA breakpoints", () => {
  assert.equal(levelIndex(0), 0); assert.equal(levelIndex(50), 0); assert.equal(levelIndex(51), 1);
  assert.equal(levelIndex(100), 1); assert.equal(levelIndex(101), 2); assert.equal(levelIndex(150), 2);
  assert.equal(levelIndex(200), 3); assert.equal(levelIndex(300), 4); assert.equal(levelIndex(301), 5);
});
test("levelIndex tolerates bad input", () => { assert.equal(levelIndex(NaN), 0); assert.equal(levelIndex(-5), 0); assert.equal(levelIndex(undefined), 0); });

test("validateQuery accepts real city names", () => {
  for (const q of ["Delhi", "São Paulo", "St. John's", "Chennai, Tamil Nadu", "  New   York  "]) assert.ok(validateQuery(q).ok, q);
  assert.equal(validateQuery("  New   York ").value, "New York");
});
test("validateQuery rejects empty, long and unsafe input", () => {
  for (const q of ["", " ", "a", "x".repeat(81), "<script>alert(1)</script>", "a;b", null, undefined]) assert.equal(validateQuery(q).ok, false, String(q));
});
test("validCoords", () => { assert.ok(validCoords(13.08, 80.27)); assert.ok(!validCoords(91, 0)); assert.ok(!validCoords(0, 181)); assert.ok(!validCoords(NaN, 0)); });

test("same AQI is riskier for sensitive people and harder exercise", () => {
  const adultWalk = riskScore({ group: "adult", activity: "walk", minutes: 60 }, 80);
  assert.ok(riskScore({ group: "condition", activity: "walk", minutes: 60 }, 80) > adultWalk);
  assert.ok(riskScore({ group: "adult", activity: "run", minutes: 60 }, 80) > adultWalk);
  assert.ok(riskScore({ group: "adult", activity: "walk", minutes: 120 }, 80) > adultWalk);
});
test("clean air: healthy adult can go, no mask", () => {
  const r = assess({ group: "adult", activity: "walk", minutes: 60 }, 30);
  assert.equal(r.verdict, "go"); assert.equal(r.mask, false);
});
test("AQI 90: adult walks, asthmatic runner is told to adjust or avoid", () => {
  assert.equal(assess({ group: "adult", activity: "walk", minutes: 60 }, 90).verdict, "go");
  const r = assess({ group: "condition", activity: "run", minutes: 60 }, 90);
  assert.ok(["adjust", "avoid"].includes(r.verdict));
});
test("AQI 180 for a runner: move indoors and wear a mask if going out", () => {
  const r = assess({ group: "adult", activity: "run", minutes: 60 }, 180);
  assert.equal(r.verdict, "avoid"); assert.ok(r.mask); assert.ok(r.actions.some(a => /indoors/i.test(a)));
});
test("hazardous air: everyone stays in", () => {
  for (const g of ["adult", "child", "older", "pregnant", "condition"]) assert.equal(assess({ group: g, activity: "rest", minutes: 30 }, 320).verdict, "stay");
});
test("unknown profile values fall back safely", () => { assert.doesNotThrow(() => assess({ group: "x", activity: "y", minutes: 0 }, 60)); });

const mk = vals => vals.map((v, i) => ({ t: `2026-11-29T${String(i + 4).padStart(2, "0")}:00`, v }));
test("bestWindow picks the cleanest block in waking hours", () => {
  const w = bestWindow(mk([200, 180, 90, 80, 150, 160]), 120);
  assert.equal(w.start, "2026-11-29T06:00"); assert.equal(w.avg, 85);
});
test("bestWindow ignores night hours and returns null with no data", () => {
  assert.equal(bestWindow([{ t: "2026-11-29T02:00", v: 10 }], 60), null);
  assert.equal(bestWindow([], 60), null);
});
test("nextHours starts at the current hour and skips nulls", () => {
  const times = ["2026-11-29T09:00", "2026-11-29T10:00", "2026-11-29T11:00"];
  const out = nextHours(times, [50, null, 70], "2026-11-29T10:20");
  assert.deepEqual(out, [{ t: "2026-11-29T11:00", v: 70 }]);
});
