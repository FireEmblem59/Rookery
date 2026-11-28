import { esc } from "../util.js";
import * as li from "../platforms/lichess.js";
import * as cc from "../platforms/chesscom.js";
import { friendly, syncKey } from "../sync.js";
import { touch } from "../cloud.js";
import { toast, choiceDialog } from "../ui.js";
const PL = [["chesscom", "Chess.com", cc], ["lichess", "Lichess", li]];
export default function accountsPanel(el, { store, db }, { onChange = () => {} } = {}) {
  function draw() {
    const acc = store.get("accounts", {});
    el.innerHTML = PL.map(([k, n]) => `<div class="acct" data-k="${k}"><label for="u-${k}">${n} username</label>${acc[k]
      ? `<div class="row"><strong>${esc(acc[k])}</strong><span class="done">Connected</span><button data-a="dis">Disconnect</button></div>`
      : `<div class="row"><input id="u-${k}" autocomplete="off"><button class="primary" data-a="con">Connect</button></div>`}<p class="err" role="alert"></p></div>`).join("");
    el.querySelectorAll(".acct").forEach(row => {
      const k = row.dataset.k, [, n, mod] = PL.find(p => p[0] === k), err = row.querySelector(".err");
      row.querySelector("[data-a=con]")?.addEventListener("click", async e => {
        const b = e.target, v = row.querySelector("input").value.trim(); err.textContent = "";
        if (!v) { err.textContent = `Enter your ${n} username.`; return; }
        b.disabled = true; b.textContent = "Checking…";
        try {
          if (!await mod.exists(v)) throw new Error(`No ${n} user named “${v}”.`);
          store.set("accounts", { ...store.get("accounts", {}), [k]: v }); touch("prefs"); toast(`${n} connected.`, "ok"); draw(); onChange();
        } catch (x) { err.textContent = friendly(x, n); b.disabled = false; b.textContent = "Connect"; }
      });
      row.querySelector("[data-a=dis]")?.addEventListener("click", async () => {
        const c = await choiceDialog({ title: `Disconnect ${n}?`, body: "Do you also want to delete the games imported from it on this device?", choices: [{ label: "Cancel", v: null }, { label: "Disconnect, keep games", v: "keep", primary: true }, { label: "Disconnect and delete games", v: "delete", danger: true }] });
        if (!c) return; if (c === "delete") await db.removeSource(k); toast(`${n} disconnected.`, "ok");
        const a = store.get("accounts", {}); delete a[k]; store.set("accounts", a); touch("prefs"); store.remove(syncKey(k)); draw(); onChange();
      });
    });
  }
  draw();
}
