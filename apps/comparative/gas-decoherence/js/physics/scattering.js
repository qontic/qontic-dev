// Gas collisions: rate and decoherence per collision (port of reference/decoherence/qontic_gas/scattering.py).
//   σ(v_rel) = C_VDW (C₆/ħ v_rel)^(2/5)        eikonal total cross-section of V = −C₆/r⁶
//   σ_eff = ⟨v_rel σ⟩/v (closed form with ₁F₁),  p₀ = kT/(2 L σ_eff),  V/V₀ = exp(−p/p₀)
// Decoherence function η(Δx): the coherence a collision leaves between two paths Δx apart.
//   Gaussian teaching model η = exp(−Δx²/8ℓ²);  van der Waals eikonal η̃(r̃) on the universal grid of the reference.
// The localisation rate F(Δx) = Γ_tot (1 − η(Δx)) grows as Δx² for small Δx and saturates at Γ_tot = n σ_eff v.
import { HBAR, H, AMU, KB, MEV_NM6, M_C70_U, GASES, T_REF, V_REF, L_GRATING, ELL_REF, RATE_MODELS } from './constants.js?v=2.14.1';
import { hyp1f1, erf, interp, normal } from './numerics.js?v=2.14.1';

const gamma = z => {   // Γ(z), Lanczos
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i);
  const t = z + 7.5; return Math.sqrt(2 * Math.PI) * t ** (z + 0.5) * Math.exp(-t) * x;
};
export const C_VDW = (4 * Math.PI / 5) * (3 * Math.PI / 8) ** 0.4 * gamma(0.6) * Math.cos(0.2 * Math.PI) / 0.4;
export const C_THERM = 2 / Math.sqrt(Math.PI) * gamma(1.8);

export const vThermal = (gas, T) => Math.sqrt(2 * KB * T / (GASES[gas].m * AMU));
export const sigmaVdw = (gas, vrel, strength = 1) => C_VDW * (strength * GASES[gas].C6 * MEV_NM6 / (HBAR * vrel)) ** 0.4;
export function sigmaEff(gas, T = T_REF, v = V_REF, strength = 1) {
  const C6 = strength * GASES[gas].C6 * MEV_NM6, vt = vThermal(gas, T), u = v / vt;
  return C_VDW * C_THERM * (C6 / HBAR) ** 0.4 * vt ** 0.6 / v * hyp1f1(-0.3, 1.5, -u * u);
}
export const p0Vdw = (gas, T = T_REF, v = V_REF, L = L_GRATING, strength = 1) => KB * T / (2 * L * sigmaEff(gas, T, v, strength)) * 1e4;
export function p0Model(gas, T = T_REF, v = V_REF, model = 'measured', L = L_GRATING, strength = 1) {
  if (!(model in RATE_MODELS)) throw new Error('unknown rate model ' + model);
  if (model === 'vdw') return p0Vdw(gas, T, v, L, strength);
  const ref = model === 'measured' ? GASES[gas].p0 : GASES[gas].p0th;
  return ref * p0Vdw(gas, T, v, L, strength) / p0Vdw(gas, T_REF, V_REF);
}
export const numberDensity = (p, T) => p * 1e-4 / (KB * T);
export const collisionRate = (gas, p, T, v, strength = 1) => numberDensity(p, T) * sigmaEff(gas, T, v, strength) * v;
export const deBroglie = (v, mass = M_C70_U) => H / (mass * AMU * v) * 1e6;                 // µm
export const pathSeparation = (d, v, L = L_GRATING, mass = M_C70_U) => deBroglie(v, mass) * L * 1e6 / d;   // ξ = λL/d, µm
export const gPath = s => (s < 0.5 ? 2 * s : 2 * (1 - s));
export const etaGauss = (r, ell) => Math.exp(-r * r / (8 * ell * ell));
export function IGauss(ell, X) {
  if (X <= 1e-12) return 1;
  return Math.sqrt(2 * Math.PI) * ell * erf(X / (2 * Math.SQRT2 * ell)) / X;
}
export const kappa = (d, v, L = L_GRATING, mass = M_C70_U) => 1 / (1 - IGauss(ELL_REF, pathSeparation(d, v, L, mass)));
export const bA = (gas, vrel) => ((3 * Math.PI / 8) * GASES[gas].C6 * MEV_NM6 / (HBAR * vrel)) ** 0.2 * 1e9;   // nm
/** Thermal de Broglie wavelength of a gas molecule, h/√(2π m kT) (nm). */
export const thermalWavelength = (gas, T) => H / Math.sqrt(2 * Math.PI * GASES[gas].m * AMU * KB * T) * 1e9;

