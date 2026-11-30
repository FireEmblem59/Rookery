// Phase 6: pure statistics, weakness detection and training-plan logic (no browser or chess.js needed).
import { parseHeaders } from "./pgn.js";
import { phaseStats, MIN_PHASE_MOVES } from "./performance.js";
import { repStats } from "./repertoire.js";
export const fam = n => String(n || "").split(":")[0].trim();
export const wpOf = s => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * s)) - 1);
const PH = { o: "opening", m: "middlegame", e: "endgame" };
export function plies(g) { let n = 0; for (const m of g.pgn.replace(/^\s*\[.*\]\s*$/gm, "").replace(/\{[^}]*\}/g, "").matchAll(/(\d+)\./g)) n = Math.max(n, +m[1]); return n; } // full moves
export function duration(g) { // seconds, only when the PGN has start/end timestamps (Chess.com)
  const h = parseHeaders(g.pgn); if (!h.StartTime || !h.EndTime || !h.Date) return null;
  const t = (d, tm) => Date.parse(`${d.replaceAll(".", "-")}T${tm}Z`), s = t(h.Date, h.StartTime), e = t(h.EndDate || h.Date, h.EndTime), d = (e - s) / 1000;
  return d > 0 && d < 86400 ? d : null;
}
export function ending(g) {
  const t = (parseHeaders(g.pgn).Termination || "").toLowerCase();
  if (/time|forfeit/.test(t)) return "Time"; if (/resign/.test(t)) return "Resignation"; if (/checkmate/.test(t)) return "Checkmate"; if (/abandon/.test(t)) return "Abandoned";
  if (/stalemate|repetition|agreed|insufficient|draw/.test(t) || g.outcome === "draw") return "Draw"; return "Normal (mate or resignation)";
}
export const oppBucket = g => { const own = g.color === "white" ? g.whiteElo : g.blackElo; if (!own || !g.oppElo) return null; const d = g.oppElo - own; return d <= -100 ? "Lower rated (100+ below)" : d >= 100 ? "Higher rated (100+ above)" : "Similar (within 100)"; };
export const openingOf = g => g.book?.name ? fam(g.book.name) : g.opening ? fam(g.opening) : "Unknown";
export function breakdown(gs, keyFn) {
  const m = new Map();
  for (const g of gs) { if (!g.outcome) continue; const k = keyFn(g); if (k == null) continue; const e = m.get(k) || { key: k, n: 0, w: 0, d: 0, l: 0 }; e.n++; e[g.outcome[0]]++; m.set(k, e); }
  return [...m.values()].map(e => ({ ...e, score: (e.w + e.d / 2) / e.n })).sort((a, b) => b.n - a.n);
}
export const ratingSeries = gs => gs.filter(g => g.color && g.ts).map(g => ({ ts: g.ts, r: g.color === "white" ? g.whiteElo : g.blackElo, opp: g.opp, res: g.outcome })).filter(p => p.r).sort((a, b) => a.ts - b.ts);
export function gameMetrics(g, a) { // accuracy of YOUR moves + how good/bad your position ever got (win chance %)
  const c = g.color === "white" ? "w" : "b", mv = (a.rev || []).filter(m => m.c === c); let peak = 0, low = 100;
  for (const p of a.positions || []) { if (!p) continue; const l = p.lines?.[0], s = p.terminal !== undefined ? p.terminal : !l ? 0 : l.mate != null ? (l.mate > 0 ? 2000 : -2000) : l.cp, w = wpOf(s), mine = c === "w" ? w : 100 - w; peak = Math.max(peak, mine); low = Math.min(low, mine); }
  return { acc: mv.length ? mv.reduce((s, m) => s + m.a, 0) / mv.length : null, peak, low, moves: mv.length };
}
export function trend(metrics) { // last 10 analyzed games vs the 10 before
  const ms = metrics.filter(x => x.m.acc != null).sort((a, b) => a.g.ts - b.g.ts); if (ms.length < 6) return null;
  const avg = l => l.reduce((s, x) => s + x.m.acc, 0) / l.length, n = Math.min(10, Math.floor(ms.length / 2)), recent = ms.slice(-n), prev = ms.slice(-2 * n, -n);
  return { n, recent: avg(recent), prev: avg(prev), delta: avg(recent) - avg(prev) };
}
export function findWeaknesses({ games, metrics, revs, puzzles }) {
  const out = [], add = (id, sev, title, detail, actions, task) => out.push({ id, sev: Math.round(Math.max(5, Math.min(100, sev))), title, detail, actions, task });
  const decided = games.filter(g => g.outcome), tot = decided.reduce((a, g) => a + (g.outcome === "win" ? 1 : g.outcome === "draw" ? .5 : 0), 0), overall = decided.length ? tot / decided.length : .5;
  const ps = phaseStats(revs), all = ps.all.acpl, P = k => `#/puzzles/${k}`;
  const phaseAct = { o: [["Train your openings", "#/openings"], ["Opening-mistake puzzles", P("opening")]], m: [["Tactics puzzles", P("tactic")]], e: [["Endgame puzzles", P("endgame")]] };
  const phaseTask = { o: { title: "Review 15 opening positions", kind: "op", target: 15, href: "#/openings" }, m: { title: "Solve 10 tactics puzzles", kind: "puz", tag: "tactic", target: 10, href: P("tactic") }, e: { title: "Solve 10 endgame puzzles", kind: "puz", tag: "endgame", target: 10, href: P("endgame") } };
  const act = l => l.map(([label, href]) => ({ label, href }));
  if (all > 0) {
    const c = ["o", "m", "e"].filter(k => ps[k].n >= MIN_PHASE_MOVES).map(k => ({ k, r: ps[k].acpl / all })).sort((a, b) => b.r - a.r)[0];
    if (c && c.r >= 1.25) add("phase-" + c.k, 30 + (c.r - 1) * 80, `Your ${PH[c.k]} is your weakest phase`, `You lose about ${ps[c.k].acpl.toFixed(0)} centipawns per move there, versus ${all.toFixed(0)} overall (${ps[c.k].n} moves analyzed).`, act(phaseAct[c.k]), { id: "t-phase-" + c.k, ...phaseTask[c.k] });
    const br = ["o", "m", "e"].map(k => { const n = revs.filter(r => r.p === k).length; return { k, n, rate: n >= MIN_PHASE_MOVES ? revs.filter(r => r.p === k && r.k === "Blunder").length / n * 100 : 0 }; }).sort((a, b) => b.rate - a.rate)[0];
    if (br && br.rate >= 3) add("blunder-" + br.k, 25 + br.rate * 8, `Frequent blunders in the ${PH[br.k]}`, `About ${br.rate.toFixed(1)} blunders per 100 moves in the ${PH[br.k]}.`, act([["Tactics puzzles", P("tactic")], ["Defensive puzzles", P("defense")]]), { id: "t-blunder", title: "Solve 10 defensive puzzles", kind: "puz", tag: "defense", target: 10, href: P("defense") });
  }
  const col = breakdown(decided, g => g.color), w = col.find(x => x.key === "white"), b = col.find(x => x.key === "black");
  if (w && b && w.n >= 8 && b.n >= 8 && Math.abs(w.score - b.score) >= .15) { const weak = w.score < b.score ? "White" : "Black", x = w.score < b.score ? w : b, y = w.score < b.score ? b : w;
    add("color", 20 + Math.abs(w.score - b.score) * 150, `Weaker with ${weak}`, `${Math.round(x.score * 100)}% with ${weak} versus ${Math.round(y.score * 100)}% with the other color.`, act([["Train your openings", "#/openings"]]), { id: "t-color", title: `Drill your ${weak} openings`, kind: "op", target: 15, href: "#/openings" }); }
  for (const o of breakdown(decided, openingOf).filter(x => x.key !== "Unknown" && x.n >= 4 && x.score <= .35).slice(0, 2))
    add("open-" + o.key, 30 + (.5 - o.score) * 100, `Struggling in the ${o.key}`, `${Math.round(o.score * 100)}% score in ${o.n} games (${o.w} W, ${o.d} D, ${o.l} L).`, act([[`Study the ${o.key}`, `#/openings/lib/${encodeURIComponent(o.key)}`], ["Opening-mistake puzzles", P("opening")]]), { id: "t-open-" + o.key, title: `Add ${o.key} lines to your repertoire and drill them`, kind: "op", target: 10, href: `#/openings/lib/${encodeURIComponent(o.key)}` });
  const won = metrics.filter(x => x.m.peak >= 80); if (won.length >= 4) { const bad = won.filter(x => x.g.outcome !== "win").length / won.length;
    if (bad >= .35) add("convert", 30 + bad * 70, "Difficulty converting winning positions", `You had a clearly winning position in ${won.length} analyzed games but won only ${won.filter(x => x.g.outcome === "win").length}.`, act([["Missed-win puzzles", P("win")]]), { id: "t-convert", title: "Solve 10 ‘missed win’ puzzles", kind: "puz", tag: "win", target: 10, href: P("win") }); }
  const sp = breakdown(decided, g => g.speed).find(x => x.n >= 8 && x.score <= overall - .15);
  if (sp) add("speed-" + sp.key, 20 + (overall - sp.score) * 100, `Weaker in ${sp.key} games`, `${Math.round(sp.score * 100)}% in ${sp.key} versus ${Math.round(overall * 100)}% overall.`, act([["Analyze more games", "#/games"]]), { id: "t-speed", title: `Analyze 5 of your ${sp.key} games`, kind: "games", target: 5, href: "#/games" });
  const lo = breakdown(decided, oppBucket).find(x => x.key.startsWith("Lower") && x.n >= 6 && x.score < .6);
  if (lo) add("lower", 25 + (.6 - lo.score) * 100, "Dropping points against lower-rated players", `Only ${Math.round(lo.score * 100)}% against players rated 100+ below you (${lo.n} games).`, act([["Tactics puzzles", P("tactic")]]), { id: "t-lower", title: "Solve 10 tactics puzzles", kind: "puz", tag: "tactic", target: 10, href: P("tactic") });
  const tp = puzzles.filter(p => p.tags.includes("mate") || p.tags.includes("tactic")).length;
  if (puzzles.length >= 6 && tp / puzzles.length >= .4) add("tactics", 25 + tp / puzzles.length * 50, "You often miss tactics", `${tp} of your ${puzzles.length} puzzles are missed tactics or checkmates.`, act([["Tactics puzzles", P("tactic")], ["Checkmate puzzles", P("mate")]]), { id: "t-tactics", title: "Solve 10 tactics puzzles", kind: "puz", tag: "tactic", target: 10, href: P("tactic") });
  return out.sort((a, b) => b.sev - a.sev);
}
export function weekDays(now = Date.now()) { const d = new Date(now), mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * 864e5; return [...Array(7)].map((_, i) => new Date(mon + i * 864e5).toISOString().slice(0, 10)); }
export function buildPlan({ weak, puzzles, reps, unanalyzed, analyzedWeek, puzLog = {}, opLog = {}, now = Date.now() }) {
  const days = weekDays(now), pz = { a: 0, tags: {} }; let op = 0;
  for (const d of days) { pz.a += puzLog[d]?.a || 0; for (const [t, n] of Object.entries(puzLog[d]?.tags || {})) pz.tags[t] = (pz.tags[t] || 0) + n; op += opLog[d]?.a || 0; }
  const prog = t => t.kind === "puz" ? (t.tag ? pz.tags[t.tag] || 0 : pz.a) : t.kind === "op" ? op : analyzedWeek, items = [];
  const push = t => { if (!items.some(x => x.id === t.id || (x.tag && x.tag === t.tag && x.kind === t.kind))) items.push({ ...t, done: prog(t) }); };
  for (const w of weak.slice(0, 3)) if (w.task) push({ ...w.task, why: w.title });
  const duePz = puzzles.filter(p => !p.done && p.srs.due <= now).length, dueOp = reps.reduce((a, r) => a + repStats(r, now).due, 0);
  if (duePz) push({ id: "due-pz", title: "Clear your due puzzles", kind: "puz", target: Math.min(10, duePz), href: "#/puzzles", why: `${duePz} due now` });
  if (dueOp) push({ id: "due-op", title: "Review your due opening positions", kind: "op", target: Math.min(15, dueOp), href: "#/openings", why: `${dueOp} due now` });
  if (unanalyzed > 0) push({ id: "analyze", title: `Analyze ${Math.min(5, unanalyzed)} more recent games`, kind: "games", target: Math.min(5, unanalyzed), href: "#/games", why: "More analyzed games make this plan more accurate" });
  return { days, items: items.slice(0, 6) };
}
// Tasks the user writes themselves. A task is weekly (repeat) or belongs to one week; progress is kept per week.
export const customForWeek = (tasks, weekKey) => tasks.filter(t => t.repeat || t.week === weekKey).map(t => ({ ...t, done: t.prog?.[weekKey] || 0 }));
