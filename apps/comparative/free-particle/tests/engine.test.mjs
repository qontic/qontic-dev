// Physics checks for the Free Particle engine (js/free-particle.js), run with: node tests/engine.test.mjs
// The engine is a classic browser script; it is loaded here in a bare VM context.
import vm from 'node:vm';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const noop = () => {};
const ctx = {
  MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} },
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, readyState: 'loading', documentElement: { dataset: {} } },
  console, Math, requestAnimationFrame: noop, localStorage: { getItem: () => null, setItem: noop }, performance: { now: () => 0 }, setTimeout: noop,
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(here + 'js/free-particle.js', 'utf8') +
  '\n;globalThis.__e = { fp, fpPsi2D, fpBohmianVelocity2D, fpDetectorSectionProbabilities, fpUpdatePhysics, fpArrivalCurrent, fpSampleArrivalTime, fpWindowProbability, fpAbsorbFactorX, fpDetectorDepthX, HB: FP_HBAR_EV_FS, M: FP_MASS_EV };', ctx);
const { fp, fpPsi2D, fpBohmianVelocity2D, fpDetectorSectionProbabilities, fpUpdatePhysics, fpArrivalCurrent, fpSampleArrivalTime, fpWindowProbability, fpAbsorbFactorX, fpDetectorDepthX, HB, M } = ctx.__e;

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) { pass++; console.log('ok  ', name, detail); } else { fail++; console.log('FAIL', name, detail); } };
const close = (a, b, rel) => Math.abs(a - b) <= rel * Math.abs(b);

fp.energy_eV = 1; fp.sigma0_nm = 2;
try { fpUpdatePhysics(); } catch (e) { /* DOM updates at the end are not needed here */ }

// 1. Electron at 1 eV: k, wavelength, group and phase velocity.
check('k = sqrt(2mE)/hbar = 5.1232 /nm', close(fp.k_nm, 5.1232, 1e-4), fp.k_nm.toFixed(4));
check('lambda = 1.2264 nm', close(2 * Math.PI / fp.k_nm, 1.2264, 1e-3));
check('v_group = 0.5931 nm/fs', close(fp.vGroupX_nm_fs, 0.5931, 1e-3));
check('v_phase = v_group / 2', close(fp.vPhase_nm_fs, fp.vGroupX_nm_fs / 2, 1e-9));

// 2. Spreading: second moment of |psi|^2 along x (absorber off) equals sigma0*sqrt(1+tau^2).
fp.absorbGamma_fs = 0;
for (const t of [0, 30, 62.8]) {
  const xbar = fp.x0_nm + fp.vGroupX_nm_fs * t;
  let w = 0, m1 = 0, m2 = 0;
  for (let x = xbar - 30; x <= xbar + 30; x += 0.01) {
    const p = fpPsi2D(x, 0, t); const d = p.re * p.re + p.im * p.im;
    w += d; m1 += d * x; m2 += d * x * x;
  }
  const sd = Math.sqrt(m2 / w - (m1 / w) ** 2);
  const tau = HB * t / (2 * M * fp.sigma0_nm ** 2);
  check(`width at t = ${t} fs`, close(sd, fp.sigma0_nm * Math.sqrt(1 + tau * tau), 1e-4), `${sd.toFixed(4)} nm`);
}
{ const tau = HB * 62.8 / (2 * M * 4); check('sigma(62.8 fs) = 2.702 nm for sigma0 = 2 nm', close(2 * Math.sqrt(1 + tau * tau), 2.702, 1e-3)); }

// 3. Guidance law: the app's velocity equals (hbar/m) Im(d_x psi / psi) from the wave function itself.
for (const [x, y, t] of [[-21, 3, 10], [-12, -6, 25], [5, 8, 60]]) {
  const h = 1e-5, a = fpPsi2D(x + h, y, t), b = fpPsi2D(x - h, y, t), p = fpPsi2D(x, y, t);
  const dre = (a.re - b.re) / (2 * h), dim = (a.im - b.im) / (2 * h);
  const imRatio = (dim * p.re - dre * p.im) / (p.re * p.re + p.im * p.im);
  check(`guidance v_x at (${x}, ${y}, ${t})`, close(fpBohmianVelocity2D(x, y, t).vx, (HB / M) * imRatio, 1e-5));
}

