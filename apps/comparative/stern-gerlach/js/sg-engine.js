// Stern–Gerlach model. No DOM, no three.js: importable from node.
//
// The beam travels along z. The magnet axis n̂ = (sin φ, cos φ) lies in the plane across the
// beam. The spin is prepared along (sin θ, cos θ) in the same plane. After the magnet the wave
// is two Gaussian arms centred at ±sep(z) along n̂, with weights cos² and sin² of (θ − φ)/2.
//
// Two field models:
//   thin   – an impulsive kick (Norsen 2014); the arms widen by 50 % up to the screen
//   finite – constant gradient over a length L, free spreading from the source
// The paths follow the density-weighted velocity of the two arms.

export const Z_SRC = -4.5, Z_MAG = 0, Z_DET = 6;
export const STEPS = 130;
export const SIG = 0.38;             // density ∝ exp(−r²/SIG²) at the source
export const KICK = 2.0;             // arm offset at the screen (thin magnet, or L = 1)
export const Z_RAYLEIGH = 3.5;       // spreading length in the finite model
export const SPLIT_FRACTION = 0.5;   // thin model: fraction of the flight at which the kick acts
export const DEFAULTS = Object.freeze({ theta: 90, phi: 0, field: 'thin', magL: 1 });
export const LIMITS = Object.freeze({ magL: [0.2, 4], nPart: [1, 20] });

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const zAt = (i) => lerp(Z_SRC, Z_DET, i / STEPS);

export function nHat(phi) {
  const p = phi * Math.PI / 180;
  return { x: Math.sin(p), y: Math.cos(p) };
}

/** Born probabilities of the two results. */
export function probabilities(theta, phi) {
  const a = (theta - phi) * Math.PI / 180;
  const c = Math.cos(a / 2), s = Math.sin(a / 2);
  return { pP: c * c, pM: s * s };
}

/** Free spreading of the packet, with its waist at the source (finite model). */
export const sigmaAt = (z) => SIG * Math.sqrt(1 + ((z - Z_SRC) / Z_RAYLEIGH) ** 2);

/** Offset of each arm along n̂ in the finite model: a parabola in the magnet, then a line. */
export function finiteSep(z, magL) {
  const slope = KICK * magL / (Z_DET - Z_MAG);
  const zLo = Z_MAG - magL / 2, zHi = Z_MAG + magL / 2;
  if (z <= zLo) return 0;
  if (z < zHi) return slope * (z - zLo) ** 2 / (2 * magL);
  return slope * (z - Z_MAG);
}

/** The wave at a fraction of the flight: position, arm offset, and whether it has divided. */
export function waveAt(frac, { field, magL }) {
  const z = lerp(Z_SRC, Z_DET, frac);
  if (field === 'finite') return { z, sep: finiteSep(z, magL), divided: z > Z_MAG - magL / 2 };
  const after = Math.max(0, (frac - SPLIT_FRACTION) / (1 - SPLIT_FRACTION));
  return { z, sep: after * KICK, divided: frac >= SPLIT_FRACTION };
}

/** Arm offset and width, with their rates of change along z, at a point of the flight. */
function armsAt(z, { field, magL }) {
  if (field === 'finite') {
    const zLo = Z_MAG - magL / 2, slope = KICK * magL / (Z_DET - Z_MAG);
    const u = (z - Z_SRC) / Z_RAYLEIGH, sig = sigmaAt(z);
    return { sep: finiteSep(z, magL), dSep: z <= zLo ? 0 : Math.min(1, (z - zLo) / magL) * slope, sig, dSig: SIG * SIG * u / Z_RAYLEIGH / sig };
  }
  const zk = lerp(Z_SRC, Z_DET, SPLIT_FRACTION), a = (z - zk) / (Z_DET - zk);
  return { sep: a * KICK, dSep: KICK / (Z_DET - zk), sig: SIG * (1 + a * 0.5), dSig: SIG * 0.5 / (Z_DET - zk) };
}

