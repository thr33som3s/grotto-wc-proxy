// Page test (jsdom) for holder ratios (v67): build3r sets them; collectors see and are counted at their own ratio.
// Run from a folder with jsdom installed: npm i jsdom@24, then node <this file>.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v67.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span><button id="disconnect-btn"></button></div><input id="search-input"><div id="c-grid"></div><div id="c-lb"><img id="lb-img"><div id="lb-data"></div></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openBuild3r, openEvent, openPicker, onSearch, getFilteredTokens, renderCard, refreshPlayerUi, addPlayerUi, st: () => ({ b3, evPlay, pickMode }), bk: (k) => byKey.get(k), clearEv: () => { evPlay = null; },
  set: (o) => { if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('getJSON' in o) getJSON = o.getJSON; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t, plain = (x) => JSON.parse(JSON.stringify(x)), tick = () => new Promise((r) => setTimeout(r, 0)), body = () => d.getElementById("c3-modal-body");
const tok = (key, name, traits = {}) => ({ key, coll: key.split(":")[0], tokenId: key.split(":")[1], name, img: "", traits, editions: { minted: 5, burned: 0, circulating: 5, holders: 2 }, collection: key.split(":")[0], _words: [name, ...Object.values(traits)].join(" | ").toLowerCase() });
const INS = ["univ3rs3:21", "univ3rs3:22"], BUD = "bulk:315001", HOLD = "univ3rs3:9001";
T.set({ catalog: [...INS.map((k, i) => tok(k, "insert " + (i + 1))), tok(BUD, "1974 buddy bradford"), tok(HOLD, "elf on the shelf 9001", { series: "elves" })], getJSON: async () => ({ events: [] }) });
T.addPlayerUi();
const ARTIST = "0xfe917312344b4ed3283c5e142868cd3eaa782933";
const roles = { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 }, burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null } };
// ── build3r
let list = [{ id: "4th-day-of-x-mas", name: "4th Day of X-Mas", intro: [], status: "draft", window: { opens: "2026-12-28T05:01:00.000Z", closes: "2026-12-29T04:59:00.000Z" }, snapshot: { tab: "snapshot-4th-day-of-x-mas", at: "" },
  tokens: [...INS, BUD].map((key) => ({ key, role: "burn" })), roles, exclude: [], resets: [],
  rules: [{ role: "burn", scope: "group", keys: INS, n: 30, m: 1, unit: "claims", maxIn: null, maxOut: null, label: "any 30 inserts" }, { role: "burn", scope: "token", keys: [BUD], n: 1, m: 10, unit: "claims", maxIn: null, maxOut: null }] }];
