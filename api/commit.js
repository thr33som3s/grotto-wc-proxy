// GET  /api/commit?phase=candidacy                          -> window times and state; with a session, your entry if any,
//                                                               and which of its candidates have been burned to 333burn
// POST /api/commit { phase, entries }                        -> checks the entry and returns the exact message to sign
// POST /api/commit { phase, entries, issuedAt, signature }   -> stores the entry, final, once per wallet per phase
// Entries for candidacy: [{ race: "KY", candidate: "univ3rs3:10001" }, ...]
// Demographics: { demographics: [{ kind: free|added|straddle, card?, team?, color, tiers, races }], inserts: [{ key, qty }] }
import { store } from "./_lib/store.js";
import { readHoldings, readTransfers, readUsResults, readSnapshot, readSnapshotRequests, readPending } from "./_lib/ledger.js";
import { F13, F13_HOLD, F13_BURN, f13Collections, f13Window, snapshotHolds, checkF13, f13Claims, f13Confirmed, f13Message } from "./_lib/f13.js";
import { tally } from "./_lib/tally.js";
import { payTotal } from "./_lib/events.js";
import { splitPending, DEST, excludedFor } from "./_lib/events.js";
import { DESTINATIONS } from "./_lib/l3ction.js";
import { judgeReady, judgeGuess } from "./_lib/judge.js";
import { DEBTS_ID, DEBT_WALLETS, seenPhase, payPhase, cleanDebt, debtStatus, transfersLessDebts, settlementPlan, checkPicks, settleMessage } from "./_lib/debts.js";
import { hasPriorUse, personalize } from "./_lib/events.js";
import { cleanEvent, usesSnapshot, hasHolderRules, holderCounts, holderFor, answerCorrect, roleKeys, eventCollections, eventWindow, heldIn, heldCounts, ruleBuckets, ruleText, cleanPayload, checkEntry, entryClaims, moves, confirmedClaims, entryMessage, resetPlan, burnClaims, resetCap } from "./_lib/events.js";
import { cors, body, walletFromReq, signerOf } from "./_lib/session.js";
import { windowState, storedPhase, RACES, RACE_CODES, candidatePool, candidacyMessage, TEST_MODE, candidacyBurns,
  univ3rs3Tokens, collectionTokens, checkDemographics, demographicsMessage, demographicsItems, sentTo, confirmSpan, PHASES, candidateRaces, shortName,
  candidacyIndex, demographicsIndex, demographicsReveal, DEMOGRAPHICS_REVEALED, tallyInput, mapResults, RESULTS_REVEALED, votingToken, checkVotes, votingMessage, votingItems, votingIndex } from "./_lib/l3ction.js";

const SIGN_MAX_AGE_MS = 10 * 60 * 1000;

