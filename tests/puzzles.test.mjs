import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict";
import { reviewGame } from "../js/review.js"; import * as Z from "../js/puzzles.js";
const L = (cp, pv, mate = null) => ({ cp, mate, pv }), FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w", hist = [{ color: "w", from: "a2", to: "a3", san: "a3", before: FEN, after: "x" }];
const pos = [{ lines: [L(500, ["d1d5", "c6d4", "d5f7", "e8d8", "f7f8"]), L(100, ["d2d4"])] }, { lines: [L(0, ["e7e5"])] }], rv = reviewGame(hist, pos);
test("a missed winning tactic becomes a multi-move puzzle", () => { const p = Z.minePuzzles({ id: "g" }, hist, pos, rv, "w", () => ["Qxd5", "Nxd5", "Qxf7+", "Kd8", "Qf8#"])[0]; assert.deepEqual([p.solution.length, p.steps, p.v], [5, 3, 3]); assert.ok(p.rating > 1500); });
test("quiet single-move puzzles stay short", () => { const p = Z.minePuzzles({ id: "g" }, hist, pos, rv, "w", () => ["Qd5", "Nd4", "Qf7", "Kd8", "Qf8"])[0]; assert.equal(p.steps, 1); });
test("missed mate in 2 keeps the whole mating line", () => { const ps = [{ lines: [L(null, ["d1h5", "g8f6", "h5f7"], 2), L(200, ["e2e4"])] }, pos[1]], p = Z.minePuzzles({ id: "g" }, hist, ps, reviewGame(hist, ps), "w", () => [])[0]; assert.deepEqual([p.mateIn, p.solution.length], [2, 3]); assert.ok(p.tags.includes("mate")); });
test("Elo: beating a stronger puzzle gains more than K/2; puzzle moves less", () => { const x = Z.eloUpdate({ r: 1200, n: 0 }, { rating: 1300 }, true); assert.equal(x.delta, 26); assert.equal(x.rating, 1290); assert.equal(Z.eloUpdate({ r: 1200, n: 50 }, { rating: 1200 }, true).delta, 12); });
test("spaced repetition: 1d, 3d, growth, reset on failure, learned at 21d+", () => {
  let p = { srs: { ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 }, attempts: 0, solved: 0, done: false }, t = 1e12;
  p = Z.grade(p, true, t); assert.equal(p.srs.interval, 1); p = Z.grade(p, true, t); assert.equal(p.srs.interval, 3); p = Z.grade(p, true, t); assert.equal(p.srs.interval, 8);
  p = Z.grade(p, false, t); assert.deepEqual([p.srs.interval, p.srs.reps, p.srs.due - t], [0, 0, 600000]); for (let i = 0; i < 8; i++) p = Z.grade(p, true, t); assert.equal(p.done, true); });
