import { Engine } from "./engine.js";
import { config } from "./config.js";
import { Chess } from "./chesslib.js";
import * as db from "./db.js";
import { DEPTH, reviewGame } from "./review.js";
import { minePuzzles, MINED } from "./puzzles.js";

let ep = null; // one shared engine for the whole app (review page and batch runs)
export const getEngine = () => ep ||= (async () => { const e = new Engine(config.engineUrl); await e.init(); return e; })().catch(e => { ep = null; throw e; });
export function prepare(game) {
  const c = new Chess(); c.loadPgn(game.pgn); const hist = c.history({ verbose: true });
  return hist.length ? { hist, fens: [hist[0].before, ...hist.map(m => m.after)] } : null;
}
export async function analyzePositions(prep, engine, { onProgress = () => {}, stop = () => false } = {}) {
  const pos = new Array(prep.fens.length).fill(null);
  for (let i = 0; i < pos.length; i++) {
    if (stop()) { engine.stop(); return null; }
    const g = new Chess(prep.fens[i]);
    pos[i] = g.isGameOver() ? { terminal: g.isCheckmate() ? (g.turn() === "w" ? -2000 : 2000) : 0 } : { lines: await engine.analyze(prep.fens[i], { depth: DEPTH, multipv: 2 }) };
    onProgress(i + 1, pos.length);
  }
  return pos;
}
const compact = rs => rs.map(r => ({ c: r.color, p: r.phase, l: Math.round(r.cpLoss), a: +r.acc.toFixed(1), k: r.cls }));
// Saves the analysis (with compact per-move data for statistics) and adds new puzzles; existing puzzles keep their progress.
export async function persist(game, prep, positions, reviews, userColor) {
  const puzzles = userColor ? minePuzzles(game, prep.hist, positions, reviews, userColor === "white" ? "w" : "b") : [];
  const have = new Map((await db.allPuzzles()).map(p => [p.id, p])); // unseen puzzles from older versions are replaced; attempted ones keep their progress
  const fresh = puzzles.filter(p => !have.has(p.id) || (have.get(p.id).v !== p.v && have.get(p.id).attempts === 0));
  await db.putAnalysis(game.id, { depth: DEPTH, positions, at: Date.now(), rev: compact(reviews), mined: MINED }); await db.putPuzzles(fresh);
  return puzzles.filter(p => !have.has(p.id)).length;
}
export async function ensureProcessed(game, a, userColor) { // upgrades analyses saved before puzzles/statistics existed
  if (a.rev && a.mined === MINED) return a;
  const prep = prepare(game); if (!prep) return a;
  const reviews = reviewGame(prep.hist, a.positions); await persist(game, prep, a.positions, reviews, userColor);
  return { ...a, rev: compact(reviews), mined: MINED };
}
