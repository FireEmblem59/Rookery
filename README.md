# Rookery – chess training platform (static site)
Plain HTML, CSS and JavaScript modules. No build step. Works on GitHub Pages.

## Set up
1. **Engine**: copy the Stockfish.js lite single-threaded files into `vendor/` and set `engineUrl` in `js/config.js` (see `vendor/README.md`).
2. **Accounts (Supabase)**: create a project, run `supabase/schema.sql` in the SQL editor, put the project URL and anon key in `js/config.js`.
   In Supabase → Authentication → URL configuration, add your site URL (for example `https://<user>.github.io/<repo>/`) as Site URL and redirect URL; enable Google if you want it.
   Synced automatically: usernames, puzzle rating and progress, preferences, repertoires. Games and analyses stay in the browser.
   Without Supabase config the app falls back to a local profile (single browser, no sync).
3. **Opening book**: a basic set is built in. *Opening trainer → Library → Download the full Lichess database* fetches 3,500+ openings (CC0).

4. **Piece images (optional)**: `npm run pieces` downloads the classic Wikipedia/Lichess "Cburnett" piece set into `assets/pieces/cburnett/` (crisp images, drawn from files instead of inline shapes). Without them the app uses its built-in vector pieces. Choose the style in Settings. Pieces by Colin M.L. Burnett, GPLv2+ (also GFDL/BSD). Chess.com's piece artwork is proprietary, so it is not used. Run `npm run build` afterwards so the offline cache lists the new files.

## Develop and test
`npm install` then `npm test` (Node 20+). Pure-logic tests always run; tests that need real chess rules run when `chess.js` is installed.
Serve the folder with any static server (for example `npx serve .`); ES modules do not load from `file://`.

## Deploy
Push to `main`: `.github/workflows/pages.yml` runs the tests and publishes to GitHub Pages (Settings → Pages → Source: GitHub Actions).
The service worker (`sw.js`) caches the app for offline use; app files are fetched network-first, so updates appear on the next load.

## Licences
Stockfish and Stockfish.js are GPL-3.0: if you publish their files you must comply with the GPL. Lichess opening data is CC0.
