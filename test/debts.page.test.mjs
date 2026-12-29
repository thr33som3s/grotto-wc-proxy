// Page test (jsdom) for debts (v72): the collector notice (send, acknowledge, continue, blocked) and build3r's debts panel.
// Run from a folder with jsdom installed: npm i jsdom@24, then node <this file>.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v72.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span><button id="disconnect-btn"></button></div><input id="search-input"><div id="c-grid"></div><div id="c-lb"><img id="lb-img"><div id="lb-data"></div></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openBuild3r, openEvent, openPicker, onSearch, getFilteredTokens, renderCard, refreshPlayerUi, addPlayerUi, st: () => ({ b3, evPlay, pickMode }), bk: (k) => byKey.get(k), clearEv: () => { evPlay = null; evDebtPassed.clear(); },
  set: (o) => { if ('provider' in o) provider = o.provider; if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('getJSON' in o) getJSON = o.getJSON; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t, plain = (x) => JSON.parse(JSON.stringify(x)), tick = () => new Promise((r) => setTimeout(r, 0)), body = () => d.getElementById("c3-modal-body");
const tok = (key, name) => ({ key, coll: key.split(":")[0], tokenId: key.split(":")[1], name, img: "", traits: {}, editions: { minted: 5, burned: 0, circulating: 5, holders: 2 }, collection: key.split(":")[0] });
const V102 = "bulk:214102", V119 = "bulk:214119";
T.set({ catalog: [tok(V102, "Val3ntin3 #V102"), tok(V119, "Val3ntin3 #V119")], getJSON: async () => ({ events: [] }) });
T.addPlayerUi();
const ME = "0x46eae0422aa0139c169d1bae3070d77c9291a574", ARTIST = "0xfe917312344b4ed3283c5e142868cd3eaa782933";
const txt = () => body().textContent;
const roles = { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 }, burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null } };
const debt = (extra = {}) => ({ id: "d-1", event: "4th-day-of-x-mas", eventName: "4th day of x-mas", reason: "committed on Dec 28, never sent", dest: "333burn", destLabel: "333burn",
  createdAt: "2026-12-29T16:00:00Z", seenAt: "2026-12-29T17:00:00Z", dueAt: "2027-01-05T17:00:00Z", state: "notified", blocked: false, suspended: false, acked: false, needsAck: false,
  items: [{ key: V102, qty: 50, paid: 0, remaining: 50, name: "Val3ntin3 #V102", image: "", held: 50 }, { key: V119, qty: 40, paid: 0, remaining: 40, name: "Val3ntin3 #V119", image: "", held: 0 }], ...extra });
const info = (extra = {}) => ({ id: "6th-day-of-x-mas", name: "6th day of x-mas", intro: [], window: { open: true, closed: false, closes: "2026-12-31T04:59:00Z", snapshotReady: true },
  roles, tokens: { hold: [], cite: [], vault: [], burn: [] }, rules: { hold: [], vault: [], cite: [], burn: [] }, held: [], heldCounts: {}, balances: {}, pendingBalances: {}, entry: null, ...extra });
let current, posts = [], signed = [];
const provider = { getSigner: () => ({ signMessage: async (m) => { signed.push(m); return "0xsig"; } }) };
T.set({ walletAddr: ME, session: { wallet: ME, profile: { username: "Deano" } }, provider,
  api: async (path, o) => { if (path.startsWith("/commit?phase=owed")) return { owed: [] }; if (path.startsWith("/commit?phase=event&id=")) return current;
    if (o && o.method === "POST") { posts.push(plain(o.body)); if (o.body.action === "ack") return o.body.signature ? { ok: true, acked: true } : { issuedAt: "t", message: "ACK TEXT" }; return {}; } throw new Error(path); } });

