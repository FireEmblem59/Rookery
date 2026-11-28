// Opening repertoire = graph of positions (transpositions merge). The user's own moves become spaced-repetition items.
export const fenKey = fen => fen.split(" ").slice(0, 3).join(" ");
export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", ROOT = fenKey(START);
export const newRep = (name, color, folder = "") => ({ id: "rep-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, color, folder, createdAt: Date.now(), positions: {}, items: {} });
export function addEdge(rep, fenBefore, fenAfter, mv) {
  const k = fenKey(fenBefore), pos = rep.positions[k] ||= { moves: [] }; let e = pos.moves.find(m => m.uci === mv.uci);
  if (e) return { e, added: false };
  e = { uci: mv.uci, san: mv.san, to: fenKey(fenAfter) }; pos.moves.push(e); rep.positions[e.to] ||= { moves: [] }; return { e, added: true };
}
export function pruneRep(rep) {
  const seen = new Set([ROOT]), q = [ROOT];
  while (q.length) { const k = q.pop(); for (const m of rep.positions[k]?.moves || []) if (!seen.has(m.to)) { seen.add(m.to); q.push(m.to); } }
  for (const k of Object.keys(rep.positions)) if (!seen.has(k)) delete rep.positions[k];
  for (const k of Object.keys(rep.items)) if (!seen.has(k)) delete rep.items[k];
  rep.positions[ROOT] ||= { moves: [] };
}
export const userKeys = rep => Object.keys(rep.positions).filter(k => k.split(" ")[1] === rep.color && rep.positions[k].moves.length);
export function bfsPath(rep, target) { // list of edges from the start position to `target`, or null
  if (target === ROOT) return []; const prev = new Map([[ROOT, null]]), q = [ROOT];
  while (q.length) { const k = q.shift();
    for (const m of rep.positions[k]?.moves || []) { if (prev.has(m.to)) continue; prev.set(m.to, { from: k, e: m });
      if (m.to === target) { const path = []; let c = target; while (prev.get(c)) { const p = prev.get(c); path.unshift(p.e); c = p.from; } return path; } q.push(m.to); } }
  return null;
}
export const fmtLine = sans => sans.map((s, i) => i % 2 ? s : `${i / 2 + 1}. ${s}`).join(" ");
export const newItem = () => ({ srs: { ease: 2.5, interval: 0, due: 0, reps: 0, lapses: 0 }, attempts: 0, solved: 0, done: false });
export function repStats(rep, now = Date.now()) {
  const ks = userKeys(rep); let learned = 0, due = 0, fresh = 0, att = 0, sol = 0, lapses = 0;
  for (const k of ks) { const it = rep.items[k]; if (!it) { fresh++; due++; continue; }
    att += it.attempts; sol += it.solved; lapses += it.srs.lapses; if (it.done) learned++; else if (it.srs.due <= now) due++; if (it.attempts === 0) fresh++; }
  return { user: ks.length, total: Object.keys(rep.positions).length, learned, due, fresh, att, sol, lapses };
}
// ---- PGN with variations and comments ----
const TOK = /\{[^}]*\}|;[^\n]*|\(|\)|\$\d+|\d+\.(?:\.\.)?|1\/2-1\/2|1-0|0-1|\*|[^\s(){};$]+/g;
export function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(TOK)) { const s = m[0];
    if (s[0] === "{" || s[0] === ";") { const v = s.slice(1, s[0] === "{" ? -1 : undefined).replace(/\[%[^\]]*\]/g, "").trim(); if (v) out.push({ t: "c", v }); }
    else if (s === "(" || s === ")") out.push({ t: s });
    else if (/^(\$\d+|\d+\.(\.\.)?|1\/2-1\/2|1-0|0-1|\*)$/.test(s)) continue;
    else out.push({ t: "m", v: s.replace(/[!?]+$/, "").replace(/^0-0-0/, "O-O-O").replace(/^0-0/, "O-O") }); }
  return out;
}
// Adds every move of every game (main lines and variations) to `rep`. Games with a custom start position are skipped.
export function importPgn(text, Chess, rep) {
  const t = text.replace(/\r\n?/g, "\n").trim(), games = /\[Event\s/.test(t) ? t.split(/\n\s*\n(?=\[Event )/) : t.split(/\n\s*\n/);
  let added = 0, n = 0, skipped = 0;
  for (const g of games) {
    if (!g.trim()) continue; if (/^\s*\[(FEN|SetUp)\s/mi.test(g)) { skipped++; continue; }
    const toks = tokenize(g.replace(/^\s*\[[^\]]*\]\s*$/gm, "")); if (!toks.some(x => x.t === "m")) { skipped++; continue; }
    let chess = new Chess(), prevFen = null, last = null, ok = true; const stack = [];
    for (const x of toks) {
      if (x.t === "m") { const before = chess.fen(); let mv = null; try { mv = chess.move(x.v); } catch {} if (!mv) { ok = false; break; }
        const r = addEdge(rep, before, chess.fen(), { uci: mv.from + mv.to + (mv.promotion || ""), san: mv.san }); if (r.added) added++; last = r.e; prevFen = before; }
      else if (x.t === "(") { if (last && prevFen) { stack.push({ chess, last, prevFen }); chess = new Chess(prevFen); } }
      else if (x.t === ")") { const f = stack.pop(); if (f) ({ chess, last, prevFen } = f); }
      else if (last) last.comment = last.comment ? last.comment + " " + x.v : x.v; else (rep.positions[ROOT] ||= { moves: [] }).comment = x.v;
    }
    n++; if (!ok) skipped++;
  }
  return { added, games: n, skipped };
}
// Exports a repertoire as one PGN game with variations and comments (importable by any chess software).
export function exportPgn(rep) {
  let n = 0; const clean = c => c.replace(/[{}]/g, ""), tok = (m, ply, force) => `${ply % 2 === 0 ? `${ply / 2 + 1}. ` : force ? `${(ply - 1) / 2 + 1}... ` : ""}${m.san}${m.comment ? ` {${clean(m.comment)}}` : ""} `;
  const line = (key, ply, force, first) => { let out = "", k = key, p = ply, f = force, once = first;
    for (;;) { const ms = once ? [once] : rep.positions[k]?.moves || []; if (!ms.length || p > 60 || n++ > 3000) break; const [m0, ...alts] = ms; out += tok(m0, p, f);
      for (const a of alts) out += `(${line(k, p, true, a).trim()}) `; f = alts.length > 0; k = m0.to; p++; once = null; } return out; };
  const d = new Date().toISOString().slice(0, 10).replaceAll("-", ".");
  return `[Event "${rep.name.replace(/"/g, "'")}"]\n[Site "Rookery"]\n[Date "${d}"]\n[White "${rep.color === "w" ? "Me" : "Opponent"}"]\n[Black "${rep.color === "b" ? "Me" : "Opponent"}"]\n[Result "*"]\n\n${line(ROOT, 0, false).trim()} *\n`;
}
