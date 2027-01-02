// 3v3nts built in build3r (conn3ct, thr33s's wallet only) and run by one generic runtime.
// Generalized from the Friday the 13th 3v3nt (api/_lib/f13.js), which stays hand-coded while it runs.
//
// A config:
// { id, name, intro: [paragraph], status: "draft" | "published",
//   window: { opens, closes },                      ISO times
//   snapshot: { tab, at },                          set by the server: tab "snapshot-<id>", at = 10 minutes before opens
//   tokens: [{ key, role }],                        every token thr33s added; role null until assigned
//   roles: {
//     hold:  { count: "snapshot" | "entry", claims, max },   must hold; nothing moves
//     burn:  { claims, max },                                 sent to 333burn; per edition
//     vault: { claims, max },                                 sent to 3vault; per edition
//     cite:  { claims, max } } }                              any card in the universe; nothing moves, no holding check
// claims: claims earned per token (hold, cite) or per edition (burn, vault). max: most per collector (blank = none).
// One entry per collector, final. Burns and vaults count only when the ledger sees them arrive before the close,
// up to the amount committed.

export const ROLES = ["hold", "burn", "vault", "cite"];
export const ROLE_LABEL = { hold: "holder", burn: "burn", vault: "vault", cite: "cite" };
export const DEST = { burn: "333burn", vault: "3vault" };
export const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
// thr33s's rules: the snapshot is taken 10 minutes before the 3v3nt opens; a 3v3nt must be published at least
// 30 minutes before it opens.
export const SNAPSHOT_BEFORE_MS = 10 * 60 * 1000;
export const PUBLISH_CUTOFF_MS = 30 * 60 * 1000;

// ── Rules (thr33s's): every role uses the same mechanism ─────────
// A rule: put in N → get M claims or M entries (entries on the wheel), with optional caps per collector on what goes
// in (maxIn: editions burned / sent / held, or cards cited) and on what comes out (maxOut: claims or entries).
// Blank caps mean no maximum. A rule covers one token ("token") or several together ("group"); a token is in at
// most one rule, and tokens with no rule follow their role's default rule, applied per token.
//   hold, burn, vault: the collector chooses how many editions to put in (hold: from 0 up to what they held; never
//                all by default), only in multiples of N; caps on what goes in and what comes out are hard limits.
//   cite:        per token N is 1 (a card is cited once); a group can ask for N cards cited together.
// Defaults: 1 → 1 claim, no caps; holder 1 → 1 claim with at most 1 claim per token (one per unique token held).
export const UNITS = ["claims", "entries"];
const ROLE_DEFAULT = {
  hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 },
  burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
  vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
  cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
};
// Pay (thr33s's): a collector can commit to pay a fee per edition, each paid edition one claim. Nothing is charged:
// the signature is the commitment; payment is handled off chain. Limits per collector and in total (first come,
// first served); blank means none. Kept in its own block so it can move into each phase when phases arrive.
const PAY_DEFAULT = { enabled: false, cost: "", currency: "", maxPer: null, maxTotal: null };
export const DECIMAL_RE = /^\d+(\.\d{1,18})?$/;
// cost × qty, exactly (no floating point): "0.01" × 3 -> "0.03". Digit by digit, so it runs anywhere (Apps Script too).
export function payTotal(cost, qty) {
  if (!DECIMAL_RE.test(String(cost))) return "";
  const [w, f = ""] = String(cost).split(".");
  const digits = (w + f).split("").map(Number), q = Math.floor(Number(qty)) || 0;
  let carry = 0;
  const out = [];
  for (let i = digits.length - 1; i >= 0; i--) { const x = digits[i] * q + carry; out.unshift(x % 10); carry = Math.floor(x / 10); }
  while (carry > 0) { out.unshift(carry % 10); carry = Math.floor(carry / 10); }
  const t = out.join("").padStart(f.length + 1, "0");
  const int = t.slice(0, t.length - f.length).replace(/^0+(?=\d)/, ""), frac = f.length ? t.slice(t.length - f.length).replace(/0+$/, "") : "";
  return frac ? `${int}.${frac}` : int;
}
export const payText = (pay) => `${pay.cost} ${pay.currency} per edition`;
export function blankEvent(id, name = "") {
  return { id, name, intro: [], status: "draft", window: { opens: "", closes: "" }, snapshot: { tab: "", at: "" }, tokens: [],
    roles: JSON.parse(JSON.stringify(ROLE_DEFAULT)), rules: [], pay: { ...PAY_DEFAULT } };
}
const whole = (v, d, min = 0) => (v === "" || v === null || v === undefined || isNaN(Number(v)) ? d : Math.max(min, Math.floor(Number(v))));
const cap = (src, k, d) => (src && Object.prototype.hasOwnProperty.call(src, k) ? whole(src[k], null) : d);
// One rule's numbers, cleaned. `legacy` reads the older { claims, max } shape (one claim count per token, one cap).
function cleanRule(src, role, d) {
  const legacy = src && src.m === undefined && src.claims !== undefined;
  const r = {
    n: whole(src?.n, d.n, 1),
    m: whole(legacy ? src.claims : src?.m, d.m),
    unit: UNITS.includes(src?.unit) ? src.unit : d.unit,
    // A cap that's given but blank means no maximum; a cap that isn't given at all takes the default.
    maxIn: legacy ? (role !== "hold" ? whole(src.max, null) : null) : cap(src, "maxIn", d.maxIn),
    maxOut: legacy ? (role === "hold" ? whole(src.claims, null) : null) : cap(src, "maxOut", d.maxOut),
  };
  return r;
}

