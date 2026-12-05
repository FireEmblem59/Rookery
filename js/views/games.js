import { esc, wdlBar, fmtTC, downloadText, plural, BOLT } from "../util.js";
import { splitPgn, toGame, withUser } from "../pgn.js";
import { syncSource, friendly } from "../sync.js";
import { toast, confirmDialog } from "../ui.js";
const NAMES = { chesscom: "Chess.com", lichess: "Lichess", manual: "PGN" }, RES = { win: "Win", loss: "Loss", draw: "Draw" };
const seg = (k, opts) => `<div class="seg" data-k="${k}">${opts.map(([v, t]) => `<button data-v="${v}" aria-pressed="${v === ""}">${t}</button>`).join("")}</div>`;
export default async function games(el, ctx) {
  const { store, db } = ctx, acc = store.get("accounts", {}), connected = ["lichess", "chesscom"].filter(k => acc[k]);
  const f = { source: "", color: "", outcome: "", speed: "", text: "" }; let rows = [], analyzed = new Set(), shown = 60, syncing = false, lastList = [], batching = false, cancel = false;
  el.innerHTML = `<header class="ph"><div><h1>My games</h1><p class="muted" id="sub"></p></div><div class="ph-actions">
    ${connected.length ? '<button class="primary" id="sync">↻ Sync now</button>' : '<a class="btn primary" href="#/settings">Connect an account</a>'}<details class="menu" id="bm"><summary class="btn">${BOLT} Analyze games ▾</summary><div class="menu-list"><p class="muted fine">Picks the newest games from the list below (filters apply) that are not analyzed yet.</p>
      ${[1, 2, 5, 10, 15, 20].map(n => `<button data-bn="${n}">Last ${n} game${n > 1 ? "s" : ""}</button>`).join("")}<button data-bn="all">All games shown</button></div></details><button id="pgnbtn">Import PGN</button><button id="expbtn">Export PGN</button></div></header>
  <div class="statusbar" id="stat"></div><div id="batch"></div>
  <details class="card" id="pgnbox"><summary>Paste or upload PGN</summary><label for="pf">PGN file</label><input id="pf" type="file" accept=".pgn,.txt">
    <label for="pt">…or paste PGN text (one or many games)</label><textarea id="pt" rows="5"></textarea><div class="row"><button class="primary" id="pi">Import</button><span id="pm" role="status" class="muted"></span></div></details>
  <section class="card flush"><div class="toolbar"><input id="txt" type="search" placeholder="Search opponent or opening…" aria-label="Search games">
    ${seg("outcome", [["", "All"], ["win", "Wins"], ["draw", "Draws"], ["loss", "Losses"]])}${seg("color", [["", "Any color"], ["white", "White"], ["black", "Black"]])}
    <select data-k="speed" aria-label="Speed"><option value="">All speeds</option>${["bullet", "blitz", "rapid", "classical", "daily"].map(s => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}</select>
    <select data-k="source" aria-label="Source"><option value="">All sources</option><option value="lichess">Lichess</option><option value="chesscom">Chess.com</option><option value="manual">Manual PGN</option></select></div>
    <div class="sumrow" id="sum"></div><div id="list"></div></section>`;
  const q = s => el.querySelector(s);
  const load = async () => { rows = withUser(await db.all(), acc).sort((a, b) => b.ts - a.ts); analyzed = new Set(await db.analysisIds()); drawStatus(); drawList(); };
  function drawStatus(msg = "", err = "") {
    const last = store.get("lastSyncAt", 0);
    q("#stat").innerHTML = connected.length ? `${connected.map(k => `<span class="chip">${NAMES[k]} · ${esc(acc[k])}</span>`).join("")}<span class="muted">${syncing ? "" : last ? "Last synced " + new Date(last).toLocaleString(globalThis.__loc, { dateStyle: "medium", timeStyle: "short" }) : "Not synced yet"}</span>
      ${syncing ? '<span class="spin" aria-hidden="true"></span>' : ""}<span class="muted" role="status">${esc(msg)}</span><button class="sm ghost" id="full" ${syncing ? "disabled" : ""}>Re-import everything</button>${err ? `<p class="err" role="alert">${esc(err)}</p>` : ""}` : `<span class="muted">No chess account connected. Connect one in Settings, or import a PGN.</span>`;
  }
  async function run(full) {
    syncing = true; let added = 0, err = ""; q("#sync") && (q("#sync").disabled = true); drawStatus("Starting…");
    for (const k of connected) {
      try { const r = await syncSource(k, acc[k], { full, onProgress: m => drawStatus(m) }); added += r.added; }
      catch (x) { err += `${NAMES[k]}: ${friendly(x, NAMES[k])} `; }
    }
    syncing = false; q("#sync") && (q("#sync").disabled = false); await load(); drawStatus(`${plural(added, "new game")}.`, err); toast(err ? "Sync finished with issues." : `Sync complete: ${added} new game${added === 1 ? "" : "s"}.`, err ? "error" : "ok");
  }
  q("#sync")?.addEventListener("click", () => run(false));
  q("#stat").addEventListener("click", async e => { if (e.target.id === "full" && await confirmDialog({ title: "Re-import everything?", body: "All games from your connected accounts are fetched again. This can take a while.", ok: "Re-import" })) run(true); });
  q("#expbtn").onclick = () => { if (!lastList.length) { toast("No games to export.", "info"); return; } downloadText("rookery-games.pgn", lastList.map(g => g.pgn.trim()).join("\n\n") + "\n", "application/x-chess-pgn"); toast(`Exported ${lastList.length} game${lastList.length === 1 ? "" : "s"}.`, "ok"); };
  q("#pgnbtn").onclick = () => { q("#pgnbox").open = true; q("#pgnbox").scrollIntoView({ behavior: "smooth", block: "center" }); };
  q("#pi").onclick = async () => {
    const file = q("#pf").files[0], text = file ? await file.text() : q("#pt").value, parts = splitPgn(text), gs = parts.map(toGame).filter(Boolean);
    q("#pm").textContent = gs.length ? "" : "No valid standard-chess games found in that PGN."; if (!gs.length) return;
    const have = new Set((await db.all()).map(g => g.id)); await db.put(gs);
    q("#pm").textContent = `${plural(gs.filter(g => !have.has(g.id)).length, "new game")} imported` + (parts.length - gs.length ? `, ${parts.length - gs.length} skipped (variants or missing players).` : ".");
    q("#pt").value = ""; q("#pf").value = ""; await load();
  };
  q("#txt").oninput = e => { f.text = e.target.value.trim().toLowerCase(); shown = 60; drawList(); };
  el.querySelectorAll(".seg").forEach(s => s.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; f[s.dataset.k] = b.dataset.v; shown = 60;
    s.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); drawList(); }));
  el.querySelectorAll("select[data-k]").forEach(s => s.onchange = () => { f[s.dataset.k] = s.value; shown = 60; drawList(); });
  q("#list").addEventListener("click", e => {
    if (e.target.id === "more") { shown += 60; drawList(); return; } if (e.target.dataset.openpgn !== undefined) { q("#pgnbtn").click(); return; }
    const tr = e.target.closest("tr[data-id]"); if (tr && !e.target.closest("a")) location.hash = "/analysis/" + tr.dataset.id;
  });
  function drawList() {
    const list = rows.filter(g => ["source", "color", "outcome", "speed"].every(k => !f[k] || g[k] === f[k]) && (!f.text || (g.opp || g.white + " " + g.black).toLowerCase().includes(f.text) || (g.opening || "").toLowerCase().includes(f.text)));
    lastList = list; const c = o => list.filter(g => g.outcome === o).length, w = c("win"), d = c("draw"), l = c("loss");
    q("#sub").textContent = rows.length ? `${plural(rows.length, "game")} in your database` : "Your imported and pasted games live here."; q(".toolbar").hidden = !rows.length;
    q("#sum").innerHTML = rows.length ? `<strong>${list.length}</strong> <span class="muted">${list.length === 1 ? "game" : "games"}</span><span class="t-win">${w} W</span><span>${d} D</span><span class="t-loss">${l} L</span><div class="grow">${w + d + l ? wdlBar(w, d, l) : ""}</div>` : "";
    q("#list").innerHTML = !rows.length ? `<div class="empty"><div class="mini-board" aria-hidden="true"></div><h2>No games yet</h2><p class="muted">Sync a connected account, or import a PGN.</p><button data-openpgn>Import a PGN</button></div>`
      : !list.length ? `<div class="empty"><p class="muted">No games match these filters.</p></div>`
      : `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th class="hide-sm">Speed</th><th class="hide-md">Opening</th><th></th></tr></thead><tbody>${list.slice(0, shown).map(g => {
        const href = "#/analysis/" + encodeURIComponent(g.id), done = analyzed.has(g.id);
        return `<tr class="clk" data-id="${esc(encodeURIComponent(g.id))}"><td class="muted nw">${g.ts ? new Date(g.ts).toLocaleDateString(globalThis.__loc, { month: "short", day: "numeric", year: "numeric" }) : "–"}</td>
        <td class="nw"><span class="cdot ${g.color || ""}" title="${g.color ? "You played " + g.color : ""}"></span>${g.opp ? `<strong>${esc(g.opp)}</strong>${g.oppElo ? ` <span class="muted">${g.oppElo}</span>` : ""}` : esc(g.white) + " vs " + esc(g.black)}</td>
        <td>${g.outcome ? `<span class="pill ${g.outcome}">${RES[g.outcome]}</span>` : `<span class="pill">${esc(g.result)}</span>`}</td>
        <td class="hide-sm"><span class="chip">${g.speed}</span> <span class="muted fine">${fmtTC(g.timeControl)}</span></td><td class="hide-md opn" title="${esc(g.opening)}">${esc(g.opening || g.eco || "–")}</td>
        <td class="act nw">${done ? '<span class="done" title="Analyzed">✓</span>' : ""}<a class="btn sm" href="${esc(href)}">${done ? "Review" : "Analyze"}</a>${g.url ? `<a class="ext" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Open on ${NAMES[g.source]}" title="Open on ${NAMES[g.source]}">↗</a>` : ""}</td></tr>`; }).join("")}</tbody></table></div>
        ${list.length > shown ? `<p class="more"><button id="more">Show more (${list.length - shown} left)</button></p>` : ""}`;
  }
  const bx = () => q("#batch"); let wasRunning = false, unsub = null;
  q("#bm").addEventListener("click", e => { const b = e.target.closest("[data-bn]"); if (!b) return; q("#bm").open = false; startBatch(b.dataset.bn === "all" ? Infinity : +b.dataset.bn); });
  bx().addEventListener("click", async e => { if (e.target.id === "bcancel") { (await import("../batch.js")).cancelJob(); e.target.disabled = true; e.target.textContent = "Stopping…"; } if (e.target.dataset.x) bx().innerHTML = ""; });
  function drawJob(job) {
    if (!el.isConnected) { unsub?.(); return; }
    if (job.running) {
      if (!q("#bprog")) bx().innerHTML = `<div class="card compact"><div class="runrow"><strong id="bt"></strong><button class="sm" id="bcancel">Cancel</button></div><progress id="bprog" max="1000"></progress><p class="muted fine" id="bx"></p></div>`;
      q("#bt").textContent = `Analyzing game ${Math.min(job.i + 1, job.total)} of ${job.total}`; q("#bprog").value = Math.round((job.i + job.frac) / job.total * 1000); q("#bx").textContent = `${job.label} · it keeps running if you open another page`; wasRunning = true;
    } else if (wasRunning) {
      wasRunning = false; const r = job.result;
      bx().innerHTML = job.error ? `<div class="card compact"><p class="err">Could not run the analysis: ${esc(job.error)}</p><p class="muted fine">If the engine is missing, follow <code>vendor/README.md</code>.</p></div>`
        : r ? `<div class="card compact"><span class="done">${r.stopped ? "■" : "✓"}</span> <strong>${r.done} game${r.done === 1 ? "" : "s"} analyzed</strong>${r.stopped ? " (stopped early)" : ""}${r.failed ? `, ${r.failed} failed` : ""} · ${r.puzzles} new puzzle${r.puzzles === 1 ? "" : "s"}. <a href="#/puzzles">Open my puzzles</a> <button class="sm ghost" data-x="1">Dismiss</button></div>` : "";
      load();
    }
  }
  async function startBatch(count) {
    const B = await import("../batch.js"); if (B.job.running) { toast("An analysis is already running.", "info"); return; }
    if (!lastList.length) return; const todo = lastList.filter(g => !analyzed.has(g.id)).slice(0, count); // newest N that still need analysis
    if (!todo.length) { bx().innerHTML = `<div class="card compact"><span class="done">✓</span> All the games listed are already analyzed. <button class="sm ghost" data-x="1">Dismiss</button></div>`; return; }
    if (todo.length > 10 && !(await confirmDialog({ title: `Analyze ${todo.length} games?`, body: `This can take ${Math.ceil(todo.length * 0.5)} minutes or more. It runs in the background, so you can use other pages meanwhile; finished games are saved as they complete.`, ok: "Start" }))) return;
    B.start(todo);
  }
  import("../batch.js").then(B => { unsub = B.subscribe(drawJob); if (B.job.running) drawJob(B.job); }).catch(() => {});
  drawStatus(); await load();
}
