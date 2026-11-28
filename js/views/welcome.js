import { esc } from "../util.js";
import accountsPanel from "./accounts.js";
import { syncSource, friendly } from "../sync.js";
let step = 0; // survives re-renders triggered by auth updates
const TITLES = ["What should we call you?", "Connect your chess accounts", "Import your games", "You’re ready"];
export default function welcome(el, ctx) {
  const { user, store, auth } = ctx; el.className = "onb";
  const go = n => { step = n; draw(); };
  function draw() {
    const acc = store.get("accounts", {});
    el.innerHTML = `<div class="card onb-card"><div class="dots" aria-label="Step ${step + 1} of ${TITLES.length}">${TITLES.map((_, i) => `<i class="${i <= step ? "on" : ""}"></i>`).join("")}</div><h1>${TITLES[step]}</h1><div id="body"></div>
      <p class="err" id="err" role="alert"></p><div class="nav-row">${step > 0 ? '<button id="back">Back</button>' : ""}<button class="primary" id="next">${step === 3 ? "Open my dashboard" : step === 2 ? "Continue" : "Next"}</button>${step === 1 || step === 2 ? '<button id="skip">Skip for now</button>' : ""}</div></div>`;
    const body = el.querySelector("#body"), err = el.querySelector("#err"), next = el.querySelector("#next");
    el.querySelector("#back")?.addEventListener("click", () => go(step - 1));
    el.querySelector("#skip")?.addEventListener("click", () => go(step + 1));
    if (step === 0) {
      body.innerHTML = `<p class="muted">This is the name shown in the app. You can change it later in Settings.</p><label for="nm">Display name</label><input id="nm" value="${esc(user.name)}" autocomplete="nickname">`;
      next.onclick = async () => { try { await auth.updateName(body.querySelector("#nm").value); go(1); } catch (e) { err.textContent = e.message; } };
    } else if (step === 1) {
      body.innerHTML = `<p class="muted">Enter your usernames. We check that they exist; no password is needed because we only read your public games.</p><div id="acc"></div>`;
      accountsPanel(body.querySelector("#acc"), ctx);
      next.onclick = () => go(2);
    } else if (step === 2) {
      const list = [["chesscom", "Chess.com"], ["lichess", "Lichess"]].filter(([k]) => acc[k]);
      if (!list.length) body.innerHTML = `<p class="muted">No account connected yet. You can connect one later and import from <strong>My games</strong>, or paste PGN there.</p>`;
      else {
        body.innerHTML = `<p class="muted">Import your games now, or do it later from <strong>My games</strong>. Large histories can take a minute or two.</p><button class="primary" id="imp">Import games</button><p id="st" role="status"></p>`;
        body.querySelector("#imp").onclick = async e => {
          const b = e.target, st = body.querySelector("#st"); b.disabled = next.disabled = true; err.textContent = ""; let total = 0;
          for (const [k, n] of list) {
            try { const r = await syncSource(k, acc[k], { onProgress: m => { st.textContent = m; } }); total += r.added; st.textContent = `${n}: ${r.added} new game${r.added === 1 ? "" : "s"}.`; }
            catch (x) { err.textContent = `${n}: ${friendly(x, n)}`; }
          }
          st.textContent = `${total} game${total === 1 ? "" : "s"} imported.`; b.textContent = "Import again"; b.disabled = next.disabled = false;
        };
      }
      next.onclick = () => go(3);
    } else {
      body.innerHTML = `<p>Here is what you can do with Rookery.</p><ul class="list">
        <li><strong>Dashboard</strong><span class="muted">Totals and results from your imported games.</span></li>
        <li><strong>My games</strong><span class="muted">Browse, filter, sync, and import PGN.</span></li>
        <li><strong>Game analysis</strong><span class="muted">Stockfish review, move labels, accuracy and an evaluation graph.</span></li>
        <li><strong>My puzzles</strong><span class="muted">Training positions taken from your own mistakes.</span></li>
        <li><strong>Opening trainer</strong><span class="muted">Build a repertoire, import PGN lines, and drill them with spaced repetition.</span></li>
        <li><strong>Statistics and training plan</strong><span class="muted">Breakdowns by opening, color and phase, detected weaknesses, and a weekly plan that adapts as you improve.</span></li></ul>`;
      next.onclick = async () => { step = 0; await auth.finishOnboarding(); location.hash = "/dashboard"; };
    }
  }
  draw();
}
