// Offline support. All app files are stored at install (list from precache.json). App files: network first (updates arrive), cache as fallback.
// Engine files and the chess.js CDN build: cache first. APIs (Chess.com, Lichess, Supabase, GitHub) are never cached.
const V = "rookery-v2", FALLBACK = ["./", "index.html", "manifest.webmanifest", "icon.svg", "css/styles.css", "js/main.js"];
self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(V); let files = FALLBACK;
  try { files = (await (await fetch("precache.json", { cache: "no-store" })).json()).files; } catch { /* use the fallback list */ }
  try { await c.addAll(files); } catch { await c.addAll(FALLBACK); } self.skipWaiting();
})()));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const grab = r => fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(ch => ch.put(r, c)); } return res; });
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET") return;
  const same = u.origin === location.origin, cdn = u.hostname === "cdn.jsdelivr.net"; if (!same && !cdn) return;
  const first = cdn || u.pathname.includes("/vendor/");
  e.respondWith(first ? caches.match(r).then(h => h || grab(r)) : grab(r).catch(() => caches.match(r)));
});