export default async function handler(req, res) {
  cors(res);
  if (req.method === "OPTIONS") return res.status(204).end();
  const KEY = process.env.GOOGLE_API_KEY;
  const wallet = walletFromReq(req);
  const phase = String((req.method === "GET" ? req.query.phase : body(req).phase) || "");
  if (req.method === "GET" && phase === "map") return map(res, KEY, wallet);
  if (phase === "debts") { try { return await debtsPhase(req, res, wallet, KEY); } catch (e) { return res.status(502).json({ error: e.message }); } }
  if (phase === "events" || phase === "build3r" || phase === "event" || phase === "owed") { try { return await events(req, res, phase, wallet, KEY); } catch (e) { return res.status(502).json({ error: e.message }); } }
  if (phase === "f13") { try { return await f13(req, res, wallet, KEY); } catch (e) { return res.status(502).json({ error: e.message }); } }
  const win = windowState(phase, Date.now(), wallet);
  if (!win) return res.status(400).json({ error: "unknown phase" });
  try {
    if (req.method === "GET") {
      const mine = wallet ? (await store("get_commitment", { phase: storedPhase(phase), wallet })).commitment : null;
      // Burn confirmations: which committed candidates the ledger has seen arrive at 333burn.
      const burns = mine && phase === "candidacy" ? candidacyBurns(mine, wallet, await readTransfers(KEY), win) : null;
      // Demographics: how much of each committed piece has reached its destination ("key>dest" -> qty sent).
      let sent = null;
      if (mine && phase === "demographics") {
        const [from, to] = confirmSpan(mine, win);
        sent = Object.fromEntries(Object.entries(sentTo(demographicsItems(mine.payload), wallet, await readTransfers(KEY), from, to)).map(([k, v]) => [k, v.sent]));
      }
      let ballots = null;
      if (phase === "voting") {
        ballots = await votingBallots(KEY);
        if (mine) {
          const [from, to] = confirmSpan(mine, win);
          sent = Object.fromEntries(Object.entries(sentTo(votingItems(mine.payload), wallet, await readTransfers(KEY), from, to)).map(([k, v]) => [k, v.sent]));
        }
      }
      return res.status(200).json({ phase, window: win, races: RACES, entry: mine, burns, sent, ballots });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
    if (!wallet) return res.status(401).json({ error: "sign in first" });
    if (!["candidacy", "demographics", "voting"].includes(phase)) return res.status(400).json({ error: `${phase} submissions open later` });
    if (!win.commitOpen) return res.status(403).json({ error: `the ${phase} window is not open` });

    const { profile } = await store("get_profile", { wallet });
    if (!profile) return res.status(403).json({ error: "create a profile first" });
    const existing = (await store("get_commitment", { phase: storedPhase(phase), wallet })).commitment;
    if (existing) return res.status(409).json({ error: `you already submitted your ${phase} entry; it is final`, entry: existing });

    const b = body(req);
    if (phase === "demographics") return demographics(req, res, b, wallet, KEY, profile.username);
    if (phase === "voting") return voting(req, res, b, wallet, KEY, profile.username);
    const entries = Array.isArray(b.entries) ? b.entries.map((e) => ({ race: String(e.race || "").toUpperCase(), candidate: String(e.candidate || "") })) : [];
    const [pool, holdings] = await Promise.all([candidatePool(KEY), readHoldings(KEY)]);
    const problems = checkCandidacy(entries, wallet, pool, holdings, { skipHolding: TEST_MODE });
    if (problems.length) return res.status(422).json({ error: problems[0], problems });
    const names = Object.fromEntries(entries.map((e) => [e.candidate, pool.get(e.candidate).name]));

    if (!b.signature) { // step 1: return the exact text to sign
      const issuedAt = new Date().toISOString();
      return res.status(200).json({ issuedAt, message: candidacyMessage(wallet, entries, names, issuedAt) });
    }
    const age = Date.now() - Date.parse(b.issuedAt);
    if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
    const message = candidacyMessage(wallet, entries, names, b.issuedAt);
    if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet" });
    const r = await store("put_commitment", { phase: storedPhase(phase), wallet, username: profile.username, payload: { entries }, signature: b.signature, message,
      index: TEST_MODE ? null : candidacyIndex(entries, Object.fromEntries([...pool].map(([k, t]) => [k, t.name])), wallet, profile.username) });
    if (r.ok === false) return res.status(409).json({ error: r.error === "already submitted" ? "you already submitted your candidacy entry; it is final" : r.error });
    res.status(201).json({ ok: true, submitted_at: r.submitted_at, entries });
  } catch (e) { res.status(502).json({ error: e.message }); }
}

// GET /api/commit?phase=map: public data for the 3l3ction map page. Races, the schedule, the US calls,
// the number of confirmed candidates (once candidacy confirmations close), and every race with a candidate
// and who the candidates are (once demographics entries close). Who ran them stays private until results.
// thr33s's own wallet, signed in on conn3ct, previews the reveal early. Never cached.
const ARTIST_WALLET = "0xfe917312344b4ed3283c5e142868cd3eaa782933";
async function map(res, KEY, wallet) {
  const preview = wallet === ARTIST_WALLET;
  // Usernames go only to a signed-in collector; everyone else sees the last 4 characters of each wallet.
  // A signed-in view is never cached, so it can't reach anyone else.
  const signedIn = !!wallet;
  res.setHeader("Cache-Control", signedIn ? "private, no-store" : "s-maxage=60, stale-while-revalidate=120");
  const now = Date.now();
  const out = { races: RACES, schedule: PHASES, us: await readUsResults(KEY), candidateCount: null, ballots: null, preview, generatedAt: new Date().toISOString() };
  if (preview || now > Date.parse(PHASES.candidacy.confirmCloses)) {
    const [{ commitments = [] }, transfers, univ] = await Promise.all([store("list_commitments", { phase: "candidacy" }), readTransfers(KEY), univ3rs3Tokens(KEY)]);
    const names = Object.fromEntries(univ.map((t) => [t.key, shortName(t.name)]));
    const images = Object.fromEntries(univ.map((t) => [t.key, t.image || ""]));
    const cr = candidateRaces(commitments, transfers, names, images);
    out.candidateCount = cr.total;
    if (preview || now > Date.parse(PHASES.demographics.commitCloses)) out.ballots = cr.races;
    // Demographics: hidden until thr33s says; his preview counts chris trueman as confirmed (Nov 2).
    if (preview || DEMOGRAPHICS_REVEALED) {
      const [{ commitments: demos = [] }, bulk, { profiles = [] }] = await Promise.all([store("list_commitments", { phase: storedPhase("demographics") }), collectionTokens(KEY, "bulk").catch(() => []), store("list_profiles", {})]);
      // The store's entry list carries no usernames; attach each collector's from their profile.
      const userOf = new Map(profiles.map((p) => [String(p.wallet).toLowerCase(), p.username]));
      const short = (w) => "…" + String(w).toLowerCase().slice(-4);
      const named = (list) => list.map((e) => ({ ...e, username: signedIn ? (userOf.get(String(e.wallet).toLowerCase()) || short(e.wallet)) : short(e.wallet) }));
      demos.splice(0, demos.length, ...named(demos));
      commitments.splice(0, commitments.length, ...named(commitments));
      const tokens = new Map([...univ, ...bulk].map((t) => [t.key, t]));
      const assume = preview && !DEMOGRAPHICS_REVEALED ? new Set(["0x35cd6404a0ae7d84bf7dabc3681af9aadca10457"]) : new Set();
      const rv = demographicsReveal(demos, transfers, tokens, now, assume);
      out.demographics = rv.races;
      if (preview) out.demographicsStatus = rv.status;
      // Results: thr33s's preview only (preliminary: pending voting entries counted), until he says.
      if (preview || RESULTS_REVEALED) {
        const votes = named((await store("list_commitments", { phase: storedPhase("voting") })).commitments || []);
        const colls = [...new Set(votes.flatMap((e) => (e.payload?.votes || []).map((v) => String(v.token).split(":")[0])))].filter((c) => c !== "univ3rs3" && c !== "bulk");
        const extra = (await Promise.all(colls.map((c) => collectionTokens(KEY, c).catch(() => [])))).flat();
        const all = new Map([...tokens, ...extra.map((t) => [t.key, t])]);
        const usCalls = Object.fromEntries(Object.entries(out.us || {}).filter(([, u]) => u.called).map(([r, u]) => [r, u.color]));
        const { input, status } = tallyInput({ candidacy: commitments, demographics: demos, voting: votes }, transfers, all, usCalls, now, preview && !RESULTS_REVEALED);
        const t = tally(input);
        out.results = mapResults(t, input, all);
        out.grotto = Object.fromEntries(Object.entries(out.results).map(([r, x]) => [r, { color: x.color }]));
        if (preview) { out.votingStatus = status.voting; out.tallyErrors = t.errors; out.prize = t.prize; out.rulings = t.rulings; }
      }
    }
  }
  return res.status(200).json(out);
}

// Every race with a confirmed candidate, and its candidates (the voting ballot; public since demographics closed).
async function votingBallots(KEY) {
  const [{ commitments = [] }, transfers, univ] = await Promise.all([store("list_commitments", { phase: storedPhase("candidacy") }), readTransfers(KEY), univ3rs3Tokens(KEY)]);
  const names = Object.fromEntries(univ.map((t) => [t.key, shortName(t.name)]));
  const images = Object.fromEntries(univ.map((t) => [t.key, t.image || ""]));
  return candidateRaces(commitments, transfers, names, images).races;
}

// Voting entry (rules §6): check, return the text to sign, then store once signed.
async function voting(req, res, b, wallet, KEY, username) {
  const payload = { votes: (Array.isArray(b.votes) ? b.votes : []).map((v) => ({
    race: String(v.race || "").toUpperCase(), token: String(v.token || ""),
    declared: v.declared ? String(v.declared) : undefined, candidate: v.candidate ? String(v.candidate) : undefined })) };
  const colls = [...new Set(payload.votes.map((v) => v.token.split(":")[0]))];
  const [lists, holdings, ballots, demo] = await Promise.all([
    Promise.all(colls.map((c) => collectionTokens(KEY, c).catch(() => []))), readHoldings(KEY), votingBallots(KEY),
    store("get_commitment", { phase: storedPhase("demographics"), wallet })]);
  const tokens = new Map(lists.flat().map((t) => [t.key, t]));
  for (const v of payload.votes) { const vt = votingToken(tokens.get(v.token)); if (vt && vt.color !== "purple") delete v.declared;
    const bl = ballots[v.race]; if (bl && bl.candidates.length === 1) v.candidate = bl.candidates[0]; }
  const held = TEST_MODE ? { get: () => Infinity } : new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const freeCard = demo?.commitment?.payload?.demographics?.find((d) => d.kind === "free")?.card || null;
  const problems = checkVotes(payload, tokens, held, ballots, freeCard);
  if (problems.length) return res.status(422).json({ error: problems[0], problems });
  if (!b.signature) {
    const issuedAt = new Date().toISOString();
    return res.status(200).json({ issuedAt, message: votingMessage(wallet, payload, tokens, issuedAt) });
  }
  const age = Date.now() - Date.parse(b.issuedAt);
  if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
  const message = votingMessage(wallet, payload, tokens, b.issuedAt);
  if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet" });
  const r = await store("put_commitment", { phase: storedPhase("voting"), wallet, username, payload, signature: b.signature, message,
    index: TEST_MODE ? null : votingIndex(payload, tokens, wallet, username) });
  if (r.ok === false) return res.status(409).json({ error: r.error === "already submitted" ? "you already submitted your voting entry; it is final" : r.error });
  return res.status(201).json({ ok: true, submitted_at: r.submitted_at, payload });
}

// Demographics entry (rules §3): check, return the text to sign, then store once signed.
async function demographics(req, res, b, wallet, KEY, username) {
  const clean = (d) => ({ kind: String(d.kind || ""), card: d.card ? String(d.card) : undefined, team: d.team ? String(d.team) : undefined,
    color: String(d.color || ""), tiers: Number(d.tiers), races: Array.isArray(d.races) ? d.races.map((r) => String(r).toUpperCase()) : [] });
  const payload = {
    demographics: (Array.isArray(b.demographics) ? b.demographics : []).map(clean),
    inserts: (Array.isArray(b.inserts) ? b.inserts : []).filter((i) => Number(i.qty) > 0).map((i) => ({ key: String(i.key), qty: Number(i.qty) })),
  };
  const [univ, bulk, holdings] = await Promise.all([univ3rs3Tokens(KEY), collectionTokens(KEY, "bulk").catch(() => []), readHoldings(KEY)]);
  const tokens = new Map(univ.map((t) => [t.key, t]));
  const bulkNames = new Map(bulk.map((t) => [t.key, t.name]));
  const held = TEST_MODE ? { get: () => Infinity } : new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const { problems } = checkDemographics(payload, tokens, held);
  if (problems.length) return res.status(422).json({ error: problems[0], problems });
  const keys = [...payload.demographics.map((d) => d.card).filter(Boolean), ...payload.inserts.map((i) => i.key)];
  const names = Object.fromEntries(keys.map((k) => [k, tokens.get(k)?.name || bulkNames.get(k) || k]));
  if (!b.signature) {
    const issuedAt = new Date().toISOString();
    return res.status(200).json({ issuedAt, message: demographicsMessage(wallet, payload, names, issuedAt) });
  }
  const age = Date.now() - Date.parse(b.issuedAt);
  if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
  const message = demographicsMessage(wallet, payload, names, b.issuedAt);
  if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet" });
  const r = await store("put_commitment", { phase: storedPhase("demographics"), wallet, username, payload, signature: b.signature, message,
    index: TEST_MODE ? null : demographicsIndex(payload, names, wallet, username) });
  if (r.ok === false) return res.status(409).json({ error: r.error === "already submitted" ? "you already submitted your demographics entry; it is final" : r.error });
  return res.status(201).json({ ok: true, submitted_at: r.submitted_at, payload });
}

// Rules §4.1: burn a 2024 candidate you hold to run it in one race; each candidate once; one per race.
// In rehearsal mode (preview deployments only) the holding check is skipped, so any wallet can
// rehearse with any candidate. Entries are filed under "candidacy-test" and never count.
export function checkCandidacy(entries, wallet, pool, holdings, { skipHolding = false } = {}) {
  const out = [];
  if (!entries.length) out.push("choose at least one candidate");
  const held = new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const races = new Set(), cands = new Set();
  for (const e of entries) {
    if (!RACE_CODES.has(e.race)) out.push(`unknown race ${e.race}`);
    if (!pool.has(e.candidate)) out.push(`${e.candidate} is not a 2024 candidate card`);
    else if (!skipHolding && !(held.get(e.candidate) > 0)) out.push(`your wallet doesn't hold ${pool.get(e.candidate).name}`);
    if (races.has(e.race)) out.push(`only one candidate per race (${e.race})`);
    if (cands.has(e.candidate)) out.push(`each candidate can run once (${pool.get(e.candidate)?.name || e.candidate})`);
    races.add(e.race); cands.add(e.candidate);
  }
  return out;
}

// ── Friday the 13th 3v3nt (api/_lib/f13.js) ──────────────────────
// GET: the qualifying tokens (names, images), the window, and for a signed-in collector: what they held at the
// snapshot, their burnable balances now, their entry, and how much of each committed burn has reached 333burn.
// POST: { phase: "f13", holds: [key], burns: [{ key, qty }] } -> text to sign; with issuedAt + signature -> stored, final.
async function f13(req, res, wallet, KEY) {
  const win = f13Window(Date.now(), TEST_MODE);
  const stored = storedPhase("f13");
  const lists = await Promise.all(f13Collections().map((c) => collectionTokens(KEY, c).catch(() => [])));
  const all = new Map(lists.flat().map((t) => [t.key, t]));
  const card = (k) => { const t = all.get(k); return { key: k, name: t ? t.name : k, image: t ? t.image || "" : "" }; };
  if (req.method === "GET") {
    res.setHeader("Cache-Control", "private, no-store");
    const out = { phase: "f13", window: win, hold: F13_HOLD.map(card), burn: F13_BURN.map(card) };
    if (wallet) {
      const [snap, holdings, mine] = await Promise.all([readSnapshot(F13.snapshotTab, KEY), readHoldings(KEY), store("get_commitment", { phase: stored, wallet })]);
      out.snapshotHolds = snapshotHolds(snap, wallet);
      out.burnable = Object.fromEntries(holdings.filter((h) => h.wallet === wallet && F13_BURN.includes(h.key) && h.balance > 0).map((h) => [h.key, h.balance]));
      out.entry = mine.commitment || null;
      if (out.entry) {
        const items = (out.entry.payload.burns || []).map((b) => ({ key: b.key, dest: "333burn", qty: Number(b.qty) }));
        const from = TEST_MODE ? Date.parse(out.entry.submitted_at) : Date.parse(F13.opens);
        const sent = sentTo(items, wallet, await readTransfers(KEY), from, TEST_MODE ? Infinity : Date.parse(F13.closes));
        out.sent = Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, v.sent]));
        out.confirmed = f13Confirmed(out.entry.payload, sent);
      }
    }
    return res.status(200).json(out);
  }
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  if (!wallet) return res.status(401).json({ error: "sign in first" });
  if (!win.open) return res.status(403).json({ error: "the friday the 13th 3v3nt is not open" });
  const { profile } = await store("get_profile", { wallet });
  if (!profile) return res.status(403).json({ error: "create a profile first" });
  const existing = (await store("get_commitment", { phase: stored, wallet })).commitment;
  if (existing) return res.status(409).json({ error: "you already submitted your entry; it is final", entry: existing });
  const b = body(req);
  const payload = {
    holds: (Array.isArray(b.holds) ? b.holds : []).map(String),
    burns: (Array.isArray(b.burns) ? b.burns : []).filter((x) => Number(x.qty) > 0).map((x) => ({ key: String(x.key), qty: Number(x.qty) })),
  };
  const [snap, holdings] = await Promise.all([readSnapshot(F13.snapshotTab, KEY), readHoldings(KEY)]);
  const snapHeld = TEST_MODE ? new Set(F13_HOLD) : new Set(snapshotHolds(snap, wallet));
  const live = TEST_MODE ? { get: () => 999 } : new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const problems = checkF13(payload, snapHeld, live);
  if (problems.length) return res.status(422).json({ error: problems[0], problems });
  const names = Object.fromEntries([...payload.holds, ...payload.burns.map((x) => x.key)].map((k) => [k, card(k).name]));
  if (!b.signature) {
    const issuedAt = new Date().toISOString();
    return res.status(200).json({ issuedAt, message: f13Message(wallet, payload, names, issuedAt), claims: f13Claims(payload) });
  }
  const age = Date.now() - Date.parse(b.issuedAt);
  if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
  const message = f13Message(wallet, payload, names, b.issuedAt);
  if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet" });
  const r = await store("put_commitment", { phase: stored, wallet, username: profile.username, payload, signature: b.signature, message, index: null });
  if (r.ok === false) return res.status(409).json({ error: r.error === "already submitted" ? "you already submitted your entry; it is final" : r.error });
  return res.status(201).json({ ok: true, submitted_at: r.submitted_at, payload });
}

