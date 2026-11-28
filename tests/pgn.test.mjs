import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict";
import { splitPgn, toGame, withUser } from "../js/pgn.js"; import { fmtTC } from "../js/util.js";
const pgn = (id, res = "1-0", extra = "") => `[Event "Rated Blitz game"]\n[Site "https://lichess.org/${id}"]\n[Date "2026.11.01"]\n[UTCTime "10:00:00"]\n[White "Alice"]\n[Black "bob"]\n[Result "${res}"]\n[TimeControl "300+3"]\n[Opening "Italian Game"]\n${extra}\n1. e4 e5 ${res}`;
test("splitPgn separates games", () => assert.equal(splitPgn(pgn("a") + "\n\n" + pgn("b")).length, 2));
test("toGame reads headers, speed and source", () => { const g = toGame(pgn("abcd1234")); assert.equal(g.source, "lichess"); assert.equal(g.speed, "blitz"); assert.equal(g.id, "https://lichess.org/abcd1234"); assert.equal(g.opening, "Italian Game"); });
test("toGame skips variants and custom starts", () => { assert.equal(toGame(pgn("x", "1-0", '[Variant "Atomic"]')), null); assert.equal(toGame(pgn("y", "1-0", '[SetUp "1"]\n[FEN "8/8/8/8/8/8/8/K6k w - - 0 1"]')), null); });
test("withUser derives color, outcome and opponent (case-insensitive)", () => {
  const [a] = withUser([toGame(pgn("a", "0-1"))], { lichess: "BOB" }); assert.deepEqual([a.color, a.outcome, a.opp], ["black", "win", "Alice"]);
  const [b] = withUser([toGame(pgn("b", "1/2-1/2"))], { lichess: "alice" }); assert.equal(b.outcome, "draw"); });
test("fmtTC formats time controls", () => assert.deepEqual(["600", "300+3", "1/86400", "30", "-"].map(fmtTC), ["10 min", "5+3 min", "Daily", "30s", "–"]));
import { plural } from "../js/util.js"; import { boardFromFen } from "../js/board.js";
test("manual PGNs are matched by the name saved in Settings", () => {
  const g = toGame(`[Event "x"]\n[White "Auditor"]\n[Black "Club"]\n[Result "1-0"]\n\n1. e4 e5 1-0`), [r] = withUser([g], { pgnName: "auditor" }); assert.deepEqual([r.source, r.color, r.outcome], ["manual", "white", "win"]); });
test("plural helper", () => assert.deepEqual([plural(1, "game"), plural(2, "game"), plural(0, "new game")], ["1 game", "2 games", "0 new games"]));
test("boardFromFen parses the start position without chess.js", () => { const b = boardFromFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w").board(); assert.deepEqual([b.length, b[0][0], b[7][4], b[3][3]], [8, { type: "r", color: "b" }, { type: "k", color: "w" }, null]); });
