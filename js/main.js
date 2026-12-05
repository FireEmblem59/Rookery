import * as auth from "./auth.js";
import * as db from "./db.js";
import * as cloud from "./cloud.js";
import { toast, showShortcuts } from "./ui.js";
import { setArrowMode } from "./boardio.js";
import { handleRedirect } from "./lichessauth.js";
import "./i18n.js";
import { store } from "./store.js";
import { current, onRoute } from "./router.js";
import { esc } from "./util.js";
import authView from "./views/auth.js";
import welcome from "./views/welcome.js";
import dashboard from "./views/dashboard.js";
import games from "./views/games.js";
import settings from "./views/settings.js";

const IC = { dashboard: "M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z", games: "M4 6h16M4 12h16M4 18h10", analysis: "M4 19V5M4 19h16M8 15l3-4 3 2 4-6",
  puzzles: "M13 2L4 14h7l-1 8 9-12h-7z", openings: "M5 4h14v16H5zM9 4v16", stats: "M5 20V10M12 20V4M19 20v-7", plan: "M4 7l2 2 3-3M12 8h8M4 17l2 2 3-3M12 18h8", settings: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" };
const NAV = [
  ["dashboard", "Dashboard", dashboard],
  ["games", "My games", games],
  ["analysis", "Game review", (el, c) => import("./views/analysis.js").then(m => m.default(el, c))],
  ["puzzles", "My puzzles", (el, c) => import("./views/puzzles.js").then(m => m.default(el, c))],
  ["openings", "Opening trainer", (el, c) => import("./views/openings.js").then(m => m.default(el, c))],
  ["stats", "Statistics", (el, c) => import("./views/statistics.js").then(m => m.default(el, c))],
  ["plan", "Training plan", (el, c) => import("./views/plan.js").then(m => m.default(el, c))],
  ["settings", "Settings", settings]
];
const root = document.getElementById("app"), MORE = new Set(["analysis", "stats", "plan", "settings"]), SHORT = { games: "Games", puzzles: "Puzzles", openings: "Openings", analysis: "Review" }; // MORE = shown in the "More" sheet on phones
const mq = matchMedia("(prefers-color-scheme: dark)");

function applyTheme() {
  const t = store.get("theme", "system");
  document.documentElement.dataset.theme = t === "system" ? (mq.matches ? "dark" : "light") : t;
  const b = store.get("board", { theme: "green", coords: true }); document.documentElement.dataset.board = b.theme || "green"; document.documentElement.dataset.coords = b.coords === false ? "off" : "on"; document.documentElement.dataset.pieces = b.pieces || "cburnett";
}
mq.addEventListener("change", applyTheme);

const CL = { syncing: "☁ Syncing…", synced: "☁ Synced", error: "☁ Sync problem, retrying" };
function cloudLabel() { const e = document.getElementById("cloudst"); if (e) e.textContent = cloud.enabled() ? CL[cloud.getStatus()] || "" : ""; }
addEventListener("cloud-status", cloudLabel);
addEventListener("lang-change", () => render());
function batchLabel() { const e = document.getElementById("batchst"); if (e) e.textContent = window.__batchText || ""; }
addEventListener("batch-status", batchLabel);

function render() {
  setArrowMode(false);
  const user = auth.getUser();
  root.className = ""; root.innerHTML = "";
  if (!user) { authView(root, { auth }); return; }
  db.setUser(user.id); store.set("displayName", user.name);
  if (!auth.isOnboarded(user)) { welcome(root, { user, store, auth, db }); return; }
  const [id, arg = ""] = current().split(/\/(.+)/), item = NAV.find(n => n[0] === id) || NAV[0];
  root.className = "shell";
  const link = n => `<a class="nav" href="#/${n[0]}" ${n[0] === item[0] ? 'aria-current="page"' : ""}><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n[0]]}"/></svg><span class="lbl-full">${n[1]}</span><span class="lbl-short">${SHORT[n[0]] || n[1]}</span></a>`;
  root.innerHTML = `<button class="skip" id="skip">Skip to content</button><nav class="side" aria-label="Main"><div class="brand"><span class="logo">♞</span>Rookery</div>${NAV.filter(n => !MORE.has(n[0])).map(link).join("")}<button class="nav" id="moreBtn" ${MORE.has(item[0]) ? 'aria-current="page"' : ""} aria-expanded="false" aria-controls="moreMenu"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg><span>More</span></button><div class="more-menu" id="moreMenu">${NAV.filter(n => MORE.has(n[0])).map(link).join("")}</div>
    <div class="foot"><span class="av">${esc((user.name || "?")[0].toUpperCase())}</span><span class="fn">${esc(user.name)}<small class="cs" id="cloudst"></small><small class="cs" id="batchst"></small></span></div></nav><main id="main" tabindex="-1"></main>`;
  cloudLabel(); batchLabel(); const mm = root.querySelector("#moreMenu"), mb = root.querySelector("#moreBtn"); mb.onclick = e => { e.stopPropagation(); mb.setAttribute("aria-expanded", mm.classList.toggle("open")); };
  root.querySelector("#skip")?.addEventListener("click", () => root.querySelector("#main").focus());
  const ctx = { arg: arg ? decodeURIComponent(arg) : "", user, store, auth, db, applyTheme, title: item[1], phase: item[3], text: item[4] };
  const main = root.querySelector("main");
  Promise.resolve(item[2](main, ctx)).catch(e => { console.error(e); main.innerHTML = `<header class="ph"><div><h1>${esc(item[1])}</h1></div></header><div class="card"><p class="err">Something went wrong loading this page: ${esc(e.message)}</p></div>`; });
}

applyTheme();
await auth.init();
const lr = await handleRedirect().catch(e => ({ error: e.message }));
let pulled = false; const pullOnce = () => { if (!pulled && cloud.enabled()) { pulled = true; cloud.pull().then(render).catch(e => console.warn("cloud pull", e)); } };
auth.subscribe(() => { render(); pullOnce(); });
onRoute(render);
render(); pullOnce(); cloud.startAuto();
if (lr) toast(lr.ok ? "Lichess connected. The opening explorer is on." : lr.error, lr.ok ? "ok" : "error", 6000);

// ---- robustness: global errors, offline banner, menus, service worker ----
let lastErr = 0; const oops = () => { if (Date.now() - lastErr > 5000) { lastErr = Date.now(); toast("Something went wrong. Your data is safe; try again or reload the page.", "error", 6000); } };
addEventListener("error", e => { console.error(e.error || e.message); oops(); }); addEventListener("unhandledrejection", e => { console.error(e.reason); oops(); });
const bar = document.createElement("div"); bar.id = "offline"; bar.hidden = navigator.onLine; bar.textContent = "You are offline. Imports and cloud sync will resume when you are back online; everything already saved still works."; document.body.prepend(bar);
addEventListener("offline", () => { bar.hidden = false; }); addEventListener("online", () => { bar.hidden = true; toast("Back online.", "ok"); });
document.addEventListener("click", () => { const mm = document.getElementById("moreMenu"); if (mm?.classList.contains("open")) { mm.classList.remove("open"); document.getElementById("moreBtn")?.setAttribute("aria-expanded", "false"); } });
document.addEventListener("click", e => { const m = document.getElementById("bm"); if (m?.open && !m.contains(e.target)) m.open = false; });
document.addEventListener("keydown", e => { if (e.key === "?" && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !document.querySelector("dialog[open]")) { e.preventDefault(); showShortcuts(); } });
document.addEventListener("keydown", e => { if (e.key === "Escape") { const m = document.getElementById("bm"); if (m?.open) m.open = false; } });
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
