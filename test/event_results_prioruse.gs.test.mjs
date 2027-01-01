// store/event_results.gs scores a prior-use 3v3nt (night 7) with each collector's own ratios (payload.priorUsed).
import fs from "fs"; import vm from "vm"; import assert from "assert/strict";
const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Set, Map, URL };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL("../store/event_results.gs", import.meta.url), "utf8"), ctx);
const ins = ["bulk:23", "bulk:24"];
const raw = { id: "n7", name: "n7", status: "published", window: { opens: "2026-12-31T05:00:00Z", closes: "2027-01-01T04:59:00Z" }, tokens: ins.map((key) => ({ key, role: "burn" })),
  rules: [{ role: "burn", scope: "group", keys: ins, n: 20, m: 1, priorUse: { from: "1st-day-of-x-mas", used: { n: 20, m: 1 }, other: { n: 40, m: 1 }, none: { n: 50, m: 1 }, extra: {} } }] };
ctx.raw = raw;
const r = vm.runInContext(`(function(){ var cfg = cleanEvent(raw, 0).config;
  var a = { burn: [{ key: "bulk:23", qty: 20 }, { key: "bulk:24", qty: 40 }], hold: [], vault: [], cite: [], pay: 0, priorUsed: ["bulk:23"] };
  var n = { burn: [{ key: "bulk:24", qty: 50 }], hold: [], vault: [], cite: [], pay: 0 };
  var sa = { "bulk:23>333burn": { sent: 20 }, "bulk:24>333burn": { sent: 40 } }, sn = { "bulk:24>333burn": { sent: 50 } };
  return [hasPriorUse(cfg), confirmedClaims(personalize(cfg, new Set(a.priorUsed)), a, sa).claims, confirmedClaims(personalize(cfg, new Set([])), n, sn).claims, confirmedClaims(cfg, a, sa).claims]; })()`, ctx);
assert.deepEqual(JSON.parse(JSON.stringify(r)), [true, 2, 1, 3], "own ratios: 20 + 40 → 2; none → 50 → 1 (the base 20:1 would give 3)");
// night 8: a collector with no entry anywhere (priorEntered false) at the none ratio; an entered one with an empty set at "other"
ctx.raw8 = { ...raw, rules: [{ ...raw.rules[0], n: 15, priorUse: { from: ["a-n1", "a-n2"], used: { n: 15, m: 1 }, other: { n: 50, m: 1 }, none: { n: 75, m: 1 }, noneIf: "noEntry", extra: {} } }] };
const r8 = vm.runInContext(`(function(){ var cfg = cleanEvent(raw8, 0).config;
  var p = { burn: [{ key: "bulk:24", qty: 150 }], hold: [], vault: [], cite: [], pay: 0 }, s = { "bulk:24>333burn": { sent: 150 } };
  return [confirmedClaims(personalize(cfg, new Set([]), false), p, s).claims, confirmedClaims(personalize(cfg, new Set([]), true), p, s).claims]; })()`, ctx);
assert.deepEqual(JSON.parse(JSON.stringify(r8)), [2, 3], "no entry: 150/75 = 2; entered (paid only): 150/50 = 3");
console.log("3v3nt results script with prior use: all passed");
