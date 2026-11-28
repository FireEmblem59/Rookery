import * as li from "./platforms/lichess.js";
import * as cc from "./platforms/chesscom.js";
import { toGame } from "./pgn.js";
import { setWaitHandler } from "./net.js";
import * as db from "./db.js";
import { store } from "./store.js";

export const syncKey = s => "sync:" + s;
// Incremental by default. Lichess: games since last sync (max 3,000 per run). Chess.com: one request per monthly archive, in series.
export async function syncSource(source, username, { full = false, onProgress = () => {} } = {}) {
  setWaitHandler(s => onProgress(`The server asked us to slow down. Retrying in ${s}s…`));
  const existing = new Set((await db.all()).map(g => g.id)); let seen = 0, added = 0;
  const save = async pgns => {
    const gs = pgns.map(toGame).filter(Boolean); await db.put(gs); seen += gs.length;
    gs.forEach(g => { if (!existing.has(g.id)) { added++; existing.add(g.id); } });
  };
  if (source === "lichess") {
    const prev = store.get(syncKey(source), null), started = Date.now();
    onProgress("Downloading games from Lichess…");
    await save(await li.games(username, { since: full || !prev ? undefined : prev.at - 60000 }));
    store.set(syncKey(source), { at: started });
  } else {
    const arch = await cc.archives(username), done = new Set(full ? [] : store.get(syncKey(source), []));
    const todo = arch.filter(a => !done.has(a)).reverse(), recent = new Set(arch.slice(-2)); let i = 0;
    for (const url of todo) {
      onProgress(`Chess.com: month ${++i} of ${todo.length} (${added} new games)`);
      await save(await cc.month(url));
      if (!recent.has(url)) done.add(url); // the two latest months stay open for new games
      store.set(syncKey(source), [...done]);
    }
  }
  setWaitHandler(null); store.set("lastSyncAt", Date.now());
  return { seen, added };
}
export const friendly = (e, name) => e instanceof TypeError ? `Could not reach ${name}. Check your connection and try again.` : e.message;
