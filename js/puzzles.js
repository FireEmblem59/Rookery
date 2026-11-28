// Puzzle mining from analyzed games, difficulty ratings (Elo), and spaced repetition (SM-2 style).
import { moverWp, score, pvToSan } from "./review.js";
export const DAY = 864e5, PUZZLE_VERSION = 3, MINED = 3;
export const TAGS = { mate: "Missed checkmates", tactic: "Missed tactics", win: "Missed winning chances", defense: "Defensive mistakes", opening: "Opening mistakes", endgame: "Endgame mistakes", other: "Other mistakes" };
const forcing = s => /[x+#]/.test(s || "");
// Initial difficulty estimate (heuristic, then adjusted by Elo updates as you solve): more moves, quiet moves, only-moves, endgames and busy positions are harder.
export function estimateRating(p) {
  let r = 1000 + (Math.ceil(p.solution.length / 2) - 1) * 250;
  if (p.mateIn) r += p.mateIn === 1 ? -150 : (p.mateIn - 1) * 120;
  if (!forcing(p.best)) r += 150; if (p.accepted.length === 1) r += 100; if (p.tags.includes("endgame")) r += 100; if (p.tags.includes("defense")) r += 100;
  r += (p.fen.split(" ")[0].replace(/[^a-zA-Z]/g, "").length - 16) * 8;
  return Math.max(600, Math.min(2400, Math.round(r / 10) * 10));
}
export const expected = (u, p) => 1 / (1 + 10 ** ((p - u) / 400));
export function eloUpdate(user, p, ok) { // user {r, n}; puzzle moves less than the user (K=16)
  const e = expected(user.r, p.rating), K = user.n < 30 ? 40 : 24, du = Math.round(K * ((ok ? 1 : 0) - e));
  return { user: { r: user.r + du, n: user.n + 1 }, rating: Math.max(400, Math.min(2800, Math.round(p.rating - 16 * ((ok ? 1 : 0) - e)))), delta: du };
}
// A puzzle = a position where YOU (color) played a Mistake or Blunder and the engine had a clearly better move. At most 4 per game, worst first.
// Winning tactics continue along the engine line for up to 3 of your moves; mates up to mate-in-4.
export function minePuzzles(game, hist, positions, reviews, color, sansOf = pvToSan) {
  const out = [], sign = color === "w" ? 1 : -1;
  reviews.forEach((r, i) => {
    if (r.color !== color || !["Mistake", "Blunder"].includes(r.cls) || !r.bestUci) return;
    const lines = positions[i]?.lines, best = lines?.[0]; if (!best?.pv?.length) return;
    const wpBest = r.wpBefore; if (wpBest < 20) return;
    const accepted = lines.filter(l => l.pv?.[0] && moverWp(score(l), color) >= wpBest - 5).map(l => l.pv[0]);
    const mates = best.mate != null && best.mate * sign > 0, mateIn = mates && Math.abs(best.mate) <= 4 ? Math.abs(best.mate) : null;
    let solution = mateIn ? best.pv.slice(0, 2 * mateIn - 1) : [best.pv[0]];
    if (!mateIn && wpBest >= 55 && best.pv.length >= 3) { // multi-move: forcing first move, or a quiet move that sets up a forcing one (the engine checks your later moves live)
      const sans = sansOf(hist[i].before, best.pv, 6), f0 = forcing(sans[0]), f2 = forcing(sans[2]), f4 = forcing(sans[4]); let nUser = 1;
      if (f0 || (f2 && wpBest >= 70)) nUser = 2; if (nUser === 2 && best.pv.length >= 5 && (f2 || f4) && wpBest >= 70) nUser = 3;
      solution = best.pv.slice(0, 2 * nUser - 1); }
    const tags = [];
    if (mates) tags.push("mate"); if (forcing(r.bestSan) && wpBest >= 55) tags.push("tactic"); if (wpBest >= 75) tags.push("win"); if (wpBest <= 50) tags.push("defense");
    if (r.phase === "o") tags.push("opening"); if (r.phase === "e") tags.push("endgame"); if (!tags.length) tags.push("other");
    const p = { id: game.id + "#" + r.ply, v: PUZZLE_VERSION, gameId: game.id, ply: r.ply, fen: hist[i].before, color, played: r.san, best: r.bestSan, accepted, solution, steps: Math.ceil(solution.length / 2), mateIn, tags, cls: r.cls,
      loss: +r.loss.toFixed(1), why: r.why, opening: game.opening || "", createdAt: Date.now(), srs: { ease: 2.5, interval: 0, due: Date.now(), reps: 0, lapses: 0 }, attempts: 0, solved: 0, done: false };
    p.rating = p.rating0 = estimateRating(p); out.push(p);
  });
  return out.sort((a, b) => b.loss - a.loss).slice(0, 4);
}
// First attempt only. Success: 1d, 3d, then interval x ease. Failure: back to 10 minutes, lower ease (so hard items return often).
export function grade(p, ok, now = Date.now()) {
  const s = { ...p.srs };
  if (ok) { s.reps++; s.interval = s.reps === 1 ? 1 : s.reps === 2 ? 3 : Math.round(s.interval * s.ease); s.ease = Math.min(3, s.ease + .1); s.due = now + s.interval * DAY; }
  else { s.lapses++; s.reps = 0; s.interval = 0; s.ease = Math.max(1.3, s.ease - .2); s.due = now + 10 * 60e3; }
  return { ...p, srs: s, attempts: p.attempts + 1, solved: p.solved + (ok ? 1 : 0), done: p.done || (ok && s.interval >= 21) };
}
export const isDue = (p, now = Date.now()) => !p.done && p.srs.due <= now;
export const status = p => p.done ? "Learned" : p.attempts === 0 ? "New" : "Learning";
export const dueText = (p, now = Date.now()) => p.done ? "–" : p.srs.due <= now ? "Due now" : p.srs.due - now < DAY ? "Later today" : `in ${Math.round((p.srs.due - now) / DAY)} d`;