// Cleans a config sent from build3r. Returns { config, problems }.
export function cleanEvent(c, now = Date.now()) {
  const problems = [];
  const id = String(c?.id || "").toLowerCase();
  if (!ID_RE.test(id)) problems.push("the 3v3nt id must be 2–41 lowercase letters, numbers or hyphens");
  const out = blankEvent(id, String(c?.name || "").slice(0, 120));
  out.intro = (Array.isArray(c?.intro) ? c.intro : String(c?.intro || "").split(/\n\s*\n/)).map((p) => String(p).trim()).filter(Boolean).slice(0, 30);
  out.status = c?.status === "published" ? "published" : "draft";
  const iso = (v) => (Date.parse(v) ? new Date(v).toISOString() : "");
  out.window = { opens: iso(c?.window?.opens), closes: iso(c?.window?.closes) };
  // The snapshot's tab is always "snapshot-<id>" in the ledger sheet; its time is always 10 minutes before opens.
  out.snapshot = { tab: `snapshot-${id}`, at: out.window.opens ? new Date(Date.parse(out.window.opens) - SNAPSHOT_BEFORE_MS).toISOString() : "" };
  const seen = new Set();
  for (const t of Array.isArray(c?.tokens) ? c.tokens : []) {
    const key = String(t?.key || "");
    if (!/^[a-z0-9]+:\d+$/.test(key) || seen.has(key)) continue;
    seen.add(key);
    out.tokens.push({ key, role: ROLES.includes(t.role) ? t.role : null });
  }
  for (const r of ROLES) {
    out.roles[r] = cleanRule(c?.roles?.[r] || {}, r, ROLE_DEFAULT[r]);
    if (r === "cite") out.roles.cite.n = 1;
    if (r === "hold") out.roles.hold.count = c?.roles?.hold?.count === "entry" ? "entry" : "snapshot";
  }
  // Rules: each token in at most one, and only tokens of the rule's role; empty rules dropped.
  const roleOf = new Map(out.tokens.map((t) => [t.key, t.role]));
  const ruled = new Set();
  let gi = 0;
  for (const src of Array.isArray(c?.rules) ? c.rules : []) {
    const role = ROLES.includes(src?.role) ? src.role : null;
    if (!role) continue;
    const keys = [...new Set((Array.isArray(src.keys) ? src.keys : []).map(String))].filter((k) => roleOf.get(k) === role && !ruled.has(k));
    if (!keys.length) continue;
    const scope = src.scope === "group" && keys.length > 1 ? "group" : "token";
    const rule = { role, scope, keys, ...cleanRule(src, role, ROLE_DEFAULT[role]) };
    if (role === "cite" && scope === "token") rule.n = 1;
    if (scope === "group") rule.label = String(src.label || "").trim().slice(0, 40) || `group ${String.fromCharCode(65 + (gi % 26))}`;
    if (scope === "group") gi++;
    // Holder ratio (thr33s's, X-Mas night 4): collectors who held any of `keys` at the snapshot burn at n → m instead.
    // per: claims at that ratio allowed per edition held (null: holding 1 is enough, every burn in the rule uses it).
    const h = src.holder;
    if (role === "burn" && h && typeof h === "object") {
      const hk = [...new Set((Array.isArray(h.keys) ? h.keys : []).map(String))].filter((k) => /^[a-z0-9]+:\d+$/.test(k));
      // tiers (thr33s, night 4): holding at least `min` editions gives that tier's ratio instead (the highest one reached).
      const tiers = (Array.isArray(h.tiers) ? h.tiers : []).map((t) => ({ min: whole(t?.min, 2, 2), n: whole(t?.n, 1, 1), m: whole(t?.m, 1, 0), per: whole(t?.per, null, 1) }))
        .sort((a, b) => a.min - b.min).filter((t, i, a) => i === 0 || t.min !== a[i - 1].min);
      if (hk.length) rule.holder = { keys: hk, n: whole(h.n, 1, 1), m: whole(h.m, 1, 0), per: whole(h.per, null, 1), ...(tiers.length ? { tiers } : {}) };
      else problems.push(`${rule.label || keys[0]}: choose the token(s) collectors hold for the holder ratio`);
    }
    // Answer ratio (thr33s, X-Mas night 5): collectors who answer the 3v3nt's question correctly burn at n → m instead.
    if (role === "burn" && src.answer && typeof src.answer === "object") rule.answer = { n: whole(src.answer.n, 1, 1), m: whole(src.answer.m, 1, 0) };
    // Prior use (thr33s, X-Mas night 7): each collector's ratio depends on what THEY burned in an earlier night.
    // used: the rule's inserts they burned there; other: the rest of the rule's inserts; none: everything, if they burned
    // none of it there. extra: { wallet: [keys] } counted as burned there (thr33s's corrections).
    // Night 8: from can be several nights; minus: nights whose burns drop out of the discount; noneIf "noEntry": the none
    // ratio only for collectors with no entry (burn or pay) in any from-night ("noBurn", the default: none burned there).
    const puFrom = src.priorUse && (Array.isArray(src.priorUse.from) ? src.priorUse.from : [src.priorUse.from]).map((x) => String(x || "").toLowerCase()).filter((x) => ID_RE.test(x));
    if (role === "burn" && src.priorUse && typeof src.priorUse === "object" && puFrom.length) {
      const r2 = (x) => ({ n: whole(x?.n, 1, 1), m: whole(x?.m, 1, 0) });
      const extra = {};
      for (const [w, ks] of Object.entries(src.priorUse.extra || {})) if (/^0x[0-9a-fA-F]{40}$/.test(w) && Array.isArray(ks)) extra[w.toLowerCase()] = ks.map(String).filter((k) => keys.includes(k));
      const minus = (Array.isArray(src.priorUse.minus) ? src.priorUse.minus : []).map((x) => String(x).toLowerCase()).filter((x) => ID_RE.test(x));
      rule.priorUse = { from: puFrom.length === 1 ? puFrom[0] : puFrom, used: r2(src.priorUse.used), other: r2(src.priorUse.other), none: r2(src.priorUse.none), extra,
        ...(minus.length ? { minus } : {}), ...(src.priorUse.noneIf === "noEntry" ? { noneIf: "noEntry" } : {}), ...(src.priorUse.count === true ? { count: true } : {}), ...(src.priorUse.name ? { name: String(src.priorUse.name).slice(0, 80) } : {}) };
    }
    keys.forEach((k) => ruled.add(k));
    out.rules.push(rule);
  }
  const pay = c?.pay || {};
  out.pay = { enabled: !!pay.enabled, cost: DECIMAL_RE.test(String(pay.cost ?? "").trim()) ? String(pay.cost).trim().replace(/^0+(?=\d)/, "") : "",
    currency: String(pay.currency || "").trim().slice(0, 12), maxPer: whole(pay.maxPer, null, 1), maxTotal: whole(pay.maxTotal, null, 1) };
  // Exclusions (thr33s's, X-Mas night 2): pieces a collector committed in an earlier 3v3nt can't be used by that
  // collector here. [{ from: "<3v3nt id>", roles: ["burn"] }]: what they committed to `roles` there is off limits in
  // the same roles here. Looked up live, per collector, when they open or enter this 3v3nt.
  out.exclude = (Array.isArray(c?.exclude) ? c.exclude : []).map((x) => ({ from: String(x?.from || "").toLowerCase(),
    roles: (Array.isArray(x?.roles) ? x.roles : ["burn"]).filter((r) => ROLES.includes(r)) })).filter((x) => ID_RE.test(x.from) && x.from !== id && x.roles.length);
  // Resets (thr33s's, X-Mas night 4 on): burning a reset painting gives back, for this 3v3nt only, the inserts a
  // collector burned in one earlier night. [{ from, keys, perStep }]: `perStep` editions of `keys` (any mix) make one
  // step; steps 1–4 allow claims with those inserts up to 25/50/75/100% of the burn claims made that night, 5 steps
  // have no limit. One reset per entry. A reset can only reset a night ticked under earlier burns (role burn), and
  // its paintings can't also be tokens in this 3v3nt or in another reset here.
  const tokenKeys = new Set(out.tokens.map((t) => t.key)), resetSeen = new Set(), resetFrom = new Set();
  out.resets = [];
  for (const x of Array.isArray(c?.resets) ? c.resets : []) {
    const from = String(x?.from || "").toLowerCase();
    const keys = [...new Set((Array.isArray(x?.keys) ? x.keys : []).map(String))].filter((k) => /^[a-z0-9]+:\d+$/.test(k));
    const r = { from, keys, perStep: whole(x?.perStep, 1, 1) };
    if (!out.exclude.some((e) => e.from === from && e.roles.includes("burn"))) { problems.push(`a reset has to reset a 3v3nt ticked under earlier burns (${from || "none chosen"})`); continue; }
    if (resetFrom.has(from)) { problems.push(`there's already a reset for ${from}`); continue; }
    if (!keys.length) { problems.push(`choose the painting(s) that reset ${from}`); continue; }
    const both = keys.find((k) => tokenKeys.has(k) || resetSeen.has(k));
    if (both) { problems.push(`${both} can't be a reset painting and ${tokenKeys.has(both) ? "a token in this 3v3nt" : "in another reset"} too`); continue; }
    keys.forEach((k) => resetSeen.add(k)); resetFrom.add(from);
    out.resets.push(r);
  }
  // The question (night 5's riddle): accept = words any of which, anywhere in an answer, make it correct (any case).
  // The accepted words never leave the server.
  const q = c?.question;
  if (q && typeof q === "object" && String(q.text || "").trim()) {
    out.question = { text: String(q.text).trim().slice(0, 1000), accept: [...new Set((Array.isArray(q.accept) ? q.accept : []).map((w) => String(w).trim().toLowerCase()).filter(Boolean))] };
    // intent: the answer, in thr33s's words, for the model that judges guesses (judge.js). Never sent to players.
    if (typeof q.intent === "string" && q.intent.trim()) out.question.intent = q.intent.trim().slice(0, 4000);
    if (!out.question.accept.length && !out.question.intent) problems.push("the question needs an answer (accepted words or a judge intent)");
    // also: groups of words; a correct answer must ALSO contain a word from every group (thr33s, Dec 29: "santa" has to come
    // with a reference to the place of birth or the metadata).
    const also = (Array.isArray(q.also) ? q.also : []).map((g) => [...new Set((Array.isArray(g) ? g : [g]).map((w) => String(w).trim().toLowerCase()).filter(Boolean))]).filter((g) => g.length);
    if (also.length) out.question.also = also;
  }
  if (out.rules.some((r) => r.answer) && !out.question) problems.push("an answer ratio needs a question");
  // Teaser (thr33s, Dec 28): a published 3v3nt with one gets its button before it opens, showing only this text until then.
  if (typeof c?.teaser === "string" && c.teaser.trim()) out.teaser = c.teaser.trim().slice(0, 1000);
  if (out.teaser && c?.teaserFrom && !isNaN(Date.parse(c.teaserFrom))) out.teaserFrom = new Date(c.teaserFrom).toISOString();   // the button appears from then
  if (out.status === "published") {
    if (!out.name) problems.push("give the 3v3nt a name before publishing");
    if (out.pay.enabled && (!out.pay.cost || !out.pay.currency)) problems.push("the pay option needs a cost per edition and a currency");
    if (!(Date.parse(out.window.opens) < Date.parse(out.window.closes))) problems.push("set when the 3v3nt opens and closes");
    else if (Date.parse(out.window.opens) - now < PUBLISH_CUTOFF_MS) problems.push("a 3v3nt has to be published at least 30 minutes before it opens");
    if (!out.tokens.some((t) => t.role) && !out.pay.enabled) problems.push("assign at least one token to a role, or turn on the pay option");
  }
  return { config: out, problems };
}

