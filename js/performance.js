// Performance rating (FIDE method, from results) and phase-level estimates (from engine centipawn loss).
export const ELO_PER_LN = 700;      // assumption: rough rule of thumb, NOT a calibrated model
export const MIN_PHASE_MOVES = 30, MIN_RATED_GAMES = 5;
export const fideDp = p => -400 * Math.log10(1 / Math.min(.99, Math.max(.01, p)) - 1);
const SRC = { lichess: "Lichess", chesscom: "Chess.com", manual: "PGN" };
export function groups(gs) {
  const m = new Map(); for (const g of gs) { const k = g.source + "|" + g.speed; (m.get(k) || m.set(k, []).get(k)).push(g); }
  return [...m].map(([key, games]) => ({ key, games, label: `${SRC[games[0].source]} · ${games[0].speed[0].toUpperCase() + games[0].speed.slice(1)}` })).sort((a, b) => b.games.length - a.games.length);
}
export function resultsPerf(gs) {
  const r = gs.filter(g => g.outcome && g.oppElo); if (!r.length) return null;
  const pts = r.reduce((a, g) => a + (g.outcome === "win" ? 1 : g.outcome === "draw" ? .5 : 0), 0), n = r.length, avg = r.reduce((a, g) => a + g.oppElo, 0) / n, p = pts / n;
  return { n, score: p, avgOpp: Math.round(avg), rating: Math.round(avg + fideDp(p)) };
}
export function ownRating(gs) {
  const rs = gs.filter(g => g.color).map(g => g.color === "white" ? g.whiteElo : g.blackElo).filter(Boolean);
  return rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) / rs.length) : null;
}
export function phaseStats(revs) { // revs: compact per-move records {p, l, a} for the user's moves
  const o = { o: { n: 0, l: 0, a: 0 }, m: { n: 0, l: 0, a: 0 }, e: { n: 0, l: 0, a: 0 } }, t = { n: 0, l: 0 };
  for (const r of revs) { const x = o[r.p]; if (!x) continue; x.n++; x.l += r.l; x.a += r.a; t.n++; t.l += r.l; }
  for (const k in o) { o[k].acpl = o[k].n ? o[k].l / o[k].n : 0; o[k].acc = o[k].n ? o[k].a / o[k].n : 0; }
  o.all = { n: t.n, acpl: t.n ? t.l / t.n : 0 }; return o;
}
export function phaseRatings(anchor, ps) {
  const out = {}, all = Math.max(5, ps.all.acpl);
  for (const k of ["o", "m", "e"]) {
    const x = ps[k]; if (x.n < MIN_PHASE_MOVES) { out[k] = null; continue; }
    const d = Math.max(-400, Math.min(400, ELO_PER_LN * Math.log(all / Math.max(5, x.acpl))));
    out[k] = { rating: Math.max(400, Math.min(3000, Math.round(anchor + d))), delta: Math.round(d) };
  }
  return out;
}
