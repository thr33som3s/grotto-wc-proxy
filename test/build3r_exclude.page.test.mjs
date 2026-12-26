// Page test (jsdom) for build3r "earlier burns" (v64). Run from a folder with jsdom installed: npm i jsdom@24, then node <this file>.
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v64.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button id="view-all"></button><button id="view-mine"></button></div><div id="wallet-pill"><span id="wallet-addr"></span><button id="disconnect-btn"></button></div><input id="search-input"><div id="c-grid"></div><div id="c-lb"><img id="lb-img"><div id="lb-data"></div></div><div id="results-count"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document; w.HTMLElement.prototype.scrollIntoView = () => {};
w.ethers = { providers: {}, Contract: function () {} };
w.eval(js + `;window.__t = { openBuild3r, refreshPlayerUi, addPlayerUi, st: () => ({ b3 }),
  set: (o) => { if ('walletAddr' in o) walletAddr = o.walletAddr; if ('session' in o) session = o.session; if ('api' in o) api = o.api; if ('getJSON' in o) getJSON = o.getJSON; if ('catalog' in o) { catalog = o.catalog; byKey = new Map(catalog.map(t => [t.key, t])); catalogLoaded = true; } } };`);
const T = w.__t;
const plain = (x) => JSON.parse(JSON.stringify(x));   // values from the page live in jsdom's realm
T.set({ catalog: [], getJSON: async () => ({ events: [] }) });
T.addPlayerUi();
const ARTIST = "0xfe917312344b4ed3283c5e142868cd3eaa782933";
const roles = { hold: { count: "snapshot", n: 1, m: 1, unit: "claims", maxIn: null, maxOut: 1 }, burn: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null },
  vault: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null }, cite: { n: 1, m: 1, unit: "claims", maxIn: null, maxOut: null } };
const ev = (id, name, opens, extra = {}) => ({ id, name, intro: [], status: "published", window: { opens, closes: opens }, snapshot: { tab: "snapshot-" + id, at: "" }, tokens: [], roles, rules: [], exclude: [], ...extra });
let list = [
  ev("black-friday-l3ftov3rs", "Black Friday - L3ftov3rs", "2026-11-27T05:01:00.000Z"),
  ev("1st-day-of-x-mas", "1st Day of X-Mas", "2026-12-25T05:01:00.000Z"),
  ev("2nd-day-of-x-mas", "2nd Day of X-Mas", "2026-12-26T05:01:00.000Z", { exclude: [{ from: "1st-day-of-x-mas", roles: ["burn"] }] }),
];
const saved = [];
T.set({ walletAddr: ARTIST, session: { wallet: ARTIST, profile: { username: "thr33som3s" } },
  api: async (path, o) => { if (path.startsWith("/commit?phase=events")) return { events: list }; if (o && o.method === "POST") { saved.push(o.body); return { config: o.body.config }; } throw new Error(path); } });
T.refreshPlayerUi();
const body = () => d.getElementById("c3-modal-body");
const box = (id) => d.querySelector(`[data-b3excl="${id}"]`);

// 1. a new 3v3nt starts with no exclusions; every other 3v3nt is listed, newest first, none ticked
await T.openBuild3r();
d.getElementById("c3-b3name").value = "3rd Day of X-Mas"; d.getElementById("c3-b3name").dispatchEvent(new w.Event("input"));
assert.equal(d.getElementById("c3-b3id").value, "3rd-day-of-x-mas");
d.getElementById("c3-b3new").onclick();
assert.deepEqual(plain(T.st().b3.exclude), []);
assert.match(body().innerHTML, /earlier burns/);
assert.match(body().textContent, /other collectors can still use them/);
const order = [...d.querySelectorAll("[data-b3excl]")].map((c) => c.dataset.b3excl);
assert.deepEqual(plain(order), ["2nd-day-of-x-mas", "1st-day-of-x-mas", "black-friday-l3ftov3rs"], "other 3v3nts, newest first");
assert.ok(order.every((id) => !box(id).checked));

// 2. tick nights 1 and 2, save: the config sent carries both, burn role
box("1st-day-of-x-mas").checked = true; box("2nd-day-of-x-mas").checked = true;
d.getElementById("c3-b3save").onclick();
await new Promise((r) => setTimeout(r, 0));
assert.equal(saved.length, 1);
assert.deepEqual(plain(saved[0].config.exclude), [{ from: "2nd-day-of-x-mas", roles: ["burn"] }, { from: "1st-day-of-x-mas", roles: ["burn"] }]);
assert.equal(saved[0].config.status, "draft");
// the window redraws from the saved config with both still ticked
assert.ok(box("1st-day-of-x-mas").checked && box("2nd-day-of-x-mas").checked && !box("black-friday-l3ftov3rs").checked);

// 3. reopening a saved 3v3nt from the list shows its exclusions ticked; it never lists itself
list = [...list, { ...saved[0].config, status: "draft" }];
await T.openBuild3r();
d.querySelector('[data-b3open="3rd-day-of-x-mas"]').onclick();
assert.equal(box("3rd-day-of-x-mas"), null, "a 3v3nt can't exclude itself");
assert.ok(box("1st-day-of-x-mas").checked && box("2nd-day-of-x-mas").checked);

// 4. untick night 2, publish: only night 1 is sent; other fields untouched
box("2nd-day-of-x-mas").checked = false;
d.getElementById("c3-b3pub").onclick();
await new Promise((r) => setTimeout(r, 0));
assert.equal(saved.length, 2);
assert.deepEqual(plain(saved[1].config.exclude), [{ from: "1st-day-of-x-mas", roles: ["burn"] }]);
assert.equal(saved[1].config.status, "published");
assert.equal(saved[1].config.name, "3rd Day of X-Mas");

// 5. untick everything: exclusions cleared
await T.openBuild3r();
list = [...list.filter((c) => c.id !== "3rd-day-of-x-mas"), saved[1].config];
await T.openBuild3r();
d.querySelector('[data-b3open="3rd-day-of-x-mas"]').onclick();
box("1st-day-of-x-mas").checked = false;
d.getElementById("c3-b3save").onclick();
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(plain(saved[2].config.exclude), []);

// 6. night 2 (set up by hand last night) opens with night 1 ticked, and saving it keeps it
await T.openBuild3r();
d.querySelector('[data-b3open="2nd-day-of-x-mas"]').onclick();
assert.ok(box("1st-day-of-x-mas").checked);
d.getElementById("c3-b3save").onclick();
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(plain(saved[3].config.exclude), [{ from: "1st-day-of-x-mas", roles: ["burn"] }]);

// 7. an excluded 3v3nt build3r no longer lists stays ticked and is kept on save
list = list.filter((c) => c.id !== "1st-day-of-x-mas");
await T.openBuild3r();
d.querySelector('[data-b3open="2nd-day-of-x-mas"]').onclick();
assert.ok(box("1st-day-of-x-mas") && box("1st-day-of-x-mas").checked);
d.getElementById("c3-b3save").onclick();
await new Promise((r) => setTimeout(r, 0));
assert.deepEqual(plain(saved[4].config.exclude), [{ from: "1st-day-of-x-mas", roles: ["burn"] }]);

console.log("build3r earlier burns (v64): all passed");
process.exit(0);
