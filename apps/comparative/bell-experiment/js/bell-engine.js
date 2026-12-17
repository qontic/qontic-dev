// Bell Experiment: the model. No DOM and no three.js, so that it can be imported from node.
//
// Two spin-1/2 particles in the singlet state leave a source at z = 0 with the same speed.
// A flies towards -z, B towards +z. Each meets a Stern-Gerlach magnet whose axis n(phi) lies
// in the plane across the beam, and then a screen at distance `dist`. The magnet sits
// MAG_OFFSET in front of its screen.
//
// Lengths are in scene units. Both particles have flown the same distance z at any moment,
// so z is used as the time, and BETA = hbar/(m v) plays the part of hbar/m for this time.
//
// Positions. r_A and r_B are the positions of the two particles across the beam (x, y). The
// pair comes from one decay point: the midpoint R = (r_A + r_B)/2 is spread over SIG, and the
// separation rho = r_A - r_B starts at S_REL, much smaller. The particles leave back to back,
// with opposite sideways momenta, so the separation grows as they fly: each beam is a narrow
// cone from the decay point.
//
// The wave of the pair:
//     Psi = sum over a, b of  c_ab  Phi_ab(r_A, r_B, z) |a>|b>
// |c_ab|^2 are the singlet probabilities (singletProbs). For each transverse component
// (x and y separately), Phi_ab is a Gaussian in (x_A, x_B):
//     Phi_ab ~ exp(-1/2 w^T M(z) w + i K_ab . r),   w = r - D_ab(z)
// The magnet gives the up and down parts opposite momenta along its axis (an impulsive kick),
// after which the branch centres D_ab = (a c_A n_A, b c_B n_B) move apart at KAPPA per unit z.
// Free flight changes only M: A = M^-1 grows as A(z) = A(0) + i BETA diag(z_A, z_B), where
// z_A, z_B are the distances flown while each particle is free. At its screen a particle
// stops: from then on its own entry no longer grows (only the other particle's Hamiltonian
// acts). These formulas are exact for this model; the Python reference checks them against
// a numerical (FFT) solution of the Schroedinger equation.
//
// Pilot-wave guidance. The spin states |a>|b> are orthogonal, so the density and the current
// have no cross terms:
//     rho  = sum |c_ab|^2 |Phi_ab|^2
//     v_A  = sum |c_ab|^2 |Phi_ab|^2 w_ab,A  /  rho      (and the same for B)
// where w_ab,A = BETA Im(grad_A Phi_ab / Phi_ab) is the velocity field of one branch. v_A
// depends on r_B: that is the non-locality. This is the usual guidance law without the spin
// term, as in Bell's and Norsen's treatments.

export const SIG = 0.12;        // width of the decay point (the midpoint of the pair) across the beam;
                                // narrow enough that each beam passes through its magnet's gap
export const S_REL = 0.02;      // width of the separation of the two particles at the source
export const BETA = 1.6e-4;     // hbar / (m v) in scene units: sets how fast the separation grows
export const KICK = 1.6;        // distance of each branch centre from the axis at the screen
export const MAG_OFFSET = 3.0;  // the magnet sits this far in front of its screen
export const KAPPA = KICK / MAG_OFFSET; // sideways speed of a branch centre, per unit z
export const STEPS = 240;       // points per drawn path
export const PERIOD = 260;      // animation ticks per pair
export const Z_DET = 7.0;       // default distance of screen A
export const Z_DET_FAR = 14.0;  // default distance of screen B
export const DIST_MIN = 4.0;    // the magnet must be on the screen's side of the source
export const DIST_MAX = 20.0;
export const GRID_DZ = 0.01;    // step of the integration and of the stored positions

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

// Statistical error (one standard deviation) of a counted correlation c from n pairs.
export function correlationError(c, n) {
  return n > 0 ? Math.sqrt(Math.max(0, 1 - c * c) / n) : null;
}

