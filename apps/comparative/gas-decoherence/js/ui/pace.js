// The story's pace (display only; the Physics page says so): how fast the molecule in view and the gas run on the stage, as a factor
// on the story clock (G1 to the screen in STORY_SECONDS at 1×). The first molecule of a run goes slowly, with slow motion near G1, at
// G2, before the screen and at its collisions. The ones after it go 2.4× faster, slowed only at G2 and at their collisions, and never
// faster than keeps the particle within maxPx of sideways motion per frame (so nothing jumps).
export const PACE = Object.freeze({
  first: { base: 1, dips: [[0, 0.06, 0.5], [0.5, 0.035, 0.6], [1, 0.08, 0.45]] },
  later: { base: 2.4, dips: [[0.5, 0.035, 0.6]] },
  kick: [0.07, 0.18],   // half-width in s and depth of the slow motion at a collision
});
/** s: the plane of the molecule; kicks: its collision planes; first: the run's first molecule; track(s): its drawn sideways place (µm). */
export function storyPace(s, kicks, first, { track = null, pxPerUm = 0, storySeconds = 9, fps = 60, maxPx = 1.5 } = {}) {
  const P = first ? PACE.first : PACE.later; let k = P.base;
  const dip = (c, half, depth) => { const d = Math.abs(s - c) / half; if (d < 1) k = Math.min(k, depth + (P.base - depth) * d * d); };
  for (const [c, h, d] of P.dips) dip(c, h, d);
  for (const c of kicks) dip(c, ...PACE.kick);
  if (!first && track && pxPerUm > 0 && s >= 0 && s < 1) {   // the sideways speed of the particle over the next step at this pace
    const ds = k / (fps * storySeconds), px = Math.abs(track(Math.min(1, s + ds)) - track(s)) * pxPerUm;
    if (px > maxPx) k *= maxPx / px;
  }
  return k;
}