// 4. The detector damping changes only the size of psi, not its phase, so it leaves the guidance velocity unchanged.
{
  const x = fp.detectorX_nm, t = 80, h = 1e-5;
  const ratio = g => { fp.absorbGamma_fs = g; const a = fpPsi2D(x + h, 0, t), b = fpPsi2D(x - h, 0, t), p = fpPsi2D(x, 0, t);
    return (((a.im - b.im) * p.re - (a.re - b.re) * p.im) / (2 * h)) / (p.re * p.re + p.im * p.im); };
  check('damping does not change Im(d_x psi / psi)', close(ratio(0.02), ratio(0), 1e-4));
  fp.absorbGamma_fs = 0;
}

// 5. Equivariance: particles started with |psi(0)|^2 and moved by the guidance law stay |psi(t)|^2-distributed.
{
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const N = 4000, T = 62.8, dt = 0.2; const xs = [];
  for (let i = 0; i < N; i++) {
    let x = fp.x0_nm + fp.sigma0_nm * gauss();
    for (let t = 0; t < T - 1e-9; t += dt) {
      const v = s => fpBohmianVelocity2D(s, 0, t).vx;
      const k1 = v(x), k2 = fpBohmianVelocity2D(x + k1 * dt / 2, 0, t + dt / 2).vx, k3 = fpBohmianVelocity2D(x + k2 * dt / 2, 0, t + dt / 2).vx, k4 = fpBohmianVelocity2D(x + k3 * dt, 0, t + dt).vx;
      x += dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
    }
    xs.push(x);
  }
  const mean = xs.reduce((a, b) => a + b, 0) / N, sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / N);
  const tau = HB * T / (2 * M * fp.sigma0_nm ** 2), target = fp.sigma0_nm * Math.sqrt(1 + tau * tau);
  check('ensemble width follows sigma(t) (4000 particles, 3 standard errors)', Math.abs(sd - target) < 3 * target / Math.sqrt(2 * N), `${sd.toFixed(3)} vs ${target.toFixed(3)} nm`);
  check('ensemble centre moves at v_group', Math.abs(mean - (fp.x0_nm + fp.vGroupX_nm_fs * T)) < 3 * target / Math.sqrt(N), mean.toFixed(3));
}

// 6. Detector pixel weights are a probability distribution.
{
  const p = fpDetectorSectionProbabilities(80).secMass;
  check('pixel weights sum to 1', close(p.reduce((a, b) => a + b, 0), 1, 1e-9));
  check('pixel weights symmetric about y = 0', close(p[0], p[p.length - 1], 1e-6));
}

// 7. Orthodox arrival times: the current J(t) through the detector's front face is a probability density
//    (total 1, never negative here), and its times agree with the pilot-wave first crossings of that face.
{
  const xf = fp.detectorX_nm - fp.detectorW_nm;
  let total = 0, neg = 0;
  for (let t = 0; t <= 400; t += 0.05) { const j = fpArrivalCurrent(t); total += j * 0.05; if (j < 0) neg++; }
  check('integral of J(t) = 1', close(total, 1, 2e-3), total.toFixed(5));
  check('J(t) never negative', neg === 0);
  const N = 2000, ortho = [], pw = [];
  for (let i = 0; i < N; i++) ortho.push(fpSampleArrivalTime((i + 0.5) / N));
  let seed = 777; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const dt = 0.1;
  for (let i = 0; i < N; i++) {
    let x = fp.x0_nm + fp.sigma0_nm * gauss(), t = 0;
    while (x < xf && t < 400) {
      const v = (s, tt) => fpBohmianVelocity2D(s, 0, tt).vx;
      const k1 = v(x, t), k2 = v(x + k1 * dt / 2, t + dt / 2), k3 = v(x + k2 * dt / 2, t + dt / 2), k4 = v(x + k3 * dt, t + dt);
      const xn = x + dt * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
      if (xn >= xf) { t += dt * (xf - x) / (xn - x); x = xf; break; }
      x = xn; t += dt;
    }
    pw.push(t);
  }
  const stats = a => { const m = a.reduce((p, q) => p + q, 0) / a.length; return [m, Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / a.length)]; };
  const [mo, so] = stats(ortho), [mp, sp] = stats(pw);
  check('Orthodox and pilot-wave mean arrival times agree', Math.abs(mo - mp) < 3 * sp / Math.sqrt(N), `${mo.toFixed(2)} vs ${mp.toFixed(2)} fs`);
  check('Orthodox and pilot-wave spreads of arrival times agree', Math.abs(so - sp) < 3 * sp / Math.sqrt(2 * N), `${so.toFixed(2)} vs ${sp.toFixed(2)} fs`);
}