// ── 3v3nts built in build3r (api/_lib/events.js) ─────────────────
// GET  ?phase=events                 -> published 3v3nts { id, name, window } (thr33s: every 3v3nt, drafts too, with configs)
// GET  ?phase=build3r&id=            -> one config (thr33s only)
// POST { phase: "build3r", config }  -> saves a draft or publishes (thr33s only)
// GET  ?phase=event&id=              -> the 3v3nt for players: config, token names and images, window; signed in: holdings, entry, arrivals
// POST { phase: "event", id, hold, burn, vault, cite } -> text to sign; with issuedAt + signature -> stored, final
const parseEvent = (row) => { try { return typeof row.config === "string" ? JSON.parse(row.config) : row.config; } catch { return null; } };
async function loadEvent(id) { const r = await store("get_event", { id }); return r.event ? parseEvent(r.event) : null; }
async function events(req, res, phase, wallet, KEY) {
  const isArtist = wallet === ARTIST_WALLET;
  res.setHeader("Cache-Control", "private, no-store");
  if (phase === "events") {
    const { events: rows = [] } = await store("list_events", {});
    const list = rows.map(parseEvent).filter((c) => c && c.id !== DEBTS_ID);
    if (isArtist && req.query.all) { const snaps = await readSnapshotRequests(KEY); return res.status(200).json({ events: list.map((c) => ({ ...c, snapshotStatus: snaps.get(c.snapshot?.tab) || null })) }); }
    // The page only shows a 3v3nt once it has opened (the reveal is part of the project; thr33s, Dec 26): an unopened
    // one isn't listed, so conn3ct draws no button for it. Its details stay readable by id for the hyper curious.
    // Closed ones stay listed, for the past-3v3nts menu.
    return res.status(200).json({ events: list.filter((c) => c.status === "published").map((c) => ({ id: c.id, name: c.name, teaser: !!c.teaser && (!c.teaserFrom || Date.now() >= Date.parse(c.teaserFrom)), window: eventWindow(c, Date.now(), TEST_MODE) }))
      .filter((c) => c.window.open || c.window.closed || c.teaser).map(({ teaser, ...c }) => c) });
  }
  // Committed burns/vaults of pending editions, across every published 3v3nt, still to be sent: "you have committed
  // burns which will be finalized now" once those editions are minted to the collector.
  if (phase === "owed") {
    if (!wallet) return res.status(401).json({ error: "sign in first" });
    return res.status(200).json({ owed: await owedSends(wallet, KEY) });
  }
  if (phase === "build3r") {
    if (!isArtist) return res.status(403).json({ error: "build3r is for thr33s" });
    if (req.method === "GET") { const c = await loadEvent(String(req.query.id || "")); return c ? res.status(200).json({ config: c, snapshot: (await readSnapshotRequests(KEY)).get(c.snapshot.tab) || null }) : res.status(404).json({ error: "no such 3v3nt" }); }
    if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
    const { config, problems } = cleanEvent(body(req).config);
    if (config.id === DEBTS_ID) problems.unshift(`"${DEBTS_ID}" is reserved: pick another id`);
    if (problems.length) return res.status(422).json({ error: problems[0], problems, config });
    const r = await store("put_event", { id: config.id, status: config.status, config: JSON.stringify(config), by: wallet });
    if (r.ok === false) return res.status(409).json({ error: r.error });
    return res.status(200).json({ ok: true, config, updated_at: r.updated_at });
  }
  // phase === "event": the player side
  const id = String((req.method === "GET" ? req.query.id : body(req).id) || "");
  let cfg = id === DEBTS_ID ? null : await loadEvent(id);
  if (!cfg || (cfg.status !== "published" && !isArtist && !TEST_MODE)) return res.status(404).json({ error: "no such 3v3nt" });
  // prior-use rules (night 7): this collector's own ratios, from what they burned in the earlier night
  if (wallet && hasPriorUse(cfg)) cfg = await personalCfg(cfg, wallet);
  const win = eventWindow(cfg, Date.now(), TEST_MODE);
  const stored = storedPhase(`event:${cfg.id}`);
  // The riddle: ONE guess per wallet (thr33s, Dec 29). The first guess is stored under its own phase, atomically (the store
  // refuses a second row for the same phase and wallet); every check and every entry reads that guess, never a new one.
  const riddlePhase = storedPhase(`riddle:${cfg.id}`);
  const riddleOf = async (w) => { const c = (await store("get_commitment", { phase: riddlePhase, wallet: w })).commitment; return c ? { answer: String(c.payload.answer || ""), ok: c.payload.ok === true } : null; };
  const guessOnce = async (w, username, text) => {
    const had = await riddleOf(w); if (had) return had;
    const answer = String(text).trim().slice(0, 300);
    // the model judges when it can (judge.js); a failed check throws, and nothing is stored
    const ok = cfg.question.intent && judgeReady() ? await judgeGuess(cfg.question.text, cfg.question.intent, answer) : answerCorrect(cfg, answer);
    const g = { answer, ok };
    const r = await store("put_commitment", { phase: riddlePhase, wallet: w, username, payload: g, signature: "", message: "riddle guess", index: null });
    // never hand back a verdict that isn't stored (an unstored guess isn't locked): an earlier guess wins a race; anything else throws
    if (r && r.ok === true) return g;
    const had2 = await riddleOf(w); if (had2) return had2;
    throw new Error(`riddle guess not stored: ${JSON.stringify(r).slice(0, 120)}`);
  };
  const lists = await Promise.all(eventCollections(cfg).map((c) => collectionTokens(KEY, c).catch(() => [])));
  const all = new Map(lists.flat().map((t) => [t.key, t]));
  const card = (k) => { const t = all.get(k); return { key: k, name: t ? t.name : k, image: t ? t.image || "" : "" }; };
  // Snapshot holders: until the ledger job has taken the snapshot, nobody can claim by holding. A rehearsal (preview)
  // doesn't wait: until a real snapshot exists, it counts holder pieces from current holdings.
  const snapTaken = (usesSnapshot(cfg) || hasHolderRules(cfg)) && ((await readSnapshotRequests(KEY)).get(cfg.snapshot.tab) || {}).status === "taken";
  const snapReady = !usesSnapshot(cfg) || snapTaken || TEST_MODE;
  win.snapshotReady = snapReady;
  // Pending editions count as held (snapshots already include them; live holdings get them added here).
  const withPending = async () => { const [h, p] = await Promise.all([readHoldings(KEY), readPending(KEY)]);
    return [...h, ...p.filter((x) => x.remaining > 0).map((x) => ({ key: x.key, coll: x.coll, id: x.id, wallet: x.wallet, balance: x.remaining }))]; };
  const holdRows = async () => (!usesSnapshot(cfg) || (TEST_MODE && !snapTaken)) ? withPending() : snapTaken ? readSnapshot(cfg.snapshot.tab, KEY) : [];
  // Holder ratios always count at the snapshot (thr33s, Dec 27). Until it's taken: null (unknown). A rehearsal counts
  // current holdings until a real snapshot exists.
  const holderOf = async (w) => !hasHolderRules(cfg) ? {} : snapTaken ? holderCounts(cfg, await readSnapshot(cfg.snapshot.tab, KEY), w) : TEST_MODE ? holderCounts(cfg, await withPending(), w) : null;
  // Pieces this collector committed in the 3v3nts this one excludes from (looked up live, per collector).
  const priorOf = async (w) => {
    const prior = {};
    for (const x of cfg.exclude || []) { const c = (await store("get_commitment", { phase: storedPhase(`event:${x.from}`), wallet: w })).commitment; if (c) prior[x.from] = c.payload; }
    return prior;
  };
  const excludedOf = async (w, prior = null, resetFrom = null) => ((cfg.exclude || []).length ? excludedFor(cfg, prior || await priorOf(w), resetFrom) : null);
  // The 3v3nts this one's resets give back (their own rules say what a collector's burn claims there were).
  const priorCfgsOf = async () => Object.fromEntries((await Promise.all((cfg.resets || []).map(async (r) => [r.from, await loadEvent(r.from)]))).filter(([, c]) => c));
  // Debts: this collector's, once per request. A blocked collector's pending editions can't be committed.
  let dnMemo = null; const myDebts = (w) => (dnMemo = dnMemo || debtsNow(KEY, w));
  const holdings0 = () => readHoldings(KEY);
  const pendingOf = async (w) => ((await myDebts(w)).status.blocked.has(w) ? new Map() : new Map((await readPending(KEY)).filter((x) => x.wallet === w && x.remaining > 0).map((x) => [x.key, x.remaining])));
  // Pay: editions committed so far by everyone (for the first-come, first-served total).
  const payTaken = async () => ((await store("list_commitments", { phase: stored })).commitments || []).reduce((a, c) => a + (Number(c.payload?.pay) || 0), 0);
  if (req.method === "GET") {
    const teasing = cfg.teaser && !win.open && !win.closed;   // until it opens: the teaser only, no intro or question
    const out = { id: cfg.id, name: cfg.name, intro: teasing ? [cfg.teaser] : cfg.intro, window: win, roles: cfg.roles,
      tokens: Object.fromEntries(["hold", "burn", "vault", "cite"].map((r) => [r, roleKeys(cfg, r).map(card)])),
      // Every token's rule (its own, its group's, or its role's default), so the page can show and step by it.
      rules: Object.fromEntries(["hold", "burn", "vault", "cite"].map((r) => [r, ruleBuckets(cfg, r).map((b) => ({ scope: b.scope, keys: b.keys, label: b.label || null,
        n: b.n, m: b.m, unit: b.unit, maxIn: b.maxIn, maxOut: b.maxOut, text: ruleText(b), ri: b.ri ?? null, holder: b.holder ? { ...b.holder, names: b.holder.keys.map((k) => card(k).name) } : null, answer: b.answer || null }))])),
      question: cfg.question && !teasing ? { text: cfg.question.text } : null };   // the question only: accepted answers stay here
    if (cfg.pay && cfg.pay.enabled) {
      out.pay = { ...cfg.pay };
      if (cfg.pay.maxTotal !== null && cfg.pay.maxTotal !== undefined) out.pay.left = Math.max(0, cfg.pay.maxTotal - await payTaken());
    }
    if (wallet) {
      const needHold = roleKeys(cfg, "hold").length > 0;
      myDebts(wallet);   // started now, alongside the rest
      const [hrows, holdings, mine] = await Promise.all([needHold ? holdRows() : [], readHoldings(KEY), store("get_commitment", { phase: stored, wallet })]);
      if (cfg.question && !teasing) { const g = await riddleOf(wallet); out.riddle = g ? { answered: true, guess: g.answer, correct: g.ok } : { answered: false }; }
      // what they owe, if anything: opening a 3v3nt is when they're told, and that starts their window
      const dn = await myDebts(wallet);
      Object.assign(out, await debtNotice(dn, wallet, holdings, KEY));
      out.held = heldIn(cfg, hrows, wallet);
      out.heldCounts = Object.fromEntries(heldCounts(cfg, hrows, wallet));
      const movable = new Set([...roleKeys(cfg, "burn"), ...roleKeys(cfg, "vault")]);
      const setAside = (await myDebts(wallet)).status.reserved.get(wallet) || new Map();   // committed to a debt: not usable here
      out.balances = Object.fromEntries(holdings.filter((h) => h.wallet === wallet && movable.has(h.key) && h.balance - (setAside.get(h.key) || 0) > 0).map((h) => [h.key, h.balance - (setAside.get(h.key) || 0)]));
      const prior = await priorOf(wallet);
      const ex = await excludedOf(wallet, prior);
      // pending editions can be committed to burn/vault too: they add to the balance, shown apart
      const pend = await pendingOf(wallet);
      out.pendingBalances = {};
      for (const [k, n] of pend) if (movable.has(k)) { out.balances[k] = (out.balances[k] || 0) + n; out.pendingBalances[k] = n; }
      if (ex) {   // pieces used in an excluded-from 3v3nt don't appear for this collector
        out.excluded = Object.fromEntries(Object.entries(ex).map(([r, set]) => [r, [...set]]).filter(([, v]) => v.length));
        for (const r of ["burn", "vault"]) for (const k of ex[r]) if (!roleKeys(cfg, r === "burn" ? "vault" : "burn").includes(k) || ex[r === "burn" ? "vault" : "burn"].has(k)) { delete out.balances[k]; delete out.pendingBalances[k]; }
        out.held = out.held.filter((k) => !ex.hold.has(k));
        for (const k of ex.hold) delete out.heldCounts[k];
      }
      // Resets this collector can buy: what each gives back (their inserts from that night that aren't still
      // excluded by another), their burn claims there, and the claims each step allows with them.
      if ((cfg.resets || []).length) {
        const pcs = await priorCfgsOf(), burnable = new Set(roleKeys(cfg, "burn"));
        const bal = (k) => holdings.filter((h) => h.wallet === wallet && h.key === k).reduce((a, h) => a + h.balance, 0) + (pend.get(k) || 0);
        out.resetBalances = {}; out.resetPending = {};
        out.resets = cfg.resets.map((r) => {
          const pp = prior[r.from], pc = pcs[r.from];
          const base = pp && pc ? burnClaims(pc, cleanPayload(pp)) : 0;
          const others = excludedFor({ ...cfg, exclude: cfg.exclude.filter((x) => x.from !== r.from) }, prior).burn;
          const unlocks = pp ? [...new Set((pp.burn || []).map((x) => x.key))].filter((k) => burnable.has(k) && !others.has(k)) : [];
          for (const k of [...r.keys, ...unlocks]) { const n = bal(k); if (n > 0) { out.resetBalances[k] = n; if (pend.get(k)) out.resetPending[k] = pend.get(k); } }
          return { from: r.from, name: pc ? pc.name : r.from, perStep: r.perStep, keys: r.keys.map(card), base, entered: !!pp,
            unlocks: unlocks.map(card), caps: [1, 2, 3, 4, 5].map((st) => resetCap(base, st)) };
        });
      }
      if (hasHolderRules(cfg)) {
        const hh = await holderOf(wallet); out.holderHeld = hh || {}; out.holderPending = hh === null;
        // each collector is sent the holder ratio of their own tier
        out.rules.burn = out.rules.burn.map((b) => (b.holder && b.holder.tiers && (hh || {})[b.ri] ? { ...b, holder: { ...b.holder, ...holderFor(b.holder, hh[b.ri]), keys: b.holder.keys } } : b));
      }
      out.entry = mine.commitment || null;
      if (out.entry) {
        const from = TEST_MODE ? Date.parse(out.entry.submitted_at) : Date.parse(cfg.window.opens);
        const sent = sentTo(moves(out.entry.payload), wallet, transfersLessDebts(await readTransfers(KEY), dn.status.consumed), from, TEST_MODE ? Infinity : Date.parse(cfg.window.closes));
        out.sent = Object.fromEntries(Object.entries(sent).map(([k, v]) => [k, v.sent]));
        out.confirmed = confirmedClaims(cfg, out.entry.payload, sent);
      }
    }
    return res.status(200).json(out);
  }
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  if (!wallet) return res.status(401).json({ error: "sign in first" });
  if (!win.open) return res.status(403).json({ error: `${cfg.name} is not open` });
  const { profile } = await store("get_profile", { wallet });
  if (!profile) return res.status(403).json({ error: "create a profile first" });
  const existing = (await store("get_commitment", { phase: stored, wallet })).commitment;
  if (existing) return res.status(409).json({ error: "you already submitted your entry; it is final", entry: existing });
  const b = body(req);
  // The riddle (night 5): check an answer without entering. Right or wrong only; never the accepted answer (thr33s).
  if (typeof b.check === "string") {
    if (!cfg.question) return res.status(400).json({ error: "this 3v3nt has no question" });
    if (!b.check.trim()) return res.status(400).json({ error: "type an answer first" });
    let g; try { g = await guessOnce(wallet, profile.username, b.check); }
    catch (e) { console.error(e); return res.status(503).json({ error: `your guess couldn't be checked just now, so it wasn't counted. try again in a moment. [${String(e.message || e).replace(/sk-[\w-]+/g, "[key]").slice(0, 200)}]` }); }
    return res.status(200).json({ answer: g.ok ? "correct" : "wrong", guess: g.answer, locked: true });
  }
  // Debts first (thr33s, Dec 29): blocked collectors can't enter, and nobody enters until they've signed a settlement
  // committing everything they hold toward what they owe (tokens committed there are set aside from every 3v3nt).
  {
    const dn = await myDebts(wallet);
    if (dn.status.blocked.has(wallet)) return res.status(403).json({ error: "your 3v3nt play is blocked until your debt is settled. see the debt notice for what you owe.", debt: true });
    if ((await debtPlanFor(dn, wallet, holdings0())).needsSettle) return res.status(409).json({ error: "settle your debt first: commit what you hold toward it and sign, in the debt notice.", debt: true });
  }
  const payload = cleanPayload(b);
  delete payload.holderHeld;   // only the server says what a collector held
  delete payload.answerOk;     // or whether an answer is right
  delete payload.priorUsed; delete payload.priorEntered;   // or what they burned before
  if (cfg.priorUsed) { payload.priorUsed = cfg.priorUsed; payload.priorEntered = cfg.priorEntered; }
  if (cfg.question) {          // the one stored guess decides; an answer sent with the entry only counts as that guess if there's none yet
    let g; try { g = (await riddleOf(wallet)) || (payload.answer ? await guessOnce(wallet, profile.username, payload.answer) : null); }
    catch (e) { console.error(e); return res.status(503).json({ error: "your riddle guess couldn't be checked just now, so it wasn't counted. try again in a moment." }); }
    // the guess is a requirement (thr33s, Dec 29): no entry without a locked guess
    if (!g) return res.status(409).json({ error: "answer the riddle first: submit your one guess, then review your entry." });
    delete payload.answer;
    payload.answer = g.answer; if (g.ok) payload.answerOk = true;
  } else delete payload.answer;
  if (payload.hold.length && !snapReady) return res.status(409).json({ error: "the snapshot hasn't been taken yet; holder claims open once it is" });
  if (hasHolderRules(cfg)) {
    const hh = await holderOf(wallet);
    if (hh === null) return res.status(409).json({ error: "the snapshot hasn't been taken yet; entries open once it is (it sets your holder ratios)" });
    if (Object.keys(hh).length) payload.holderHeld = hh;
  }
  const [hrows, holdings] = await Promise.all([payload.hold.length ? holdRows() : [], readHoldings(KEY)]);
  const counted = heldCounts(cfg, hrows, wallet);
  if (TEST_MODE) for (const k of roleKeys(cfg, "hold")) if (!counted.has(k)) counted.set(k, 1);   // rehearsal: any holder piece counts as 1 held
  const held = new Set(counted.keys());
  // The collector chooses how many of the editions they held to claim with (up to what they held); what they held
  // is kept with the entry as heldCounts.
  payload.heldCounts = Object.fromEntries(payload.hold.map((x) => [x.key, counted.get(x.key) || 0]));
  const heldN = new Map(Object.entries(payload.heldCounts));
  // What can be burned or vaulted: minted editions plus pending ones. The minted ones go now; the rest are committed.
  const setAside = (await myDebts(wallet)).status.reserved.get(wallet) || new Map();   // committed to a debt: not usable here
  const onChain = new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, Math.max(0, h.balance - (setAside.get(h.key) || 0))]));
  const pend = await pendingOf(wallet);
  const live = TEST_MODE ? { get: () => 999 } : new Map([...new Set([...onChain.keys(), ...pend.keys()])].map((k) => [k, (onChain.get(k) || 0) + (pend.get(k) || 0)]));
  splitPending(payload, TEST_MODE ? new Map([...payload.burn, ...payload.vault].map((x) => [x.key, 999])) : onChain);
  const prior = await priorOf(wallet);
  const plan = resetPlan(cfg, payload, prior, (cfg.resets || []).length ? await priorCfgsOf() : {});
  const problems = checkEntry(cfg, payload, held, live, heldN, await excludedOf(wallet, prior, plan && !plan.problems.length ? plan.from : null), plan);
  if (problems.length) return res.status(422).json({ error: problems[0], problems });
  const payCap = payload.pay && cfg.pay && cfg.pay.maxTotal !== null && cfg.pay.maxTotal !== undefined ? cfg.pay.maxTotal : null;
  if (payCap !== null) {
    const left = Math.max(0, payCap - await payTaken());
    if (payload.pay > left) return res.status(409).json({ error: left ? `only ${left} edition${left !== 1 ? "s" : ""} left to pay for` : "the paid editions are all taken", left });
  }
  const names = Object.fromEntries([...payload.hold.map((x) => x.key), ...payload.cite, ...payload.burn.map((x) => x.key), ...payload.vault.map((x) => x.key)].map((k) => [k, card(k).name]));
  if (!b.signature) {
    const issuedAt = new Date().toISOString();
    const o = entryClaims(cfg, payload);
    return res.status(200).json({ issuedAt, message: entryMessage(cfg, wallet, payload, names, issuedAt, plan), claims: o.claims, entries: o.entries, ...(cfg.question ? { answer: payload.answerOk ? "correct" : payload.answer ? "wrong" : "none" } : {}),
      ...(payload.pay ? { pay: { editions: payload.pay, amount: payTotal(cfg.pay.cost, payload.pay), currency: cfg.pay.currency } } : {}) });
  }
  const age = Date.now() - Date.parse(b.issuedAt);
  if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
  const message = entryMessage(cfg, wallet, payload, names, b.issuedAt, plan);
  if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet" });
  // The store checks the first-come, first-served total again inside its lock, so two entries can't both take the last.
  const r = await store("put_commitment", { phase: stored, wallet, username: profile.username, payload, signature: b.signature, message, index: null,
    ...(payCap !== null ? { payCap } : {}) });
  if (r.ok === false) {
    if (r.error === "pay sold out") return res.status(409).json({ error: r.left ? `only ${r.left} edition${r.left !== 1 ? "s" : ""} left to pay for; nothing was submitted` : "the paid editions are all taken; nothing was submitted", left: r.left || 0 });
    return res.status(409).json({ error: r.error === "already submitted" ? "you already submitted your entry; it is final" : r.error });
  }
  return res.status(201).json({ ok: true, submitted_at: r.submitted_at, payload });
}

