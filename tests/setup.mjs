// Must stay synchronous (no top-level await): other modules read the global while they load.
import { createRequire } from "node:module";
let ok = false;
try { import.meta.resolve("chess.js"); ok = true; } catch { try { createRequire(import.meta.url).resolve("chess.js"); ok = true; } catch {} }
globalThis.__CHESS_JS__ = ok ? "chess.js" : new URL("./stub-chess.mjs", import.meta.url).href;
export const HAS_CHESS = ok;
