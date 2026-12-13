// The Talbot–Lau carpet: the beam's density along the flight, P(x, s), from the master equation (pure; no DOM).
// All G1 slits are lit incoherently and the gratings are periodic, so the beam is the slit-0 molecules repeated with
// period d: its density is the Fourier series P(x, s) ∝ Σ_n c_n(s) e^{2πinx/d}, with c_n the harmonics of the slit-0
// density ρ(x, x; s) (js/physics/master.js). The carpet grid (N = 384 over 16 periods) resolves the G1 packets and
// keeps the wrap-around of the periodic box out of the counted window. With gas, the localisation term
// −n̄[1 − η(x − x′)]ρ lowers each harmonic downstream of where the collisions happen; at s = 1 the contrast is V₀e^{−p/p₀}.
import { Setup } from './apparatus.js?v=2.14.1';
import { evolveRho, initialRho, density } from './master.js?v=2.14.1';
import { harmonics, NH } from './predict.js?v=2.14.1';

/** A carpet grid with the apparatus of S (same d, v, L, gratings, mass), N = 384 points over ±W. */
export function carpetSetup(S, { N = 384, W = 8 } = {}) {
  return new Setup({ d: S.d, v: S.v, L: S.L, open_frac: S.open_frac, g2_frac: S.g2_frac, src_sigma: S.src_sigma, ell: S.ell, smooth: S.smooth, screen: S.screen, mass: S.mass, N, W });
}

/**
 * Harmonics of the beam density at `steps` + 1 planes s = k/steps (k = steps/2 is just after G2), and the contrast
 * 2|c₁|/c₀ at each plane. nbar: collisions per flight; collisions: one molecule's unread collisions instead (with u).
 */
export function ensembleCarpet(S, { nbar = 0, ell = S.ell, steps = 120, nh = NH, u = null, collisions = [] } = {}) {
  const C = carpetSetup(S), s = new Float64Array(steps + 1), c = [], V = new Float64Array(steps + 1);
  const rho = initialRho(C, { u });
  const take = (k, r) => { const h = harmonics(C, density(C, r), nh); c[k] = h; V[k] = 2 * Math.hypot(h[1][0], h[1][1]) / h[0][0]; s[k] = k / steps; };
  take(0, rho);
  evolveRho(C, { nbar, ell, steps, rho, collisions, onStep: (sv, r) => take(Math.round(sv * steps), r) });
  return { s, c, V, setup: C };
}

/** Density image of a carpet over the counted window [−w, w]: rows (top = +w) × planes, each plane scaled to its maximum. */
export function carpetImage(carpet, w, rows = 220) {
  const { c, setup: C } = carpet, planes = c.length, img = new Float32Array(rows * planes);
  for (let k = 0; k < planes; k++) {
    let mx = 1e-300;
    for (let r = 0; r < rows; r++) {
      const x = w * (1 - 2 * r / (rows - 1)); let g = c[k][0][0];
      for (let n = 1; n < c[k].length; n++) { const a = 2 * Math.PI * n * x / C.d; g += 2 * (c[k][n][0] * Math.cos(a) - c[k][n][1] * Math.sin(a)); }
      img[r * planes + k] = Math.max(0, g); mx = Math.max(mx, g);
    }
    for (let r = 0; r < rows; r++) img[r * planes + k] /= mx;
  }
  return img;
}
