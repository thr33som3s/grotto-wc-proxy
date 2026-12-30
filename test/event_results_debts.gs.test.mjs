// store/event_results.gs with debts: a "debts" tab, "blocked: debt" in the ledger's pending tab (column I), and an
// arrival that paid a debt kept out of the 3v3nt's count.
import fs from "fs"; import vm from "vm"; import assert from "assert/strict";
const A = "0x" + "a".repeat(40), B = "0x" + "b".repeat(40);
const BURN = "0x3d373231a0a60bb6203fd1a91e3f058100c2244d";
const cfg = { id: "n6", name: "6th day", status: "published", window: { opens: "2026-12-30T05:00:00.000Z", closes: "2026-12-31T04:59:00.000Z" },
  tokens: [{ key: "bulk:214102", role: "burn" }], rules: [{ role: "burn", scope: "group", keys: ["bulk:214102"], n: 10, m: 1, unit: "claims" }] };
const debts = { id: "debts-ledger", kind: "debts", dismissed: [], debts: [
  { id: "d-test-a1", wallet: A, items: [{ key: "bulk:214102", qty: 50 }, { key: "bulk:214119", qty: 40 }], dest: "333burn", event: "4th-day-of-x-mas", eventName: "4th day of x-mas",
    reason: "committed on Dec 28, never sent", createdAt: "2026-12-29T16:00:00.000Z", windowHours: 24, suspended: false, status: "open" },
  { id: "d-test-b1", wallet: B, items: [{ key: "bulk:214102", qty: 5 }], dest: "333burn", reason: "old debt", createdAt: "2026-12-29T16:00:00.000Z", windowHours: 168, suspended: false, status: "open" }] };
const T = (coll, id, from, to, amt, time, tx) => ["base", coll, "x", id, from, to, String(amt), "transfer", "1", time, tx, "e"];
const books = {
  "10hplc8h_AOXz_w9VOxVc9Fg_Tp97Gqg-tNi-dpCzbaQ": {
    events: [["id", "status", "config"], ["n6", "published", JSON.stringify(cfg)], ["debts-ledger", "debts", JSON.stringify(debts)]],
    profiles: [["wallet", "c", "u", "profile_json"], [A, "", "", JSON.stringify({ username: "Deano" })]],
    commitments: [["phase", "wallet", "submitted_at", "payload_json"],
      ["debtseen:d-test-a1", A, "2026-12-29T17:00:00.000Z", "{}"],
      ["debtpay:d-test-a1:1", A, "2026-12-29T17:05:00.000Z", JSON.stringify({ picks: [{ line: 0, key: "bulk:214102", qty: 50 }] })],
      ["event:n6", A, "2026-12-30T06:00:00.000Z", JSON.stringify({ hold: [], cite: [], vault: [], pay: 0, burn: [{ key: "bulk:214102", qty: 70 }] })]],
  },
  "1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM": {
    // 70 of #214102 in night 6's window: 50 pay the debt first, 20 count for night 6
    transfers: [["h"], T("bulk", "214102", A, BURN, 70, "2026-12-30T07:00:00Z", "0xp1")],
    state: [["chain", "b", "c", "last_run_at"], ["base", "1", "", "2026-12-30T08:00:00.000Z"]],
    pending: [["collection", "token_id", "wallet", "owed", "minted", "remaining", "source", "since"], ["univ3rs3", "1225004", A, "90", "0", "90", "4th", "x"], ["univ3rs3", "1225004", B, "5", "0", "5", "4th", "x"]],
  },
  "1s_8-7x5Sq9vnARg1myRKWHnjqjyoj-7QXelol0l8xwQ": { _first: [["token_id", "card_name"], ["214102", "V102"], ["214119", "V119"]] },
};
const sheetOf = (v) => ({ getDataRange: () => ({ getDisplayValues: () => v.map((r) => r.map(String)) }) });
const written = {}, pendingWrites = [];
const mk = (n) => (written[n] = { sh: { clearContents() {}, setFrozenRows() {}, getRange: () => ({ setNumberFormat() { return this; }, setValues: (x) => { written[n].v = x; } }) } }).sh;
const results = { getSheetByName: (n) => (written[n] ? written[n].sh : null), insertSheet: mk };
let maxCols = 8, inserted = 0;   // the real pending tab has 8 columns (A-H)
const ledgerPending = () => { const v = books["1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM"].pending; return { getLastRow: () => v.length,
  getMaxColumns: () => maxCols, insertColumnsAfter: (after, k) => { inserted += k; maxCols += k; },
  getRange: (r, c, n) => { if (c > maxCols) throw new Error("The coordinates of the range are outside the dimensions of the sheet."); return { getDisplayValues: () => v.slice(r - 1, r - 1 + n).map((x) => [String(x[c - 1] || "")]), setValues: (x) => { pendingWrites.push(x); x.forEach((y, i) => { v[r - 1 + i][c - 1] = y[0]; }); } }; } }; };
