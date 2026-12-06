// Numerical building blocks shared by the eraser model and its tests.
// Fresnel integrals: Cephes `fresnl` (S. L. Moshier), the algorithm behind scipy.special.fresnel,
// so the JS screen intensity reproduces the Python reference to rounding error.

const SN = [-2.99181919401019853726E3, 7.08840045257738576863E5, -6.29741486205862506537E7,
  2.54890880573376359104E9, -4.42979518059697779103E10, 3.18016297876567817986E11];
const SD = [2.81376268889994315696E2, 4.55847810806532581675E4, 5.17343888770096400730E6,
  4.19320245898111231129E8, 2.24411795645340920940E10, 6.07366389490084639049E11];
const CN = [-4.98843114573573548651E-8, 9.50428062829859605134E-6, -6.45191435683965050962E-4,
  1.88843319396703850064E-2, -2.05525900955013891793E-1, 9.99999999999999998822E-1];
const CD = [3.99982968972495980367E-12, 9.15439215774657478799E-10, 1.25001862479598821474E-7,
  1.22262789024179030997E-5, 8.68029542941784300606E-4, 4.12142090722199792936E-2, 1.00000000000000000118E0];
const FN = [4.21543555043677546506E-1, 1.43407919780758885261E-1, 1.15220955073585758835E-2,
  3.45017939782574027900E-4, 4.63613749287867322088E-6, 3.05568983790257605827E-8,
  1.02304514164907233465E-10, 1.72010743268161828879E-13, 1.34283276233062758925E-16,
  3.76329711269987889006E-20];
const FD = [7.51586398353378947175E-1, 1.16888925859191382142E-1, 6.44051526508858611005E-3,
  1.55934409164153020873E-4, 1.84627567348930545870E-6, 1.12699224763999035261E-8,
  3.60140029589371370404E-11, 5.88754533621578410010E-14, 4.52001434074129701496E-17,
  1.25443237090011264384E-20];
const GN = [5.04442073643383265887E-1, 1.97102833525523411709E-1, 1.87648584092575249293E-2,
  6.84079380915393090172E-4, 1.15138826111884280931E-5, 9.82852443688422223854E-8,
  4.45344415861750144738E-10, 1.08268041139020870318E-12, 1.37555460633261799868E-15,
  8.36354435630677421531E-19, 1.86958710162783235106E-22];
const GD = [1.47495759925128324529E0, 3.37748989120019970451E-1, 2.53603741420338795122E-2,
  8.14679107184306179049E-4, 1.27545075667729118702E-5, 1.04314589657571990585E-7,
  4.60680728146520428211E-10, 1.10273215066240270757E-12, 1.38796531259578871258E-15,
  8.39158816283118707363E-19, 1.86958710162783236342E-22];

function polevl(x, c) { let r = c[0]; for (let i = 1; i < c.length; i++) r = r * x + c[i]; return r; }
function p1evl(x, c) { let r = x + c[0]; for (let i = 1; i < c.length; i++) r = r * x + c[i]; return r; }

/** Fresnel integrals S(t) = ∫0^t sin(πs²/2) ds and C(t) = ∫0^t cos(πs²/2) ds, written into out[0], out[1]. */
export function fresnel(t, out = [0, 0]) {
  const x = Math.abs(t), x2 = x * x;
  let s, c;
  if (x2 < 2.5625) {
    const q = x2 * x2;
    s = x * x2 * polevl(q, SN) / p1evl(q, SD);
    c = x * polevl(q, CN) / polevl(q, CD);
  } else if (x > 36974) {
    c = 0.5 + Math.sin(Math.PI * x * x / 2) / (Math.PI * x);
    s = 0.5 - Math.cos(Math.PI * x * x / 2) / (Math.PI * x);
  } else {
    let q = Math.PI * x2;
    const u = 1 / (q * q);
    q = 1 / q;
    const f = 1 - u * polevl(u, FN) / p1evl(u, FD);
    const g = q * polevl(u, GN) / p1evl(u, GD);
    const arg = Math.PI / 2 * x2, cs = Math.cos(arg), sn = Math.sin(arg), px = Math.PI * x;
    c = 0.5 + (f * sn - g * cs) / px;
    s = 0.5 - (f * cs + g * sn) / px;
  }
  if (t < 0) { c = -c; s = -s; }
  out[0] = s; out[1] = c;
  return out;
}

