import { esc } from "../util.js";
import accountsPanel from "./accounts.js";
import * as cloud from "../cloud.js";
import { toast, confirmDialog } from "../ui.js";
import { play } from "../sound.js";
import { probePieces } from "../board.js";
export default function settings(el, ctx) {
  const { user, store, auth, applyTheme } = ctx, bs = () => store.get("board", { theme: "green", coords: true });
  el.innerHTML = `<header class="ph"><div><h1>Settings</h1><p class="muted">Profile, appearance and connected chess accounts.</p></div></header>
  <div class="card"><h2>Profile</h2><label for="nm">Display name</label><input id="nm" value="${esc(user.name)}"><button id="sn">Save name</button> <span id="nmm" class="ok-msg" role="status"></span></div>
  <div class="card"><h2>Appearance</h2><label for="th">Theme</label><select id="th">${["system", "light", "dark"].map(v => `<option value="${v}" ${store.get("theme", "system") === v ? "selected" : ""}>${v[0].toUpperCase() + v.slice(1)}</option>`).join("")}</select></div>
  <div class="card"><h2>Board and sound</h2><label>Board colors</label><div class="swatches" role="group" aria-label="Board colors">${[["green", "Green", "#6B8F6E", "#E8EBD6"], ["blue", "Blue", "#6e8fb5", "#dfe7ef"], ["wood", "Wood", "#b58863", "#f0d9b5"], ["slate", "Slate", "#7d8590", "#dcdfe3"]].map(([v, t, a, b]) => `<button class="sw ${bs().theme === v ? "on" : ""}" data-bt="${v}" style="--a:${a};--b:${b}" aria-label="${t}" aria-pressed="${bs().theme === v}" title="${t}"></button>`).join("")}</div>
    <label for="ps">Piece style</label><select id="ps"><option value="cburnett" ${(bs().pieces || "cburnett") === "cburnett" ? "selected" : ""}>Classic (Wikipedia set)</option><option value="vector" ${bs().pieces === "vector" ? "selected" : ""}>Simple (built in)</option></select><p class="muted fine" id="psn"></p>
    <div><label class="chk"><input type="checkbox" id="bc" ${bs().coords !== false ? "checked" : ""}> Show coordinates</label></div><div><label class="chk"><input type="checkbox" id="snd" ${store.get("sound", true) ? "checked" : ""}> Play move sounds</label></div></div>
  <div class="card"><h2>Chess accounts</h2><p class="muted">Public games only. Chess.com has no OAuth for game access, and Lichess OAuth is only needed for private games, so usernames are used for both.</p><div id="acc"></div><label for="pn">Your name in PGN files</label><input id="pn" value="${esc(store.get("accounts", {}).pgnName || "")}" placeholder="Name used as White or Black in PGNs you import"><button id="pns" class="sm">Save</button><p class="muted fine">Games you paste or upload are matched to you by your Chess.com or Lichess username, this name, or your display name.</p></div>
  ${cloud.enabled() ? `<div class="card"><h2>Cloud sync</h2><p class="muted">Your usernames, puzzle rating and progress, preferences and repertoires are saved to your account and shared between devices. Games and analyses stay on this device.</p>
    <p class="muted fine">Synced automatically. ${cloud.lastSync() ? "Last sync: " + new Date(cloud.lastSync()).toLocaleString() : "Waiting for the first sync."}</p></div>` : ""}
  <div class="card"><h2>Account</h2><p class="muted">${user.mode === "cloud" ? "Cloud account: " + esc(user.email) : "Local profile: data stays in this browser."}</p><button id="rt">Replay welcome tour</button> <button id="so">Sign out</button></div>`;
  const q = s => el.querySelector(s);
  q("#th").onchange = e => { store.set("theme", e.target.value); cloud.touch("prefs"); applyTheme(); };
  accountsPanel(q("#acc"), ctx);
  q("#sn").onclick = async () => { try { await auth.updateName(q("#nm").value); toast("Name saved.", "ok"); } catch (e) { toast(e.message, "error"); } };
  q("#rt").onclick = async () => { if (await confirmDialog({ title: "Replay the welcome tour?", body: "The page reloads and the tour starts again. Your data is kept.", ok: "Replay" })) { store.remove("onboarded:" + user.id); location.reload(); } };
  el.querySelectorAll("[data-bt]").forEach(b => { b.onclick = () => { store.set("board", { ...bs(), theme: b.dataset.bt }); cloud.touch("prefs"); applyTheme(); el.querySelectorAll("[data-bt]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); }; });
  q("#ps").onchange = async e => { store.set("board", { ...bs(), pieces: e.target.value }); cloud.touch("prefs"); applyTheme(); const n = q("#psn"); n.textContent = ""; if (e.target.value === "cburnett") { const ok = await probePieces(); n.textContent = ok ? "Piece images found." : "Piece images not found, so the built-in pieces are used. Run npm run pieces (see the README)."; } };
  q("#pns").onclick = () => { store.set("accounts", { ...store.get("accounts", {}), pgnName: q("#pn").value.trim() }); cloud.touch("prefs"); toast("Saved.", "ok"); };
  q("#bc").onchange = e => { store.set("board", { ...bs(), coords: e.target.checked }); cloud.touch("prefs"); applyTheme(); };
  q("#snd").onchange = e => { store.set("sound", e.target.checked); cloud.touch("prefs"); if (e.target.checked) play("move"); };
  q("#so").onclick = async () => { if (await confirmDialog({ title: "Sign out?", body: user.mode === "local" ? "This local profile and its data stay in this browser." : "Your data stays in your account.", ok: "Sign out" })) auth.signOut(); };
}