// The rule each token follows: its own, its group's, or its role's default (per token).
export function ruleBuckets(cfg, role) {
  const keys = roleKeys(cfg, role), inRule = new Set();
  const all = (cfg.rules || []).map((r, ri) => ({ ...r, ri }));   // ri: the rule's place in cfg.rules (holder counts key on it)
  const buckets = all.filter((r) => r.role === role).map((r) => { r.keys.forEach((k) => inRule.add(k)); return r.scope === "group" ? { ...r } : null; }).filter(Boolean);
  for (const r of all.filter((r) => r.role === role && r.scope === "token")) for (const k of r.keys) buckets.push({ ...r, keys: [k] });
  for (const k of keys) if (!inRule.has(k)) buckets.push({ role, scope: "token", keys: [k], ...cfg.roles[role], default: true });
  return buckets;
}
const unitWord = (m, unit) => (m === 1 ? (unit === "entries" ? "entry" : "claim") : unit);
export const ruleText = (r) => `${r.n} → ${r.m} ${unitWord(r.m, r.unit)}`
  + (r.maxIn !== null && r.maxIn !== undefined ? ` · at most ${r.maxIn} in` : "") + (r.maxOut !== null && r.maxOut !== undefined ? ` · at most ${r.maxOut} ${r.unit}` : "");

