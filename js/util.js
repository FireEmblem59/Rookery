export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const fmtTC = tc => {
  if (!tc || tc === "-") return "–"; if (tc.includes("/")) return "Daily";
  const [b, i = 0] = tc.split("+").map(Number); if (isNaN(b)) return tc;
  return b % 60 === 0 ? `${b / 60}${i ? "+" + i : ""} min` : `${b}s${i ? "+" + i : ""}`;
};
export const wdlBar = (w, d, l) => { const t = w + d + l || 1;
  return `<div class="wdl" role="img" aria-label="${w} wins, ${d} draws, ${l} losses"><i class="w" style="flex:${w / t * 100}"></i><i class="d" style="flex:${d / t * 100}"></i><i class="l" style="flex:${l / t * 100}"></i></div>`; };
export function downloadText(name, text, type = "text/plain") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const fmtDate = ts => ts ? new Date(ts).toLocaleDateString(globalThis.__loc, { month: "short", day: "numeric", year: "numeric" }) : "";
const ic = p => `<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
export const BOLT = ic("M13 2L4 14h7l-1 8 9-12h-7z"), BULB = ic("M9 18h6M10 21h4M12 3a6 6 0 00-4 10c1 1 1 2 1 3h6c0-1 0-2 1-3a6 6 0 00-4-10z"), SEARCH = ic("M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5"), COMMENT = ic("M4 5h16v11H9l-5 4z");
