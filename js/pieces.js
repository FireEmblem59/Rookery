// Original vector piece set (simple Staunton-style silhouettes): crisp at any size and identical on every OS. No external assets.
const P = {
  p: '<circle cx="50" cy="30" r="13"/><path d="M30 80c0-18 8-26 16-30h8c8 4 16 12 16 30z"/><rect x="24" y="80" width="52" height="9" rx="3"/>',
  r: '<path d="M28 22h10v7h8v-7h8v7h8v-7h10v20H28z"/><path d="M33 42h34l3 38H30z"/><rect x="24" y="80" width="52" height="9" rx="3"/>',
  n: '<path d="M30 80C30 62 40 56 46 46c-8 2-12 6-18 8l-6-8c8-10 12-20 24-26l6-8 4 10c16 4 24 22 18 42v16z"/><circle cx="50" cy="30" r="3" style="fill:var(--d);stroke:none"/><rect x="24" y="80" width="52" height="9" rx="3"/>',
  b: '<path d="M50 11c15 12 19 28 8 42l5 27H37l5-27C31 39 35 23 50 11z"/><path d="M44 36h12M50 30v12" style="stroke:var(--d)"/><rect x="24" y="80" width="52" height="9" rx="3"/>',
  q: '<path d="M28 80L22 36l16 20-2-30 14 28 14-28-2 30 16-20-6 44z"/><circle cx="22" cy="32" r="4.5"/><circle cx="36" cy="22" r="4.5"/><circle cx="50" cy="18" r="4.5"/><circle cx="64" cy="22" r="4.5"/><circle cx="78" cy="32" r="4.5"/><rect x="24" y="80" width="52" height="9" rx="3"/>',
  k: '<path d="M32 80c-2-20 6-30 14-36h8c8 6 16 16 14 36z"/><path d="M46 10h8v10h10v8H54v14h-8V28H36v-8h10z"/><rect x="24" y="80" width="52" height="9" rx="3"/>'
};
export const PIECES_SPRITE = `<svg id="pieces-sprite" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(P).map(([k, v]) => `<symbol id="p-${k}" viewBox="0 0 100 100">${v}</symbol>`).join("")}</defs></svg>`;
