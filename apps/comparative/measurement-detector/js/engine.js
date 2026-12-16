// Weak Position Measurement: the model. No DOM; runs in node.
//
// Three coordinates of one configuration space: X (system), Y (pointer), Z (record).
//   H(t) = vx px + g(t) A(x) py + gz(t) B(y) pz        (hbar = 1, heavy pointer and record)
// A(x) is piecewise constant on the detector regions and B(y) on the readout intervals.
// H is first order in the momenta, so the wave is transported along characteristics and the
// pilot-wave velocity field (vx, g(t)A(X), gz(t)B(Y)) does not depend on the wave. Everything
// here is evaluated in closed form along x(s) = xi + vx s. Ported from release 1.74
// (measurement.html); tests/published-reference.json holds numbers from that release, which
// centred the region boundaries on the packet at the start of the X-Y interaction (centreAt: 'start').

export const X0 = -3, Y0 = 4.5, Z0 = 0, VX = 1;
export const READOUT_DURATION = 1.5;      // length of the Y-Z interaction
export const MIN_GAP = 0.8;               // least time between the two interactions
export const HOLD_AFTER_RUN_MS = 3000;    // final state held before an automatic new run
export const VIEW_X = Object.freeze([-7, 10]), VIEW_Y = Object.freeze([-4, 13]);
export const WAVE_SAMPLE_COUNT = 5200;

export const DEFAULTS = Object.freeze({
  coupling: 1,             // integrated X-Y coupling (slider value)
  sx: 0.92, sy: 0.82, sz: 0.26,
  zSeparation: 2.8,        // integrated Y-Z coupling for four regions (fixed)
  dur: 1.5,                // length of the X-Y interaction; 0 = impulsive
  postMeasurementTime: 6.8,
  regionCount: 4,
  partitionMode: 'probability',   // or 'width'
  tm: 3,                   // start of the X-Y interaction (packet centre at x = X0 + VX tm)
  strongDetectorX: 6,      // packet-centre position at which the Y-Z interaction starts
  centreAt: 'middle',      // region boundaries centred on the packet at the middle of the X-Y interaction ('start': as in release 1.74)
});

export const LIMITS = Object.freeze({
  coupling: [0.25, 3], sx: [0.4, 1.6], sy: [0.35, 1.5], sz: [0.12, 0.45], dur: [0, 2.5],
  postMeasurementTime: [2, 18], regionCount: [2, 8], weakDetectorX: [-1.5, 1.5], strongDetectorX: [0.5, 7],
});

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (u) => { const c = clamp(u, 0, 1); return c * c * (3 - 2 * c); };

export function erf(x) {
  const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
}
export function invNorm(p) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924],
    b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857],
    c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878],
    d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742], lo = 0.02425, hi = 1 - lo;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > hi) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export const gauss = (z, mu, s) => Math.exp(-0.5 * ((z - mu) / s) ** 2) / (Math.sqrt(2 * Math.PI) * s);
export function normalCdf(x, mu, s) { if (x === Infinity) return 1; if (x === -Infinity) return 0; return 0.5 * (1 + erf((x - mu) / (Math.sqrt(2) * s))); }
export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }

