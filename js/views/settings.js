import { esc, downloadText } from "../util.js";
import accountsPanel from "./accounts.js";
import * as cloud from "../cloud.js";
import { toast, confirmDialog, showShortcuts } from "../ui.js";
import { play } from "../sound.js";
import { probePieces } from "../board.js";
import { lang, setLang } from "../i18n.js";
import { hasToken, fetchExplorer } from "../explorer.js";
import { startLogin } from "../lichessauth.js";
export default function settings(el, ctx) {
  const { user, store, auth, applyTheme } = ctx, bs = () => store.get("board", { theme: "green", coords: true });
  el.innerHTML = `<header class="ph"><div><h1>Settings</h1><p class="muted">Profile, appearance and connected chess accounts.</p></div></header>
  <div class="card"><h2>Profile</h2><label for="nm">Display name</label><input id="nm" value="${esc(user.name)}"><button id="sn">Save name</button> <span id="nmm" class="ok-msg" role="status"></span></div>
  <div class="card"><h2>Appearance</h2><label for="lg">Language</label><select id="lg"><option value="en" ${lang() === "en" ? "selected" : ""}>English</option><option value="fr" ${lang() === "fr" ? "selected" : ""}>Français</option></select>
    <label for="th">Theme</label><select id="th">${["system", "light", "dark"].map(v => `<option value="${v}" ${store.get("theme", "system") === v ? "selected" : ""}>${v[0].toUpperCase() + v.slice(1)}</option>`).join("")}</select></div>
  <div class="card"><h2>Board and sound</h2><label>Board colors</label><div class="swatches" role="group" aria-label="Board colors">${[["green", "Green", "#6B8F6E", "#E8EBD6"], ["blue", "Blue", "#6e8fb5", "#dfe7ef"], ["wood", "Wood", "#b58863", "#f0d9b5"], ["slate", "Slate", "#7d8590", "#dcdfe3"]].map(([v, t, a, b]) => `<button class="sw ${bs().theme === v ? "on" : ""}" data-bt="${v}" style="--a:${a};--b:${b}" aria-label="${t}" aria-pressed="${bs().theme === v}" title="${t}"></button>`).join("")}</div>
    <label for="ps">Piece style</label><select id="ps"><option value="cburnett" ${(bs().pieces || "cburnett") === "cburnett" ? "selected" : ""}>Classic (Wikipedia set)</option><option value="vector" ${bs().pieces === "vector" ? "selected" : ""}>Simple (built in)</option></select><p class="muted fine" id="psn"></p>
    <div><label class="chk"><input type="checkbox" id="bc" ${bs().coords !== false ? "checked" : ""}> Show coordinates</label></div><div><label class="chk"><input type="checkbox" id="snd" ${store.get("sound", true) ? "checked" : ""}> Play move sounds</label></div></div>
  <div class="card"><h2>Chess accounts</h2><p class="muted">Public games only. Chess.com has no OAuth for game access, and Lichess OAuth is only needed for private games, so usernames are used for both.</p><div id="acc"></div><label for="pn">Your name in PGN files</label><input id="pn" value="${esc(store.get("accounts", {}).pgnName || "")}" placeholder="Name used as White or Black in PGNs you import"><button id="pns" class="sm">Save</button><p class="muted fine">Games you paste or upload are matched to you by your Chess.com or Lichess username, this name, or your display name.</p></div>
  ${cloud.enabled() ? `<div class="card"><h2>Cloud sync</h2><p class="muted">Your usernames, puzzle rating and progress, preferences and repertoires are saved to your account and shared between devices. Games and analyses stay on this device.</p>
    <p class="muted fine">Synced automatically. ${cloud.lastSync() ? "Last sync: " + new Date(cloud.lastSync()).toLocaleString() : "Waiting for the first sync."}</p></div>` : ""}
  <div class="card"><h2>Opening explorer (Lichess)</h2><p class="muted">While you analyze a game or build a repertoire, Rookery can show what players and masters play from each position, like Lichess. Nothing is downloaded: positions are looked up as you browse. Since 2026 Lichess asks for a free token for this. It is stored only in this browser and sent only to Lichess. Without it, the explorer still works on your own imported games.</p>
    <p id="xstat" class="muted"></p><div class="nav-row"><button class="primary" id="lilogin">Sign in with Lichess</button></div>
    <label for="litk">…or paste a personal token</label><input id="litk" type="password" autocomplete="off" placeholder="lip_…"><div class="nav-row"><button class="sm" id="litks">Save token</button><button class="sm" id="lit">Test</button><button class="sm dangerline" id="lirm">Remove</button></div>
    <p class="muted fine">Create a token at <a href="https://lichess.org/account/oauth/token/create" target="_blank" rel="noopener">lichess.org/account/oauth/token/create</a>. No permissions are needed.</p></div>
  <div class="card"><h2>Backup and help</h2><p class="muted">Your games, analyses, puzzles and repertoires are stored in this browser. A backup file protects them. Repertoires and preferences also sync if you use a cloud account.</p>
    <div class="nav-row"><button id="bk">Download backup</button><button id="rb">Restore from backup…</button><button id="kb">Keyboard shortcuts</button></div><input id="rf" type="file" accept="application/json,.json" hidden></div>
  <div class="card"><h2>Account</h2><p class="muted">${user.mode === "cloud" ? "Cloud account: " + esc(user.email) : "Local profile: data stays in this browser."}</p><button id="rt">Replay welcome tour</button> <button id="so">Sign out</button></div>`;
  const q = s => el.querySelector(s);
  q("#lg").onchange = e => { cloud.touch("prefs"); setLang(e.target.value); };
  q("#th").onchange = e => { store.set("theme", e.target.value); cloud.touch("prefs"); applyTheme(); };
  accountsPanel(q("#acc"), ctx);
  q("#sn").onclick = async () => { try { await auth.updateName(q("#nm").value); toast("Name saved.", "ok"); } catch (e) { toast(e.message, "error"); } };
  q("#rt").onclick = async () => { if (await confirmDialog({ title: "Replay the welcome tour?", body: "The page reloads and the tour starts again. Your data is kept.", ok: "Replay" })) { store.remove("onboarded:" + user.id); location.reload(); } };
  el.querySelectorAll("[data-bt]").forEach(b => { b.onclick = () => { store.set("board", { ...bs(), theme: b.dataset.bt }); cloud.touch("prefs"); applyTheme(); el.querySelectorAll("[data-bt]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); }; });
  q("#ps").onchange = async e => { store.set("board", { ...bs(), pieces: e.target.value }); cloud.touch("prefs"); applyTheme(); const n = q("#psn"); n.textContent = ""; if (e.target.value === "cburnett") { const ok = await probePieces(); n.textContent = ok ? "Piece images found." : "Piece images not found, so the built-in pieces are used. Run npm run pieces (see the README)."; } };
  q("#pns").onclick = () => { store.set("accounts", { ...store.get("accounts", {}), pgnName: q("#pn").value.trim() }); cloud.touch("prefs"); toast("Saved.", "ok"); };
  q("#bc").onchange = e => { store.set("board", { ...bs(), coords: e.target.checked }); cloud.touch("prefs"); applyTheme(); };
  q("#snd").onchange = e => { store.set("sound", e.target.checked); cloud.touch("prefs"); if (e.target.checked) play("move"); };
  const xstat = () => { q("#xstat").textContent = hasToken() ? "✓ Connected to Lichess. The explorer is on." : "Not connected."; }; xstat();
  q("#lilogin").onclick = () => startLogin().catch(x => toast("Could not start the sign-in: " + x.message, "error"));
  q("#litks").onclick = () => { const v = q("#litk").value.trim(); if (!v) { toast("Paste your token first.", "info"); return; } store.set("lichessToken", v); q("#litk").value = ""; xstat(); toast("Token saved in this browser.", "ok"); };
  q("#lirm").onclick = () => { store.remove("lichessToken"); xstat(); toast("Lichess disconnected.", "ok"); };
  q("#lit").onclick = async e => { const b = e.currentTarget; b.disabled = true; try { const d = await fetchExplorer("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "masters"); toast(`Explorer works: ${d.total.toLocaleString()} master games from the start position.`, "ok"); } catch (x) { toast(x.code === 401 ? "Lichess rejected the token (or none is saved)." : x.code === 429 ? "Rate limited. Try again in a minute." : "Could not reach the explorer.", "error", 6000); } b.disabled = false; };
  q("#kb").onclick = showShortcuts;
  q("#bk").onclick = async e => { const b = e.currentTarget; b.disabled = true; try { const d = await ctx.db.exportAll(); d.prefs = Object.fromEntries(cloud.PREFS.map(k => [k, store.get(k, undefined)]).filter(([, v]) => v !== undefined)); downloadText(`rookery-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d), "application/json"); toast("Backup downloaded.", "ok"); } catch (x) { toast("Backup failed: " + x.message, "error"); } b.disabled = false; };
  q("#rb").onclick = () => q("#rf").click();
  q("#rf").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (d?.app !== "rookery") throw new Error("This file is not a Rookery backup.");
      if (!await confirmDialog({ title: "Restore this backup?", body: `It contains ${d.games?.length || 0} games, ${d.analyses?.length || 0} analyses, ${d.puzzles?.length || 0} puzzles and ${d.repertoires?.length || 0} repertoires. Items with the same id are overwritten; nothing else is deleted.`, ok: "Restore" })) { e.target.value = ""; return; }
      await ctx.db.importAll(d); for (const [k, v] of Object.entries(d.prefs || {})) store.set(k, v); toast("Backup restored. Reloading…", "ok"); setTimeout(() => location.reload(), 900);
    } catch (x) { toast("Could not restore: " + x.message, "error", 6000); } e.target.value = "";
  };
  q("#so").onclick = async () => { if (await confirmDialog({ title: "Sign out?", body: user.mode === "local" ? "This local profile and its data stay in this browser." : "Your data stays in your account.", ok: "Sign out" })) auth.signOut(); };
}
