import { renderBoard, boardFromFen } from "../board.js";
import { dialog } from "../ui.js";
import { lang, setLang, tr } from "../i18n.js";
// Landing page: short presentation, Log in / Register at the top right, and a central "try it" button (local profile, no account).
export default function authView(el, { auth }) {
  const cloud = auth.cloudActive();
  el.className = "land";
  el.innerHTML = `<header class="land-top"><span class="brand"><span class="logo">♞</span>Rookery</span>
    <div class="land-nav"><div class="seg" role="group" aria-label="Language"><button data-lang="en" aria-pressed="${lang() === "en"}">EN</button><button data-lang="fr" aria-pressed="${lang() === "fr"}">FR</button></div>
    <button class="ghost" data-auth="login">Log in</button><button class="primary" data-auth="register">Register</button></div></header>
  <section class="land-hero"><div><h1>Train on your own games.</h1><p class="lead">Rookery imports your Chess.com and Lichess games, analyzes them with Stockfish in your browser, and turns your mistakes into puzzles and opening drills.</p>
    <div class="cta"><button class="primary big" id="try">Try it now, no account</button><p class="muted fine">Your data stays in this browser.</p></div></div>
    <div class="bd hero" id="hero"></div></section>
  <section class="feat-grid"><article class="feat"><h2>Analyze every game</h2><p class="muted">Stockfish runs in your browser: move labels, accuracy, an evaluation graph and the opening explorer.</p></article>
    <article class="feat"><h2>Puzzles from your mistakes</h2><p class="muted">Spaced repetition on positions where you missed something, each with a rating.</p></article>
    <article class="feat"><h2>Opening trainer</h2><p class="muted">Build a repertoire, import lines, drill them, and browse the Lichess opening database.</p></article>
    <article class="feat"><h2>Know where you stand</h2><p class="muted">Statistics by opening, color and phase, detected weaknesses and a weekly plan.</p></article></section>
  <footer class="land-foot muted fine">Free, and it runs in your browser. Create an account only if you want to sync between devices.</footer>`;
  const hero = el.querySelector("#hero");
  renderBoard(hero, { chess: boardFromFen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b"), last: { from: "e2", to: "e4" } });
  hero.setAttribute("role", "img"); hero.setAttribute("aria-label", "Chessboard after 1. e4"); hero.querySelectorAll(".sq").forEach(s => { s.removeAttribute("tabindex"); s.removeAttribute("aria-label"); s.removeAttribute("role"); });
  const guest = () => auth.useLocal(lang() === "fr" ? "Invité" : "Guest");
  function open(mode) {
    const reg = mode === "register";
    dialog(`<form><h2 id="dlg-title">${reg ? "Create your account" : "Welcome back"}</h2>${cloud
      ? `<button type="button" class="big wide" data-g>Continue with Google</button><p class="orline muted fine">or</p><label>Email<input id="em" type="email" required autocomplete="email" autofocus></label>${reg ? '<label>Name (optional)<input id="nm" autocomplete="name"></label>' : ""}
         <p class="muted fine">No password to remember: sign in with Google or with a link sent to your email.</p><p id="am" role="alert"></p><div class="nav-row end"><button type="button" data-c>Cancel</button><button class="primary" type="submit">Send me a sign-in link</button></div>`
      : `<p class="muted">Accounts are not set up on this site yet. You can still try the app without an account.</p><div class="nav-row end"><button type="button" data-c>Cancel</button><button class="primary" type="button" data-try>Try it now, no account</button></div>`}</form>`, null, (d, done) => {
      const msg = d.querySelector("#am"), say = (t, cls) => { msg.className = cls; msg.textContent = t; };
      d.querySelector("[data-c]").onclick = () => done(null); d.querySelector("[data-try]")?.addEventListener("click", () => { done(null); guest(); });
      d.querySelector("[data-g]")?.addEventListener("click", () => auth.signInGoogle().catch(x => say(x.message, "err")));
      d.querySelector("form").onsubmit = async e => {
        e.preventDefault(); if (!cloud) return; const b = d.querySelector("button[type=submit]"); b.disabled = true; say(tr("Sending…"), "muted");
        try { await auth.sendLink(d.querySelector("#em").value.trim(), reg, d.querySelector("#nm")?.value.trim()); say("We sent you a link. Open it on this device or another one to sign in.", "ok-msg"); }
        catch (x) { say(x.message === "NO_ACCOUNT" ? "There is no account with this email. Use Register instead." : x.message, "err"); b.disabled = false; }
      };
    });
  }
  el.onclick = e => {
    const l = e.target.closest("[data-lang]"); if (l) { setLang(l.dataset.lang); return; }
    const a = e.target.closest("[data-auth]"); if (a) { open(a.dataset.auth); return; }
    if (e.target.closest("#try")) guest();
  };
}