// Each committed pending burn/vault still to be sent: { id, name, key, dest, qty, ready } where ready = how many of
// those editions the wallet now holds on chain. Finalized once the ledger sees enough arrive after the entry.
async function owedSends(wallet, KEY) {
  const { events: rows = [] } = await store("list_events", {});
  const cfgs = rows.map(parseEvent).filter((c) => c && c.status === "published");
  const [transfers, holdings] = await Promise.all([readTransfers(KEY), readHoldings(KEY)]);
  const onChain = new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const out = [];
  for (const cfg of cfgs) {
    const c = (await store("get_commitment", { phase: storedPhase(`event:${cfg.id}`), wallet })).commitment;
    if (!c) continue;
    for (const r of ["burn", "vault"]) for (const x of c.payload[r] || []) {
      if (!(x.pending > 0)) continue;
      const dest = DEST[r], to = DESTINATIONS[dest];
      const arrived = transfers.filter((t) => t.key === x.key && t.from === wallet && t.to === to && Date.parse(t.time) >= Date.parse(c.submitted_at)).reduce((a, t) => a + t.amount, 0);
      const owed = Math.max(0, x.pending - Math.max(0, arrived - (x.qty - x.pending)));   // what was sent counts for the minted part first
      if (owed > 0) out.push({ id: cfg.id, name: cfg.name, key: x.key, dest, qty: owed, ready: Math.min(owed, onChain.get(x.key) || 0) });
    }
  }
  return out;
}

