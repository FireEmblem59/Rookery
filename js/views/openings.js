import { esc, downloadText, BULB, COMMENT } from "../util.js";
import { play } from "../sound.js";
import { createExplorer } from "../explorer.js";
import { withUser } from "../pgn.js";
import { Chess } from "../chesslib.js";
import { renderBoard } from "../board.js";
import { bindBoard } from "../boardio.js";
import { ROOT, START, fenKey, newRep, addEdge, pruneRep, userKeys, bfsPath, fmtLine, newItem, repStats, importPgn, exportPgn } from "../repertoire.js";
import { grade, DAY } from "../puzzles.js";
import { getBook, downloadFull, family } from "../openingbook.js";
import { touch, remove } from "../cloud.js";
import { toast, confirmDialog, promptDialog } from "../ui.js";

const mv = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), day = t => new Date(t).toISOString().slice(0, 10);
const MODES = { review: "Review due", learn: "Learn new", practice: "Practice lines" };
let offKeys = null;

export default async function openings(el, ctx) {
  const { db, store } = ctx; let reps = await db.allReps();
  const sortReps = () => reps.sort((a, b) => (a.folder || "").localeCompare(b.folder || "") || a.name.localeCompare(b.name)); sortReps();
  let tab = "rep", mode = "list", sel = null, book = null, xp = null;
  const rep = () => reps.find(r => r.id === sel), q = s => el.querySelector(s);
  const save = r => { r.updatedAt = Date.now(); touch("rep:" + r.id); return db.putRep(r); };
  const ed = { fens: [START], moves: [], i: 0, sq: null, add: true, marks: [], undo: null }, resetEd = () => Object.assign(ed, { fens: [START], moves: [], i: 0, sq: null, marks: [], undo: null });
  const tr = { mode: "review", scope: "all", queue: [], qi: 0, chess: null, sq: null, marks: [], state: "idle", sess: { asked: 0, ok: 0, learned: 0, t0: 0 } };
  const lib = { q: "", eco: "", i: -1, k: 0, target: "new", color: "w", name: "", done: null, dl: "" };
  el.innerHTML = `<header class="ph"><div><h1>Opening trainer</h1><p class="muted">Build your repertoire, then drill it until the moves are automatic.</p></div></header>
    <div class="seg tags" id="tabs"><button data-tab="rep">Repertoires</button><button data-tab="lib">Library</button><button data-tab="stats">Progress</button></div><div id="body"></div>`;

  // Positions where YOU move: due = seen before and scheduled; new = never answered.
  function queues(r) { const now = Date.now(), rev = [], nw = []; for (const k of userKeys(r)) { const it = r.items[k]; if (!it || it.attempts === 0) nw.push(k); else if (!it.done && it.srs.due <= now) rev.push(k); }
    rev.sort((a, b) => r.items[a].srs.due - r.items[b].srs.due); return { rev, nw }; }
  const depth = (r, k) => bfsPath(r, k)?.length ?? 99;

  // ---------- Repertoire list ----------
  const newForm = () => `<details class="card" id="newbox"><summary>＋ New repertoire</summary><label for="nn">Name</label><input id="nn" placeholder="e.g. Italian Game"><label for="nc">I play</label><select id="nc"><option value="w">White</option><option value="b">Black</option></select>
    <label for="nf">Folder (optional)</label><input id="nf" list="folders" placeholder="e.g. White openings"><datalist id="folders">${[...new Set(reps.map(r => r.folder).filter(Boolean))].map(f => `<option value="${esc(f)}">`).join("")}</datalist>
    <label for="np">Import PGN lines (optional)</label><textarea id="np" rows="4" placeholder="Paste PGN. Variations and comments are kept."></textarea><input id="nfile" type="file" accept=".pgn,.txt"><button class="primary" data-act="create">Create</button> <span class="err" id="cmsg"></span></details>`;
  function drawList() {
    const st = reps.map(r => { const s = repStats(r), qu = queues(r); return { r, s, rev: qu.rev.length, nw: qu.nw.length }; }), dueAll = st.reduce((a, x) => a + x.rev, 0);
    const card = ({ r, s, rev, nw }) => { const pct = s.user ? Math.round(s.learned / s.user * 100) : 0;
      return `<article class="rcard"><div class="rc-h"><span class="cdot ${r.color === "w" ? "white" : "black"}"></span><strong>${esc(r.name)}</strong></div><div class="wdl prog"><i class="w" style="flex:${pct}"></i><i style="flex:${100 - pct};background:transparent"></i></div>
        <p class="muted fine">${s.user} positions · ${pct}% learned · ${rev} due · ${nw} new</p><div class="rc-a"><button class="primary" data-train="${r.id}" ${s.user ? "" : "disabled"}>${rev ? `Review ${rev}` : nw ? `Learn ${nw} new` : "Practice"}</button><button data-edit="${r.id}">Edit</button></div></article>`; };
    q("#body").innerHTML = (dueAll ? `<div class="card compact runrow"><strong>${dueAll} position${dueAll > 1 ? "s" : ""} due for review</strong><button class="primary" data-train="all">Review all</button></div>` : "") + newForm()
      + (reps.length ? [...new Set(reps.map(r => r.folder || ""))].map(f => `<h3 class="fold">${f ? esc(f) : "Repertoires"}</h3><div class="rgrid">${st.filter(x => (x.r.folder || "") === f).map(card).join("")}</div>`).join("")
        : `<div class="card empty"><h2>Create your first repertoire</h2><p class="muted">Add the openings you play yourself, or pick ready-made lines from the Library with one click.</p><div class="nav-row" style="justify-content:center"><button class="primary" data-act="newopen">Create a repertoire</button><button data-tab="lib">Browse the library</button></div></div>`);
  }

  // ---------- Editor ----------
  const nameChip = fen => { const e = book?.nameAt(fen); return e ? ` <span class="chip">${esc(e.eco)} · ${esc(e.name)}</span>` : ""; };
  const treeHtml = r => { // variations are indented blocks, so deep repertoires stay readable
    let n = 0; const cur = ed.moves.slice(0, ed.i).map(m => m.uci).join(",");
    const tok = (m, path, ply, force) => `${ply % 2 === 0 ? `${ply / 2 + 1}. ` : force ? `${(ply - 1) / 2 + 1}… ` : ""}<button class="tm ${path.join(",") === cur ? "on" : ""}" data-path="${path.join(",")}">${esc(m.san)}${m.comment ? " " + COMMENT : ""}</button> `;
    const line = (key, path, ply, force, first) => { let out = "", run = "", k = key, p = path, pl = ply, f = force, once = first;
      for (;;) { const ms = once ? [once] : r.positions[k]?.moves || []; if (!ms.length || pl > 60 || n++ > 600) break; const [m0, ...alts] = ms, p0 = [...p, m0.uci]; run += tok(m0, p0, pl, f);
        if (alts.length) { out += `<div class="run">${run}</div>`; run = ""; for (const a of alts) out += `<div class="vb">${line(k, p, pl, true, a)}</div>`; }
        f = alts.length > 0; k = m0.to; p = p0; pl++; once = null; }
      return out + (run ? `<div class="run">${run}</div>` : ""); };
    return line(ROOT, [], 0, false) || '<span class="muted">No moves yet. Play a move on the board to start your first line.</span>';
  };
  function gotoPath(pid) { const c = new Chess(), fens = [START], moves = []; try { for (const u of pid ? pid.split(",") : []) { const m = c.move(mv(u)); fens.push(c.fen()); moves.push({ uci: u, san: m.san }); } } catch { return; } Object.assign(ed, { fens, moves, i: moves.length, sq: null, marks: [] }); }
  function edMove(from, to) {
    const chess = new Chess(ed.fens[ed.i]), m = chess.moves({ square: from, verbose: true }).find(x => x.to === to); if (!m) return false; ed.marks = [];
    const before = chess.fen(), made = chess.move({ from, to, promotion: m.promotion ? "q" : undefined }), uci = from + to + (made.promotion || ""), r = rep();
    if (ed.add && r) { const res = addEdge(r, before, chess.fen(), { uci, san: made.san }); if (res.added) ed.undo = { key: fenKey(before), uci }; save(r); }
    if (ed.i < ed.moves.length && ed.moves[ed.i].uci === uci) ed.i++; else { ed.fens = ed.fens.slice(0, ed.i + 1); ed.moves = ed.moves.slice(0, ed.i); ed.fens.push(chess.fen()); ed.moves.push({ uci, san: made.san }); ed.i++; }
    return true;
  }
  function drawEdit() {
    const r = rep(); if (!r) { mode = "list"; return draw(); }
    const fen = ed.fens[ed.i], pos = r.positions[fenKey(fen)], moves = pos?.moves || [], turn = fen.split(" ")[1], st = repStats(r);
    q("#body").innerHTML = `<div class="card"><div class="perf-h"><div><button class="sm ghost" data-back>← Repertoires</button><h2>${esc(r.name)}</h2><p class="muted fine">${r.color === "w" ? "White" : "Black"} · ${r.folder ? esc(r.folder) + " · " : ""}${st.user} of your positions · ${st.total} positions in total</p></div>
      <div class="ph-actions"><button class="sm primary" data-train="${r.id}" ${st.user ? "" : "disabled"}>Train</button><button class="sm" data-act="ren">Rename</button><button class="sm" data-act="fold">Folder</button><button class="sm" data-act="exp">Export PGN</button><button class="sm" data-act="imp">Import PGN</button><button class="sm dangerline" data-act="del">Delete</button></div></div>
      <details id="impbox"><summary class="fine">Import PGN into this repertoire</summary><textarea id="ip" rows="4"></textarea><input id="ifile" type="file" accept=".pgn,.txt"><button class="sm primary" data-act="doimp">Import</button></details></div>
      <div class="pz"><div><div id="eboard" class="bd"></div><div class="ctrl"><div class="btns"><button data-ed="start" aria-label="Start">⏮</button><button data-ed="back" aria-label="Back">◀</button><button data-ed="fwd" aria-label="Forward">▶</button></div>
        <label class="chk"><input type="checkbox" data-addchk ${ed.add ? "checked" : ""}> Add the moves I play to this repertoire</label>${ed.undo ? '<button class="sm" data-act="undo">↶ Undo last added move</button>' : ""}</div></div>
      <div><div class="card pz-side"><h2>${turn === "w" ? "White" : "Black"} to move ${turn === r.color ? "(you)" : "(opponent)"}</h2>${nameChip(fen)}<p class="muted fine">${esc(fmtLine(ed.moves.slice(0, ed.i).map(m => m.san)) || "Starting position")}</p>
        ${moves.length ? `<ul class="list">${moves.map((m, i) => `<li><button class="pvm" data-pm="${i}">${i === 0 ? "★ " : ""}${esc(m.san)}</button><input class="cm" data-cm="${i}" value="${esc(m.comment || "")}" placeholder="Why this move?" aria-label="Comment on ${esc(m.san)}"><button class="sm ghost" data-dm="${i}" aria-label="Delete ${esc(m.san)}">✕</button></li>`).join("")}</ul>` : `<p class="muted">No move in your repertoire here yet. ${ed.add ? "Play a move on the board to add it." : "Turn on “Add the moves I play” to build the line."}</p>`}
        <label for="pc">Notes on this position</label><textarea id="pc" rows="3" placeholder="Plans, ideas, traps…">${esc(pos?.comment || "")}</textarea></div>
      <div id="xplr" class="card"></div><div class="card"><h2>All lines</h2><div class="tree">${treeHtml(r)}</div><p class="muted fine">Click any move to jump there. A speech-bubble marks moves with a comment.</p></div></div></div>`;
    const lm = ed.i ? ed.moves[ed.i - 1] : null, c = new Chess(fen);
    renderBoard(q("#eboard"), { chess: c, flip: r.color === "b", last: lm ? mv(lm.uci) : null, selected: ed.sq, marks: ed.marks, targets: ed.sq ? c.moves({ square: ed.sq, verbose: true }).map(m => m.to) : [] });
    xp?.refresh();
  }
  const readText = async (t, f) => { const file = q(f)?.files[0]; return file ? await file.text() : (q(t)?.value || ""); };
  const importMsg = res => `Imported ${res.added} new move${res.added === 1 ? "" : "s"} from ${res.games} game${res.games === 1 ? "" : "s"}${res.skipped ? `, ${res.skipped} skipped (illegal moves or custom start)` : ""}.`;

  // ---------- Training session ----------
  const itemOf = (r, k) => r.items[k] || newItem(), noteList = e => [e.comment, tr.rep.positions[tr.key]?.comment].filter(Boolean);
  function gradeItem(ok) {
    const r = tr.rep; r.items[tr.key] = grade(itemOf(r, tr.key), ok); save(r);
    const log = store.get("opLog", {}), d = (log[day(Date.now())] ||= { a: 0, c: 0 }); d.a++; if (ok) d.c++; store.set("opLog", log); touch("prefs");
    tr.sess.asked++; if (ok) { tr.sess.ok++; if (tr.mode === "learn") tr.sess.learned++; }
  }
  function startSession(scope, m) {
    const rs = scope === "all" ? reps : reps.filter(r => r.id === scope); let queue = [];
    if (m === "review") queue = rs.flatMap(r => queues(r).rev.map(k => ({ r, k }))).slice(0, 25);
    else if (m === "learn") queue = rs.flatMap(r => queues(r).nw.sort((a, b) => depth(r, a) - depth(r, b)).slice(0, 8).map(k => ({ r, k })));
    else if (!rs.some(r => userKeys(r).length)) { toast("Add moves for your own color first.", "info"); return false; }
    if (m !== "practice" && !queue.length) { toast(m === "review" ? "Nothing is due right now." : "No new positions to learn.", "info"); return false; }
    Object.assign(tr, { mode: m, scope, queue, qi: 0, rs, sess: { asked: 0, ok: 0, learned: 0, t0: Date.now() } }); mode = "train"; tab = "rep";
    m === "practice" ? practiceLine() : loadItem(); return true;
  }
  function loadItem() {
    const it = tr.queue[tr.qi]; if (!it) { tr.state = "done"; tr.chess = null; return draw(); }
    const path = bfsPath(it.r, it.k); if (!path) { tr.qi++; return loadItem(); }
    const c = new Chess(); for (const e of path) c.move(mv(e.uci)); const lm = path.at(-1);
    Object.assign(tr, { rep: it.r, key: it.k, chess: c, sans: path.map(e => e.san), last: lm ? mv(lm.uci) : null, expected: it.r.positions[it.k].moves, state: "ask", misses: 0, graded: false, sq: null, marks: [], notes: [] }); draw();
  }
  function practiceLine() { const rs = tr.rs.filter(r => userKeys(r).length), r = rs[Math.floor(Math.random() * rs.length)]; Object.assign(tr, { rep: r, chess: new Chess(), sans: [], last: null, sq: null, marks: [] }); practiceStep(); }
  function practiceStep() {
    const r = tr.rep, key = fenKey(tr.chess.fen()), moves = r.positions[key]?.moves || [];
    if (!moves.length) { tr.state = "lineend"; return draw(); }
    if (tr.chess.turn() === r.color) { Object.assign(tr, { key, expected: moves, state: "ask", misses: 0, graded: false, notes: [] }); return draw(); }
    const pick = moves[Math.floor(Math.random() * moves.length)], mine = tr.chess; tr.state = "wait"; draw();
    setTimeout(() => { if (!el.isConnected || tr.chess !== mine) return; mine.move(mv(pick.uci)); play("move"); tr.last = mv(pick.uci); tr.sans.push(pick.san); practiceStep(); }, 450);
  }
  function answer(from, to) {
    const m = tr.chess.moves({ square: from, verbose: true }).find(x => x.to === to); if (!m || (tr.state !== "ask" && tr.state !== "wrong")) return false;
    const uci = from + to + (m.promotion ? "q" : ""), e = tr.expected.find(x => x.uci === uci); tr.sq = null; tr.marks = [];
    if (!e) { tr.misses++; if (!tr.graded) { tr.graded = true; gradeItem(false); } tr.marks = [{ sq: from, cls: "bad" }]; if (tr.misses >= 2) { tr.state = "reveal"; tr.notes = noteList(tr.expected[0]); } else tr.state = "wrong"; draw(); return false; }
    if (!tr.graded) { tr.graded = true; gradeItem(true); }
    tr.chess.move(mv(e.uci)); tr.last = mv(e.uci); tr.sans.push(e.san); tr.clean = tr.misses === 0; tr.notes = noteList(e); tr.marks = [{ sq: to, cls: "good" }]; tr.state = "note"; draw();
    if (!tr.notes.length && tr.mode !== "learn") { const c = tr.chess; setTimeout(() => { if (el.isConnected && tr.state === "note" && tr.chess === c) cont(); }, 700); }
    return true;
  }
  function cont() {
    if (tr.mode === "practice") { if (tr.state === "reveal") { const e = tr.expected[0]; tr.chess.move(mv(e.uci)); tr.sans.push(e.san); tr.last = mv(e.uci); } tr.state === "lineend" ? practiceLine() : practiceStep(); }
    else { tr.qi++; loadItem(); }
  }
  function tside() {
    const s = tr.state, r = tr.rep, col = r.color === "w" ? "White" : "Black", e0 = tr.expected?.[0], nm = book?.nameAt(tr.chess.fen());
    const head = `<p class="muted fine">${esc(r.name)}${nm ? " · " + esc(nm.name) : ""}</p><p class="muted fine line">${esc(fmtLine(tr.sans) || "Start position")}</p>`;
    if (s === "ask" || s === "wrong") return head + `<h2>Your move (${col})</h2>` + (tr.mode === "learn" ? `<div class="hint">New move: <strong>${esc(e0.san)}</strong>${e0.comment ? `<br>${esc(e0.comment)}` : ""}${tr.expected.length > 1 ? `<br><span class="muted fine">Also in your repertoire: ${tr.expected.slice(1).map(m => esc(m.san)).join(", ")}</span>` : ""}<br><span class="muted fine">Play it on the board to lock it in.</span></div>` : "<p>Play the move from your repertoire.</p>")
      + (s === "wrong" ? '<p class="err">✗ Not in your repertoire here. Try again.</p>' : "") + `<div class="nav-row"><button data-act="hint">${BULB} Hint</button><button data-act="show">Show answer</button><button data-act="skip">Skip</button></div><p class="muted fine">Click or drag a piece. Press H for a hint.</p>`;
    if (s === "note" || s === "reveal") return head + `<h2>${s === "reveal" ? `Answer: ${esc(e0.san)}` : tr.clean ? "✓ Correct" : "✓ Got it"}</h2>${tr.notes.length ? tr.notes.map(n => `<div class="why"><p>${esc(n)}</p></div>`).join("") : '<p class="muted">No notes on this move. Add a comment in the editor to remember the idea behind it.</p>'}<div class="nav-row"><button class="primary" data-act="cont">Continue <span class="fine">(Enter)</span></button></div>`;
    if (s === "lineend") return head + `<h2>Line complete</h2><p>That is the end of this line.</p><div class="nav-row"><button class="primary" data-act="cont">Next line <span class="fine">(Enter)</span></button></div>`;
    return head + '<p class="muted"><span class="spin"></span> Opponent plays…</p>';
  }
  function drawTrain() {
    const s = tr.state, sess = tr.sess, pct = tr.queue.length ? Math.round(Math.min(tr.qi, tr.queue.length) / tr.queue.length * 100) : 0;
    const head = `<div class="card compact"><div class="runrow"><button class="sm ghost" data-back>← Repertoires</button><div class="seg">${Object.entries(MODES).map(([k, t]) => `<button data-mode="${k}" aria-pressed="${k === tr.mode}">${t}</button>`).join("")}</div>
      <span class="muted fine">${sess.ok}/${sess.asked} correct${tr.queue.length && s !== "done" ? ` · ${Math.min(tr.qi + 1, tr.queue.length)} of ${tr.queue.length}` : ""}</span></div>${tr.queue.length ? `<progress max="100" value="${pct}"></progress>` : ""}</div>`;
    if (s === "done") { const acc = sess.asked ? Math.round(sess.ok / sess.asked * 100) : 0, secs = Math.round((Date.now() - sess.t0) / 1000), t = (v, l) => `<div class="tile"><span class="tv">${v}</span><span class="muted">${l}</span></div>`;
      q("#body").innerHTML = head + `<div class="card empty"><h2>Session complete</h2><div class="tiles" style="justify-content:center">${t(`${sess.ok}/${sess.asked}`, "right on the first try")}${t(acc + "%", "accuracy")}${tr.mode === "learn" ? t(sess.learned, "positions learned") : ""}${t(secs >= 60 ? Math.round(secs / 60) + " min" : secs + " s", "time")}</div><div class="nav-row" style="justify-content:center"><button class="primary" data-act="again">Train again</button><button data-back>Back to repertoires</button></div></div>`; return; }
    q("#body").innerHTML = head + `<div class="pz"><div class="pz-board"><div id="tboard" class="bd"></div></div><div class="card pz-side">${tside()}</div></div>`;
    const c = tr.chess, ask = s === "ask" || s === "wrong", arrow = (s === "reveal" || (tr.mode === "learn" && ask)) ? mv(tr.expected[0].uci) : null;
    renderBoard(q("#tboard"), { chess: c, flip: tr.rep.color === "b", last: tr.last, selected: tr.sq, marks: tr.marks, arrow, targets: ask && tr.sq ? c.moves({ square: tr.sq, verbose: true }).map(m => m.to) : [] });
  }

  // ---------- Library ----------
  const lineIn = (r, e) => { try { const c = new Chess(); for (const san of e.moves) { const k = fenKey(c.fen()), m = c.move(san); if (!r.positions[k]?.moves.some(x => x.uci === m.from + m.to + (m.promotion || ""))) return false; } return true; } catch { return false; } };
  const libHtml = () => { const ql = lib.q.toLowerCase(), l = []; book.entries.forEach((e, i) => { if ((!lib.eco || e.eco[0] === lib.eco) && (!ql || e.name.toLowerCase().includes(ql) || e.eco.toLowerCase() === ql)) l.push([e, i]); });
    return l.slice(0, 120).map(([e, i]) => `<button class="repi ${i === lib.i ? "on" : ""}" data-lib="${i}"><span class="chip">${e.eco}</span><span class="nm">${esc(e.name)}</span></button>`).join("") + (l.length > 120 ? `<p class="muted fine">${l.length - 120} more: refine your search.</p>` : l.length ? "" : '<p class="muted fine">No opening matches.</p>'); };
  const libFilter = e => (!lib.eco || e.eco[0] === lib.eco) && (!lib.q || e.name.toLowerCase().includes(lib.q.toLowerCase()) || e.eco.toLowerCase() === lib.q.toLowerCase());
  const libCount = () => { const n = book.entries.filter(libFilter).length; return `${n === book.entries.length ? n : n + " of " + book.entries.length} openings${book.isFull ? " (full Lichess database)" : " (basic set)"}`; };
  function addEntries(entries, target, color, label) {
    let r = target === "new" ? reps.find(x => x.name === label && x.color === color) : reps.find(x => x.id === target); const fresh = !r; // never create the same repertoire twice
    if (fresh) { r = newRep(label, color, color === "w" ? "White openings" : "Black openings"); reps.push(r); sortReps(); }
    let added = 0; for (const e of entries) { const c = new Chess(); let last = null; for (const san of e.moves) { const before = c.fen(), m = c.move(san), res = addEdge(r, before, c.fen(), { uci: m.from + m.to + (m.promotion || ""), san: m.san }); if (res.added) added++; last = res.e; } if (last && !last.comment) last.comment = `${e.eco} ${e.name}`; }
    save(r); lib.target = r.id; lib.done = r.id; return { r, added };
  }
  function drawLib() {
    if (!book) { q("#body").innerHTML = `<p class="muted"><span class="spin"></span> Loading the opening book…</p>`; return; }
    const e = lib.i >= 0 ? book.entries[lib.i] : null; let c = null, tgt = null, have = false, fam = "", famList = [], missing = 0;
    if (e) { c = new Chess(); for (const m of e.moves.slice(0, lib.k)) c.move(m); tgt = lib.target === "new" ? null : reps.find(x => x.id === lib.target); if (lib.target !== "new" && !tgt) lib.target = "new";
      have = Boolean(tgt && lineIn(tgt, e)); fam = family(e.name); famList = book.entries.filter(x => family(x.name) === fam).slice(0, 80); missing = tgt ? famList.filter(x => !lineIn(tgt, x)).length : famList.length; }
    q("#body").innerHTML = `<div class="op"><div class="op-l"><input id="lq" type="search" placeholder="Search (e.g. Sicilian, Najdorf, B90)" value="${esc(lib.q)}" aria-label="Search openings">
      <div class="seg tags">${[["", "All"], ..."ABCDE"].map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<button data-eco="${v}" aria-pressed="${v === lib.eco}">${t}</button>`; }).join("")}</div>
      <p class="muted fine" id="lcount">${libCount()}</p><div class="libl">${libHtml()}</div>
      ${book.isFull ? "" : '<button data-act="lib-dl">⬇ Download the full Lichess database (3,500+ openings)</button>'}<p class="muted fine" id="dlmsg">${esc(lib.dl)}</p></div>
      <div>${e ? `<div class="card"><div class="perf-h"><div><h2>${esc(e.name)}</h2><p class="muted fine"><span class="chip">${e.eco}</span> ${esc(fmtLine(e.moves))}</p></div></div>
        <div class="pz libpz"><div><div id="lboard" class="bd"></div><div class="ctrl"><div class="btns"><button data-lk="start" aria-label="Start">⏮</button><button data-lk="-1" aria-label="Back">◀</button><button data-lk="1" aria-label="Forward">▶</button><button data-lk="end" aria-label="End">⏭</button></div></div></div>
        <div class="card pz-side"><h2>Add to a repertoire</h2><label for="lt">Repertoire</label><select id="lt"><option value="new">New repertoire…</option>${reps.map(r => `<option value="${r.id}" ${r.id === lib.target ? "selected" : ""}>${esc(r.name)} (${r.color === "w" ? "White" : "Black"})</option>`).join("")}</select>
          ${tgt ? "" : `<label for="ln">Name</label><input id="ln" value="${esc(lib.name || fam)}"><label for="lc">I play</label><select id="lc"><option value="w" ${lib.color === "w" ? "selected" : ""}>White</option><option value="b" ${lib.color === "b" ? "selected" : ""}>Black</option></select>`}
          <div class="nav-row"><button class="primary" data-act="lib-add" ${have ? "disabled" : ""}>${have ? "✓ Already in this repertoire" : "Add this line"}</button><button data-act="lib-fam" ${missing ? "" : "disabled"}>${missing ? `Add ${missing} “${esc(fam)}” line${missing > 1 ? "s" : ""}` : `All “${esc(fam)}” lines added`}</button></div>
          ${lib.done ? '<p><button class="sm" data-act="gorep">Open this repertoire</button></p>' : ""}</div></div></div>` : `<div class="card empty"><h2>Pick an opening</h2><p class="muted">Browse well-known openings, preview the moves on the board, then add them to a repertoire with one click.</p></div>`}</div></div>`;
    if (c) renderBoard(q("#lboard"), { chess: c });
  }

  // ---------- Progress ----------
  function drawStats() {
    if (!reps.length) { q("#body").innerHTML = `<div class="card empty"><h2>No progress yet</h2><p class="muted">Create a repertoire and train it. Your progress appears here.</p></div>`; return; }
    const all = reps.map(r => ({ r, s: repStats(r), qu: queues(r) })), T = all.reduce((a, x) => ({ user: a.user + x.s.user, learned: a.learned + x.s.learned, due: a.due + x.qu.rev.length, fresh: a.fresh + x.qu.nw.length, att: a.att + x.s.att, sol: a.sol + x.s.sol }), { user: 0, learned: 0, due: 0, fresh: 0, att: 0, sol: 0 });
    const log = store.get("opLog", {}), days = [...Array(14)].map((_, i) => { const d = day(Date.now() - (13 - i) * DAY); return { d, a: 0, c: 0, ...(log[d] || {}) }; }), mx = Math.max(1, ...days.map(x => x.a));
    const trouble = all.flatMap(({ r }) => Object.entries(r.items).filter(([, it]) => it.srs.lapses > 0).map(([k, it]) => ({ r, k, it }))).sort((a, b) => b.it.srs.lapses - a.it.srs.lapses).slice(0, 8);
    const tile = (t, v) => `<div class="tile"><span class="tv">${v}</span><span class="muted">${t}</span></div>`;
    q("#body").innerHTML = `<section class="card"><div class="tiles">${tile("Your positions", T.user)}${tile("Learned", T.learned)}${tile("Due now", T.due)}${tile("New", T.fresh)}${tile("Accuracy", T.att ? Math.round(T.sol / T.att * 100) + "%" : "–")}</div></section>
      <section class="card"><h2>Last 14 days</h2><div class="bars">${days.map(x => `<div class="bar" title="${x.d}: ${x.c} of ${x.a} correct"><i style="height:${x.a / mx * 100}%"></i><span>${x.d.slice(8)}</span></div>`).join("")}</div><p class="muted fine">Answers per day (first try only).</p></section>
      <section class="card flush"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Repertoire</th><th>Color</th><th>Positions</th><th>Learned</th><th>Due</th><th>New</th><th>Accuracy</th></tr></thead><tbody>${all.map(({ r, s, qu }) => `<tr><td><strong>${esc(r.name)}</strong>${r.folder ? ` <span class="muted fine">${esc(r.folder)}</span>` : ""}</td><td>${r.color === "w" ? "White" : "Black"}</td><td>${s.user}</td><td>${s.learned}${s.user ? ` <span class="muted fine">(${Math.round(s.learned / s.user * 100)}%)</span>` : ""}</td><td>${qu.rev.length}</td><td>${qu.nw.length}</td><td>${s.att ? Math.round(s.sol / s.att * 100) + "%" : "–"}</td></tr>`).join("")}</tbody></table></div></section>
      <section class="card"><h2>Moves you forget most</h2>${trouble.length ? `<ul class="list">${trouble.map(({ r, k, it }) => `<li><div><strong>${esc(r.positions[k]?.moves[0]?.san || "?")}</strong> <span class="muted">after ${esc(fmtLine((bfsPath(r, k) || []).map(e => e.san)) || "the start")}</span><br><span class="muted fine">${esc(r.name)} · forgotten ${it.srs.lapses} time${it.srs.lapses > 1 ? "s" : ""}</span></div></li>`).join("")}</ul>` : '<p class="muted">Nothing forgotten yet.</p>'}</section>`;
  }

  function draw() {
    el.querySelectorAll("#tabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === tab)); q("#tabs").hidden = tab === "rep" && mode === "train";
    (tab === "lib" ? drawLib : tab === "stats" ? drawStats : mode === "edit" ? drawEdit : mode === "train" ? drawTrain : drawList)();
  }
  async function act(a, r) {
    if (a === "create") { const name = q("#nn").value.trim(), color = q("#nc").value; if (!name) { q("#cmsg").textContent = "Enter a name."; return; } if (reps.some(x => x.name.toLowerCase() === name.toLowerCase() && x.color === color)) { q("#cmsg").textContent = "You already have a repertoire with this name and color."; return; }
      const n = newRep(name, color, q("#nf").value.trim()), text = await readText("#np", "#nfile"), res = text.trim() ? importPgn(text, Chess, n) : null; reps.push(n); sortReps(); sel = n.id; await save(n); toast(res ? importMsg(res) : `Created “${name}”.`, "ok"); resetEd(); mode = "edit"; draw(); }
    else if (a === "newopen") { q("#newbox").open = true; q("#nn")?.focus(); }
    else if (a === "exp" && r) { downloadText(`${r.name.replace(/[^\w-]+/g, "_")}.pgn`, exportPgn(r), "application/x-chess-pgn"); toast("Repertoire exported as PGN.", "ok"); }
    else if (a === "undo" && r && ed.undo) { const pos = r.positions[ed.undo.key], i = pos ? pos.moves.findIndex(m => m.uci === ed.undo.uci) : -1; if (i >= 0) { pos.moves.splice(i, 1); pruneRep(r); await save(r); } ed.undo = null; gotoPath(ed.moves.slice(0, Math.max(0, ed.i - 1)).map(m => m.uci).join(",")); toast("Move removed.", "ok", 1800); draw(); }
    else if (a === "imp" && r) q("#impbox").open = true;
    else if (a === "doimp" && r) { const text = await readText("#ip", "#ifile"); if (!text.trim()) { toast("Paste PGN text or choose a file first.", "info"); return; } const res = importPgn(text, Chess, r); await save(r); toast(importMsg(res), res.added ? "ok" : "info"); resetEd(); draw(); }
    else if (a === "ren" && r) { const n = await promptDialog({ title: "Rename repertoire", label: "Name", value: r.name }); if (n?.trim()) { r.name = n.trim(); sortReps(); await save(r); draw(); } }
    else if (a === "fold" && r) { const f = await promptDialog({ title: "Move to folder", label: "Folder name (empty = no folder)", value: r.folder || "" }); if (f !== null) { r.folder = f.trim(); sortReps(); await save(r); draw(); } }
    else if (a === "del" && r) { if (await confirmDialog({ title: `Delete “${r.name}”?`, body: "The repertoire and its training progress are deleted. This cannot be undone.", ok: "Delete", danger: true })) { await db.delRep(r.id); remove("rep", r.id); reps = reps.filter(x => x.id !== r.id); sel = null; mode = "list"; toast("Repertoire deleted.", "ok"); draw(); } }
    else if (a === "lib-add" || a === "lib-fam") { const e = book.entries[lib.i], tgt = lib.target, fam = family(e.name), color = q("#lc")?.value || lib.color, label = (q("#ln")?.value.trim()) || fam;
      const es = a === "lib-add" ? [e] : book.entries.filter(x => family(x.name) === fam).slice(0, 80), res = addEntries(es, tgt, color, a === "lib-add" && !q("#ln") ? e.name : label);
      toast(`Added ${res.added} new move${res.added === 1 ? "" : "s"} to “${res.r.name}”.`, "ok"); draw(); }
    else if (a === "gorep") { sel = lib.done; resetEd(); tab = "rep"; mode = "edit"; draw(); }
    else if (a === "lib-dl") { lib.dl = "Starting…"; draw(); try { book = await downloadFull(m => { lib.dl = m; q("#dlmsg") && (q("#dlmsg").textContent = m); }); lib.dl = ""; toast(`Opening book updated: ${book.entries.length} openings.`, "ok"); } catch (err) { lib.dl = ""; toast("Download failed: " + err.message, "error", 6000); } draw(); }
    else if (a === "hint" && tr.expected) { if (!tr.graded) { tr.graded = true; gradeItem(false); } tr.marks = [{ sq: tr.expected[0].uci.slice(0, 2), cls: "hint" }]; draw(); }
    else if (a === "show" && (tr.state === "ask" || tr.state === "wrong")) { if (!tr.graded) { tr.graded = true; gradeItem(false); } tr.state = "reveal"; tr.notes = noteList(tr.expected[0]); tr.marks = []; draw(); }
    else if (a === "skip") { if (tr.mode === "practice") practiceLine(); else { tr.qi++; loadItem(); } }
    else if (a === "cont") cont();
    else if (a === "again") { if (!startSession(tr.scope, tr.mode)) { mode = "list"; draw(); } }
  }
  el.addEventListener("click", async e => {
    const t = e.target.closest("[data-tab],[data-train],[data-edit],[data-back],[data-act],[data-ed],[data-pm],[data-dm],[data-path],[data-mode],[data-lib],[data-lk],[data-eco]"); if (!t) return; const d = t.dataset, r = rep();
    if (d.tab) { tab = d.tab; if (tab === "rep" && mode === "train") mode = "list"; draw(); }
    else if (d.train !== undefined) { const rs = d.train === "all" ? reps : reps.filter(x => x.id === d.train), due = rs.some(x => queues(x).rev.length), nw = rs.some(x => queues(x).nw.length); startSession(d.train, due ? "review" : nw ? "learn" : "practice"); }
    else if (d.edit) { sel = d.edit; resetEd(); mode = "edit"; draw(); }
    else if (d.back !== undefined) { mode = "list"; tr.state = "idle"; tr.chess = null; draw(); }
    else if (d.mode) { if (d.mode !== tr.mode) startSession(tr.scope, d.mode); }
    else if (d.path !== undefined) { gotoPath(d.path); draw(); }
    else if (d.ed) { ed.i = d.ed === "start" ? 0 : Math.max(0, Math.min(ed.moves.length, ed.i + (d.ed === "back" ? -1 : 1))); ed.sq = null; ed.marks = []; draw(); }
    else if (d.pm !== undefined && r) { const m = r.positions[fenKey(ed.fens[ed.i])].moves[+d.pm]; edMove(m.uci.slice(0, 2), m.uci.slice(2, 4)); draw(); }
    else if (d.dm !== undefined && r) { const pos = r.positions[fenKey(ed.fens[ed.i])], m = pos.moves[+d.dm];
      if (await confirmDialog({ title: `Delete ${m.san}?`, body: "This move and everything that only follows from it are removed from the repertoire.", ok: "Delete", danger: true })) { pos.moves.splice(+d.dm, 1); pruneRep(r); await save(r); resetEd(); draw(); } }
    else if (d.lib !== undefined) { lib.i = +d.lib; lib.k = book.entries[lib.i].moves.length; lib.done = null; draw(); }
    else if (d.lk) { const n = book.entries[lib.i].moves.length; lib.k = d.lk === "start" ? 0 : d.lk === "end" ? n : Math.max(0, Math.min(n, lib.k + +d.lk)); draw(); }
    else if (d.eco !== undefined) { lib.eco = d.eco; draw(); }
    else if (d.act) await act(d.act, r);
  });
  el.addEventListener("change", async e => {
    const t = e.target, r = rep(); if (t.id === "lt") { lib.target = t.value; lib.done = null; draw(); return; } if (t.id === "lc") { lib.color = t.value; return; } if (t.id === "ln") { lib.name = t.value; return; }
    if (!r || mode !== "edit") return; const pos = () => (r.positions[fenKey(ed.fens[ed.i])] ||= { moves: [] });
    if (t.dataset.addchk !== undefined) ed.add = t.checked;
    else if (t.dataset.cm !== undefined) { pos().moves[+t.dataset.cm].comment = t.value.trim() || undefined; await save(r); toast("Comment saved.", "ok", 1500); }
    else if (t.id === "pc") { pos().comment = t.value.trim() || undefined; await save(r); toast("Notes saved.", "ok", 1500); }
  });
  xp = createExplorer({ root: el, Chess, getFen: () => ed.fens[ed.i], getPly: () => ed.i, loadGames: async () => withUser(await db.all(), store.get("accounts", {})), onPick: u => { if (mode === "edit" && edMove(u.slice(0, 2), u.slice(2, 4))) draw(); } });
  el.addEventListener("input", e => { if (e.target.id === "lq") { lib.q = e.target.value; q(".libl").innerHTML = libHtml(); q("#lcount").textContent = libCount(); } });
  bindBoard(el, "#eboard", {
    own: sq => mode === "edit" && rep() && (c => c.get(sq)?.color === c.turn())(new Chess(ed.fens[ed.i])), sel: () => ed.sq, select: sq => { ed.sq = sq; ed.marks = []; draw(); },
    targets: () => ed.sq ? new Chess(ed.fens[ed.i]).moves({ square: ed.sq, verbose: true }).map(m => m.to) : [],
    move: (f, t) => { const ok = edMove(f, t); if (ok) { ed.sq = null; draw(); } return ok; }, flash: (sq, cls) => { ed.marks = [{ sq, cls }]; ed.sq = null; draw(); }
  });
  bindBoard(el, "#tboard", {
    own: sq => mode === "train" && (tr.state === "ask" || tr.state === "wrong") && tr.chess.get(sq)?.color === tr.chess.turn(), sel: () => tr.sq, select: sq => { tr.sq = sq; tr.marks = []; draw(); },
    targets: () => tr.sq ? tr.chess.moves({ square: tr.sq, verbose: true }).map(m => m.to) : [], move: answer, flash: (sq, cls) => { if (tr.state === "ask" || tr.state === "wrong") { tr.marks = [{ sq, cls }]; tr.sq = null; draw(); } }
  });
  offKeys?.(); const key = e => {
    if (!el.isConnected) { offKeys?.(); return; } if (mode !== "train" || tab !== "rep" || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === "Enter" && ["note", "reveal", "lineend"].includes(tr.state)) { e.preventDefault(); cont(); } else if ((e.key === "h" || e.key === "H") && (tr.state === "ask" || tr.state === "wrong")) act("hint");
  };
  document.addEventListener("keydown", key); offKeys = () => document.removeEventListener("keydown", key);
  getBook().then(b => { book = b; if (tab === "lib" || (tab === "rep" && mode === "edit")) draw(); }).catch(() => {});
  if (ctx.arg?.startsWith("lib")) { tab = "lib"; lib.q = decodeURIComponent(ctx.arg.split("/")[1] || ""); }
  draw();
}