export const roleKeys = (cfg, role) => cfg.tokens.filter((t) => t.role === role).map((t) => t.key);
export const eventCollections = (cfg) => [...new Set([...cfg.tokens.map((t) => t.key), ...(cfg.resets || []).flatMap((r) => r.keys), ...(cfg.rules || []).flatMap((r) => (r.holder ? r.holder.keys : []))].map((k) => k.split(":")[0]))];

export const usesSnapshot = (cfg) => roleKeys(cfg, "hold").length > 0 && cfg.roles.hold.count === "snapshot";
export const hasHolderRules = (cfg) => (cfg.rules || []).some((r) => r.holder);
export const hasPriorUse = (cfg) => (cfg.rules || []).some((r) => r.priorUse);
// One collector's version of a 3v3nt with prior-use rules: each such rule split into "the inserts you burned in <from>"
// (used ratio) and "the other inserts" (other ratio), or the whole rule at the none ratio if they burned none of it.
// prior: Set of keys this collector burned in <from> (plus thr33s's extras).
export function personalize(cfg, prior, entered = true) {
  if (!hasPriorUse(cfg)) return cfg;
  const rules = [];
  for (const r of cfg.rules) {
    if (!r.priorUse) { rules.push(r); continue; }
    const { priorUse: pu, ...base } = r, mine = r.keys.filter((k) => prior.has(k)), rest = r.keys.filter((k) => !prior.has(k));
    const where = pu.name || (Array.isArray(pu.from) ? pu.from : [pu.from]).map((x) => x.replace(/-/g, " ")).join(" or ");
    const none = pu.noneIf === "noEntry" ? !entered : !mine.length;
    if (none) { rules.push({ ...base, n: pu.none.n, m: pu.none.m, label: `any ${pu.none.n} inserts (${pu.noneIf === "noEntry" ? "you didn't enter" : "you burned none on"} ${where})` }); continue; }
    if (mine.length) rules.push({ ...base, keys: mine, n: pu.used.n, m: pu.used.m, label: `any ${pu.used.n} of the inserts you burned on ${where}${pu.minus ? " (not used since)" : ""}` });
    if (rest.length) rules.push({ ...base, keys: rest, n: pu.other.n, m: pu.other.m, label: `any ${pu.other.n} of the ${mine.length ? "other " : ""}inserts` });
  }
  return { ...cfg, rules };
}
export const answerCorrect = (cfg, text) => { const a = String(text || "").toLowerCase(), q = cfg.question;
  return !!(q && a && q.accept.some((w) => a.includes(w)) && (q.also || []).every((g) => g.some((w) => a.includes(w)))); };
// The rule as it applies to this entry: a correct answer swaps in the answer ratio (as a holder ratio with no cap).
const withAnswer = (b, p) => (b.answer && p.answerOk ? { ...b, holder: { keys: [], n: b.answer.n, m: b.answer.m, per: null }, tiers: undefined } : null);
// How many editions of each rule's holder tokens this wallet held in `rows` (the snapshot): { [ri]: editions }.
export function holderCounts(cfg, rows, wallet) {
  const w = String(wallet || "").toLowerCase(), out = {};
  (cfg.rules || []).forEach((r, ri) => { if (!r.holder) return; const ks = new Set(r.holder.keys);
    const n = rows.reduce((a, x) => a + (String(x.wallet).toLowerCase() === w && ks.has(x.key) && x.balance > 0 ? x.balance : 0), 0); if (n > 0) out[ri] = n; });
  return out;
}
export function eventWindow(cfg, now = Date.now(), testMode = false) {
  const o = Date.parse(cfg.window.opens), c = Date.parse(cfg.window.closes);
  const open = testMode || (cfg.status === "published" && now >= o && now <= c);
  return { opens: cfg.window.opens, closes: cfg.window.closes, open, closed: !testMode && now > c, testMode, snapshotAt: cfg.snapshot.at || null, holdCount: cfg.roles.hold.count };
}

