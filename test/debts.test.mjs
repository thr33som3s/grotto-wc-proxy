import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDebt, debtStatus, transfersLessDebts, settlementPlan, checkPicks, settleMessage, DEBT_WALLETS } from "../api/_lib/debts.js";

const DEANO = "0x46eae0422aa0139c169d1bae3070d77c9291a574", RAZR = "0x173dee1da0a84a122c7b24e81b10653e146e11cd";
const BURN = DEBT_WALLETS["333burn"], VAULT = DEBT_WALLETS["3vault"];
const INS = ["bulk:214100", "bulk:214101", "bulk:214102", "bulk:214108"];
const base = { id: "d-n4-deano", wallet: DEANO, items: [{ group: true, keys: INS, except: ["bulk:214102"], qty: 50, label: "any 50 inserts", from: "1st-day-of-x-mas" }, { key: "bulk:214119", qty: 40 }],
  dest: "333burn", event: "4th-day-of-x-mas", eventName: "4th day of x-mas", reason: "committed on Dec 28, never sent", createdAt: "2026-12-29T16:00:00Z" };
const tr = (key, from, to, amount, time, tx) => ({ key, from, to, amount, time, tx });

test("cleanDebt: exact and group lines, exclusions, required fields", () => {
  const { debt, problems } = cleanDebt(base, "x");
  assert.deepEqual(problems, []);
  assert.deepEqual(debt.items[0], { group: true, keys: ["bulk:214100", "bulk:214101", "bulk:214108"], except: ["bulk:214102"], qty: 50, label: "any 50 inserts", from: "1st-day-of-x-mas" });
  assert.deepEqual(debt.items[1], { key: "bulk:214119", qty: 40 });
  assert.deepEqual(cleanDebt({ ...base, items: [{ key: "bulk:1", qty: 2 }, { key: "bulk:1", qty: 3 }, { key: "nope", qty: 9 }] }, "x").debt.items, [{ key: "bulk:1", qty: 5 }]);
  assert.match(cleanDebt({ ...base, items: [{ group: true, keys: ["bulk:1"], except: ["bulk:1"], qty: 5 }] }, "x").problems[0], /group line needs at least one token/);
  assert.deepEqual(cleanDebt({ wallet: "x" }, "x").problems, ["pick the collector who owes", "add at least one token and quantity", "pick where it goes: 333burn, 3vault or a collector", "say why they owe"]);
  assert.match(cleanDebt({ ...base, dest: DEANO }, "x").problems[0], /themselves/);
});

test("debtStatus: only committed picks are paid, by arrivals after the commitment; reserved = committed, not yet arrived", () => {
  const d = cleanDebt(base, "x").debt;
  const settlements = { [d.id]: [{ at: "2026-12-29T18:00:00Z", picks: [{ line: 0, key: "bulk:214100", qty: 30 }, { line: 0, key: "bulk:214108", qty: 20 }, { line: 1, key: "bulk:214119", qty: 10 }] }] };
  const transfers = [
    tr("bulk:214100", DEANO, BURN, 50, "2026-12-29T17:00:00Z", "0xbefore"),   // before the commitment: a 3v3nt's, not the debt's
    tr("bulk:214100", DEANO, BURN, 30, "2026-12-29T18:30:00Z", "0xa"),
    tr("bulk:214101", DEANO, BURN, 50, "2026-12-29T18:30:00Z", "0xnotpicked"), // not one of the picks: doesn't pay the debt
    tr("bulk:214108", DEANO, VAULT, 20, "2026-12-29T18:30:00Z", "0xwrongdest"),
    tr("bulk:214108", RAZR, BURN, 20, "2026-12-29T18:30:00Z", "0xsomeoneelse"),
    tr("bulk:214108", DEANO, BURN, 5, "2026-12-29T19:00:00Z", "0xb"),
  ];
  let s = debtStatus([d], {}, settlements, transfers, Date.parse("2026-12-30T00:00:00Z"));
  const x = s.debts[0];
  assert.deepEqual(x.items.map((i) => [i.paid, i.committed, i.remaining, i.need]), [[35, 50, 15, 0], [0, 10, 40, 30]]);
  assert.equal(x.remaining, 55); assert.equal(x.rounds, 1); assert.equal(x.state, "not seen yet");
  assert.deepEqual(s.consumed, [{ tx: "0xa", key: "bulk:214100", from: DEANO, to: BURN, amount: 30 }, { tx: "0xb", key: "bulk:214108", from: DEANO, to: BURN, amount: 5 }]);
  assert.deepEqual([...s.reserved.get(DEANO)], [["bulk:214108", 15], ["bulk:214119", 10]]);
  // window from when told; overdue and suspended block; settled and cancelled don't
  s = debtStatus([{ ...d, windowHours: 24 }], { [d.id]: "2026-12-29T17:00:00Z" }, settlements, transfers, Date.parse("2026-12-30T17:00:01Z"));
  assert.equal(s.debts[0].state, "overdue"); assert.ok(s.blocked.has(DEANO));
  s = debtStatus([{ ...d, suspended: true }], {}, {}, [], Date.parse("2026-12-30T00:00:00Z"));
  assert.equal(s.debts[0].state, "suspended"); assert.ok(s.blocked.has(DEANO));
  const full = { [d.id]: [{ at: "2026-12-29T18:00:00Z", picks: [{ line: 0, key: "bulk:214100", qty: 50 }, { line: 1, key: "bulk:214119", qty: 40 }] }] };
  s = debtStatus([d], { [d.id]: "2026-12-29T17:00:00Z" }, full, [tr("bulk:214100", DEANO, BURN, 50, "2026-12-29T19:00:00Z", "0xc"), tr("bulk:214119", DEANO, BURN, 40, "2026-12-29T19:00:00Z", "0xc")], Date.parse("2027-02-01T00:00:00Z"));
  assert.equal(s.debts[0].state, "settled"); assert.equal(s.blocked.size, 0); assert.equal(s.reserved.size, 0);
  s = debtStatus([{ ...d, status: "cancelled" }], {}, full, transfers, Date.parse("2027-02-01T00:00:00Z"));
  assert.equal(s.debts[0].state, "cancelled"); assert.equal(s.consumed.length, 0); assert.equal(s.reserved.size, 0);
});