// CHSH quantity from counted settings. `list` holds { phiA, phiB, n, c } for each pair of
// angles with counts. Looks for two angles of A (a, a2) and two of B (b, b2) for which all
// four combinations have at least `minPairs` pairs, and returns
//   S = | c(a,b) + c(a,b2) + c(a2,b) + c(a2,b2) - 2 c(one of the four) |
// with the minus sign on the combination that makes S largest (each choice obeys S <= 2 for
// local accounts), its statistical error, and the quantum value for the same angles and sign.
// When several sets qualify, the one with the most pairs in its poorest setting is used.
export function chshFromRecords(list, minPairs = 10) {
  const ok = list.filter((r) => r.n >= minPairs);
  const find = (a, b) => ok.find((r) => r.phiA === a && r.phiB === b);
  const as = [...new Set(ok.map((r) => r.phiA))], bs = [...new Set(ok.map((r) => r.phiB))];
  // two angles 180° apart are the same axis with the signs swapped: such a set is no Bell test
  const sameAxis = (x, y) => ((x - y) % 180 + 180) % 180 === 0;
  let best = null;
  for (let i = 0; i < as.length; i++) for (let j = i + 1; j < as.length; j++) {
    if (sameAxis(as[i], as[j])) continue;
    for (let k = 0; k < bs.length; k++) for (let l = k + 1; l < bs.length; l++) {
      if (sameAxis(bs[k], bs[l])) continue;
      const four = [find(as[i], bs[k]), find(as[i], bs[l]), find(as[j], bs[k]), find(as[j], bs[l])];
      if (four.some((r) => !r)) continue;
      const sum = four.reduce((t, r) => t + r.c, 0);
      let S = -1, minus = 0;
      four.forEach((r, m) => { const v = Math.abs(sum - 2 * r.c); if (v > S) { S = v; minus = m; } });
      const qm = four.map((r) => correlationQM(r.phiA, r.phiB));
      const err = Math.sqrt(four.reduce((t, r) => t + Math.max(0, 1 - r.c * r.c) / r.n, 0));
      const poorest = Math.min(...four.map((r) => r.n));
      const cand = { a: as[i], a2: as[j], b: bs[k], b2: bs[l], S, err, minus, poorest, quantum: Math.abs(qm.reduce((t, v) => t + v, 0) - 2 * qm[minus]) };
      if (!best || cand.poorest > best.poorest || (cand.poorest === best.poorest && cand.quantum > best.quantum + 1e-9)) best = cand;
    }
  }
  return best;
}

// Which screen fires first: the closer one (A on a tie). The magnets are met in the same order.
export function firstSide(detDistA, detDistB) {
  return detDistA <= detDistB ? 'A' : 'B';
}

// Parameters of the position wave; the tests may pass others.
export const PARAMS = Object.freeze({ sig: SIG, sRel: S_REL, beta: BETA, kappa: KAPPA });

// M(z) for flights zA, zB while free. Returns its real part P and imaginary part I
// (symmetric 2x2: aa, ab, bb), the same for the x and the y component.
export function pairMatrices(zA, zB, p = PARAMS) {
  const a0 = 2 * p.sig * p.sig + 0.5 * p.sRel * p.sRel, b0 = 2 * p.sig * p.sig - 0.5 * p.sRel * p.sRel;
  // A = [[a0 + i beta zA, b0], [b0, a0 + i beta zB]]; M = A^-1 = adj(A) / det(A)
  const ar = a0, ai = p.beta * zA, br = a0, bi = p.beta * zB;
  const dr = ar * br - ai * bi - b0 * b0, di = ar * bi + ai * br;
  const dd = dr * dr + di * di;
  const div = (xr, xi) => [(xr * dr + xi * di) / dd, (xi * dr - xr * di) / dd];
  const [Paa, Iaa] = div(br, bi), [Pbb, Ibb] = div(ar, ai), [Pab, Iab] = div(-b0, 0);
  return { Paa, Pab, Pbb, Iaa, Iab, Ibb };
}

// State of the pair when it has flown z. `zFlag` decides on which side of a magnet or screen
// we are (pass the middle of an integration step, so that a step that ends exactly on the
// magnet is still "before" it). For each side:
//   c     distance of the branch centres from the axis
//   sig   width of each branch in the density of that particle alone (its marginal)
//   prec  1 / (2 sig^2)
//   kick  sideways speed of the branch centres (0 before the magnet and after the screen)
//   live  the particle is still flying
export function pairState(z, distA, distB, zFlag = z, p = PARAMS) {
  const zA = Math.min(z, distA), zB = Math.min(z, distB);
  const m = pairMatrices(zA, zB, p);
  const side = (ze, dist) => {
    const zm = dist - MAG_OFFSET, live = zFlag < dist;
    return { c: p.kappa * Math.max(0, ze - zm), kick: live && zFlag >= zm ? p.kappa : 0, live };
  };
  const A = side(zA, distA), B = side(zB, distB);
  A.prec = m.Paa - m.Pab * m.Pab / m.Pbb; B.prec = m.Pbb - m.Pab * m.Pab / m.Paa;
  A.sig = Math.sqrt(0.5 / A.prec); B.sig = Math.sqrt(0.5 / B.prec);
  return { A, B, m };
}

