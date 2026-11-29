// Page test (jsdom): pending pieces in build3r and in 3v3nts (conn3ct v61).
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v61.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span></div><input id="search-input"><div id="c-grid"></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openEvent, getFilteredTokens, onSearch, toToken, startPick, st: () => ({ pickMode }),
  set: (o) => { if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('b3' in o) b3 = o.b3; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t;
const raw = (key, name, editions, traits = {}) => ({ key, coll: "univ3rs3", id: key.split(":")[1], name, image: "", traits: { card_type: "Base", ...traits }, editions });
T.set({ catalog: [T.toToken(raw("univ3rs3:13036", "Stan Thomas, 1978 Monsters. Series 13 #036", { minted: 0, burned: 0, circulating: 0, holders: 0, pending: 71, pendingCollectors: 14 }, { special: "Friday 13th" })),
  T.toToken(raw("univ3rs3:93009", "Stan Thomas, 1977 Monsters. Series 3 #009A", { minted: 40, burned: 0, circulating: 40, holders: 9 })),
  T.toToken(raw("univ3rs3:11011", "Pete Richert", { minted: 0, burned: 0, circulating: 0, holders: 0 }))] });
// build3r finds the pending card by name or by trait; unminted cards with nothing pending stay out
T.set({ walletAddr: "0xfe917312344b4ed3283c5e142868cd3eaa782933", session: { wallet: "0xfe917312344b4ed3283c5e142868cd3eaa782933", profile: { username: "thr33som3s" } },
  b3: { id: "x", name: "x", tokens: [], rules: [], roles: {}, window: {}, snapshot: {} } });
T.startPick("build");
const search = (q) => { d.getElementById("search-input").value = q; T.onSearch(); return JSON.parse(JSON.stringify(T.getFilteredTokens().map((t) => t.key))).sort(); };
assert.deepEqual(search("stan thomas"), ["univ3rs3:13036", "univ3rs3:93009"]);
assert.deepEqual(search("friday"), ["univ3rs3:13036"]);
assert.deepEqual(search("richert"), [], "unminted with nothing pending: still left out");
// a 3v3nt that burns it: balance = minted + pending, shown apart
const info = { id: "p3", name: "phase 3", intro: [], roles: {}, window: { open: true, closes: "2026-11-30T07:00:00Z", holdCount: "snapshot", snapshotReady: true },
  rules: { hold: [], cite: [], vault: [], burn: [{ scope: "token", keys: ["univ3rs3:13036"], n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null, text: "1 → 1 claim" }] },
  tokens: { hold: [], cite: [], vault: [], burn: [{ key: "univ3rs3:13036", name: "Stan Thomas #036" }] }, balances: { "univ3rs3:13036": 6 }, pendingBalances: { "univ3rs3:13036": 5 }, entry: null };
let owed = [];
T.set({ walletAddr: "0xabc", session: { wallet: "0xabc", profile: { username: "c" } }, api: async (path) => path.startsWith("/commit?phase=owed") ? { owed } : info });
await T.openEvent("p3");
const mb = () => d.getElementById("c3-modal-body").innerHTML;
assert.match(mb(), /you hold 6 \(5 pending mint: committed now, sent once minted\)/);
// after entering: the minted one goes through the checklist; the 3 committed are listed apart
info.entry = { payload: { hold: [], cite: [], vault: [], burn: [{ key: "univ3rs3:13036", qty: 4, pending: 3 }] } };
info.sent = {}; info.confirmed = { arrived: {}, claims: 3, entries: 0, pending: 1, pendingEntries: 0 };
await T.openEvent("p3");
assert.match(mb(), /Stan Thomas #036 ×3<\/span><span>pending mint: committed to 333burn, sent once minted/);
assert.match(mb(), /Stan Thomas #036<\/span><span>333burn · <span class="c3-note">not yet sent/, "the minted one, ×1, goes through the checklist");
assert.doesNotMatch(mb(), /Stan Thomas #036 ×4/);
// a later visit by a collector whose committed editions have now been minted: finalized first, then on to the 3v3nt
const d2 = d; owed = [{ id: "p3", name: "phase 3", key: "univ3rs3:13036", dest: "333burn", qty: 3, ready: 2 }];
T.set({ walletAddr: "0xdef", session: { wallet: "0xdef", profile: { username: "d" } } });
info.entry = null;
await T.openEvent("p3");
assert.match(mb(), /you have committed burns which will be finalized now/);
assert.match(mb(), /Stan Thomas, 1978 Monsters. Series 13 #036 \(committed in phase 3\) ×2/);
assert.match(mb(), /these are ready to send now/);
d2.getElementById("c3-owedgo").onclick();
await new Promise((r) => setTimeout(r, 10));
assert.match(mb(), /tokens you can burn/, "continue goes on to the 3v3nt");
await T.openEvent("p3");
assert.doesNotMatch(mb(), /committed burns which will be finalized/, "shown once per visit");
console.log("client tests (pending pieces, v61): all passed");
process.exit(0);
