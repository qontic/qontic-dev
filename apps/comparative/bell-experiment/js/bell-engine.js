// Bell Experiment: the model. No DOM and no three.js, so that it can be imported from node.
//
// Two spin-1/2 particles in the singlet state leave a source at z = 0 with the same speed.
// A flies towards -z, B towards +z. Each meets a Stern-Gerlach magnet whose axis n(phi) lies
// in the plane across the beam, and then a screen at distance `dist`. The magnet sits
// MAG_OFFSET in front of its screen.
//
// Lengths are in scene units. Both particles have flown the same distance z at any moment,
// so z is used as the time.
//
// The wave of the pair. Let u_A and u_B be the positions of the particles along their own
// magnet axes. Each side has two branches, "up" and "down" along its own axis:
//     Psi = sum over a, b of  c_ab  phi_a(u_A, z) phi_b(u_B, z) |a>|b>
// |c_ab|^2 are the singlet probabilities (singletProbs). Before its magnet the two branches
// of a side are the same Gaussian packet. The magnet gives them opposite momenta along the
// axis (an impulsive kick), after which they are free Gaussian packets whose centres move
// apart at +-KAPPA per unit z. All packets spread as free Gaussians: sigma(z) = SIG *
// sqrt(1 + (z/Z_R)^2). At its screen a particle stops and its side is frozen.
//
// Pilot-wave guidance. The spin states |a>|b> are orthogonal, so the density and the current
// have no cross terms:
//     rho  = sum |c_ab|^2 rho_a(u_A) rho_b(u_B)
//     v_A  = sum |c_ab|^2 rho_a(u_A) rho_b(u_B) w_a(u_A)  /  rho      (and the same for B)
// where w_a(u) is the velocity field of branch a alone. v_A depends on u_B: that is the
// non-locality. This is the usual guidance law without the spin term, as in Bell's and
// Norsen's treatments.

export const SIG = 0.12;        // width (standard deviation of the density) of the packet at the source;
                                // narrow enough that the beam passes through the magnet gap
export const KICK = 1.6;        // distance of each branch centre from the axis at the screen
export const MAG_OFFSET = 3.0;  // the magnet sits this far in front of its screen
export const Z_R = 30.0;        // spreading length: sigma grows by sqrt(2) over this distance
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
  let best = null;
  for (let i = 0; i < as.length; i++) for (let j = i + 1; j < as.length; j++) {
    for (let k = 0; k < bs.length; k++) for (let l = k + 1; l < bs.length; l++) {
      const four = [find(as[i], bs[k]), find(as[i], bs[l]), find(as[j], bs[k]), find(as[j], bs[l])];
      if (four.some((r) => !r)) continue;
      const sum = four.reduce((t, r) => t + r.c, 0);
      let S = -1, minus = 0;
      four.forEach((r, m) => { const v = Math.abs(sum - 2 * r.c); if (v > S) { S = v; minus = m; } });
      const qm = four.map((r) => correlationQM(r.phiA, r.phiB));
      const err = Math.sqrt(four.reduce((t, r) => t + Math.max(0, 1 - r.c * r.c) / r.n, 0));
      const poorest = Math.min(...four.map((r) => r.n));
      const cand = { a: as[i], a2: as[j], b: bs[k], b2: bs[l], S, err, minus, poorest, quantum: Math.abs(qm.reduce((t, v) => t + v, 0) - 2 * qm[minus]) };
      if (!best || cand.poorest > best.poorest) best = cand;
    }
  }
  return best;
}

// Which screen fires first: the closer one (A on a tie). The magnets are met in the same order.
export function firstSide(detDistA, detDistB) {
  return detDistA <= detDistB ? 'A' : 'B';
}

// Width of every packet after a flight z.
export const sigmaAt = (z) => SIG * Math.sqrt(1 + (z / Z_R) ** 2);

