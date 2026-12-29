// Debts ("you owe", thr33s, Dec 29). thr33s creates a debt for one collector (or approves one suggested from unsent
// burns in a closed 3v3nt): lines of tokens, each EXACT (40 × #V119) or ANY OF A GROUP ("any 50 inserts" from a
// 3v3nt's group, minus tokens he excludes), where they go (333burn, 3vault, or a claimed collector's wallet), the
// 3v3nt it comes from and why. The next time the collector opens any 3v3nt they're told, which starts their window
// (7 days unless thr33s sets it). Before going on they sign ONE settlement commitment: every eligible token they hold,
// up to what they owe (exact lines filled in, group lines picked by them), with an acknowledgement of what's left, the
// deadline and what happens if they miss it. Committed tokens are set aside at once (no 3v3nt can use them), and only
// arrivals of committed tokens pay the debt. Past the window unpaid, or suspended: no 3v3nt entries, pending mints
// withheld. Plain functions only: the server and the results script (store/event_results.gs) run this same code.

export const DEBTS_ID = "debts-ledger";   // the store's events tab row that holds the debts list
export const DEBT_WALLETS = { "333burn": "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", "3vault": "0xe5a97ce51460114e13b632df211896c663cbae76" };
export const DEFAULT_WINDOW_HOURS = 168;
export const seenPhase = (id) => `debtseen:${id}`;
export const payPhase = (id, round) => `debtpay:${id}:${round}`;   // settlement commitments, rounds 1, 2, ...
const dLc = (w) => String(w || "").trim().toLowerCase();
const dIsAddr = (w) => /^0x[0-9a-f]{40}$/.test(dLc(w));
const dWhole = (v, d, min = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min ? n : d; };
const dIsKey = (k) => /^[a-z0-9]+:\d+$/.test(String(k || ""));

export const destAddress = (dest) => DEBT_WALLETS[dest] || (dIsAddr(dest) ? dLc(dest) : null);

// One debt, cleaned. Returns { debt, problems }.
export function cleanDebt(d, nowIso) {
  const problems = [];
  const items = [];
  for (const it of Array.isArray(d?.items) ? d.items : []) {
    const qty = dWhole(it?.qty, 0, 0); if (qty < 1) continue;
    if (it?.group) {
      const except = [...new Set((Array.isArray(it.except) ? it.except : []).map(String).filter(dIsKey))];
      const keys = [...new Set((Array.isArray(it.keys) ? it.keys : []).map(String).filter(dIsKey))].filter((k) => !except.includes(k));
      if (!keys.length) { problems.push("a group line needs at least one token"); continue; }
      items.push({ group: true, keys, except, qty, label: String(it.label || "").trim().slice(0, 120) || `any of ${keys.length} tokens`, from: it.from ? String(it.from).slice(0, 120) : null });
      continue;
    }
    const key = String(it?.key || "").trim(); if (!dIsKey(key)) continue;
    const had = items.find((x) => !x.group && x.key === key); if (had) had.qty += qty; else items.push({ key, qty });
  }
  const dest = DEBT_WALLETS[d?.dest] ? d.dest : dIsAddr(d?.dest) ? dLc(d.dest) : null;
  const debt = {
    id: /^d-[a-z0-9-]{4,40}$/.test(String(d?.id || "")) ? String(d.id) : "",
    wallet: dLc(d?.wallet), items, dest, destName: String(d?.destName || "").slice(0, 60),
    event: d?.event ? String(d.event).slice(0, 60) : null, eventName: String(d?.eventName || "").slice(0, 120),
    reason: String(d?.reason || "").trim().slice(0, 600),
    createdAt: d?.createdAt && !isNaN(Date.parse(d.createdAt)) ? new Date(d.createdAt).toISOString() : nowIso,
    windowHours: dWhole(d?.windowHours, DEFAULT_WINDOW_HOURS, 1),
    suspended: d?.suspended === true, status: d?.status === "cancelled" ? "cancelled" : "open",
    by: String(d?.by || "").slice(0, 60), username: String(d?.username || "").slice(0, 60),
  };
  if (!dIsAddr(debt.wallet)) problems.push("pick the collector who owes");
  if (!items.length) problems.push("add at least one token and quantity");
  if (!dest) problems.push("pick where it goes: 333burn, 3vault or a collector");
  if (dest && dest === debt.wallet) problems.push("a collector can't owe tokens to themselves");
  if (!debt.reason) problems.push("say why they owe");
  return { debt, problems };
}