// rows: [{ key, wallet, balance }] from the snapshot tab or live holdings -> this wallet's holder tokens.
export function heldIn(cfg, rows, wallet) { return [...heldCounts(cfg, rows, wallet).keys()]; }
// ... and how many editions of each it held (what holder rules count).
export function heldCounts(cfg, rows, wallet) {
  const pool = new Set(roleKeys(cfg, "hold")), w = String(wallet || "").toLowerCase(), out = new Map();
  for (const r of rows) if (String(r.wallet).toLowerCase() === w && r.balance > 0 && pool.has(r.key)) out.set(r.key, (out.get(r.key) || 0) + r.balance);
  return out;
}

// payload: { hold: [{ key, qty }], burn: [{ key, qty }], vault: [{ key, qty }], cite: [key], pay: editions }
// hold qty = how many of the editions held the collector claims with (0 means not claimed).
export function cleanPayload(b) {
  const keys = (a) => (Array.isArray(a) ? a.map(String) : []);
  const qtys = (a) => (Array.isArray(a) ? a : []).filter((x) => Number(x?.qty) > 0).map((x) => ({ key: String(x.key), qty: Number(x.qty) }));
  const pay = Number(b?.pay) || 0;
  const out = { hold: qtys(b.hold), burn: qtys(b.burn), vault: qtys(b.vault), cite: keys(b.cite), pay: pay > 0 ? pay : 0 };
  // holderHeld: what the server counted at the snapshot ({ [ri]: editions }); the server always sets it on entry.
  const hh = b?.holderHeld && typeof b.holderHeld === "object" ? Object.entries(b.holderHeld).filter(([i, n]) => /^\d+$/.test(i) && Number.isInteger(n) && n > 0) : [];
  if (hh.length) out.holderHeld = Object.fromEntries(hh);
  if (typeof b?.answer === "string" && b.answer.trim()) out.answer = b.answer.trim().slice(0, 300);
  if (b?.answerOk === true) out.answerOk = true;   // the server's verdict; it always sets this itself on entry
  if (typeof b?.priorEntered === "boolean") out.priorEntered = b.priorEntered;   // server-set
  if (Array.isArray(b?.priorUsed)) out.priorUsed = b.priorUsed.map(String).filter((k) => /^[a-z0-9]+:\d+$/.test(k)).slice(0, 1000);   // server-set
  return out;
}

// What one rule gives for what was put in: only whole multiples of N, within the caps (else a problem).
// trim: for amounts still arriving, pay only whole multiples within the caps and report nothing.
// With a holder ratio and editions held (H): the holder ratio first, for whole groups, up to per × H claims (all of
// them when per is blank); what's left at the normal ratio. Caps (maxIn, maxOut) apply to the whole.
// The holder ratio for H editions held: the base one, or the highest tier whose min H reaches.
export function holderFor(h, H) {
  let e = { n: h.n, m: h.m, per: h.per };
  for (const t of h.tiers || []) if (H >= t.min) e = { n: t.n, m: t.m, per: t.per };
  return { keys: h.keys, ...e };
}
function applyRule(r, units, trim = false, H = 0) {
  if (r.holder && H > 0) return applyHolder({ ...r, holder: holderFor(r.holder, H) }, units, trim, H);
  return applyPlain(r, units, trim);
}
function applyHolder(r, units, trim, H) {
  const h = r.holder, cap = h.per === null || h.per === undefined ? Infinity : h.per * H;
  let u = units;
  if (trim && r.maxIn !== null && r.maxIn !== undefined) u = Math.min(u, r.maxIn);
  const groups = Math.min(Math.floor(u / h.n), h.m > 0 ? Math.floor(cap / h.m) : Math.floor(u / h.n));
  const uH = groups * h.n, outH = groups * h.m, rest = u - uH, capped = cap !== Infinity && h.m > 0 && groups === Math.floor(cap / h.m) && Math.floor(u / h.n) > groups;
  const problems = [];
  let restOut;
  if (!capped) {   // everything here is at the holder ratio
    if (rest) { if (trim) restOut = 0; else { problems.push(`in multiples of ${h.n} (your holder ratio)`); restOut = 0; } } else restOut = 0;
  } else {
    if (rest % r.n && !trim) problems.push(`past your holder limit (${cap} ${r.unit}), in multiples of ${r.n}`);
    restOut = Math.floor(rest / r.n) * r.m;
  }
  let out = outH + restOut;
  if (trim) { if (r.maxOut !== null && r.maxOut !== undefined) out = Math.min(out, r.maxOut); return { in: uH + (capped ? Math.floor(rest / r.n) * r.n : 0), out, problems: [] }; }
  if (r.maxIn !== null && r.maxIn !== undefined && units > r.maxIn) problems.push(`at most ${r.maxIn}`);
  if (r.maxOut !== null && r.maxOut !== undefined && out > r.maxOut) problems.push(`at most ${r.maxOut} ${r.unit}`);
  return { in: units, out, problems };
}
export const holderText = (r, H) => { if (!(r.holder && H > 0)) return ""; const h = holderFor(r.holder, H);
  return `you held ${H} at the snapshot: ${h.n} → ${h.m}${h.per !== null && h.per !== undefined ? ` for up to ${h.per * H} ${r.unit}, then ${r.n} → ${r.m}` : ""}`; };