// State of one side when the pair has flown z. `zFlag` decides on which side of the magnet
// and of the screen we are (pass the middle of an integration step, so that a step that
// ends exactly on the magnet is still "before" it).
//   c     distance of the branch centres from the axis
//   sig   width of the branches
//   rate  spreading rate: velocity of a point of a free Gaussian is (u - centre) * rate
//   kick  sideways speed of the branch centres (0 before the magnet and after the screen)
export function sideState(z, dist, zFlag = z) {
  const zm = dist - MAG_OFFSET;
  const live = zFlag < dist;
  const ze = Math.min(z, dist);
  return {
    c: KAPPA * Math.max(0, ze - zm),
    sig: sigmaAt(ze),
    rate: live ? ze / (Z_R * Z_R + ze * ze) : 0,
    kick: live && zFlag >= zm ? KAPPA : 0,
  };
}
// Densities of the up and down branches at u (common factor left out: both have the same width).
function branchDensities(u, st) {
  const k = 1 / (2 * st.sig * st.sig);
  return [Math.exp(-((u - st.c) ** 2) * k), Math.exp(-((u + st.c) ** 2) * k)];
}

// Velocities du_A/dz and du_B/dz of the two particles.
export function velocities(uA, uB, z, W, distA, distB, zFlag = z) {
  const sA = sideState(z, distA, zFlag), sB = sideState(z, distB, zFlag);
  const [aU, aD] = branchDensities(uA, sA), [bU, bD] = branchDensities(uB, sB);
  const vaU = sA.kick + (uA - sA.c) * sA.rate, vaD = -sA.kick + (uA + sA.c) * sA.rate;
  const vbU = sB.kick + (uB - sB.c) * sB.rate, vbD = -sB.kick + (uB + sB.c) * sB.rate;
  const tpp = W.pp * aU * bU, tpm = W.pm * aU * bD, tmp = W.mp * aD * bU, tmm = W.mm * aD * bD;
  const rho = tpp + tpm + tmp + tmm;
  if (!(rho > 0)) return [0, 0];
  return [((tpp + tpm) * vaU + (tmp + tmm) * vaD) / rho, ((tpp + tmp) * vbU + (tpm + tmm) * vbD) / rho];
}

// Density of the pair at (uA, uB), up to a constant factor that depends only on z.
export function jointDensity(uA, uB, z, W, distA, distB) {
  const [aU, aD] = branchDensities(uA, sideState(z, distA)), [bU, bD] = branchDensities(uB, sideState(z, distB));
  return W.pp * aU * bU + W.pm * aU * bD + W.mp * aD * bU + W.mm * aD * bD;
}

// What each side looks like given where the OTHER particle is (the conditional wave function
// of pilot-wave theory): the weights of its up and down branches, normalised to sum 1, and
// for each particle how far it is inside one of its own branches (-1 = down, +1 = up, 0 =
// undecided).
export function conditionalState(uA, uB, z, W, distA, distB) {
  const [aU, aD] = branchDensities(uA, sideState(z, distA)), [bU, bD] = branchDensities(uB, sideState(z, distB));
  const wAu = W.pp * bU + W.pm * bD, wAd = W.mp * bU + W.mm * bD;
  const wBu = W.pp * aU + W.mp * aD, wBd = W.pm * aU + W.mm * aD;
  const nA = wAu + wAd || 1, nB = wBu + wBd || 1;
  return {
    A: { up: wAu / nA, down: wAd / nA, inBranch: (aU - aD) / (aU + aD || 1) },
    B: { up: wBu / nB, down: wBd / nB, inBranch: (bU - bD) / (bU + bD || 1) },
  };
}

