import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict"; import * as P from "../js/performance.js";
const g = (o, e) => ({ outcome: o, oppElo: e, color: "white", whiteElo: 1500, source: "lichess", speed: "blitz" });
test("FIDE rating difference", () => { assert.equal(Math.round(P.fideDp(.5)) + 0, 0); assert.equal(Math.round(P.fideDp(.75)), 191); assert.equal(Math.round(P.fideDp(1)), 798); });
test("results-based performance rating", () => { const r = P.resultsPerf([g("win", 1500), g("win", 1600), g("draw", 1500), g("loss", 1700), g("win", 1400)]); assert.deepEqual([r.n, r.avgOpp, r.rating], [5, 1540, 1687]); });
test("phase ratings need enough moves and are clamped", () => {
  const ps = P.phaseStats([...Array(40).fill({ p: "o", l: 10, a: 95 }), ...Array(40).fill({ p: "m", l: 40, a: 80 }), ...Array(10).fill({ p: "e", l: 90, a: 60 })]);
  const r = P.phaseRatings(1500, ps); assert.equal(r.e, null); assert.equal(r.o.delta, 400); assert.ok(r.m.delta < 0); });
