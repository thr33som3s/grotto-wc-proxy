// Page test (jsdom) for the riddle (v69, one guess): answer box, server check (right/wrong only), riddle ratio in totals, answer sent with the entry.
// Run from a folder with jsdom installed: npm i jsdom@24, then node <this file>.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v71.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span><button id="disconnect-btn"></button></div><input id="search-input"><div id="c-grid"></div><div id="c-lb"><img id="lb-img"><div id="lb-data"></div></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openBuild3r, openEvent, openPicker, onSearch, getFilteredTokens, renderCard, refreshPlayerUi, addPlayerUi, st: () => ({ b3, evPlay, pickMode }), bk: (k) => byKey.get(k), clearEv: () => { evPlay = null; },
  set: (o) => { if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('getJSON' in o) getJSON = o.getJSON; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t, plain = (x) => JSON.parse(JSON.stringify(x)), tick = () => new Promise((r) => setTimeout(r, 0)), body = () => d.getElementById("c3-modal-body");
const tok = (key, name) => ({ key, coll: key.split(":")[0], tokenId: key.split(":")[1], name, img: "", traits: {}, editions: { minted: 5, burned: 0, circulating: 5, holders: 2 }, collection: key.split(":")[0] });
const INS = ["univ3rs3:21", "univ3rs3:22"];
T.set({ catalog: INS.map((k, i) => tok(k, "insert " + (i + 1))), getJSON: async () => ({ events: [] }) });
T.addPlayerUi();
const roles = { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 }, burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null } };
const ME = "0xd629701319dd1d99b39136bb3752cf251594dfd2";
const card = (k) => ({ key: k, name: T.bk(k).name, image: "" });
const Q = "WHY DID THR33S PICK Randy Jones?";
const info = (extra = {}) => ({ id: "5th-day-of-x-mas", name: "5th day of x-mas", intro: [], window: { open: true, closed: false, closes: "2026-12-30T04:59:00.000Z", holdCount: "snapshot", snapshotReady: true },
  roles, tokens: { hold: [], cite: [], vault: [], burn: INS.map(card) }, pay: { enabled: true, cost: "5", currency: "USD", maxPer: null, maxTotal: null, left: null },
  rules: { hold: [], vault: [], cite: [], burn: [{ scope: "group", keys: INS, label: "any 10 inserts", n: 10, m: 1, unit: "claims", maxIn: null, maxOut: null, text: "10 → 1 claim", ri: 0, holder: null, answer: { n: 5, m: 1 } }] },
  held: [], heldCounts: {}, balances: { [INS[0]]: 500, [INS[1]]: 500 }, pendingBalances: {}, holderHeld: {}, entry: null, question: { text: Q }, ...extra });
let current = info(), posts = [], verdict = "wrong";
T.set({ walletAddr: ME, session: { wallet: ME, profile: { username: "DickSlay3r" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=owed")) return { owed: [] }; if (path.startsWith("/commit?phase=event&id=")) return current;
    if (o && o.method === "POST") { posts.push(plain(o.body)); if (typeof o.body.check === "string") return { answer: verdict };
      return { issuedAt: "x", message: "m", claims: 0, entries: 0, answer: o.body.answer ? (verdict === "correct" ? "correct" : "wrong") : "none" }; } throw new Error(path); } });
await T.openEvent("5th-day-of-x-mas");
const txt = () => body().textContent, tot = () => d.getElementById("c3-evtotal").textContent;
assert.ok(txt().includes(Q)); assert.ok(d.getElementById("c3-evanswer"));
assert.match(txt(), /any 10 inserts: 10 → 1 claim · answer the riddle correctly: 5 → 1/);
const setQ = (k, n) => { const x = d.querySelector(`[data-evqty="burn|${k}"]`); x.value = String(n); x.dispatchEvent(new w.Event("input")); };
setQ(INS[0], 15); assert.match(tot(), /in multiples of 10/);
// one guess, wrong: locked, normal ratio
assert.match(txt(), /REQUIRED, and ONE guess only/);
// no review before the guess
setQ(INS[0], 20); const before = posts.length; d.getElementById("c3-review").onclick(); await tick();
assert.equal(posts.length, before, "nothing sent"); assert.match(d.getElementById("c3-msg").textContent, /answer the riddle first/);
d.getElementById("c3-evanswer").value = "elves"; d.getElementById("c3-evanswer").dispatchEvent(new w.Event("input"));
verdict = "wrong";
d.getElementById("c3-evcheck").onclick(); await tick(); await tick();
assert.deepEqual(posts.at(-1), { phase: "event", id: "5th-day-of-x-mas", check: "elves" });
assert.match(txt(), /your guess\s*elves/); assert.match(txt(), /❌ not correct\. your guess is locked/);
assert.ok(!d.getElementById("c3-evanswer") && !d.getElementById("c3-evcheck"), "no box, no button once guessed");
assert.doesNotMatch(txt(), /santa|try again/i);
setQ(INS[0], 20); assert.match(tot(), /claims: 2/);
// reopening: the server says a guess is in; still locked
current = info({ riddle: { answered: true, guess: "elves", correct: false } }); T.clearEv(); await T.openEvent("5th-day-of-x-mas");
assert.ok(!d.getElementById("c3-evanswer")); assert.match(txt(), /your guess is locked/);
// a correct first guess: locked, riddle ratio
current = info({ riddle: { answered: false } }); T.clearEv(); await T.openEvent("5th-day-of-x-mas");
verdict = "correct";
d.getElementById("c3-evanswer").value = "born in Santa Clara"; d.getElementById("c3-evanswer").dispatchEvent(new w.Event("input"));
setQ(INS[0], 20);
d.getElementById("c3-evcheck").onclick(); await tick(); await tick();
assert.match(txt(), /✅ correct! your burns use the riddle ratio/); assert.ok(!d.getElementById("c3-evanswer"));
assert.match(txt(), /any 10 inserts: 10 → 1 claim · you answered correctly: 5 → 1 for you/);
assert.equal(d.querySelector(`[data-evqty="burn|${INS[0]}"]`).value, "20", "quantities kept across the re-render");
setQ(INS[0], 15); assert.match(tot(), /claims: 3/);
setQ(INS[1], 2); assert.match(tot(), /in multiples of 5/);
setQ(INS[1], 5); assert.match(tot(), /claims: 4/);
d.getElementById("c3-review").onclick(); await tick(); await tick();
assert.equal(posts.at(-1).answer, "born in Santa Clara"); assert.equal(posts.at(-1).answerOk, undefined);
assert.match(txt(), /the riddle: ✅ answered correctly/);
d.getElementById("c3-back").onclick();
// reopening after a correct guess
current = info({ riddle: { answered: true, guess: "born in Santa Clara", correct: true } }); T.clearEv(); await T.openEvent("5th-day-of-x-mas");
assert.match(txt(), /✅ correct!/); setQ(INS[0], 15); assert.match(tot(), /claims: 3/);
// no question: no box, unchanged
current = info({ question: null, rules: { ...info().rules, burn: [{ ...info().rules.burn[0], answer: null }] } }); T.clearEv(); await T.openEvent("5th-day-of-x-mas");
assert.ok(!d.getElementById("c3-evanswer")); assert.doesNotMatch(txt(), /riddle/);
setQ(INS[0], 20); assert.match(tot(), /claims: 2/);
d.getElementById("c3-review").onclick(); await tick(); await tick(); assert.equal(posts.at(-1).answer, undefined);
console.log("riddle (v69, one guess): all passed");
process.exit(0);