// ---------------------------------------------------------------- sampling
/** Uniform number in (0, 1) from the system's random source. */
export function randomOpenUnit() { const v = new Uint32Array(1); globalThis.crypto.getRandomValues(v); return (v[0] + 0.5) / 4294967296; }
export function standardNormal(rng = randomOpenUnit) { const u = Math.max(1e-12, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
/** One run: standardized coordinates of a configuration drawn from |Psi(x,y,z,0)|^2. */
export function sampleBornSeed(rng = randomOpenUnit) { return { nx: standardNormal(rng), ny: standardNormal(rng), nz: standardNormal(rng) }; }
/** Low-discrepancy standardized samples used to draw the wave (not particles). */
export function waveSeeds(count = WAVE_SAMPLE_COUNT) {
  const out = [];
  for (let i = 1; i <= count; i++) {
    const normal = (a, b) => { const u = Math.max(1e-8, halton(i + 1, a)), v = halton(i + 1, b); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    out.push({ nx: normal(2, 3), ny: normal(5, 7), nz: normal(11, 13) });
  }
  return out;
}

// ---------------------------------------------------------------- the model
export function createModel(overrides = {}) {
  const p = { ...DEFAULTS, ...overrides };
  let cutsZ = [], aq = [];

  function rebuild() {
    const n = p.regionCount;
    cutsZ = Array.from({ length: n - 1 }, (_, i) => (p.partitionMode === 'probability' ? invNorm((i + 1) / n) : -1.5 + 3 * (i + 1) / n));
    aq = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -1.5 + 3 * i / (n - 1)));
  }
  rebuild();

  // The nearest-neighbour spacing of aq is 3/(n-1). Scaling both translations by (n-1)/3 keeps
  // the separation of adjacent outcomes, in units of the packet widths, the same for every n.
  const zoneCountScale = () => (p.regionCount - 1) / 3;
  const shiftScale = () => p.coupling * 1.15 * zoneCountScale();            // G
  const strongReadoutScale = () => p.zSeparation * zoneCountScale();         // Gz
  /** Separation of adjacent pointer packets divided by sigma_y: the weak/sharp measure. */
  const separationRatio = () => p.coupling * 1.15 / Math.max(p.sy, 1e-6);

  const couplingProgress = (t) => (p.dur === 0 ? (t < p.tm ? 0 : 1) : smoothstep((t - p.tm) / p.dur));
  /** Time at which the region boundaries are centred on the packet: the middle of the X-Y interaction. */
  const tCentre = () => (p.centreAt === 'start' ? p.tm : p.tm + p.dur / 2);
  const detectorCuts = () => cutsZ.map((z) => X0 + VX * tCentre() + p.sx * z);
  function regionAt(x) { const z = (x - (X0 + VX * tCentre())) / p.sx; let q = 0; while (q < cutsZ.length && z > cutsZ[q]) q++; return q; }

  /** Pointer translation accumulated by time t along the characteristic that starts at xi. */
  function history(xi, t) {
    if (t <= p.tm) return { dy: 0, kAvg: aq[regionAt(xi + VX * tCentre())] };
    if (p.dur === 0) { const k = aq[regionAt(xi + VX * tCentre())]; return { dy: shiftScale() * k, kAvg: k }; }
    const a = p.tm, b = Math.min(t, p.tm + p.dur);
    if (b <= a) return { dy: 0, kAvg: 0 };
    const points = [a, b], base = X0 + VX * tCentre();
    for (const z of cutsZ) { const s = (base + p.sx * z - xi) / VX; if (s > a && s < b) points.push(s); }
    points.sort((u, v) => u - v);
    let weighted = 0;
    for (let n = 0; n < points.length - 1; n++) { const s = points[n], e = points[n + 1], k = aq[regionAt(xi + VX * (s + e) / 2)]; weighted += k * (couplingProgress(e) - couplingProgress(s)); }
    const progress = couplingProgress(b);
    return { dy: shiftScale() * weighted, kAvg: progress > 1e-9 ? weighted / progress : aq[regionAt(xi + VX * tCentre())] };
  }
  /** Centre of pointer packet q for a characteristic that stays in region q. */
  const nominalY = (q, t) => (t <= p.tm ? Y0 : Y0 + shiftScale() * aq[q] * couplingProgress(t));

  const readoutStart = () => Math.max(p.tm + p.dur + MIN_GAP, (p.strongDetectorX - X0) / VX);
  const readoutEnd = () => readoutStart() + READOUT_DURATION;
  const tmax = () => readoutEnd() + p.postMeasurementTime;
  const readoutProgress = (t) => smoothstep((t - readoutStart()) / READOUT_DURATION);
  function readoutYCuts() { const centers = aq.map((k) => Y0 + shiftScale() * k); return centers.slice(0, -1).map((v, i) => (v + centers[i + 1]) / 2); }
  function readoutBin(y) { const cuts = readoutYCuts(); let q = 0; while (q < cuts.length && y > cuts[q]) q++; return q; }
  const zCenter = (q, t) => Z0 + readoutProgress(t) * strongReadoutScale() * aq[q];

  const initial = (seed) => ({ x: X0 + p.sx * seed.nx, y: Y0 + p.sy * seed.ny, z: Z0 + p.sz * seed.nz });
  const pointerY = (t, start) => start.y + history(start.x, t).dy;
  /** Configuration at time t of the characteristic (and pilot-wave trajectory) that starts at `start`. */
  function config(t, start) {
    const y = pointerY(t, start), measuredY = pointerY(readoutStart(), start), qz = readoutBin(measuredY);
    return { x: start.x + VX * t, y, z: zCenter(qz, t) + (start.z - Z0), xi: start.x, systemRegion: regionAt(start.x + VX * tCentre()), readoutRegion: qz };
  }

  /**
   * Born weight of each record channel. The pointer shift is a smooth function of the starting
   * position xi except where a characteristic meets a region boundary as the interaction starts
   * or ends, so the integral over the system packet is split there (Simpson's rule on each piece).
   */
  function readoutWeights() {
    const n = p.regionCount, cuts = [-Infinity, ...readoutYCuts(), Infinity], weights = new Float64Array(n), t = readoutStart();
    const lo = X0 - 7 * p.sx, hi = X0 + 7 * p.sx, half = VX * p.dur / 2, breaks = [lo, hi];
    for (const z of cutsZ) for (const b of (half > 0 ? [X0 + p.sx * z - half, X0 + p.sx * z + half] : [X0 + p.sx * z])) if (b > lo && b < hi) breaks.push(b);
    breaks.sort((a, b) => a - b);
    const eps = 1e-9, steps = 48;
    for (let k = 0; k < breaks.length - 1; k++) {
      const a = breaks[k] + eps, b = breaks[k + 1] - eps, h = (b - a) / steps;
      if (h <= 0) continue;
      for (let i = 0; i <= steps; i++) {
        const xi = a + i * h, w = gauss(xi, X0, p.sx) * h / 3 * (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2), cy = Y0 + history(xi, t).dy;
        for (let q = 0; q < n; q++) weights[q] += w * (normalCdf(cuts[q + 1], cy, p.sy) - normalCdf(cuts[q], cy, p.sy));
      }
    }
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    return Array.from(weights, (v) => v / sum);
  }

  /**
   * Why a run's record differs from the region the system was in: 'tail' (the pointer started far
   * enough from the centre of its packet to end in a neighbour's interval), 'crossing' (the system
   * crossed a region boundary while the interaction was on, so the pointer was shifted by an
   * in-between amount that alone lands in the neighbour's interval), or 'both' (neither alone
   * would have done it). null when record and region agree.
   */
  function mismatchCause(start) {
    const c = config(readoutEnd(), start), j = c.systemRegion;
    if (c.readoutRegion === j) return null;
    const dy = history(start.x, readoutStart()).dy, ideal = shiftScale() * aq[j], offset = start.y - Y0;
    const byCrossing = readoutBin(Y0 + dy) !== j, byTail = readoutBin(Y0 + ideal + offset) !== j;
    return byCrossing ? 'crossing' : byTail ? 'tail' : 'both';
  }

  /**
   * Probability that the record names the region the system was in (at the middle of the X-Y
   * interaction), from a low-discrepancy sample of the initial distribution.
   */
  function agreementProbability(count = 20000) {
    let same = 0; const t = readoutEnd();
    for (const seed of waveSeeds(count)) { const c = config(t, initial(seed)); if (c.readoutRegion === c.systemRegion) same++; }
    return same / count;
  }

  /** Plot ranges in x and y that keep every pointer packet in view. */
  function ranges() {
    const end = tmax(), centers = aq.map((_, q) => nominalY(q, end)), pad = 3.2 * p.sy;
    return { xmin: VIEW_X[0], xmax: Math.max(VIEW_X[1], X0 + VX * end + 3.3 * p.sx), ymin: Math.min(VIEW_Y[0], ...centers.map((v) => v - pad)), ymax: Math.max(VIEW_Y[1], ...centers.map((v) => v + pad)) };
  }

  /** 0 before, 1 X-Y interaction, 2 between, 3 Y-Z interaction, 4 after the readout. */
  function phase(t) { return t < p.tm ? 0 : t < p.tm + p.dur ? 1 : t < readoutStart() ? 2 : t < readoutEnd() ? 3 : 4; }

  /**
   * Starting points of the displayed runs. The first is the Born-sampled run; further ones are a
   * low-discrepancy sample of the same initial distribution (independent runs, not one system).
   */
  function ensemble(firstSeed, count, runNumber) {
    const out = [initial(firstSeed)], offset = runNumber * 521;
    for (let i = 1; i < count; i++) {
      const n = i + offset, u = Math.max(1e-7, halton(n + 1, 2)), v = halton(n + 1, 3), r = Math.sqrt(-2 * Math.log(u)), a = 2 * Math.PI * v,
        uz = Math.max(1e-7, halton(n + 1, 5)), vz = halton(n + 1, 7), rz = Math.sqrt(-2 * Math.log(uz));
      out.push({ x: X0 + p.sx * r * Math.cos(a), y: Y0 + p.sy * r * Math.sin(a), z: Z0 + p.sz * rz * Math.cos(2 * Math.PI * vz) });
    }
    return out;
  }

  return {
    params: p,
    set(name, value) { p[name] = value; if (name === 'regionCount' || name === 'partitionMode') rebuild(); },
    get cutsZ() { return cutsZ; }, get aq() { return aq; },
    tCentre, zoneCountScale, shiftScale, strongReadoutScale, separationRatio, couplingProgress, detectorCuts, regionAt, history, nominalY,
    readoutStart, readoutEnd, tmax, readoutProgress, readoutYCuts, readoutBin, zCenter, initial, pointerY, config, readoutWeights, mismatchCause, agreementProbability, ranges, phase, ensemble,
  };
}

export function regimeLabel(ratio) { return ratio < 1.5 ? 'strong overlap, a weak measurement' : ratio < 3 ? 'partial overlap' : 'resolved, a sharp measurement'; }
export const channelLetter = (q) => String.fromCharCode(65 + q);
