import { esc, fmtTC } from "../util.js";
import { Chess } from "../chesslib.js";
import { getEngine, persist } from "../analyzer.js";
import { renderBoard } from "../board.js";
import { bindBoard, setArrowMode, isArrowMode } from "../boardio.js";
import { explainLine } from "../explain.js";
import { createExplorer } from "../explorer.js";
import { withUser } from "../pgn.js";
import { downloadText, fmtDate } from "../util.js";
import { toast } from "../ui.js";
import { DEPTH, THRESH, CLASSES, wp, posScore, fmtEval, fmtPos, fmtPv, pvToSan, reviewGame, summarize } from "../review.js";

const SYM = { Brilliant: "!!", Great: "!", Best: "★", Excellent: "", Good: "", Inaccuracy: "?!", Mistake: "?", Blunder: "??" };
let offKeys = null;
const mvOf = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export default async function analysis(el, ctx) {
  const { db, store } = ctx, id = ctx.arg; setArrowMode(false);
  const head = `<header class="ph"><div><h1>Game review</h1><p class="muted" id="hdr"></p></div><div class="ph-actions"><button id="expg" hidden>Export PGN</button><a class="btn" href="#/games">← My games</a></div></header>`;
  if (!id) {
    const rec = withUser([...(await db.all())].sort((a, b) => b.ts - a.ts).slice(0, 8), store.get("accounts", {}));
    el.innerHTML = head.replace('id="hdr"', "") + `<div class="card"><h2>Pick a game to review</h2>${rec.length ? `<ul class="list">${rec.map(g => `<li><a href="#/analysis/${encodeURIComponent(g.id)}">${esc(g.opp ? "vs " + g.opp : g.white + " vs " + g.black)}</a><span class="muted fine">${[fmtDate(g.ts), esc(g.opening || "")].filter(Boolean).join(" · ")}</span></li>`).join("")}</ul>` : '<p class="muted">No games yet. Import some first.</p>'}<a class="btn" href="#/games">All my games</a></div>`; return;
  }
  const game = (await db.all()).find(g => g.id === id);
  const fail = m => { el.innerHTML = head.replace('id="hdr"', "") + `<div class="card empty"><p class="err">${m}</p></div>`; };
  if (!game) return fail("That game was not found in your database.");
  const base = new Chess(); try { base.loadPgn(game.pgn); } catch { return fail("This game’s PGN could not be read."); }
  const hist = base.history({ verbose: true }); if (!hist.length) return fail("This game has no moves to analyze.");
  const n = hist.length, fens = [hist[0].before, ...hist.map(m => m.after)], info = withUser([game], store.get("accounts", {}))[0];
  let ply = 0, positions = new Array(n + 1).fill(null), reviews = null, sum = null, sand = null, sel = null, busy = false, cancel = false, engine = null, engineErr = "", progress = 0, runErr = "", puzzleMsg = null, marks = [], bookName = "", tok = 0;
  { const r = info.color === "white" ? game.whiteElo : info.color === "black" ? game.blackElo : 0; if (r) store.set("myRating", r); }
  const flip = { v: info.color === "black" }; let xp = null;
  const saved = await db.getAnalysis(id);
  if (saved && saved.depth === DEPTH && saved.positions.length === n + 1) { positions = saved.positions; reviews = reviewGame(hist, positions); sum = summarize(reviews); }

  el.innerHTML = head + `<div class="rv"><div class="rv-left"><div class="pl" id="ptop"></div>
    <div class="rv-bw"><div class="evalbar" aria-hidden="true"><div id="ebw"></div></div><div id="board" class="bd"></div></div><div class="pl" id="pbot"></div>
    <div class="ctrl"><div class="btns"><button data-nav="start" aria-label="First position">⏮</button><button data-nav="prev" aria-label="Previous move">◀</button><button data-nav="next" aria-label="Next move">▶</button><button data-nav="end" aria-label="Last position">⏭</button></div>
      <span class="evchip" id="evchip" title="Evaluation from White’s side"></span><button class="sm ghost" id="flip">⇅ Flip</button><button class="sm ghost tog" id="arrowbtn" aria-pressed="false" title="Left-drag draws arrows. Right-drag always does.">Arrows</button></div><p class="muted fine kbd">Tip: use ← → on your keyboard.</p></div>
    <div class="rv-right"><div id="run" class="card compact"></div><div id="info" class="card"></div><div class="card"><h2>Evaluation</h2><div id="graph"></div></div><div id="lines" class="card"></div><div id="xplr" class="card"></div>
    <div id="moves" class="card"></div><div id="stats" class="card"></div><div id="crit" class="card"></div>
    <details class="card"><summary>How moves are classified</summary><p class="muted">Each move is compared with Stockfish’s best line at depth ${DEPTH}, using win chance (%) for the player who moved. Loss = win chance before minus after.
    <strong>Best</strong>: the engine’s first choice. <strong>Great</strong>: best move, and the second-best line is at least ${THRESH.greatGap}% worse. <strong>Excellent</strong>: loss ≤ ${THRESH.excellent}%. <strong>Good</strong>: ≤ ${THRESH.good}%. <strong>Inaccuracy</strong>: ≤ ${THRESH.inaccuracy}%. <strong>Mistake</strong>: ≤ ${THRESH.mistake}%. <strong>Blunder</strong>: more.
    <strong>Brilliant</strong>: a best or excellent move that leaves you at least ${THRESH.sacrifice} pawns of material behind after the opponent’s best capture and your recapture, while you are not already winning (above ${THRESH.brilliantMaxBefore}%) and stay at ${THRESH.brilliantMinAfter}% or more.
    Accuracy = average of 103.17·e^(−0.0435·loss) − 3.17 per move (Lichess formula, simple average).</p></details></div></div>`;
  const q = s => el.querySelector(s), curFen = () => sand ? sand.chess.fen() : fens[ply], curPos = () => sand ? sand.pos : positions[ply];
  const canExplore = () => Boolean(engine) && !busy, num = p => `${Math.ceil(p / 2)}${p % 2 ? "." : "…"}`;
  const why = p => { const ex = explainLine(hist[p - 1].before, positions[p - 1]?.lines?.[0]?.pv || []); return ex.ideas.length ? `<div class="why"><h3>Why ${esc(reviews[p - 1].bestSan)} was better</h3><ul>${ex.ideas.map(i => `<li>${esc(i)}</li>`).join("")}</ul></div>` : ""; };

  function drawPlayers() {
    const one = c => { const w = c === "w", you = info.color && (info.color === "white") === w, a = sum?.[c];
      return `<span class="cdot ${w ? "white" : "black"}"></span><strong>${esc(w ? game.white : game.black)}</strong>${(w ? game.whiteElo : game.blackElo) ? `<span class="muted">${w ? game.whiteElo : game.blackElo}</span>` : ""}${you ? '<span class="chip">You</span>' : ""}${a ? `<span class="acc-chip">${a.accuracy.toFixed(0)}% accuracy</span>` : ""}`; };
    q("#ptop").innerHTML = one(flip.v ? "w" : "b"); q("#pbot").innerHTML = one(flip.v ? "b" : "w");
    q("#hdr").innerHTML = `<span class="chip">${esc(game.result)}</span> ${[game.timeControl && game.timeControl !== "-" ? fmtTC(game.timeControl) : "", esc(game.opening || bookName), fmtDate(game.ts)].filter(Boolean).join(" · ")}`;
  }
  function drawBoard() {
    const chess = new Chess(curFen()), pos = curPos(), b = pos?.lines?.[0]?.pv?.[0], m = !sand && ply && reviews ? reviews[ply - 1] : null;
    const last = sand ? sand.last : ply ? hist[ply - 1] : null, targets = sel ? chess.moves({ square: sel, verbose: true }).map(x => x.to) : [];
    renderBoard(q("#board"), { chess, flip: flip.v, last, arrow: b && !chess.isGameOver() ? mvOf(b) : null, selected: sel, targets, marks, badge: m && SYM[m.cls] ? { sq: hist[ply - 1].to, text: SYM[m.cls], cls: m.cls } : null });
    q("#ebw").style.height = (pos ? wp(posScore(pos)) : 50) + "%"; q("#evchip").textContent = pos ? fmtPos(pos) : "…";
  }
  function drawInfo() {
    const box = q("#info");
    if (sand) { box.innerHTML = `<h2>Exploring a variation</h2><p class="muted">${esc(fmtPv(fens[sand.base], sand.sans))}</p><button class="sm" id="back">← Back to the game</button>`; return; }
    if (!ply) { box.innerHTML = `<h2>Starting position</h2><p class="muted">Step through the game with the arrows. After the analysis, each move gets a label and an explanation here.</p>`; return; }
    const m = reviews?.[ply - 1], h = hist[ply - 1];
    if (!m) { box.innerHTML = `<h2>${num(ply)} ${esc(h.san)}</h2><p class="muted">Run the analysis to see how this move compares with the engine.</p>`; return; }
    box.innerHTML = `<div class="coach"><span class="bigb cls-${m.cls}">${SYM[m.cls] || "✓"}</span><div><div class="mt"><strong>${num(ply)} ${esc(m.san)}</strong><span class="badge cls-${m.cls}">${m.cls}</span></div><p>${esc(m.why)}</p></div></div>
      <p class="muted fine">Engine’s choice: <strong>${esc(m.bestSan)}</strong> (${esc(fmtPos(positions[ply - 1]))}). After your move: ${esc(fmtPos(positions[ply]))}. Evaluations are from White’s side.</p>
      ${["Inaccuracy", "Mistake", "Blunder"].includes(m.cls) ? why(ply) + '<button class="sm" data-nav="prev">See what was better</button>' : ""}`;
  }
  function drawLines() {
    const pos = curPos(), box = q("#lines"), fen = curFen();
    if (!pos) { box.innerHTML = `<h2>Engine lines</h2><p class="muted">${sand ? "Analyzing…" : "Not analyzed yet."}</p>`; return; }
    if (pos.terminal !== undefined) { box.innerHTML = `<h2>Engine lines</h2><p>Game over: ${fmtPos(pos)}</p>`; return; }
    box.innerHTML = `<h2>Engine lines</h2>` + pos.lines.map((l, li) => { const parts = fmtPv(fen, pvToSan(fen, l.pv, 8)).split(" "); let mi = -1;
      const html = parts.map(t => /^\d+(\.|…)/.test(t) ? `<span class="muted">${t}</span>` : `<button class="pvm" data-pv="${li}:${++mi}" ${canExplore() ? "" : "disabled"}>${esc(t)}</button>`).join(" ");
      return `<div class="pvline"><span class="ev">${fmtEval(l)}</span><div>${html}</div></div>`; }).join("") + `<p class="muted fine">Depth ${pos.lines[0]?.depth ?? "–"}. ${canExplore() ? "Click a move to explore the line, or click pieces on the board." : ""}</p>`;
  }
  function drawMoves() {
    const cell = i => { if (i >= n) return "<span></span>"; const m = reviews?.[i];
      return `<button class="mv ${i + 1 === ply && !sand ? "on" : ""} ${m ? "cls-" + m.cls : ""}" data-ply="${i + 1}" ${m ? `title="${m.cls}"` : ""}>${m ? '<i class="dotc"></i>' : ""}${esc(hist[i].san)}${m && SYM[m.cls] ? `<sup>${SYM[m.cls]}</sup>` : ""}</button>`; };
    let rows = ""; for (let i = 0; i < n; i += 2) rows += `<div class="mr"><span class="mn">${i / 2 + 1}</span>${cell(i)}${cell(i + 1)}</div>`;
    q("#moves").innerHTML = `<h2>Moves</h2><div class="mscroll" id="mscroll">${rows}</div>`;
    const s = q("#mscroll"), on = s.querySelector(".on"); if (on) s.scrollTop = Math.max(0, on.offsetTop - s.clientHeight / 2);
  }
  function drawGraph() {
    const W = 600, H = 130, X = i => i / n * W, pts = positions.map((p, i) => p ? [X(i), H * (1 - wp(posScore(p)) / 100)] : null).filter(Boolean);
    if (pts.length < 2) { q("#graph").innerHTML = `<p class="muted">The graph appears as positions are analyzed.</p>`; return; }
    const line = pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), dots = (reviews || []).filter(r => ["Blunder", "Mistake", "Brilliant", "Great"].includes(r.cls))
      .map(r => `<circle cx="${X(r.ply).toFixed(1)}" cy="${(H * (1 - wp(posScore(positions[r.ply])) / 100)).toFixed(1)}" r="4" class="dot-${r.cls}"/>`).join("");
    q("#graph").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="graph" role="img" aria-label="Evaluation graph, White advantage at the bottom"><rect width="${W}" height="${H}" class="g-bg"/>
      <polygon points="0,${H} ${line} ${pts.at(-1)[0]},${H}" class="g-w"/><line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="g-mid"/>${dots}
      <line x1="${X(ply)}" x2="${X(ply)}" y1="0" y2="${H}" class="g-cur"/><rect id="gclick" width="${W}" height="${H}" fill="transparent"/></svg><p class="muted fine">Light area = White’s winning chances. Click to jump to a move.</p>`;
  }
  function drawStats() {
    if (!reviews) { q("#stats").innerHTML = `<h2>Game statistics</h2><p class="muted">Available after the analysis completes.</p>`; q("#crit").innerHTML = ""; return; }
    const s = sum, nm = c => esc(c === "w" ? game.white : game.black), ph = x => x.n ? x.acc.toFixed(0) + "%" : "–";
    q("#stats").innerHTML = `<h2>Game statistics</h2><div class="accrow">${["w", "b"].map(c => `<div><span class="big">${s[c].accuracy.toFixed(1)}%</span><span class="muted">${nm(c)}</span></div>`).join("")}</div>
      <div class="tbl-wrap"><table class="ctab"><thead><tr><th></th><th>${nm("w")}</th><th>${nm("b")}</th></tr></thead><tbody>${[["o", "Opening"], ["m", "Middlegame"], ["e", "Endgame"]].map(([k, t]) => `<tr><td>${t} accuracy</td><td>${ph(s.w.phase[k])}</td><td>${ph(s.b.phase[k])}</td></tr>`).join("")}${CLASSES.map(c => `<tr><td><span class="cls-${c} lbl"><i class="dotc"></i>${c}</span></td><td>${s.w.counts[c]}</td><td>${s.b.counts[c]}</td></tr>`).join("")}
      <tr class="sep"><td title="Average centipawn loss per move">Avg. cp loss</td><td>${s.w.acpl.toFixed(0)}</td><td>${s.b.acpl.toFixed(0)}</td></tr></tbody></table></div>
      <p class="muted fine">${n} half-moves · opening: ${esc(game.opening || game.eco || "unknown (not in the PGN headers)")}. Centipawn loss is capped at 1000 per move. No performance rating is shown: one game is not enough data.</p>`;
    const crit = reviews.filter(r => ["Brilliant", "Great", "Mistake", "Blunder"].includes(r.cls));
    q("#crit").innerHTML = `<h2>Critical moments</h2>` + (crit.length ? `<ul class="list">${crit.map(r => `<li><button class="mv cls-${r.cls}" data-ply="${r.ply}">${num(r.ply)} ${esc(r.san)}</button><span class="badge cls-${r.cls}">${r.cls}</span><span class="muted fine">${r.loss > 0.5 ? "−" + r.loss.toFixed(0) + "% win chance" : ""}</span></li>`).join("")}</ul>` : `<p class="muted">No mistakes, blunders or standout moves.</p>`);
  }
  function drawRun() {
    const b = q("#run"), full = positions.every(Boolean);
    if (busy) b.innerHTML = `<div class="runrow"><strong>Analyzing…</strong><span class="muted">${Math.round(progress / (n + 1) * 100)}%</span><button class="sm" id="cancel">Cancel</button></div><progress max="${n + 1}" value="${progress}"></progress><p class="muted fine">You can browse moves meanwhile.</p>`;
    else if (!engine) b.innerHTML = engineErr ? `<strong>Engine unavailable</strong><p class="err">${esc(engineErr)}</p><details><summary>Setup help</summary><p class="muted">Copy the lite single-threaded Stockfish.js files into <code>vendor/</code> and set <code>engineUrl</code> in <code>js/config.js</code> (see <code>vendor/README.md</code>). Browsing works without it${reviews ? "; your saved analysis is shown" : ""}.</p></details>` : `<div class="runrow"><span class="spin" aria-hidden="true"></span><span class="muted">Loading Stockfish…</span></div>`;
    else b.innerHTML = full ? `<div class="runrow"><span class="done">✓ Analysis complete</span><span class="muted fine">Stockfish · depth ${DEPTH}${puzzleMsg ? ` · ${puzzleMsg} new puzzle${puzzleMsg === 1 ? "" : "s"}` : ""}</span><button class="sm ghost" id="go">Re-run</button></div>${runErr ? `<p class="err">${esc(runErr)}</p>` : ""}`
      : `<div class="runrow"><div><strong>Ready to analyze</strong><p class="muted fine">Takes roughly ${Math.max(5, Math.round(n * 0.4))} seconds or more.</p></div><button class="primary" id="go">Analyze game</button></div>${runErr ? `<p class="err">${esc(runErr)}</p>` : ""}`;
  }
  const drawAll = () => { drawPlayers(); drawBoard(); drawInfo(); drawLines(); drawMoves(); drawGraph(); drawRun(); drawStats(); xp?.refresh(); };

  async function run() {
    busy = true; cancel = false; runErr = ""; puzzleMsg = null; progress = 0; positions = new Array(n + 1).fill(null); reviews = null; sum = null; sand = null; drawAll();
    try {
      for (let i = 0; i <= n; i++) {
        if (cancel || !el.isConnected) { engine.stop(); break; }
        const g = new Chess(fens[i]);
        positions[i] = g.isGameOver() ? { terminal: g.isCheckmate() ? (g.turn() === "w" ? -2000 : 2000) : 0 } : { lines: await engine.analyze(fens[i], { depth: DEPTH, multipv: 2 }) };
        progress = i + 1; if (el.isConnected) { drawRun(); drawGraph(); if (i === ply) { drawBoard(); drawLines(); } }
      }
      if (!cancel && positions.every(Boolean)) { reviews = reviewGame(hist, positions); sum = summarize(reviews); puzzleMsg = await persist(game, { hist }, positions, reviews, info.color); }
    } catch (e) { runErr = "Analysis failed: " + e.message; }
    busy = false; if (el.isConnected) drawAll();
  }
  async function analyzeSand() {
    const t = ++tok, g = sand.chess; sand.pos = null;
    if (g.isGameOver()) sand.pos = { terminal: g.isCheckmate() ? (g.turn() === "w" ? -2000 : 2000) : 0 };
    drawAll(); if (g.isGameOver()) return;
    try { const lines = await engine.analyze(g.fen(), { depth: 14, multipv: 3 }); if (t === tok && sand) { sand.pos = { lines }; drawBoard(); drawLines(); } } catch {}
  }
  function playOnSand(ucis) {
    if (!sand) sand = { chess: new Chess(fens[ply]), sans: [], base: ply, last: null };
    for (const u of ucis) { try { const m = sand.chess.move(mvOf(u)); sand.sans.push(m.san); sand.last = m; } catch { break; } }
    sel = null; analyzeSand();
  }
  function setPly(p) { ply = Math.max(0, Math.min(n, p)); sand = null; sel = null; tok++; drawAll(); }

  el.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.nav) setPly({ start: 0, prev: (sand ? sand.base : ply) - 1, next: (sand ? sand.base : ply) + 1, end: n }[t.dataset.nav]);
    else if (t.dataset.ply) setPly(+t.dataset.ply);
    else if (t.dataset.pv && canExplore()) { const [li, mi] = t.dataset.pv.split(":").map(Number); playOnSand(curPos().lines[li].pv.slice(0, mi + 1)); }
    else if (t.id === "back") setPly(sand.base);
    else if (t.id === "arrowbtn") { setArrowMode(!isArrowMode()); t.setAttribute("aria-pressed", isArrowMode()); }
    else if (t.id === "flip") { flip.v = !flip.v; drawPlayers(); drawBoard(); }
    else if (t.id === "go") run();
    else if (t.id === "cancel") { cancel = true; engine?.stop(); }
  });
  el.addEventListener("click", e => { const r = e.target.closest("#gclick"); if (r) { const b = r.getBoundingClientRect(); setPly(Math.round((e.clientX - b.left) / b.width * n)); } });
  xp = createExplorer({ root: el, Chess, getFen: () => curFen(), getPly: () => sand ? sand.base + sand.sans.length : ply,
    getPlayed: () => !sand && ply < n ? hist[ply].from + hist[ply].to + (hist[ply].promotion || "") : null,
    loadGames: async () => withUser(await db.all(), store.get("accounts", {})), onPick: u => playOnSand([u]) });
  bindBoard(el, "#board", {
    own: sq => canExplore() && (c => c.get(sq)?.color === c.turn())(new Chess(curFen())), sel: () => sel, select: sq => { sel = sq; marks = []; drawBoard(); },
    targets: () => sel ? new Chess(curFen()).moves({ square: sel, verbose: true }).map(m => m.to) : [],
    move: (f, t) => { const m = new Chess(curFen()).moves({ square: f, verbose: true }).find(x => x.to === t); if (!m) return false; marks = []; playOnSand([f + t + (m.promotion ? "q" : "")]); return true; },
    flash: (sq, cls) => { marks = [{ sq, cls }]; sel = null; drawBoard(); }
  });
  offKeys?.(); const key = e => {
    if (!el.isConnected) { offKeys?.(); return; } if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); setPly((sand ? sand.base : ply) + k); } else if (e.key === "Home") setPly(0); else if (e.key === "End") setPly(n);
  };
  document.addEventListener("keydown", key); offKeys = () => document.removeEventListener("keydown", key);

  q("#expg").hidden = false; q("#expg").onclick = () => { downloadText(`${game.white}-vs-${game.black}.pgn`.replace(/[^\w.-]+/g, "_"), game.pgn.trim() + "\n", "application/x-chess-pgn"); toast("PGN exported.", "ok"); };
  drawAll();
  import("../openingbook.js").then(m => m.getBook()).then(b => { const h = b.identify(fens); if (h) { bookName = `${h.name} (${h.eco})`; if (el.isConnected) drawPlayers(); } }).catch(() => {});
  getEngine().then(e => { engine = e; if (el.isConnected) drawAll(); }).catch(err => { engineErr = err.message; if (el.isConnected) drawRun(); });
}
