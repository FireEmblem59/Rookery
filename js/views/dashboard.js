import { esc, wdlBar, fmtTC, plural } from "../util.js";
import { withUser } from "../pgn.js";
import { renderPerf } from "./perfcard.js";
export default async function dashboard(el, { user, store, db }) {
  const acc = store.get("accounts", {}), gs = withUser(await db.all(), acc), ids = await db.analysisIds(), pz = await db.allPuzzles(), reps = await db.allReps(), now = Date.now();
  const n = o => gs.filter(g => g.outcome === o).length, w = n("win"), d = n("draw"), l = n("loss"), dec = w + d + l, due = pz.filter(p => !p.done && p.srs.due <= now).length;
  const recent = [...gs].sort((a, b) => b.ts - a.ts).slice(0, 5), tile = (t, v, c = "") => `<div class="tile"><span class="tv ${c}">${v}</span><span class="muted">${t}</span></div>`;
  const steps = [
    [Boolean(acc.chesscom || acc.lichess), "Connect a chess account", 'Add your Chess.com or Lichess username in <a href="#/settings">Settings</a>.'],
    [gs.length > 0, "Import your games", gs.length ? `${plural(gs.length, "game")} in your database.` : 'Sync from <a href="#/games">My games</a>.'],
    [ids.length > 0, "Analyze games with Stockfish", ids.length ? `${ids.length} game${ids.length > 1 ? "s" : ""} analyzed.` : 'Use “Analyze games” in <a href="#/games">My games</a> to analyze your last 1 to 20 games, or all of them.'],
    [pz.length > 0, "Train on puzzles from your mistakes", pz.length ? `${pz.length} puzzles, ${due} due now. <a href="#/puzzles">Train</a>` : "Puzzles appear after you analyze games."],
    [reps.length > 0, "Build an opening repertoire", reps.length ? `${reps.length} repertoire${reps.length > 1 ? "s" : ""}. <a href="#/openings">Train openings</a>` : 'Create one in the <a href="#/openings">Opening trainer</a> or import PGN lines.']];
  const pill = g => g.outcome ? `<span class="pill ${g.outcome}">${{ win: "Win", loss: "Loss", draw: "Draw" }[g.outcome]}</span>` : `<span class="pill">${esc(g.result)}</span>`;
  el.innerHTML = `<header class="ph"><div><h1>Welcome back, ${esc(user.name)}</h1><p class="muted">${gs.length ? "Here is how your imported games look." : "Import some games to see your results here."}</p></div>
    <div class="ph-actions">${due ? `<a class="btn primary" href="#/puzzles">Train ${due} due puzzle${due > 1 ? "s" : ""}</a>` : ""}<a class="btn ${due ? "" : "primary"}" href="#/games">${gs.length ? "Open my games" : "Import games"}</a></div></header>`
    + (gs.length ? `<section class="card"><div class="tiles">${tile("Games", gs.length)}${tile("Win rate", dec ? Math.round(w / dec * 100) + "%" : "–")}${tile("Record (W · D · L)", `${w} · ${d} · ${l}`, "sm")}${tile("Analyzed", ids.length)}${tile("Puzzles due", due)}</div>${dec ? wdlBar(w, d, l) : ""}
      <p class="muted fine">Counts only games where your username is recognized.</p></section><section class="card" id="perf"><p class="muted"><span class="spin"></span> Loading performance…</p></section>
      <section class="card"><h2>Recent games</h2><div class="tbl-wrap"><table class="tbl stack"><tbody>${recent.map(g => `<tr class="clk" data-id="${esc(encodeURIComponent(g.id))}"><td class="muted">${g.ts ? new Date(g.ts).toLocaleDateString(globalThis.__loc, { month: "short", day: "numeric" }) : "–"}</td>
      <td><span class="cdot ${g.color || ""}"></span>${g.opp ? `<a href="#/analysis/${encodeURIComponent(g.id)}">${esc(g.opp)}</a>` + (g.oppElo ? ` <span class="muted">${g.oppElo}</span>` : "") : esc(g.white + " vs " + g.black)}</td><td>${pill(g)}</td><td class="muted hide-md opn">${esc(g.opening || "–")}</td><td class="muted hide-sm">${fmtTC(g.timeControl)}</td></tr>`).join("")}</tbody></table></div></section>`
      : `<section class="card empty"><div class="mini-board" aria-hidden="true"></div><h2>No games yet</h2><p class="muted">Connect Chess.com or Lichess, or paste a PGN, and your games will appear here.</p><a class="btn primary" href="#/games">Go to My games</a></section>`)
    + (steps.every(s => s[0]) ? "" : `<section class="card"><h2>Your next steps</h2><ul class="list">${steps.map(([dn, t, s]) => `<li><span class="check ${dn ? "on" : ""}" aria-label="${dn ? "done" : "to do"}">${dn ? "✓" : ""}</span><div><strong>${t}</strong><br><span class="muted">${s}</span></div></li>`).join("")}</ul></section>`);
  el.querySelector("tbody")?.addEventListener("click", e => { const tr = e.target.closest("tr[data-id]"); if (tr) location.hash = "/analysis/" + tr.dataset.id; });
  const pf = el.querySelector("#perf"); if (pf) renderPerf(pf, { db, gs }).catch(e => { pf.innerHTML = `<h2>Performance rating</h2><p class="err">Could not compute: ${esc(e.message)}</p>`; });
}
