import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDebt, debtStatus, transfersLessDebts, settleFirst, DEBT_WALLETS } from "../api/_lib/debts.js";

const DEANO = "0x46eae0422aa0139c169d1bae3070d77c9291a574", RAZR = "0x173dee1da0a84a122c7b24e81b10653e146e11cd";
const BURN = DEBT_WALLETS["333burn"], VAULT = DEBT_WALLETS["3vault"];
const base = { id: "d-n4-deano", wallet: DEANO, items: [{ key: "bulk:214102", qty: 50 }, { key: "bulk:214119", qty: 40 }], dest: "333burn",
  event: "4th-day-of-x-mas", eventName: "4th day of x-mas", reason: "committed on Dec 28, never sent", createdAt: "2026-12-29T16:00:00Z" };
const tr = (key, from, to, amount, time, tx) => ({ key, from, to, amount, time, tx });

test("cleanDebt: required fields, merging, destinations", () => {
  assert.deepEqual(cleanDebt(base, "x").problems, []);
  const c = cleanDebt({ ...base, items: [{ key: "bulk:1", qty: 2 }, { key: "bulk:1", qty: 3 }, { key: "nope", qty: 9 }, { key: "bulk:2", qty: 0 }] }, "x").debt;
  assert.deepEqual(c.items, [{ key: "bulk:1", qty: 5 }]);
  assert.equal(c.windowHours, 168); assert.equal(c.status, "open"); assert.equal(c.suspended, false);
  assert.deepEqual(cleanDebt({ wallet: "x" }, "x").problems, ["pick the collector who owes", "add at least one token and quantity", "pick where it goes: 333burn, 3vault or a collector", "say why they owe"]);
  assert.equal(cleanDebt({ ...base, dest: RAZR.toUpperCase().replace("0X", "0x") }, "x").debt.dest, RAZR);
  assert.match(cleanDebt({ ...base, dest: DEANO }, "x").problems[0], /themselves/);
});

test("debtStatus: paid by arrivals after creation, oldest first, in parts; seen starts the window; overdue and suspended block", () => {
  const d1 = cleanDebt(base, "x").debt, d2 = cleanDebt({ ...base, id: "d-later", items: [{ key: "bulk:214102", qty: 10 }], createdAt: "2026-12-30T00:00:00Z" }, "x").debt;
  const transfers = [
    tr("bulk:214102", DEANO, BURN, 50, "2026-12-29T05:00:00Z", "0xold"),      // before the debt: doesn't pay it
    tr("bulk:214102", DEANO, BURN, 30, "2026-12-29T17:00:00Z", "0xa"),
    tr("bulk:214102", DEANO, VAULT, 20, "2026-12-29T17:00:00Z", "0xwrongdest"),
    tr("bulk:214102", RAZR, BURN, 20, "2026-12-29T17:00:00Z", "0xsomeoneelse"),
    tr("bulk:214102", DEANO, BURN, 25, "2026-12-30T01:00:00Z", "0xb"),       // 20 to d1 (oldest), 5 to d2
  ];
  let s = debtStatus([d1, d2], {}, transfers, Date.parse("2026-12-30T02:00:00Z"));
  const [a, b] = s.debts;
  assert.deepEqual(a.items.map((x) => [x.paid, x.remaining]), [[50, 0], [0, 40]]);
  assert.equal(a.remaining, 40); assert.equal(a.settled, false); assert.equal(a.state, "not seen yet"); assert.equal(a.blocked, false);
  assert.deepEqual(b.items[0], { key: "bulk:214102", qty: 10, paid: 5, remaining: 5 });
  assert.deepEqual(s.consumed, [{ tx: "0xa", key: "bulk:214102", from: DEANO, to: BURN, amount: 30 }, { tx: "0xb", key: "bulk:214102", from: DEANO, to: BURN, amount: 20 }, { tx: "0xb", key: "bulk:214102", from: DEANO, to: BURN, amount: 5 }]);
  assert.deepEqual([...s.owed.get(DEANO)], [["bulk:214119", 40], ["bulk:214102", 5]]);
  // seen: due 7 days later; past it, blocked
  s = debtStatus([d1], { "d-n4-deano": "2026-12-30T00:00:00Z" }, transfers, Date.parse("2027-01-06T00:00:00Z"));
  assert.equal(s.debts[0].dueAt, "2027-01-06T00:00:00.000Z"); assert.equal(s.debts[0].state, "notified"); assert.equal(s.blocked.size, 0);
  s = debtStatus([d1], { "d-n4-deano": "2026-12-30T00:00:00Z" }, transfers, Date.parse("2027-01-06T00:00:01Z"));
  assert.equal(s.debts[0].state, "overdue"); assert.ok(s.blocked.has(DEANO));
  // a shorter window (24 hours)
  s = debtStatus([{ ...d1, windowHours: 24 }], { "d-n4-deano": "2026-12-30T00:00:00Z" }, transfers, Date.parse("2026-12-31T00:00:01Z"));
  assert.equal(s.debts[0].state, "overdue");
  // suspended: blocked even unseen
  s = debtStatus([{ ...d1, suspended: true }], {}, transfers, Date.parse("2026-12-30T00:00:00Z"));
  assert.equal(s.debts[0].state, "suspended"); assert.ok(s.blocked.has(DEANO));
  // settled: never blocks; cancelled: owes nothing, pays nothing
  const all = [...transfers, tr("bulk:214119", DEANO, BURN, 40, "2026-12-30T01:00:00Z", "0xc")];
  s = debtStatus([d1], { "d-n4-deano": "2026-12-30T00:00:00Z" }, all, Date.parse("2027-02-01T00:00:00Z"));
  assert.equal(s.debts[0].state, "settled"); assert.equal(s.blocked.size, 0); assert.equal(s.owed.size, 0);
  s = debtStatus([{ ...d1, status: "cancelled" }], {}, all, Date.parse("2027-02-01T00:00:00Z"));
  assert.equal(s.debts[0].state, "cancelled"); assert.equal(s.consumed.length, 0); assert.equal(s.owed.size, 0);
});

test("transfersLessDebts: an arrival that paid a debt doesn't also count for a 3v3nt", () => {
  const t = [tr("bulk:214102", DEANO, BURN, 50, "2026-12-29T17:00:00Z", "0xa"), tr("bulk:214101", DEANO, BURN, 50, "2026-12-29T17:00:00Z", "0xa")];
  const left = transfersLessDebts(t, [{ tx: "0xa", key: "bulk:214102", from: DEANO, to: BURN, amount: 30 }]);
  assert.deepEqual(left.map((x) => [x.key, x.amount]), [["bulk:214102", 20], ["bulk:214101", 50]]);
  assert.deepEqual(transfersLessDebts(t, [{ tx: "0xa", key: "bulk:214102", from: DEANO, to: BURN, amount: 50 }]).map((x) => x.key), ["bulk:214101"]);
  assert.equal(transfersLessDebts(t, []), t);
});

test("settleFirst: the owed tokens a collector holds, up to what's owed", () => {
  const owed = new Map([["bulk:214102", 50], ["bulk:214119", 40]]);
  assert.deepEqual(settleFirst(owed, new Map([["bulk:214102", 100], ["bulk:214119", 0]])), [{ key: "bulk:214102", qty: 50 }]);
  assert.deepEqual(settleFirst(owed, new Map([["bulk:214102", 20], ["bulk:214119", 40]])), [{ key: "bulk:214102", qty: 20 }, { key: "bulk:214119", qty: 40 }]);
  assert.deepEqual(settleFirst(owed, new Map()), []);
});
