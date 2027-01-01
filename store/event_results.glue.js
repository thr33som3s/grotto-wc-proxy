// ── 3v3nt results: one tab per published 3v3nt, rewritten every 5 minutes ──
// Apps Script bound to the "3v3nt results" workbook. Runs as its owner. Reads the private store (3v3nts, entries,
// profiles), the ledger sheet (transfers, ledger runs, snapshots) and the metadata sheets (piece names), and counts
// claims and entries with the server's own rule code (bundled above, generated from api/_lib/events.js).
// Names come from claimed conn3ct profiles; any other wallet shows as the wallet.
// Setup, once: Extensions → Apps Script, paste this file, run installTrigger, approve access.
var STORE_ID = "10hplc8h_AOXz_w9VOxVc9Fg_Tp97Gqg-tNi-dpCzbaQ";
var LEDGER_ID = "1vDH6lXF_xegq8pWzGdDgHJPwnmpmoDXZoMaWj967UtM";
var WALLETS = { "333burn": "0x3d373231a0a60bb6203fd1a91e3f058100c2244d", "3vault": "0xe5a97ce51460114e13b632df211896c663cbae76" };
var TZ = "America/New_York";

function installTrigger() {
  refreshResults();
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === "refreshResults"; });
  if (!has) ScriptApp.newTrigger("refreshResults").timeBased().everyMinutes(5).create();
}

function vals_(id, tab) {
  var ss = SpreadsheetApp.openById(id);
  var sh = tab ? ss.getSheetByName(tab) : ss.getSheets()[0];
  return sh ? sh.getDataRange().getDisplayValues() : null;
}
function when_(iso) { return iso ? Utilities.formatDate(new Date(iso), TZ, "MMM d, h:mm a z") : ""; }

function refreshResults() {
  var eventRows = (vals_(STORE_ID, "events") || [[]]).slice(1).filter(function (r) { return r[0]; });
  var events = eventRows
    .map(function (r) { try { return JSON.parse(r[2]); } catch (e) { return null; } })
    .filter(function (c) { return c && c.status === "published"; })
    .map(function (c) { return cleanEvent(c, 0).config; });   // the server's own cleaning (older saved shapes included)
  if (!events.length) return;
  var commitments = (vals_(STORE_ID, "commitments") || [[]]).slice(1), transferRows = (vals_(LEDGER_ID, "transfers") || [[]]).slice(1);
  var debts = debtsAll_(eventRows, commitments, transferRows);
  var data = {
    consumed: debts.status.consumed,
    profiles: (vals_(STORE_ID, "profiles") || [[]]).slice(1),
    commitments: commitments,
    transfers: transferRows,
    state: (vals_(LEDGER_ID, "state") || [[]]).slice(1),
    snapshot: function (tab) { var v = vals_(LEDGER_ID, tab); return v ? v.slice(1) : null; },
    metadata: function (coll) { var c = COLLECTIONS.filter(function (x) { return x.key === coll; })[0]; return c ? vals_(c.sheet, null) : null; },
  };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  events.forEach(function (cfg) {
    var rows = eventTab_(cfg, data);
    var name = tabName_(cfg);
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clearContents();
    var width = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    var grid = rows.map(function (r) { return r.concat(Array(width - r.length).fill("")); });
    sh.getRange(1, 1, grid.length, width).setNumberFormat("@").setValues(grid);
    sh.setFrozenRows(1);
  });
  debtsTab_(debts, data, ss);
  pendingFlags_(debts.status.blocked);
}