function applyPlain(r, units, trim = false) {
  let u = units;
  if (trim) {
    if (r.maxIn !== null && r.maxIn !== undefined) u = Math.min(u, r.maxIn);
    u = Math.floor(u / r.n) * r.n;
    let out = (u / r.n) * r.m;
    if (r.maxOut !== null && r.maxOut !== undefined) out = Math.min(out, r.maxOut);
    return { in: u, out, problems: [] };
  }
  const problems = [];
  if (u % r.n) problems.push(`in multiples of ${r.n}`);
  if (r.maxIn !== null && r.maxIn !== undefined && u > r.maxIn) problems.push(`at most ${r.maxIn}`);
  const out = Math.floor(u / r.n) * r.m;
  if (r.maxOut !== null && r.maxOut !== undefined && out > r.maxOut) problems.push(`at most ${r.maxOut} ${r.unit}`);
  return { in: u, out, problems };
}
// Units each token puts in: cite = 1 (if cited); hold, burn, vault = the amount chosen.
function unitsFor(role, p) {
  if (role === "cite") return new Map(p.cite.map((k) => [k, 1]));
  const m = new Map(); for (const x of p[role]) m.set(x.key, (m.get(x.key) || 0) + x.qty); return m;
}
// The result of an entry: { claims, entries, lines: [{ role, keys, label, rule, in, out, unit }], problems }.
export function outcome(cfg, p) {
  const res = { claims: 0, entries: 0, lines: [], problems: [] };
  if (p.pay > 0) {   // each paid edition is one claim, counted from the commitment (payment is off chain)
    res.claims += p.pay;
    res.lines.push({ role: "pay", keys: [], label: null, rule: payText(cfg.pay || PAY_DEFAULT), in: p.pay, out: p.pay, unit: "claims", amount: payTotal((cfg.pay || {}).cost, p.pay) });
  }
  for (const r of cfg.resets || []) {   // the reset burn earns nothing itself; it gives back inserts (resetPlan)
    const ls = p.burn.filter((x) => r.keys.includes(x.key)); if (!ls.length) continue;
    const q = ls.reduce((a, x) => a + x.qty, 0), st = q / r.perStep;
    res.lines.push({ role: "reset", keys: ls.map((x) => x.key), label: `reset ${r.from}`, rule: `${r.perStep} per step` + (Number.isInteger(st) && st >= 1 && st <= 5 ? ` · ${st} step${st !== 1 ? "s" : ""}: ${RESET_PCT[st] === null ? "no limit" : RESET_PCT[st] + "%"}` : ""), in: q, out: 0, unit: "claims" });
  }
  for (const role of ROLES) {
    const units = unitsFor(role, p);
    if (!units.size) continue;
    for (const b of ruleBuckets(cfg, role)) {
      const u = b.keys.reduce((a, k) => a + (units.get(k) || 0), 0);
      if (!b.keys.some((k) => units.has(k))) continue;
      const wa = role === "burn" ? withAnswer(b, p) : null;
      const H = wa ? 1 : role === "burn" ? ((p.holderHeld || {})[b.ri] || 0) : 0;
      const r = applyRule(wa || b, u, false, H);
      const name = b.scope === "group" ? b.label : b.keys[0];
      r.problems.forEach((x) => res.problems.push(`${name}: ${role === "cite" ? "cite" : role === "hold" ? "hold" : role === "burn" ? "burn" : "send to 3vault"} ${x}`));
      res[b.unit] += r.out;
      res.lines.push({ role, keys: b.keys.filter((k) => units.has(k)), label: b.scope === "group" ? b.label : null, rule: ruleText(b) + (wa ? ` · answered correctly: ${b.answer.n} → ${b.answer.m}` : H && b.holder ? ` · ${holderText(b, H)}` : ""), in: r.in, out: r.out, unit: b.unit });
    }
  }
  return res;
}

