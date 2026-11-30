// IndexedDB: one database per user id. Stores: games, analyses.
let name = "rookery-local", dbp = null;
let gcache = null, acache = null; // in-memory caches, invalidated on every write
export function setUser(id) { const n = "rookery-" + id; if (n !== name) { name = n; dbp = null; gcache = acache = null; } }
const open = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open(name, 5);
  r.onupgradeneeded = () => { const d = r.result;
    if (!d.objectStoreNames.contains("games")) d.createObjectStore("games", { keyPath: "id" });
    if (!d.objectStoreNames.contains("analyses")) d.createObjectStore("analyses", { keyPath: "id" });
    if (!d.objectStoreNames.contains("puzzles")) d.createObjectStore("puzzles", { keyPath: "id" });
    if (!d.objectStoreNames.contains("repertoires")) d.createObjectStore("repertoires", { keyPath: "id" });
    if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "k" }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function run(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && "result" in out ? out.result : out); t.onerror = t.onabort = () => rej(t.error);
  });
}
export const put = games => games.length ? (gcache = null, run("games", "readwrite", s => { games.forEach(g => s.put(g)); })) : Promise.resolve();
export const all = () => gcache ||= run("games", "readonly", s => s.getAll()).catch(e => { gcache = null; throw e; });
export const putAnalysis = (id, data) => (acache = null, run("analyses", "readwrite", s => { s.put({ id, ...data }); }));
export const getAnalysis = id => run("analyses", "readonly", s => s.get(id));
export async function removeSource(source) {
  const ids = (await all()).filter(g => g.source === source).map(g => g.id);
  if (ids.length) {
    const set = new Set(ids), pz = (await allPuzzles()).filter(p => set.has(p.gameId)).map(p => p.id);
    await run("games", "readwrite", s => { ids.forEach(i => s.delete(i)); }); await run("analyses", "readwrite", s => { ids.forEach(i => s.delete(i)); });
    if (pz.length) await run("puzzles", "readwrite", s => { pz.forEach(i => s.delete(i)); });
  }
  gcache = acache = null; return ids.length;
}
export const analysisIds = () => run("analyses", "readonly", s => s.getAllKeys());
export const allAnalyses = () => acache ||= run("analyses", "readonly", s => s.getAll()).catch(e => { acache = null; throw e; });
export const allPuzzles = () => run("puzzles", "readonly", s => s.getAll());
export const putPuzzles = list => list.length ? run("puzzles", "readwrite", s => { list.forEach(p => s.put(p)); }) : Promise.resolve();
export const allReps = () => run("repertoires", "readonly", s => s.getAll());
export const putRep = r => run("repertoires", "readwrite", s => { s.put(r); });
export const delRep = id => run("repertoires", "readwrite", s => { s.delete(id); });
export const getMeta = k => run("meta", "readonly", s => s.get(k)).then(r => r?.v);
export const setMeta = (k, v) => run("meta", "readwrite", s => { s.put({ k, v }); });
// Backup: everything stored in this browser for the signed-in user (games, analyses, puzzles, repertoires).
export async function exportAll() { return { app: "rookery", version: 1, at: Date.now(), games: await all(), analyses: await allAnalyses(), puzzles: await allPuzzles(), repertoires: await allReps() }; }
export async function importAll(d) {
  if (d?.app !== "rookery") throw new Error("This file is not a Rookery backup.");
  await put(d.games || []); for (const a of d.analyses || []) { const { id, ...rest } = a; await putAnalysis(id, rest); }
  await putPuzzles(d.puzzles || []); for (const r of d.repertoires || []) await putRep(r);
  return { games: (d.games || []).length, analyses: (d.analyses || []).length, puzzles: (d.puzzles || []).length, repertoires: (d.repertoires || []).length };
}