// ── Debts (api/_lib/debts.js, bundled above) ──
function debtsAll_(eventRows, commitments, transferRows) {
  var row = eventRows.filter(function (r) { return String(r[0]) === DEBTS_ID; })[0];
  var cfg = {}; try { cfg = row ? JSON.parse(row[2]) : {}; } catch (e) {}
  var list = (cfg.debts || []).map(function (d) { return cleanDebt(d, d.createdAt).debt; }).filter(function (d) { return d.id; });
  var seen = {}, settlements = {};
  commitments.forEach(function (r) {
    var ph = String(r[0]), w = String(r[1]).toLowerCase();
    list.forEach(function (d) {
      if (d.wallet !== w) return;
      if (ph === seenPhase(d.id) && !seen[d.id]) seen[d.id] = r[2];
      if (ph.indexOf("debtpay:" + d.id + ":") === 0) { var p = {}; try { p = JSON.parse(r[3] || "{}"); } catch (e) {} (settlements[d.id] = settlements[d.id] || []).push({ at: r[2], picks: p.picks || [] }); }
    });
  });
  var transfers = transferRows.map(function (r) { return { key: r[1] + ":" + r[3], from: String(r[4]).toLowerCase(), to: String(r[5]).toLowerCase(), amount: Number(r[6]) || 0, time: r[9], tx: r[10] }; });
  return { list: list, settlements: settlements, status: debtStatus(list, seen, settlements, transfers, Date.now()) };
}
function debtsTab_(debts, d, ss) {
  var sh = ss.getSheetByName("debts");
  if (!debts.list.length && !sh) return;
  sh = sh || ss.insertSheet("debts");
  var prof = {}; d.profiles.forEach(function (r) { try { var u = JSON.parse(r[3]).username; if (u) prof[String(r[0]).toLowerCase()] = u; } catch (e) {} });
  var names = {}, colls = {};
  debts.list.forEach(function (x) { x.items.forEach(function (it) { if (!it.group) colls[it.key.split(":")[0]] = 1; }); });
  Object.keys(colls).forEach(function (coll) { var v = d.metadata(coll); if (!v) return; buildCollection(COLLECTIONS.filter(function (x) { return x.key === coll; })[0], v).forEach(function (t) { names[t.key] = t.name; }); });
  var rows = [["debts: as of " + when_(new Date().toISOString()) + ". blocked collectors' pending mints are flagged 'blocked: debt' in the ledger's pending tab. Updates itself every 5 minutes."], [],
    ["collector", "wallet", "state", "for 3v3nt", "why", "goes to", "owed (received / committed / total)", "still owed", "created", "told", "due", "settlements signed", "window (hours)"]];
  debts.status.debts.slice().sort(function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; }).forEach(function (x) {
    rows.push([prof[x.wallet] || x.wallet, x.wallet, x.state, x.eventName || x.event || "", x.reason, DEBT_WALLETS[x.dest] ? x.dest : (prof[x.dest] || x.destName || x.dest),
      x.items.map(function (it) { return (it.group ? it.label : (names[it.key] || it.key)) + ": " + it.paid + " / " + it.committed + " / " + it.qty; }).join(" | "), x.remaining,
      when_(x.createdAt), when_(x.seenAt), when_(x.dueAt), (debts.settlements[x.id] || []).map(function (s) { return when_(s.at); }).join(" | "), x.windowHours]);
  });
  var width = 13, grid = rows.map(function (r) { return r.concat(Array(width - r.length).fill("")); });
  sh.clearContents(); sh.getRange(1, 1, grid.length, width).setNumberFormat("@").setValues(grid); sh.setFrozenRows(3);
}
// Column I of the ledger's pending tab: "blocked: debt" for every row of a blocked collector (the server withholds those).
function pendingFlags_(blocked) {
  var sh = SpreadsheetApp.openById(LEDGER_ID).getSheetByName("pending"); if (!sh) return;
  var n = sh.getLastRow(); if (n < 1) return;
  // the pending tab may have no column I yet: add it only when someone is blocked; with nobody blocked and no column, nothing to do
  if (sh.getMaxColumns() < 9) { if (!blocked.size) return; sh.insertColumnsAfter(sh.getMaxColumns(), 9 - sh.getMaxColumns()); }
  var wallets = sh.getRange(1, 3, n, 1).getDisplayValues(), cur = sh.getRange(1, 9, n, 1).getDisplayValues();
  var next = wallets.map(function (r, i) { return [i === 0 ? "blocked" : blocked.has(String(r[0]).trim().toLowerCase()) ? "blocked: debt" : ""]; });
  if (next.some(function (r, i) { return r[0] !== cur[i][0]; })) sh.getRange(1, 9, n, 1).setValues(next);
}
function tabName_(cfg) { return (String(cfg.name || cfg.id).replace(/[\[\]:*?\/\\]/g, " ").trim() + " (" + cfg.id + ")").slice(0, 100); }