// Widths of the midpoint and of the separation after a free flight z of both particles,
// from the spreading of a Gaussian of mass 2m and of mass m/2, and the width of one particle.
export function freeWidths(z, p = PARAMS) {
  const sigR = Math.sqrt(p.sig ** 2 + (p.beta / 2 * z / (2 * p.sig)) ** 2);
  const sRel = Math.sqrt(p.sRel ** 2 + (2 * p.beta * z / (2 * p.sRel)) ** 2);
  return { sigR, sRel, sigOne: Math.sqrt(sigR * sigR + sRel * sRel / 4) };
}

const KEYS = [[1, 1, 'pp'], [1, -1, 'pm'], [-1, 1, 'mp'], [-1, -1, 'mm']];

// Exponent of |Phi_ab|^2 at s = [xA, yA, xB, yB], with the offsets from the branch centres.
function branchTerm(s, a, b, A, B, m, nA, nB) {
  const wAx = s[0] - a * A.c * nA.x, wAy = s[1] - a * A.c * nA.y;
  const wBx = s[2] - b * B.c * nB.x, wBy = s[3] - b * B.c * nB.y;
  const q = m.Paa * (wAx * wAx + wAy * wAy) + 2 * m.Pab * (wAx * wBx + wAy * wBy) + m.Pbb * (wBx * wBx + wBy * wBy);
  return { q, wAx, wAy, wBx, wBy };
}

// Velocities of the two particles at s = [xA, yA, xB, yB]. Returns [vxA, vyA, vxB, vyB].
export function velocities(s, z, W, nA, nB, distA, distB, zFlag = z, p = PARAMS) {
  const { A, B, m } = pairState(z, distA, distB, zFlag, p);
  const terms = KEYS.map(([a, b, k]) => ({ a, b, k, ...branchTerm(s, a, b, A, B, m, nA, nB) }));
  const qMin = Math.min(...terms.map((t) => t.q));
  let rho = 0; const v = [0, 0, 0, 0];
  for (const t of terms) {
    const g = W[t.k] * Math.exp(-(t.q - qMin));
    if (!(g > 0)) continue;
    rho += g;
    if (A.live) {
      v[0] += g * (-p.beta * (m.Iaa * t.wAx + m.Iab * t.wBx) + t.a * A.kick * nA.x);
      v[1] += g * (-p.beta * (m.Iaa * t.wAy + m.Iab * t.wBy) + t.a * A.kick * nA.y);
    }
    if (B.live) {
      v[2] += g * (-p.beta * (m.Iab * t.wAx + m.Ibb * t.wBx) + t.b * B.kick * nB.x);
      v[3] += g * (-p.beta * (m.Iab * t.wAy + m.Ibb * t.wBy) + t.b * B.kick * nB.y);
    }
  }
  return rho > 0 ? v.map((x) => x / rho) : [0, 0, 0, 0];
}

// Density of the pair at s = [xA, yA, xB, yB], normalised over the four coordinates.
export function jointDensity(s, z, W, nA, nB, distA, distB, p = PARAMS) {
  const { A, B, m } = pairState(z, distA, distB, z, p);
  const det = m.Paa * m.Pbb - m.Pab * m.Pab;
  let rho = 0;
  for (const [a, b, k] of KEYS) rho += W[k] * Math.exp(-branchTerm(s, a, b, A, B, m, nA, nB).q);
  return rho * det / (Math.PI * Math.PI);
}

// What each side looks like given where the OTHER particle is (the conditional wave function
// of pilot-wave theory): the weights of its up and down branches, normalised to sum 1, and
// for each particle how far it is inside one of its own branches (-1 = down, +1 = up, 0 =
// undecided). Given A at r_A, the weight of B's branch b is the sum over a of |c_ab|^2 times
// the density of A's branch a at r_A: integrating |Phi_ab|^2 over r_B gives the same for
// both b.
export function conditionalState(s, z, W, nA, nB, distA, distB) {
  const { A, B } = pairState(z, distA, distB);
  const dens = (x, y, n, c, prec) => [
    Math.exp(-prec * ((x - c * n.x) ** 2 + (y - c * n.y) ** 2)),
    Math.exp(-prec * ((x + c * n.x) ** 2 + (y + c * n.y) ** 2)),
  ];
  const [aU, aD] = dens(s[0], s[1], nA, A.c, A.prec), [bU, bD] = dens(s[2], s[3], nB, B.c, B.prec);
  const wAu = W.pp * bU + W.pm * bD, wAd = W.mp * bU + W.mm * bD;
  const wBu = W.pp * aU + W.mp * aD, wBd = W.pm * aU + W.mm * aD;
  const nAs = wAu + wAd || 1, nBs = wBu + wBd || 1;
  return {
    A: { up: wAu / nAs, down: wAd / nAs, inBranch: (aU - aD) / (aU + aD || 1) },
    B: { up: wBu / nBs, down: wBd / nBs, inBranch: (bU - bD) / (bU + bD || 1) },
  };
}