const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Set, Map, URL,
  SpreadsheetApp: { openById: (id) => ({ getSheets: () => [sheetOf((books[id] || {})._first || [[]])], getSheetByName: (t) => (id === "1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM" && t === "pending" ? ledgerPending() : books[id] && books[id][t] ? sheetOf(books[id][t]) : null) }), getActiveSpreadsheet: () => results },
  Utilities: { formatDate: (d) => new Date(d).toISOString() }, ScriptApp: {} };
vm.createContext(ctx);
const src = fs.readFileSync(new URL("../store/event_results.gs", import.meta.url), "utf8");
// "now": Dec 31 (Deano's 24-hour window from Dec 29 17:00 has passed, and #214119 is still owed)
vm.runInContext(src + "\nDate.now = () => Date.parse('2026-12-31T00:00:00Z'); refreshResults();", ctx);
assert.ok(!Object.keys(written).some((n) => /debts-ledger/.test(n)), "the debts row isn't a 3v3nt tab");
const ev = JSON.parse(JSON.stringify(written["6th day (n6)"].v)).map((r) => r.map(String));
const deano = ev.find((r) => r[0] === "Deano");
assert.deepEqual(deano.slice(3, 9), ["2", "0", "5", "0", "70", "20"], "committed 70, but only the 20 left after the debt count for night 6");
const dt = JSON.parse(JSON.stringify(written.debts.v)).map((r) => r.map(String));
assert.deepEqual(dt[2], ["collector", "wallet", "state", "for 3v3nt", "why", "goes to", "owed (received / committed / total)", "still owed", "created", "told", "due", "settlements signed", "window (hours)"]);
const rowA = dt.find((r) => r[1] === A), rowB = dt.find((r) => r[1] === B);
assert.deepEqual([rowA[0], rowA[2], rowA[3], rowA[5], rowA[6], rowA[7], rowA[11] !== ""], ["Deano", "overdue", "4th day of x-mas", "333burn", "V102: 50 / 50 / 50 | V119: 0 / 0 / 40", "40", true]);
assert.deepEqual([rowB[2], rowB[7], rowB[9]], ["not seen yet", "5", ""]);
const pend = books["1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM"].pending.map((r) => r[8] || "");
assert.deepEqual(pend, ["blocked", "blocked: debt", ""], "only the blocked collector's pending rows are flagged");
assert.equal(inserted, 1, "column I added once, because someone is blocked");
// a second run with nothing changed writes nothing to the pending tab
const before = pendingWrites.length; vm.runInContext("refreshResults();", ctx); assert.equal(pendingWrites.length, before);
// nobody blocked and no column I: nothing added, no error
maxCols = 8; inserted = 0; books["1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM"].pending.forEach((r) => { r.length = 8; });
const ev2 = books["10hplc8h_AOXz_w9VOxVc9Fg_Tp97Gqg-tNi-dpCzbaQ"].events; ev2[2][2] = JSON.stringify({ ...debts, debts: [] });
vm.runInContext("refreshResults();", ctx); assert.equal(inserted, 0);
console.log("3v3nt results script with debts: all passed");
