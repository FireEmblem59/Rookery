// fetch with retries: waits and retries on network errors, 429 (rate limit) and 5xx. Reports the wait so the UI can show it.
let onWait = () => {};
export const setWaitHandler = f => { onWait = f || (() => {}); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function fetchRetry(url, opts, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, opts); if (r.status !== 429 && r.status < 500) return r; last = r;
      if (i < tries - 1) { const s = Math.min(65, +r.headers.get("Retry-After") || (r.status === 429 ? 60 : 2 ** (i + 1))); onWait(s); await sleep(s * 1000); }
    } catch (e) { if (i === tries - 1) throw e; const s = 2 ** (i + 1); onWait(s); await sleep(s * 1000); }
  }
  return last;
}
