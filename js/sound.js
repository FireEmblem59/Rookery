// Tiny synthesized sound effects (Web Audio, no files). Toggle in Settings.
import { store } from "./store.js";
let ctx = null; export const soundOn = () => store.get("sound", true);
export function play(kind) {
  if (!soundOn()) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); const t = ctx.currentTime;
    const tone = (f, d, type = "sine", g = .09, at = 0) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t + at); v.gain.exponentialRampToValueAtTime(.0001, t + at + d); o.connect(v).connect(ctx.destination); o.start(t + at); o.stop(t + at + d); };
    if (kind === "move") { tone(480, .06, "triangle", .12); tone(300, .05, "sine", .07, .02); } else if (kind === "bad") tone(150, .2, "sawtooth", .06);
    else if (kind === "success") { tone(660, .12); tone(880, .2, "sine", .09, .1); }
  } catch { /* audio unavailable: stay silent */ }
}
