// Debts ("you owe", thr33s, Dec 29). thr33s creates a debt for one collector (or approves one the system suggests
// from unsent burns in a closed 3v3nt): tokens × quantity, where they go (333burn, 3vault, or a claimed collector's
// wallet), the 3v3nt it comes from and why. The next time the collector opens any 3v3nt they're told, and that starts
// their window (7 days unless thr33s sets it). Arrivals the ledger records after the debt was created pay it, oldest
// debt first, in parts if need be, and an arrival that pays a debt never also counts for a 3v3nt entry. Past the
// window unpaid, or suspended by thr33s: no 3v3nt entries, and their pending mints are blocked.
// Plain functions only: the server and the results script (store/event_results.gs) run this same code.

export const DEBTS_ID = "debts-ledger";   // the store's events tab row that holds the debts list
export const DEBT_WALLETS = { "333burn": "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", "3vault": "0xe5a97ce51460114e13b632df211896c663cbae76" };
export const DEFAULT_WINDOW_HOURS = 168;
export const seenPhase = (id) => `debtseen:${id}`;
export const ackPhase = (id) => `debtack:${id}`;
const dLc = (w) => String(w || "").trim().toLowerCase();
const dIsAddr = (w) => /^0x[0-9a-f]{40}$/.test(dLc(w));
const dWhole = (v, d, min = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= min ? n : d; };

export const destAddress = (dest) => DEBT_WALLETS[dest] || (dIsAddr(dest) ? dLc(dest) : null);

// One debt, cleaned. Returns { debt, problems }.
export function cleanDebt(d, nowIso) {
  const problems = [];
  const items = [];
  for (const it of Array.isArray(d?.items) ? d.items : []) {
    const key = String(it?.key || "").trim(), qty = dWhole(it?.qty, 0, 0);
    if (!/^[a-z0-9]+:\d+$/.test(key) || qty < 1) continue;
    const had = items.find((x) => x.key === key); if (had) had.qty += qty; else items.push({ key, qty });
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

// Everything about every debt, from the debts, when each collector was first told (seen: id -> ISO time) and the
// ledger's transfers ({ key, from, to, amount, time, tx }). Arrivals after a debt was created pay it; when one
// collector owes the same token to the same place more than once, the oldest debt is paid first.
// Returns { debts: [status...], consumed: [{ tx, key, from, to, amount }], blocked: Set(wallet), owed: Map(wallet -> Map(key -> remaining)) }.
export function debtStatus(debts, seen, transfers, nowMs) {
  const open = debts.filter((d) => d.status !== "cancelled").slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const pools = new Map();   // "from>to>key" -> arrivals [{ at, tx, amount, left }]
  const want = new Set(open.flatMap((d) => d.items.map((it) => `${d.wallet}>${destAddress(d.dest)}>${it.key}`)));
  for (const t of transfers) {
    const k = `${dLc(t.from)}>${dLc(t.to)}>${t.key}`; if (!want.has(k)) continue;
    const at = Date.parse(t.time); if (!Number.isFinite(at)) continue;
    (pools.get(k) || pools.set(k, []).get(k)).push({ at, tx: t.tx, amount: Number(t.amount) || 0, left: Number(t.amount) || 0 });
  }
  for (const p of pools.values()) p.sort((a, b) => a.at - b.at);
  const consumed = [], paidOf = new Map();
  for (const d of open) {
    const from = Date.parse(d.createdAt), to = destAddress(d.dest);
    const paid = d.items.map((it) => {
      let need = it.qty, got = 0;
      for (const a of pools.get(`${d.wallet}>${to}>${it.key}`) || []) {
        if (need <= 0) break; if (a.at < from || a.left <= 0) continue;
        const use = Math.min(need, a.left); a.left -= use; need -= use; got += use;
        consumed.push({ tx: a.tx, key: it.key, from: d.wallet, to, amount: use });
      }
      return got;
    });
    paidOf.set(d.id, paid);
  }
  const blocked = new Set(), owed = new Map();
  const out = debts.map((d) => {
    const paid = paidOf.get(d.id) || d.items.map(() => 0);
    const items = d.items.map((it, i) => ({ key: it.key, qty: it.qty, paid: paid[i], remaining: Math.max(0, it.qty - paid[i]) }));
    const remaining = items.reduce((a, x) => a + x.remaining, 0);
    const settled = d.status !== "cancelled" && remaining === 0;
    const seenAt = seen[d.id] || null;
    const dueAt = seenAt ? new Date(Date.parse(seenAt) + d.windowHours * 3600e3).toISOString() : null;
    const live = d.status !== "cancelled" && !settled;
    const overdue = live && !!dueAt && nowMs > Date.parse(dueAt);
    const isBlocked = live && (d.suspended || overdue);
    if (isBlocked) blocked.add(d.wallet);
    if (live) { const m = owed.get(d.wallet) || owed.set(d.wallet, new Map()).get(d.wallet); for (const x of items) if (x.remaining) m.set(x.key, (m.get(x.key) || 0) + x.remaining); }
    return { ...d, items, remaining, settled, seenAt, dueAt, overdue, blocked: isBlocked,
      state: d.status === "cancelled" ? "cancelled" : settled ? "settled" : isBlocked ? (d.suspended ? "suspended" : "overdue") : seenAt ? "notified" : "not seen yet" };
  });
  return { debts: out, consumed, blocked, owed };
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

// What a collector must send before entering: the owed tokens they hold. held: Map(key -> balance on chain).
export function settleFirst(owedMap, held) {
  const out = [];
  for (const [key, rem] of owedMap || []) { const h = held.get(key) || 0; if (h > 0) out.push({ key, qty: Math.min(h, rem) }); }
  return out;
}

// The acknowledgement a collector signs for a debt they can't cover with what they hold (thr33s, Dec 29): what they
// still owe and to where, the 3v3nt and why, the deadline, and what happens if they miss it.
// d: a debt as debtStatus gives it (with names on its items); fmt: date -> text in New York time.
export function ackMessage(d, wallet, issuedAt, fmt) {
  const owe = d.items.filter((x) => x.remaining > 0).map((x) => `  ${x.remaining} × ${x.name || x.key}`).join("\n");
  return [
    "thr33som3s: debt acknowledgement",
    "",
    `wallet: ${wallet}`,
    `I owe, to ${d.destLabel || d.dest}:`,
    owe,
    "",
    `for: ${d.eventName || d.event || "thr33som3s"}`,
    `why: ${d.reason}`,
    "",
    `I have until ${fmt(d.dueAt)} to send it.`,
    "If I don't settle it by then, all of my 3v3nt play is blocked and my pending mints are withheld",
    "(they won't be minted or show in my collection) until the debt is settled.",
    "",
    `signed: ${issuedAt}`,
    "Signing is free and moves nothing.",
  ].join("\n");
}
