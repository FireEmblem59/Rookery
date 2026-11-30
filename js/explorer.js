// Opening explorer: what players and masters play from a position, looked up on demand (nothing to download).
// Lichess sources need a free Lichess token since 2026 (anonymous requests get 401). "My games" is built locally from your imported games and needs no account.
import { store } from "./store.js";
import { esc } from "./util.js";
import { fenKey, tokenize } from "./repertoire.js";

const BASE = "https://explorer.lichess.ovh/", BUCKETS = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500], MAX_PLY = 40;
export const hasToken = () => Boolean(store.get("lichessToken", ""));
export function ratingBuckets(r) { // the rating group of the player plus the next one up, e.g. 1550 -> 1400,1600
  let i = 0; BUCKETS.forEach((b, k) => { if (b <= (r || 1600)) i = k; }); return [...new Set([BUCKETS[i], BUCKETS[i + 1] ?? BUCKETS[i]])];
}
export function explorerUrl(fen, src, rating) {
  const q = new URLSearchParams({ variant: "standard", fen, moves: "12", topGames: "0", recentGames: "0" });
  if (src !== "masters") { q.set("speeds", "blitz,rapid,classical"); if (src === "lichess-me") q.set("ratings", ratingBuckets(rating).join(",")); }
  return `${BASE}${src === "masters" ? "masters" : "lichess"}?${q}`;
}
export function normalize(j) {
  const moves = (j.moves || []).map(m => ({ uci: m.uci, san: m.san, w: m.white, d: m.draws, l: m.black, n: m.white + m.draws + m.black, avg: m.averageRating }));
  return { opening: j.opening ? { eco: j.opening.eco, name: j.opening.name } : null, total: moves.reduce((a, m) => a + m.n, 0), moves, kind: "color" };
}
const cache = new Map();
export async function fetchExplorer(fen, src, { signal } = {}) {
  const rating = store.get("myRating", 1600), key = `${src}|${src === "lichess-me" ? ratingBuckets(rating) : ""}|${fenKey(fen)}`; if (cache.has(key)) return cache.get(key);
  const token = store.get("lichessToken", ""), r = await fetch(explorerUrl(fen, src, rating), { signal, headers: token ? { Authorization: "Bearer " + token } : {} });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error("Lichess rejected the request"), { code: 401 });
  if (r.status === 429) throw Object.assign(new Error("Rate limited"), { code: 429 });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { code: r.status });
  const data = normalize(await r.json()); if (cache.size > 300) cache.clear(); cache.set(key, data); return data;
}
// ---- "My games": an index of the first 40 half-moves of every game you imported, results from your point of view ----
const mainline = pgn => { const out = []; let depth = 0; for (const t of tokenize(pgn.replace(/^\s*\[.*\]\s*$/gm, ""))) { if (t.t === "(") depth++; else if (t.t === ")") depth--; else if (t.t === "m" && depth === 0) out.push(t.v); } return out; };
let myIdx = null, mySig = "";
export async function ensureMyIndex(Chess, games, onProgress) {
  const sig = games.length + ":" + (games[0]?.ts || 0) + ":" + (games.at(-1)?.ts || 0); if (myIdx && mySig === sig) return myIdx; const map = new Map();
  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    if (g.outcome && g.color) { try {
      const c = new Chess(); for (const san of mainline(g.pgn).slice(0, MAX_PLY)) {
        const key = fenKey(c.fen()), m = c.move(san), uci = m.from + m.to + (m.promotion || ""); let pos = map.get(key); if (!pos) map.set(key, pos = new Map());
        let e = pos.get(uci); if (!e) pos.set(uci, e = { uci, san: m.san, n: 0, w: 0, d: 0, l: 0 }); e.n++; e[g.outcome === "win" ? "w" : g.outcome === "draw" ? "d" : "l"]++; }
    } catch { /* unreadable game: skip */ } }
    if (i % 80 === 79) { onProgress?.(i + 1, games.length); await new Promise(r => setTimeout(r)); }
  }
  myIdx = map; mySig = sig; return map;
}
export function lookupMine(map, fen) { const pos = map.get(fenKey(fen)), moves = pos ? [...pos.values()].sort((a, b) => b.n - a.n) : []; return { opening: null, total: moves.reduce((a, m) => a + m.n, 0), moves, kind: "user" }; }
// ---- rendering ----
const SRC = [["lichess", "Lichess"], ["lichess-me", "My level"], ["masters", "Masters"], ["mine", "My games"]];
export function rowsHtml(data, played) {
  if (!data.moves.length) return '<p class="muted">No games found from this position.</p>';
  const t = m => m.w + m.d + m.l, pct = (a, m) => Math.round(a / t(m) * 100), cls = data.kind === "user" ? ["xwin", "xdraw", "xloss"] : ["xw", "xd", "xb"];
  const seg = (c, a, m) => `<span class="${c}" style="flex:${a}">${pct(a, m) >= 12 ? pct(a, m) + "%" : ""}</span>`;
  return `<div class="tbl-wrap"><table class="tbl xtbl"><tbody>${data.moves.map(m => `<tr class="clk ${played === m.uci ? "played" : ""}" data-xm="${m.uci}" title="Play ${esc(m.san)}"><td class="xsan">${esc(m.san)}${played === m.uci ? ' <span class="chip">played</span>' : ""}</td>
    <td class="muted nw">${m.n.toLocaleString()}</td><td class="xcell"><div class="xbar" role="img" aria-label="${pct(m.w, m)}% ${data.kind === "user" ? "wins" : "White wins"}, ${pct(m.d, m)}% draws, ${pct(m.l, m)}% ${data.kind === "user" ? "losses" : "Black wins"}">${seg(cls[0], m.w, m)}${seg(cls[1], m.d, m)}${seg(cls[2], m.l, m)}</div></td></tr>`).join("")}</tbody></table></div>`;
}
// A small controller shared by Game review and the repertoire editor. `root` is the view (stays in the page); the card `boxSel` may be re-created at any time.
export function createExplorer({ root, boxSel = "#xplr", getFen, getPly = () => 0, getPlayed = () => null, loadGames, onPick, Chess }) {
  let src = store.get("xsrc", hasToken() ? "lichess" : "mine"), st = { fen: "", src: "", data: null, err: "", busy: false, prog: "" }, timer = null, ctrl = null, gen = 0;
  const box = () => root.querySelector(boxSel);
  function body() {
    if (getPly() > MAX_PLY) return '<p class="muted">The explorer covers the opening. Step back to an earlier move to see it.</p>';
    if (st.err === "token") return '<div class="hint"><p>The Lichess explorer needs a free Lichess token, set up once and kept only in this browser. <a href="#/settings">Connect Lichess in Settings</a>, or use <button class="sm" data-xs="mine">My games</button>, which needs no account.</p></div>';
    if (st.err === "auth") return '<p class="err">Lichess rejected the token. <a href="#/settings">Reconnect in Settings</a>.</p>';
    if (st.err === "rate") return '<p class="err">Lichess asked us to slow down. Try again in a minute.</p>';
    if (st.err === "net") return '<p class="err">Could not reach Lichess (network or browser restriction). <button class="sm" data-xs="mine">Use My games</button></p>';
    if (st.busy || !st.data) return `<p class="muted"><span class="spin"></span> ${esc(st.prog || "Loading…")}</p>`;
    const d = st.data, note = d.kind === "user" ? "From your imported games. Results are from your point of view (green = you won)." : "Bars show White wins, draws and Black wins.";
    return `${d.opening ? `<p><span class="chip">${esc(d.opening.eco)} · ${esc(d.opening.name)}</span></p>` : ""}<p class="muted fine">${d.total.toLocaleString()} game${d.total === 1 ? "" : "s"} from this position</p>${rowsHtml(d, getPlayed())}<p class="muted fine">${note} Click a move to play it.</p>`;
  }
  const render = () => { const b = box(); if (b) b.innerHTML = `<div class="perf-h"><h2>Opening explorer</h2><div class="seg">${SRC.map(([k, t]) => `<button data-xs="${k}" aria-pressed="${k === src}">${t}</button>`).join("")}</div></div>${body()}`; };
  async function load(fen, s) {
    const my = ++gen; ctrl?.abort(); ctrl = new AbortController();
    try {
      let data; if (s === "mine") { const idx = await ensureMyIndex(Chess, await loadGames(), (i, n) => { if (my === gen) { st.prog = `Indexing your games (${i} of ${n})…`; render(); } }); data = lookupMine(idx, fen); } else data = await fetchExplorer(fen, s, { signal: ctrl.signal });
      if (my !== gen) return; st = { ...st, data, err: "", busy: false, prog: "" };
    } catch (e) { if (my !== gen || e.name === "AbortError") return; st = { ...st, data: null, busy: false, err: e.code === 401 ? "auth" : e.code === 429 ? "rate" : "net" }; }
    render();
  }
  function refresh() {
    const fen = getFen(); if (st.fen === fen && st.src === src && (st.data || st.err || st.busy)) { if (!box()?.firstChild) render(); return; }
    st = { fen, src, data: null, err: "", busy: true, prog: "" }; clearTimeout(timer); ctrl?.abort();
    if (getPly() > MAX_PLY) { st.busy = false; render(); return; }
    if (src !== "mine" && !hasToken()) { st.busy = false; st.err = "token"; render(); return; }
    render(); timer = setTimeout(() => load(fen, src), 250);
  }
  root.addEventListener("click", e => { const b = e.target.closest(`${boxSel} [data-xs], ${boxSel} [data-xm]`); if (!b) return; if (b.dataset.xs) { src = b.dataset.xs; store.set("xsrc", src); st.fen = ""; refresh(); } else onPick?.(b.dataset.xm); });
  return { refresh };
}
