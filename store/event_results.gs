var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __objRest = (source, exclude) => {
  var target = {};
  for (var prop in source)
    if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
      target[prop] = source[prop];
  if (source != null && __getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(source)) {
      if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
        target[prop] = source[prop];
    }
  return target;
};
const IPFS_GATEWAY = "https://metadata.thr33som3s.com/ipfs/";
const COLLECTIONS = [
  { key: "univ3rs3", label: "univ3rs3", chain: "ethereum", contract: "0xb20b9fb2657bc527cc8a5cb707071095113cab3b", sheet: "1qnlN5EHwSn71bjMFKCu9y71DUdNnkvcVda6AA2HPi-s" },
  { key: "bulk", label: "bulk", chain: "base", contract: "0x2e199bc11fa4c8918792da731328412eed861ab2", sheet: "1s_8-7x5Sq9vnARg1myRKWHnjqjyoj-7QXelol0l8xwQ" },
  { key: "thr33zi3s", label: "thr33zi3s", chain: "ethereum", contract: "0xdee1996336fcabb458c2b92fce19cf84eb587e64", sheet: "1aWO-XB7n409h2_9xoVq9f8q72kU3t7L2PsVYWPK8S9o" },
  { key: "gen2", label: "gen2", chain: "ethereum", contract: "0x8c6ebfc76199f379e706af27ad68f5340cc5b4e2", sheet: "1fmYevh7PteIB8VD7u7MstffY8ZR6qK6BgKrgUEVVQRU" },
  { key: "gen3", label: "gen3", chain: "ethereum", contract: "0xfdc33f1417086244e35096ff3bdf6192bd6f9f0b", sheet: "1i15K-52jj4wMYMRWUcYrZuwxJQcAXcFPn-ocglmkxgg" },
  { key: "guest", label: "guest", chain: "ethereum", contract: "0xac49356040d92ddfc37fba0385f6455d6ce1b6f6", sheet: "1KQh5V76-jcTQxTAhAIHZvGQHNhbP6_yGKcnCutbmaJs" }
];
const FAMILIES_SHEET = "1avlL5zyANxPAb8O-ZXytw2gLU33CGO7jcAcyWEC6hmk";
const SLOT_FIELDS = ["hair/hat", "eyes", "face/mouth", "shirt/torso", "arms", "accessories", "background"];
const norm = (s) => String(s != null ? s : "").trim().replace(/\s+/g, " ");
const up = (s) => norm(s).toUpperCase();
const EMPTY = /* @__PURE__ */ new Set(["", "NULL", "NONE", "N/A"]);
function canonField(h) {
  const k = norm(h).toLowerCase();
  if (k === "token_id") return "token_id";
  if (k === "card_name" || k === "name") return "name";
  if (k === "ipfs_hash" || k === "image" || k === "image_ipfs") return "_image";
  if (k === "description") return "_description";
  if (k === "glasses/eyes" || k === "face/eyes") return "eyes";
  if (/^arms(_\d+)?$/.test(k)) return "arms";
  if (k === "accessory" || k === "accessories") return "accessories";
  if (k === "33" || k === "thirty thr33") return "thirty thr33";
  return k;
}
function cleanValue(v) {
  let s = norm(v);
  if (EMPTY.has(s.toUpperCase())) return "";
  return s.replace(/^DK\b/i, "DARK").replace(/^LT\b/i, "LIGHT");
}
const PINNED_ON_OWN_GATEWAY = /* @__PURE__ */ new Set(["thr33zi3s", "gen2"]);
const IMAGE_FROM_CHAIN = /* @__PURE__ */ new Set(["guest"]);
function imageUrl(v, collKey) {
  const s = norm(v);
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) {
    const i = s.indexOf("/ipfs/");
    return PINNED_ON_OWN_GATEWAY.has(collKey) && i >= 0 ? IPFS_GATEWAY + s.slice(i + 6) : s;
  }
  if (s.startsWith("ipfs://")) return IPFS_GATEWAY + s.slice(7);
  if (/^(Qm|baf)/.test(s)) return IPFS_GATEWAY + s;
  return s;
}
function buildCollection(coll, rows) {
  const header = (rows[0] || []).map(canonField);
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const idIdx = header.indexOf("token_id");
    const id = norm(r[idIdx >= 0 ? idIdx : 0]);
    if (!id) continue;
    const t = { key: `${coll.key}:${id}`, coll: coll.key, id, name: "", image: "", traits: {} };
    header.forEach((f, j) => {
      var _a;
      const raw = r[j];
      if (f === "name") {
        t.name = norm(raw);
        return;
      }
      if (f === "_image") {
        if (!t.image) t.image = imageUrl(raw, coll.key);
        return;
      }
      if (!f || f.startsWith("_") || f === "token_id") return;
      const v = cleanValue(raw);
      if (!v) return;
      if (f === "arms") ((_a = t.traits).arms || (_a.arms = [])).push(v);
      else t.traits[f] = v;
    });
    out.push(t);
  }
  return out;
}
const valuesOf = (t, f) => {
  const v = t.traits[f];
  return v === void 0 ? [] : Array.isArray(v) ? v : [v];
};
function parseFamilies(memberRows, treeRows) {
  const body = (rows) => (rows || []).slice(1).filter((r) => r && norm(r[0]));
  return {
    members: body(memberRows).filter((r) => norm(r[1])).map((r) => ({ family: norm(r[0]), value: norm(r[1]), slot: norm(r[2]).toLowerCase(), collection: norm(r[3]).toLowerCase() })),
    tree: body(treeRows).map((r) => ({ family: norm(r[0]), parent: norm(r[1]) }))
  };
}
function applyFamilies(tokens, fam) {
  const parent = new Map(fam.tree.map((t) => [up(t.family), t.parent]));
  const label = /* @__PURE__ */ new Map();
  for (const m of fam.members) label.set(up(m.family), m.family);
  for (const t of fam.tree) label.set(up(t.family), t.family);
  const lineage = (f) => {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    let cur = f;
    while (cur && !seen.has(up(cur))) {
      seen.add(up(cur));
      out.push(label.get(up(cur)) || cur);
      cur = parent.get(up(cur));
    }
    return out;
  };
  const byValue = /* @__PURE__ */ new Map();
  for (const m of fam.members) {
    const k = up(cleanValue(m.value));
    if (!byValue.has(k)) byValue.set(k, []);
    byValue.get(k).push(m);
  }
  const unassigned = Object.fromEntries(SLOT_FIELDS.map((f) => [f, {}]));
  for (const t of tokens) {
    delete t.traits.family;
    const fs = /* @__PURE__ */ new Set();
    for (const f of SLOT_FIELDS) for (const v of valuesOf(t, f)) {
      const hits = (byValue.get(up(v)) || []).filter((m) => (!m.slot || m.slot === f) && (!m.collection || m.collection === t.coll));
      if (!hits.length) {
        const u = unassigned[f];
        u[v] = (u[v] || 0) + 1;
      }
      for (const m of hits) for (const a of lineage(m.family)) fs.add(a);
    }
    if (fs.size) t.traits.family = [...fs];
  }
  return unassigned;
}
const ROLES = ["hold", "burn", "vault", "cite"];
const ROLE_LABEL = { hold: "holder", burn: "burn", vault: "vault", cite: "cite" };
const DEST = { burn: "333burn", vault: "3vault" };
const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;
const SNAPSHOT_BEFORE_MS = 10 * 60 * 1e3;
const PUBLISH_CUTOFF_MS = 30 * 60 * 1e3;
const UNITS = ["claims", "entries"];
const ROLE_DEFAULT = {
  hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 },
  burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
  vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
  cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }
};
const PAY_DEFAULT = { enabled: false, cost: "", currency: "", maxPer: null, maxTotal: null };
const DECIMAL_RE = /^\d+(\.\d{1,18})?$/;
function payTotal(cost, qty) {
  if (!DECIMAL_RE.test(String(cost))) return "";
  const [w, f = ""] = String(cost).split(".");
  const digits = (w + f).split("").map(Number), q = Math.floor(Number(qty)) || 0;
  let carry = 0;
  const out = [];
  for (let i = digits.length - 1; i >= 0; i--) {
    const x = digits[i] * q + carry;
    out.unshift(x % 10);
    carry = Math.floor(x / 10);
  }
  while (carry > 0) {
    out.unshift(carry % 10);
    carry = Math.floor(carry / 10);
  }
  const t = out.join("").padStart(f.length + 1, "0");
  const int = t.slice(0, t.length - f.length).replace(/^0+(?=\d)/, ""), frac = f.length ? t.slice(t.length - f.length).replace(/0+$/, "") : "";
  return frac ? `${int}.${frac}` : int;
}
const payText = (pay) => `${pay.cost} ${pay.currency} per edition`;
function blankEvent(id, name = "") {
  return {
    id,
    name,
    intro: [],
    status: "draft",
    window: { opens: "", closes: "" },
    snapshot: { tab: "", at: "" },
    tokens: [],
    roles: JSON.parse(JSON.stringify(ROLE_DEFAULT)),
    rules: [],
    pay: __spreadValues({}, PAY_DEFAULT)
  };
}
const whole = (v, d, min = 0) => v === "" || v === null || v === void 0 || isNaN(Number(v)) ? d : Math.max(min, Math.floor(Number(v)));
const cap = (src, k, d) => src && Object.prototype.hasOwnProperty.call(src, k) ? whole(src[k], null) : d;
function cleanRule(src, role, d) {
  const legacy = src && src.m === void 0 && src.claims !== void 0;
  const r = {
    n: whole(src == null ? void 0 : src.n, d.n, 1),
    m: whole(legacy ? src.claims : src == null ? void 0 : src.m, d.m),
    unit: UNITS.includes(src == null ? void 0 : src.unit) ? src.unit : d.unit,
    // A cap that's given but blank means no maximum; a cap that isn't given at all takes the default.
    maxIn: legacy ? role !== "hold" ? whole(src.max, null) : null : cap(src, "maxIn", d.maxIn),
    maxOut: legacy ? role === "hold" ? whole(src.claims, null) : null : cap(src, "maxOut", d.maxOut)
  };
  return r;
}
function cleanEvent(c, now = Date.now()) {
  var _a, _b, _c, _d, _e, _f;
  const problems = [];
  const id = String((c == null ? void 0 : c.id) || "").toLowerCase();
  if (!ID_RE.test(id)) problems.push("the 3v3nt id must be 2\u201341 lowercase letters, numbers or hyphens");
  const out = blankEvent(id, String((c == null ? void 0 : c.name) || "").slice(0, 120));
  out.intro = (Array.isArray(c == null ? void 0 : c.intro) ? c.intro : String((c == null ? void 0 : c.intro) || "").split(/\n\s*\n/)).map((p) => String(p).trim()).filter(Boolean).slice(0, 30);
  out.status = (c == null ? void 0 : c.status) === "published" ? "published" : "draft";
  const iso = (v) => Date.parse(v) ? new Date(v).toISOString() : "";
  out.window = { opens: iso((_a = c == null ? void 0 : c.window) == null ? void 0 : _a.opens), closes: iso((_b = c == null ? void 0 : c.window) == null ? void 0 : _b.closes) };
  out.snapshot = { tab: `snapshot-${id}`, at: out.window.opens ? new Date(Date.parse(out.window.opens) - SNAPSHOT_BEFORE_MS).toISOString() : "" };
  const seen = /* @__PURE__ */ new Set();
  for (const t of Array.isArray(c == null ? void 0 : c.tokens) ? c.tokens : []) {
    const key = String((t == null ? void 0 : t.key) || "");
    if (!/^[a-z0-9]+:\d+$/.test(key) || seen.has(key)) continue;
    seen.add(key);
    out.tokens.push({ key, role: ROLES.includes(t.role) ? t.role : null });
  }
  for (const r of ROLES) {
    out.roles[r] = cleanRule(((_c = c == null ? void 0 : c.roles) == null ? void 0 : _c[r]) || {}, r, ROLE_DEFAULT[r]);
    if (r === "cite") out.roles.cite.n = 1;
    if (r === "hold") out.roles.hold.count = ((_e = (_d = c == null ? void 0 : c.roles) == null ? void 0 : _d.hold) == null ? void 0 : _e.count) === "entry" ? "entry" : "snapshot";
  }
  const roleOf = new Map(out.tokens.map((t) => [t.key, t.role]));
  const ruled = /* @__PURE__ */ new Set();
  let gi = 0;
  for (const src of Array.isArray(c == null ? void 0 : c.rules) ? c.rules : []) {
    const role = ROLES.includes(src == null ? void 0 : src.role) ? src.role : null;
    if (!role) continue;
    const keys = [...new Set((Array.isArray(src.keys) ? src.keys : []).map(String))].filter((k) => roleOf.get(k) === role && !ruled.has(k));
    if (!keys.length) continue;
    const scope = src.scope === "group" && keys.length > 1 ? "group" : "token";
    const rule = __spreadValues({ role, scope, keys }, cleanRule(src, role, ROLE_DEFAULT[role]));
    if (role === "cite" && scope === "token") rule.n = 1;
    if (scope === "group") rule.label = String(src.label || "").trim().slice(0, 40) || `group ${String.fromCharCode(65 + gi % 26)}`;
    if (scope === "group") gi++;
    const h = src.holder;
    if (role === "burn" && h && typeof h === "object") {
      const hk = [...new Set((Array.isArray(h.keys) ? h.keys : []).map(String))].filter((k) => /^[a-z0-9]+:\d+$/.test(k));
      const tiers = (Array.isArray(h.tiers) ? h.tiers : []).map((t) => ({ min: whole(t == null ? void 0 : t.min, 2, 2), n: whole(t == null ? void 0 : t.n, 1, 1), m: whole(t == null ? void 0 : t.m, 1, 0), per: whole(t == null ? void 0 : t.per, null, 1) })).sort((a, b) => a.min - b.min).filter((t, i, a) => i === 0 || t.min !== a[i - 1].min);
      if (hk.length) rule.holder = __spreadValues({ keys: hk, n: whole(h.n, 1, 1), m: whole(h.m, 1, 0), per: whole(h.per, null, 1) }, tiers.length ? { tiers } : {});
      else problems.push(`${rule.label || keys[0]}: choose the token(s) collectors hold for the holder ratio`);
    }
    if (role === "burn" && src.answer && typeof src.answer === "object") rule.answer = { n: whole(src.answer.n, 1, 1), m: whole(src.answer.m, 1, 0) };
    const puFrom = src.priorUse && (Array.isArray(src.priorUse.from) ? src.priorUse.from : [src.priorUse.from]).map((x) => String(x || "").toLowerCase()).filter((x) => ID_RE.test(x));
    if (role === "burn" && src.priorUse && typeof src.priorUse === "object" && puFrom.length) {
      const r2 = (x) => ({ n: whole(x == null ? void 0 : x.n, 1, 1), m: whole(x == null ? void 0 : x.m, 1, 0) });
      const extra = {};
      for (const [w, ks] of Object.entries(src.priorUse.extra || {})) if (/^0x[0-9a-fA-F]{40}$/.test(w) && Array.isArray(ks)) extra[w.toLowerCase()] = ks.map(String).filter((k) => keys.includes(k));
      const minus = (Array.isArray(src.priorUse.minus) ? src.priorUse.minus : []).map((x) => String(x).toLowerCase()).filter((x) => ID_RE.test(x));
      rule.priorUse = __spreadValues(__spreadValues(__spreadValues({
        from: puFrom.length === 1 ? puFrom[0] : puFrom,
        used: r2(src.priorUse.used),
        other: r2(src.priorUse.other),
        none: r2(src.priorUse.none),
        extra
      }, minus.length ? { minus } : {}), src.priorUse.noneIf === "noEntry" ? { noneIf: "noEntry" } : {}), src.priorUse.name ? { name: String(src.priorUse.name).slice(0, 80) } : {});
    }
    keys.forEach((k) => ruled.add(k));
    out.rules.push(rule);
  }
  const pay = (c == null ? void 0 : c.pay) || {};
  out.pay = {
    enabled: !!pay.enabled,
    cost: DECIMAL_RE.test(String((_f = pay.cost) != null ? _f : "").trim()) ? String(pay.cost).trim().replace(/^0+(?=\d)/, "") : "",
    currency: String(pay.currency || "").trim().slice(0, 12),
    maxPer: whole(pay.maxPer, null, 1),
    maxTotal: whole(pay.maxTotal, null, 1)
  };
  out.exclude = (Array.isArray(c == null ? void 0 : c.exclude) ? c.exclude : []).map((x) => ({
    from: String((x == null ? void 0 : x.from) || "").toLowerCase(),
    roles: (Array.isArray(x == null ? void 0 : x.roles) ? x.roles : ["burn"]).filter((r) => ROLES.includes(r))
  })).filter((x) => ID_RE.test(x.from) && x.from !== id && x.roles.length);
  const tokenKeys = new Set(out.tokens.map((t) => t.key)), resetSeen = /* @__PURE__ */ new Set(), resetFrom = /* @__PURE__ */ new Set();
  out.resets = [];
  for (const x of Array.isArray(c == null ? void 0 : c.resets) ? c.resets : []) {
    const from = String((x == null ? void 0 : x.from) || "").toLowerCase();
    const keys = [...new Set((Array.isArray(x == null ? void 0 : x.keys) ? x.keys : []).map(String))].filter((k) => /^[a-z0-9]+:\d+$/.test(k));
    const r = { from, keys, perStep: whole(x == null ? void 0 : x.perStep, 1, 1) };
    if (!out.exclude.some((e) => e.from === from && e.roles.includes("burn"))) {
      problems.push(`a reset has to reset a 3v3nt ticked under earlier burns (${from || "none chosen"})`);
      continue;
    }
    if (resetFrom.has(from)) {
      problems.push(`there's already a reset for ${from}`);
      continue;
    }
    if (!keys.length) {
      problems.push(`choose the painting(s) that reset ${from}`);
      continue;
    }
    const both = keys.find((k) => tokenKeys.has(k) || resetSeen.has(k));
    if (both) {
      problems.push(`${both} can't be a reset painting and ${tokenKeys.has(both) ? "a token in this 3v3nt" : "in another reset"} too`);
      continue;
    }
    keys.forEach((k) => resetSeen.add(k));
    resetFrom.add(from);
    out.resets.push(r);
  }
  const q = c == null ? void 0 : c.question;
  if (q && typeof q === "object" && String(q.text || "").trim()) {
    out.question = { text: String(q.text).trim().slice(0, 1e3), accept: [...new Set((Array.isArray(q.accept) ? q.accept : []).map((w) => String(w).trim().toLowerCase()).filter(Boolean))] };
    if (typeof q.intent === "string" && q.intent.trim()) out.question.intent = q.intent.trim().slice(0, 4e3);
    if (!out.question.accept.length && !out.question.intent) problems.push("the question needs an answer (accepted words or a judge intent)");
    const also = (Array.isArray(q.also) ? q.also : []).map((g) => [...new Set((Array.isArray(g) ? g : [g]).map((w) => String(w).trim().toLowerCase()).filter(Boolean))]).filter((g) => g.length);
    if (also.length) out.question.also = also;
  }
  if (out.rules.some((r) => r.answer) && !out.question) problems.push("an answer ratio needs a question");
  if (typeof (c == null ? void 0 : c.teaser) === "string" && c.teaser.trim()) out.teaser = c.teaser.trim().slice(0, 1e3);
  if (out.teaser && (c == null ? void 0 : c.teaserFrom) && !isNaN(Date.parse(c.teaserFrom))) out.teaserFrom = new Date(c.teaserFrom).toISOString();
  if (out.status === "published") {
    if (!out.name) problems.push("give the 3v3nt a name before publishing");
    if (out.pay.enabled && (!out.pay.cost || !out.pay.currency)) problems.push("the pay option needs a cost per edition and a currency");
    if (!(Date.parse(out.window.opens) < Date.parse(out.window.closes))) problems.push("set when the 3v3nt opens and closes");
    else if (Date.parse(out.window.opens) - now < PUBLISH_CUTOFF_MS) problems.push("a 3v3nt has to be published at least 30 minutes before it opens");
    if (!out.tokens.some((t) => t.role) && !out.pay.enabled) problems.push("assign at least one token to a role, or turn on the pay option");
  }
  return { config: out, problems };
}
function ruleBuckets(cfg, role) {
  const keys = roleKeys(cfg, role), inRule = /* @__PURE__ */ new Set();
  const all = (cfg.rules || []).map((r, ri) => __spreadProps(__spreadValues({}, r), { ri }));
  const buckets = all.filter((r) => r.role === role).map((r) => {
    r.keys.forEach((k) => inRule.add(k));
    return r.scope === "group" ? __spreadValues({}, r) : null;
  }).filter(Boolean);
  for (const r of all.filter((r2) => r2.role === role && r2.scope === "token")) for (const k of r.keys) buckets.push(__spreadProps(__spreadValues({}, r), { keys: [k] }));
  for (const k of keys) if (!inRule.has(k)) buckets.push(__spreadProps(__spreadValues({ role, scope: "token", keys: [k] }, cfg.roles[role]), { default: true }));
  return buckets;
}
const unitWord = (m, unit) => m === 1 ? unit === "entries" ? "entry" : "claim" : unit;
const ruleText = (r) => `${r.n} \u2192 ${r.m} ${unitWord(r.m, r.unit)}` + (r.maxIn !== null && r.maxIn !== void 0 ? ` \xB7 at most ${r.maxIn} in` : "") + (r.maxOut !== null && r.maxOut !== void 0 ? ` \xB7 at most ${r.maxOut} ${r.unit}` : "");
const roleKeys = (cfg, role) => cfg.tokens.filter((t) => t.role === role).map((t) => t.key);
const eventCollections = (cfg) => [...new Set([...cfg.tokens.map((t) => t.key), ...(cfg.resets || []).flatMap((r) => r.keys), ...(cfg.rules || []).flatMap((r) => r.holder ? r.holder.keys : [])].map((k) => k.split(":")[0]))];
const usesSnapshot = (cfg) => roleKeys(cfg, "hold").length > 0 && cfg.roles.hold.count === "snapshot";
const hasHolderRules = (cfg) => (cfg.rules || []).some((r) => r.holder);
const hasPriorUse = (cfg) => (cfg.rules || []).some((r) => r.priorUse);
function personalize(cfg, prior, entered = true) {
  if (!hasPriorUse(cfg)) return cfg;
  const rules = [];
  for (const r of cfg.rules) {
    if (!r.priorUse) {
      rules.push(r);
      continue;
    }
    const _a = r, { priorUse: pu } = _a, base = __objRest(_a, ["priorUse"]), mine = r.keys.filter((k) => prior.has(k)), rest = r.keys.filter((k) => !prior.has(k));
    const where = pu.name || (Array.isArray(pu.from) ? pu.from : [pu.from]).map((x) => x.replace(/-/g, " ")).join(" or ");
    const none = pu.noneIf === "noEntry" ? !entered : !mine.length;
    if (none) {
      rules.push(__spreadProps(__spreadValues({}, base), { n: pu.none.n, m: pu.none.m, label: `any ${pu.none.n} inserts (${pu.noneIf === "noEntry" ? "you didn't enter" : "you burned none on"} ${where})` }));
      continue;
    }
    if (mine.length) rules.push(__spreadProps(__spreadValues({}, base), { keys: mine, n: pu.used.n, m: pu.used.m, label: `any ${pu.used.n} of the inserts you burned on ${where}${pu.minus ? " (not used since)" : ""}` }));
    if (rest.length) rules.push(__spreadProps(__spreadValues({}, base), { keys: rest, n: pu.other.n, m: pu.other.m, label: `any ${pu.other.n} of the ${mine.length ? "other " : ""}inserts` }));
  }
  return __spreadProps(__spreadValues({}, cfg), { rules });
}
const answerCorrect = (cfg, text) => {
  const a = String(text || "").toLowerCase(), q = cfg.question;
  return !!(q && a && q.accept.some((w) => a.includes(w)) && (q.also || []).every((g) => g.some((w) => a.includes(w))));
};
const withAnswer = (b, p) => b.answer && p.answerOk ? __spreadProps(__spreadValues({}, b), { holder: { keys: [], n: b.answer.n, m: b.answer.m, per: null }, tiers: void 0 }) : null;
function holderCounts(cfg, rows, wallet) {
  const w = String(wallet || "").toLowerCase(), out = {};
  (cfg.rules || []).forEach((r, ri) => {
    if (!r.holder) return;
    const ks = new Set(r.holder.keys);
    const n = rows.reduce((a, x) => a + (String(x.wallet).toLowerCase() === w && ks.has(x.key) && x.balance > 0 ? x.balance : 0), 0);
    if (n > 0) out[ri] = n;
  });
  return out;
}
function eventWindow(cfg, now = Date.now(), testMode = false) {
  const o = Date.parse(cfg.window.opens), c = Date.parse(cfg.window.closes);
  const open = testMode || cfg.status === "published" && now >= o && now <= c;
  return { opens: cfg.window.opens, closes: cfg.window.closes, open, closed: !testMode && now > c, testMode, snapshotAt: cfg.snapshot.at || null, holdCount: cfg.roles.hold.count };
}
function heldIn(cfg, rows, wallet) {
  return [...heldCounts(cfg, rows, wallet).keys()];
}
function heldCounts(cfg, rows, wallet) {
  const pool = new Set(roleKeys(cfg, "hold")), w = String(wallet || "").toLowerCase(), out = /* @__PURE__ */ new Map();
  for (const r of rows) if (String(r.wallet).toLowerCase() === w && r.balance > 0 && pool.has(r.key)) out.set(r.key, (out.get(r.key) || 0) + r.balance);
  return out;
}
function cleanPayload(b) {
  const keys = (a) => Array.isArray(a) ? a.map(String) : [];
  const qtys = (a) => (Array.isArray(a) ? a : []).filter((x) => Number(x == null ? void 0 : x.qty) > 0).map((x) => ({ key: String(x.key), qty: Number(x.qty) }));
  const pay = Number(b == null ? void 0 : b.pay) || 0;
  const out = { hold: qtys(b.hold), burn: qtys(b.burn), vault: qtys(b.vault), cite: keys(b.cite), pay: pay > 0 ? pay : 0 };
  const hh = (b == null ? void 0 : b.holderHeld) && typeof b.holderHeld === "object" ? Object.entries(b.holderHeld).filter(([i, n]) => /^\d+$/.test(i) && Number.isInteger(n) && n > 0) : [];
  if (hh.length) out.holderHeld = Object.fromEntries(hh);
  if (typeof (b == null ? void 0 : b.answer) === "string" && b.answer.trim()) out.answer = b.answer.trim().slice(0, 300);
  if ((b == null ? void 0 : b.answerOk) === true) out.answerOk = true;
  if (typeof (b == null ? void 0 : b.priorEntered) === "boolean") out.priorEntered = b.priorEntered;
  if (Array.isArray(b == null ? void 0 : b.priorUsed)) out.priorUsed = b.priorUsed.map(String).filter((k) => /^[a-z0-9]+:\d+$/.test(k)).slice(0, 1e3);
  return out;
}
function holderFor(h, H) {
  let e = { n: h.n, m: h.m, per: h.per };
  for (const t of h.tiers || []) if (H >= t.min) e = { n: t.n, m: t.m, per: t.per };
  return __spreadValues({ keys: h.keys }, e);
}
function applyRule(r, units, trim = false, H = 0) {
  if (r.holder && H > 0) return applyHolder(__spreadProps(__spreadValues({}, r), { holder: holderFor(r.holder, H) }), units, trim, H);
  return applyPlain(r, units, trim);
}
function applyHolder(r, units, trim, H) {
  const h = r.holder, cap2 = h.per === null || h.per === void 0 ? Infinity : h.per * H;
  let u = units;
  if (trim && r.maxIn !== null && r.maxIn !== void 0) u = Math.min(u, r.maxIn);
  const groups = Math.min(Math.floor(u / h.n), h.m > 0 ? Math.floor(cap2 / h.m) : Math.floor(u / h.n));
  const uH = groups * h.n, outH = groups * h.m, rest = u - uH, capped = cap2 !== Infinity && h.m > 0 && groups === Math.floor(cap2 / h.m) && Math.floor(u / h.n) > groups;
  const problems = [];
  let restOut;
  if (!capped) {
    if (rest) {
      if (trim) restOut = 0;
      else {
        problems.push(`in multiples of ${h.n} (your holder ratio)`);
        restOut = 0;
      }
    } else restOut = 0;
  } else {
    if (rest % r.n && !trim) problems.push(`past your holder limit (${cap2} ${r.unit}), in multiples of ${r.n}`);
    restOut = Math.floor(rest / r.n) * r.m;
  }
  let out = outH + restOut;
  if (trim) {
    if (r.maxOut !== null && r.maxOut !== void 0) out = Math.min(out, r.maxOut);
    return { in: uH + (capped ? Math.floor(rest / r.n) * r.n : 0), out, problems: [] };
  }
  if (r.maxIn !== null && r.maxIn !== void 0 && units > r.maxIn) problems.push(`at most ${r.maxIn}`);
  if (r.maxOut !== null && r.maxOut !== void 0 && out > r.maxOut) problems.push(`at most ${r.maxOut} ${r.unit}`);
  return { in: units, out, problems };
}
const holderText = (r, H) => {
  if (!(r.holder && H > 0)) return "";
  const h = holderFor(r.holder, H);
  return `you held ${H} at the snapshot: ${h.n} \u2192 ${h.m}${h.per !== null && h.per !== void 0 ? ` for up to ${h.per * H} ${r.unit}, then ${r.n} \u2192 ${r.m}` : ""}`;
};
function applyPlain(r, units, trim = false) {
  let u = units;
  if (trim) {
    if (r.maxIn !== null && r.maxIn !== void 0) u = Math.min(u, r.maxIn);
    u = Math.floor(u / r.n) * r.n;
    let out2 = u / r.n * r.m;
    if (r.maxOut !== null && r.maxOut !== void 0) out2 = Math.min(out2, r.maxOut);
    return { in: u, out: out2, problems: [] };
  }
  const problems = [];
  if (u % r.n) problems.push(`in multiples of ${r.n}`);
  if (r.maxIn !== null && r.maxIn !== void 0 && u > r.maxIn) problems.push(`at most ${r.maxIn}`);
  const out = Math.floor(u / r.n) * r.m;
  if (r.maxOut !== null && r.maxOut !== void 0 && out > r.maxOut) problems.push(`at most ${r.maxOut} ${r.unit}`);
  return { in: u, out, problems };
}
function unitsFor(role, p) {
  if (role === "cite") return new Map(p.cite.map((k) => [k, 1]));
  const m = /* @__PURE__ */ new Map();
  for (const x of p[role]) m.set(x.key, (m.get(x.key) || 0) + x.qty);
  return m;
}
function outcome(cfg, p) {
  const res = { claims: 0, entries: 0, lines: [], problems: [] };
  if (p.pay > 0) {
    res.claims += p.pay;
    res.lines.push({ role: "pay", keys: [], label: null, rule: payText(cfg.pay || PAY_DEFAULT), in: p.pay, out: p.pay, unit: "claims", amount: payTotal((cfg.pay || {}).cost, p.pay) });
  }
  for (const r of cfg.resets || []) {
    const ls = p.burn.filter((x) => r.keys.includes(x.key));
    if (!ls.length) continue;
    const q = ls.reduce((a, x) => a + x.qty, 0), st = q / r.perStep;
    res.lines.push({ role: "reset", keys: ls.map((x) => x.key), label: `reset ${r.from}`, rule: `${r.perStep} per step` + (Number.isInteger(st) && st >= 1 && st <= 5 ? ` \xB7 ${st} step${st !== 1 ? "s" : ""}: ${RESET_PCT[st] === null ? "no limit" : RESET_PCT[st] + "%"}` : ""), in: q, out: 0, unit: "claims" });
  }
  for (const role of ROLES) {
    const units = unitsFor(role, p);
    if (!units.size) continue;
    for (const b of ruleBuckets(cfg, role)) {
      const u = b.keys.reduce((a, k) => a + (units.get(k) || 0), 0);
      if (!b.keys.some((k) => units.has(k))) continue;
      const wa = role === "burn" ? withAnswer(b, p) : null;
      const H = wa ? 1 : role === "burn" ? (p.holderHeld || {})[b.ri] || 0 : 0;
      const r = applyRule(wa || b, u, false, H);
      const name = b.scope === "group" ? b.label : b.keys[0];
      r.problems.forEach((x) => res.problems.push(`${name}: ${role === "cite" ? "cite" : role === "hold" ? "hold" : role === "burn" ? "burn" : "send to 3vault"} ${x}`));
      res[b.unit] += r.out;
      res.lines.push({ role, keys: b.keys.filter((k) => units.has(k)), label: b.scope === "group" ? b.label : null, rule: ruleText(b) + (wa ? ` \xB7 answered correctly: ${b.answer.n} \u2192 ${b.answer.m}` : H && b.holder ? ` \xB7 ${holderText(b, H)}` : ""), in: r.in, out: r.out, unit: b.unit });
    }
  }
  return res;
}
function excludedFor(cfg, priorEntries, resetFrom = null) {
  const out = Object.fromEntries(ROLES.map((r) => [r, /* @__PURE__ */ new Set()]));
  for (const x of cfg.exclude || []) {
    const p = priorEntries[x.from];
    if (!p) continue;
    for (const r of x.roles) {
      if (r === "burn" && x.from === resetFrom) continue;
      for (const it of p[r] || []) out[r].add(typeof it === "string" ? it : it.key);
    }
  }
  return out;
}
const resetKeys = (cfg) => new Set((cfg.resets || []).flatMap((r) => r.keys));
const RESET_PCT = [0, 25, 50, 75, 100, null];
function burnClaims(cfg, p) {
  return outcome(cfg, p).lines.filter((l) => l.role === "burn" && l.unit === "claims").reduce((a, l) => a + l.out, 0);
}
const resetCap = (base, steps) => steps >= 5 ? null : Math.floor(base * steps / 4);
function claimsWith(cfg, p, keys) {
  let c = 0;
  const units = unitsFor("burn", p);
  for (const b of ruleBuckets(cfg, "burn")) {
    if (b.unit !== "claims") continue;
    const H = (p.holderHeld || {})[b.ri] || 0, hf = b.holder && H > 0 ? holderFor(b.holder, H) : null;
    let rate = hf ? Math.max(b.m / b.n, hf.m / hf.n) : b.m / b.n;
    if (b.answer && p.answerOk) rate = Math.max(rate, b.answer.m / b.answer.n);
    for (const k of b.keys) if (keys.has(k)) c += (units.get(k) || 0) * rate;
  }
  return c;
}
function resetPlan(cfg, p, prior, priorCfgs) {
  const rk = resetKeys(cfg);
  const lines = p.burn.filter((x) => rk.has(x.key));
  if (!lines.length) return null;
  const opts = [...new Set(lines.map((x) => cfg.resets.find((r2) => r2.keys.includes(x.key))))];
  const plan = { problems: [], unlocked: /* @__PURE__ */ new Set() };
  if (opts.length > 1) {
    plan.problems.push("one reset per entry");
    return plan;
  }
  const r = opts[0], qty = lines.reduce((a, x) => a + x.qty, 0);
  Object.assign(plan, { reset: r, from: r.from, qty, steps: qty / r.perStep });
  if (!Number.isInteger(plan.steps) || plan.steps < 1 || plan.steps > 5) {
    plan.problems.push(`the reset for ${r.from} is ${r.perStep} edition${r.perStep !== 1 ? "s" : ""} per step, 1 to 5 steps (${[1, 2, 3, 4, 5].map((n) => n * r.perStep).join(", ")})`);
    return plan;
  }
  const pp = prior[r.from];
  if (!pp || !priorCfgs[r.from]) {
    plan.problems.push(`you have no entry in ${r.from} to reset`);
    return plan;
  }
  plan.pct = RESET_PCT[plan.steps];
  plan.base = burnClaims(priorCfgs[r.from], cleanPayload(pp));
  plan.cap = resetCap(plan.base, plan.steps);
  const others = excludedFor(__spreadProps(__spreadValues({}, cfg), { exclude: (cfg.exclude || []).filter((x) => x.from !== r.from) }), prior).burn;
  for (const it of pp.burn || []) {
    const k = typeof it === "string" ? it : it.key;
    if (!others.has(k)) plan.unlocked.add(k);
  }
  return plan;
}
const resetText = (plan) => `${plan.steps} step${plan.steps !== 1 ? "s" : ""}: ${plan.pct === null ? "no limit" : `${plan.pct}% of your ${plan.base} burn claims in ${plan.from} = up to ${plan.cap} claims`} with the inserts it unlocks (locked because you used them in ${plan.from})`;
function checkEntry(cfg, p, held, live, heldN = /* @__PURE__ */ new Map(), excluded = null, plan = null) {
  const out = [];
  if (plan) out.push(...plan.problems);
  if (excluded) for (const r of ROLES) for (const it of p[r] || []) {
    const k = typeof it === "string" ? it : it.key;
    if (excluded[r].has(k)) out.push(`you used ${k} in an earlier 3v3nt, so it isn't available to you here`);
  }
  const pool = Object.fromEntries(ROLES.map((r) => [r, new Set(roleKeys(cfg, r))]));
  for (const k of resetKeys(cfg)) pool.burn.add(k);
  const twice = (list, what) => {
    const s = /* @__PURE__ */ new Set();
    for (const k of list) {
      if (s.has(k)) out.push(`${k} is ${what} twice`);
      s.add(k);
    }
  };
  for (const x of p.hold) {
    if (!pool.hold.has(x.key)) out.push(`${x.key} isn't a holder token in this 3v3nt`);
    else if (!held.has(x.key)) out.push(cfg.roles.hold.count === "snapshot" ? `your wallet didn't hold ${x.key} at the snapshot` : `your wallet doesn't hold ${x.key}`);
    else if (!Number.isInteger(x.qty) || x.qty < 1) out.push(`choose a whole number of ${x.key}`);
    else if (x.qty > (heldN.get(x.key) || 0)) out.push(cfg.roles.hold.count === "snapshot" ? `you held only ${heldN.get(x.key) || 0} of ${x.key} at the snapshot` : `you hold only ${heldN.get(x.key) || 0} of ${x.key}`);
  }
  twice(p.hold.map((x) => x.key), "claimed");
  const need = /* @__PURE__ */ new Map();
  for (const r of ["burn", "vault"]) {
    for (const x of p[r]) {
      if (!pool[r].has(x.key)) {
        out.push(`${x.key} can't be sent to ${DEST[r]} in this 3v3nt`);
        continue;
      }
      if (!Number.isInteger(x.qty) || x.qty < 1) {
        out.push(`choose a whole number of ${x.key}`);
        continue;
      }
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
    else if (pay.maxPer !== null && pay.maxPer !== void 0 && p.pay > pay.maxPer) out.push(`pay for at most ${pay.maxPer} editions`);
  }
  if (!out.length) out.push(...outcome(cfg, p).problems);
  if (!out.length && plan && plan.cap !== null && plan.cap !== void 0) {
    const used = claimsWith(cfg, p, plan.unlocked);
    if (used > plan.cap + 1e-9) out.push(`with ${plan.steps} reset step${plan.steps !== 1 ? "s" : ""} (${plan.pct}%) you can claim up to ${plan.cap} with the inserts it unlocks from ${plan.from}; this entry claims ${+used.toFixed(2)} with them`);
  }
  if (!ROLES.some((r) => p[r].length) && !p.pay) out.push("choose at least one token, or editions to pay for");
  return out;
}
function entryClaims(cfg, p) {
  const o = outcome(cfg, p);
  return { claims: o.claims, entries: o.entries };
}
const moves = (p) => [...p.burn.map((x) => ({ key: x.key, dest: DEST.burn, qty: x.qty - (x.pending || 0) })), ...p.vault.map((x) => ({ key: x.key, dest: DEST.vault, qty: x.qty - (x.pending || 0) }))].filter((m) => m.qty > 0);
function splitPending(p, onChain) {
  const left = new Map(onChain);
  for (const r of ["burn", "vault"]) for (const x of p[r]) {
    const now = Math.min(x.qty, Math.max(0, left.get(x.key) || 0));
    left.set(x.key, (left.get(x.key) || 0) - now);
    if (x.qty - now > 0) x.pending = x.qty - now;
    else delete x.pending;
  }
  return p;
}
function confirmedClaims(cfg, p, sent) {
  const arrived = {};
  const pa = __spreadProps(__spreadValues({}, p), { burn: [], vault: [] });
  for (const r of ["burn", "vault"]) for (const x of p[r]) {
    const k = `${x.key}>${DEST[r]}`, pend = x.pending || 0, s = Math.min(x.qty - pend, (sent[k] || {}).sent || 0);
    arrived[k] = s;
    if (s + pend > 0) pa[r].push({ key: x.key, qty: s + pend });
  }
  const all = outcome(cfg, p), now = outcomeLenient(cfg, pa);
  return { arrived, claims: now.claims, entries: now.entries, pending: all.claims - now.claims, pendingEntries: all.entries - now.entries };
}
function outcomeLenient(cfg, p) {
  const res = { claims: 0, entries: 0 };
  res.claims += p.pay || 0;
  for (const role of ROLES) {
    const units = unitsFor(role, p);
    for (const b of ruleBuckets(cfg, role)) {
      const u = b.keys.reduce((a, k) => a + (units.get(k) || 0), 0);
      if (!u) continue;
      const wa = role === "burn" ? withAnswer(b, p) : null;
      const r = applyRule(wa || b, u, true, wa ? 1 : role === "burn" ? (p.holderHeld || {})[b.ri] || 0 : 0);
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
function entryMessage(cfg, wallet, p, names, issuedAt, plan = null) {
  const nm = (k) => names[k] || k;
  const o = outcome(cfg, p);
  const verb = { hold: "claimed by holding", cite: "cited", burn: "to burn at 333burn", vault: "to 3vault", reset: "reset burn at 333burn" };
  const lines = o.lines.map((l) => l.role === "pay" ? `  commits to pay ${l.amount} ${cfg.pay.currency} for ${l.in} edition${l.in !== 1 ? "s" : ""} (${l.rule}), paid off chain \u2192 ${l.out} ${l.unit}` : `  ${verb[l.role]}: ${l.label ? `${l.label} (${l.keys.map(nm).join(", ")})` : nm(l.keys[0])}${l.role === "cite" ? "" : " x" + l.in}${pendingNote(p, l)} [${l.rule}] \u2192 ${l.out} ${l.unit}`);
  if (plan && plan.reset && !plan.problems.length) lines.unshift(`  reset: ${resetText(plan)}`);
  if (cfg.question) lines.unshift(`  your answer: ${p.answer ? JSON.stringify(p.answer) : "(none)"}: ${p.answerOk ? "correct" : p.answer ? "not correct" : "no answer"}`);
  return `thr33som3s 3v3nt: ${cfg.name}
entry: final, one per collector

wallet: ${wallet}
signed: ${issuedAt}

${lines.join("\n")}

if everything sent arrives by the close: ${o.claims} claim${o.claims !== 1 ? "s" : ""}, ${o.entries} entr${o.entries !== 1 ? "ies" : "y"} on the wheel

Signing is free and moves nothing now.`;
}
const DEBTS_ID = "debts-ledger";
const DEBT_WALLETS = { "333burn": "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", "3vault": "0xe5a97ce51460114e13b632df211896c663cbae76" };
const DEFAULT_WINDOW_HOURS = 168;
const seenPhase = (id) => `debtseen:${id}`;
const payPhase = (id, round) => `debtpay:${id}:${round}`;
const dLc = (w) => String(w || "").trim().toLowerCase();
const dIsAddr = (w) => /^0x[0-9a-f]{40}$/.test(dLc(w));
const dWhole = (v, d, min = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= min ? n : d;
};
const dIsKey = (k) => /^[a-z0-9]+:\d+$/.test(String(k || ""));
const destAddress = (dest) => DEBT_WALLETS[dest] || (dIsAddr(dest) ? dLc(dest) : null);
function cleanDebt(d, nowIso) {
  const problems = [];
  const items = [];
  for (const it of Array.isArray(d == null ? void 0 : d.items) ? d.items : []) {
    const qty = dWhole(it == null ? void 0 : it.qty, 0, 0);
    if (qty < 1) continue;
    if (it == null ? void 0 : it.group) {
      const except = [...new Set((Array.isArray(it.except) ? it.except : []).map(String).filter(dIsKey))];
      const keys = [...new Set((Array.isArray(it.keys) ? it.keys : []).map(String).filter(dIsKey))].filter((k) => !except.includes(k));
      if (!keys.length) {
        problems.push("a group line needs at least one token");
        continue;
      }
      items.push({ group: true, keys, except, qty, label: String(it.label || "").trim().slice(0, 120) || `any of ${keys.length} tokens`, from: it.from ? String(it.from).slice(0, 120) : null });
      continue;
    }
    const key = String((it == null ? void 0 : it.key) || "").trim();
    if (!dIsKey(key)) continue;
    const had = items.find((x) => !x.group && x.key === key);
    if (had) had.qty += qty;
    else items.push({ key, qty });
  }
  const dest = DEBT_WALLETS[d == null ? void 0 : d.dest] ? d.dest : dIsAddr(d == null ? void 0 : d.dest) ? dLc(d.dest) : null;
  const debt = {
    id: /^d-[a-z0-9-]{4,40}$/.test(String((d == null ? void 0 : d.id) || "")) ? String(d.id) : "",
    wallet: dLc(d == null ? void 0 : d.wallet),
    items,
    dest,
    destName: String((d == null ? void 0 : d.destName) || "").slice(0, 60),
    event: (d == null ? void 0 : d.event) ? String(d.event).slice(0, 60) : null,
    eventName: String((d == null ? void 0 : d.eventName) || "").slice(0, 120),
    reason: String((d == null ? void 0 : d.reason) || "").trim().slice(0, 600),
    createdAt: (d == null ? void 0 : d.createdAt) && !isNaN(Date.parse(d.createdAt)) ? new Date(d.createdAt).toISOString() : nowIso,
    windowHours: dWhole(d == null ? void 0 : d.windowHours, DEFAULT_WINDOW_HOURS, 1),
    suspended: (d == null ? void 0 : d.suspended) === true,
    status: (d == null ? void 0 : d.status) === "cancelled" ? "cancelled" : "open",
    by: String((d == null ? void 0 : d.by) || "").slice(0, 60),
    username: String((d == null ? void 0 : d.username) || "").slice(0, 60)
  };
  if (!dIsAddr(debt.wallet)) problems.push("pick the collector who owes");
  if (!items.length) problems.push("add at least one token and quantity");
  if (!dest) problems.push("pick where it goes: 333burn, 3vault or a collector");
  if (dest && dest === debt.wallet) problems.push("a collector can't owe tokens to themselves");
  if (!debt.reason) problems.push("say why they owe");
  return { debt, problems };
}
function debtStatus(debts, seen, settlements, transfers, nowMs) {
  const live = (d) => d.status !== "cancelled";
  const all = [];
  for (const d of debts) if (live(d)) for (const s of settlements[d.id] || []) for (const p of s.picks || []) all.push({ d, at: Date.parse(s.at), line: Number(p.line), key: p.key, qty: Number(p.qty) || 0 });
  all.sort((a, b) => a.at - b.at);
  const want = new Set(all.map((p) => `${p.d.wallet}>${destAddress(p.d.dest)}>${p.key}`));
  const pools = /* @__PURE__ */ new Map();
  for (const t of transfers) {
    const k = `${dLc(t.from)}>${dLc(t.to)}>${t.key}`;
    if (!want.has(k)) continue;
    const at = Date.parse(t.time);
    if (!Number.isFinite(at)) continue;
    (pools.get(k) || pools.set(k, []).get(k)).push({ at, tx: t.tx, left: Number(t.amount) || 0 });
  }
  for (const p of pools.values()) p.sort((a, b) => a.at - b.at);
  const consumed = [], paid = /* @__PURE__ */ new Map(), committed = /* @__PURE__ */ new Map(), reserved = /* @__PURE__ */ new Map(), outstanding = [];
  for (const p of all) {
    const to = destAddress(p.d.dest), lk = `${p.d.id}#${p.line}`;
    committed.set(lk, (committed.get(lk) || 0) + p.qty);
    let need = p.qty;
    for (const a of pools.get(`${p.d.wallet}>${to}>${p.key}`) || []) {
      if (need <= 0) break;
      if (a.at < p.at || a.left <= 0) continue;
      const use = Math.min(need, a.left);
      a.left -= use;
      need -= use;
      consumed.push({ tx: a.tx, key: p.key, from: p.d.wallet, to, amount: use });
      paid.set(lk, (paid.get(lk) || 0) + use);
    }
    if (need > 0) {
      const m = reserved.get(p.d.wallet) || reserved.set(p.d.wallet, /* @__PURE__ */ new Map()).get(p.d.wallet);
      m.set(p.key, (m.get(p.key) || 0) + need);
      const o = outstanding.find((x) => x.debt === p.d.id && x.key === p.key);
      if (o) o.qty += need;
      else outstanding.push({ debt: p.d.id, wallet: p.d.wallet, key: p.key, dest: p.d.dest, qty: need });
    }
  }
  const blocked = /* @__PURE__ */ new Set();
  const out = debts.map((d) => {
    const items = d.items.map((it, i) => {
      const pd = Math.min(it.qty, paid.get(`${d.id}#${i}`) || 0), cm = Math.min(it.qty, committed.get(`${d.id}#${i}`) || 0);
      return __spreadProps(__spreadValues({}, it), { paid: pd, committed: cm, remaining: it.qty - pd, need: it.qty - cm });
    });
    const remaining = items.reduce((a, x) => a + x.remaining, 0);
    const settled = live(d) && remaining === 0;
    const seenAt = seen[d.id] || null, rounds = (settlements[d.id] || []).length;
    const dueAt = seenAt ? new Date(Date.parse(seenAt) + d.windowHours * 36e5).toISOString() : null;
    const open = live(d) && !settled;
    const overdue = open && !!dueAt && nowMs > Date.parse(dueAt);
    const isBlocked = open && (d.suspended || overdue);
    if (isBlocked) blocked.add(d.wallet);
    return __spreadProps(__spreadValues({}, d), {
      items,
      remaining,
      settled,
      seenAt,
      dueAt,
      overdue,
      blocked: isBlocked,
      rounds,
      state: !live(d) ? "cancelled" : settled ? "settled" : isBlocked ? d.suspended ? "suspended" : "overdue" : seenAt ? "notified" : "not seen yet"
    });
  });
  return { debts: out, consumed, blocked, reserved, outstanding };
}
function transfersLessDebts(transfers, consumed) {
  if (!consumed.length) return transfers;
  const left = /* @__PURE__ */ new Map();
  for (const c of consumed) {
    const k = `${c.tx}|${c.key}|${c.from}|${c.to}`;
    left.set(k, (left.get(k) || 0) + c.amount);
  }
  return transfers.map((t) => {
    const k = `${t.tx}|${t.key}|${dLc(t.from)}|${dLc(t.to)}`, l = left.get(k) || 0;
    if (!l) return t;
    const use = Math.min(l, Number(t.amount) || 0);
    left.set(k, l - use);
    return __spreadProps(__spreadValues({}, t), { amount: (Number(t.amount) || 0) - use });
  }).filter((t) => t.amount > 0);
}
function settlementPlan(debts, avail) {
  const left = new Map(avail), plan = [];
  for (const d of debts) d.items.forEach((it, line) => {
    if (it.need <= 0 || it.group) return;
    const max = Math.max(0, Math.min(it.need, left.get(it.key) || 0));
    left.set(it.key, (left.get(it.key) || 0) - max);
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
function checkPicks(plan, picks, avail) {
  const left = new Map(avail), out = [], problems = [];
  for (const p of plan) if (!p.group && p.max > 0) {
    out.push({ debt: p.debt, line: p.line, key: p.key, qty: p.max });
    left.set(p.key, (left.get(p.key) || 0) - p.max);
  }
  for (const p of plan.filter((x) => x.group)) {
    const mine = (Array.isArray(picks) ? picks : []).filter((x) => x && x.debt === p.debt && Number(x.line) === p.line).map((x) => ({ key: String(x.key), qty: dWhole(x.qty, 0, 0) })).filter((x) => x.qty > 0);
    let sum = 0;
    for (const x of mine) {
      if (!p.keys.includes(x.key)) {
        problems.push(`${x.key} doesn't count toward ${p.label}`);
        continue;
      }
      if ((left.get(x.key) || 0) < x.qty) {
        problems.push(`you can't commit ${x.qty} of ${x.key}: you have ${Math.max(0, left.get(x.key) || 0)} to use`);
        continue;
      }
      left.set(x.key, left.get(x.key) - x.qty);
      sum += x.qty;
      out.push({ debt: p.debt, line: p.line, key: x.key, qty: x.qty });
    }
    if (sum !== p.max) problems.push(`${p.label}: commit exactly ${p.max} (you have ${sum})`);
  }
  return { picks: out, problems: [...new Set(problems)] };
}
function settleMessage(debts, picks, wallet, issuedAt, name, fmt) {
  const out = ["thr33som3s: debt settlement", "", `wallet: ${wallet}`, ""];
  for (const d of debts) {
    const mine = picks.filter((p) => p.debt === d.id);
    out.push(`for: ${d.eventName || d.event || "thr33som3s"}`, `why: ${d.reason}`, `to: ${d.destLabel || d.dest}`);
    out.push(mine.length ? "I commit now:" : "I commit now: nothing (I hold none of it)");
    for (const p of mine) out.push(`  ${p.qty} \xD7 ${name(p.key)}`);
    const left = d.items.map((it, i) => ({ it, n: it.need - mine.filter((p) => p.line === i).reduce((a, p) => a + p.qty, 0) })).filter((x) => x.n > 0);
    out.push(left.length ? "still owed after this:" : "nothing more to commit: it's settled once what I commit arrives.");
    for (const { it, n } of left) out.push(`  ${n} \xD7 ${it.group ? it.label : name(it.key)}`);
    out.push("");
  }
  const due = debts.map((d) => d.dueAt).filter(Boolean).sort()[0];
  out.push(
    `I have until ${fmt(due)} to send what I commit and settle the rest.`,
    "If I don't settle it by then, all of my 3v3nt play is blocked and my pending mints are withheld",
    "(they won't be minted or show in my collection) until the debt is settled.",
    "",
    `signed: ${issuedAt}`,
    "Signing is free and moves nothing."
  );
  return out.join("\n");
}
var STORE_ID = "10hplc8h_AOXz_w9VOxVc9Fg_Tp97Gqg-tNi-dpCzbaQ";
var LEDGER_ID = "1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM";
var WALLETS = { "333burn": "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", "3vault": "0xe5a97ce51460114e13b632df211896c663cbae76" };
var TZ = "America/New_York";
function installTrigger() {
  refreshResults();
  var has = ScriptApp.getProjectTriggers().some(function(t) {
    return t.getHandlerFunction() === "refreshResults";
  });
  if (!has) ScriptApp.newTrigger("refreshResults").timeBased().everyMinutes(5).create();
}
function vals_(id, tab) {
  var ss = SpreadsheetApp.openById(id);
  var sh = tab ? ss.getSheetByName(tab) : ss.getSheets()[0];
  return sh ? sh.getDataRange().getDisplayValues() : null;
}
function when_(iso) {
  return iso ? Utilities.formatDate(new Date(iso), TZ, "MMM d, h:mm a z") : "";
}
function refreshResults() {
  var eventRows = (vals_(STORE_ID, "events") || [[]]).slice(1).filter(function(r) {
    return r[0];
  });
  var events = eventRows.map(function(r) {
    try {
      return JSON.parse(r[2]);
    } catch (e) {
      return null;
    }
  }).filter(function(c) {
    return c && c.status === "published";
  }).map(function(c) {
    return cleanEvent(c, 0).config;
  });
  if (!events.length) return;
  var commitments = (vals_(STORE_ID, "commitments") || [[]]).slice(1), transferRows = (vals_(LEDGER_ID, "transfers") || [[]]).slice(1);
  var debts = debtsAll_(eventRows, commitments, transferRows);
  var data = {
    consumed: debts.status.consumed,
    profiles: (vals_(STORE_ID, "profiles") || [[]]).slice(1),
    commitments,
    transfers: transferRows,
    state: (vals_(LEDGER_ID, "state") || [[]]).slice(1),
    snapshot: function(tab) {
      var v = vals_(LEDGER_ID, tab);
      return v ? v.slice(1) : null;
    },
    metadata: function(coll) {
      var c = COLLECTIONS.filter(function(x) {
        return x.key === coll;
      })[0];
      return c ? vals_(c.sheet, null) : null;
    }
  };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  events.forEach(function(cfg) {
    var rows = eventTab_(cfg, data);
    var name = tabName_(cfg);
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clearContents();
    var width = Math.max.apply(null, rows.map(function(r) {
      return r.length;
    }));
    var grid = rows.map(function(r) {
      return r.concat(Array(width - r.length).fill(""));
    });
    sh.getRange(1, 1, grid.length, width).setNumberFormat("@").setValues(grid);
    sh.setFrozenRows(1);
  });
  debtsTab_(debts, data, ss);
  pendingFlags_(debts.status.blocked);
}
function debtsAll_(eventRows, commitments, transferRows) {
  var row = eventRows.filter(function(r) {
    return String(r[0]) === DEBTS_ID;
  })[0];
  var cfg = {};
  try {
    cfg = row ? JSON.parse(row[2]) : {};
  } catch (e) {
  }
  var list = (cfg.debts || []).map(function(d) {
    return cleanDebt(d, d.createdAt).debt;
  }).filter(function(d) {
    return d.id;
  });
  var seen = {}, settlements = {};
  commitments.forEach(function(r) {
    var ph = String(r[0]), w = String(r[1]).toLowerCase();
    list.forEach(function(d) {
      if (d.wallet !== w) return;
      if (ph === seenPhase(d.id) && !seen[d.id]) seen[d.id] = r[2];
      if (ph.indexOf("debtpay:" + d.id + ":") === 0) {
        var p = {};
        try {
          p = JSON.parse(r[3] || "{}");
        } catch (e) {
        }
        (settlements[d.id] = settlements[d.id] || []).push({ at: r[2], picks: p.picks || [] });
      }
    });
  });
  var transfers = transferRows.map(function(r) {
    return { key: r[1] + ":" + r[3], from: String(r[4]).toLowerCase(), to: String(r[5]).toLowerCase(), amount: Number(r[6]) || 0, time: r[9], tx: r[10] };
  });
  return { list, settlements, status: debtStatus(list, seen, settlements, transfers, Date.now()) };
}
function debtsTab_(debts, d, ss) {
  var sh = ss.getSheetByName("debts");
  if (!debts.list.length && !sh) return;
  sh = sh || ss.insertSheet("debts");
  var prof = {};
  d.profiles.forEach(function(r) {
    try {
      var u = JSON.parse(r[3]).username;
      if (u) prof[String(r[0]).toLowerCase()] = u;
    } catch (e) {
    }
  });
  var names = {}, colls = {};
  debts.list.forEach(function(x) {
    x.items.forEach(function(it) {
      if (!it.group) colls[it.key.split(":")[0]] = 1;
    });
  });
  Object.keys(colls).forEach(function(coll) {
    var v = d.metadata(coll);
    if (!v) return;
    buildCollection(COLLECTIONS.filter(function(x) {
      return x.key === coll;
    })[0], v).forEach(function(t) {
      names[t.key] = t.name;
    });
  });
  var rows = [
    ["debts: as of " + when_((/* @__PURE__ */ new Date()).toISOString()) + ". blocked collectors' pending mints are flagged 'blocked: debt' in the ledger's pending tab. Updates itself every 5 minutes."],
    [],
    ["collector", "wallet", "state", "for 3v3nt", "why", "goes to", "owed (received / committed / total)", "still owed", "created", "told", "due", "settlements signed", "window (hours)"]
  ];
  debts.status.debts.slice().sort(function(a, b) {
    return a.createdAt < b.createdAt ? 1 : -1;
  }).forEach(function(x) {
    rows.push([
      prof[x.wallet] || x.wallet,
      x.wallet,
      x.state,
      x.eventName || x.event || "",
      x.reason,
      DEBT_WALLETS[x.dest] ? x.dest : prof[x.dest] || x.destName || x.dest,
      x.items.map(function(it) {
        return (it.group ? it.label : names[it.key] || it.key) + ": " + it.paid + " / " + it.committed + " / " + it.qty;
      }).join(" | "),
      x.remaining,
      when_(x.createdAt),
      when_(x.seenAt),
      when_(x.dueAt),
      (debts.settlements[x.id] || []).map(function(s) {
        return when_(s.at);
      }).join(" | "),
      x.windowHours
    ]);
  });
  var width = 13, grid = rows.map(function(r) {
    return r.concat(Array(width - r.length).fill(""));
  });
  sh.clearContents();
  sh.getRange(1, 1, grid.length, width).setNumberFormat("@").setValues(grid);
  sh.setFrozenRows(3);
}
function pendingFlags_(blocked) {
  var sh = SpreadsheetApp.openById(LEDGER_ID).getSheetByName("pending");
  if (!sh) return;
  var n = sh.getLastRow();
  if (n < 1) return;
  if (sh.getMaxColumns() < 9) {
    if (!blocked.size) return;
    sh.insertColumnsAfter(sh.getMaxColumns(), 9 - sh.getMaxColumns());
  }
  var wallets = sh.getRange(1, 3, n, 1).getDisplayValues(), cur = sh.getRange(1, 9, n, 1).getDisplayValues();
  var next = wallets.map(function(r, i) {
    return [i === 0 ? "blocked" : blocked.has(String(r[0]).trim().toLowerCase()) ? "blocked: debt" : ""];
  });
  if (next.some(function(r, i) {
    return r[0] !== cur[i][0];
  })) sh.getRange(1, 9, n, 1).setValues(next);
}
function tabName_(cfg) {
  return (String(cfg.name || cfg.id).replace(/[\[\]:*?\/\\]/g, " ").trim() + " (" + cfg.id + ")").slice(0, 100);
}
function eventTab_(cfg, d) {
  var lc = function(w) {
    return String(w || "").trim().toLowerCase();
  };
  var prof = {};
  d.profiles.forEach(function(r) {
    try {
      var u = JSON.parse(r[3]).username;
      if (u) prof[lc(r[0])] = u;
    } catch (e) {
    }
  });
  var who = function(w) {
    return prof[w] || w;
  };
  var names = {};
  eventCollections(cfg).forEach(function(coll) {
    var v = d.metadata(coll);
    if (!v) return;
    buildCollection(COLLECTIONS.filter(function(x) {
      return x.key === coll;
    })[0], v).forEach(function(t) {
      names[t.key] = t.name;
    });
  });
  var nm = function(k) {
    return names[k] || k;
  };
  var lastRun = d.state.map(function(r) {
    return r[3];
  }).filter(Boolean).sort().pop() || "";
  var opens = Date.parse(cfg.window.opens), closes = Date.parse(cfg.window.closes);
  var byDest = {};
  Object.keys(WALLETS).forEach(function(n) {
    byDest[WALLETS[n]] = n;
  });
  var transfers = transfersLessDebts(d.transfers.map(function(r) {
    return { key: r[1] + ":" + r[3], from: lc(r[4]), to: lc(r[5]), amount: Number(r[6]) || 0, time: r[9], tx: r[10] };
  }), d.consumed || []).filter(function(t) {
    var at = Date.parse(t.time);
    return byDest[t.to] && at >= opens && at <= closes;
  });
  var phase = "event:" + cfg.id;
  var entries = d.commitments.filter(function(r) {
    return r[0] === phase;
  }).map(function(r) {
    return { w: lc(r[1]), at: r[2], p: cleanPayload(JSON.parse(r[3] || "{}")) };
  }).sort(function(a, b) {
    return a.at < b.at ? -1 : 1;
  });
  var out = [[cfg.name + ": results as of the ledger run " + when_(lastRun) + ". Open " + when_(cfg.window.opens) + " until " + when_(cfg.window.closes) + ". Profile names from claimed conn3ct profiles; wallets without one show as the wallet. Updates itself every 5 minutes."], []];
  out.push(["by collector"]);
  var payOn = !!(cfg.pay && cfg.pay.enabled), cur = payOn ? cfg.pay.currency : "";
  out.push(["profile", "wallet", "entered", "claims", "entries on the wheel", "claims still pending", "entries still pending", "sends committed", "sends arrived"].concat(payOn ? ["editions committed to pay", "amount to pay (" + cur + ")"] : []));
  var detail = [["detail"], ["profile", "wallet", "role", "tokens", "put in", "rule", "earns once everything arrives", "of", "arrived (burn / vault)", "transactions"].concat(payOn ? ["amount to pay (" + cur + ")"] : [])];
  var tot = [0, 0, 0, 0, 0, 0, 0];
  entries.forEach(function(e) {
    var items = moves(e.p), sent = {};
    items.forEach(function(it) {
      var k = it.key + ">" + it.dest;
      sent[k] = sent[k] || { sent: 0, txs: [] };
    });
    transfers.forEach(function(t) {
      var k = t.key + ">" + byDest[t.to];
      if (sent[k] && t.from === e.w) {
        sent[k].sent += t.amount;
        if (sent[k].txs.indexOf(t.tx) < 0) sent[k].txs.push(t.tx);
      }
    });
    var pc = hasPriorUse(cfg) ? personalize(cfg, new Set(e.p.priorUsed || []), e.p.priorEntered !== false) : cfg;
    var c = confirmedClaims(pc, e.p, sent);
    var committed = items.reduce(function(a, it) {
      return a + it.qty;
    }, 0);
    var arrived = Object.keys(c.arrived).reduce(function(a, k) {
      return a + c.arrived[k];
    }, 0);
    out.push([who(e.w), e.w, when_(e.at), c.claims, c.entries, c.pending, c.pendingEntries, committed, arrived].concat(payOn ? [e.p.pay || 0, e.p.pay ? payTotal(cfg.pay.cost, e.p.pay) : "0"] : []));
    tot = [tot[0] + c.claims, tot[1] + c.entries, tot[2] + c.pending, tot[3] + c.pendingEntries, tot[4] + committed, tot[5] + arrived, tot[6] + (e.p.pay || 0)];
    outcome(pc, e.p).lines.forEach(function(l) {
      var dest = l.role === "burn" || l.role === "reset" ? "333burn" : l.role === "vault" ? "3vault" : null;
      var arr = dest ? l.keys.reduce(function(a, k) {
        return a + (c.arrived[k + ">" + dest] || 0);
      }, 0) : "";
      var txs = dest ? l.keys.map(function(k) {
        return (sent[k + ">" + dest] || { txs: [] }).txs.join(" ");
      }).filter(Boolean).join(" ") : "";
      detail.push([
        who(e.w),
        e.w,
        { hold: "holder", burn: "burn", vault: "vault", cite: "cite", pay: "pay", reset: "reset burn" }[l.role],
        l.role === "pay" ? "editions committed to pay" : (l.label ? l.label + ": " : "") + l.keys.map(nm).join(" | "),
        l.role === "cite" ? l.keys.length : l.in,
        l.rule,
        l.out,
        l.unit,
        arr,
        txs
      ].concat(payOn ? [l.role === "pay" ? l.amount : ""] : []));
    });
  });
  out.push(["TOTAL", entries.length + " entries", "", tot[0], tot[1], tot[2], tot[3], tot[4], tot[5]].concat(payOn ? [tot[6], payTotal(cfg.pay.cost, tot[6])] : []));
  out.push([]);
  out = out.concat(detail);
  if (usesSnapshot(cfg)) {
    out.push([]);
    var snap = d.snapshot(cfg.snapshot.tab);
    if (!snap) out.push(["snapshot: not taken yet (it's taken 10 minutes before the 3v3nt opens, " + when_(cfg.snapshot.at) + ")"]);
    else {
      var pool = {};
      roleKeys(cfg, "hold").forEach(function(k) {
        pool[k] = 1;
      });
      var held = {};
      snap.forEach(function(r) {
        var k = r[0] + ":" + r[1], n = Number(r[3]) || 0;
        if (pool[k] && n > 0) {
          var w = lc(r[2]);
          (held[w] = held[w] || {})[k] = n;
        }
      });
      var claimed = {};
      entries.forEach(function(e) {
        claimed[e.w] = {};
        e.p.hold.forEach(function(x) {
          claimed[e.w][x.key] = x.qty;
        });
      });
      out.push(["snapshot: holder pieces held as of " + when_(cfg.snapshot.at) + " (ledger tab " + cfg.snapshot.tab + ")"]);
      out.push(["profile", "wallet", "pieces held", "editions held", "claimed with", "entered"]);
      Object.keys(held).sort(function(a, b) {
        return who(a).toLowerCase() < who(b).toLowerCase() ? -1 : 1;
      }).forEach(function(w) {
        var h = held[w], cl = claimed[w] || {};
        out.push([
          who(w),
          w,
          Object.keys(h).map(function(k) {
            return nm(k) + (h[k] > 1 ? " \xD7" + h[k] : "");
          }).join(" | "),
          Object.keys(h).reduce(function(a, k) {
            return a + h[k];
          }, 0),
          Object.keys(cl).map(function(k) {
            return nm(k) + " \xD7" + cl[k];
          }).join(" | "),
          claimed[w] ? "yes" : "no"
        ]);
      });
    }
  }
  return out;
}
