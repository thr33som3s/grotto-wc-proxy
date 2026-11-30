// Page test (jsdom): conn3ct v63's view bar: current 3v3nts as buttons, closed ones in "past 3v3nts".
import { JSDOM } from "jsdom";
import fs from "fs";
import assert from "assert/strict";
const html = fs.readFileSync(new URL("../site/conn3ct_header_v63.html", import.meta.url), "utf8");
const js = html.split("<script>")[1].split("</script>")[0];
const dom = new JSDOM(`<div class="c-view-bar"><button class="c-view-btn" id="view-all">the collection</button><button class="c-view-btn" id="view-mine">my collection</button></div><div id="wallet-pill"></div>`, { runScripts: "outside-only", url: "https://thr33som3s.com/conn3ct" });
const w = dom.window, d = w.document;
w.ethers = { providers: {}, Contract: function () {} };
const W = (closed, open, closes) => ({ open, closed, closes });
const events = [
  { id: "black-friday-l3ftov3rs", name: "Black Friday -  L3ftov3rs", window: W(true, false, "2026-11-28T23:00:00.000Z") },
  { id: "black-on-black-friday", name: "black on black friday", window: W(true, false, "2026-11-30T07:00:00.000Z") },
  { id: "black-friday-cyb3r-monday", name: "black friday - cyb3r monday", window: W(false, true, "2026-12-01T04:59:00.000Z") },
  { id: "next-one", name: "Next One", window: W(false, false, "2026-12-05T04:59:00.000Z") },
];
const opened = [];
w.eval(js + `;window.__t = { addPlayerUi, set: (o) => { if ('getJSON' in o) getJSON = o.getJSON; if ('openEvent' in o) openEvent = o.openEvent; if ('openF13' in o) openF13 = o.openF13; if ('openL3ction' in o) openL3ction = o.openL3ction; } };`);
const T = w.__t;
T.set({ getJSON: async () => ({ events }), openEvent: (id) => opened.push(id), openF13: () => opened.push("f13"), openL3ction: () => opened.push("l3ction") });
T.addPlayerUi();
await new Promise((r) => setTimeout(r, 20));
const bar = d.querySelector(".c-view-bar");
const top = [...bar.children].map((el) => el.id === "c3-past" ? "[past 3v3nts ▾]" : el.textContent);
assert.deepEqual(top, ["the collection", "my collection", "black friday - cyb3r monday", "next one", "[past 3v3nts ▾]"], "current (open or not yet open) as buttons, then the menu");
const menu = d.getElementById("c3-past-menu");
assert.equal(menu.hidden, true);
d.getElementById("c3-past-btn").click();
assert.equal(menu.hidden, false);
assert.deepEqual([...menu.children].map((b) => b.textContent), ["black on black friday", "black friday -  l3ftov3rs", "friday the 13th x3", "2026 3l3ction"], "newest first");
menu.children[0].click();
assert.deepEqual(opened, ["black-on-black-friday"]); assert.equal(menu.hidden, true, "choosing one closes the menu");
d.getElementById("c3-past-btn").click(); menu.children[2].click(); d.getElementById("c3-past-btn").click(); menu.children[3].click();
assert.deepEqual(opened, ["black-on-black-friday", "f13", "l3ction"]);
d.getElementById("c3-past-btn").click(); d.body.click();
assert.equal(menu.hidden, true, "a click elsewhere closes it");
T.addPlayerUi(); await new Promise((r) => setTimeout(r, 20));
assert.equal(menu.children.length, 4, "nothing doubled on a second run"); assert.equal(d.querySelectorAll("[data-event]").length, 2);
assert.match([...d.querySelectorAll("style")].map((s) => s.textContent).join(""), /\.c3-past-menu\{position:static;width:100%\}/, "on phones the menu sits under its button");
console.log("view bar (v63): all passed");
process.exit(0);