// ── Debts ("you owe", api/_lib/debts.js; thr33s, Dec 29) ──────────────────
// Stored as one row of the store's events tab (id debts-ledger): { debts: [...], dismissed: [suggestion ids] }.
// When a collector was first told about a debt: a commitment (phase debtseen:<id>), once. Each settlement they sign:
// a commitment per debt (phase debtpay:<id>:<round>, rounds 1, 2, ...) holding their picks, with the signed text.
async function loadDebts() {
  const c = await loadEvent(DEBTS_ID);
  return { debts: (c?.debts || []).map((d) => cleanDebt(d, d.createdAt).debt).filter((d) => d.id), dismissed: Array.isArray(c?.dismissed) ? c.dismissed.map(String) : [] };
}
const saveDebts = (st, by) => store("put_event", { id: DEBTS_ID, status: "debts", config: JSON.stringify({ id: DEBTS_ID, kind: "debts", debts: st.debts, dismissed: st.dismissed }), by });
async function debtSeen(debts) {
  const out = {};
  await Promise.all(debts.map(async (d) => { const c = (await store("get_commitment", { phase: seenPhase(d.id), wallet: d.wallet })).commitment; if (c) out[d.id] = c.submitted_at; }));
  return out;
}
async function debtSettlements(debts) {
  const out = {};
  await Promise.all(debts.map(async (d) => {
    const list = [];
    for (let r = 1; r <= 50; r++) { const c = (await store("get_commitment", { phase: payPhase(d.id, r), wallet: d.wallet })).commitment; if (!c) break; list.push({ at: c.submitted_at, picks: c.payload?.picks || [] }); }
    out[d.id] = list;
  }));
  return out;
}
// One collector's debts (or everyone's), with what's been committed and paid.
async function debtsNow(KEY, onlyWallet = null) {
  const st = await loadDebts();
  const list = onlyWallet ? st.debts.filter((d) => d.wallet === onlyWallet) : st.debts;
  const [seen, settlements, transfers] = await Promise.all([debtSeen(list), debtSettlements(list), list.length ? readTransfers(KEY) : []]);
  return { ...st, list, seen, settlements, status: debtStatus(list, seen, settlements, transfers, Date.now()), transfers };
}
async function namesFor(KEY, keys) {
  const colls = [...new Set(keys.map((k) => k.split(":")[0]))];
  const lists = await Promise.all(colls.map((c) => collectionTokens(KEY, c).catch(() => [])));
  const all = new Map(lists.flat().map((t) => [t.key, t]));
  return (k) => { const t = all.get(k); return { name: t ? t.name : k, image: t ? t.image || "" : "" }; };
}
const nyTime = (iso) => (iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : "(not set)");
const destLabel = (d) => (DEBT_WALLETS[d.dest] ? d.dest : d.destName || d.dest);
const openDebts = (dn) => dn.status.debts.filter((d) => d.state !== "cancelled" && d.state !== "settled");
// What this collector's next settlement must cover: avail = held on chain less what's already set aside.
async function debtPlanFor(dn, wallet, holdingsP) {
  const open = openDebts(dn);
  if (!open.length) return { open, plan: [], avail: new Map(), needsSettle: false };
  const holdings = await holdingsP, aside = dn.status.reserved.get(wallet) || new Map();
  const avail = new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, Math.max(0, h.balance - (aside.get(h.key) || 0))]));
  const plan = settlementPlan(open, avail);
  // a settlement is due if they hold anything that counts, or a debt still has uncommitted need and they've never signed for it
  const needsSettle = plan.some((p) => p.max > 0) || open.some((d) => d.items.some((x) => x.need > 0) && d.rounds === 0);
  return { open, plan, avail, needsSettle };
}
// For the collector, on opening a 3v3nt: their open debts (marking any not seen yet, which starts the window), the
// settlement still to sign (what counts that they hold), what they've committed and still have to send, and whether they're blocked.
async function debtNotice(dn, wallet, holdings, KEY) {
  if (!openDebts(dn).length) return {};
  const fresh = openDebts(dn).filter((d) => !d.seenAt);
  if (fresh.length) {
    const now = new Date().toISOString();
    await Promise.all(fresh.map((d) => store("put_commitment", { phase: seenPhase(d.id), wallet, username: "", payload: { at: now }, signature: "", message: "debt notice seen", index: null })));
    const seen = { ...dn.seen }; for (const d of fresh) seen[d.id] = seen[d.id] || now;
    dn.seen = seen; dn.status = debtStatus(dn.list, seen, dn.settlements, dn.transfers, Date.now());
  }
  const { open, plan, needsSettle } = await debtPlanFor(dn, wallet, holdings);
  const held = new Map(holdings.filter((h) => h.wallet === wallet).map((h) => [h.key, h.balance]));
  const keys = [...new Set(open.flatMap((d) => d.items.flatMap((x) => (x.group ? x.keys : [x.key]))))];
  const nm = await namesFor(KEY, keys);
  const debts = open.map((d) => ({
    id: d.id, event: d.event, eventName: d.eventName, reason: d.reason, dest: d.dest, destLabel: destLabel(d), createdAt: d.createdAt,
    seenAt: d.seenAt, dueAt: d.dueAt, state: d.state, blocked: d.blocked, suspended: d.suspended, rounds: d.rounds,
    items: d.items.map((x) => (x.group ? { group: true, label: x.label, qty: x.qty, paid: x.paid, committed: x.committed, remaining: x.remaining, need: x.need, count: x.keys.length }
      : { key: x.key, ...nm(x.key), qty: x.qty, paid: x.paid, committed: x.committed, remaining: x.remaining, need: x.need, held: held.get(x.key) || 0 })) }));
  return {
    debts, debtBlocked: dn.status.blocked.has(wallet), debtNeedsSettle: needsSettle,
    debtPlan: plan.map((p) => (p.group ? { ...p, avail: Object.entries(p.avail).map(([key, n]) => ({ key, n, ...nm(key) })) } : { ...p, ...nm(p.key) })),
    debtSend: dn.status.outstanding.filter((o) => o.wallet === wallet && open.some((d) => d.id === o.debt)).map((o) => ({ ...o, ...nm(o.key), held: held.get(o.key) || 0 })),
  };
}
// thr33s: every debt and its status, suggestions from unsent burns in closed 3v3nts, collectors and 3v3nt groups for the
// form. POST { action: "create", debt } | { action: "update", id, windowHours?, suspended?, reason? } | { action: "cancel", id } | { action: "dismiss", sid }
// A collector: POST { action: "settle", picks } -> text to sign; + issuedAt, signature -> stored.
async function debtsPhase(req, res, wallet, KEY) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "POST" && body(req).action === "settle") {
    if (!wallet) return res.status(401).json({ error: "sign in first" });
    const b = body(req), dn = await debtsNow(KEY, wallet);
    const { open, plan, avail, needsSettle } = await debtPlanFor(dn, wallet, readHoldings(KEY));
    if (!open.length || !needsSettle) return res.status(409).json({ error: "there's nothing to settle right now" });
    if (open.some((d) => !d.seenAt)) return res.status(409).json({ error: "open a 3v3nt to see the debt notice first" });
    const { picks, problems } = checkPicks(plan, b.picks, avail);
    if (problems.length) return res.status(422).json({ error: problems[0], problems });
    const due = open.filter((d) => d.items.some((x) => x.need > 0));
    const nm = await namesFor(KEY, picks.map((p) => p.key).concat(due.flatMap((d) => d.items.filter((x) => !x.group).map((x) => x.key))));
    const view = due.map((d) => ({ ...d, destLabel: destLabel(d) }));
    const text = (at) => settleMessage(view, picks, wallet, at, (k) => nm(k).name, nyTime);
    if (!b.signature) { const issuedAt = new Date().toISOString(); return res.status(200).json({ issuedAt, message: text(issuedAt), picks }); }
    const age = Date.now() - Date.parse(b.issuedAt);
    if (!(age >= -60000 && age <= SIGN_MAX_AGE_MS)) return res.status(400).json({ error: "that signature request expired; review and sign again" });
    const message = text(b.issuedAt);
    if (signerOf(message, b.signature) !== wallet) return res.status(400).json({ error: "signature does not match your wallet (if what you hold just changed, review and sign again)" });
    for (const d of due) {
      const r = await store("put_commitment", { phase: payPhase(d.id, d.rounds + 1), wallet, username: "", payload: { picks: picks.filter((p) => p.debt === d.id).map(({ line, key, qty }) => ({ line, key, qty })), dueAt: d.dueAt }, signature: b.signature, message, index: null });
      if (r && r.ok === false) return res.status(409).json({ error: "that settlement was already recorded; reopen the 3v3nt" });
    }
    return res.status(201).json({ ok: true, picks });
  }
  if (wallet !== ARTIST_WALLET) return res.status(403).json({ error: "debts are for thr33s" });
  const view = async () => {
    const [dn, { profiles = [] }, { events: rows = [] }] = await Promise.all([debtsNow(KEY), store("list_profiles", {}), store("list_events", {})]);
    const evs = rows.map(parseEvent).filter((c) => c && c.id !== DEBTS_ID && c.status === "published").map((c) => cleanEvent(c, 0).config);
    const userOf = new Map(profiles.map((p) => [String(p.wallet).toLowerCase(), p.username]));
    const transfers = dn.transfers.length ? dn.transfers : await readTransfers(KEY);
    const usable = transfersLessDebts(transfers, dn.status.consumed);
    const taken = new Set(dn.debts.flatMap((d) => d.items.filter((x) => !x.group).map((x) => `${d.event}|${d.wallet}|${x.key}`)));
    const fromEvent = new Set(dn.debts.map((d) => `${d.event}|${d.wallet}`));
    const suggestions = [];
    for (const c of evs.filter((c) => Date.now() > Date.parse(c.window.closes))) {
      const { commitments = [] } = await store("list_commitments", { phase: storedPhase(`event:${c.id}`) });
      for (const e of commitments) {
        const w = String(e.wallet).toLowerCase(), p = e.payload || {}; if (!p.burn) continue;
        const sent = sentTo(moves(p), w, usable, Date.parse(c.window.opens), Date.parse(c.window.closes));
        for (const v of Object.values(sent)) {
          const unsent = v.qty - v.sent, sid = `${c.id}|${w}|${v.key}|${v.dest}`;
          if (unsent > 0 && !taken.has(`${c.id}|${w}|${v.key}`) && !fromEvent.has(`${c.id}|${w}`) && !dn.dismissed.includes(sid))
            suggestions.push({ sid, event: c.id, eventName: c.name, wallet: w, username: userOf.get(w) || "", key: v.key, dest: v.dest, qty: unsent, committed: v.qty, committedAt: e.submitted_at });
        }
      }
    }
    // the groups thr33s can use for "any of a group" lines: every group rule of every published 3v3nt
    const groups = evs.flatMap((c) => (c.rules || []).filter((r) => r.scope === "group").map((r, i) => ({ id: `${c.id}#${i}`, event: c.id, label: `${c.name}: ${r.label || "group " + (i + 1)}`, keys: r.keys })));
    const nm = await namesFor(KEY, [...dn.status.debts.flatMap((d) => d.items.flatMap((x) => (x.group ? x.except : [x.key]))), ...suggestions.map((x) => x.key)]);
    return {
      debts: dn.status.debts.map((d) => ({ ...d, username: userOf.get(d.wallet) || d.username || "", destLabel: destLabel(d),
        items: d.items.map((x) => (x.group ? { ...x, keys: undefined, count: x.keys.length, exceptNames: x.except.map((k) => nm(k).name) } : { ...x, ...nm(x.key) })) }))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
      suggestions: suggestions.map((x) => ({ ...x, ...nm(x.key) })),
      profiles: profiles.filter((p) => p.username).map((p) => ({ wallet: String(p.wallet).toLowerCase(), username: p.username })).sort((a, b) => (a.username.toLowerCase() < b.username.toLowerCase() ? -1 : 1)),
      events: evs.map((c) => ({ id: c.id, name: c.name })), groups, wallets: DEBT_WALLETS,
    };
  };
  if (req.method === "GET") return res.status(200).json(await view());
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  const b = body(req), st = await loadDebts(), now = new Date().toISOString();
  if (b.action === "create") {
    const { debt, problems } = cleanDebt({ ...b.debt, id: "", createdAt: now, status: "open", by: wallet }, now);
    const { profiles = [] } = await store("list_profiles", {});
    const userOf = new Map(profiles.map((p) => [String(p.wallet).toLowerCase(), p.username]));
    if (debt.dest && !DEBT_WALLETS[debt.dest] && !userOf.get(debt.dest)) problems.push("a collector destination has to be a wallet with a claimed username");
    if (debt.event) { const c = await loadEvent(debt.event); if (!c || c.id === DEBTS_ID) problems.push("no such 3v3nt"); else debt.eventName = c.name; }
    if (problems.length) return res.status(422).json({ error: problems[0], problems });
    debt.id = `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    debt.username = userOf.get(debt.wallet) || ""; debt.destName = DEBT_WALLETS[debt.dest] ? "" : userOf.get(debt.dest) || "";
    st.debts.push(debt);
  } else if (b.action === "update" || b.action === "cancel") {
    const d = st.debts.find((x) => x.id === b.id); if (!d) return res.status(404).json({ error: "no such debt" });
    if (b.action === "cancel") d.status = "cancelled";
    else {
      if (b.windowHours !== undefined) { const h = Math.floor(Number(b.windowHours)); if (!(h >= 1)) return res.status(422).json({ error: "the window is at least 1 hour" }); d.windowHours = h; }
      if (b.suspended !== undefined) d.suspended = b.suspended === true;
      if (typeof b.reason === "string" && b.reason.trim()) d.reason = b.reason.trim().slice(0, 600);
    }
  } else if (b.action === "dismiss") {
    if (typeof b.sid !== "string" || !b.sid) return res.status(422).json({ error: "which suggestion?" });
    if (!st.dismissed.includes(b.sid)) st.dismissed.push(b.sid);
  } else return res.status(400).json({ error: "action: create, update, cancel, dismiss or settle" });
  const r = await saveDebts(st, wallet);
  if (r && r.ok === false) return res.status(409).json({ error: r.error || "couldn't save" });
  return res.status(200).json(await view());
}

// Prior-use rules (thr33s, X-Mas night 7): what this collector burned in the rule's earlier night (their committed
// burns there, plus thr33s's extras), and their own version of the 3v3nt from it.
async function personalCfg(cfg, wallet) {
  const prior = new Set(); let entered = false;
  const burnsIn = async (id) => { const c = (await store("get_commitment", { phase: storedPhase(`event:${id}`), wallet })).commitment; return c ? (c.payload?.burn || []).map((it) => (typeof it === "string" ? it : it.key)) : null; };
  for (const r of cfg.rules.filter((x) => x.priorUse)) {
    for (const id of Array.isArray(r.priorUse.from) ? r.priorUse.from : [r.priorUse.from]) { const b = await burnsIn(id); if (b) { entered = true; b.forEach((k) => prior.add(k)); } }
    for (const k of r.priorUse.extra[wallet] || []) { prior.add(k); entered = true; }
    if (r.priorUse.count) {   // night 9 on (thr33s, Jan 1): count uses. Each "from" night a key was burned in (a reset reuse counts again) gives one, each "minus" night it was burned in takes one; open while any are left
      const n = new Map(), add = (k, d) => n.set(k, (n.get(k) || 0) + d);
      for (const id of Array.isArray(r.priorUse.from) ? r.priorUse.from : [r.priorUse.from]) for (const k of new Set((await burnsIn(id)) || [])) add(k, 1);
      for (const k of new Set(r.priorUse.extra[wallet] || [])) add(k, 1);
      for (const id of r.priorUse.minus || []) for (const k of new Set((await burnsIn(id)) || [])) add(k, -1);
      for (const [k, v] of n) if (v <= 0) prior.delete(k);
      continue;
    }
    for (const id of r.priorUse.minus || []) for (const k of (await burnsIn(id)) || []) prior.delete(k);   // used since: no longer discounted
  }
  return { ...personalize(cfg, prior, entered), priorUsed: [...prior], priorEntered: entered };
}
