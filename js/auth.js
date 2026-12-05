import { config } from "./config.js";
import { store } from "./store.js";

let sb = null, user = null;
const subs = new Set();
const emit = () => subs.forEach(f => f(user));
const fromCloud = u => u ? { id: u.id, email: u.email, name: u.user_metadata?.name || u.email, mode: "cloud", onboarded: Boolean(u.user_metadata?.onboarded) } : null;

export const cloudConfigured = () => Boolean(config.supabaseUrl && config.supabaseAnonKey);
export const cloudActive = () => Boolean(sb);
export const getUser = () => user;
export const getClient = () => sb;
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };

export async function init() {
  if (cloudConfigured()) {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
      sb = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
      const { data } = await sb.auth.getSession();
      user = fromCloud(data.session?.user);
      sb.auth.onAuthStateChange((_e, s) => { user = fromCloud(s?.user) || store.get("localUser", null); emit(); });
    } catch (e) { console.warn("Cloud accounts unavailable, using local mode:", e); sb = null; }
  }
  user = user || store.get("localUser", null);
}
const need = () => { if (!sb) throw new Error("Cloud accounts are not configured."); };
const check = ({ error }) => { if (error) throw new Error(error.message); };

export async function signUp(email, password, name) {
  need(); const r = await sb.auth.signUp({ email, password, options: { data: { name } } }); check(r);
  return r.data.session ? "ok" : "confirm";
}
export async function signIn(email, password) { need(); check(await sb.auth.signInWithPassword({ email, password })); }
export async function signInGoogle() {
  need(); check(await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } }));
}
export function useLocal(name) {
  user = { id: "local", name: name.trim() || "Player", mode: "local" };
  store.set("localUser", user); emit();
}
export async function signOut() {
  if (sb) await sb.auth.signOut();
  store.remove("localUser"); user = null; emit();
}

export const isOnboarded = u => Boolean(u.onboarded || store.get("onboarded:" + u.id, false));
export async function updateName(name) {
  name = name.trim() || user.name;
  if (user.mode === "cloud") check(await sb.auth.updateUser({ data: { name } }));
  user = { ...user, name };
  if (user.mode === "local") store.set("localUser", user);
}
export async function finishOnboarding() {
  store.set("onboarded:" + user.id, true);
  if (user.mode === "cloud") { try { await sb.auth.updateUser({ data: { onboarded: true } }); } catch {} }
  user = { ...user, onboarded: true };
  if (user.mode === "local") store.set("localUser", user);
  emit();
}
// Passwordless: an email link signs in (and, when `create` is true, creates the account). No password is ever stored or asked.
export async function sendLink(email, create, name) {
  need(); const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: create, emailRedirectTo: location.origin + location.pathname, data: name ? { name } : undefined } });
  if (error) throw new Error(/signups not allowed/i.test(error.message) ? "NO_ACCOUNT" : error.message);
}
