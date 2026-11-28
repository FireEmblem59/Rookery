// Plain-language reasons why a line is good, derived from the position (no guessing): mate, material, free pieces, forks, checks, promotion.
import { Chess } from "./chesslib.js";
const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, N = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const mat = (g, me) => { let s = 0; for (const r of g.board()) for (const p of r) if (p) s += (p.color === me ? 1 : -1) * V[p.type]; return s; };
const flip = fen => { const f = fen.split(" "); f[1] = f[1] === "w" ? "b" : "w"; f[3] = "-"; return f.join(" "); };
export function explainLine(fen, ucis, info = {}) {
  const ideas = [], marks = []; let g, me, first = null, n = 0, mate = false;
  try { g = new Chess(fen); me = g.turn(); } catch { return { ideas, marks }; }
  const start = mat(g, me), mats = [];
  for (const u of ucis.slice(0, 6)) { let m; try { m = g.move(mv(u)); } catch { break; } if (!first) first = { m, fen: g.fen() }; n++; mats.push(mat(g, me)); if (g.isCheckmate()) mate = true; }
  if (!first) return { ideas, marks };
  const m = first.m, end = n >= 2 ? (n % 2 ? n - 1 : n) : 1, gain = mats[end - 1] - start, check = m.san.includes("+");
  if (mate) ideas.push(info.mateIn ? `Forces checkmate in ${info.mateIn}: every reply loses.` : "Delivers checkmate.");
  else if (gain >= 2) ideas.push(`Wins material: after the sequence you are ${gain} points ahead (pawn = 1, knight or bishop = 3, rook = 5, queen = 9).`);
  let recap = []; try { recap = new Chess(first.fen).moves({ verbose: true }).filter(x => x.captured && x.to === m.to); } catch {}
  if (m.captured) ideas.push(recap.length ? `Captures a ${N[m.captured]} on ${m.to}.` : `Captures a ${N[m.captured]} on ${m.to} that cannot be taken back.`);
  if (check && !mate) ideas.push("Gives check, so the opponent has to deal with the king first.");
  if (!recap.length || V[m.piece] <= 1) { try {
    const t = new Chess(flip(first.fen)).moves({ square: m.to, verbose: true }).filter(x => x.captured && V[x.captured] >= 3), seen = new Map(t.map(x => [x.to, x.captured]));
    if (seen.size >= 2 || (check && seen.size >= 1)) { ideas.push(`Fork: the ${N[m.promotion || m.piece]} attacks ${[...seen].map(([sq, p]) => `the ${N[p]} on ${sq}`).join(" and ")}${check ? " while giving check" : ""}, so something has to fall.`); for (const sq of seen.keys()) marks.push({ sq, cls: "target" }); }
  } catch {} }
  if (m.promotion) ideas.push(`Promotes the pawn to a ${N[m.promotion]}.`);
  if (!ideas.length) ideas.push(info.defense ? "A defensive move: it stops the opponent’s best idea, which the alternatives allow." : "A quiet but accurate move: it keeps your position healthy while the alternatives give something away.");
  return { ideas: ideas.slice(0, 4), marks };
}
