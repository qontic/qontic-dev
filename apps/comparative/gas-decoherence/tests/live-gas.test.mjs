// 2.5.0: the collisions of the molecule in view are made by the gas drawn on the stage (js/physics/live-gas.js).
// L1: the strikes are Poisson with the model's mean n̄ and uniform over the flight, for the gas as the stage draws it.
// L2: clicks of molecules whose collisions come from the drawn gas show the predicted visibility, like those of the engine's own draws.
import assert from 'node:assert/strict';
import { captureRadius, sweep } from '../js/physics/live-gas.js';
import { parseParams, setupFrom, predict, nsimFn } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { uniform, normal } from '../js/physics/numerics.js';

// the gas as GasField.configure makes it: uniform places, isotropic directions, speeds speed·sqrt(−ln(1 − 0.999u))
function gas(n, speed, seed) {
  let k = 0; const r = () => uniform(seed, k++, 7), G = { n, x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n) };
  for (let i = 0; i < n; i++) { const a = 2 * Math.PI * r(), sp = speed * Math.sqrt(-Math.log(1 - 0.999 * r())); G.x[i] = r(); G.y[i] = r(); G.vx[i] = sp * Math.cos(a); G.vy[i] = sp * Math.sin(a); }
  return G;
}
const step = (G, dt, W, H) => { for (let i = 0; i < G.n; i++) { G.x[i] = ((G.x[i] + G.vx[i] * dt / W) % 1 + 1) % 1; G.y[i] = ((G.y[i] + G.vy[i] * dt / H) % 1 + 1) % 1; } };
const W = 730, H = 700, T = 9;
const lcg = seed => { let a = seed >>> 0 || 1; return () => (a = (a * 1664525 + 1013904223) >>> 0) / 4294967296; };
/** One flight: the molecule crosses the stage in T seconds on the path y(s); returns [[s, vy of the striker], …]. */
function flight(G, nbar, y, dt, rnd) {
  const out = [], skip = new Set(), pvx = W / T;
  for (let t = 0; t < T - 1e-9; ) {
    const h = Math.min(dt * (0.5 + rnd()), T - t), s0 = t / T, s1 = (t + h) / T, py0 = y(s0) * H, pvy = (y(s1) * H - py0) / h;
    step(G, h, W, H);
    const R = captureRadius(G, W, H, pvx, pvy, nbar, T);
    for (const [tt, i] of sweep(G, W, H, h, s0 * W, py0, pvx, pvy, R, skip)) { out.push([(t + tt) / T, G.vy[i]]); skip.add(i); }
    t += h;
  }
  return out;
}

{ // L1
  const rows = [];
  for (const [n, nbar, dt] of [[368, 0.72, 1 / 30], [147, 0.29, 1 / 12], [1472, 2.9, 1.5]]) {
    const G = gas(n, 390, 11 + n), M = 2000, counts = [], times = []; const rnd = lcg(77 + n);
    for (let m = 0; m < M; m++) { const y0 = 0.2 + 0.6 * rnd(), sl = 0.2 * (rnd() - 0.5); const hs = flight(G, nbar, s => y0 + sl * s, dt, rnd); counts.push(hs.length); for (const [s] of hs) times.push(s); }
    const mean = counts.reduce((a, c) => a + c, 0) / M, vr = counts.reduce((a, c) => a + (c - mean) ** 2, 0) / (M - 1);
    const z = (mean - nbar) / Math.sqrt(nbar / M), tm = times.reduce((a, c) => a + c, 0) / times.length, zt = (tm - 0.5) / (Math.sqrt(1 / 12) / Math.sqrt(times.length));
    times.sort((a, b) => a - b); const ks = Math.max(...times.map((t, i) => Math.max(Math.abs((i + 1) / times.length - t), Math.abs(i / times.length - t)))) * Math.sqrt(times.length);
    assert(Math.abs(z) < 3.5, `n = ${n}: mean ${mean} vs ${nbar} (z = ${z})`);
    assert(Math.abs(vr / mean - 1) < 0.12, `n = ${n}: variance/mean ${vr / mean}`);
    assert(Math.abs(zt) < 3.5 && ks < 1.63, `n = ${n}: times not uniform (mean z = ${zt}, KS √N·D = ${ks})`);
    rows.push(`${n} gas molecules, n̄ = ${nbar}: mean ${mean.toFixed(3)} (z = ${z.toFixed(2)}), variance/mean ${(vr / mean).toFixed(3)}, strike times KS √N·D = ${ks.toFixed(2)}`);
  }
  console.log(`PASS  L1-strikes: 2,000 flights each; ${rows.join('; ')} (limits |z| < 3.5, 1 ± 0.12, 1.63)`);
}

{ // L2
  const { clickVisibility } = await import('../js/ui/plots.js');
  const prm = parseParams({ gas: 'CH4', p: 0.5 }), S = setupFrom(prm), nf = nsimFn(S, prm), pr = predict(S, prm), w = S.visWindow();
  const G = gas(368, 390, 5), xs = [], N = 3000; let k = 0, ncol = 0; const rnd = lcg(123);
  for (; xs.length < N; k++) {
    const dr = draws(S, 99, k, nf, prm.dv), y0 = 0.2 + 0.6 * rnd();
    const hs = flight(G, nf(dr.v), () => y0, 1 / 6, rnd);
    dr.times = hs.map(h => h[0]); dr.q = hs.map((h, j) => Math.abs(normal(99, k, 300 + 2 * j)) / (2 * S.ell) * (h[1] < 0 ? 1 : -1));
    const h = history(S, dr, { det: prm.det }); if (h.hit !== null && Math.abs(h.hit) < w) { xs.push(h.hit); ncol += dr.times.length; }
  }
  const v = clickVisibility(xs, S.d, pr.phase);
  assert(Math.abs(v.V - pr.V) < 3 * v.err, `V = ${v.V} ± ${v.err} vs predicted ${pr.V}`);
  console.log(`PASS  L2-clicks: ${N.toLocaleString('en-US')} clicks of ${k.toLocaleString('en-US')} molecules struck by the drawn gas (CH₄, 0.5 × 10⁻⁶ mbar): visibility ${v.V.toFixed(3)} ± ${v.err.toFixed(3)} vs predicted ${pr.V.toFixed(3)}; ${(ncol / N).toFixed(2)} collisions per click`);
}