// From a collector's entries in earlier 3v3nts, the pieces they may not use here: { role: Set(keys) }.
// resetFrom: the night a reset gives back (its burns aren't excluded here; the same piece used in another night still is).
export function excludedFor(cfg, priorEntries, resetFrom = null) {
  const out = Object.fromEntries(ROLES.map((r) => [r, new Set()]));
  for (const x of cfg.exclude || []) {
    const p = priorEntries[x.from]; if (!p) continue;
    for (const r of x.roles) { if (r === "burn" && x.from === resetFrom) continue; for (const it of p[r] || []) out[r].add(typeof it === "string" ? it : it.key); }
  }
  return out;
}
export const resetKeys = (cfg) => new Set((cfg.resets || []).flatMap((r) => r.keys));
export const RESET_PCT = [0, 25, 50, 75, 100, null];   // by steps; 5 steps: no limit
// The burn claims (not pay, not entries) an entry made, by that 3v3nt's own rules: what a reset's percentage is of.
export function burnClaims(cfg, p) { return outcome(cfg, p).lines.filter((l) => l.role === "burn" && l.unit === "claims").reduce((a, l) => a + l.out, 0); }
export const resetCap = (base, steps) => (steps >= 5 ? null : Math.floor((base * steps) / 4));
// Claims an entry makes with the given inserts, by this 3v3nt's burn rules, counted exactly (a group of 3 → 1 counts
// each insert as 1/3 of a claim), so a cap can't be slipped past by mixing in fresh inserts.
export function claimsWith(cfg, p, keys) {
  let c = 0;
  const units = unitsFor("burn", p);
  for (const b of ruleBuckets(cfg, "burn")) {
    if (b.unit !== "claims") continue;
    const H = (p.holderHeld || {})[b.ri] || 0, hf = b.holder && H > 0 ? holderFor(b.holder, H) : null;
    let rate = hf ? Math.max(b.m / b.n, hf.m / hf.n) : b.m / b.n;
    if (b.answer && p.answerOk) rate = Math.max(rate, b.answer.m / b.answer.n);   // the better ratio: counts high, never lets a cap slip
    for (const k of b.keys) if (keys.has(k)) c += (units.get(k) || 0) * rate;
  }
  return c;
}
// The reset in an entry, if any: { reset, from, qty, steps, pct, base, cap, unlocked: Set, problems }.
// prior: this collector's payloads in earlier 3v3nts by id; priorCfgs: those 3v3nts' configs by id.
export function resetPlan(cfg, p, prior, priorCfgs) {
  const rk = resetKeys(cfg);
  const lines = p.burn.filter((x) => rk.has(x.key));
  if (!lines.length) return null;
  const opts = [...new Set(lines.map((x) => cfg.resets.find((r) => r.keys.includes(x.key))))];
  const plan = { problems: [], unlocked: new Set() };
  if (opts.length > 1) { plan.problems.push("one reset per entry"); return plan; }
  const r = opts[0], qty = lines.reduce((a, x) => a + x.qty, 0);
  Object.assign(plan, { reset: r, from: r.from, qty, steps: qty / r.perStep });
  if (!Number.isInteger(plan.steps) || plan.steps < 1 || plan.steps > 5) {
    plan.problems.push(`the reset for ${r.from} is ${r.perStep} edition${r.perStep !== 1 ? "s" : ""} per step, 1 to 5 steps (${[1, 2, 3, 4, 5].map((n) => n * r.perStep).join(", ")})`);
    return plan;
  }
  const pp = prior[r.from];
  if (!pp || !priorCfgs[r.from]) { plan.problems.push(`you have no entry in ${r.from} to reset`); return plan; }
  plan.pct = RESET_PCT[plan.steps];
  plan.base = burnClaims(priorCfgs[r.from], cleanPayload(pp));
  plan.cap = resetCap(plan.base, plan.steps);
  // What comes back: what they burned that night, unless another excluded night also has it.
  const others = excludedFor({ ...cfg, exclude: (cfg.exclude || []).filter((x) => x.from !== r.from) }, prior).burn;
  for (const it of pp.burn || []) { const k = typeof it === "string" ? it : it.key; if (!others.has(k)) plan.unlocked.add(k); }
  return plan;
}
export const resetText = (plan) => `${plan.steps} step${plan.steps !== 1 ? "s" : ""}: ${plan.pct === null ? "no limit" : `${plan.pct}% of your ${plan.base} burn claims in ${plan.from} = up to ${plan.cap} claims`} with the inserts it unlocks (locked because you used them in ${plan.from})`;
// held: Set of holder tokens this wallet qualifies with (snapshot or now); live: Map key -> balance now.
export function checkEntry(cfg, p, held, live, heldN = new Map(), excluded = null, plan = null) {
  const out = [];
  if (plan) out.push(...plan.problems);
  if (excluded) for (const r of ROLES) for (const it of p[r] || []) {
    const k = typeof it === "string" ? it : it.key;
    if (excluded[r].has(k)) out.push(`you used ${k} in an earlier 3v3nt, so it isn't available to you here`);
  }
  const pool = Object.fromEntries(ROLES.map((r) => [r, new Set(roleKeys(cfg, r))]));
  for (const k of resetKeys(cfg)) pool.burn.add(k);   // reset paintings are burned too
  const twice = (list, what) => { const s = new Set(); for (const k of list) { if (s.has(k)) out.push(`${k} is ${what} twice`); s.add(k); } };
  for (const x of p.hold) {
    if (!pool.hold.has(x.key)) out.push(`${x.key} isn't a holder token in this 3v3nt`);
    else if (!held.has(x.key)) out.push(cfg.roles.hold.count === "snapshot" ? `your wallet didn't hold ${x.key} at the snapshot` : `your wallet doesn't hold ${x.key}`);
    else if (!Number.isInteger(x.qty) || x.qty < 1) out.push(`choose a whole number of ${x.key}`);
    else if (x.qty > (heldN.get(x.key) || 0)) out.push(cfg.roles.hold.count === "snapshot" ? `you held only ${heldN.get(x.key) || 0} of ${x.key} at the snapshot` : `you hold only ${heldN.get(x.key) || 0} of ${x.key}`);
  }
  twice(p.hold.map((x) => x.key), "claimed");
  const need = new Map();   // editions sent anywhere, per token: burn and vault draw on the same balance
  for (const r of ["burn", "vault"]) {
    for (const x of p[r]) {
      if (!pool[r].has(x.key)) { out.push(`${x.key} can't be sent to ${DEST[r]} in this 3v3nt`); continue; }
      if (!Number.isInteger(x.qty) || x.qty < 1) { out.push(`choose a whole number of ${x.key}`); continue; }
      need.set(x.key, (need.get(x.key) || 0) + x.qty);
    }
    twice(p[r].map((x) => x.key), "listed");
  }
  for (const [k, q] of need) if (q > (live.get(k) || 0)) out.push(`you hold only ${live.get(k) || 0} of ${k}`);
  for (const k of p.cite) if (!pool.cite.has(k)) out.push(`${k} can't be cited in this 3v3nt`);
  twice(p.cite, "cited");
  if (p.pay) {
    const pay = cfg.pay || PAY_DEFAULT;
    if (!pay.enabled) out.push("this 3v3nt has no pay option");
    else if (!Number.isInteger(p.pay) || p.pay < 1) out.push("choose a whole number of editions to pay for");
    else if (pay.maxPer !== null && pay.maxPer !== undefined && p.pay > pay.maxPer) out.push(`pay for at most ${pay.maxPer} editions`);
  }
  if (!out.length) out.push(...outcome(cfg, p).problems);
  if (!out.length && plan && plan.cap !== null && plan.cap !== undefined) {
    const used = claimsWith(cfg, p, plan.unlocked);
    if (used > plan.cap + 1e-9) out.push(`with ${plan.steps} reset step${plan.steps !== 1 ? "s" : ""} (${plan.pct}%) you can claim up to ${plan.cap} with the inserts it unlocks from ${plan.from}; this entry claims ${+used.toFixed(2)} with them`);
  }
  if (!ROLES.some((r) => p[r].length) && !p.pay) out.push("choose at least one token, or editions to pay for");
  return out;
}

