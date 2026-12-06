// Independent cross-checks against Hornberger et al., PRL 90, 160401 (2003), https://doi.org/10.1103/PhysRevLett.90.160401
// (C₇₀ through a Talbot–Lau interferometer in methane, 117 m/s, 300 K).   node tests/hornberger2003.test.mjs
// H1  p₀ from the published Fig. 2 points alone (log-linear fit) lies within the paper's 0.81 ± 0.12 × 10⁻⁶ mbar.
// H2  the authors' full theory p₀ (predictive, not fitted) used by the engine gives V/V₀ that follows Fig. 2:
//     every point with an error bar within 2σ, and an rms deviation of at most 0.04 over all 17 points.
// H3  without gas the model's G3-scan contrast (what the experiment measured through G3's mask) matches the paper's 39 %;
//     the contrast on an ideal screen is higher (56.5 %), which is why the app shows 57 % and the paper 39 %.
import assert from 'node:assert/strict';
import { parseParams, setupFrom, predict } from '../js/physics/engine.js';
import { FIG2, FIG2_FIT, GASES } from '../js/physics/constants.js';

const run = q => { const p = parseParams(q); return predict(setupFrom(p), p, 101); };
const say = (id, msg) => console.log(`PASS  ${id}: ${msg}`);

{ // H1
  const pts = FIG2.map(([p, v]) => [p, Math.log(v)]), n = pts.length;
  const mx = pts.reduce((a, [x]) => a + x, 0) / n, my = pts.reduce((a, [, y]) => a + y, 0) / n;
  const slope = pts.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / pts.reduce((a, [x]) => a + (x - mx) ** 2, 0);
  const p0 = -1 / slope, { p0: paper, dp0 } = GASES.CH4;
  assert.ok(Math.abs(p0 - paper) <= dp0, `H1: fitted p0 ${p0} outside ${paper} ± ${dp0}`);
  say('H1', `p₀ from Fig. 2 = ${p0.toFixed(3)} × 10⁻⁶ mbar against ${paper} ± ${dp0} (paper)`);
}
{ // H2
  let ss = 0, worst = 0;
  for (const [p, V, hi, lo] of FIG2) {
    const model = run({ gas: 'CH4', p, model: 'theory' }).ratio, data = V / FIG2_FIT.V0, d = model - data;
    ss += d * d;
    if (hi) { const s = (hi - lo) / 2 / FIG2_FIT.V0; worst = Math.max(worst, Math.abs(d) / s); assert.ok(Math.abs(d) <= 2 * s, `H2: p = ${p}: model ${model.toFixed(3)} data ${data.toFixed(3)} ± ${s.toFixed(3)}`); }
  }
  const rms = Math.sqrt(ss / FIG2.length);
  assert.ok(rms <= 0.04, `H2: rms ${rms}`);
  say('H2', `V/V₀ with the authors' theory p₀ (${GASES.CH4.p0th}) against Fig. 2: rms ${rms.toFixed(3)}, worst point with an error bar ${worst.toFixed(2)}σ`);
}
{ // H3
  const r = run({ gas: 'none', p: 0 }), g3 = r.scan.Vs0, paper = FIG2_FIT.V0 / 100;
  assert.ok(Math.abs(g3 - paper) <= 0.02, `H3: G3-scan contrast ${g3} vs ${paper}`);
  assert.ok(Math.abs(r.V0 - 0.565) <= 0.001, `H3: screen contrast ${r.V0}`);
  say('H3', `no gas: G3-scan contrast ${(100 * g3).toFixed(1)} % against ${FIG2_FIT.V0} % (paper's fit); ideal screen ${(100 * r.V0).toFixed(1)} %`);
}
