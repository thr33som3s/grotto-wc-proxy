import { test } from "node:test"; import assert from "node:assert/strict";
import { rowsFromTransfer, derive, ZERO } from "./core.mjs";
const U = "0xb20b9fb2657bc527cc8a5cb707071095113cab3b", B = "0x2e199bc11fa4c8918792da731328412eed861ab2";
const A = "0x00000000000000000000000000000000000000aa", Bw = "0x00000000000000000000000000000000000000bb";
const ev = (o) => ({ blockNum: "0x10", hash: "0xh", uniqueId: o.u || "0xh:log:1", metadata: { blockTimestamp: "2026-01-01T00:00:00Z" }, rawContract: { address: o.c || U }, ...o });
test("1155 batch -> one row per token; mint/transfer/burn typed", () => {
  const mint = rowsFromTransfer("ethereum", ev({ from: ZERO, to: A, erc1155Metadata: [{ tokenId: "0x4ca91", value: "0xa" }, { tokenId: "0x4ca92", value: "0x5" }] }));
  assert.equal(mint.length, 2); assert.equal(mint[0][3], "314001"); assert.equal(mint[0][6], "10"); assert.equal(mint[0][7], "mint");
  const burn = rowsFromTransfer("ethereum", ev({ from: A, to: "0x000000000000000000000000000000000000dEaD", erc1155Metadata: [{ tokenId: "0x4ca91", value: "0x2" }] }));
  assert.equal(burn[0][7], "burn");
  assert.deepEqual(rowsFromTransfer("ethereum", ev({ c: "0x1111111111111111111111111111111111111111", from: A, to: Bw, erc721TokenId: "0x1" })), []);
});
test("derive: balances, burns excluded from holdings, supply counts", () => {
  const rows = [
    ...rowsFromTransfer("ethereum", ev({ from: ZERO, to: A, erc1155Metadata: [{ tokenId: "0x4ca91", value: "0xa" }] })),
    ...rowsFromTransfer("ethereum", ev({ from: A, to: Bw, erc1155Metadata: [{ tokenId: "0x4ca91", value: "0x3" }] })),
    ...rowsFromTransfer("ethereum", ev({ from: A, to: "0x000000000000000000000000000000000000dead", erc1155Metadata: [{ tokenId: "0x4ca91", value: "0x2" }] })),
    ...rowsFromTransfer("base", ev({ c: B, from: ZERO, to: Bw, erc1155Metadata: [{ tokenId: "0x1ee241", value: "0x1" }] })),
    ...rowsFromTransfer("base", ev({ c: B, from: Bw, to: ZERO, erc1155Metadata: [{ tokenId: "0x1ee241", value: "0x1" }] })),
  ];
  const { holdings, supply } = derive(rows);
  assert.deepEqual(holdings, [["univ3rs3", "314001", A, "5"], ["univ3rs3", "314001", Bw, "3"]]);
  assert.deepEqual(supply, [["univ3rs3", "314001", "10", "2", "8", 2], ["bulk", "2024001", "1", "1", "0", 0]]);
});
import { pendingProgress } from "./core.mjs";
test("pendingProgress: only mints to that wallet, of that token, since tagging, count down; never below zero", () => {
  const C = "0x" + "c".repeat(40);
  const tr = (type, from, to, amt, time, id = "14001") => ["ethereum", "univ3rs3", U, id, from, to, String(amt), type, 1, time, "0x", "e"];
  const pend = [["univ3rs3", "14001", A, 5, "", "", "friday the 13th x3", "2026-11-14T00:00:00Z"], ["univ3rs3", "14001", Bw, 2, "", "", "friday the 13th x3", "2026-11-14T00:00:00Z"],
    ["univ3rs3", "14001", C, 1, "", "", "friday the 13th x3", "2026-11-14T00:00:00Z"]];
  const rows = [tr("mint", ZERO, A, 3, "2026-11-15T00:00:00Z"), tr("transfer", A, Bw, 1, "2026-11-15T01:00:00Z"),   // a transfer: not counted
    tr("mint", ZERO, Bw, 9, "2026-11-15T02:00:00Z"), tr("mint", ZERO, C, 1, "2026-11-13T00:00:00Z"),                 // before tagging: not counted
    tr("mint", ZERO, A, 1, "2026-11-15T00:00:00Z", "14002")];                                                          // another token: not counted
  assert.deepEqual(pendingProgress(pend, rows).map((r) => r.slice(3, 6)), [[5, 3, 2], [2, 2, 0], [1, 0, 1]]);
});
import { holdingsAt, dueSnapshots } from "./core.mjs";
test("holdingsAt: only transfers at or before the moment count", () => {
  const r = (to, amt, time, from = ZERO) => ["ethereum", "univ3rs3", U, "93009", from, to, String(amt), from === ZERO ? "mint" : "transfer", 1, time, "0x", "e"];
  const rows = [r(A, 3, "2026-11-13T16:00:00Z"), r(Bw, 1, "2026-11-13T16:30:23Z", A), r(Bw, 1, "2026-11-13T16:30:22Z", A)];
  assert.deepEqual(holdingsAt(rows, "2026-11-13T16:30:22Z"), [["univ3rs3", "93009", A, "2"], ["univ3rs3", "93009", Bw, "1"]]);
  assert.deepEqual(holdingsAt(rows, "2026-11-13T15:00:00Z"), []);
});
test("dueSnapshots: a minute after its time, once both chains are recorded past it; valid tab; not yet taken", () => {
  const now = Date.parse("2026-11-13T17:00:00Z"), chains = { ethereum: "2026-11-13T16:59:00Z", base: "2026-11-13T16:59:30Z" };
  const reqs = [{ tab: "snapshot-a", at: "2026-11-13T16:30:00Z" }, { tab: "snapshot-b", at: "2026-11-13T16:55:00Z" },
    { tab: "snapshot-c", at: "2026-11-13T16:00:00Z", status: "taken" }, { tab: "holdings", at: "2026-11-13T16:00:00Z" }];
  assert.deepEqual(dueSnapshots(reqs, now, chains).map((r) => r.tab), ["snapshot-a", "snapshot-b"]);
  // a minute's grace, and both chains recorded past the time
  assert.deepEqual(dueSnapshots([{ tab: "snapshot-d", at: "2026-11-13T16:59:30Z" }], now, chains).map((r) => r.tab), []);
  assert.deepEqual(dueSnapshots([{ tab: "snapshot-e", at: "2026-11-13T16:59:10Z" }], now, chains).map((r) => r.tab), []);   // ethereum only through 16:59:00
  assert.deepEqual(dueSnapshots(reqs, now, { ethereum: "2026-11-13T16:20:00Z" }).map((r) => r.tab), []);
});
import { snapshotRows } from "./core.mjs";
test("snapshotRows: on chain at that second, plus what was still pending to each wallet then", () => {
  const C = "0x" + "c".repeat(40);
  const tr = (type, from, to, amt, time, id = "13036") => ["ethereum", "univ3rs3", U, id, from, to, String(amt), type, 1, time, "0x", "e"];
  const pend = [["univ3rs3", "13036", A, "5", "", "", "f13", "2026-11-14T22:40:00Z"], ["univ3rs3", "13036", Bw, "2", "", "", "f13", "2026-11-14T22:40:00Z"],
    ["univ3rs3", "13036", C, "4", "", "", "later", "2026-12-01T00:00:00Z"]];
  const rows = [tr("mint", ZERO, A, 3, "2026-11-29T10:00:00Z"), tr("mint", ZERO, Bw, 2, "2026-11-29T12:00:00Z"), tr("mint", ZERO, A, 9, "2026-11-28T00:00:00Z", "93009")];
  assert.deepEqual(snapshotRows(rows, pend, "2026-11-29T11:00:00Z"), [["univ3rs3", "13036", A, "5"], ["univ3rs3", "13036", Bw, "2"], ["univ3rs3", "93009", A, "9"]],
    "A: 3 minted + 2 still pending; B: 2 still pending (its mint comes after); C's row starts later");
  assert.deepEqual(snapshotRows(rows, pend, "2026-11-29T13:00:00Z").filter((r) => r[1] === "13036"), [["univ3rs3", "13036", A, "5"], ["univ3rs3", "13036", Bw, "2"]], "after both mints: all on chain, same totals");
});
