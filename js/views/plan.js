import { esc } from "../util.js";
import { loadStatsData } from "../statsdata.js";
import * as S from "../stats.js";
export default async function plan(el, ctx) {
  const { store } = ctx, head = (sub = "") => `<header class="ph"><div><h1>Training plan</h1><p class="muted">${sub || "A weekly plan built from your own games. It changes as you improve."}</p></div></header>`;
  el.innerHTML = head() + `<p class="muted" id="st"><span class="spin"></span> Loading…</p>`;
  const D = await loadStatsData(ctx, m => { const s = el.querySelector("#st"); if (s) s.textContent = m; }), mine = D.games.filter(g => g.color);
  if (!mine.length) { el.innerHTML = head() + `<div class="card empty"><h2>Nothing to plan yet</h2><p class="muted">Connect an account and import your games first.</p><a class="btn primary" href="#/games">Go to My games</a></div>`; return; }
  const now = Date.now(), days = S.weekDays(now), metrics = mine.filter(g => D.an.get(g.id)?.rev).map(g => ({ g, m: S.gameMetrics(g, D.an.get(g.id)) }));
  const revs = metrics.flatMap(({ g }) => D.an.get(g.id).rev.filter(m => m.c === (g.color === "white" ? "w" : "b")));
  const weak = S.findWeaknesses({ games: mine, metrics, revs, puzzles: D.puzzles }), analyzedWeek = [...D.an.values()].filter(a => a.at && days.includes(new Date(a.at).toISOString().slice(0, 10))).length;
  const P = S.buildPlan({ weak, puzzles: D.puzzles, reps: D.reps, unanalyzed: mine.length - metrics.length, analyzedWeek, puzLog: store.get("puzLog", {}), opLog: store.get("opLog", {}), now }), tr = S.trend(metrics);
  const done = P.items.filter(i => i.done >= i.target).length;
  el.innerHTML = head(`Week of ${days[0]} · ${done} of ${P.items.length} tasks done`) + (P.items.length ? `<section class="card"><h2>This week</h2><ul class="list planl">${P.items.map(i => { const pct = Math.min(100, Math.round(i.done / i.target * 100)), ok = i.done >= i.target;
    return `<li><span class="check ${ok ? "on" : ""}">${ok ? "✓" : ""}</span><div class="grow"><strong>${esc(i.title)}</strong>${i.why ? `<br><span class="muted fine">Because: ${esc(i.why)}</span>` : ""}<div class="wdl prog"><i class="w" style="flex:${pct}"></i><i style="flex:${100 - pct};background:transparent"></i></div><span class="muted fine">${Math.min(i.done, i.target)} / ${i.target}</span></div><a class="btn sm ${ok ? "" : "primary"}" href="${i.href}">${ok ? "Do more" : "Start"}</a></li>`; }).join("")}</ul></section>`
    : `<section class="card empty"><h2>You’re all caught up</h2><p class="muted">No tasks right now. Analyze more games to refine the plan.</p><a class="btn primary" href="#/games">Analyze games</a></section>`)
    + `<section class="card"><h2>What this plan is based on</h2>${weak.length ? weak.slice(0, 4).map(x => `<div class="weak"><div class="sev"><i style="width:${x.sev}%"></i></div><span class="sevnum">Severity ${x.sev}/100</span><h3>${esc(x.title)}</h3><p class="muted">${esc(x.detail)}</p></div>`).join("") : `<p class="muted">${metrics.length < 5 ? `Only ${metrics.length} games are analyzed so far. Analyze at least 5 for personalized recommendations.` : "No clear weaknesses detected right now."}</p>`}
    ${tr ? `<p>Accuracy over your last ${tr.n} analyzed games: <strong>${tr.recent.toFixed(1)}%</strong> <span class="${tr.delta >= 0 ? "t-win" : "t-loss"}">${tr.delta >= 0 ? "+" : ""}${tr.delta.toFixed(1)}</span> vs the ${tr.n} before.</p>` : ""}<p class="muted fine">Progress counts puzzles and opening answers you complete this week (Monday to Sunday). <a href="#/stats">See all statistics</a></p></section>`;
}