// One Runge-Kutta step from z0 to z1. No magnet or screen may lie strictly inside the step.
function rk4(uA, uB, z0, z1, W, dA, dB) {
  const h = z1 - z0, zf = 0.5 * (z0 + z1);
  const k1 = velocities(uA, uB, z0, W, dA, dB, zf);
  const k2 = velocities(uA + 0.5 * h * k1[0], uB + 0.5 * h * k1[1], zf, W, dA, dB, zf);
  const k3 = velocities(uA + 0.5 * h * k2[0], uB + 0.5 * h * k2[1], zf, W, dA, dB, zf);
  const k4 = velocities(uA + h * k3[0], uB + h * k3[1], z1, W, dA, dB, zf);
  return [uA + h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), uB + h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

// Paths of the two particles from the source to the farther screen, for the starting
// positions x0A, x0B. Returns the positions on a grid of step dz: uA[i], uB[i] at z = i*dz.
export function integratePair({ x0A, x0B, phiA, phiB, detDistA = Z_DET, detDistB = Z_DET_FAR, dz = GRID_DZ }) {
  const W = singletProbs(phiA, phiB);
  const zEnd = Math.max(detDistA, detDistB);
  const n = Math.ceil(zEnd / dz - 1e-9);
  const uA = new Float64Array(n + 1), uB = new Float64Array(n + 1);
  const breaks = [detDistA - MAG_OFFSET, detDistB - MAG_OFFSET, detDistA, detDistB];
  let a = x0A, b = x0B;
  uA[0] = a; uB[0] = b;
  for (let i = 0; i < n; i++) {
    const z0 = i * dz, z1 = Math.min((i + 1) * dz, zEnd);
    // split the step at a magnet or a screen
    const cuts = breaks.filter((q) => q > z0 + 1e-12 && q < z1 - 1e-12).sort((p, q) => p - q);
    let z = z0;
    for (const q of [...cuts, z1]) { [a, b] = rk4(a, b, z, q, W, detDistA, detDistB); z = q; }
    uA[i + 1] = a; uB[i + 1] = b;
  }
  return { W, dz, n, zEnd, uA, uB };
}

// Position on the stored grid at flight distance z (linear interpolation).
export function positionAt(grid, which, z) {
  const arr = which === 'A' ? grid.uA : grid.uB;
  const x = clamp(z / grid.dz, 0, grid.n), i = Math.min(Math.floor(x), grid.n - 1);
  return lerp(arr[i], arr[i + 1], x - i);
}

// Standard normal deviate from a uniform generator (Box-Muller).
export function gaussian(random) {
  let u = 0;
  while (u <= 1e-300) u = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

// One pair. The only random numbers are the two starting positions, drawn from |Psi|^2 at
// the source (two independent Gaussians of width SIG). Everything else follows from the
// guidance law. A result is "up" when the particle reaches its screen on the up side.
export function sampleRun({ phiA, phiB, detDistA = Z_DET, detDistB = Z_DET_FAR, random = Math.random, x0A, x0B, dz = GRID_DZ }) {
  const startA = x0A ?? SIG * gaussian(random);
  const startB = x0B ?? SIG * gaussian(random);
  const grid = integratePair({ x0A: startA, x0B: startB, phiA, phiB, detDistA, detDistB, dz });
  const path = (which, dist, side, phi) => {
    const nn = nHat(phi), pts = new Array(STEPS + 1);
    for (let j = 0; j <= STEPS; j++) {
      const z = dist * j / STEPS, u = positionAt(grid, which, z);
      pts[j] = { x: u * nn.x, y: u * nn.y, z: side * z, u };
    }
    return pts;
  };
  const A = { pts: path('A', detDistA, -1, phiA) }, B = { pts: path('B', detDistB, 1, phiB) };
  A.isUp = A.pts[STEPS].u > 0; B.isUp = B.pts[STEPS].u > 0;
  return {
    first: firstSide(detDistA, detDistB),
    x0A: startA, x0B: startB, phiA, phiB, detDistA, detDistB, grid, A, B,
    key: (A.isUp ? 'p' : 'm') + (B.isUp ? 'p' : 'm'),
  };
}

// The conditional state of a sampled pair when it has flown z.
export function conditionalAt(run, z) {
  return conditionalState(positionAt(run.grid, 'A', z), positionAt(run.grid, 'B', z), z, run.grid.W, run.detDistA, run.detDistB);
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
