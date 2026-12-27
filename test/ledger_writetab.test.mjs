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
