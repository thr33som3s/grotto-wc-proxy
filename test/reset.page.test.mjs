// Page test (jsdom) for resets (v66): build3r sets them up; collectors are offered them before tonight's burns.
// Run from a folder with jsdom installed: npm i jsdom@24, then node <this file>.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v66.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span><button id="disconnect-btn"></button></div><input id="search-input"><div id="c-grid"></div><div id="c-lb"><img id="lb-img"><div id="lb-data"></div></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openBuild3r, openEvent, openPicker, onSearch, getFilteredTokens, renderCard, refreshPlayerUi, addPlayerUi, st: () => ({ b3, evPlay, pickMode }), bk: (k) => byKey.get(k), clearEv: () => { evPlay = null; },
  set: (o) => { if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('getJSON' in o) getJSON = o.getJSON; if ('provider' in o) provider = o.provider; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t;
const plain = (x) => JSON.parse(JSON.stringify(x));
const tick = () => new Promise((r) => setTimeout(r, 0));
const body = () => d.getElementById("c3-modal-body");
const tok = (key, name, traits = {}) => ({ key, coll: key.split(":")[0], tokenId: key.split(":")[1], name, img: "https://x/" + key + ".png", traits, editions: { minted: 5, burned: 0, circulating: 5, holders: 2 }, collection: key.split(":")[0], _words: [name, ...Object.values(traits)].join(" | ").toLowerCase() });
const INS = ["univ3rs3:21", "univ3rs3:22", "univ3rs3:23", "univ3rs3:24"];
const S8 = ["univ3rs3:81", "univ3rs3:82", "univ3rs3:83"];
T.set({ catalog: [...INS.map((k, i) => tok(k, "insert " + (i + 1), { card_type: "Insert" })), ...S8.map((k, i) => tok(k, "series 8 base " + (i + 1), { series: "series 8 base" })), tok("univ3rs3:99", "something else")],
  getJSON: async () => ({ events: [] }) });
T.addPlayerUi();
const ARTIST = "0xfe917312344b4ed3283c5e142868cd3eaa782933";

// ── build3r ──
const roles = { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 }, burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null } };
const ev = (id, name, opens, extra = {}) => ({ id, name, intro: [], status: "published", window: { opens, closes: opens }, snapshot: { tab: "snapshot-" + id, at: "" }, tokens: [], roles, rules: [], exclude: [], resets: [], ...extra });
let list = [ev("1st-day-of-x-mas", "1st Day of X-Mas", "2026-12-25T05:01:00.000Z"), ev("2nd-day-of-x-mas", "2nd Day of X-Mas", "2026-12-26T05:01:00.000Z"),
  ev("4th-day-of-x-mas", "4th Day of X-Mas", "2026-12-28T05:01:00.000Z", { status: "draft", tokens: INS.map((key) => ({ key, role: "burn" })) })];
