// Bell Experiment: model of the published app, with no DOM and no three.js, so that it can be
// imported from node for the tests.
//
// Two spin-1/2 particles in the singlet state leave a source at z = 0. A flies towards -z,
// B towards +z. Each meets a Stern-Gerlach magnet whose axis n(phi) lies in the x-y plane,
// then a screen at distance detDist. The detector that is closer to the source fires first.
//
// This file is a port of the model in the published React bundle (bell.jsx, March 2026).
// Nothing in the physics was changed in the port; tests/engine.test.mjs checks the numbers
// against values recorded from the published bundle.

export const SIG = 0.40;        // transverse width of the packet (scene units)
export const KICK = 1.6;        // transverse separation of each branch at the screen
export const STEPS = 120;       // points per trajectory
export const PERIOD = 260;      // animation ticks per pair
export const Z_DET = 7.0;       // default distance of detector A
export const Z_DET_FAR = 14.0;  // default distance of detector B
export const MAG_OFFSET = 3.0;  // the magnet sits this far in front of its screen
export const DIST_MIN = 2.0;
export const DIST_MAX = 20.0;

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Unit vector of the measurement axis. phi = 0 is +y, phi = 90 is +x.
export function nHat(phiDeg) {
  const p = phiDeg * Math.PI / 180;
  return { x: Math.sin(p), y: Math.cos(p) };
}

// Joint probabilities for the singlet state measured along n(phiA) and n(phiB).
// pp = P(A up, B up), pm = P(A up, B down), and so on.
export function singletProbs(phiA, phiB) {
  const delta = (phiA - phiB) * Math.PI / 180;
  const pp = 0.5 * Math.sin(delta / 2) ** 2;
  const pm = 0.5 * Math.cos(delta / 2) ** 2;
  return { pp, pm, mp: pm, mm: pp };
}

// Quantum correlation C = <(sigma_A . n_A)(sigma_B . n_B)> = -cos(phiA - phiB).
export function correlationQM(phiA, phiB) {
  return -Math.cos((phiA - phiB) * Math.PI / 180);
}

// Correlation of a record of counts {pp, pm, mp, mm}; null when the record is empty.
export function correlationObserved(counts) {
  const n = counts.pp + counts.pm + counts.mp + counts.mm;
  return n ? (counts.pp + counts.mm - counts.pm - counts.mp) / n : null;
}

// Which detector fires first: the closer one (A on a tie).
export function firstSide(detDistA, detDistB) {
  return detDistA <= detDistB ? 'A' : 'B';
}

// Path of one particle, as STEPS + 1 points {x, y, z}.
//   x0            initial position along the measurement axis
//   side          -1 for A (flies to -z), +1 for B
//   collapseStep  only for the particle measured second: the step at which the other detector
//                 fires. From that step on the particle follows the branch `forcedIsUp`.
// During the first half of the flight the particle moves straight. In the second half the
// two branches separate linearly, and the particle moves along the axis with velocity
// (rho_up - rho_down) / (rho_up + rho_down) times the branch velocity.
export function integrateGuidance(x0, phiDeg, side, detDist, collapseStep, forcedIsUp) {
  const nn = nHat(phiDeg);
  const pts = [];
  let tx = x0 * nn.x, ty = x0 * nn.y;
  const hasCollapse = collapseStep !== undefined;
  for (let i = 0; i <= STEPS; i++) {
    const frac = i / STEPS;
    pts.push({ x: tx, y: ty, z: side * lerp(0, detDist, frac) });
    if (frac >= 0.5 && i < STEPS) {
      const post = (frac - 0.5) / 0.5;
      const sep = post * KICK;
      const sig = SIG * (1 + post * 0.5);
      let vn;
      if (hasCollapse && i >= collapseStep) {
        vn = (forcedIsUp ? 1 : -1) * KICK / STEPS;
      } else {
        const rUp2 = ((tx - nn.x * sep) ** 2 + (ty - nn.y * sep) ** 2) / sig ** 2;
        const rDn2 = ((tx + nn.x * sep) ** 2 + (ty + nn.y * sep) ** 2) / sig ** 2;
        const rhoUp = 0.5 * Math.exp(-rUp2);
        const rhoDn = 0.5 * Math.exp(-rDn2);
        vn = (rhoUp - rhoDn) / (rhoUp + rhoDn + 1e-12) * KICK / STEPS;
      }
      tx += nn.x * vn;
      ty += nn.y * vn;
    }
  }
  const last = pts[STEPS];
  const along = last.x * nn.x + last.y * nn.y;
  return { pts, isUp: hasCollapse ? forcedIsUp : along > 0 };
}

// One pair. Draws, in this order: the first particle's start, the second particle's start,
// the second particle's outcome. The first outcome follows from the first particle's start.
// The second outcome is drawn with the conditional probability given the first:
//   P(second up | first up) = sin^2(delta/2),  P(second up | first down) = cos^2(delta/2).
export function sampleRun({ phiA, phiB, detDistA = Z_DET, detDistB = Z_DET_FAR, random = Math.random }) {
  const first = firstSide(detDistA, detDistB);
  const firstIsA = first === 'A';
  const distFirst = firstIsA ? detDistA : detDistB;
  const distSecond = firstIsA ? detDistB : detDistA;
  const collapseStep = Math.round(STEPS * clamp(distFirst / distSecond, 0.05, 0.95));

  const x0First = (random() - 0.5) * SIG * 2;
  const resFirst = integrateGuidance(x0First, firstIsA ? phiA : phiB, firstIsA ? -1 : 1, distFirst);

  const x0Second = (random() - 0.5) * SIG * 2;
  const { pp, pm } = singletProbs(phiA, phiB);
  const probSecondUp = resFirst.isUp ? 2 * pp : 2 * pm;
  const isUpSecond = random() < probSecondUp;
  const resSecond = integrateGuidance(x0Second, firstIsA ? phiB : phiA, firstIsA ? 1 : -1, distSecond, collapseStep, isUpSecond);

  const A = firstIsA ? resFirst : resSecond;
  const B = firstIsA ? resSecond : resFirst;
  return {
    first, collapseStep,
    A: { pts: A.pts, isUp: A.isUp },
    B: { pts: B.pts, isUp: B.isUp },
    key: (A.isUp ? 'p' : 'm') + (B.isUp ? 'p' : 'm'),
  };
}

// Conditional weights of the two branches of the particle measured second, once the first
// detector has given `firstOutcome` (+1 or -1).
export function conditionalWeights(phiA, phiB, firstOutcome) {
  const d = (phiA - phiB) * Math.PI / 180;
  const up = firstOutcome === 1 ? Math.sin(d / 2) ** 2 : Math.cos(d / 2) ** 2;
  return { up, down: 1 - up };
}

// Small seeded generator for the tests (mulberry32).
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
