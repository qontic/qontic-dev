// The points of Fig. 2 of Chapman et al. 1995 (js/data/chapman1995_fig2.js) against the model. Run: node tests/paper-data.test.mjs
// The figure gives 5 % of the atoms no photon and 18 % two; nothing is fitted here.
import { FIG2 } from '../js/data/chapman1995_fig2.js';
import * as E from '../js/physics/engine.js';
import * as M from '../js/model.js';
let failed = 0; const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) failed++; };
const P = FIG2.points, Q = P.filter(([d]) => d >= 0);
ok(P.length === 92 && Q.length === 85 && P.every((r) => r.length === 3 && r.every(Number.isFinite) && r[2] > 0.015 && r[2] < 0.045), `${P.length} points, ${Q.length} with d >= 0, error bars 0.015 to 0.045`);
const step = P.slice(1).map((r, i) => r[0] - P[i][0]), gaps = step.filter((s) => s > 0.04);
ok(step.every((s) => s > 0) && gaps.length === 1 && step.filter((s) => s < 0.04).every((s) => Math.abs(s - 0.0227) < 0.006), `the laser positions are evenly spaced, 0.0227 apart, with one gap (${gaps.map((g) => g.toFixed(3))}) where the figure has no marker`);
const pn = E.photonNumberPmf(M.setup({ kind: 'chapman' }).dist); ok(Math.abs(pn[0] - 0.05) < 0.001 && Math.abs(pn[1] - 0.77) < 0.001 && Math.abs(pn[2] - 0.18) < 0.001, `photon numbers of the 1995 fit: ${[0, 1, 2].map((n) => (100 * pn[n]).toFixed(1)).join(', ')} % for 0, 1, 2`);
const rms = (f) => Math.sqrt(Q.reduce((a, [d, V, e]) => a + ((V - f(Math.max(d, 1e-4))) / e) ** 2, 0) / Q.length), fit = M.setup({ kind: 'chapman' }), one = M.setup({ kind: 'fixed', n: 1 }), a = rms(fit.Vof), b = rms(one.Vof);
ok(Math.abs(a - 1.0) < 0.1, `text: the points lie ${a.toFixed(2)} error bars (rms) from the curve of the 1995 fit`);
ok(Math.abs(b - 2.1) < 0.1, `text: ${b.toFixed(2)} error bars from the curve for one photon`);
const mean = Q.reduce((s, [d, V]) => s + V - fit.Vof(Math.max(d, 1e-4)), 0) / Q.length; ok(Math.abs(mean) < 0.005, `no offset: the mean of points minus curve is ${mean.toFixed(4)}`);
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
