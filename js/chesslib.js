// chess.js v1 (rules, PGN parsing, legal moves) from a pinned CDN build. Tests override the source via globalThis.__CHESS_JS__.
const src = globalThis.__CHESS_JS__ || "https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm";
export const { Chess } = await import(src);
