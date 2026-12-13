// Many Worlds bookkeeping for one molecule (pure; no DOM). A branch is a record with a nonzero Born weight. The records of one
// molecule, in the order they are written:
//   four quarter-flight slices: "no collision" (weight e^(−n̄/4)) or "a collision whose kick fell in bin b" (weight (1 − e^(−n̄/4))/B
//   each; collision times are uniform, so each quarter holds n̄/4 of them; two collisions in one quarter are one record here);
//   G2: passed (weight T, the molecule's own transmission) or stopped (1 − T); a stopped molecule writes nothing more;
//   the screen: one of `bins` bins, with the probabilities of that branch's fringe pattern: the no-gas pattern shifted by the
//   branch's kicks, Δx = Σ (q/k) L g(s) (a kick tilts the wave; it does not blur it).
// The amount of branching is the Shannon entropy H = −Σ w log₂ w of the weights (conditional entropies add along the records),
// and 2^H is the effective number of branches. Independent molecules add their entropies. Probabilities are the weights, never
// the number of branches.
import { binProbabilities } from './engine.js?v=2.10.0';
import { kickBins, KICK_BINS } from './story.js?v=2.10.0';

export const SLICES = 4;
const h = ws => ws.reduce((a, w) => (w > 0 ? a - w * Math.log2(w) : a), 0);

/** The shifted no-gas fringe pattern's probabilities over `bins` bins of the counted window. */
export function screenProbs(S, pred, shift, bins) {
  const c = pred.cvacBlur.map(([re, im], n) => { const a = -2 * Math.PI * n * shift / S.d, cs = Math.cos(a), sn = Math.sin(a); return [re * cs - im * sn, re * sn + im * cs]; });
  return binProbabilities(S, pred, null, c, bins);
}

/**
 * The record structure of one molecule. nbar: kicks per molecule; T: G2 transmission (the followed molecule's own, else the beam's).
 * Returns { slices: [{ s0, s1, weights: [none, bin 0 … B−1], H }], g2: { weights: [pass, stop], H }, screen: { bins, H0 }, H, Heff }.
 */
export function branchingModel(S, pred, nbar, { T = pred.transmission_G2, bins = 16, B = KICK_BINS } = {}) {
  const lam = nbar / SLICES, none = Math.exp(-lam), KB = kickBins(S.ell, B);
  const slices = Array.from({ length: SLICES }, (_, i) => { const w = [none, ...KB.weight.map(x => (1 - none) * x)]; return { s0: i / SLICES, s1: (i + 1) / SLICES, weights: w, H: h(w) }; });
  const g2 = { weights: [T, 1 - T] }; g2.H = h(g2.weights);
  const p0 = screenProbs(S, pred, 0, bins), H0 = h(Array.from(p0)), shiftPerKick = S.L * 1e6 / S.k;
  const cache = new Map(), screenFor = shift => { const key = shift.toFixed(9); if (!cache.has(key)) cache.set(key, screenProbs(S, pred, shift, bins)); return cache.get(key); };
  // H by enumeration of every leaf (each branch's screen ring is its own shifted pattern; a kick in quarter j shifts by
  // q L g/k with g at the quarter's middle, as the sunburst draws it)
  const G_MID = [0.25, 0.75, 0.75, 0.25], dx = (j, i) => (i ? KB.mean[i - 1] * shiftPerKick * G_MID[j] : 0);
  let H = 0; const leaf = w => { if (w > 0) H -= w * Math.log2(w); };
  const W = j => slices[j].weights;
  for (let a = 0; a < 6; a++) for (let b2 = 0; b2 < 6; b2++) {
    const wab = W(0)[a] * W(1)[b2]; leaf(wab * (1 - T));
    for (let c = 0; c < 6; c++) for (let d = 0; d < 6; d++) {
      const w4 = wab * T * W(2)[c] * W(3)[d], p = screenFor(dx(0, a) + dx(1, b2) + dx(2, c) + dx(3, d));
      for (let k = 0; k < bins; k++) leaf(w4 * p[k]);
    }
  }
  // H split by the chain rule into the gas records (decoherence) and the rest (G2 and the screen, which branch with no gas too):
  // the first two quarters are always written, the last two only on the G2-passed branch (weight T).
  const Hgas = slices[0].H + slices[1].H + T * (slices[2].H + slices[3].H);
  return { slices, g2, screen: { bins, H0, p0 }, H, Hgas, Hrest: H - Hgas, Heff: 2 ** H, kickBins: KB, nbar, shiftPerKick, screenFor };
}

/**
 * The followed molecule's record path and the entropy written so far, at flight fraction s.
 * collisions: [{ s, bin, shift }] (story.js); alive: passed G2; hitBin: its screen bin (or null before the screen).
 * Returns { path: [outcome index per ring], rings: number of rings written, HsoFar, weight (Born weight of the followed branch) }.
 */
export function followedPath(model, collisions, s, alive, hitBin = null) {
  const path = [], ringH = []; let weight = 1;
  const add = (i, ws, H) => { path.push(i); weight *= ws[i]; ringH.push(H); };
  for (let k = 0; k < SLICES; k++) {
    const sl = model.slices[k], inSlice = collisions.filter(c => c.s >= sl.s0 && c.s < sl.s1 && c.s <= s);
    if (k >= 2 && !alive) break;
    if (k === 2) { if (s < 0.5) break; add(alive ? 0 : 1, model.g2.weights, model.g2.H); if (!alive) break; }
    const done = s >= sl.s1 || inSlice.length > 0;   // a collision writes the record at once; a quiet quarter, at its end
    if (!done) break;
    add(inSlice.length ? 1 + inSlice.at(-1).bin : 0, sl.weights, sl.H);
  }
  if (alive && hitBin !== null && s >= 1) { const shift = collisions.reduce((a, c) => a + c.shift, 0); add(hitBin, model.screenFor ? model.screenFor(shift) : model.screen.p0, model.screen.H0); }
  return { path, rings: path.length, Hring: ringH, HsoFar: ringH.reduce((a, b) => a + b, 0), weight };
}
