// The holdings tab read mid-rewrite: an empty read is read again and never cached (Dec 27: collectors told they held nothing).
import test from "node:test";
import assert from "node:assert/strict";
let replies = [], calls = 0;
globalThis.fetch = async () => { calls++; const v = replies.length > 1 ? replies.shift() : replies[0]; return { ok: true, json: async () => ({ values: v }) }; };
const L = await import("../api/_lib/ledger.js");
const H = [["collection", "token_id", "wallet", "balance"]], ROW = ["univ3rs3", "34401", "0x46eae0422aa0139c169d1bae3070d77c9291a574", "3"];

test("an empty holdings read (ledger mid-write) is read again; the real rows come back", async () => {
  L.resetLedgerMemo(); calls = 0; replies = [H, [...H, ROW]];
  const h = await L.readHoldings("k");
  assert.equal(calls, 2); assert.equal(h.length, 1); assert.equal(h[0].balance, 3);
  await L.readHoldings("k"); assert.equal(calls, 2, "the good read is cached");
});
test("still empty after retries: returned empty but not cached, so the next view reads again", async () => {
  L.resetLedgerMemo(); calls = 0; replies = [H];
  assert.deepEqual(await L.readHoldings("k"), []); assert.equal(calls, 3);
  replies = [[...H, ROW]];
  assert.equal((await L.readHoldings("k")).length, 1, "not stuck on the empty read for 2 minutes"); assert.equal(calls, 4);
});
test("other tabs: empty is a normal answer, cached, no retry", async () => {
  L.resetLedgerMemo(); calls = 0; replies = [[["collection", "token_id", "wallet", "owed", "minted", "remaining", "source", "since"]]];
  assert.deepEqual(await L.readPending("k"), []); await L.readPending("k"); assert.equal(calls, 1);
});
test("pending rows flagged 'blocked: debt' (column I) are withheld", async () => {
  L.resetLedgerMemo(); calls = 0;
  replies = [[["collection", "token_id", "wallet", "owed", "minted", "remaining", "source", "since", "blocked"],
    ["univ3rs3", "1225004", "0x46eae0422aa0139c169d1bae3070d77c9291a574", "90", "0", "90", "4th Day of X-Mas", "x", "blocked: debt"],
    ["univ3rs3", "1225004", "0xb1f9da6b807953d90042feb76d369f255a625a37", "340", "0", "340", "4th Day of X-Mas", "x", ""]]];
  const p = await L.readPending("k");
  assert.deepEqual(p.map((r) => [r.wallet.slice(0, 6), r.remaining]), [["0xb1f9", 340]]);
});