// One Runge-Kutta step from z0 to z1. No magnet or screen may lie strictly inside the step.
function rk4(s, z0, z1, W, nA, nB, dA, dB) {
  const h = z1 - z0, zf = 0.5 * (z0 + z1);
  const add = (x, k, f) => x.map((xi, i) => xi + f * k[i]);
  const k1 = velocities(s, z0, W, nA, nB, dA, dB, zf);
  const k2 = velocities(add(s, k1, h / 2), zf, W, nA, nB, dA, dB, zf);
  const k3 = velocities(add(s, k2, h / 2), zf, W, nA, nB, dA, dB, zf);
  const k4 = velocities(add(s, k3, h), z1, W, nA, nB, dA, dB, zf);
  return s.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

// Paths of the two particles from the source to the farther screen, for the starting
// positions start = { xA, yA, xB, yB }. Returns the positions on a grid of step dz.
export function integratePair({ start, phiA, phiB, detDistA = Z_DET, detDistB = Z_DET_FAR, dz = GRID_DZ }) {
  const W = singletProbs(phiA, phiB), nA = nHat(phiA), nB = nHat(phiB);
  const zEnd = Math.max(detDistA, detDistB);
  const n = Math.ceil(zEnd / dz - 1e-9);
  const out = [0, 1, 2, 3].map(() => new Float64Array(n + 1));
  const breaks = [detDistA - MAG_OFFSET, detDistB - MAG_OFFSET, detDistA, detDistB];
  let s = [start.xA, start.yA, start.xB, start.yB];
  s.forEach((x, k) => { out[k][0] = x; });
  for (let i = 0; i < n; i++) {
    const z0 = i * dz, z1 = Math.min((i + 1) * dz, zEnd);
    // split the step at a magnet or a screen
    const cuts = breaks.filter((q) => q > z0 + 1e-12 && q < z1 - 1e-12).sort((p, q) => p - q);
    let z = z0;
    for (const q of [...cuts, z1]) { s = rk4(s, z, q, W, nA, nB, detDistA, detDistB); z = q; }
    s.forEach((x, k) => { out[k][i + 1] = x; });
  }
  return { W, nA, nB, dz, n, zEnd, xA: out[0], yA: out[1], xB: out[2], yB: out[3] };
}

// Position {x, y} on the stored grid at flight distance z (linear interpolation).
export function positionAt(grid, which, z) {
  const ax = which === 'A' ? grid.xA : grid.xB, ay = which === 'A' ? grid.yA : grid.yB;
  const t = clamp(z / grid.dz, 0, grid.n), i = Math.min(Math.floor(t), grid.n - 1);
  return { x: lerp(ax[i], ax[i + 1], t - i), y: lerp(ay[i], ay[i + 1], t - i) };
}

// Position along a magnet axis.
export const along = (pos, n) => pos.x * n.x + pos.y * n.y;

// Standard normal deviate from a uniform generator (Box-Muller).
export function gaussian(random) {
  let u = 0;
  while (u <= 1e-300) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

// Starting positions drawn from |Psi|^2 at the source: one decay point R, and a small
// separation rho between the two particles.
export function sampleStart(random = Math.random, p = PARAMS) {
  const Rx = p.sig * gaussian(random), Ry = p.sig * gaussian(random);
  const rx = p.sRel * gaussian(random), ry = p.sRel * gaussian(random);
  return { xA: Rx + rx / 2, yA: Ry + ry / 2, xB: Rx - rx / 2, yB: Ry - ry / 2 };
}

// One pair. The only random numbers are the starting positions, drawn from |Psi|^2 at the
// source. Everything else follows from the guidance law. A result is "up" when the particle
// reaches its screen on the up side of its magnet's axis.
export function sampleRun({ phiA, phiB, detDistA = Z_DET, detDistB = Z_DET_FAR, random = Math.random, start, dz = GRID_DZ }) {
  const st = start ?? sampleStart(random);
  const grid = integratePair({ start: st, phiA, phiB, detDistA, detDistB, dz });
  const path = (which, dist, side, n) => {
    const pts = new Array(STEPS + 1);
    for (let j = 0; j <= STEPS; j++) {
      const z = dist * j / STEPS, q = positionAt(grid, which, z);
      pts[j] = { x: q.x, y: q.y, z: side * z, u: along(q, n) };
    }
    return pts;
  };
  const A = { pts: path('A', detDistA, -1, grid.nA) }, B = { pts: path('B', detDistB, 1, grid.nB) };
  A.isUp = A.pts[STEPS].u > 0; B.isUp = B.pts[STEPS].u > 0;
  return {
    first: firstSide(detDistA, detDistB),
    start: st, phiA, phiB, detDistA, detDistB, grid, A, B,
    key: (A.isUp ? 'p' : 'm') + (B.isUp ? 'p' : 'm'),
  };
}

// The conditional state of a sampled pair when it has flown z.
export function conditionalAt(run, z) {
  const a = positionAt(run.grid, 'A', z), b = positionAt(run.grid, 'B', z);
  return conditionalState([a.x, a.y, b.x, b.y], z, run.grid.W, run.grid.nA, run.grid.nB, run.detDistA, run.detDistB);
}

// Inverse of the standard normal distribution (bisection on erf; |error| < 1e-7 in u).
function erf(x) { // Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
function invPhi(q) {
  if (q <= 0) return -8; if (q >= 1) return 8;
  let lo = -8, hi = 8;
  for (let k = 0; k < 60; k++) { const x = 0.5 * (lo + hi); if (0.5 * (1 + erf(x / Math.SQRT2)) < q) lo = x; else hi = x; }
  return 0.5 * (lo + hi);
}

// Pilot Wave: the dividing point of one particle's packet given where the other particle is
// (its conditional wave), before its own magnet. The particle goes up at its magnet if it
// lies above this point along its axis. The conditional packet is centred at -(P_ab/P_aa)
// times the other particle's position (measured from the centre of the branch it is in) and
// has width sqrt(1/(2 P_aa)); the point divides it in the ratio of the weights of the up and
// down branches: at the centre while they are equal, higher when the up branch is weaker.
// Returns { x, y } across the beam.
export function dividingPoint(run, z, side) {
  const isA = side === 'A';
  const own = positionAt(run.grid, side, z), other = positionAt(run.grid, isA ? 'B' : 'A', z);
  const { A, B, m } = pairState(z, run.detDistA, run.detDistB);
  const cs = conditionalAt(run, z);
  const nOwn = isA ? run.grid.nA : run.grid.nB, nOther = isA ? run.grid.nB : run.grid.nA;
  const shift = (isA ? cs.B.inBranch * B.c : cs.A.inBranch * A.c);
  const pOwn = isA ? m.Paa : m.Pbb, k = -m.Pab / pOwn;
  const cx = k * (other.x - shift * nOther.x), cy = k * (other.y - shift * nOther.y);
  const t = Math.sqrt(0.5 / pOwn) * invPhi(1 - (isA ? cs.A.up : cs.B.up));
  return { x: cx + t * nOwn.x, y: cy + t * nOwn.y, own };
}

// Pilot Wave: one particle's packet given where the other particle is, along its own magnet
// axis (for the small plots in the picture). With u the position along the axis:
//   centre   centre of the conditional packet before its branches separate
//   sig      its width, sqrt(1 / (2 P_own))
//   c        distance of the branch centres from that centre (0 before the magnet)
//   up, down weights of the up and down branches, given the other particle
//   divide   the dividing point: the particle goes up at its magnet if u > divide
//   u        where the particle is
export function conditionalPacket(run, z, side) {
  const isA = side === 'A';
  const own = positionAt(run.grid, side, z);
  const { A, B, m } = pairState(z, run.detDistA, run.detDistB);
  const n = isA ? run.grid.nA : run.grid.nB;
  const q = dividingPoint(run, z, side), cs = conditionalAt(run, z);
  const pOwn = isA ? m.Paa : m.Pbb, sig = Math.sqrt(0.5 / pOwn);
  const w = isA ? cs.A : cs.B;
  const t = sig * invPhi(1 - w.up);
  const divide = along(q, n);
  return { centre: divide - t, sig, c: (isA ? A : B).c, up: w.up, down: w.down, divide, u: along(own, n) };
}

// Orthodox view: weights of the two branches of the particle measured second, once the first
// screen has given `firstOutcome` (+1 or -1).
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
