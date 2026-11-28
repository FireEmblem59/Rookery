import { esc } from "../util.js";
import { groups, resultsPerf, ownRating, phaseStats, phaseRatings, ELO_PER_LN, MIN_PHASE_MOVES, MIN_RATED_GAMES } from "../performance.js";
const PH = { o: "Opening", m: "Middlegame", e: "Endgame" };
export async function renderPerf(box, { db, gs }) {
  const gp = groups(gs.filter(g => g.color));
  if (!gp.length) { box.innerHTML = `<h2>Performance rating</h2><p class="muted">Shown once you have games where your username is recognized.</p>`; return; }
  const analyses = new Map((await db.allAnalyses()).map(a => [a.id, a])); let key = gp[0].key;
  async function draw() {
    const grp = gp.find(x => x.key === key) || gp[0], g = grp.games, perf = resultsPerf(g), done = g.filter(x => analyses.has(x.id)), miss = done.filter(x => !analyses.get(x.id).rev);
    if (miss.length) {
      box.innerHTML = `<h2>Performance rating</h2><p class="muted"><span class="spin"></span> Updating ${miss.length} older analyses…</p>`;
      try { const { ensureProcessed } = await import("../analyzer.js"); for (const x of miss) analyses.set(x.id, await ensureProcessed(x, analyses.get(x.id), x.color)); } catch (e) { console.warn(e); }
    }
    const revs = done.flatMap(x => (analyses.get(x.id).rev || []).filter(m => m.c === (x.color === "white" ? "w" : "b"))), ps = phaseStats(revs), own = ownRating(g);
    const anchor = perf && perf.n >= MIN_RATED_GAMES ? { v: perf.rating, label: "your results-based performance rating" } : own ? { v: own, label: "your average rating in the PGN headers" } : null;
    const pr = anchor ? phaseRatings(anchor.v, ps) : null, rated = pr ? Object.entries(pr).filter(([, v]) => v) : [], weakest = rated.length > 1 ? [...rated].sort((a, b) => a[1].rating - b[1].rating)[0][0] : null, ok = perf && perf.n >= MIN_RATED_GAMES;
    box.innerHTML = `<div class="perf-h"><h2>Performance rating</h2><select id="pg" aria-label="Game type">${gp.map(x => `<option value="${x.key}" ${x.key === grp.key ? "selected" : ""}>${esc(x.label)} (${x.games.length})</option>`).join("")}</select></div>
      <div class="perf"><div class="pbig"><span class="big">${ok ? perf.rating : "–"}</span><span class="muted fine">${perf ? `${perf.n} rated games · ${Math.round(perf.score * 100)}% score · avg. opponent ${perf.avgOpp}` : "No games with known opponent ratings"}</span>
        ${ok ? `<span class="chip">${perf.n < 10 ? "Low confidence" : "Based on " + perf.n + " games"}</span>` : perf ? `<span class="chip">Needs ${MIN_RATED_GAMES}+ rated games</span>` : ""}</div>
      <div class="phases">${["o", "m", "e"].map(k => { const x = ps[k], r = pr?.[k];
        return `<div class="ph-tile ${k === weakest ? "weak" : ""}"><span class="muted">${PH[k]}</span><span class="big sm">${r ? r.rating : "–"}</span>${r ? `<span class="${r.delta >= 0 ? "t-win" : "t-loss"} fine">${r.delta >= 0 ? "+" : ""}${r.delta} vs overall</span>` : `<span class="muted fine">${x.n}/${MIN_PHASE_MOVES} moves analyzed</span>`}
          <span class="muted fine">${x.n ? `${x.acc.toFixed(0)}% accuracy · ${x.acpl.toFixed(0)} cp loss` : ""}</span>${k === weakest ? '<span class="chip">Weakest</span>' : ""}</div>`; }).join("")}</div></div>
      <p class="muted fine">${done.length} of ${g.length} games analyzed. ${anchor ? `Phase ratings are anchored on ${anchor.label}.` : "Phase ratings need rated games."} <a href="#/games">Analyze more games</a></p>
      <details><summary class="fine">How this is calculated</summary><p class="muted fine"><strong>Performance rating</strong> uses the FIDE method on your results: average opponent rating plus a rating difference derived from your score (needs ${MIN_RATED_GAMES}+ games with known opponent ratings; under 10 games is low confidence). Ratings are not comparable across platforms or time controls, so each type is shown separately.
      <strong>Phase ratings are estimates</strong>: your performance rating shifted by how your average centipawn loss in that phase compares with your overall average, assuming about ${ELO_PER_LN} Elo per unit of ln(ACPL). That scale is a rule of thumb, not a calibrated model. Opening = first 10 moves, endgame = total piece material of 20 or less, otherwise middlegame; at least ${MIN_PHASE_MOVES} analyzed moves per phase are needed.</p></details>`;
    box.querySelector("#pg").onchange = e => { key = e.target.value; draw(); };
  }
  await draw();
}
