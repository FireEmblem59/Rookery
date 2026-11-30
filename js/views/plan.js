import { esc } from "../util.js";
import { loadStatsData } from "../statsdata.js";
import { toast } from "../ui.js";
import { touch } from "../cloud.js";
import * as S from "../stats.js";
export default async function plan(el, ctx) {
  const { store } = ctx, head = (sub = "") => `<header class="ph"><div><h1>Training plan</h1><p class="muted">${sub || "A weekly plan built from your own games, plus your own tasks. It changes as you improve."}</p></div></header>`;
  el.innerHTML = head() + `<p class="muted" id="st"><span class="spin"></span> Loading…</p>`;
  const D = await loadStatsData(ctx, m => { const s = el.querySelector("#st"); if (s) s.textContent = m; }), mine = D.games.filter(g => g.color);
  const now = Date.now(), days = S.weekDays(now), wk = days[0]; let P = { items: [] }, weak = [], metrics = [], tr = null;
  if (mine.length) {
    metrics = mine.filter(g => D.an.get(g.id)?.rev).map(g => ({ g, m: S.gameMetrics(g, D.an.get(g.id)) }));
    const revs = metrics.flatMap(({ g }) => D.an.get(g.id).rev.filter(m => m.c === (g.color === "white" ? "w" : "b")));
    weak = S.findWeaknesses({ games: mine, metrics, revs, puzzles: D.puzzles });
    const analyzedWeek = [...D.an.values()].filter(a => a.at && days.includes(new Date(a.at).toISOString().slice(0, 10))).length;
    P = S.buildPlan({ weak, puzzles: D.puzzles, reps: D.reps, unanalyzed: mine.length - metrics.length, analyzedWeek, puzLog: store.get("puzLog", {}), opLog: store.get("opLog", {}), now }); tr = S.trend(metrics);
  }
  const tasks = () => store.get("planCustom", []), saveTasks = t => { store.set("planCustom", t); touch("prefs"); };
  const bar = (done, target) => { const pct = Math.min(100, Math.round(done / target * 100)); return `<div class="wdl prog"><i class="w" style="flex:${pct}"></i><i style="flex:${100 - pct};background:transparent"></i></div><span class="muted fine">${Math.min(done, target)} / ${target}</span>`; };
  function render() {
    const custom = S.customForWeek(tasks(), wk), isDone = i => i.done >= i.target, total = P.items.length + custom.length, done = P.items.filter(isDone).length + custom.filter(isDone).length;
    const auto = !mine.length ? `<section class="card empty"><h2>No games to build a plan from yet</h2><p class="muted">Import your games and analyze some, and a weekly plan based on your weaknesses appears here. You can already add your own tasks below.</p><a class="btn primary" href="#/games">Go to My games</a></section>`
      : P.items.length ? `<section class="card"><h2>This week, from your games</h2><ul class="list planl">${P.items.map(i => `<li><span class="check ${isDone(i) ? "on" : ""}">${isDone(i) ? "✓" : ""}</span><div class="grow"><strong>${esc(i.title)}</strong>${i.why ? `<br><span class="muted fine">Because: ${esc(i.why)}</span>` : ""}${bar(i.done, i.target)}</div><a class="btn sm ${isDone(i) ? "" : "primary"}" href="${i.href}">${isDone(i) ? "Do more" : "Start"}</a></li>`).join("")}</ul></section>`
      : `<section class="card empty"><h2>You’re all caught up</h2><p class="muted">No automatic tasks right now. Analyze more games to refine the plan.</p><a class="btn primary" href="#/games">Analyze games</a></section>`;
    const own = `<section class="card"><h2>Your own tasks</h2><form class="taskform" id="tf"><div><label for="tt">New task</label><input id="tt" maxlength="80" placeholder="e.g. Read the rook endgames chapter" required></div><div><label for="tn">Times</label><input id="tn" type="number" min="1" max="99" value="1"></div><button class="primary" type="submit">Add</button>
      <label class="chk"><input type="checkbox" id="trp"> Repeat every week</label></form>
      ${custom.length ? `<ul class="list planl">${custom.map(t => `<li><span class="check ${isDone(t) ? "on" : ""}">${isDone(t) ? "✓" : ""}</span><div class="grow"><strong>${esc(t.title)}</strong> ${t.repeat ? '<span class="chip">Weekly</span>' : ""}${bar(t.done, t.target)}</div><div class="stepper"><button class="sm" data-cact="dec" data-ci="${t.id}" aria-label="One less" ${t.done ? "" : "disabled"}>−</button><button class="sm" data-cact="inc" data-ci="${t.id}" aria-label="One more" ${isDone(t) ? "disabled" : ""}>+</button><button class="sm ghost" data-cact="del" data-ci="${t.id}" aria-label="Delete task">✕</button></div></li>`).join("")}</ul>` : '<p class="muted fine">Add anything you want to do this week: a book chapter, a game against a friend, a tournament. Weekly tasks come back every Monday.</p>'}</section>`;
    const based = mine.length ? `<section class="card"><h2>What the automatic tasks are based on</h2>${weak.length ? weak.slice(0, 4).map(x => `<div class="weak"><div class="sev"><i style="width:${x.sev}%"></i></div><span class="sevnum">Severity ${x.sev}/100</span><h3>${esc(x.title)}</h3><p class="muted">${esc(x.detail)}</p></div>`).join("") : `<p class="muted">${metrics.length < 5 ? `Only ${metrics.length} games are analyzed so far. Analyze at least 5 for personalized recommendations.` : "No clear weaknesses detected right now."}</p>`}
      ${tr ? `<p>Accuracy over your last ${tr.n} analyzed games: <strong>${tr.recent.toFixed(1)}%</strong> <span class="${tr.delta >= 0 ? "t-win" : "t-loss"}">${tr.delta >= 0 ? "+" : ""}${tr.delta.toFixed(1)}</span> vs the ${tr.n} before.</p>` : ""}<p class="muted fine">Progress counts puzzles and opening answers you complete this week (Monday to Sunday). <a href="#/stats">See all statistics</a></p></section>` : "";
    el.innerHTML = head(`Week of ${wk} · ${done} of ${total} task${total === 1 ? "" : "s"} done`) + auto + own + based;
  }
  el.addEventListener("submit", e => {
    if (e.target.id !== "tf") return; e.preventDefault(); const title = el.querySelector("#tt").value.trim(); if (!title) return;
    const n = Math.max(1, Math.min(99, Math.round(+el.querySelector("#tn").value) || 1)), repeat = el.querySelector("#trp").checked;
    saveTasks([...tasks(), { id: "c" + Date.now().toString(36), title, target: n, repeat, week: wk, prog: {}, created: Date.now() }]); render(); toast("Task added.", "ok", 1800); el.querySelector("#tt")?.focus();
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-cact]"); if (!b) return; const list = tasks(), t = list.find(x => x.id === b.dataset.ci); if (!t) return;
    if (b.dataset.cact === "del") { saveTasks(list.filter(x => x !== t)); toast("Task removed.", "ok", 1800); }
    else { t.prog ||= {}; t.prog[wk] = Math.max(0, Math.min(t.target, (t.prog[wk] || 0) + (b.dataset.cact === "inc" ? 1 : -1))); saveTasks(list); }
    render();
  });
  render();
}