// { claims, entries } if everything sent arrives.
export function entryClaims(cfg, p) { const o = outcome(cfg, p); return { claims: o.claims, entries: o.entries }; }

// Pending editions (owed, not minted yet) can be burned or vaulted too (thr33s's rule): the minted editions are sent
// now; the rest are a commitment, sent once minted. The server sets x.pending on each burn/vault line at entry.
// What moves on chain now: [{ key, dest, qty }] (the minted part only)
export const moves = (p) => [...p.burn.map((x) => ({ key: x.key, dest: DEST.burn, qty: x.qty - (x.pending || 0) })), ...p.vault.map((x) => ({ key: x.key, dest: DEST.vault, qty: x.qty - (x.pending || 0) }))].filter((m) => m.qty > 0);
// Splits each burn/vault line into what's sent now (minted, up to the wallet's balance) and what's committed (pending).
export function splitPending(p, onChain) {
  const left = new Map(onChain);
  for (const r of ["burn", "vault"]) for (const x of p[r]) {
    const now = Math.min(x.qty, Math.max(0, left.get(x.key) || 0));
    left.set(x.key, (left.get(x.key) || 0) - now);
    if (x.qty - now > 0) x.pending = x.qty - now; else delete x.pending;
  }
  return p;
}

// sent: { "key>dest": { sent } } from sentTo. Burns and vaults count only up to the amount committed, and a rule
// only pays out on what has arrived (a group of 3 → 2 pays nothing until all 3 are in).
export function confirmedClaims(cfg, p, sent) {
  const arrived = {};
  const pa = { ...p, burn: [], vault: [] };
  for (const r of ["burn", "vault"]) for (const x of p[r]) {
    const k = `${x.key}>${DEST[r]}`, pend = x.pending || 0, s = Math.min(x.qty - pend, (sent[k] || {}).sent || 0);
    arrived[k] = s; if (s + pend > 0) pa[r].push({ key: x.key, qty: s + pend });   // committed pending editions count from the commitment
  }
  const all = outcome(cfg, p), now = outcomeLenient(cfg, pa);
  return { arrived, claims: now.claims, entries: now.entries, pending: all.claims - now.claims, pendingEntries: all.entries - now.entries };
}
// Like outcome, but what has arrived so far pays only its whole multiples (no refusals: it's partway there).
function outcomeLenient(cfg, p) {
  const res = { claims: 0, entries: 0 };
  res.claims += p.pay || 0;   // paid editions count from the commitment
  for (const role of ROLES) {
    const units = unitsFor(role, p);
    for (const b of ruleBuckets(cfg, role)) {
      const u = b.keys.reduce((a, k) => a + (units.get(k) || 0), 0);
      if (!u) continue;
      const wa = role === "burn" ? withAnswer(b, p) : null;
      const r = applyRule(wa || b, u, true, wa ? 1 : role === "burn" ? ((p.holderHeld || {})[b.ri] || 0) : 0);   // whole multiples, caps trimmed
      res[b.unit] += r.out;
    }
  }
  return res;
}

function pendingNote(p, l) {
  if (l.role !== "burn" && l.role !== "vault") return "";
  const pend = p[l.role].filter((x) => l.keys.includes(x.key)).reduce((a, x) => a + (x.pending || 0), 0);
  return pend ? ` (${l.in - pend} sent now, ${pend} pending mint: committed, sent once minted)` : "";
}
export function entryMessage(cfg, wallet, p, names, issuedAt, plan = null) {
  const nm = (k) => names[k] || k;
  const o = outcome(cfg, p);
  const verb = { hold: "claimed by holding", cite: "cited", burn: "to burn at 333burn", vault: "to 3vault", reset: "reset burn at 333burn" };
  const lines = o.lines.map((l) => l.role === "pay"
    ? `  commits to pay ${l.amount} ${cfg.pay.currency} for ${l.in} edition${l.in !== 1 ? "s" : ""} (${l.rule}), paid off chain → ${l.out} ${l.unit}`
    : `  ${verb[l.role]}: ${l.label ? `${l.label} (${l.keys.map(nm).join(", ")})` : nm(l.keys[0])}`
    + `${l.role === "cite" ? "" : " x" + l.in}${pendingNote(p, l)} [${l.rule}] → ${l.out} ${l.unit}`);
  if (plan && plan.reset && !plan.problems.length) lines.unshift(`  reset: ${resetText(plan)}`);
  if (cfg.question) lines.unshift(`  your answer: ${p.answer ? JSON.stringify(p.answer) : "(none)"}: ${p.answerOk ? "correct" : p.answer ? "not correct" : "no answer"}`);
  return `thr33som3s 3v3nt: ${cfg.name}\nentry: final, one per collector\n\nwallet: ${wallet}\nsigned: ${issuedAt}\n\n${lines.join("\n")}\n\n`
    + `if everything sent arrives by the close: ${o.claims} claim${o.claims !== 1 ? "s" : ""}, ${o.entries} entr${o.entries !== 1 ? "ies" : "y"} on the wheel\n\nSigning is free and moves nothing now.`;
}