// The guidance law, as a slope dr/dz: the velocities of the two arms, v± = ċ± + (r − c±) σ̇/σ,
// averaged with the weights ρ±. The spin states are orthogonal, so there is no cross term.
function slopeAt(x, y, z, n, pP, pM, settings) {
  const { sep, dSep, sig, dSig } = armsAt(z, settings);
  const along = x * n.x + y * n.y, t = x * n.y - y * n.x;
  const nP = along - sep, nM = along + sep;
  // the factor exp(−t²/σ²) is common to both arms; the larger exponent is taken out
  const eP = -(nP * nP) / sig ** 2, eM = -(nM * nM) / sig ** 2, top = Math.max(eP, eM);
  const rhoP = pP * Math.exp(eP - top), rhoM = pM * Math.exp(eM - top), sum = rhoP + rhoM || 1e-300;
  const growth = dSig / sig;
  const vn = (rhoP - rhoM) / sum * dSep + growth * ((rhoP * nP + rhoM * nM) / sum);
  const vt = growth * t;
  return { dx: n.x * vn + n.y * vt, dy: n.y * vn - n.x * vt };
}

/** The path of a particle from (x0, y0) at the source: STEPS + 1 points {x, y, z}.
 *  Fourth-order Runge–Kutta: the paths must carry |Ψ|² at the source to |Ψ|² at the screen. */
export function integrate(x0, y0, settings) {
  const { pP, pM } = probabilities(settings.theta, settings.phi), n = nHat(settings.phi);
  const h = (Z_DET - Z_SRC) / STEPS, pts = [{ x: x0, y: y0, z: Z_SRC }];
  let x = x0, y = y0;
  const f = (px, py, z) => slopeAt(px, py, z, n, pP, pM, settings);
  for (let i = 0; i < STEPS; i++) {
    const z = zAt(i);
    // thin magnet: straight on before the kick
    if (settings.field === 'finite' || i / STEPS >= SPLIT_FRACTION) {
      const a = f(x, y, z), b = f(x + a.dx * h / 2, y + a.dy * h / 2, z + h / 2);
      const c = f(x + b.dx * h / 2, y + b.dy * h / 2, z + h / 2), d = f(x + c.dx * h, y + c.dy * h, z + h);
      x += h * (a.dx + 2 * b.dx + 2 * c.dx + d.dx) / 6;
      y += h * (a.dy + 2 * b.dy + 2 * c.dy + d.dy) / 6;
    }
    pts.push({ x, y, z: zAt(i + 1) });
  }
  return pts;
}

// Error function, Abramowitz and Stegun 7.1.26 (error below 1.5e-7).
function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  return Math.sign(x) * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
}

/** Dividing plane at the source. The paths keep their order along n̂, so the starts with n̂·r above
 *  this value are the ones that go with the + arm; it leaves a fraction P+ of |Ψ|² above it.
 *  ±3 (beyond every start) when one result is certain. */
export function dividingPlane({ theta, phi }) {
  const { pP } = probabilities(theta, phi);
  if (Math.abs(pP - 0.5) < 1e-9) return 0;
  let lo = -3, hi = 3;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (0.5 * (1 - erf(mid / SIG)) > pP) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** The result for a start: + on the n̂ side of the dividing plane. */
export function isUp(start, settings) {
  const n = nHat(settings.phi);
  return start.x * n.x + start.y * n.y > dividingPlane(settings);
}

/** Where the dividing plane crosses the centre of the magnet, along n̂. */
export function dividingPlaneAtMagnet(settings) {
  const c = dividingPlane(settings), n = nHat(settings.phi);
  const p = integrate(c * n.x, c * n.y, settings)[Math.round((Z_MAG - Z_SRC) / (Z_DET - Z_SRC) * STEPS)];
  return p.x * n.x + p.y * n.y;
}

/** A starting position drawn from |Ψ|² at the source. */
export function sampleStart(random = Math.random) {
  const r = SIG * Math.sqrt(-Math.log(Math.max(random(), 1e-12))), a = 2 * Math.PI * random();
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
}

/** One particle: a start drawn from |Ψ|². The start fixes the path and the result. */
export function sampleRun(settings, random = Math.random) {
  const s = sampleStart(random);
  return { path: integrate(s.x, s.y, settings), up: isUp(s, settings) };
}

/** A hit position for a given result (the other worlds of Many Worlds): the same model, with a
 *  start on the matching side of the dividing plane. */
export function sampleHit(settings, up, random = Math.random) {
  const n = nHat(settings.phi), plane = dividingPlane(settings);
  let s = null;
  for (let i = 0; i < 20000 && !s; i++) { const t = sampleStart(random); if ((t.x * n.x + t.y * n.y > plane) === up) s = t; }
  if (!s) { const c = plane + (up ? 0.01 : -0.01); s = { x: c * n.x, y: c * n.y }; }   // very unlikely result
  const e = integrate(s.x, s.y, settings)[STEPS];
  return { x: e.x, y: e.y };
}
