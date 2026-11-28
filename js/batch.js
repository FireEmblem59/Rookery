import { getEngine, prepare, analyzePositions, persist } from "./analyzer.js";
import { reviewGame } from "./review.js";
import { toast } from "./ui.js";
// One analysis job for the whole app: it keeps running while you browse other pages. Finished games are saved as they complete.
export const job = { running: false, cancel: false, i: 0, total: 0, frac: 0, label: "", result: null, error: "" };
const subs = new Set();
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
const emit = () => { window.__batchText = job.running ? `Analyzing ${Math.min(job.i + 1, job.total)}/${job.total}` : ""; window.dispatchEvent(new CustomEvent("batch-status")); subs.forEach(f => f(job)); };
export function cancelJob() { job.cancel = true; emit(); }
// games: rows from withUser() (they carry pgn and the user's color). Sequential.
export async function start(games) {
  if (job.running) return false;
  Object.assign(job, { running: true, cancel: false, i: 0, total: games.length, frac: 0, label: "Loading engine…", result: null, error: "" }); emit();
  let done = 0, failed = 0, puzzles = 0;
  try {
    const engine = await getEngine();
    for (let i = 0; i < games.length && !job.cancel; i++) {
      const g = games[i]; Object.assign(job, { i, frac: 0, label: g.opp ? "vs " + g.opp : `${g.white} vs ${g.black}` }); emit();
      try {
        const prep = prepare(g); if (!prep) { failed++; continue; }
        const pos = await analyzePositions(prep, engine, { stop: () => job.cancel, onProgress: (k, t) => { job.frac = k / t; emit(); } }); if (!pos) break;
        puzzles += await persist(g, prep, pos, reviewGame(prep.hist, pos), g.color); done++;
      } catch (e) { console.warn("Batch: game failed", g.id, e); failed++; }
    }
    job.result = { done, failed, puzzles, stopped: job.cancel };
    toast(`${done} game${done === 1 ? "" : "s"} analyzed${job.cancel ? " (stopped)" : ""} · ${puzzles} new puzzle${puzzles === 1 ? "" : "s"}.`, "ok", 6000);
  } catch (e) { job.error = e.message; toast("Analysis could not run: " + e.message, "error", 7000); }
  job.running = false; emit(); return true;
}
