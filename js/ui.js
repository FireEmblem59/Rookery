// Small UI kit: toasts and modal dialogs (replaces alert/confirm/prompt).
import { esc } from "./util.js";
export function toast(msg, kind = "info", ms = 3800) {
  let box = document.getElementById("toasts"); if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("aria-live", "polite"); document.body.append(box); }
  const t = document.createElement("div"); t.className = "toast " + kind; t.textContent = msg; box.append(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 300); }, ms);
}
export function announce(msg) { let r = document.getElementById("sr"); if (!r) { r = document.createElement("div"); r.id = "sr"; r.setAttribute("aria-live", "polite"); r.className = "sr-only"; document.body.append(r); } r.textContent = ""; setTimeout(() => { r.textContent = msg; }, 30); }
export function dialog(html, cancelValue, bind) {
  return new Promise(resolve => {
    const d = document.createElement("dialog"); d.className = "dlg"; d.setAttribute("aria-labelledby", "dlg-title"); d.innerHTML = html; document.body.append(d);
    const done = v => { d.close(); d.remove(); resolve(v); };
    d.addEventListener("cancel", e => { e.preventDefault(); done(cancelValue); }); d.addEventListener("click", e => { if (e.target === d) done(cancelValue); });
    bind(d, done); d.showModal(); d.querySelector("[autofocus]")?.focus();
  });
}
export const choiceDialog = ({ title, body = "", choices }) => dialog(
  `<h2 id="dlg-title">${esc(title)}</h2><p class="muted">${esc(body)}</p><div class="nav-row end">${choices.map((c, i) => `<button type="button" class="${c.danger ? "danger" : c.primary ? "primary" : ""}" data-i="${i}" ${c.primary ? "autofocus" : ""}>${esc(c.label)}</button>`).join("")}</div>`,
  null, (d, done) => d.querySelectorAll("[data-i]").forEach(b => { b.onclick = () => done(choices[+b.dataset.i].v); }));
export const confirmDialog = ({ title, body = "", ok = "Confirm", cancel = "Cancel", danger = false }) => choiceDialog({ title, body, choices: [{ label: cancel, v: false }, { label: ok, v: true, danger, primary: !danger }] }).then(v => v === true);
export const promptDialog = ({ title, label = "", value = "", ok = "Save" }) => dialog(
  `<form><h2 id="dlg-title">${esc(title)}</h2><label>${esc(label)}<input id="pdv" value="${esc(value)}" autofocus></label><div class="nav-row end"><button type="button" data-c>Cancel</button><button type="submit" class="primary">${esc(ok)}</button></div></form>`,
  null, (d, done) => { d.querySelector("[data-c]").onclick = () => done(null); d.querySelector("form").onsubmit = e => { e.preventDefault(); done(d.querySelector("#pdv").value); }; });
export const infoDialog = ({ title, html, ok = "Close" }) => dialog(`<h2 id="dlg-title">${esc(title)}</h2>${html}<div class="nav-row end"><button type="button" class="primary" data-c autofocus>${esc(ok)}</button></div>`, true, (d, done) => { d.querySelector("[data-c]").onclick = () => done(true); });
export const showShortcuts = () => infoDialog({ title: "Keyboard and mouse shortcuts", html: `<table class="tbl kbdtbl"><tbody>
  <tr><td><kbd>?</kbd></td><td>Show this help</td></tr>
  <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Previous / next move (Game review)</td></tr>
  <tr><td><kbd>Tab</kbd>, arrows, <kbd>Enter</kbd></td><td>Move around a board and select or move a piece</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Cancel a selection and clear drawn arrows</td></tr>
  <tr><td><kbd>H</kbd></td><td>Hint in puzzles and opening training</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Next puzzle / continue in training</td></tr>
  <tr><td>Right-drag</td><td>Draw an arrow (<kbd>Shift</kbd> red, <kbd>Ctrl</kbd> blue, <kbd>Alt</kbd> yellow). Drag back to the same square for a circle</td></tr>
  <tr><td>Click the board</td><td>Clear drawn arrows</td></tr></tbody></table>` });
