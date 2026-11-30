import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict"; import * as S from "../js/stats.js"; import { toGame } from "../js/pgn.js";
const base = toGame(`[Event "x"]\n[Site "https://www.chess.com/game/live/1"]\n[Date "2026.11.01"]\n[White "me"]\n[Black "opp"]\n[Result "1-0"]\n[StartTime "10:00:00"]\n[EndDate "2026.11.01"]\n[EndTime "10:12:30"]\n[Termination "me won by resignation"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 1-0`);
const mk = (o, col, spd = "blitz", op = "Sicilian Defense: Najdorf Variation") => ({ outcome: o, color: col, speed: spd, oppElo: 1500, whiteElo: 1500, blackElo: 1500, pgn: base.pgn, book: { name: op }, ts: 1 });
test("per-game helpers", () => { assert.equal(S.plies(base), 5); assert.equal(S.duration(base), 750); assert.equal(S.ending(base), "Resignation"); assert.equal(S.openingOf(mk("win", "white")), "Sicilian Defense"); });
const games = [...Array(7).fill(0).map(() => mk("loss", "white")), mk("win", "white"), ...Array(8).fill(0).map(() => mk("win", "black", "blitz", "Italian Game"))];
const rv = (p, l, k, n) => Array(n).fill({ c: "w", p, l, a: 90, k }), revs = [...rv("o", 10, "Good", 40), ...rv("m", 30, "Good", 40), ...rv("e", 80, "Blunder", 40)];
const metrics = games.map(g => ({ g, m: { acc: 80, peak: g.outcome === "win" ? 90 : 85, low: 20 } })), puzzles = Array(8).fill(0).map((_, i) => ({ tags: i < 5 ? ["tactic"] : ["other"], done: false, srs: { due: 0 } }));
test("breakdown and weakness detection", () => {
  assert.deepEqual(S.breakdown(games, g => g.color).map(r => [r.key, r.score.toFixed(2)]), [["white", "0.13"], ["black", "1.00"]]);
  const w = S.findWeaknesses({ games, metrics, revs, puzzles }), ids = w.map(x => x.id); assert.equal(ids[0], "phase-e"); for (const id of ["blunder-e", "open-Sicilian Defense", "convert", "tactics", "color"]) assert.ok(ids.includes(id), id); });
test("weekly plan: progress from this week's logs", () => {
  const w = S.findWeaknesses({ games, metrics, revs, puzzles }), p = S.buildPlan({ weak: w, puzzles, reps: [], unanalyzed: 3, analyzedWeek: 1, puzLog: { "2026-11-27": { a: 4, tags: { endgame: 4 } } }, opLog: {}, now: Date.parse("2026-11-27T12:00:00Z") });
  assert.deepEqual([p.days[0], p.days[6]], ["2026-11-23", "2026-11-29"]); const e = p.items.find(i => i.id === "t-phase-e"); assert.deepEqual([e.target, e.done], [10, 4]); assert.ok(p.items.find(i => i.id === "analyze")); });
test("accuracy trend", () => { const a = (n, v) => Array(n).fill(0).map((_, i) => ({ g: { ts: i }, m: { acc: i < n / 2 ? v : v + 5 } })); assert.equal(S.trend(a(20, 70)).delta, 5); assert.equal(S.trend(a(4, 70)), null); });
test("custom plan tasks: weekly ones repeat, one-off ones stay in their week, progress is per week", () => {
  const t = [{ id: "a", title: "Read", target: 2, repeat: true, week: "2026-11-23", prog: { "2026-11-23": 2 } }, { id: "b", title: "Match", target: 1, repeat: false, week: "2026-11-23", prog: {} }];
  assert.deepEqual(S.customForWeek(t, "2026-11-23").map(x => [x.id, x.done]), [["a", 2], ["b", 0]]);
  assert.deepEqual(S.customForWeek(t, "2026-11-30").map(x => [x.id, x.done]), [["a", 0]]); });
