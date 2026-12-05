// Optional Supabase sync (only for cloud accounts): preferences, puzzle progress and repertoires. Games and analyses stay on the device.
import * as auth from "./auth.js";
import { store } from "./store.js";
import * as db from "./db.js";
export const PREFS = ["accounts", "puzzleElo", "theme", "opLog", "puzLog", "pzProgress", "board", "sound", "planCustom", "lang"];
let timer = null, running = false; const dirty = new Set();
export const enabled = () => auth.cloudActive() && auth.getUser()?.mode === "cloud";
export const lastSync = () => store.get("cloudSyncedAt", 0);
let status = "idle", started = false; export const getStatus = () => status;
function setStatus(s) { status = s; window.dispatchEvent(new CustomEvent("cloud-status", { detail: s })); }
const table = () => auth.getClient().from("user_docs");
export function touch(kind) { if (!enabled()) return; if (kind === "prefs") store.set("prefsAt", Date.now()); dirty.add(kind); clearTimeout(timer); timer = setTimeout(() => push().catch(e => console.warn("sync", e)), 2500); }
async function put(kind, id, data) { const { error } = await table().upsert({ user_id: auth.getUser().id, kind, id, data, updated_at: new Date().toISOString() }); if (error) throw new Error(error.message); }
export async function remove(kind, id) { if (!enabled()) return; try { await table().delete().eq("kind", kind).eq("id", id); } catch (e) { console.warn(e); } }
export async function push(all = false) {
  if (!enabled() || running) return; running = true; setStatus("syncing");
  try {
    const kinds = all ? new Set(["prefs", ...(await db.allReps()).map(r => "rep:" + r.id)]) : new Set(dirty); dirty.clear();
    for (const k of kinds) {
      if (k === "prefs") await put("prefs", "main", { at: store.get("prefsAt", 0), values: Object.fromEntries(PREFS.map(p => [p, store.get(p, undefined)]).filter(([, v]) => v !== undefined)) });
      else if (k.startsWith("rep:")) { const r = (await db.allReps()).find(x => x.id === k.slice(4)); if (r) await put("rep", r.id, r); }
    }
    store.set("cloudSyncedAt", Date.now()); setStatus("synced");
  } catch (e) { setStatus("error"); throw e; } finally { running = false; }
}
// Newest wins, per document. Deleting a repertoire only propagates if you were online when you deleted it.
export async function pull() {
  if (!enabled()) return false; setStatus("syncing");
  const { data, error } = await table().select("kind,id,data"); if (error) { setStatus("error"); throw new Error(error.message); }
  const localReps = new Map((await db.allReps()).map(r => [r.id, r]));
  for (const d of data || []) {
    if (d.kind === "prefs") { if ((d.data.at || 0) > store.get("prefsAt", 0)) { for (const [k, v] of Object.entries(d.data.values || {})) store.set(k, v); store.set("prefsAt", d.data.at); } }
    else if (d.kind === "rep") { const l = localReps.get(d.id); if (!l || (d.data.updatedAt || 0) > (l.updatedAt || 0)) await db.putRep(d.data); }
  }
  store.set("cloudSyncedAt", Date.now()); await push(true); return true;
}
// Keeps devices in step without a manual button: pull when the tab becomes visible again, when the network returns, and every 5 minutes.
export function startAuto() {
  if (started) return; started = true;
  const tick = () => { if (enabled() && !document.hidden) pull().catch(() => {}); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastSync() > 2 * 60e3) tick(); });
  addEventListener("online", tick); setInterval(tick, 5 * 60e3);
}