// 8. Many Worlds trigger: the window probability is exact and normalised (compare with a direct sum).
{
  for (const [E, s0] of [[1, 2], [1, 6], [4, 6], [0.3, 2]]) {
    fp.energy_eV = E; fp.sigma0_nm = s0; try { fpUpdatePhysics(); } catch (e) {}
    const lo = fp.detectorX_nm - fp.detectorW_nm, hi = fp.detectorX_nm + fp.detectorW_nm;
    let t = 0; while (fpWindowProbability(t) <= 0.02 && t < 2000) t += 0.05;
    const tau = HB * t / (2 * M * s0 * s0), sig = s0 * Math.sqrt(1 + tau * tau), xbar = fp.x0_nm + fp.vGroupX_nm_fs * t;
    let sum = 0; for (let x = lo; x <= hi; x += 0.001) sum += Math.exp(-((x - xbar) ** 2) / (2 * sig * sig)) / (Math.sqrt(2 * Math.PI) * sig) * 0.001;
    check(`branching at ${E} eV, sigma0 ${s0} nm: window probability 2 %`, t < 2000 && Math.abs(sum - 0.02) < 1e-3, `t = ${t.toFixed(1)} fs, P = ${(100 * sum).toFixed(2)} %`);
  }
  fp.energy_eV = 1; fp.sigma0_nm = 2; try { fpUpdatePhysics(); } catch (e) {}
}

// 9. Detector damping by depth: 1 before the window, falling across it, constant after; e^(-gamma*depth/v_group).
{
  fp.absorbGamma_fs = 0.02;
  const lo = fp.detectorX_nm - fp.detectorW_nm, hi = fp.detectorX_nm + fp.detectorW_nm, e = fp.absorbEdge_nm;
  check('no damping before the window', fpAbsorbFactorX(lo - e - 0.01) === 1);
  check('damping grows across the window', fpAbsorbFactorX(lo) > fpAbsorbFactorX(fp.detectorX_nm) && fpAbsorbFactorX(fp.detectorX_nm) > fpAbsorbFactorX(hi));
  check('depth across the window = its width plus the edges', close(fpDetectorDepthX(hi + e + 1), 2 * fp.detectorW_nm + e, 1e-12));
  check('amplitude after the window = exp(-gamma (2w + edge) / v_group)', close(fpAbsorbFactorX(hi + e + 1), Math.exp(-0.02 * (2 * fp.detectorW_nm + e) / fp.vGroupX_nm_fs), 1e-12));
  let mono = true, prev = 1; for (let x = lo - 3; x < hi + 3; x += 0.01) { const f = fpAbsorbFactorX(x); if (f > prev + 1e-15) mono = false; prev = f; }
  check('damping never increases with depth', mono);
  const ratio = t => { const x = fp.detectorX_nm; fp.absorbGamma_fs = 0.02; const d = fpPsi2D(x, 0, t); fp.absorbGamma_fs = 0; const u = fpPsi2D(x, 0, t); fp.absorbGamma_fs = 0.02; return Math.hypot(d.re, d.im) / Math.hypot(u.re, u.im); };
  check('damping does not depend on time', close(ratio(40), ratio(120), 1e-9), ratio(40).toFixed(4));
  fp.absorbGamma_fs = 0;
}

console.log(`# pass ${pass}`); console.log(`# fail ${fail}`);
if (fail) process.exit(1);