// Everything about every debt. seen: id -> ISO time first told. settlements: id -> [{ at, picks: [{ line, key, qty }] }].
// transfers: the ledger's ({ key, from, to, amount, time, tx }). Only committed picks are paid, each by arrivals of its
// token from the collector to the debt's destination at or after it was committed (oldest commitment first).
// Returns { debts, consumed: [{ tx, key, from, to, amount }], blocked: Set(wallet), reserved: Map(wallet -> Map(key -> qty)),
//   outstanding: [{ debt, wallet, key, dest, qty }] (committed, still to arrive) }.
export function debtStatus(debts, seen, settlements, transfers, nowMs) {
  const live = (d) => d.status !== "cancelled";
  const all = [];
  for (const d of debts) if (live(d)) for (const s of settlements[d.id] || []) for (const p of s.picks || []) all.push({ d, at: Date.parse(s.at), line: Number(p.line), key: p.key, qty: Number(p.qty) || 0 });
  all.sort((a, b) => a.at - b.at);
  const want = new Set(all.map((p) => `${p.d.wallet}>${destAddress(p.d.dest)}>${p.key}`));
  const pools = new Map();
  for (const t of transfers) {
    const k = `${dLc(t.from)}>${dLc(t.to)}>${t.key}`; if (!want.has(k)) continue;
    const at = Date.parse(t.time); if (!Number.isFinite(at)) continue;
    (pools.get(k) || pools.set(k, []).get(k)).push({ at, tx: t.tx, left: Number(t.amount) || 0 });
  }
  for (const p of pools.values()) p.sort((a, b) => a.at - b.at);
  const consumed = [], paid = new Map(), committed = new Map(), reserved = new Map(), outstanding = [];
  for (const p of all) {
    const to = destAddress(p.d.dest), lk = `${p.d.id}#${p.line}`;
    committed.set(lk, (committed.get(lk) || 0) + p.qty);
    let need = p.qty;
    for (const a of pools.get(`${p.d.wallet}>${to}>${p.key}`) || []) {
      if (need <= 0) break; if (a.at < p.at || a.left <= 0) continue;
      const use = Math.min(need, a.left); a.left -= use; need -= use;
      consumed.push({ tx: a.tx, key: p.key, from: p.d.wallet, to, amount: use });
      paid.set(lk, (paid.get(lk) || 0) + use);
    }
    if (need > 0) {
      const m = reserved.get(p.d.wallet) || reserved.set(p.d.wallet, new Map()).get(p.d.wallet); m.set(p.key, (m.get(p.key) || 0) + need);
      const o = outstanding.find((x) => x.debt === p.d.id && x.key === p.key); if (o) o.qty += need; else outstanding.push({ debt: p.d.id, wallet: p.d.wallet, key: p.key, dest: p.d.dest, qty: need });
    }
  }
  const blocked = new Set();
  const out = debts.map((d) => {
    const items = d.items.map((it, i) => {
      const pd = Math.min(it.qty, paid.get(`${d.id}#${i}`) || 0), cm = Math.min(it.qty, committed.get(`${d.id}#${i}`) || 0);
      return { ...it, paid: pd, committed: cm, remaining: it.qty - pd, need: it.qty - cm };
    });
    const remaining = items.reduce((a, x) => a + x.remaining, 0);
    const settled = live(d) && remaining === 0;
    const seenAt = seen[d.id] || null, rounds = (settlements[d.id] || []).length;
    const dueAt = seenAt ? new Date(Date.parse(seenAt) + d.windowHours * 3600e3).toISOString() : null;
    const open = live(d) && !settled;
    const overdue = open && !!dueAt && nowMs > Date.parse(dueAt);
    const isBlocked = open && (d.suspended || overdue);
    if (isBlocked) blocked.add(d.wallet);
    return { ...d, items, remaining, settled, seenAt, dueAt, overdue, blocked: isBlocked, rounds,
      state: !live(d) ? "cancelled" : settled ? "settled" : isBlocked ? (d.suspended ? "suspended" : "overdue") : seenAt ? "notified" : "not seen yet" };
  });
  return { debts: out, consumed, blocked, reserved, outstanding };
}

// The transfers less whatever paid debts, so a 3v3nt entry never counts an arrival that settled a debt.
export function transfersLessDebts(transfers, consumed) {
  if (!consumed.length) return transfers;
  const left = new Map();
  for (const c of consumed) { const k = `${c.tx}|${c.key}|${c.from}|${c.to}`; left.set(k, (left.get(k) || 0) + c.amount); }
  return transfers.map((t) => {
    const k = `${t.tx}|${t.key}|${dLc(t.from)}|${dLc(t.to)}`, l = left.get(k) || 0; if (!l) return t;
    const use = Math.min(l, Number(t.amount) || 0); left.set(k, l - use);
    return { ...t, amount: (Number(t.amount) || 0) - use };
  }).filter((t) => t.amount > 0);
}

