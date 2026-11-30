// Optional cloud accounts. Leave empty to run in local-only mode.
// The anon key is designed to be public; protect data with Supabase Row Level Security, never ship a service-role key.
export const config = {
  supabaseUrl: "https://jtcvffkycwopiacmwlpx.supabase.co",
  supabaseAnonKey: "sb_publishable_WmXGXQlhx-fwq58ibYsUlw_EFEHzo1R",
  // Self-hosted Stockfish.js (lite, single-threaded). See vendor/README.md. Must match the .js file you copied.
  // Piece images (classic Wikipedia/Lichess "cburnett" set): run `npm run pieces`. "svg" by default; set "png" if you put PNG files in assets/pieces/cburnett/.
  pieceExt: "svg",
  engineUrl: "vendor/stockfish-19-lite-single.js",
};