/** Gauss–Legendre nodes and weights on [-1, 1] (Newton iteration on P_n; exact to ~1e-15). */
export function gaussLegendre(n) {
  const nodes = new Float64Array(n), weights = new Float64Array(n);
  for (let i = 0; i < Math.ceil(n / 2); i++) {
    let x = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), dp = 0;
    for (let it = 0; it < 100; it++) {
      let p0 = 1, p1 = x;
      for (let k = 2; k <= n; k++) { const p2 = ((2 * k - 1) * x * p1 - (k - 1) * p0) / k; p0 = p1; p1 = p2; }
      dp = n * (x * p1 - p0) / (x * x - 1);
      const dx = p1 / dp; x -= dx;
      if (Math.abs(dx) < 1e-16) break;
    }
    nodes[i] = -x; nodes[n - 1 - i] = x;
    weights[i] = weights[n - 1 - i] = 2 / ((1 - x * x) * dp * dp);
  }
  return { nodes, weights };
}

export function linspace(a, b, n) {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = n === 1 ? a : a + (b - a) * i / (n - 1);
  out[n - 1] = b;
  return out;
}

/** Trapezoidal integral of y over x. */
export function trapezoid(y, x) {
  let s = 0;
  for (let i = 1; i < x.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]);
  return s;
}

/** Normalised trapezoidal CDF (as reference _cdf_from_p). */
export function cdfFrom(p, x) {
  const c = new Float64Array(x.length);
  for (let i = 1; i < x.length; i++) c[i] = c[i - 1] + Math.max(0, 0.5 * (p[i - 1] + p[i])) * (x[i] - x[i - 1]);
  const total = c[x.length - 1];
  if (!(total > 0)) throw new Error('zero density');
  for (let i = 0; i < c.length; i++) c[i] /= total;
  c[c.length - 1] = 1;
  return c;
}

/** Index of the last element ≤ v in a sorted array (clamped to [0, n-2]). */
export function bracket(arr, v) {
  let lo = 0, hi = arr.length - 1;
  if (v <= arr[0]) return 0;
  if (v >= arr[hi]) return hi - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (arr[mid] <= v) lo = mid; else hi = mid; }
  return lo;
}

/** numpy.interp for sorted xp. */
export function interp(v, xp, fp) {
  if (v <= xp[0]) return fp[0];
  const n = xp.length;
  if (v >= xp[n - 1]) return fp[n - 1];
  const i = bracket(xp, v), d = xp[i + 1] - xp[i];
  return d > 0 ? fp[i] + (fp[i + 1] - fp[i]) * (v - xp[i]) / d : fp[i];
}

// ---------------------------------------------------------------- counter-based random numbers
// A stateless hash of (seed, index, stream) gives the same variate for an event however the run is batched,
// paused or replayed. Two 32-bit outputs make one 53-bit double in [0, 1).
function mix32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x21f0aaad);
  x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
  return (x ^ (x >>> 15)) >>> 0;
}
export function uniform(seed, index, stream = 0) {
  const lo = index >>> 0, hi = Math.floor(index / 4294967296) >>> 0;
  let h = mix32((seed >>> 0) ^ 0x9e3779b9);
  h = mix32(h ^ lo); h = mix32(h ^ Math.imul(hi + 1, 0x85ebca6b)); h = mix32(h ^ Math.imul(stream + 1, 0xc2b2ae35));
  const a = h >>> 5, b = mix32(h ^ 0x27d4eb2f) >>> 6;
  return (a * 67108864 + b) / 9007199254740992;
}