// ---------------------------------------------------------------- van der Waals (eikonal) decoherence function
let ETA = null;
/** η̃(r̃) for the eikonal phase χ̃ = 1/b̃⁵ on the reference grid (h = 0.01, r̃ ≤ 4, 81 radii, phases above 1/0.45⁵ averaged out). */
export function etaVdwUniversal(h = 0.01, rmax = 4.0, nr = 81, bcut = 0.45) {
  if (ETA) return ETA;
  const ext = 3.5, nxb = Math.ceil((ext + rmax + h / 2 + ext) / h), nyb = Math.ceil((ext + h / 2) / h);
  const xb = Float64Array.from({ length: nxb }, (_, i) => -ext + i * h), yb = Float64Array.from({ length: nyb }, (_, i) => i * h + h / 2);
  const bc2 = bcut * bcut, chi0 = new Float64Array(nxb * nyb);
  let sig = 0;
  for (let j = 0; j < nyb; j++) for (let i = 0; i < nxb; i++) {
    const B2 = xb[i] ** 2 + yb[j] ** 2, c = B2 > bc2 ? B2 ** -2.5 : Infinity; chi0[j * nxb + i] = c;
    sig += Number.isFinite(c) ? 1 - Math.cos(c) : 1;
  }
  sig *= 4 * h * h;
  const rr = Float64Array.from({ length: nr }, (_, k) => rmax * k / (nr - 1)), eta = new Float64Array(nr);
  for (let k = 0; k < nr; k++) {
    const r = rr[k];
    if (r < h) { eta[k] = 1; continue; }
    let s = 0;
    for (let j = 0; j < nyb; j++) for (let i = 0; i < nxb; i++) {
      const c0 = chi0[j * nxb + i], B2 = (xb[i] - r) ** 2 + yb[j] ** 2, cr = B2 > bc2 ? B2 ** -2.5 : Infinity;
      s += Number.isFinite(c0) && Number.isFinite(cr) ? 1 - Math.cos(c0 - cr) : 1;
    }
    eta[k] = Math.min(1, Math.max(0, 1 - 2 * s * h * h / sig));
  }
  return (ETA = { r: rr, eta, sigma: sig });
}

/** Share of a real collision that does not decohere paths X µm apart, averaged over the gas velocities (Monte Carlo
 *  over 200,000 rate-weighted relative velocities with a fixed seed, as the reference does with 20,000): the
 *  1/sin θ factor for velocities along the grating axis makes product quadrature inaccurate. */
const IVDW = new Map();
export function IVdw(gas, T, v, X, strength = 1, n = 200000) {
  const key = [gas, T, v, X, strength].join('/');
  if (IVDW.has(key)) return IVDW.get(key);
  const { r, eta } = etaVdwUniversal(), cum = new Float64Array(r.length);
  for (let i = 1; i < r.length; i++) cum[i] = cum[i - 1] + 0.5 * (eta[i] + eta[i - 1]) * (r[i] - r[i - 1]);
  const sd = vThermal(gas, T) / Math.SQRT2, A0 = (3 * Math.PI / 8) * strength * GASES[gas].C6 * MEV_NM6 / HBAR;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const gx = sd * normal(12345, i, 0), gy = sd * normal(12345, i, 2), gz = sd * normal(12345, i, 4) - v;
    const vr = Math.hypot(gx, gy, gz), sin = Math.sqrt(Math.min(1, Math.max(1e-12, 1 - (gx / vr) ** 2))), w = vr ** 0.6;
    const bAum = (A0 / vr) ** 0.2 * 1e6, R = X * sin / bAum, C = R >= r[r.length - 1] ? cum[cum.length - 1] : interp(R, r, cum);
    num += w * Math.min(1, bAum * C / (X * sin)); den += w;
  }
  const val = num / den;
  IVDW.set(key, val);
  return val;
}

