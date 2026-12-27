// store/events_addition.gs requestSnapshot_: a snapshot is requested for holder claims at the snapshot, and (v67) for
// burn rules with a holder ratio. Runs the Apps Script file with a fake SpreadsheetApp.
import assert from "assert/strict";
import fs from "fs";
import vm from "vm";
const src = fs.readFileSync(new URL("../store/events_addition.gs", import.meta.url), "utf8");
function run(cfg) {
  const rows = [["tab", "at", "status", "taken_at", "rows"]];
  const sh = { appendRow: (r) => rows.push(r), getRange: () => ({ setNumberFormat() {}, setValues: (v) => { rows[1] = v[0]; } }), getDataRange: () => ({ getValues: () => rows }) };
  const ctx = { SpreadsheetApp: { openById: () => ({ getSheetByName: () => sh, insertSheet: () => sh }) }, LockService: {}, JSON };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  ctx.requestSnapshot_(JSON.stringify(cfg));
  return JSON.parse(JSON.stringify(rows.slice(1)));
}
const base = { snapshot: { tab: "snapshot-4th-day-of-x-mas", at: "2026-12-28T04:51:00.000Z" }, roles: { hold: { count: "snapshot" } }, tokens: [{ key: "bulk:1", role: "burn" }] };
assert.deepEqual(run({ ...base, rules: [] }), [], "burn only, no holder ratio: no snapshot");
assert.deepEqual(run({ ...base, rules: [{ role: "burn", keys: ["bulk:1"], holder: { keys: ["univ3rs3:9001"], n: 1, m: 2, per: null } }] }),
  [["snapshot-4th-day-of-x-mas", "2026-12-28T04:51:00.000Z", "pending", "", ""]], "a holder ratio asks for the snapshot");
assert.equal(run({ ...base, tokens: [...base.tokens, { key: "univ3rs3:5", role: "hold" }], rules: [] }).length, 1, "holder claims still do");
console.log("snapshot requests (store): all passed");
