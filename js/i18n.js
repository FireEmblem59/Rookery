// Interface language (English / French). English is the source text; French is applied to the page by looking each text up in js/i18n/fr.js.
import { store } from "./store.js";
import { FR_TEXT } from "./i18n/fr.js";

const exact = new Map(), patterns = [];
for (const line of FR_TEXT.split("\n")) {
  if (!line.trim() || line.startsWith("#")) continue; const i = line.indexOf(" => "); if (i < 0) continue; const k = line.slice(0, i), v = line.slice(i + 4);
  if (/\{\w+\}/.test(k)) { const names = [], re = new RegExp("^" + k.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return "((?:(?![.!?]\\s+[A-ZÀ-Ý“‘(✓✗↶←]).)+?)"; }) + "$"); patterns.push({ re, names, v }); }
  else if (!exact.has(k)) exact.set(k, v);
}
let current = store.get("lang", null) || (typeof navigator !== "undefined" && /^fr/i.test(navigator.language || "") ? "fr" : "en");
export const lang = () => current;
const one = s => {
  const ex = exact.get(s); if (ex !== undefined) return ex;
  for (const p of patterns) { const m = p.re.exec(s); if (m) return p.v.replace(/\{(\w+)\}/g, (_, n) => tr(m[p.names.indexOf(n) + 1])); }
};
const bySentence = s => { const parts = s.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý“‘(✓✗↶←])/); if (parts.length < 2) return; let hit = false; const out = parts.map(p => { const r = one(p); if (r !== undefined) hit = true; return r ?? p; }); return hit ? out.join(" ") : undefined; };
const byParts = s => { if (!s.includes(" · ")) return; let hit = false; const out = s.split(" · ").map(p => { const r = tr(p); if (r !== p) hit = true; return r; }); return hit ? out.join(" · ") : undefined; };
export function tr(s) { if (current !== "fr" || !s) return s; return one(s) ?? bySentence(s) ?? byParts(s) ?? s; }
export const t = tr;

// ---- applying French to the page (and to everything added later) ----
let observer = null;
const skip = el => !el || ["SCRIPT", "STYLE", "TEXTAREA", "CODE", "KBD"].includes(el.tagName) || el.closest?.(".bd,[data-notr]");
function textNode(n) { if (skip(n.parentElement)) return; const raw = n.nodeValue; if (!raw || !raw.trim()) return; const core = raw.trim(), out = tr(core); if (out !== core) n.nodeValue = raw.replace(core, () => out); }
function attrs(el) { for (const a of ["placeholder", "title", "aria-label"]) { const v = el.getAttribute?.(a); if (v) { const o = tr(v); if (o !== v) el.setAttribute(a, o); } } }
function walk(node) {
  if (node.nodeType === 3) { textNode(node); return; } if (node.nodeType !== 1 || skip(node)) return; attrs(node);
  node.querySelectorAll?.("[placeholder],[title],[aria-label]").forEach(e => { if (!skip(e)) attrs(e); });
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) textNode(n);
}
function startDom() {
  if (observer || typeof document === "undefined") return; walk(document.body);
  observer = new MutationObserver(ms => { for (const m of ms) { if (m.type === "childList") m.addedNodes.forEach(walk); else if (m.type === "characterData") textNode(m.target); else if (m.type === "attributes") attrs(m.target); } });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
}
const stopDom = () => { observer?.disconnect(); observer = null; };
function apply() { if (typeof document === "undefined") return; document.documentElement.lang = current; globalThis.__loc = current === "fr" ? "fr-FR" : "en-US"; current === "fr" ? startDom() : stopDom(); }
export function setLang(l) { current = l === "fr" ? "fr" : "en"; store.set("lang", current); apply(); if (typeof window !== "undefined") window.dispatchEvent(new Event("lang-change")); }
apply();
