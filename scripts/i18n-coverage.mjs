// Lists visible English strings that the French dictionary does not translate yet.
import { setLang, tr } from "../js/i18n.js"; import { execFileSync } from "node:child_process";
setLang("fr");
const lines = execFileSync("node", ["scripts/i18n-extract.mjs"], { encoding: "utf8" }).split("\n").filter(Boolean);
const bad = /&&|\|\||=>|\.has\(|\.map\(|\\\\|\$\{|===|!=|\[0\]|\.join|\.length|\bthis\b|^[{}()|:;,.+*?<>\/-]/;
const miss = lines.filter(l => !bad.test(l) && l.length > 1).map(l => l.replace(/\{x\}/g, "7")).filter(l => tr(l) === l && /[A-Za-z]{3}/.test(l));
console.log(miss.join("\n")); console.error(`${miss.length} strings without a French translation (of ${lines.length}).`);