/** Everything about the collisions of one molecule (reference rate_info). */
export function rateInfo(gas, p, T, v, d, model = 'measured', vI = null, L = L_GRATING, mass = M_C70_U, strength = 1) {
  if (gas === 'none' || !(p > 0)) return { p0: null, n_complete: 0, n_eff: 0, n_sim: 0, kappa: kappa(d, v, L, mass), I_vdw: 0, rate_model_per_ms: 0, rate_vdw_per_ms: 0, flight_ms: 2 * L / v * 1e3 };
  const p0 = p0Model(gas, T, v, model, L, strength), nc = p / p0, vi = vI ?? v;
  const iv = model === 'vdw' ? IVdw(gas, T, vi, pathSeparation(d, vi, L, mass), strength) : 0, ne = nc * (1 - iv), k = kappa(d, v, L, mass);
  return { p0, n_complete: nc, n_eff: ne, n_sim: k * ne, kappa: k, I_vdw: iv, density_m3: numberDensity(p, T), rate_model_per_ms: nc / (2 * L / v * 1e3),
    rate_vdw_per_ms: collisionRate(gas, p, T, v, strength) * 1e-3, flight_ms: 2 * L / v * 1e3 };
}

/** Localisation (decoherence) rate F(Δx) = Γ_tot (1 − η(Δx)) for the eikonal van der Waals model (Δx in nm), per second. */
export function decoherenceRateVdw(gas, p, T, v, dxNm, strength = 1) {
  const { r, eta } = etaVdwUniversal(), Gtot = collisionRate(gas, p, T, v, strength), b = bA(gas, v);   // b_A at the beam speed
  const rt = dxNm / b, e = rt >= r[r.length - 1] ? eta[eta.length - 1] : interp(rt, r, eta);
  return Gtot * (1 - e);
}

// ---------------------------------------------------------------- localisation rate in the isotropic-scattering limit
// For gas particles scattering elastically and isotropically off the molecule (the limit of Joos & Zeh 1985 and of the
// Hornberger–Sipe master equation, 2003), averaging e^{i(k − k′)·Δx} over incoming and outgoing directions gives
// η(Δx) = sinc²(kΔx), so F(Δx) = Γ_tot [1 − ⟨sinc²(kΔx)⟩], with k = m_gas v_rel/ħ averaged over the collisions
// (rate-weighted, v_rel^(3/5) as in Eq. 6). F ≈ Γ_tot ⟨k²⟩Δx²/3 for Δx ≪ λ_th and F → Γ_tot for Δx ≫ λ_th.
const KSAMPLES = new Map();
export function collisionWavenumbers(gas, T, v, n = 4000) {   // k (1/nm) and rate weights of the colliding gas molecules
  const key = [gas, T, v].join('/');
  if (KSAMPLES.has(key)) return KSAMPLES.get(key);
  const sd = vThermal(gas, T) / Math.SQRT2, m = GASES[gas].m * AMU, k = new Float64Array(n), w = new Float64Array(n);
  let sw = 0;
  for (let i = 0; i < n; i++) {
    const vr = Math.hypot(sd * normal(777, i, 0), sd * normal(777, i, 2), sd * normal(777, i, 4) - v);
    k[i] = m * vr / HBAR * 1e-9; w[i] = vr ** 0.6; sw += w[i];
  }
  for (let i = 0; i < n; i++) w[i] /= sw;
  const out = { k, w };
  KSAMPLES.set(key, out);
  return out;
}
export function etaIsotropic(gas, T, v, dxNm) {
  const { k, w } = collisionWavenumbers(gas, T, v);
  let s = 0;
  for (let i = 0; i < k.length; i++) { const a = k[i] * dxNm, sinc = a < 1e-6 ? 1 - a * a / 6 : Math.sin(a) / a; s += w[i] * sinc * sinc; }
  return s;
}
/** Localisation rate F(Δx) (1/s) in the isotropic-scattering limit; Γ_tot is the Eq. 6 collision rate. */
export const decoherenceRateIsotropic = (gas, p, T, v, dxNm, strength = 1) => collisionRate(gas, p, T, v, strength) * (1 - etaIsotropic(gas, T, v, dxNm));
/** Same for the Gaussian teaching model, η = exp(−Δx²/8ℓ²) with ℓ in µm and Δx in nm. */
export const decoherenceRateGauss = (gas, p, T, v, dxNm, ell = ELL_REF, strength = 1) => collisionRate(gas, p, T, v, strength) * (1 - etaGauss(dxNm * 1e-3, ell));
