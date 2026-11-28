import { fetchRetry } from "../net.js";
const B = "https://api.chess.com/pub/player/";
const fail = r => new Error(r.status === 429 ? "Chess.com is rate-limiting requests. Wait a minute, then try again." : `Chess.com returned an error (${r.status}).`);
export async function exists(u) { const r = await fetchRetry(B + encodeURIComponent(u.toLowerCase())); if (r.status === 404) return false; if (!r.ok) throw fail(r); return true; }
export async function archives(u) {
  const r = await fetchRetry(`${B}${encodeURIComponent(u.toLowerCase())}/games/archives`);
  if (r.status === 404) throw new Error("Chess.com user not found."); if (!r.ok) throw fail(r);
  return (await r.json()).archives || [];
}
export async function month(url) {
  const r = await fetchRetry(url); if (!r.ok) throw fail(r);
  return ((await r.json()).games || []).filter(g => g.rules === "chess" && g.pgn).map(g => g.pgn);
}
