import { store } from "./store.js";
export const splitPgn = text =>
  text.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n(?=\[Event )/).map(s => s.trim()).filter(s => s.includes("["));
export function parseHeaders(pgn) {
  const h = {}; for (const m of pgn.matchAll(/^\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]/gm)) h[m[1]] = m[2].replace(/\\(["\\])/g, "$1"); return h;
}
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const speed = tc => {
  if (!tc || tc === "-") return "unlimited"; if (tc.includes("/")) return "daily";
  const [b, i = 0] = tc.split("+").map(Number); if (isNaN(b)) return "unlimited";
  const t = b + 40 * i; return t < 180 ? "bullet" : t < 480 ? "blitz" : t < 1500 ? "rapid" : "classical";
};
// Returns null for variants and games without players. Colour/outcome are derived at read time (withUser).
export function toGame(pgn) {
  const h = parseHeaders(pgn);
  if (!h.White || !h.Black) return null;
  if (h.Variant && !/^(standard|chess)$/i.test(h.Variant)) return null;
  if (h.SetUp === "1" || h.FEN) return null;
  const url = h.Link || h.Site || "", src = /lichess\.org/.test(url) ? "lichess" : /chess\.com/.test(url) ? "chesscom" : "manual";
  const d = (h.UTCDate || h.Date || "").replaceAll(".", "-"), ts = Date.parse(`${d}T${h.UTCTime || "00:00:00"}Z`);
  const opening = h.Opening || (h.ECOUrl ? decodeURIComponent(h.ECOUrl.split("/").pop()).replace(/-/g, " ").replace(/\s\d.*$/, "") : "");
  return { id: /^https?:/.test(url) ? url : "pgn:" + hash(pgn), source: src, pgn, white: h.White, black: h.Black,
    whiteElo: +h.WhiteElo || null, blackElo: +h.BlackElo || null, result: h.Result || "*", ts: isNaN(ts) ? 0 : ts,
    timeControl: h.TimeControl || "", speed: speed(h.TimeControl), eco: h.ECO || "", opening, url: /^https?:/.test(url) ? url : "" };
}
export function withUser(games, acc) {
  const lc = s => (s || "").toLowerCase();
  return games.map(g => {
    const names = (g.source === "manual" ? [acc.lichess, acc.chesscom, acc.pgnName, store.get("displayName", "")] : [acc[g.source]]).map(lc).filter(Boolean);
    const color = names.includes(lc(g.white)) ? "white" : names.includes(lc(g.black)) ? "black" : null;
    const r = g.result, outcome = r === "1/2-1/2" ? "draw" : !color || !(r === "1-0" || r === "0-1") ? null : ((r === "1-0") === (color === "white") ? "win" : "loss");
    return { ...g, color, outcome, opp: color === "white" ? g.black : color === "black" ? g.white : null,
      oppElo: color === "white" ? g.blackElo : color === "black" ? g.whiteElo : null };
  });
}
