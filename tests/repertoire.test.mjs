import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict"; import * as R from "../js/repertoire.js";
test("graph: userKeys, bfsPath, prune, stats", () => {
  const rep = R.newRep("t", "w"); const B = "B b - - 0 1", C = "C w - - 0 1";
  R.addEdge(rep, R.START, B, { uci: "e2e4", san: "e4" }); R.addEdge(rep, B, C, { uci: "e7e5", san: "e5" }); R.addEdge(rep, C, "D b - - 0 1", { uci: "g1f3", san: "Nf3" }); R.addEdge(rep, R.START, "X b - - 0 1", { uci: "d2d4", san: "d4" });
  assert.equal(R.userKeys(rep).length, 2); assert.deepEqual(R.bfsPath(rep, R.fenKey("D b - - 0 1")).map(e => e.san), ["e4", "e5", "Nf3"]); assert.equal(R.fmtLine(["e4", "e5", "Nf3"]), "1. e4 e5 2. Nf3");
  assert.equal(R.addEdge(rep, R.START, B, { uci: "e2e4", san: "e4" }).added, false, "adding the same move twice must not duplicate it");
  rep.positions[R.ROOT].moves.splice(1, 1); R.pruneRep(rep); assert.equal(Object.keys(rep.positions).length, 4); });
class MC { constructor(f) { this.h = f ? f.replace(/^M:/, "").split(" ")[0].split(",").filter(Boolean) : []; } fen() { return "M:" + this.h.join(",") + " " + (this.h.length % 2 ? "b" : "w") + " -"; } move(s) { if (s === "bad") throw new Error("x"); this.h.push(s); return { from: "a1", to: s, san: s }; } }
test("PGN import keeps variations and comments, skips illegal games", () => {
  const rep = R.newRep("m", "w"), res = R.importPgn('[Event "x"]\n\n1. e4 e5 (1... c5 2. Nf3 {sicilian idea} d6) 2. Nf3! Nc6 {develops [%clk 0:01:00]} *\n\n[Event "y"]\n\n1. e4 bad *', MC, rep);
  assert.deepEqual([res.added, res.games, res.skipped], [7, 2, 1]); const all = Object.values(rep.positions).flatMap(p => p.moves);
  assert.equal(all.find(m => m.comment === "sicilian idea")?.san, "Nf3"); assert.equal(all.find(m => m.san === "Nc6").comment, "develops");
  assert.equal(R.importPgn("1. e4 e5 (1... c5) 2. Nf3 *", MC, rep).added, 0, "re-importing the same lines adds nothing"); });
test("tokenizer", () => assert.equal(R.tokenize("1.e4 e5 2.O-O 0-0 $1 ; note\n3. Nf3 1-0").map(t => t.t + ":" + (t.v || "")).join(" "), "m:e4 m:e5 m:O-O m:O-O c:note m:Nf3"));
test("PGN export writes variations and comments", () => {
  const rep = R.newRep("My \"Sicilian\"", "b"), B = "B b - - 0 1", C = "C w - - 0 1", E = "E w - - 0 1";
  R.addEdge(rep, R.START, B, { uci: "e2e4", san: "e4" }); R.addEdge(rep, B, C, { uci: "e7e5", san: "e5" }); const c5 = R.addEdge(rep, B, E, { uci: "c7c5", san: "c5" }).e; c5.comment = "Sicilian {main} idea";
  R.addEdge(rep, C, "D b - - 0 1", { uci: "g1f3", san: "Nf3" });
  const out = R.exportPgn(rep); assert.match(out, /\[Event "My 'Sicilian'"\]/); assert.match(out, /\[Black "Me"\]/);
  assert.match(out, /1\. e4 e5 \(1\.\.\. c5 \{Sicilian main idea\}\) 2\. Nf3 \*/); });
