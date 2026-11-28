import { withUser } from "./pgn.js";
// Loads everything the statistics and plan pages need. Opening names and per-move data are computed once and cached in the database.
export async function loadStatsData({ db, store }, onStatus = () => {}) {
  const acc = store.get("accounts", {}), raw = await db.all(), games = withUser(raw, acc), rawMap = new Map(raw.map(g => [g.id, g]));
  const an = new Map((await db.allAnalyses()).map(a => [a.id, a])), puzzles = await db.allPuzzles(), reps = await db.allReps();
  try {
    const ob = await import("./openingbook.js"), book = await ob.getBook(), need = games.filter(g => g.book?.v !== book.version);
    if (need.length) { onStatus(`Identifying openings in ${need.length} games…`);
      for (let i = 0; i < need.length; i++) { const g = need[i], h = ob.identifyGame(book, g); g.book = { v: book.version, eco: h?.eco || "", name: h?.name || "", ply: h?.ply || 0 }; rawMap.get(g.id).book = g.book; if (i % 100 === 99) await new Promise(r => setTimeout(r)); }
      await db.put(need.map(g => rawMap.get(g.id))); }
  } catch (e) { console.warn("opening book unavailable", e); }
  const miss = games.filter(g => g.color && an.has(g.id) && !an.get(g.id).rev);
  if (miss.length) { try { const { ensureProcessed } = await import("./analyzer.js"); for (let i = 0; i < miss.length; i++) { onStatus(`Updating older analyses (${i + 1} of ${miss.length})…`); an.set(miss[i].id, await ensureProcessed(miss[i], an.get(miss[i].id), miss[i].color)); } } catch (e) { console.warn(e); } }
  return { games, an, puzzles, reps };
}
