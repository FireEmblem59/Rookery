import { esc, BULB, SEARCH } from "../util.js";
import { Chess } from "../chesslib.js";
import { renderBoard } from "../board.js";
import { bindBoard, setArrowMode, isArrowMode } from "../boardio.js";
import { withUser } from "../pgn.js";
import { TAGS, grade, isDue, status, dueText, estimateRating, eloUpdate } from "../puzzles.js";
import { ensureProcessed, getEngine } from "../analyzer.js";
import { moverWp, score, pvToSan, fmtPv, fmtEval, wp, posScore, fmtPos } from "../review.js";
import { toast } from "../ui.js";
import { ownRating } from "../performance.js";
import { explainLine } from "../explain.js";
import { touch } from "../cloud.js";
import { play } from "../sound.js";

const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), day = () => new Date().toISOString().slice(0, 10), sleep = ms => new Promise(r => setTimeout(r, ms));
const sanLine = (fen, ucis) => { const g = new Chess(fen), o = []; try { for (const u of ucis) o.push(g.move(mv(u)).san); } catch {} return o; };
const SP = { Learned: "win", Learning: "draw", New: "" };
let offKeys = null;

export default async function puzzlesView(el, ctx) {
  const { db, store } = ctx, acc = store.get("accounts", {});
  el.innerHTML = `<header class="ph"><div><h1>My puzzles</h1><p class="muted">Positions from your own games where you missed something better.</p></div><div class="ph-actions"><a class="btn" href="#/games">Analyze more games</a></div></header><div id="body"><p class="muted" id="prep"><span class="spin"></span> Loading…</p></div>`;
  const q = s => el.querySelector(s), games = withUser(await db.all(), acc), gm = new Map(games.map(g => [g.id, g]));
  const legacy = (await db.allAnalyses()).filter(a => a.mined !== 3 && gm.get(a.id)?.color);
  for (let i = 0; i < legacy.length; i++) {
    q("#prep").textContent = `Updating puzzles from earlier analyses (${i + 1} of ${legacy.length})…`;
    try { await ensureProcessed(gm.get(legacy[i].id), legacy[i], gm.get(legacy[i].id).color); } catch (e) { console.warn(e); }
  }
  let list = await db.allPuzzles(), tag = ctx.arg && TAGS[ctx.arg] ? ctx.arg : "", cur = null, chess = null, step = 0, um = 0, sel = null, state = "solving", failed = false, hinted = false, last = null, practice = false, alt = false, lastDelta = 0;
  let marks = [], rk = null, ana = null, engine = null, refut = null, preview = null, previewLast = null, am = null; // am = analysis mode state const whyCache = new Map();
  let userElo = store.get("puzzleElo", null) || { r: ownRating(games) || 1200, n: 0 };
  const prog = store.get("pzProgress", {}); let merged = false;
  for (const p of list) { const g = prog[p.id]; if (g && p.attempts === 0 && g.attempts > 0) { Object.assign(p, { srs: g.srs, attempts: g.attempts, solved: g.solved, rating: g.rating, done: g.done }); merged = true; } }
  const unrated = list.filter(p => !p.rating); unrated.forEach(p => { p.rating = p.rating0 = estimateRating(p); p.steps = p.steps || Math.ceil(p.solution.length / 2); });
  if (merged || unrated.length) await db.putPuzzles(list);
  getEngine().then(e => { engine = e; if (el.isConnected) draw(); }).catch(() => {});

  const pool = () => list.filter(p => !p.done && (!tag || p.tags.includes(tag)));
  function pick(skip) {
    const pl = pool().filter(p => p.id !== skip?.id), due = pl.filter(p => isDue(p)).sort((a, b) => a.srs.due - b.srs.due);
    practice = !due.length; if (due.length) return due[0]; if (!pl.length) return null;
    const near = pl.filter(p => Math.abs(p.rating - userElo.r) <= 250), c = near.length ? near : pl; return c[Math.floor(Math.random() * c.length)];
  }
  function load(p) { cur = p; chess = p ? new Chess(p.fen) : null; step = 0; um = 0; sel = null; state = "solving"; failed = false; hinted = false; last = null; alt = false; marks = []; rk = null; ana = null; refut = null; preview = null; am = null; setArrowMode(false); draw(); }
  const save = p => { list[list.findIndex(x => x.id === p.id)] = p; cur = p; db.putPuzzles([p]); };
  function finish(ok) { // first attempt only: updates spaced repetition AND both Elo ratings
    const u = eloUpdate(userElo, cur, ok); userElo = u.user; store.set("puzzleElo", userElo); lastDelta = u.delta;
    const np = { ...grade(cur, ok), rating: u.rating }; save(np);
    const pg = store.get("pzProgress", {}); pg[np.id] = { srs: np.srs, attempts: np.attempts, solved: np.solved, rating: np.rating, done: np.done }; store.set("pzProgress", pg);
    const lg = store.get("puzLog", {}), d = lg[day()] ||= { a: 0, c: 0, tags: {} }; d.a++; if (ok) d.c++; for (const t of np.tags) d.tags[t] = (d.tags[t] || 0) + 1; store.set("puzLog", lg); touch("prefs");
  }
  async function judgeLive(fenBefore, uci, t) { // engine check: is your move about as good as the engine's best (within 8% win chance)?
    const b = await engine.analyze(fenBefore, { depth: 12, multipv: 1 }), best = b[0]; if (!best) return true;
    if (best.pv[0] === uci || t.isCheckmate()) return true; if (t.isGameOver()) return false;
    const a = await engine.analyze(t.fen(), { depth: 12, multipv: 1 }); return moverWp(score(a[0]), cur.color) >= moverWp(score(best), cur.color) - 8;
  }
  const shown = () => { if (rk === null) return chess; const g = new Chess(cur.fen); for (const u of cur.solution.slice(0, rk)) { try { g.move(mv(u)); } catch { break; } } return g; };
  const whyOf = () => { if (!whyCache.has(cur.id)) whyCache.set(cur.id, explainLine(cur.fen, cur.solution, { mateIn: cur.mateIn, defense: cur.tags.includes("defense") })); return whyCache.get(cur.id); };
  const sign = n => (n >= 0 ? "+" : "") + n, over = () => state === "solved" || state === "shown";

  function side() {
    if (am) return anaSide();
    const chips = cur.tags.map(t => `<span class="chip">${TAGS[t]}</span>`).join(" "), g = gm.get(cur.gameId), rt = `<span class="chip rt">Rating ${cur.rating}</span>`;
    if (state === "checking") return `<h2>${cur.color === "w" ? "White" : "Black"} to move</h2><p class="muted"><span class="spin"></span> ${engine ? "The engine is checking your move and choosing the opponent’s reply…" : "Thinking…"}</p>`;
    if (state === "solving" || state === "wrong") return `<p class="muted fine">${practice ? "Nothing is due: practicing a puzzle near your level." : "Due for review."}</p><h2>${cur.color === "w" ? "White" : "Black"} to move</h2>
      <p>Find the best move${cur.mateIn ? ` (mate in ${cur.mateIn})` : ""}.${cur.steps > 1 ? ` This one takes <strong>${cur.steps} moves</strong>. After each correct move the ${engine ? "engine plays the opponent’s best reply" : "opponent replies"}.` : ""}${um > 0 ? ` <span class="muted">Move ${um + 1} of ${cur.steps}.</span>` : ""}</p>
      <div class="chips">${rt}${chips}</div>${state === "wrong" ? '<p class="err">✗ Not the best move. Try again.</p>' + (refut ? `<p class="muted fine">${esc(refut)}</p>` : "") : ""}${hinted ? '<p class="muted fine">Hint used: this will count as a miss.</p>' : ""}
      <div class="nav-row"><button data-act="hint" title="Using a hint counts this puzzle as a miss">${BULB} Hint (counts as a miss)</button><button data-act="show">Show solution</button><button data-act="skip">Skip</button></div><p class="muted fine">Tip: click or drag a piece. Click it again to hide its moves.</p>`;
    const w = whyOf(), line = sanLine(cur.fen, cur.solution), fen = shown().fen();
    return `<h2>${state === "solved" ? (failed ? "Solved (counts as a miss)" : "✓ Correct!") : "Solution"}</h2><p><strong>${esc(cur.best)}</strong>${line.length > 1 ? ` · line: ${esc(fmtPv(cur.fen, line))}` : ""}</p>${alt ? `<p class="muted fine">Your move was also strong. The engine’s top choice was ${esc(cur.best)}.</p>` : ""}
      <p class="rtline">Your puzzle rating: <strong>${userElo.r}</strong> <span class="${lastDelta >= 0 ? "t-win" : "t-loss"}">${sign(lastDelta)}</span>${userElo.n < 20 ? ' <span class="muted fine">(provisional)</span>' : ""}</p>
      <div class="why"><h3>Why is this the best move?</h3><ul>${w.ideas.map(i => `<li>${esc(i)}</li>`).join("")}</ul><p class="fine">${esc(cur.why)}</p></div>
      <div class="replay"><span class="muted fine">Replay the line:</span><button class="sm" data-rk="start" aria-label="Start">⏮</button><button class="sm" data-rk="back" aria-label="Back">◀</button><button class="sm" data-rk="fwd" aria-label="Forward">▶</button><button class="sm" data-rk="end" aria-label="End">⏭</button><button class="sm" data-act="ana">${SEARCH} Analyze this position</button></div>
      ${ana ? `<div class="anl">${ana.busy ? '<span class="spin"></span> Analyzing…' : ana.err ? `<span class="err">${esc(ana.err)}</span>` : ana.lines.map(l => `<div class="pvline"><span class="ev">${fmtEval(l)}</span><span>${esc(fmtPv(ana.fen, pvToSan(ana.fen, l.pv, 7)))}</span></div>`).join("") + '<p class="muted fine">Evaluations are from White’s side. Depth 14.</p>'}</div>` : ""}
      <p class="muted fine">In your game${g?.opp ? ` vs ${esc(g.opp)}` : ""} you played <strong>${esc(cur.played)}</strong> (${cur.cls}, −${cur.loss}% win chance). Next review: ${dueText(cur)}. <a href="#/analysis/${encodeURIComponent(cur.gameId)}">Open the game</a></p>
      <div class="chips">${rt}${chips}</div><div class="nav-row"><button class="primary" data-act="next">Next puzzle <span class="fine">(Enter)</span></button>${cur.done ? "" : '<button data-act="done">Mark as completed</button>'}</div>`;
  }
  function draw() {
    const now = Date.now(), due = list.filter(p => isDue(p, now)).length, fresh = list.filter(p => !p.done && p.attempts === 0).length, learned = list.filter(p => p.done).length;
    const att = list.reduce((a, p) => a + p.attempts, 0), sol = list.reduce((a, p) => a + p.solved, 0), cnt = { "": list.length }; for (const p of list) for (const t of p.tags) cnt[t] = (cnt[t] || 0) + 1;
    if (!list.length) { q("#body").innerHTML = `<div class="card empty"><div class="mini-board" aria-hidden="true"></div><h2>No puzzles yet</h2><p class="muted">Puzzles are built from the mistakes and blunders in games you analyze. Go to My games, open “Analyze games” and choose how many.</p><a class="btn primary" href="#/games">Go to My games</a></div>`; return; }
    const tile = (t, v, x = "") => `<div class="tile"><span class="tv">${v}</span><span class="muted">${t}</span>${x}</div>`;
    const rows = list.filter(p => !tag || p.tags.includes(tag)).sort((a, b) => (a.done - b.done) || a.srs.due - b.srs.due).slice(0, 60);
    q("#body").innerHTML = `<section class="card"><div class="tiles">${tile("Your puzzle rating", userElo.r, userElo.n < 20 ? '<span class="chip">Provisional</span>' : "")}${tile("Due now", due)}${tile("New", fresh)}${tile("Learned", learned)}${tile("Success rate", att ? Math.round(sol / att * 100) + "%" : "–")}</div></section>
      <div class="seg tags">${[["", "All"], ...Object.entries(TAGS)].filter(([k]) => cnt[k]).map(([k, t]) => `<button data-tag="${k}" aria-pressed="${k === tag}">${t} (${cnt[k]})</button>`).join("")}</div>
      ${cur ? `<div class="pz"><div class="pz-board"><div class="rv-bw"><div class="evalbar" ${am ? "" : "hidden"}><div id="pebw"></div></div><div id="pboard" class="bd"></div></div></div><div class="card pz-side">${side()}</div></div>` : `<div class="card empty"><h2>All done here</h2><p class="muted">No unfinished puzzles in this category.</p></div>`}
      <section class="card flush"><div class="sumrow"><strong>${rows.length}</strong> <span class="muted">puzzles shown, due first</span></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Position</th><th>Rating</th><th>Moves</th><th>Category</th><th>Status</th><th>Next review</th><th>Record</th></tr></thead><tbody>
      ${rows.map(p => { const g = gm.get(p.gameId); return `<tr class="clk" data-pid="${esc(p.id)}"><td class="nw">${g?.opp ? "vs " + esc(g.opp) : "Game"} · move ${Math.ceil(p.ply / 2)}</td><td><strong>${p.rating}</strong></td><td>${p.steps || 1}</td><td>${p.tags.slice(0, 2).map(t => `<span class="chip">${TAGS[t]}</span>`).join(" ")}</td><td><span class="pill ${SP[status(p)]}">${status(p)}</span></td><td class="muted">${dueText(p)}</td><td class="muted">${p.solved}/${p.attempts}</td></tr>`; }).join("")}</tbody></table></div></section>`;
    if (cur) {
      const g = am ? am.chess : preview || shown(), play = !am && (state === "solving" || state === "wrong") && !preview, mk = am ? marks : [...marks, ...(over() ? whyOf().marks : [])], best = am ? am.pos?.lines?.[0]?.pv?.[0] : null;
      renderBoard(q("#pboard"), { chess: g, flip: cur.color === "b", last: am ? am.last : preview ? previewLast : rk === null ? last : null, selected: am ? am.sel : play ? sel : null,
        targets: am ? (am.sel ? g.moves({ square: am.sel, verbose: true }).map(m => m.to) : []) : play && sel ? chess.moves({ square: sel, verbose: true }).map(m => m.to) : [], marks: mk,
        arrow: am ? (best && !g.isGameOver() ? mv(best) : null) : state === "shown" && rk === 0 ? mv(cur.solution[0]) : null });
      if (am) q("#pebw").style.height = (am.pos ? wp(posScore(am.pos)) : 50) + "%";
    }
  }
  async function attempt(from, to) {
    const m = chess.moves({ square: from, verbose: true }).find(x => x.to === to); if (!m) return false;
    const promo = m.promotion ? "q" : undefined, uci = from + to + (promo || ""), t = new Chess(chess.fen()), fenBefore = chess.fen(), mine = cur; t.move({ from, to, promotion: promo }); sel = null; marks = [];
    let good;
    if (step === 0) { good = cur.accepted.includes(uci) || uci === cur.solution[0]; alt = good && uci !== cur.solution[0]; }
    else if (engine) { state = "checking"; draw(); try { good = await judgeLive(fenBefore, uci, t); } catch { good = uci === cur.solution[step] || t.isCheckmate(); } if (!el.isConnected || cur !== mine) return true; }
    else good = uci === cur.solution[step] || t.isCheckmate();
    if (!good) { state = "wrong"; if (!failed) { failed = true; finish(false); } marks = [{ sq: from, cls: "bad" }]; refut = null; draw(); showRefutation(t, mine); return false; }
    chess.move({ from, to, promotion: promo }); last = { from, to }; um++; marks = [{ sq: to, cls: "good" }];
    const solved = () => { state = "solved"; if (!failed) { if (hinted) { failed = true; finish(false); } else finish(true); } play(failed ? "move" : "success"); draw(); };
    if (um >= cur.steps || chess.isGameOver() || (!engine && alt)) { solved(); return true; }
    state = "checking"; draw(); let r = null;
    if (engine) { try { r = (await engine.analyze(chess.fen(), { depth: 12, multipv: 1 }))[0]?.pv[0]; } catch {} } else await sleep(350);
    if (!el.isConnected || cur !== mine) return true; r = r || cur.solution[step + 1]; if (!r) { solved(); return true; }
    try { chess.move(mv(r)); } catch { solved(); return true; }
    last = { from: r.slice(0, 2), to: r.slice(2, 4) }; step += 2; state = "solving"; play("move"); draw(); return true;
  }
  async function showRefutation(t, mine) { // teaches WHY it was wrong: shows the engine's punishing reply for a moment, then puts the pieces back
    if (!engine || t.isGameOver()) return;
    try {
      const u = (await engine.analyze(t.fen(), { depth: 10, multipv: 1 }))[0]?.pv[0]; if (!u || cur !== mine) return;
      const p = new Chess(t.fen()), m = p.move(mv(u)); preview = p; previewLast = { from: u.slice(0, 2), to: u.slice(2, 4) }; refut = `After that, the opponent plays ${m.san}.`; draw(); await sleep(1700);
    } catch { /* no refutation available */ } finally { if (cur === mine) { preview = null; draw(); } }
  }
  // ---- analysis mode: eval bar + play any move, the engine analyzes each new position ----
  function startAnalysis() {
    if (!engine) { toast("The engine is not available (see vendor/README.md).", "error"); return; }
    const g = shown(); am = { chess: new Chess(g.fen()), start: g.fen(), moves: [], pos: null, last: null, sel: null, tok: 0 }; marks = []; anaRun();
  }
  async function anaRun() {
    const a = am, t = ++a.tok, g = a.chess; a.pos = null;
    if (g.isGameOver()) { a.pos = { terminal: g.isCheckmate() ? (g.turn() === "w" ? -2000 : 2000) : 0 }; draw(); return; }
    draw(); try { const lines = await engine.analyze(g.fen(), { depth: 14, multipv: 3 }); if (am === a && t === a.tok) { a.pos = { lines }; draw(); } } catch { /* engine busy or stopped */ }
  }
  function anaMove(from, to) {
    const m = am.chess.moves({ square: from, verbose: true }).find(x => x.to === to); if (!m) return false;
    const made = am.chess.move({ from, to, promotion: m.promotion ? "q" : undefined }); am.moves.push(made.san); am.last = { from, to }; am.sel = null; marks = []; anaRun(); return true;
  }
  function anaPlayLine(li, mi) {
    for (const u of am.pos.lines[li].pv.slice(0, mi + 1)) { try { const m = am.chess.move(mv(u)); am.moves.push(m.san); am.last = { from: u.slice(0, 2), to: u.slice(2, 4) }; } catch { break; } } am.sel = null; anaRun();
  }
  function anaUndo() { if (!am.moves.length) return; am.chess.undo(); am.moves.pop(); am.last = null; am.sel = null; anaRun(); }
  function anaSide() {
    const pos = am.pos, fen = am.chess.fen(), ev = pos ? fmtPos(pos) : "…";
    const lines = !pos ? '<p class="muted"><span class="spin"></span> Analyzing…</p>' : pos.terminal !== undefined ? `<p>Game over: ${fmtPos(pos)}</p>`
      : pos.lines.map((l, li) => { let mi = -1; return `<div class="pvline"><span class="ev">${fmtEval(l)}</span><div>${fmtPv(fen, pvToSan(fen, l.pv, 8)).split(" ").map(t => /^\d+(\.|…)/.test(t) ? `<span class="muted">${t}</span>` : `<button class="pvm" data-apv="${li}:${++mi}">${esc(t)}</button>`).join(" ")}</div></div>`; }).join("");
    return `<h2>Analysis</h2><p class="muted fine">Make any move on the board and the engine analyzes the new position, so you can see what it would play. Click a move in a line to play it.</p>
      <div class="runrow"><span class="evchip" title="Evaluation from White’s side">${ev}</span><span class="muted fine">${esc(am.moves.length ? fmtPv(am.start, am.moves) : "Start position")}</span></div>${lines}
      <div class="nav-row"><button class="sm" data-act="aundo" ${am.moves.length ? "" : "disabled"}>↶ Undo</button><button class="sm" data-act="areset">Reset</button><button class="sm tog" id="arrowbtn" aria-pressed="${isArrowMode()}" title="Left-drag draws arrows. Right-drag always does.">Arrows</button><button class="sm primary" data-act="aexit">Back to the puzzle</button></div>`;
  }
  function act(a) {
    if (a === "show") { state = "shown"; rk = 0; if (!failed) { failed = true; finish(false); } draw(); }
    else if (a === "skip" || a === "next") load(pick(cur));
    else if (a === "done") { save({ ...cur, done: true }); load(pick(cur)); }
    else if (a === "hint") { hinted = true; const u = cur.solution[step] || cur.solution[0]; marks = [{ sq: u.slice(0, 2), cls: "hint" }]; draw(); }
    else if (a === "ana") startAnalysis();
    else if (a === "aundo") anaUndo();
    else if (a === "areset") { am.chess = new Chess(am.start); am.moves = []; am.last = null; am.sel = null; anaRun(); }
    else if (a === "aexit") { am = null; marks = []; setArrowMode(false); draw(); }
  }
  bindBoard(el, "#pboard", {
    own: sq => am ? am.chess.get(sq)?.color === am.chess.turn() : cur && !preview && (state === "solving" || state === "wrong") && chess.get(sq)?.color === chess.turn(),
    sel: () => am ? am.sel : sel, select: sq => { if (am) am.sel = sq; else sel = sq; marks = []; draw(); },
    targets: () => { const g = am ? am.chess : chess, s = am ? am.sel : sel; return s ? g.moves({ square: s, verbose: true }).map(m => m.to) : []; },
    move: (f, t) => am ? anaMove(f, t) : attempt(f, t), flash: (sq, cls) => { marks = [{ sq, cls }]; if (am) am.sel = null; else sel = null; draw(); }
  });
  el.addEventListener("click", e => {
    const t = e.target.closest("[data-tag],[data-act],[data-rk],[data-apv],#arrowbtn,tr[data-pid]"); if (!t) return;
    if (t.dataset.tag !== undefined) { tag = t.dataset.tag; load(pick()); }
    else if (t.dataset.act) act(t.dataset.act);
    else if (t.dataset.apv) { const [li, mi] = t.dataset.apv.split(":").map(Number); anaPlayLine(li, mi); }
    else if (t.id === "arrowbtn") { setArrowMode(!isArrowMode()); draw(); }
    else if (t.dataset.rk) { const n = cur.solution.length, c = rk === null ? n : rk; rk = { start: 0, back: Math.max(0, c - 1), fwd: Math.min(n, c + 1), end: n }[t.dataset.rk]; ana = null; draw(); }
    else if (t.dataset.pid) { load(list.find(p => p.id === t.dataset.pid)); window.scrollTo({ top: 0, behavior: "smooth" }); }
  });
  offKeys?.(); const key = e => {
    if (!el.isConnected) { offKeys?.(); return; } if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !cur) return;
    if (e.key === "Enter" && over() && !am) { e.preventDefault(); act("next"); } else if ((e.key === "h" || e.key === "H") && !am && (state === "solving" || state === "wrong")) act("hint");
  };
  document.addEventListener("keydown", key); offKeys = () => document.removeEventListener("keydown", key);
  load(pick());
}