test("settlementPlan + checkPicks: exact lines filled in, group lines picked, everything held committed up to what's owed", () => {
  const d = cleanDebt(base, "x").debt;
  const st = debtStatus([d], {}, {}, [], 0).debts;
  // holds 50 of #V102 (excluded from the group), 30 of #214100, 40 of #214108, 25 of #214119
  const avail = new Map([["bulk:214102", 50], ["bulk:214100", 30], ["bulk:214108", 40], ["bulk:214119", 25]]);
  const plan = settlementPlan(st, avail);
  assert.deepEqual(plan.map((p) => [p.line, p.group, p.max, p.need]), [[1, false, 25, 40], [0, true, 50, 50]]);
  assert.deepEqual(plan[1].avail, { "bulk:214100": 30, "bulk:214108": 40 }, "#V102 excluded");
  assert.deepEqual(checkPicks(plan, [{ debt: d.id, line: 0, key: "bulk:214100", qty: 30 }, { debt: d.id, line: 0, key: "bulk:214108", qty: 20 }], avail),
    { picks: [{ debt: d.id, line: 1, key: "bulk:214119", qty: 25 }, { debt: d.id, line: 0, key: "bulk:214100", qty: 30 }, { debt: d.id, line: 0, key: "bulk:214108", qty: 20 }], problems: [] });
  assert.deepEqual(checkPicks(plan, [{ debt: d.id, line: 0, key: "bulk:214100", qty: 30 }], avail).problems, ["any 50 inserts: commit exactly 50 (you have 30)"]);
  assert.match(checkPicks(plan, [{ debt: d.id, line: 0, key: "bulk:214102", qty: 50 }], avail).problems[0], /doesn't count toward any 50 inserts/);
  assert.match(checkPicks(plan, [{ debt: d.id, line: 0, key: "bulk:214100", qty: 50 }], avail).problems[0], /can't commit 50 of bulk:214100: you have 30/);
  // holds none: nothing to commit, but the plan still asks for the acknowledgement
  const none = settlementPlan(st, new Map());
  assert.deepEqual(none.map((p) => p.max), [0, 0]);
  assert.deepEqual(checkPicks(none, [], new Map()), { picks: [], problems: [] });
  // what's already committed isn't asked for again
  const st2 = debtStatus([d], {}, { [d.id]: [{ at: "2026-12-29T18:00:00Z", picks: [{ line: 0, key: "bulk:214100", qty: 50 }] }] }, [], 0).debts;
  assert.deepEqual(settlementPlan(st2, avail).map((p) => [p.line, p.max]), [[1, 25]]);
});

test("settleMessage: commitment, what's left, deadline, consequence", () => {
  const d = { ...debtStatus([cleanDebt(base, "x").debt], { "d-n4-deano": "2026-12-29T17:00:00Z" }, {}, [], 0).debts[0], destLabel: "333burn" };
  const m = settleMessage([d], [{ debt: d.id, line: 1, key: "bulk:214119", qty: 25 }, { debt: d.id, line: 0, key: "bulk:214100", qty: 30 }, { debt: d.id, line: 0, key: "bulk:214108", qty: 20 }],
    DEANO, "2026-12-29T18:00:00Z", (k) => ({ "bulk:214119": "#V119", "bulk:214100": "#V100", "bulk:214108": "#V108" })[k] || k, (iso) => "DUE " + iso);
  assert.match(m, /for: 4th day of x-mas\nwhy: committed on Dec 28, never sent\nto: 333burn\nI commit now:\n  25 × #V119\n  30 × #V100\n  20 × #V108\nstill owed after this:\n  15 × #V119\n/);
  assert.match(m, /I have until DUE 2027-01-05T17:00:00.000Z to send what I commit and settle the rest\./);
  assert.match(m, /3v3nt play is blocked and my pending mints are withheld/);
  assert.match(settleMessage([d], [], DEANO, "t", (k) => k, (x) => x), /I commit now: nothing \(I hold none of it\)\nstill owed after this:\n  50 × any 50 inserts\n  40 × bulk:214119/);
});

test("transfersLessDebts: an arrival that paid a debt doesn't also count for a 3v3nt", () => {
  const t = [tr("bulk:214102", DEANO, BURN, 50, "2026-12-29T17:00:00Z", "0xa"), tr("bulk:214101", DEANO, BURN, 50, "2026-12-29T17:00:00Z", "0xa")];
  assert.deepEqual(transfersLessDebts(t, [{ tx: "0xa", key: "bulk:214102", from: DEANO, to: BURN, amount: 30 }]).map((x) => [x.key, x.amount]), [["bulk:214102", 20], ["bulk:214101", 50]]);
  assert.equal(transfersLessDebts(t, []), t);
});
