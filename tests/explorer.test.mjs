import { HAS_CHESS } from "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict";
import { ratingBuckets, explorerUrl, normalize, rowsHtml, lookupMine, ensureMyIndex } from "../js/explorer.js";
test("rating groups: the player's group plus the next one", () => { assert.deepEqual(ratingBuckets(1550), [1400, 1600]); assert.deepEqual(ratingBuckets(800), [0, 1000]); assert.deepEqual(ratingBuckets(2600), [2500]); });
test("explorer URLs per source", () => {
  const m = new URL(explorerUrl("8/8/8/8/8/8/8/K6k w - - 0 1", "masters")), l = new URL(explorerUrl("x", "lichess-me", 1550));
  assert.equal(m.pathname, "/masters"); assert.equal(m.searchParams.get("speeds"), null); assert.equal(l.pathname, "/lichess"); assert.equal(l.searchParams.get("ratings"), "1400,1600"); assert.equal(l.searchParams.get("moves"), "12"); });
test("Lichess response is normalized and rendered with the played move marked", () => {
  const d = normalize({ opening: { eco: "C50", name: "Italian Game" }, moves: [{ uci: "e2e4", san: "e4", white: 50, draws: 30, black: 20, averageRating: 2100 }, { uci: "d2d4", san: "d4", white: 1, draws: 0, black: 1 }] });
  assert.deepEqual([d.total, d.moves[0].n, d.opening.eco, d.kind], [102, 100, "C50", "color"]);
  const h = rowsHtml(d, "e2e4"); assert.match(h, /data-xm="e2e4"/); assert.match(h, /played/); assert.match(h, /50%/); assert.equal(rowsHtml({ moves: [], kind: "color" }), '<p class="muted">No games found from this position.</p>'); });
test("My games index counts moves and results from your point of view", { skip: HAS_CHESS ? false : "chess.js is not installed (npm install)" }, async () => {
  const { Chess } = await import("../js/chesslib.js"), g = (o, pgn) => ({ outcome: o, color: "white", ts: 1, pgn: `[Event "x"]\n\n${pgn} *` });
  const idx = await ensureMyIndex(Chess, [g("win", "1. e4 e5 2. Nf3"), g("loss", "1. e4 c5"), g("draw", "1. d4 d5")]), r = lookupMine(idx, new Chess().fen());
  assert.deepEqual(r.moves.map(m => [m.san, m.n, m.w, m.d, m.l]), [["e4", 2, 1, 0, 1], ["d4", 1, 0, 1, 0]]); assert.equal(r.total, 3); });
