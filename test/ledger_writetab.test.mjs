// ledger/run.mjs writeTab: overwrite in place, then clear only the rows below; never a clear of the whole tab first.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
const src = fs.readFileSync(new URL("../ledger/run.mjs", import.meta.url), "utf8");
const body = src.slice(src.indexOf("async function writeTab"), src.indexOf("async function appendTab"));
test("writeTab writes first and clears only below the new rows", () => {
  assert.ok(!/clearTab\(/.test(src), "no whole-tab clear anywhere");
  const put = body.indexOf('method: "PUT"'), clr = body.indexOf(":clear");
  assert.ok(put > 0 && clr > put, "PUT before the clear");
  assert.match(body, /A\$\{rows\.length \+ 1\}:Z`\)\}:clear/, "the clear starts just below the last written row");
});
test("writeTab, run against a fake sheet: the tab is never empty, and old leftover rows go", async () => {
  // a tiny sheet model with the same calls writeTab makes
  let grid = Array.from({ length: 6 }, (_, i) => [`old${i}`, "x", "y"]); let everEmpty = false;
  const sheets = async (path, opts) => {
    const range = decodeURIComponent(path.split("/values/")[1].split(/[?:]/)[0] + (path.includes(":clear") ? "" : ""));
    if (opts.method === "PUT") { const start = +decodeURIComponent(path).match(/!A(\d+)/)[1] - 1; JSON.parse(opts.body).values.forEach((r, i) => { grid[start + i] = r; }); }
    else { const from = +decodeURIComponent(path).match(/!A(\d+):Z/)[1] - 1; grid = grid.slice(0, from); }
    if (!grid.some((r) => r && r[0])) everEmpty = true;
  };
  const rng = (a) => encodeURIComponent(a);
  const writeTab = new Function("sheets", "rng", body.replace("async function writeTab", "return async function writeTab"))(sheets, rng);
  await writeTab("holdings", [["h1", "h2"], ["a", "1"], ["b", "2"]]);
  assert.equal(everEmpty, false);
  assert.deepEqual(grid, [["h1", "h2"], ["a", "1"], ["b", "2"]], "exactly the new rows");
  assert.equal(grid.length, 3, "rows 4-6 of the old tab are cleared");
  assert.deepEqual(grid.map((r) => r[0]), ["h1", "a", "b"]);
});

test("writeTab: a tab exactly as long as the new rows (nothing below) is fine, not a failure (Dec 27 night)", async () => {
  let grid = [["a"], ["b"]], cleared = 0;
  const sheets = async (path, opts) => {
    if (opts.method === "PUT") { JSON.parse(opts.body).values.forEach((r, i) => { grid[i] = r; }); return; }
    const from = +decodeURIComponent(path).match(/!A(\d+):Z/)[1];
    if (from > grid.length) throw new Error(`Sheets POST /values/x failed: 400 {"error":{"code":400,"message":"Range (supply!A${from}:Z) exceeds grid limits. Max rows: ${grid.length}, max columns: 26"}}`);
    cleared++; grid = grid.slice(0, from - 1);
  };
  const writeTab = new Function("sheets", "rng", body.replace("async function writeTab", "return async function writeTab"))(sheets, (a) => encodeURIComponent(a));
  await writeTab("supply", [["h"], ["x"]]);
  assert.deepEqual(grid, [["h"], ["x"]]);
  // any other error still stops the run
  const bad = new Function("sheets", "rng", body.replace("async function writeTab", "return async function writeTab"))(async (p, o) => { if (o.method !== "PUT") throw new Error("Sheets POST failed: 500 backend"); }, (a) => a);
  await assert.rejects(() => bad("supply", [["h"]]), /500 backend/);
});
