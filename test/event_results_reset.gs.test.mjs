// Results script with a reset (v65): the reset burn shows as its own line, earns nothing itself, and its arrival at
// 333burn is tracked like any burn. Runs store/event_results.gs as Apps Script would.
import fs from "fs"; import vm from "vm"; import assert from "assert/strict";
import * as E from "../api/_lib/events.js";
const A = "0x" + "a".repeat(40), B = "0x" + "b".repeat(40), C = "0x" + "c".repeat(40);
const BURN = "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", VAULT = "0xe5a97ce51460114e13b632df211896c663cbae76";
const cfg = { id: "gourd-x", name: "Gourd Night 4", status: "published", window: { opens: "2026-11-28T17:00:00.000Z", closes: "2026-11-29T04:59:00.000Z" },
  tokens: [{ key: "univ3rs3:317004", role: "burn" }, { key: "univ3rs3:317006", role: "burn" }],
  roles: { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 } },
  rules: [{ role: "burn", scope: "group", keys: ["univ3rs3:317004", "univ3rs3:317006"], n: 3, m: 1, unit: "claims" }],
  exclude: [{ from: "gourd-n1", roles: ["burn"] }], resets: [{ from: "gourd-n1", keys: ["univ3rs3:70071"], perStep: 1 }] };
const draft = { ...cfg, id: "a-draft", name: "draft", status: "draft" };
const pay = { a: { hold: [], cite: [], burn: [{ key: "univ3rs3:70071", qty: 2 }, { key: "univ3rs3:317004", qty: 6 }], vault: [], pay: 0 },
  b: { hold: [], cite: [], burn: [{ key: "univ3rs3:317006", qty: 3 }], vault: [], pay: 0 } };
const T = (coll, id, from, to, amt, time, tx) => ["ethereum", coll, "x", id, from, to, String(amt), "transfer", "1", time, tx, "e"];
const books = {
  "10hplc8h_AOXz_w9VOxVc9Fg_Tp97Gqg-tNi-dpCzbaQ": {
    events: [["id", "status", "config"], ["gourd-x", "published", JSON.stringify(cfg)], ["a-draft", "draft", JSON.stringify(draft)]],
    profiles: [["wallet", "c", "u", "profile_json"], [A, "", "", JSON.stringify({ username: "crouton" })]],
    commitments: [["phase", "wallet", "submitted_at", "payload_json"], ["event:gourd-x", A, "2026-11-28T17:05:00.000Z", JSON.stringify(pay.a)],
      ["event:gourd-x", B, "2026-11-28T17:09:00.000Z", JSON.stringify(pay.b)], ["event:gourd-x-test", C, "2026-11-28T17:01:00.000Z", JSON.stringify(pay.b)]],
  },
  "1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM": {
    transfers: [["h"], T("univ3rs3", "70071", A, BURN, 2, "2026-11-28T17:10:00Z", "0xr1"), T("univ3rs3", "317004", A, BURN, 6, "2026-11-28T17:11:00Z", "0xr2")],
    state: [["chain", "b", "c", "last_run_at"], ["ethereum", "1", "", "2026-11-28T18:00:00.000Z"]],
    "snapshot-gourd-x": [["c", "i", "w", "b"], ["univ3rs3", "93009", A, "4"], ["univ3rs3", "93009", C, "1"], ["univ3rs3", "1010", C, "9"]],
  },
};
const meta = (rows) => [["token_id", "card_name"], ...rows];
for (const [id, rows] of Object.entries({ "1qnlN5EHwSn71bjMFKCu9y71DUdNnkvcVda6AA2HPi-s": [["317004", "Gourd DGSST1"], ["317006", "Gourd DGSST3"], ["70071", "MM006"], ["93009", "Stan #009A"]],
  "1fmYevh7PteIB8VD7u7MstffY8ZR6qK6BgKrgUEVVQRU": [["1033", "thr33zi3s #1033"]], "1aWO-XB7n409h2_9xoVq9f8q72kU3t7L2PsVYWPK8S9o": [["9", "thr33zi3s #0009"]] })) books[id] = { _first: meta(rows) };
const sheetOf = (v) => ({ getDataRange: () => ({ getDisplayValues: () => v.map((r) => r.map(String)) }) });
const written = {};
const results = { getSheetByName: (n) => written[n] ? written[n].sh : null, insertSheet: (n) => { written[n] = { sh: { clearContents() {}, setFrozenRows() {}, getRange: () => ({ setNumberFormat() { return this; }, setValues: (v) => { written[n].v = v; } }) } }; return written[n].sh; } };
const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Set, Map, URL,
  SpreadsheetApp: { openById: (id) => ({ getSheets: () => [sheetOf(books[id]._first)], getSheetByName: (t) => books[id] && books[id][t] ? sheetOf(books[id][t]) : null }), getActiveSpreadsheet: () => results },
  Utilities: { formatDate: (d) => new Date(d).toISOString() }, ScriptApp: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL("../store/event_results.gs", import.meta.url), "utf8") + "\nrefreshResults();", ctx);
const tabs = Object.keys(written);
assert.deepEqual(tabs, ["Gourd Night 4 (gourd-x)"]);
const v = JSON.parse(JSON.stringify(written[tabs[0]].v)).map((r) => r.map(String));
const row = (first) => v.find((r) => r[0] === first);
const sentA = { "univ3rs3:70071>333burn": { sent: 2 }, "univ3rs3:317004>333burn": { sent: 6 } };
const cA = E.confirmedClaims(E.cleanEvent(cfg, 0).config, E.cleanPayload(pay.a), sentA);
assert.equal(cA.claims, 2, "6 inserts at 3 → 1; the reset burn earns nothing itself");
assert.deepEqual(row("crouton").slice(3, 9), ["2", "0", "0", "0", "8", "8"], "sends committed and arrived include the reset burn");
const det = v.filter((r) => r[0] === "crouton" && r[2]);
assert.ok(det.some((r) => r[2] === "reset burn" && r[3] === "reset gourd-n1: MM006" && r[4] === "2" && r[5] === "1 per step · 2 steps: 50%" && r[6] === "0" && r[8] === "2" && r[9] === "0xr1"), JSON.stringify(det));
assert.ok(det.some((r) => r[2] === "burn" && r[3] === "group A: Gourd DGSST1" && r[4] === "6" && r[6] === "2" && r[8] === "6"));
console.log("3v3nt results script with a reset: all passed");
