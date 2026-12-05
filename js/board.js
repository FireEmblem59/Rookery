import { PIECES_SPRITE } from "./pieces.js";
import { config } from "./config.js";
import { lang, tr } from "./i18n.js";
const NAME_FR = { k: "roi", q: "dame", r: "tour", b: "fou", n: "cavalier", p: "pion" }, NAME = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" }, files = "abcdefgh", focusMemo = new Map();
export const setFocus = (id, sq) => focusMemo.set(id, sq);
// Arrows and circles the user draws (right-drag, or left-drag in "arrow mode"). Kept per board and cleared when the position changes.
export const userMarks = new Map(); const UCOL = { green: "#3aa65b", red: "#d64545", blue: "#3b82c4", yellow: "#e8a418" };
const center = (sq, flip) => { const f = files.indexOf(sq[0]), k = +sq[1]; return [(flip ? 7 - f : f) + .5, (flip ? k - 1 : 8 - k) + .5]; };
export function drawUserArrows(el) {
  el.querySelector(":scope > .uarrows")?.remove(); const m = userMarks.get(el.id); if (!m || (!m.arrows.length && !m.circles.length)) return; const flip = el.dataset.flip === "true";
  const defs = Object.entries(UCOL).map(([k, c]) => `<marker id="uah-${k}" markerWidth="4" markerHeight="4" refX="2.4" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4Z" fill="${c}"/></marker>`).join("");
  const arrows = m.arrows.map(a => { const [x1, y1] = center(a.from, flip), [x2, y2] = center(a.to, flip); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${UCOL[a.color]}" stroke-width=".17" stroke-linecap="round" marker-end="url(#uah-${a.color})"/>`; }).join("");
  const circles = m.circles.map(c => { const [x, y] = center(c.sq, flip); return `<circle cx="${x}" cy="${y}" r=".43" fill="none" stroke="${UCOL[c.color]}" stroke-width=".07"/>`; }).join("");
  el.insertAdjacentHTML("beforeend", `<svg class="uarrows" viewBox="0 0 8 8" aria-hidden="true"><defs>${defs}</defs>${circles}${arrows}</svg>`);
}
export function clearUserMarks(el) { if (userMarks.delete(el.id)) drawUserArrows(el); }
export function toggleUserMark(el, from, to, color) { // drawing the same arrow again removes it
  const m = userMarks.get(el.id) || { sig: el.dataset.psig, arrows: [], circles: [] }; userMarks.set(el.id, m);
  if (from === to) { const i = m.circles.findIndex(c => c.sq === from && c.color === color); if (i >= 0) m.circles.splice(i, 1); else m.circles.push({ sq: from, color }); }
  else { const i = m.arrows.findIndex(a => a.from === from && a.to === to && a.color === color); if (i >= 0) m.arrows.splice(i, 1); else m.arrows.push({ from, to, color }); }
  drawUserArrows(el);
}
// Piece art: "cburnett" = the classic Wikipedia/Lichess images in assets/pieces/cburnett/ (run `npm run pieces`); if they are missing the built-in vector set is used.
const ext = config.pieceExt || "svg"; let imgFailed = false;
const useImg = () => (document.documentElement.dataset.pieces || "cburnett") === "cburnett" && !imgFailed;
const vec = t => `<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#p-${t}"/></svg>`;
const pieceHtml = p => useImg() ? `<img class="pimg" src="assets/pieces/cburnett/${p.color}${p.type.toUpperCase()}.${ext}" alt="" draggable="false" data-t="${p.type}">` : vec(p.type);
if (typeof document !== "undefined") document.addEventListener("error", e => { // a missing image switches that piece (and all later ones) to the built-in set
  const t = e.target; if (t.tagName === "IMG" && t.classList.contains("pimg")) { imgFailed = true; const w = document.createElement("div"); w.innerHTML = vec(t.dataset.t); t.replaceWith(w.firstChild); }
}, true);
export function probePieces() { return new Promise(res => { const i = new Image(); i.onload = () => { imgFailed = false; res(true); }; i.onerror = () => res(false); i.src = `assets/pieces/cburnett/wK.${ext}`; }); }
export function boardFromFen(fen) { // lets static pictures (login screen) use renderBoard without chess.js
  const rows = fen.split(" ")[0].split("/").map(r => { const o = []; for (const ch of r) { if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) o.push(null); else o.push({ type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? "w" : "b" }); } return o; });
  return { board: () => rows };
}
// Renders a chess.js position. The 64 squares are created once and only changed squares are updated (keeps focus, less DOM churn).
// marks: [{sq, cls}] -> mk-bad / mk-good (flash), mk-hint (ring), mk-target (ring on attacked pieces)
export function renderBoard(el, { chess, flip = false, last = null, arrow = null, selected = null, targets = [], badge = null, marks = [] }) {
  if (!document.getElementById("pieces-sprite")) document.body.insertAdjacentHTML("beforeend", PIECES_SPRITE);
  if (el.dataset.flip !== String(flip) || el.querySelectorAll(".sq").length !== 64) {
    let h = ""; for (let r = 0; r < 8; r++) { h += '<div class="rw" role="row">'; for (let f = 0; f < 8; f++) { const rr = flip ? 7 - r : r, ff = flip ? 7 - f : f; h += `<div class="sq" data-sq="${files[ff] + (8 - rr)}" role="gridcell"></div>`; } h += "</div>"; }
    el.innerHTML = h; el.dataset.flip = String(flip); el.setAttribute("role", "grid"); el.setAttribute("aria-label", tr("Chessboard. Use the arrow keys to move between squares and Enter to select or move."));
  }
  const rows = chess.board(), fs = focusMemo.get(el.id) || (flip ? "e8" : "e1"), im = useImg(), psig = rows.map(r => r.map(p => p ? p.color + p.type : "-").join("")).join("/");
  el.querySelectorAll(".sq").forEach((d, i) => {
    const sq = d.dataset.sq, ff = files.indexOf(sq[0]), rr = 8 - +sq[1], p = rows[rr][ff], r = Math.floor(i / 8), f = i % 8, hit = targets.includes(sq), b = badge && badge.sq === sq ? badge : null;
    const cls = ["sq", (rr + ff) % 2 ? "dk" : "lt", last && (last.from === sq || last.to === sq) ? "last" : "", selected === sq ? "sel" : "", hit ? "tgt" : "", p && hit ? "cap" : "", ...marks.filter(m => m.sq === sq).map(m => "mk-" + m.cls)].filter(Boolean).join(" ");
    const fr = lang() === "fr", label = fr ? `${sq}, ${p ? `${NAME_FR[p.type]} ${p.color === "w" ? "blanc" : "noir"}` : "vide"}${selected === sq ? ", sélectionnée" : ""}${hit ? ", coup légal" : ""}`
      : `${sq}, ${p ? `${p.color === "w" ? "white" : "black"} ${NAME[p.type]}` : "empty"}${selected === sq ? ", selected" : ""}${hit ? ", legal move" : ""}`;
    const sig = [cls, label, p ? p.color + p.type : "", b ? b.text + b.cls : "", f === 0, r === 7, sq === fs, im].join("|");
    if (d.dataset.sig === sig) return; d.dataset.sig = sig; d.className = cls; d.setAttribute("aria-label", label); d.tabIndex = sq === fs ? 0 : -1;
    d.innerHTML = (f === 0 ? `<i class="rk">${8 - rr}</i>` : "") + (r === 7 ? `<i class="fl">${files[ff]}</i>` : "") + (p ? `<span class="pc ${p.color}">${pieceHtml(p)}</span>` : "") + (b ? `<b class="cb cls-${b.cls}" aria-hidden="true">${b.text}</b>` : "");
  });
  el.querySelector(":scope > .arrow")?.remove();
  if (arrow) { const c = sq => { const f = files.indexOf(sq[0]), k = +sq[1]; return [(flip ? 7 - f : f) + .5, (flip ? k - 1 : 8 - k) + .5]; }, [x1, y1] = c(arrow.from), [x2, y2] = c(arrow.to);
    el.insertAdjacentHTML("beforeend", `<svg class="arrow" viewBox="0 0 8 8" aria-hidden="true"><defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4Z" fill="currentColor"/></marker></defs><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width=".18" stroke-linecap="round" marker-end="url(#ah)" opacity=".85"/></svg>`); }
  el.dataset.psig = psig; const um = userMarks.get(el.id); if (um && um.sig !== psig) userMarks.delete(el.id); drawUserArrows(el);
}
