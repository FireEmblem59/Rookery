// Used only when chess.js is not installed: tests that need real chess rules are skipped, pure-logic tests still run.
export class Chess { constructor() { throw new Error("chess.js is not installed (run npm install)"); } }