/** Regularised upper incomplete gamma Q(a, x), for χ² p-values. */
export function gammaQ(a, x) {
  if (x <= 0) return 1;
  const gln = lnGamma(a);
  if (x < a + 1) {
    let sum = 1 / a, del = sum, ap = a;
    for (let n = 0; n < 1000; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}
function lnGamma(z) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  z -= 1; let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Pearson χ² of observed counts against expected counts, merging bins until each expects ≥ 5. */
export function chiSquare(observed, expected) {
  let chi = 0, dof = -1, o = 0, e = 0;
  for (let i = 0; i < observed.length; i++) {
    o += observed[i]; e += expected[i];
    if (e >= 5) { chi += (o - e) ** 2 / e; dof++; o = 0; e = 0; }
  }
  if (e > 0) { chi += (o - e) ** 2 / Math.max(e, 1e-12); dof++; }
  dof = Math.max(1, dof);
  return { chi2: chi, dof, p: gammaQ(dof / 2, chi / 2) };
}

// ---------------------------------------------------------------- additions for the decoherence engine
/** Python's round() (half to even), used where the reference rounds a grid size. */
export function pyRound(x) { const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r; }

/** Kummer's ₁F₁(a; b; z) by its power series (reference numerics.hyp1f1). */
export function hyp1f1(a, b, z, tol = 1e-15, nmax = 500) {
  let term = 1, total = 1;
  for (let n = 0; n < nmax; n++) { term *= (a + n) / (b + n) * z / (n + 1); total += term; if (Math.abs(term) < tol * Math.abs(total)) break; }
  return total;
}

/** erf to ~1e-15 (series for small |x|, continued fraction for erfc otherwise). */
export function erf(x) {
  const ax = Math.abs(x);
  if (ax < 2.5) {
    let sum = x, term = x, n = 0;
    while (Math.abs(term) > 1e-17 * Math.abs(sum) && n < 200) { n++; term *= -x * x / n; sum += term / (2 * n + 1); }
    return 2 / Math.sqrt(Math.PI) * sum;
  }
  // erfc by Lentz's continued fraction
  let f = ax, C = ax, D = 0, i = 0;
  for (i = 1; i < 300; i++) {
    const an = i / 2; D = ax + an * D; D = D ? 1 / D : 1e300; C = ax + an / C; const del = C * D; f *= del; if (Math.abs(del - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-ax * ax) / Math.sqrt(Math.PI) / f;
  return x > 0 ? 1 - erfc : erfc - 1;
}

/** Standard normal variate from two counter-based uniforms (Box–Muller). */
export function normal(seed, index, stream) {
  const a = Math.max(1e-300, uniform(seed, index, stream)), b = uniform(seed, index, stream + 1);
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b);
}

/** Poisson variate by inversion of one uniform. */
export function poisson(lambda, u) {
  if (!(lambda > 0)) return 0;
  let k = 0, p = Math.exp(-lambda), c = p;
  while (u > c && k < 1000) { k++; p *= lambda / k; c += p; }
  return k;
}

// ---------------------------------------------------------------- FFT (numpy conventions), N = 2^b or 3·2^b
const PLANS = new Map();
function plan2(n) {
  const levels = Math.round(Math.log2(n)), rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < levels; b++) r |= ((i >> b) & 1) << (levels - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  return { n, rev, cos, sin };
}
function fft2inplace(p, re, im) {   // forward, e^{-2πi kn/N}
  const { n, rev, cos, sin } = p;
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1, step = n / size;
    for (let i = 0; i < n; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
      const a = i + j, b = a + half, tr = re[b] * cos[k] + im[b] * sin[k], ti = im[b] * cos[k] - re[b] * sin[k];
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}
function getPlan(n) {
  let p = PLANS.get(n);
  if (p) return p;
  if ((n & (n - 1)) === 0) p = { kind: 2, p2: plan2(n) };
  else if (n % 3 === 0 && ((n / 3) & (n / 3 - 1)) === 0) {
    const m = n / 3, cos = new Float64Array(n), sin = new Float64Array(n);
    for (let k = 0; k < n; k++) { cos[k] = Math.cos(2 * Math.PI * k / n); sin[k] = Math.sin(2 * Math.PI * k / n); }
    p = { kind: 3, m, p2: plan2(m), cos, sin, br: [0, 1, 2].map(() => new Float64Array(m)), bi: [0, 1, 2].map(() => new Float64Array(m)) };
  } else throw new Error(`FFT size ${n} must be 2^b or 3·2^b`);
  PLANS.set(n, p);
  return p;
}
/** In-place forward FFT of (re, im). */
export function fft(re, im) {
  const n = re.length, p = getPlan(n);
  if (p.kind === 2) { fft2inplace(p.p2, re, im); return; }
  const { m, cos, sin, br, bi } = p;
  for (let r = 0; r < 3; r++) { for (let j = 0; j < m; j++) { br[r][j] = re[3 * j + r]; bi[r][j] = im[3 * j + r]; } fft2inplace(p.p2, br[r], bi[r]); }
  for (let k = 0; k < n; k++) {
    const j = k % m, k2 = (2 * k) % n;
    const t1r = br[1][j] * cos[k] + bi[1][j] * sin[k], t1i = bi[1][j] * cos[k] - br[1][j] * sin[k];
    const t2r = br[2][j] * cos[k2] + bi[2][j] * sin[k2], t2i = bi[2][j] * cos[k2] - br[2][j] * sin[k2];
    re[k] = br[0][j] + t1r + t2r; im[k] = bi[0][j] + t1i + t2i;
  }
}
/** In-place inverse FFT (with the 1/N of numpy.fft.ifft). */
export function ifft(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fft(re, im);
  for (let i = 0; i < n; i++) { re[i] /= n; im[i] = -im[i] / n; }
}