const saved = [];
T.set({ walletAddr: ARTIST, session: { wallet: ARTIST, profile: { username: "thr33som3s" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=events")) return { events: list }; if (o && o.method === "POST") { saved.push(plain(o.body)); return { config: o.body.config }; } throw new Error(path); } });
T.refreshPlayerUi();
await T.openBuild3r();
d.querySelector('[data-b3open="4th-day-of-x-mas"]').onclick();
assert.match(body().textContent, /tick a night under earlier burns to add a reset/);
assert.equal(d.getElementById("c3-b3radd"), null);
// ticking a night redraws with "add a reset"
d.querySelector('[data-b3excl="1st-day-of-x-mas"]').checked = true; d.querySelector('[data-b3excl="1st-day-of-x-mas"]').dispatchEvent(new w.Event("change"));
d.querySelector('[data-b3excl="2nd-day-of-x-mas"]').checked = true; d.querySelector('[data-b3excl="2nd-day-of-x-mas"]').dispatchEvent(new w.Event("change"));
assert.ok(d.getElementById("c3-b3radd"));
d.getElementById("c3-b3radd").onclick();
assert.equal(T.st().b3.resets.length, 1);
const sel = d.querySelector('[data-b3rfrom="0"]');
assert.deepEqual([...sel.options].map((o) => o.value).sort(), ["1st-day-of-x-mas", "2nd-day-of-x-mas"]);
sel.value = "1st-day-of-x-mas"; d.querySelector('[data-b3rstep="0"]').value = "2";
// pick paintings: search "series 8", add all shown; an event token can't be added; click one off and back on
d.querySelector('[data-b3rpick="0"]').onclick();
assert.equal(T.st().pickMode, "b3reset");
assert.equal(T.st().b3.resets[0].from, "1st-day-of-x-mas"); assert.equal(T.st().b3.resets[0].perStep, 2);
d.getElementById("search-input").value = "series 8"; T.onSearch();
assert.equal(T.getFilteredTokens().length, 3);
d.getElementById("c3-raddall").onclick();
assert.match(d.getElementById("c3-pickbar").textContent, /3 added · search/);
assert.match(d.getElementById("c3-pickflash").textContent, /3 added/);
assert.deepEqual(plain(T.st().b3.resets[0].keys), S8);
assert.match(T.renderCard(T.bk(S8[0])), /reset painting ✓/);
T.openPicker(T.bk(S8[2])); assert.deepEqual(plain(T.st().b3.resets[0].keys), S8.slice(0, 2));
T.openPicker(T.bk(S8[2])); assert.deepEqual(plain(T.st().b3.resets[0].keys), S8);
T.openPicker(T.bk(INS[0])); assert.deepEqual(plain(T.st().b3.resets[0].keys), S8, "a token in this 3v3nt can't be a reset painting");
assert.match(d.getElementById("c3-pickflash").textContent, /a token in this 3v3nt/);
d.getElementById("c3-viewcart").onclick();
assert.match(body().textContent, /reset paintings: series 8 base 1 \| series 8 base 2 \| series 8 base 3/);
assert.match(body().textContent, /change paintings \(3\)/);
// a second reset for night 2, then remove it again
d.getElementById("c3-b3radd").onclick();
assert.equal(T.st().b3.resets[1].from, "2nd-day-of-x-mas", "a new reset takes a ticked night without one");
d.querySelector('[data-b3rdel="1"]').onclick();
assert.equal(T.st().b3.resets.length, 1);
d.getElementById("c3-b3save").onclick(); await tick();
assert.deepEqual(saved[0].config.resets, [{ from: "1st-day-of-x-mas", keys: S8, perStep: 2 }]);
assert.deepEqual(saved[0].config.exclude.map((x) => x.from).sort(), ["1st-day-of-x-mas", "2nd-day-of-x-mas"]);
// reopening shows it as saved
list = [...list.filter((c) => c.id !== "4th-day-of-x-mas"), { ...saved[0].config }];
await T.openBuild3r(); d.querySelector('[data-b3open="4th-day-of-x-mas"]').onclick();
assert.equal(d.querySelector('[data-b3rfrom="0"]').value, "1st-day-of-x-mas"); assert.equal(d.querySelector('[data-b3rstep="0"]').value, "2");

// ── collector ──
const ME = "0x973d285299e2ee2305f9898c9d0f2740f1d139a9";
const card = (k) => ({ key: k, name: T.bk(k).name, image: "" });
const rules = { hold: [], vault: [], cite: [], burn: [{ scope: "group", keys: INS, label: "group A", n: 3, m: 1, unit: "claims", maxIn: null, maxOut: null, text: "3 → 1 claim" }] };
const info = (extra = {}) => ({ id: "4th-day-of-x-mas", name: "4th Day of X-Mas", intro: ["day 4"], window: { open: true, closed: false, closes: "2026-12-29T04:59:00.000Z", holdCount: "snapshot", snapshotReady: true },
  roles, tokens: { hold: [], cite: [], vault: [], burn: INS.map(card) }, rules, pay: { enabled: true, cost: "5", currency: "USD", maxPer: null, maxTotal: null },
  held: [], heldCounts: {}, balances: { [INS[3]]: 99 }, pendingBalances: {}, excluded: { burn: [INS[0], INS[1]] }, entry: null,
  resets: [{ from: "1st-day-of-x-mas", name: "1st Day of X-Mas", perStep: 2, keys: S8.map(card), base: 500, entered: true, unlocks: [card(INS[0]), card(INS[1])], caps: [125, 250, 375, 500, null] }],
  resetBalances: { [INS[0]]: 900, [INS[1]]: 600, [S8[0]]: 3, [S8[1]]: 4 }, resetPending: {}, ...extra });
let posts = [], current = info();
T.set({ walletAddr: ME, session: { wallet: ME, profile: { username: "crouton" } },
  api: async (path, o) => {
    if (path.startsWith("/commit?phase=owed")) return { owed: [] };
    if (path.startsWith("/commit?phase=event&id=")) return current;
    if (o && o.method === "POST") { posts.push(plain(o.body)); if (o.body.signature) return { ok: true }; return { issuedAt: "2026-12-28T06:00:00.000Z", message: "msg", claims: 135, entries: 0 }; }
    throw new Error(path); } });
T.set({ provider: { getSigner: () => ({ signMessage: async () => "0xsig" }) } });
await T.openEvent("4th-day-of-x-mas");
// offered first
assert.match(body().textContent, /would you like to BURN to reset your available inserts for tonight's claims\?/);
assert.match(body().textContent, /your burn claims in 1st Day of X-Mas: 500\. locked tonight because you used them in 1st Day of X-Mas: insert 1 \| insert 2\. a reset unlocks them for tonight's claims\./);
assert.doesNotMatch(body().textContent, /give|given/i);
assert.match(body().textContent, /1 step: burn 2up to 125 claims with those inserts \(25%\)/);
assert.match(body().textContent, /5 steps: burn 10no limit with those inserts/);
assert.equal(d.querySelectorAll("[data-evrq]").length, 2, "only the reset paintings they hold");
// 3 editions isn't a whole number of steps (2 per step)
d.querySelector(`[data-evrq="0|${S8[0]}"]`).value = "3"; d.querySelector(`[data-evrq="0|${S8[0]}"]`).dispatchEvent(new w.Event("input"));
assert.match(d.querySelector('[data-evrsum="0"]').textContent, /burn 2, 4, 6, 8, 10 in all \(now 3\)/);
d.querySelector('[data-evrgo="0"]').onclick();
assert.match(d.getElementById("c3-msg").textContent, /burn 2, 4, 6, 8, 10 reset painting editions in all/);
assert.equal(T.st().evPlay.reset, undefined);
// 1 + 1 across two paintings = 1 step (25% = 125)
d.querySelector(`[data-evrq="0|${S8[0]}"]`).value = "1"; d.querySelector(`[data-evrq="0|${S8[0]}"]`).dispatchEvent(new w.Event("input"));
d.querySelector(`[data-evrq="0|${S8[1]}"]`).value = "1"; d.querySelector(`[data-evrq="0|${S8[1]}"]`).dispatchEvent(new w.Event("input"));
assert.match(d.querySelector('[data-evrsum="0"]').textContent, /2 = 1 step: up to 125 claims with your unlocked inserts/);
d.querySelector('[data-evrgo="0"]').onclick();
assert.equal(T.st().evPlay.reset.steps, 1); assert.equal(T.st().evPlay.reset.cap, 125);
// the hub: banner, given-back inserts in the burn list, fresh #24 as normal
assert.match(body().textContent, /reset 1st Day of X-Mas: 1 step · up to 125 claims with your unlocked inserts/);
assert.ok(d.querySelector(`[data-evqty="burn|${INS[0]}"]`) && d.querySelector(`[data-evqty="burn|${INS[1]}"]`) && d.querySelector(`[data-evqty="burn|${INS[3]}"]`));
assert.equal(d.querySelector(`[data-evqty="burn|${INS[2]}"]`), null, "#23: not held, not given back");
assert.match(body().textContent, /you hold 900 · unlocked by your reset/);
const setQ = (k, n) => { const x = d.querySelector(`[data-evqty="burn|${k}"]`); x.value = String(n); x.dispatchEvent(new w.Event("input")); };
// 378 of given-back inserts = 126 claims: over the cap
setQ(INS[0], 300); setQ(INS[1], 78);
assert.match(d.getElementById("c3-evtotal").textContent, /with unlocked inserts: 126 of up to 125 claims/);
assert.match(d.getElementById("c3-evtotal").textContent, /reset: up to 125 claims with your unlocked inserts \(now 126\)/);
// 375 given back (125) + 30 fresh (10): fine
setQ(INS[1], 75); setQ(INS[3], 30);
assert.doesNotMatch(d.getElementById("c3-evtotal").textContent, /reset: up to/);
assert.match(d.getElementById("c3-evtotal").textContent, /claims: 135/);
// review: one entry with the reset burn first, then the inserts; signed once
d.getElementById("c3-review").onclick(); await tick(); await tick();
assert.deepEqual(posts[0].burn, [{ key: S8[0], qty: 1 }, { key: S8[1], qty: 1 }, { key: INS[0], qty: 300 }, { key: INS[1], qty: 75 }, { key: INS[3], qty: 30 }]);
assert.match(body().textContent, /reset 1st Day of X-Mas: 1 step, up to 125 claims with your unlocked inserts/);
assert.match(body().textContent, /series 8 base 1reset burn ×1/);
assert.match(body().textContent, /insert 1burn ×300 · unlocked/);
d.getElementById("c3-submit").onclick(); await tick(); await tick();
assert.equal(posts.length, 2); assert.equal(posts[1].signature, "0xsig"); assert.deepEqual(posts[1].burn, posts[0].burn);

// change of mind: skipping drops given-back amounts; the hub offers the reset again
current = info(); T.clearEv();
await T.openEvent("4th-day-of-x-mas");
d.querySelector(`[data-evrq="0|${S8[0]}"]`).value = "2"; d.querySelector(`[data-evrq="0|${S8[0]}"]`).dispatchEvent(new w.Event("input"));
d.querySelector('[data-evrgo="0"]').onclick();
setQ(INS[0], 30);
d.getElementById("c3-evrchange").onclick();
d.getElementById("c3-evrskip").onclick();
assert.equal(T.st().evPlay.reset, null);
assert.equal(T.st().evPlay.burn[INS[0]], undefined, "given-back amount dropped with the reset");
assert.equal(d.querySelector(`[data-evqty="burn|${INS[0]}"]`), null);
assert.match(body().textContent, /burn to reset your available inserts for tonight's claims/);

// nobody gets the question when no reset can do anything for them
current = info({ resets: [{ ...info().resets[0], entered: false, base: 0, unlocks: [], caps: [0, 0, 0, 0, null] }] }); T.clearEv();
await T.openEvent("4th-day-of-x-mas");
assert.doesNotMatch(body().textContent, /would you like to BURN to reset/);
assert.match(body().textContent, /tokens you can burn/);
current = info({ resetBalances: { [INS[0]]: 900 } }); T.clearEv();   // entered, but holds no reset painting
await T.openEvent("4th-day-of-x-mas");
assert.doesNotMatch(body().textContent, /would you like to BURN to reset/);
// a 3v3nt with no resets is unchanged
current = info({ resets: undefined, resetBalances: undefined }); T.clearEv();
await T.openEvent("4th-day-of-x-mas");
assert.doesNotMatch(body().textContent, /reset/);

console.log("resets (v66): all passed");
process.exit(0);
