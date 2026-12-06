// The Talbot–Lau carpet and the contrast along the flight (js/physics/carpet.js). One id per check:
//   node tests/propagation.test.mjs P7-vacuum-contrast | P7-pressure-contrast   (no id: all)
// Exit 0: pass; 1: fail; 3: unknown id.
import { parseParams, setupFrom, predict, nsimFn } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { ensembleCarpet } from '../js/physics/carpet.js';
import { clickVisibility } from '../js/ui/plots.js';
import { visibility, g3Scan } from '../js/physics/predict.js';
import { etaGauss, pathSeparation, gPath, rateInfo, kappa } from '../js/physics/scattering.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };

const CHECKS = {
  // without gas the carpet's contrast at the G3 plane is the Talbot–Lau prediction (screen and G3 mask scan)
  'P7-vacuum-contrast'() {
    const prm = parseParams({ gas: 'none' }), S = setupFrom(prm), pred = predict(S, prm), K = ensembleCarpet(S, { nbar: 0, steps: 120 });
    const V1 = K.V[120], scan = g3Scan(S, K.c[120]).Vs, e1 = Math.abs(V1 / pred.V0 - 1), e2 = Math.abs(scan / pred.scan.Vs0 - 1);
    const mid = K.V[60], quarter = K.V[90];
    return say(e1 < 0.02 && e2 < 0.02, 'P7-vacuum-contrast', `carpet (master equation, 384-point grid, 120 planes) at the G3 plane: screen contrast ${(100 * V1).toFixed(2)} % vs Talbot–Lau prediction ${(100 * pred.V0).toFixed(2)} % (${(100 * e1).toFixed(2)} %), G3-scan contrast ${(100 * scan).toFixed(2)} % vs ${(100 * pred.scan.Vs0).toFixed(2)} % (${(100 * e2).toFixed(2)} %; measured 39.2 %); first-harmonic ratio 2|c₁|/c₀ just after G2 ${mid.toFixed(2)} (the narrow G2 slits), at s = ¾ ${quarter.toFixed(3)} (a fractional Talbot plane) (limit 2 %)`);
  },

  // with gas: the carpet at the G3 plane, the clicks, and one molecule's own fringes downstream of a collision
  'P7-pressure-contrast'() {
    const out = []; let ok = true;
    for (const p of [0.4, 0.8, 1.6]) {
      const prm = parseParams({ gas: 'CH4', p }), S = setupFrom(prm), pred = predict(S, prm), nb = nsimFn(S, prm)(S.v);
      const V0 = predict(S, parseParams({ gas: 'none' })).V0, p0 = rateInfo('CH4', p, prm.T, S.v, S.d, prm.model).p0, expect = V0 * Math.exp(-p / p0);
      const K = ensembleCarpet(S, { nbar: nb, steps: 60 }), Vc = K.V[60];   // 60 planes: the same contrast as 120 to 1e-6
      const xs = []; for (let k = 0; xs.length < 10000; k++) { const h = history(S, draws(S, 7070, k, nsimFn(S, prm), prm.dv), { det: prm.det }); if (h.hit !== null) xs.push(h.hit); }
      const v = clickVisibility(xs, S.d, pred.phase), z = (v.V - expect) / v.err;
      ok = ok && Math.abs(Vc / expect - 1) < 0.01 && Math.abs(z) < 3;
      out.push(`p = ${p}: carpet ${(100 * Vc).toFixed(2)} %, V₀e^(−p/p₀) = ${(100 * expect).toFixed(2)} %, 10,000 clicks ${(100 * v.V).toFixed(1)} ± ${(100 * v.err).toFixed(1)} % (z = ${z.toFixed(2)})`);
    }
    // one molecule, one unread collision at s: downstream its own fringe contrast is multiplied by |γ| = η(ξ g(s))
    const S = setupFrom(parseParams({ gas: 'CH4', p: 0.5 })), xi = pathSeparation(S.d, S.v, S.L, S.mass), drops = [];
    const base = ensembleCarpet(S, { u: 0.05, steps: 60 }).V[60];
    for (const s of [0.03, 0.1, 0.95]) {
      const V = ensembleCarpet(S, { u: 0.05, steps: 60, collisions: [s] }).V[60], g = etaGauss(xi * gPath(s), S.ell);
      ok = ok && Math.abs(V / base - g) < 0.02; drops.push(`s = ${s}: ${(V / base).toFixed(3)} vs |γ| = ${g.toFixed(3)}`);
    }
    return say(ok, 'P7-pressure-contrast', `${out.join('; ')} (limits: carpet within 1 %, clicks within 3σ); one molecule's fringe contrast after one unread collision, relative to none: ${drops.join(', ')} (limit 0.02)`);
  },
};

const ids = process.argv.slice(2).filter(a => a.startsWith('P'));
if (ids.some(id => !CHECKS[id])) { console.log(`unknown id: ${ids.filter(id => !CHECKS[id]).join(', ')} (known: ${Object.keys(CHECKS).join(', ')})`); process.exit(3); }
let ok = true;
for (const id of ids.length ? ids : Object.keys(CHECKS)) ok = CHECKS[id]() && ok;
process.exit(ok ? 0 : 1);
