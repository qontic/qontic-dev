// Weak Position Measurement: the model. No DOM; runs in node.
//
// Three coordinates of one configuration space: X (system), Y (pointer), Z (record).
//   H(t) = vx px + g(t) A(x) py + gz(t) B(y) pz        (hbar = 1, heavy pointer and record)
// A(x) = x − x_d: the position of the system measured from a fixed detector reference x_d.
// B(y) = (y − Y0)/G: the readout copies the pointer reading into the record (a sharp
// measurement of the pointer). H is first order in the momenta, so the wave is carried along
// characteristics and the pilot-wave velocity (vx, g(t)A(X), gz(t)B(Y)) does not depend on the
// wave. Everything is evaluated in closed form along x(s) = xi + vx s.
//
// Release 3.0 (2026-12-16) replaced the coarse observable of 1.74–2.6 (A constant on position
// regions, readout sorted into one channel per region) by A = x and a linear readout, so that
// the mean of many weak readings is <A> (Pablo's decision).

export const X0 = -3, Y0 = 4.5, Z0 = 0, VX = 1;
export const READOUT_DURATION = 1.5;      // length of the Y-Z interaction
export const MIN_GAP = 0.8;               // least time between the two interactions
export const HOLD_AFTER_RUN_MS = 3000;    // final state held before an automatic new run
export const VIEW_X = Object.freeze([-7, 10]);
export const WAVE_SAMPLE_COUNT = 5200;

export const DEFAULTS = Object.freeze({
  coupling: 0.4,           // G: the pointer moves by G·A
  offset: 0.6,             // <A>: where the system packet is, measured from the detector reference
  sx: 0.92, sy: 0.82, sz: 0.26,
  gz: 2.8,                 // integrated Y-Z coupling (fixed)
  dur: 1.5,                // length of the X-Y interaction; 0 = instant
  postMeasurementTime: 6.8,
  tm: 3,                   // start of the X-Y interaction
  strongDetectorX: 6,      // packet-centre position at which the Y-Z interaction starts
});

export const LIMITS = Object.freeze({
  coupling: [0.1, 3], offset: [-1.5, 1.5], sx: [0.4, 1.6], sy: [0.35, 1.5], sz: [0.12, 0.45], dur: [0, 2.5],
  postMeasurementTime: [2, 18], weakDetectorX: [-1.5, 1.5], strongDetectorX: [0.5, 7],
});

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (u) => { const c = clamp(u, 0, 1); return c * c * (3 - 2 * c); };
export const gauss = (z, mu, s) => Math.exp(-0.5 * ((z - mu) / s) ** 2) / (Math.sqrt(2 * Math.PI) * s);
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

  /** Middle of the X-Y interaction; with a symmetric switching curve the pointer reads x at this time. */
  const tCentre = () => p.tm + p.dur / 2;
  /** Detector reference x_d, placed so that <A> = offset: the packet centre at tCentre is offset from it. */
  const xRef = () => X0 + VX * tCentre() - p.offset;
  const A = (x) => x - xRef();

  /** P(t) = ∫ g dt / G, the fraction of the X-Y interaction done by time t. */
  const couplingProgress = (t) => (p.dur === 0 ? (t < p.tm ? 0 : 1) : smoothstep((t - p.tm) / p.dur));
  /** M(t) = ∫ s dP(s) from the start of the interaction to t (closed form for the smoothstep curve). */
  function moment(t) {
    if (p.dur === 0) return t < p.tm ? 0 : p.tm;
    const U = clamp((t - p.tm) / p.dur, 0, 1);
    return p.tm * smoothstep(U) + p.dur * (2 * U ** 3 - 1.5 * U ** 4);
  }
  /** Pointer shift by time t along the characteristic that starts at xi: G ∫ A(xi + vx s) dP(s). */
  const shift = (xi, t) => p.coupling * ((xi - xRef()) * couplingProgress(t) + VX * moment(t));

  const readoutStart = () => Math.max(p.tm + p.dur + MIN_GAP, (p.strongDetectorX - X0) / VX);
  const readoutEnd = () => readoutStart() + READOUT_DURATION;
  const tmax = () => readoutEnd() + p.postMeasurementTime;
  const readoutProgress = (t) => smoothstep((t - readoutStart()) / READOUT_DURATION);

  const initial = (seed) => ({ x: X0 + p.sx * seed.nx, y: Y0 + p.sy * seed.ny, z: Z0 + p.sz * seed.nz });
  /**
   * Configuration at time t of the characteristic (and pilot-wave trajectory) that starts at `start`.
   * a: the value of A for this configuration (its position at tCentre, measured from x_d);
   * reading: the pointer reading (Y − Y0)/G after the shift; record: (Z − Z0)/gz after the readout.
   */
  function config(t, start) {
    const y = start.y + shift(start.x, t), reading = (start.y - Y0 + shift(start.x, readoutStart())) / p.coupling;
    return {
      x: start.x + VX * t, y, z: start.z + p.gz * readoutProgress(t) * reading,
      a: A(start.x + VX * tCentre()), reading, record: reading + (start.z - Z0) / p.gz,
    };
  }

  /** Spread of one record: the system packet, the pointer width in units of A, and the record width. */
  const readingSpread = () => Math.sqrt(p.sx ** 2 + (p.sy / p.coupling) ** 2 + (p.sz / p.gz) ** 2);
  /** Spread of the pointer alone, in units of A: how far one reading strays from the system's A. */
  const pointerSpread = () => p.sy / p.coupling;
  /** The predicted distribution of the record: Gaussian with mean <A> and width readingSpread(). */
  const recordDensity = (r) => gauss(r, p.offset, readingSpread());

  /** Plot ranges: x as before; the pointer and record axes in units of A, wide enough for the readings. */
  function ranges() {
    const end = tmax(), cal = Math.max(3.5, Math.abs(p.offset) + 3.2 * Math.sqrt(p.sx ** 2 + pointerSpread() ** 2));
    return { xmin: VIEW_X[0], xmax: Math.max(VIEW_X[1], X0 + VX * end + 3.3 * p.sx), cal };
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
    set(name, value) { p[name] = value; },
    tCentre, xRef, A, couplingProgress, moment, shift, readoutStart, readoutEnd, tmax, readoutProgress,
    initial, config, readingSpread, pointerSpread, recordDensity, ranges, phase, ensemble,
  };
}

/** Weak or sharp: the pointer's spread in units of A compared with the width of the system packet. */
export function regimeLabel(pointerSpread, sx) {
  const q = pointerSpread / sx;
  return q > 1.5 ? 'weak: one reading says little about where the system is' : q < 0.5 ? 'sharp: one reading tells where the system is' : 'in between';
}
