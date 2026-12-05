// Lists the visible English strings found in the source (used to check that the French dictionary is complete).
import { readdirSync, readFileSync, statSync } from "node:fs"; import { join } from "node:path";
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? (f === "i18n" || f === "data" ? [] : walk(p)) : p.endsWith(".js") ? [p] : []; });
const out = new Set(), ph = s => s.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "{x}");
const ok = s => /[A-Za-z]{2}/.test(s) && !/^[a-z0-9_.#\-\/:@]+$/.test(s) && !/(=>|function |class=|<\/|\bconst\b)/.test(s) && s.length < 400;
for (const f of walk("js")) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(/>([^<>`]*?)</g)) { const t = ph(m[1]).replace(/\s+/g, " ").trim(); for (const part of t.split(/\{x\}/)) { const p = part.trim(); if (ok(p) && p.length > 1) out.add(t.includes("{x}") && t === ph(m[1]).replace(/\s+/g, " ").trim() && !/^\{x\}$/.test(t) ? t : p); } }
  for (const m of src.matchAll(/(?:toast\(|title:|body:|ok:|cancel:|label:|placeholder=|placeholder:|aria-label=|title=|textContent = |msg = |lib\.msg = |\? )\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) { const t = ph(m[2]).replace(/\s+/g, " ").trim(); if (ok(t)) out.add(t); }
}
console.log([...out].sort().join("\n"));