// 1) holds some: told what/where/why/when, a send step for what they hold, an acknowledgement for the rest, no continue
current = info({ debts: [debt({ needsAck: true })], debtSend: [{ debt: "d-1", key: V102, dest: "333burn", qty: 50, name: "Val3ntin3 #V102" }], debtBlocked: false });
await T.openEvent("6th-day-of-x-mas");
assert.match(txt(), /you owe/); assert.match(txt(), /for 4th day of x-mas/); assert.match(txt(), /committed on Dec 28, never sent/);
assert.match(txt(), /Val3ntin3 #V102\s*50 still owed of 50 · to 333burn · you hold 50/); assert.match(txt(), /Val3ntin3 #V119\s*40 still owed of 40 · to 333burn · you hold 0/);
assert.match(txt(), /due /); assert.match(txt(), /send now/); assert.match(txt(), /step 1 of 1: 50 pieces on .* to 333burn/);
assert.ok(d.querySelector('[data-evdack="d-1"]')); assert.ok(!d.getElementById("c3-evdgo"), "can't continue yet");
assert.match(txt(), /you can't enter until what you hold is sent and the rest is acknowledged/);
// sign the acknowledgement
d.querySelector('[data-evdack="d-1"]').onclick(); await tick(); await tick(); await tick();
assert.deepEqual(posts.slice(-2), [{ phase: "debts", action: "ack", id: "d-1" }, { phase: "debts", action: "ack", id: "d-1", issuedAt: "t", signature: "0xsig" }]);
assert.deepEqual(signed, ["ACK TEXT"]);
// 2) sent and acknowledged: continue goes to the 3v3nt
current = info({ debts: [debt({ acked: true, items: debt().items.map((x) => ({ ...x, held: 0 })) })], debtSend: [], debtBlocked: false });
T.clearEv(); await T.openEvent("6th-day-of-x-mas");
assert.match(txt(), /acknowledgement signed/); assert.ok(!d.querySelector("[data-evdack]"));
d.getElementById("c3-evdgo").onclick(); await tick(); await tick();
assert.match(txt(), /6th day of x-mas/); assert.doesNotMatch(txt(), /you owe/);
// 3) blocked: the hard notice, no continue
current = info({ debts: [debt({ state: "overdue", blocked: true, acked: true, items: debt().items.map((x) => ({ ...x, held: 0 })) })], debtSend: [], debtBlocked: true });
T.clearEv(); await T.openEvent("6th-day-of-x-mas");
assert.match(txt(), /your 3v3nt play is blocked and your pending mints are withheld until this is settled/); assert.match(txt(), /past due since/);
assert.ok(!d.getElementById("c3-evdgo"));
// 4) a debt to a collector: the send step names them
current = info({ debts: [debt({ dest: "0xb1f9da6b807953d90042feb76d369f255a625a37", destLabel: "Rattro" })], debtSend: [{ debt: "d-1", key: V102, dest: "0xb1f9da6b807953d90042feb76d369f255a625a37", qty: 50, name: "Val3ntin3 #V102" }], debtBlocked: false });
T.clearEv(); await T.openEvent("6th-day-of-x-mas");
assert.match(txt(), /to Rattro/); assert.match(txt(), /step 1 of 1: 50 pieces on .* to Rattro/);
// 5) no debts: straight in
current = info({}); T.clearEv(); await T.openEvent("6th-day-of-x-mas"); assert.doesNotMatch(txt(), /you owe/);

// ── build3r debts panel
const view = { debts: [{ ...debt(), username: "Deano", wallet: ME, windowHours: 168, remaining: 90, items: debt().items }], profiles: [{ wallet: ME, username: "Deano" }, { wallet: "0xb1f9da6b807953d90042feb76d369f255a625a37", username: "Rattro" }],
  events: [{ id: "4th-day-of-x-mas", name: "4th day of x-mas" }], wallets: {},
  suggestions: [{ sid: "s1", event: "4th-day-of-x-mas", eventName: "4th day of x-mas", wallet: ME, username: "Deano", key: V119, dest: "333burn", qty: 40, committed: 40, committedAt: "2026-12-29T04:17:00Z", name: "Val3ntin3 #V119" }] };
posts = [];
T.set({ walletAddr: ARTIST, session: { wallet: ARTIST, profile: { username: "thr33som3s" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=events")) return { events: [] }; if (path.startsWith("/commit?phase=debts")) return view; if (o && o.method === "POST") { posts.push(plain(o.body)); return view; } throw new Error(path); } });
T.refreshPlayerUi();
await T.openBuild3r(); d.getElementById("c3-b3debts").onclick(); await tick(); await tick();
assert.match(txt(), /new debt/); assert.match(txt(), /Deano\s*notified/); assert.match(txt(), /0 of 50 received · 50 owed/);
assert.match(txt(), /suggested/); assert.match(txt(), /Deano: 40 × Val3ntin3 #V119 to 333burn/);
// create from the form
d.getElementById("c3-b3dw").value = ME; d.querySelector('[data-b3dkey="0"]').value = V102; d.querySelector('[data-b3dqty="0"]').value = "50";
d.getElementById("c3-b3dadd").onclick(); await tick();
d.querySelector('[data-b3dkey="1"]').value = V119; d.querySelector('[data-b3dqty="1"]').value = "40";
d.getElementById("c3-b3dd").value = "0xb1f9da6b807953d90042feb76d369f255a625a37"; d.getElementById("c3-b3de").value = "4th-day-of-x-mas";
d.getElementById("c3-b3dr").value = "committed on Dec 28, never sent"; d.getElementById("c3-b3dh").value = "24";
d.getElementById("c3-b3dcreate").onclick(); await tick(); await tick();
assert.deepEqual(posts.at(-1), { phase: "debts", action: "create", debt: { wallet: ME, event: "4th-day-of-x-mas", dest: "0xb1f9da6b807953d90042feb76d369f255a625a37", reason: "committed on Dec 28, never sent", windowHours: 24, items: [{ key: V102, qty: 50 }, { key: V119, qty: 40 }] } });
assert.match(txt(), /debt created/);
// a suggestion fills the form
d.querySelector('[data-b3duse="0"]').onclick(); await tick();
assert.equal(d.getElementById("c3-b3dw").value, ME); assert.equal(d.querySelector('[data-b3dkey="0"]').value, V119); assert.equal(d.querySelector('[data-b3dqty="0"]').value, "40");
assert.match(d.getElementById("c3-b3dr").value, /in 4th day of x-mas, never sent\./);
// window, suspend, cancel, dismiss
d.querySelector('[data-b3dwin="d-1"]').value = "24"; d.querySelector('[data-b3dsave="d-1"]').onclick(); await tick(); await tick();
assert.deepEqual(posts.at(-1), { phase: "debts", action: "update", id: "d-1", windowHours: 24 });
d.querySelector('[data-b3dsus="d-1"]').onclick(); await tick(); await tick(); assert.deepEqual(posts.at(-1), { phase: "debts", action: "update", id: "d-1", suspended: true });
d.querySelector('[data-b3dcancel="d-1"]').onclick(); await tick(); await tick(); assert.deepEqual(posts.at(-1), { phase: "debts", action: "cancel", id: "d-1" });
d.querySelector('[data-b3ddis="0"]').onclick(); await tick(); await tick(); assert.deepEqual(posts.at(-1), { phase: "debts", action: "dismiss", sid: "s1" });
console.log("debts (v72): all passed");
process.exit(0);
