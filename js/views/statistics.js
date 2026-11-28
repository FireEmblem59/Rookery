import { esc, wdlBar, fmtTC, fmtDate } from "../util.js";
import { loadStatsData } from "../statsdata.js";
import { groups, resultsPerf, phaseStats, MIN_PHASE_MOVES } from "../performance.js";
import * as S from "../stats.js";
const PH = { o: "Opening", m: "Middlegame", e: "Endgame" };
function chart(vals, { min, max, fmt = v => Math.round(v), label, labels = [] }) {
  if (vals.length < 2) return '<p class="muted fine">Not enough data yet.</p>';
  const W = 640, H = 150, lo0 = min ?? Math.min(...vals), hi0 = max ?? Math.max(...vals), pad = (hi0 - lo0 || 2) * .12, lo = lo0 - pad, hi = hi0 + pad;
  const pts = vals.map((v, i) => [i / (vals.length - 1) * W, H - (v - lo) / (hi - lo) * H]), line = pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const tips = vals.map((v, i) => labels[i] ? `${fmt(v)} · ${labels[i]}` : String(fmt(v))), ys = pts.map(p => +(p[1] / (H + 18) * 100).toFixed(1));
  return `<div class="chartwrap" data-tips="${esc(JSON.stringify(tips))}" data-ys="${JSON.stringify(ys)}"><svg viewBox="0 0 ${W} ${H + 18}" class="lchart" role="img" aria-label="${esc(label)}: from ${fmt(vals[0])} to ${fmt(vals.at(-1))}. Hover or touch for details."><polygon points="0,${H} ${line} ${W},${H}" class="l-fill"/><polyline points="${line}" class="l-line"/>
    <text x="0" y="${H + 14}" class="l-t">${fmt(vals[0])}</text><text x="${W}" y="${H + 14}" text-anchor="end" class="l-t">${fmt(vals.at(-1))} now</text></svg><div class="ctip" hidden></div></div>`;
}
export default async function statistics(el, ctx) {
  const head = `<header class="ph"><div><h1>Statistics</h1><p class="muted">How you really play, from your imported and analyzed games.</p></div><div class="ph-actions" id="ctl"></div></header>`;
  el.innerHTML = head + `<p class="muted" id="st"><span class="spin"></span> Loading…</p>`;
  const D = await loadStatsData(ctx, m => { const s = el.querySelector("#st"); if (s) s.textContent = m; });
  const mine = D.games.filter(g => g.color), gp = groups(mine);
  if (!gp.length) { el.innerHTML = head + `<div class="card empty"><div class="mini-board" aria-hidden="true"></div><h2>No statistics yet</h2><p class="muted">Import games where your username is recognized, and your statistics appear here.</p><a class="btn primary" href="#/games">Go to My games</a></div>`; return; }
  let key = gp[0].key, range = "all";
  function draw() {
    const grp = gp.find(x => x.key === key), all = [...grp.games].sort((a, b) => b.ts - a.ts), gs = range === "all" ? all : all.slice(0, +range), dec = gs.filter(g => g.outcome);
    const w = dec.filter(g => g.outcome === "win").length, d = dec.filter(g => g.outcome === "draw").length, l = dec.filter(g => g.outcome === "loss").length;
    const metrics = gs.filter(g => D.an.get(g.id)?.rev).map(g => ({ g, m: S.gameMetrics(g, D.an.get(g.id)) })), accs = metrics.map(x => x.m.acc).filter(a => a != null);
    const revs = metrics.flatMap(({ g }) => D.an.get(g.id).rev.filter(m => m.c === (g.color === "white" ? "w" : "b"))), ps = phaseStats(revs), perf = resultsPerf(gs);
    const lens = gs.map(S.plies).filter(Boolean), durs = gs.map(S.duration).filter(Boolean), rser = S.ratingSeries([...gs].reverse()), rs = rser.map(p => p.r), rl = rser.map(p => `${fmtDate(p.ts)} · ${p.res || "?"} vs ${p.opp || "?"}`), tr = S.trend(metrics), acs = metrics.filter(x => x.m.acc != null).sort((a, b) => a.g.ts - b.g.ts);
    const weak = S.findWeaknesses({ games: gs, metrics, revs, puzzles: D.puzzles });
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length, tile = (t, v, x = "") => `<div class="tile"><span class="tv">${v}</span><span class="muted">${t}</span>${x}</div>`;
    const bd = (title, rows, lbl = r => esc(r.key)) => `<section class="card flush"><h2 class="cardh">${title}</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Games</th><th>W / D / L</th><th>Score</th></tr></thead><tbody>${rows.map(r => `<tr><td>${lbl(r)}</td><td>${r.n}</td><td class="wcell">${wdlBar(r.w, r.d, r.l)}</td><td><strong>${Math.round(r.score * 100)}%</strong></td></tr>`).join("") || '<tr><td colspan="4" class="muted">No data</td></tr>'}</tbody></table></div></section>`;
    el.querySelector("#ctl").innerHTML = `<select id="sg" aria-label="Game type">${gp.map(x => `<option value="${x.key}" ${x.key === key ? "selected" : ""}>${esc(x.label)} (${x.games.length})</option>`).join("")}</select>
      <select id="sr" aria-label="Range">${[["all", "All games"], ["20", "Last 20"], ["50", "Last 50"], ["100", "Last 100"]].map(([v, t]) => `<option value="${v}" ${v === range ? "selected" : ""}>${t}</option>`).join("")}</select>`;
    const phRow = k => { const x = ps[k], n = revs.filter(r => r.p === k).length, bl = revs.filter(r => r.p === k && r.k === "Blunder").length; return `<tr><td>${PH[k]}</td><td>${x.n ? x.acc.toFixed(0) + "%" : "–"}</td><td>${x.n ? x.acpl.toFixed(0) : "–"}</td><td>${n >= 10 ? (bl / n * 100).toFixed(1) : "–"}</td><td class="muted">${x.n}${x.n < MIN_PHASE_MOVES ? " (few)" : ""}</td></tr>`; };
    el.querySelector("#st")?.remove(); let body = el.querySelector("#sbody"); if (!body) { body = document.createElement("div"); body.id = "sbody"; el.append(body); }
    body.innerHTML = `<section class="card"><div class="tiles">${tile("Games", gs.length)}${tile("Win rate", dec.length ? Math.round(w / dec.length * 100) + "%" : "–")}${tile("Performance rating", perf && perf.n >= 5 ? perf.rating : "–", perf && perf.n < 10 ? '<span class="chip">Low confidence</span>' : "")}${tile("Avg. accuracy", accs.length ? avg(accs).toFixed(1) + "%" : "–", `<span class="muted fine">${accs.length} analyzed</span>`)}${tile("Avg. length", lens.length ? Math.round(avg(lens)) + " moves" : "–")}${tile("Avg. duration", durs.length ? Math.round(avg(durs) / 60) + " min" : "–", `<span class="muted fine">${durs.length ? durs.length + " games with timestamps" : "not in these PGNs"}</span>`)}</div>${dec.length ? wdlBar(w, d, l) : ""}</section>
      <div class="grid2"><section class="card"><h2>Rating over time</h2>${chart(rs, { label: "Rating", labels: rl })}<p class="muted fine">Your rating before each game, from the PGN headers (oldest to newest).</p></section>
      <section class="card"><h2>Accuracy over time</h2>${chart(acs.map(x => x.m.acc), { min: 40, max: 100, fmt: v => v.toFixed(0) + "%", label: "Accuracy", labels: acs.map(x => `${fmtDate(x.g.ts)} · vs ${x.g.opp || "?"}`) })}<p class="muted fine">${tr ? `Last ${tr.n} analyzed games: ${tr.recent.toFixed(1)}% (${tr.delta >= 0 ? "+" : ""}${tr.delta.toFixed(1)} vs the ${tr.n} before).` : "Analyze at least 6 games to see a trend."}</p></section></div>
      <div class="grid2">${bd("By opening", S.breakdown(gs, S.openingOf).slice(0, 10))}${bd("By color", S.breakdown(gs, g => g.color), r => r.key === "white" ? "White" : "Black")}${bd("By time control", S.breakdown(gs, g => g.speed + " · " + fmtTC(g.timeControl)).slice(0, 8))}${bd("By game ending", S.breakdown(gs, S.ending))}${bd("By opponent rating", S.breakdown(gs, S.oppBucket))}
      <section class="card flush"><h2 class="cardh">By game phase (analyzed games)</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Accuracy</th><th>Avg. cp loss</th><th>Blunders / 100 moves</th><th>Moves</th></tr></thead><tbody>${["o", "m", "e"].map(phRow).join("")}</tbody></table></div></section></div>
      <section class="card"><h2>Weaknesses detected</h2>${weak.length ? weak.map(x => `<div class="weak"><div class="sev" title="Severity ${x.sev}/100"><i style="width:${x.sev}%"></i></div><span class="sevnum">Severity ${x.sev}/100</span><h3>${esc(x.title)}</h3><p class="muted">${esc(x.detail)}</p><div class="chips">${x.actions.map(a => `<a class="btn sm" href="${a.href}">${esc(a.label)}</a>`).join("")}</div></div>`).join("") : `<p class="muted">${metrics.length < 5 ? "Analyze at least 5 games (My games → Analyze games) so weaknesses can be detected." : "No clear weakness stands out in this selection. Keep it up!"}</p>`}
      <p class="muted fine">Rules are explicit: a phase counts as weak at 25%+ more centipawn loss than your average (30+ moves), openings at 35% score or less over 4+ games, colors at a 15-point gap over 8+ games each, and so on. <a href="#/plan">See your training plan</a>.</p></section>`;
    body.querySelectorAll(".chartwrap").forEach(w => { const tips = JSON.parse(w.dataset.tips), ys = JSON.parse(w.dataset.ys), tip = w.querySelector(".ctip"), svg = w.querySelector("svg");
      const show = e => { const r = svg.getBoundingClientRect(), i = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (tips.length - 1)); tip.hidden = false; tip.textContent = tips[i]; tip.style.left = i / (tips.length - 1) * 100 + "%"; tip.style.top = ys[i] + "%"; };
      w.addEventListener("pointermove", show); w.addEventListener("pointerdown", show); w.addEventListener("pointerleave", () => { tip.hidden = true; }); });
    el.querySelector("#sg").onchange = e => { key = e.target.value; draw(); }; el.querySelector("#sr").onchange = e => { range = e.target.value; draw(); };
  }
  draw();
}
