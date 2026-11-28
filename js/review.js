// Objective move review: all labels derive from engine evaluations using the thresholds below.
import { Chess } from "./chesslib.js";
export const DEPTH = 12;
export const THRESH = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20, greatGap: 15, brilliantMaxBefore: 90, brilliantMinAfter: 45, sacrifice: 2 };
export const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); // win chance % for White (Lichess curve)
export const score = l => !l ? 0 : l.mate != null ? (l.mate > 0 ? 2000 : -2000) : l.cp;
export const posScore = p => p?.terminal !== undefined ? p.terminal : score(p?.lines?.[0]);
export const moverWp = (s, color) => color === "w" ? wp(s) : 100 - wp(s);
export const accuracyOf = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
export const fmtEval = l => !l ? "–" : l.mate != null ? (l.mate > 0 ? "#" : "-#") + Math.abs(l.mate) : (l.cp > 0 ? "+" : "") + (l.cp / 100).toFixed(1);
export const fmtPos = p => p?.terminal !== undefined ? (p.terminal === 0 ? "½-½" : p.terminal > 0 ? "1-0" : "0-1") : fmtEval(p?.lines?.[0]);
// Phase of the position before move i: endgame when total non-pawn material <= 20; opening = first 10 moves of each side; else middlegame.
export function phaseOf(fen, i) { let t = 0; for (const ch of fen.split(" ")[0]) t += { n: 3, b: 3, r: 5, q: 9 }[ch.toLowerCase()] || 0; return t <= 20 ? "e" : i < 20 ? "o" : "m"; }
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, NAME = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
export const uciToSan = (fen, u) => { try { return new Chess(fen).move(mv(u)).san; } catch { return u; } };
export function pvToSan(fen, pv, max = 8) {
  const out = [];
  try { const g = new Chess(fen); for (const u of pv.slice(0, max)) out.push(g.move(mv(u)).san); } catch {}
  return out;
}
export function fmtPv(fen, sans) {
  const f = fen.split(" "); let n = +f[5] || 1, white = f[1] === "w", s = "";
  sans.forEach((m, i) => { if (white) s += `${n}. `; else if (i === 0) s += `${n}… `; s += m + " "; if (!white) n++; white = !white; });
  return s.trim();
}
const material = (g, me) => { let s = 0; for (const r of g.board()) for (const p of r) if (p) s += (p.color === me ? 1 : -1) * VAL[p.type]; return s; };
// A sacrifice: after the move, the opponent's best capture (and our best recapture) leaves us at least 2 pawns down vs. before.
function isSacrifice(fenBefore, m) {
  try {
    const g = new Chess(fenBefore), me = g.turn(), base = material(g, me); g.move(mv(m.from + m.to + (m.promotion || "")));
    let worst = material(g, me);
    for (const c of g.moves({ verbose: true }).filter(x => x.captured)) {
      const h = new Chess(g.fen()); h.move(c.san); let best = material(h, me);
      for (const r of h.moves({ verbose: true }).filter(x => x.captured)) { const k = new Chess(h.fen()); k.move(r.san); best = Math.max(best, material(k, me)); }
      worst = Math.min(worst, best);
    }
    return worst - base <= -THRESH.sacrifice;
  } catch { return false; }
}
function explain(m, before, after, hist) {
  const you = m.color === "w" ? "White" : "Black", p = [];
  const bl = before.lines?.[0], al = after?.lines?.[0], sign = m.color === "w" ? 1 : -1;
  if (["Inaccuracy", "Mistake", "Blunder"].includes(m.cls)) {
    p.push(`Your winning chances dropped from ${m.wpBefore.toFixed(0)}% to ${m.wpAfter.toFixed(0)}%. The engine preferred ${m.bestSan}.`);
    if (bl?.mate != null && bl.mate * sign > 0) p.push(`You missed a forced mate in ${Math.abs(bl.mate)}.`);
    if (al?.mate != null && al.mate * sign < 0) p.push(`It allows a forced mate in ${Math.abs(al.mate)}.`);
    try { const r = new Chess(hist.after).move(mv(al.pv[0])); if (r.captured) p.push(`It allows ${r.san}, winning a ${NAME[r.captured]}.`); } catch {}
  } else if (m.cls === "Brilliant") p.push(`A sound sacrifice: material is given up, yet the engine keeps ${you} at ${m.wpAfter.toFixed(0)}% winning chances.`);
  else if (m.cls === "Great") p.push(`The only strong move: the next-best alternative is at least ${THRESH.greatGap}% worse in winning chances.`);
  else if (m.cls === "Best") p.push("Matches the engine’s top choice.");
  else p.push(`Close to the engine’s best (${m.bestSan}); it cost ${m.loss.toFixed(1)}% winning chances.`);
  return p.join(" ");
}
export function reviewGame(hist, positions) {
  return hist.map((h, i) => {
    const before = positions[i], after = positions[i + 1], color = h.color, played = h.from + h.to + (h.promotion || "");
    const best = before.lines?.[0], bestUci = best?.pv?.[0], sB = posScore(before), sA = posScore(after);
    const wpB = moverWp(sB, color), wpA = moverWp(sA, color), loss = Math.max(0, wpB - wpA);
    const clip = s => Math.max(-1000, Math.min(1000, color === "w" ? s : -s));
    const isBest = played === bestUci, second = before.lines?.[1]; let cls;
    if (isBest) {
      cls = "Best";
      if (second && wpB - moverWp(score(second), color) >= THRESH.greatGap) cls = "Great";
    } else cls = loss <= THRESH.excellent ? "Excellent" : loss <= THRESH.good ? "Good" : loss <= THRESH.inaccuracy ? "Inaccuracy" : loss <= THRESH.mistake ? "Mistake" : "Blunder";
    if ((isBest || loss <= THRESH.excellent) && wpB <= THRESH.brilliantMaxBefore && wpA >= THRESH.brilliantMinAfter && isSacrifice(h.before, h)) cls = "Brilliant";
    const r = { i, ply: i + 1, phase: phaseOf(h.before, i), color, san: h.san, uci: played, cls, loss, wpBefore: wpB, wpAfter: wpA, cpLoss: Math.max(0, clip(sB) - clip(sA)), acc: accuracyOf(loss),
      evalBefore: sB, evalAfter: sA, bestUci, bestSan: bestUci ? uciToSan(h.before, bestUci) : h.san, bestPv: best ? pvToSan(h.before, best.pv, 6) : [] };
    r.why = explain(r, before, after, h); return r;
  });
}
export const CLASSES = ["Brilliant", "Great", "Best", "Excellent", "Good", "Inaccuracy", "Mistake", "Blunder"];
export function summarize(reviews) {
  const side = c => { const ms = reviews.filter(r => r.color === c), avg = k => ms.length ? ms.reduce((a, r) => a + r[k], 0) / ms.length : 0;
    return { moves: ms.length, accuracy: avg("acc"), acpl: avg("cpLoss"), counts: Object.fromEntries(CLASSES.map(k => [k, ms.filter(r => r.cls === k).length])),
    phase: Object.fromEntries(["o", "m", "e"].map(k => { const p = ms.filter(r => r.phase === k); return [k, { n: p.length, acc: p.length ? p.reduce((x, r) => x + r.acc, 0) / p.length : 0, acpl: p.length ? p.reduce((x, r) => x + r.cpLoss, 0) / p.length : 0 }]; })) }; };
  return { w: side("w"), b: side("b") };
}
