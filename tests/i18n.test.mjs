import "./setup.mjs"; import test from "node:test"; import assert from "node:assert/strict"; import { setLang, tr } from "../js/i18n.js"; import { FR_TEXT } from "../js/i18n/fr.js";
test("the French dictionary is well formed", () => {
  const rows = FR_TEXT.split("\n").filter(l => l.trim() && !l.startsWith("#")); assert.ok(rows.length > 800);
  for (const l of rows) { const i = l.indexOf(" => "); assert.ok(i > 0, "missing ' => ': " + l.slice(0, 60)); const k = l.slice(0, i), v = l.slice(i + 4), names = new Set([...k.matchAll(/\{(\w+)\}/g)].map(m => m[1]));
    for (const m of v.matchAll(/\{(\w+)\}/g)) assert.ok(names.has(m[1]), `{${m[1]}} is not in the English text: ${k.slice(0, 60)}`); assert.ok(v.trim(), "empty translation: " + k.slice(0, 60)); } });
test("English stays as it is", () => { setLang("en"); assert.equal(tr("Win rate"), "Win rate"); });
test("French lookups: exact, with variables, nested, by sentence and by part", () => {
  setLang("fr");
  assert.equal(tr("Win rate"), "Taux de victoire"); assert.equal(tr("Welcome back, Ann"), "Content de te revoir, Ann"); assert.equal(tr("12 games in your database"), "12 parties dans ta base");
  assert.match(tr("Your winning chances dropped from 70% to 40%. The engine preferred Nf3."), /^Tes chances de gain sont passées de 70 % à 40 %/);
  assert.match(tr("Fork: the knight attacks the rook on a1 and the queen on d4 while giving check, so something has to fall."), /tour en a1 et dame en d4 tout en donnant échec/);
  assert.equal(tr("Win rate · Some opening"), "Taux de victoire · Some opening"); assert.equal(tr("Not in the dictionary at all"), "Not in the dictionary at all");
  assert.equal(tr("Captures a pawn on e5. Gives check, so the opponent has to deal with the king first."), "Capture : pion en e5. Donne échec : l’adversaire doit d’abord s’occuper de son roi."); });
