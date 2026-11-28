import { esc } from "../util.js";
import { renderBoard, boardFromFen } from "../board.js";
export default function authView(el, { auth }) {
  const cloud = auth.cloudActive();
  el.className = "auth";
  el.innerHTML = `
  <div>
    <h1>Rookery</h1>
    <p class="muted">Review your own games, train on your own mistakes.</p>
    ${cloud ? `
    <form id="f" class="card">
      <label for="name">Name (for new accounts)</label><input id="name" autocomplete="name">
      <label for="email">Email</label><input id="email" type="email" required autocomplete="email">
      <label for="pw">Password</label><input id="pw" type="password" minlength="8" required autocomplete="current-password">
      <p id="msg" class="err" role="alert"></p>
      <div class="nav-row"><button class="primary" data-m="in" type="submit">Sign in</button><button data-m="up" type="submit">Create account</button><button type="button" id="g">Continue with Google</button></div>
    </form>` : ""}
    <form id="l" class="card">
      <h2>${cloud ? "Or use a local profile" : "Start with a local profile"}</h2>
      <p class="muted">${cloud ? "Data stays in this browser." : "Cloud accounts are not configured, so everything is stored in this browser only. Add your Supabase URL and anon key in js/config.js to enable email and Google sign-in."}</p>
      <label for="ln">Display name</label><input id="ln" autocomplete="nickname" value="">
      <button class="primary" type="submit">Continue</button>
    </form>
  </div>
  <div class="bd hero" id="hero"></div>`;
  const hero = el.querySelector("#hero"); renderBoard(hero, { chess: boardFromFen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b"), last: { from: "e2", to: "e4" } });
  hero.setAttribute("role", "img"); hero.setAttribute("aria-label", "Chessboard after 1. e4"); hero.querySelectorAll(".sq").forEach(s => { s.removeAttribute("tabindex"); s.removeAttribute("aria-label"); s.removeAttribute("role"); });
  const msg = el.querySelector("#msg");
  el.querySelector("#l").onsubmit = e => { e.preventDefault(); auth.useLocal(el.querySelector("#ln").value); };
  if (!cloud) return;
  let mode = "in";
  el.querySelectorAll("#f button[data-m]").forEach(b => b.onclick = () => { mode = b.dataset.m; });
  el.querySelector("#f").onsubmit = async e => {
    e.preventDefault(); msg.className = "err"; msg.textContent = "";
    const v = id => el.querySelector(id).value;
    try {
      if (mode === "up") {
        const r = await auth.signUp(v("#email"), v("#pw"), v("#name"));
        if (r === "confirm") { msg.className = "ok-msg"; msg.textContent = "Check your email to confirm your account, then sign in."; }
      } else await auth.signIn(v("#email"), v("#pw"));
    } catch (err) { msg.textContent = err.message; }
  };
  el.querySelector("#g").onclick = () => auth.signInGoogle().catch(err => { msg.textContent = err.message; });
}
