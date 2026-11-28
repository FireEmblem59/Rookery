// Minimal UCI wrapper around a Stockfish.js Web Worker. Scores are returned from White's point of view.
export class Engine {
  constructor(url) { this.url = url; this.w = null; this.cur = null; this.mpv = 1; this.chain = Promise.resolve(); }
  init() {
    return new Promise((res, rej) => {
      try { this.w = new Worker(this.url); } catch { return rej(new Error("Could not start the engine worker.")); }
      const t = setTimeout(() => rej(new Error("The engine took too long to start.")), 30000);
      this.w.onerror = () => { clearTimeout(t); rej(new Error(`Engine not found or failed to load at “${this.url}”.`)); };
      this.w.onmessage = e => { if (String(e.data).trim() === "uciok") { clearTimeout(t); this.w.onmessage = ev => this._msg(String(ev.data)); res(); } };
      this.w.postMessage("uci");
    });
  }
  _msg(m) {
    const c = this.cur; if (!c) return;
    if (m.startsWith("info")) {
      const d = / depth (\d+)/.exec(m), pv = / pv (.+)$/.exec(m), s = / score (cp|mate) (-?\d+)/.exec(m);
      if (!d || !pv || !s || / (lowerbound|upperbound)/.test(m)) return;
      const k = +(/ multipv (\d+)/.exec(m)?.[1] || 1), v = +s[2] * (c.black ? -1 : 1);
      c.lines[k] = { multipv: k, depth: +d[1], cp: s[1] === "cp" ? v : null, mate: s[1] === "mate" ? v : null, pv: pv[1].trim().split(/\s+/) };
    } else if (m.startsWith("bestmove")) { this.cur = null; c.done(Object.values(c.lines).sort((a, b) => a.multipv - b.multipv)); }
  }
  analyze(fen, { depth = 12, multipv = 1 } = {}) {
    const run = () => new Promise(done => {
      if (multipv !== this.mpv) { this.w.postMessage(`setoption name MultiPV value ${multipv}`); this.mpv = multipv; }
      this.cur = { lines: {}, done, black: fen.split(" ")[1] === "b" };
      this.w.postMessage("position fen " + fen); this.w.postMessage("go depth " + depth);
    });
    const p = this.chain.then(run); this.chain = p.catch(() => {}); return p;
  }
  stop() { this.w?.postMessage("stop"); }
}