// One 3v3nt's tab: who entered and what they earned, the detail behind it, and the snapshot (holder 3v3nts).
function eventTab_(cfg, d) {
  var lc = function (w) { return String(w || "").trim().toLowerCase(); };
  var prof = {};
  d.profiles.forEach(function (r) { try { var u = JSON.parse(r[3]).username; if (u) prof[lc(r[0])] = u; } catch (e) {} });
  var who = function (w) { return prof[w] || w; };
  var names = {};
  eventCollections(cfg).forEach(function (coll) {
    var v = d.metadata(coll); if (!v) return;
    buildCollection(COLLECTIONS.filter(function (x) { return x.key === coll; })[0], v).forEach(function (t) { names[t.key] = t.name; });
  });
  var nm = function (k) { return names[k] || k; };
  var lastRun = d.state.map(function (r) { return r[3]; }).filter(Boolean).sort().pop() || "";
  var opens = Date.parse(cfg.window.opens), closes = Date.parse(cfg.window.closes);
  var byDest = {}; Object.keys(WALLETS).forEach(function (n) { byDest[WALLETS[n]] = n; });
  var transfers = transfersLessDebts(d.transfers.map(function (r) { return { key: r[1] + ":" + r[3], from: lc(r[4]), to: lc(r[5]), amount: Number(r[6]) || 0, time: r[9], tx: r[10] }; }), d.consumed || [])
    .filter(function (t) { var at = Date.parse(t.time); return byDest[t.to] && at >= opens && at <= closes; });
  var phase = "event:" + cfg.id;
  var entries = d.commitments.filter(function (r) { return r[0] === phase; })
    .map(function (r) { return { w: lc(r[1]), at: r[2], p: cleanPayload(JSON.parse(r[3] || "{}")) }; })
    .sort(function (a, b) { return a.at < b.at ? -1 : 1; });

  var out = [[cfg.name + ": results as of the ledger run " + when_(lastRun) + ". Open " + when_(cfg.window.opens) + " until " + when_(cfg.window.closes)
    + ". Profile names from claimed conn3ct profiles; wallets without one show as the wallet. Updates itself every 5 minutes."], []];
  out.push(["by collector"]);
  var payOn = !!(cfg.pay && cfg.pay.enabled), cur = payOn ? cfg.pay.currency : "";
  out.push(["profile", "wallet", "entered", "claims", "entries on the wheel", "claims still pending", "entries still pending", "sends committed", "sends arrived"]
    .concat(payOn ? ["editions committed to pay", "amount to pay (" + cur + ")"] : []));
  var detail = [["detail"], ["profile", "wallet", "role", "tokens", "put in", "rule", "earns once everything arrives", "of", "arrived (burn / vault)", "transactions"].concat(payOn ? ["amount to pay (" + cur + ")"] : [])];
  var tot = [0, 0, 0, 0, 0, 0, 0];
  entries.forEach(function (e) {
    var items = moves(e.p), sent = {};
    items.forEach(function (it) { var k = it.key + ">" + it.dest; sent[k] = sent[k] || { sent: 0, txs: [] }; });
    transfers.forEach(function (t) { var k = t.key + ">" + byDest[t.to]; if (sent[k] && t.from === e.w) { sent[k].sent += t.amount; if (sent[k].txs.indexOf(t.tx) < 0) sent[k].txs.push(t.tx); } });
    var pc = hasPriorUse(cfg) ? personalize(cfg, new Set(e.p.priorUsed || []), e.p.priorEntered !== false) : cfg;   // night 7: this collector's own ratios
    var c = confirmedClaims(pc, e.p, sent);
    var committed = items.reduce(function (a, it) { return a + it.qty; }, 0);
    var arrived = Object.keys(c.arrived).reduce(function (a, k) { return a + c.arrived[k]; }, 0);
    out.push([who(e.w), e.w, when_(e.at), c.claims, c.entries, c.pending, c.pendingEntries, committed, arrived]
      .concat(payOn ? [e.p.pay || 0, e.p.pay ? payTotal(cfg.pay.cost, e.p.pay) : "0"] : []));
    tot = [tot[0] + c.claims, tot[1] + c.entries, tot[2] + c.pending, tot[3] + c.pendingEntries, tot[4] + committed, tot[5] + arrived, tot[6] + (e.p.pay || 0)];
    outcome(pc, e.p).lines.forEach(function (l) {
      var dest = l.role === "burn" || l.role === "reset" ? "333burn" : l.role === "vault" ? "3vault" : null;
      var arr = dest ? l.keys.reduce(function (a, k) { return a + (c.arrived[k + ">" + dest] || 0); }, 0) : "";
      var txs = dest ? l.keys.map(function (k) { return (sent[k + ">" + dest] || { txs: [] }).txs.join(" "); }).filter(Boolean).join(" ") : "";
      detail.push([who(e.w), e.w, { hold: "holder", burn: "burn", vault: "vault", cite: "cite", pay: "pay", reset: "reset burn" }[l.role],
        l.role === "pay" ? "editions committed to pay" : (l.label ? l.label + ": " : "") + l.keys.map(nm).join(" | "), l.role === "cite" ? l.keys.length : l.in, l.rule, l.out, l.unit, arr, txs]
        .concat(payOn ? [l.role === "pay" ? l.amount : ""] : []));
    });
  });
  out.push(["TOTAL", entries.length + " entries", "", tot[0], tot[1], tot[2], tot[3], tot[4], tot[5]]
    .concat(payOn ? [tot[6], payTotal(cfg.pay.cost, tot[6])] : []));
  out.push([]);
  out = out.concat(detail);

  // Snapshot: who held the holder pieces at the snapshot, and how much of it they claimed with.
  if (usesSnapshot(cfg)) {
    out.push([]);
    var snap = d.snapshot(cfg.snapshot.tab);
    if (!snap) out.push(["snapshot: not taken yet (it's taken 10 minutes before the 3v3nt opens, " + when_(cfg.snapshot.at) + ")"]);
    else {
      var pool = {}; roleKeys(cfg, "hold").forEach(function (k) { pool[k] = 1; });
      var held = {};
      snap.forEach(function (r) { var k = r[0] + ":" + r[1], n = Number(r[3]) || 0; if (pool[k] && n > 0) { var w = lc(r[2]); (held[w] = held[w] || {})[k] = n; } });
      var claimed = {}; entries.forEach(function (e) { claimed[e.w] = {}; e.p.hold.forEach(function (x) { claimed[e.w][x.key] = x.qty; }); });
      out.push(["snapshot: holder pieces held as of " + when_(cfg.snapshot.at) + " (ledger tab " + cfg.snapshot.tab + ")"]);
      out.push(["profile", "wallet", "pieces held", "editions held", "claimed with", "entered"]);
      Object.keys(held).sort(function (a, b) { return who(a).toLowerCase() < who(b).toLowerCase() ? -1 : 1; }).forEach(function (w) {
        var h = held[w], cl = claimed[w] || {};
        out.push([who(w), w, Object.keys(h).map(function (k) { return nm(k) + (h[k] > 1 ? " ×" + h[k] : ""); }).join(" | "),
          Object.keys(h).reduce(function (a, k) { return a + h[k]; }, 0),
          Object.keys(cl).map(function (k) { return nm(k) + " ×" + cl[k]; }).join(" | "), claimed[w] ? "yes" : "no"]);
      });
    }
  }
  return out;
}
