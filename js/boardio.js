// Click-to-move AND drag-and-drop for boards drawn by renderBoard. One listener per view root; boards may be re-rendered freely.
import { setFocus, clearUserMarks, toggleUserMark } from "./board.js";
import { play } from "./sound.js";
import { announce } from "./ui.js";
// Keyboard: arrows move focus, Enter/Space select or move, Esc cancels.
// cfg: own(sq) piece may be moved now | sel() selected square | select(sq|null) | targets() legal targets of the selection
//      move(from,to) -> false if rejected (illegal or wrong) | flash(sq,cls)
let arrowMode = false; // when on, a plain left-drag draws arrows instead of moving pieces (handy on touch screens)
export const isArrowMode = () => arrowMode;
export const setArrowMode = v => { arrowMode = Boolean(v); document.documentElement.classList.toggle("arrowmode", arrowMode); };
export function bindBoard(root, boardSel, cfg) {
  let drag = null, ar = null;
  const sqAt = (x, y) => document.elementFromPoint(x, y)?.closest?.(`${boardSel} .sq`)?.dataset.sq;
  const attempt = async (from, to) => { const r = await cfg.move(from, to); if (r === false) { play("bad"); announce("That move is not possible or not the best."); cfg.flash(from, "bad"); } else play("move"); };
  root.addEventListener("pointerdown", e => {
    const b = e.target.closest?.(boardSel); if (!b) return; const sq = e.target.closest(".sq")?.dataset.sq; if (!sq) return;
    if (e.button === 2 || (arrowMode && e.button === 0)) { // arrows: right-drag (Shift = red, Ctrl = blue, Alt = yellow); drag onto the same square for a circle
      e.preventDefault(); ar = { b, from: sq, color: e.shiftKey ? "red" : e.ctrlKey ? "blue" : e.altKey ? "yellow" : "green" }; document.addEventListener("pointerup", arUp, { once: true }); return; }
    if (e.button > 0) return; clearUserMarks(b); // a plain click clears drawn arrows
    const s = cfg.sel(), has = b.querySelector(`.sq[data-sq="${sq}"] .pc`);
    if (s && s !== sq && cfg.targets().includes(sq)) { e.preventDefault(); attempt(s, sq); return; }   // click on a highlighted target
    if (has && cfg.own(sq)) {
      e.preventDefault(); drag = { sq, x: e.clientX, y: e.clientY, on: false, wasSel: s === sq }; if (s !== sq) cfg.select(sq);
      document.addEventListener("pointermove", move); document.addEventListener("pointerup", up, { once: true });
    } else if (s) cfg.select(null);
  });
  root.addEventListener("contextmenu", e => { if (e.target.closest?.(boardSel)) e.preventDefault(); });
  function arUp(e) { const a = ar; ar = null; if (a) toggleUserMark(a.b, a.from, sqAt(e.clientX, e.clientY) || a.from, a.color); }
  function move(e) {
    if (!drag) return;
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      const p = root.querySelector(`${boardSel} .sq[data-sq="${drag.sq}"] .pc`); if (!p) return; drag.on = true;
      const r = p.getBoundingClientRect(), g = p.cloneNode(true); g.className += " ghost"; drag.w = r.width; drag.h = r.height;
      g.style.cssText = `position:fixed;width:${r.width}px;height:${r.height}px;display:grid;place-items:center;pointer-events:none;z-index:1000;margin:0;font-size:${getComputedStyle(p).fontSize};transform:scale(1.2)`;
      document.body.appendChild(g); drag.ghost = g; p.style.opacity = ".25";
    }
    if (drag.ghost) { drag.ghost.style.left = e.clientX - drag.w / 2 + "px"; drag.ghost.style.top = e.clientY - drag.h / 2 + "px"; }
  }
  function up(e) {
    document.removeEventListener("pointermove", move); const d = drag; drag = null; if (!d) return; d.ghost?.remove();
    const orig = root.querySelector(`${boardSel} .sq[data-sq="${d.sq}"] .pc`); if (orig) orig.style.opacity = ""; // piece goes back
    if (!d.on) { if (d.wasSel) cfg.select(null); return; }          // a plain click on the selected piece hides its moves
    const to = sqAt(e.clientX, e.clientY);
    if (!to || to === d.sq) cfg.select(d.sq); else attempt(d.sq, to);   // dropped nowhere useful: piece goes back
  }
  root.addEventListener("keydown", e => {
    const cell = e.target.closest?.(`${boardSel} .sq`); if (!cell) return; const b = cell.closest(boardSel), all = [...b.querySelectorAll(".sq")], i = all.indexOf(cell), sq = cell.dataset.sq;
    const focusAt = id => { requestAnimationFrame(() => root.querySelector(`${boardSel} .sq[data-sq="${id}"]`)?.focus()); };
    const go = j => { if (j < 0 || j > 63) return; e.preventDefault(); setFocus(b.id, all[j].dataset.sq); all.forEach((x, k) => { x.tabIndex = k === j ? 0 : -1; }); all[j].focus(); };
    if (e.key === "ArrowRight") { if (i % 8 < 7) go(i + 1); } else if (e.key === "ArrowLeft") { if (i % 8 > 0) go(i - 1); } else if (e.key === "ArrowDown") go(i + 8); else if (e.key === "ArrowUp") go(i - 8);
    else if (e.key === "Escape") { cfg.select(null); clearUserMarks(b); focusAt(sq); }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault(); setFocus(b.id, sq); const s = cfg.sel();
      if (s && s !== sq && cfg.targets().includes(sq)) attempt(s, sq); else if (s === sq) cfg.select(null); else if (cfg.own(sq)) { cfg.select(sq); announce(`${sq} selected, ${cfg.targets().length} legal moves`); } else if (s) cfg.select(null);
      focusAt(sq);
    }
  });
}