const saved = [];
T.set({ walletAddr: ARTIST, session: { wallet: ARTIST, profile: { username: "thr33som3s" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=events")) return { events: list }; if (o && o.method === "POST") { saved.push(plain(o.body)); return { config: o.body.config }; } throw new Error(path); } });
T.refreshPlayerUi();
await T.openBuild3r();
d.querySelector('[data-b3open="4th-day-of-x-mas"]').onclick();
assert.match(body().textContent, /holder ratios/);
assert.match(body().textContent, /any 30 inserts\s*30 → 1 claim, as a group/);
assert.match(body().textContent, /1974 buddy bradford\s*1 → 10 claims/);
assert.equal(d.querySelectorAll("[data-b3hadd]").length, 2);
d.querySelector('[data-b3hadd="0"]').onclick();
assert.deepEqual(plain(T.st().b3.rules[0].holder), { keys: [], n: 30, m: 1, per: null }, "starts from the rule's own ratio");
d.querySelector('[data-b3hn="0"]').value = "20"; d.querySelector('[data-b3hper="0"]').value = "2";
d.querySelector('[data-b3hpick="0"]').onclick();
assert.equal(T.st().pickMode, "b3holder");
assert.equal(T.st().b3.rules[0].holder.n, 20); assert.equal(T.st().b3.rules[0].holder.per, 2);
d.getElementById("search-input").value = "elves"; T.onSearch();
assert.equal(T.getFilteredTokens().length, 1);
T.openPicker(T.bk(HOLD));
assert.match(T.renderCard(T.bk(HOLD)), /holder token ✓/);
assert.match(d.getElementById("c3-pickbar").textContent, /holder tokens for any 30 inserts · 1 added/);
d.getElementById("c3-viewcart").onclick();
assert.match(body().textContent, /holders of: elf on the shelf 9001/);
assert.equal(d.querySelector('[data-b3hper="0"]').value, "2");
d.getElementById("c3-b3save").onclick(); await tick();
assert.deepEqual(saved[0].config.rules[0].holder, { keys: [HOLD], n: 20, m: 1, per: 2 });
assert.equal(saved[0].config.rules[1].holder, undefined);
// blank per = holding 1 is enough; remove works
d.querySelector('[data-b3hper="0"]').value = ""; d.getElementById("c3-b3save").onclick(); await tick();
assert.equal(saved[1].config.rules[0].holder.per, null);
d.querySelector('[data-b3hdel="0"]').onclick(); d.getElementById("c3-b3save").onclick(); await tick();
assert.equal(saved[2].config.rules[0].holder, undefined);

// ── collector
const ME = "0xd629701319dd1d99b39136bb3752cf251594dfd2";
const card = (k) => ({ key: k, name: T.bk(k).name, image: "" });
const holder = { keys: [HOLD], n: 20, m: 1, per: 2, names: ["elf on the shelf 9001"] };
const info = (extra = {}) => ({ id: "4th-day-of-x-mas", name: "4th Day of X-Mas", intro: [], window: { open: true, closed: false, closes: "2026-12-29T04:59:00.000Z", holdCount: "snapshot", snapshotReady: true },
  roles, tokens: { hold: [], cite: [], vault: [], burn: [...INS, BUD].map(card) },
  rules: { hold: [], vault: [], cite: [], burn: [{ scope: "group", keys: INS, label: "any 30 inserts", n: 30, m: 1, unit: "claims", maxIn: null, maxOut: null, text: "30 → 1 claim", ri: 0, holder },
    { scope: "token", keys: [BUD], label: null, n: 1, m: 10, unit: "claims", maxIn: null, maxOut: null, text: "1 → 10 claims", ri: 1, holder: null }] },
  held: [], heldCounts: {}, balances: { [INS[0]]: 500, [INS[1]]: 500, [BUD]: 3 }, pendingBalances: {}, holderHeld: { 0: 3 }, holderPending: false, entry: null, ...extra });
let current = info(), posts = [];
T.set({ walletAddr: ME, session: { wallet: ME, profile: { username: "DickSlay3r" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=owed")) return { owed: [] }; if (path.startsWith("/commit?phase=event&id=")) return current;
    if (o && o.method === "POST") { posts.push(plain(o.body)); return { issuedAt: "x", message: "m", claims: 0, entries: 0 }; } throw new Error(path); } });
await T.openEvent("4th-day-of-x-mas");
const txt = () => body().textContent;
assert.match(txt(), /any 30 inserts: 30 → 1 claim · you held 3 of elf on the shelf 9001 at the snapshot: 20 → 1 for you for up to 6 claims, then 30 → 1/);
assert.match(txt(), /1 → 10 claims/);
const setQ = (k, n) => { const x = d.querySelector(`[data-evqty="burn|${k}"]`); x.value = String(n); x.dispatchEvent(new w.Event("input")); };
setQ(INS[0], 120); setQ(INS[1], 30);
assert.match(d.getElementById("c3-evtotal").textContent, /claims: 7/);
setQ(INS[1], 20);
assert.match(d.getElementById("c3-evtotal").textContent, /past your holder limit \(6 claims\), in multiples of 30/);
setQ(INS[1], 0); setQ(INS[0], 60);
assert.match(d.getElementById("c3-evtotal").textContent, /claims: 3/);
setQ(INS[0], 70);
assert.match(d.getElementById("c3-evtotal").textContent, /in multiples of 20 \(your holder ratio\)/);
// not a holder: sees the offer, counted at 30 → 1
current = info({ holderHeld: {} }); T.clearEv(); await T.openEvent("4th-day-of-x-mas");
assert.match(txt(), /any 30 inserts: 30 → 1 claim · holders of elf on the shelf 9001 at the snapshot: 20 → 1 \(up to 2 claims per edition held\)/);
setQ(INS[0], 60); assert.match(d.getElementById("c3-evtotal").textContent, /claims: 2/);
setQ(INS[0], 40); assert.match(d.getElementById("c3-evtotal").textContent, /in multiples of 30/);
// holding 1 is enough (per blank), a single-token holder ratio steps by its own n
current = info({ rules: { ...info().rules, burn: [{ ...info().rules.burn[0], holder: { ...holder, per: null } }, { ...info().rules.burn[1], holder: { keys: [HOLD], n: 1, m: 20, per: null, names: ["elf on the shelf 9001"] } }] }, holderHeld: { 0: 1, 1: 1 } });
T.clearEv(); await T.openEvent("4th-day-of-x-mas");
assert.match(txt(), /you held 1 of elf on the shelf 9001 at the snapshot: 20 → 1 for you(?! for up)/);
setQ(INS[0], 100); assert.match(d.getElementById("c3-evtotal").textContent, /claims: 5/);
setQ(INS[0], 0); setQ(BUD, 2); assert.match(d.getElementById("c3-evtotal").textContent, /claims: 40/);
// before the snapshot: a note
current = info({ holderHeld: {}, holderPending: true }); T.clearEv(); await T.openEvent("4th-day-of-x-mas");
assert.match(txt(), /holder ratios are set by the snapshot, which hasn't been taken yet\. entries open once it is/);
// a 3v3nt without holder ratios is unchanged
current = info({ rules: { ...info().rules, burn: info().rules.burn.map((b) => ({ ...b, holder: null })) }, holderHeld: undefined, holderPending: undefined }); T.clearEv(); await T.openEvent("4th-day-of-x-mas");
assert.doesNotMatch(txt(), /holder/);
setQ(INS[0], 60); assert.match(d.getElementById("c3-evtotal").textContent, /claims: 2/);
console.log("holder ratios (v67): all passed");
process.exit(0);
