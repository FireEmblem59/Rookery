// "Sign in with Lichess" (OAuth2 + PKCE, no permissions requested): gives the opening explorer the token Lichess now requires. The token stays in this browser.
import { store } from "./store.js";
const CLIENT = "rookery-chess-trainer", redirectUri = () => location.origin + location.pathname;
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function startLogin() {
  const v = b64(crypto.getRandomValues(new Uint8Array(48))), state = b64(crypto.getRandomValues(new Uint8Array(16))), ch = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  sessionStorage.setItem("lichessPkce", JSON.stringify({ v, state }));
  location.href = "https://lichess.org/oauth?" + new URLSearchParams({ response_type: "code", client_id: CLIENT, redirect_uri: redirectUri(), code_challenge_method: "S256", code_challenge: ch, state });
}
// Call once at startup: finishes the sign-in when Lichess sends the user back with ?code=...
export async function handleRedirect() {
  const raw = sessionStorage.getItem("lichessPkce"), p = new URLSearchParams(location.search), code = p.get("code"), state = p.get("state"); if (!raw || !code || !state) return null;
  sessionStorage.removeItem("lichessPkce"); history.replaceState(null, "", location.pathname + "#/settings");
  let saved = null; try { saved = JSON.parse(raw); } catch { /* ignore */ } if (!saved || saved.state !== state) return { error: "The Lichess sign-in response did not match. Please try again." };
  const r = await fetch("https://lichess.org/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: saved.v, redirect_uri: redirectUri(), client_id: CLIENT }) });
  if (!r.ok) return { error: `Lichess refused the sign-in (HTTP ${r.status}). You can paste a token in Settings instead.` };
  const j = await r.json(); store.set("lichessToken", j.access_token); return { ok: true };
}
