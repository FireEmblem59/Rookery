import { fetchRetry } from "../net.js";
import { splitPgn } from "../pgn.js";
const B = "https://lichess.org/api", enc = encodeURIComponent;
const fail = r => new Error(r.status === 429 ? "Lichess is rate-limiting requests. Wait a minute, then try again." : `Lichess returned an error (${r.status}).`);
export async function exists(u) { const r = await fetchRetry(`${B}/user/${enc(u)}`); if (r.status === 404) return false; if (!r.ok) throw fail(r); return true; }
// Public games only (no OAuth needed). Newest first; `since` is a ms timestamp.
export async function games(u, { since, max = 3000 } = {}) {
  const p = new URLSearchParams({ max, opening: "true", tags: "true", moves: "true" }); if (since) p.set("since", since);
  const r = await fetchRetry(`${B}/games/user/${enc(u)}?${p}`, { headers: { Accept: "application/x-chess-pgn" } });
  if (r.status === 404) throw new Error("Lichess user not found."); if (!r.ok) throw fail(r);
  return splitPgn(await r.text());
}
