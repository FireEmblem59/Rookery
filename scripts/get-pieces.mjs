// Downloads the classic "Cburnett" piece set (the Wikipedia / Lichess pieces, GPLv2+) into assets/pieces/cburnett/.
// Source: lichess-org/lila, public/piece/cburnett. Credit: Colin M.L. Burnett (https://en.wikipedia.org/wiki/User:Cburnett).
import { mkdirSync, writeFileSync } from "node:fs";
const BASE = "https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/cburnett/", dir = "assets/pieces/cburnett";
mkdirSync(dir, { recursive: true }); let ok = 0;
for (const c of "wb") for (const p of "PNBRQK") {
  const r = await fetch(`${BASE}${c}${p}.svg`);
  if (!r.ok) { console.error(`✗ ${c}${p}.svg: HTTP ${r.status}`); process.exitCode = 1; continue; }
  writeFileSync(`${dir}/${c}${p}.svg`, Buffer.from(await r.arrayBuffer())); ok++;
}
console.log(`${ok}/12 pieces saved to ${dir}`);
if (ok === 12) writeFileSync(`${dir}/LICENSE.txt`, "Cburnett chess pieces by Colin M.L. Burnett (https://en.wikipedia.org/wiki/User:Cburnett), licensed GPLv2+ (also GFDL and BSD). Source: lichess-org/lila, public/piece/cburnett.\n");
