// Opening book: names positions (so transpositions are recognised). Starts with a basic built-in set; the full Lichess database (CC0) can be downloaded.
import { Chess } from "./chesslib.js";
import { BASIC } from "./data/openings-basic.js";
import { fenKey } from "./repertoire.js";
import { store } from "./store.js";
import { getMeta, setMeta } from "./db.js";

const SRC = "https://raw.githubusercontent.com/lichess-org/chess-openings/master/";
export const family = name => name.split(":")[0].trim();
const basic = () => BASIC.trim().split("\n").map(l => { const [eco, name, mv] = l.split("|"); return { eco, name, moves: mv.trim().split(/\s+/) }; });
export function parseTSV(text) {
  return text.replace(/\r/g, "").split("\n").map(l => l.split("\t")).filter(a => /^[A-E]\d\d$/.test(a[0]) && a[1] && a[2])
    .map(([eco, name, pgn]) => ({ eco, name, moves: pgn.replace(/\d+\.(\.\.)?/g, " ").trim().split(/\s+/).filter(Boolean) }));
}
let bookP = null;
export const getBook = () => bookP ||= build();
async function build() {
  let text = await getMeta("openingsFull").catch(() => null); const legacy = store.get("openingsFull", null); // migrate the old localStorage copy
  if (!text && legacy) { text = legacy; try { await setMeta("openingsFull", legacy); store.remove("openingsFull"); } catch { /* keep it where it is */ } }
  const full = Boolean(text), entries = full ? parseTSV(text) : basic(), version = `${full ? "full" : "basic"}${entries.length}-${(text || BASIC).length}`, map = new Map();
  const cached = await getMeta("openingsKeys:" + version).catch(() => null);
  if (cached && cached.length === entries.length) entries.forEach((e, i) => { if (cached[i]) e.key = cached[i]; });
  else {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i]; try { const c = new Chess(); for (const m of e.moves) c.move(m); e.key = fenKey(c.fen()); } catch { /* skip an unparsable line */ }
      if (i % 300 === 299) await new Promise(r => setTimeout(r)); // keep the page responsive
    }
    setMeta("openingsKeys:" + version, entries.map(e => e.key || null)).catch(() => {});
  }
  for (const e of entries) if (e.key && !map.has(e.key)) map.set(e.key, e);
  const identify = fens => { let hit = null; for (let i = 0; i < Math.min(fens.length, 41); i++) { const e = map.get(fenKey(fens[i])); if (e) hit = { eco: e.eco, name: e.name, ply: i }; } return hit; };
  return { entries: entries.filter(e => e.key), map, version, isFull: full, identify, nameAt: fen => map.get(fenKey(fen)) || null };
}
export function identifyGame(book, game) { // deepest named position reached in the first 20 moves
  try { const c = new Chess(); c.loadPgn(game.pgn); const h = c.history({ verbose: true }); return book.identify([h[0]?.before || new Chess().fen(), ...h.map(m => m.after)]); } catch { return null; }
}
export async function downloadFull(onStatus = () => {}) {
  let text = ""; for (const l of "abcde") { onStatus(`Downloading ${l}.tsv…`); const r = await fetch(`${SRC}${l}.tsv`); if (!r.ok) throw new Error(`GitHub returned ${r.status} for ${l}.tsv`); text += (await r.text()) + "\n"; }
  try { await setMeta("openingsFull", text); } catch (e) { throw new Error("Could not save the database in the browser: " + e.message); }
  bookP = null; onStatus("Indexing positions…"); const b = await getBook(); return b;
}