// What a settlement commitment must cover now: every line's uncommitted need, up to what the collector can use (held
// on chain less tokens already set aside). Exact lines are filled in order, each token counted once; group lines are
// the collector's to pick from what's left. debts: one collector's open debts (debtStatus). avail: Map(key -> usable).
// Returns [{ debt, line, group, key | keys+label+avail, max, need }] (max 0: nothing they hold counts).
export function settlementPlan(debts, avail) {
  const left = new Map(avail), plan = [];
  for (const d of debts) d.items.forEach((it, line) => {
    if (it.need <= 0 || it.group) return;
    const max = Math.max(0, Math.min(it.need, left.get(it.key) || 0)); left.set(it.key, (left.get(it.key) || 0) - max);
    plan.push({ debt: d.id, line, group: false, key: it.key, max, need: it.need });
  });
  for (const d of debts) d.items.forEach((it, line) => {
    if (it.need <= 0 || !it.group) return;
    const have = Object.fromEntries(it.keys.filter((k) => (left.get(k) || 0) > 0).map((k) => [k, left.get(k)]));
    const max = Math.min(it.need, Object.values(have).reduce((a, n) => a + n, 0));
    plan.push({ debt: d.id, line, group: true, keys: it.keys, label: it.label, avail: have, max, need: it.need });
  });
  return plan;
}
// The collector's picks against the plan. picks: [{ debt, line, key, qty }] for group lines (exact lines are taken as
// planned). A group line's picks must be its tokens and add up to exactly its max; no token beyond what they can use.
// Returns { picks (all lines), problems }.
export function checkPicks(plan, picks, avail) {
  const left = new Map(avail), out = [], problems = [];
  for (const p of plan) if (!p.group && p.max > 0) { out.push({ debt: p.debt, line: p.line, key: p.key, qty: p.max }); left.set(p.key, (left.get(p.key) || 0) - p.max); }
  for (const p of plan.filter((x) => x.group)) {
    const mine = (Array.isArray(picks) ? picks : []).filter((x) => x && x.debt === p.debt && Number(x.line) === p.line)
      .map((x) => ({ key: String(x.key), qty: dWhole(x.qty, 0, 0) })).filter((x) => x.qty > 0);
    let sum = 0;
    for (const x of mine) {
      if (!p.keys.includes(x.key)) { problems.push(`${x.key} doesn't count toward ${p.label}`); continue; }
      if ((left.get(x.key) || 0) < x.qty) { problems.push(`you can't commit ${x.qty} of ${x.key}: you have ${Math.max(0, left.get(x.key) || 0)} to use`); continue; }
      left.set(x.key, left.get(x.key) - x.qty); sum += x.qty; out.push({ debt: p.debt, line: p.line, key: x.key, qty: x.qty });
    }
    if (sum !== p.max) problems.push(`${p.label}: commit exactly ${p.max} (you have ${sum})`);
  }
  return { picks: out, problems: [...new Set(problems)] };
}

// The one message a collector signs to settle: what they commit now, what's left, the deadline and the consequence.
// debts: their open debts (destLabel set); picks: from checkPicks; name(key) -> text; fmt(iso) -> text.
export function settleMessage(debts, picks, wallet, issuedAt, name, fmt) {
  const out = ["thr33som3s: debt settlement", "", `wallet: ${wallet}`, ""];
  for (const d of debts) {
    const mine = picks.filter((p) => p.debt === d.id);
    out.push(`for: ${d.eventName || d.event || "thr33som3s"}`, `why: ${d.reason}`, `to: ${d.destLabel || d.dest}`);
    out.push(mine.length ? "I commit now:" : "I commit now: nothing (I hold none of it)");
    for (const p of mine) out.push(`  ${p.qty} × ${name(p.key)}`);
    const left = d.items.map((it, i) => ({ it, n: it.need - mine.filter((p) => p.line === i).reduce((a, p) => a + p.qty, 0) })).filter((x) => x.n > 0);
    out.push(left.length ? "still owed after this:" : "nothing more to commit: it's settled once what I commit arrives.");
    for (const { it, n } of left) out.push(`  ${n} × ${it.group ? it.label : name(it.key)}`);
    out.push("");
  }
  const due = debts.map((d) => d.dueAt).filter(Boolean).sort()[0];
  out.push(`I have until ${fmt(due)} to send what I commit and settle the rest.`,
    "If I don't settle it by then, all of my 3v3nt play is blocked and my pending mints are withheld",
    "(they won't be minted or show in my collection) until the debt is settled.", "", `signed: ${issuedAt}`, "Signing is free and moves nothing.");
  return out.join("\n");
}
