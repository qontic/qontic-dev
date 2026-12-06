// The Many Worlds fork tree (js/physics/record-tree.js and js/render/fork-layout.js). One id per check:
//   node tests/fork-tree.test.mjs P6-weights | P6-invariance | P6-angle | P10-stem | P10-count   (no id: all)
// Exit 0: pass; 1: fail; 3: unknown id.
import { parseParams, setupFrom, predict, recordHarmonics, binProbabilities, nsimFn } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { MoleculeRecord } from '../js/record.js';
import { recordTree, stemSteps, branchCount, branchCountText } from '../js/physics/record-tree.js';
import { layoutStem } from '../js/render/fork-stem.js';
import { layoutForks, measuredOpening, forkAngle } from '../js/render/fork-layout.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };
const model = raw => { const prm = parseParams(raw), S = setupFrom(prm), pred = predict(S, prm); return { prm, S, pred, R: recordHarmonics(S, prm, 4) }; };

const CHECKS = {
  // every level of the fully expanded tree, and of the laid-out forks (aggregated branches included), sums to 1
  'P6-weights'() {
    const out = []; let worst = 0;
    for (const [p, bins, molecules] of [[0.5, 8, 2], [1.5, 16, 2], [0.8, 4, 3]]) {
      const { S, pred, R } = model({ gas: 'CH4', p }), T = recordTree(S, pred, R, { bins, molecules });
      let level = [{ path: [], weight: 1 }];
      for (let d = 1; d <= T.depth; d++) {
        level = level.flatMap(n => T.children(n.path, n).map((c, i) => ({ path: [...n.path, i], weight: c.weight })));
        worst = Math.max(worst, Math.abs(level.reduce((a, n) => a + n.weight, 0) - 1));
      }
      const L = layoutForks(T, { maxDepth: T.depth, thickness: 40, minThickness: 0.6 });
      for (let d = 1; d <= T.depth; d++) {
        const segs = L.segments.filter(s => s.depth === d), parents = new Set(segs.map(s => s.path.slice(0, -1).join(',')));
        const expected = L.segments.filter(s => s.depth === d - 1 && parents.has(s.path.join(','))).reduce((a, s) => a + s.weight, d === 1 ? 1 : 0);
        worst = Math.max(worst, Math.abs(segs.reduce((a, s) => a + s.weight, 0) - expected));
      }
      out.push(`p = ${p}, ${bins} bins, ${molecules} molecules: ${level.length.toLocaleString('en-US')} histories, ${L.segments.length} segments drawn`);
    }
    return say(worst < 1e-12, 'P6-weights', `${out.join('; ')}; largest deviation of a level sum from 1 (drawn levels: from their parents' weight) ${worst.toExponential(1)} (limit 1e-12)`);
  },

  // the global histogram and its theory do not depend on the bins of the tree or on a selection
  'P6-invariance'() {
    const { prm, S, pred, R } = model({ gas: 'CH4', p: 0.8 }), w = S.visWindow(), nf = nsimFn(S, prm);
    const rec = new MoleculeRecord({ seed: 3 });
    for (let i = 0; i < 3000; i++) rec.land(rec.add(history(S, draws(S, 3, rec.next, nf, prm.dv), { det: prm.det }), { tEmit: i, flight: 0 }), i);
    const hist = Array.from(rec.histogram(32, w)), theory = Array.from(binProbabilities(S, pred, R, 'all', 32));
    let worst = 0;
    for (const bins of [4, 8, 16, 32]) {
      const T = recordTree(S, pred, R, { bins, molecules: 2 }), m = T.marginal(), g = binProbabilities(S, pred, R, 'all', bins);
      m.forEach((v, b) => { worst = Math.max(worst, Math.abs(v - g[b])); });
      const coarse = Array.from({ length: bins }, (_, b) => theory.slice(b * 32 / bins, (b + 1) * 32 / bins).reduce((a, x) => a + x, 0));   // 32 → K
      coarse.forEach((v, b) => { worst = Math.max(worst, Math.abs(v - g[b])); });
      layoutForks(T, { maxDepth: 4 });   // laying out and "selecting" (a path to highlight) never touch the record or the prediction
    }
    const same = JSON.stringify(Array.from(rec.histogram(32, w))) === JSON.stringify(hist) && JSON.stringify(Array.from(binProbabilities(S, pred, R, 'all', 32))) === JSON.stringify(theory);
    return say(worst < 1e-12 && same, 'P6-invariance', `tree screen marginal Σ_k w_k P_k = global prediction and 32-bin theory coarse-grained = K-bin theory for K = 4, 8, 16, 32 (largest difference ${worst.toExponential(1)}); 3,000-molecule histogram and theory identical after building and laying out four trees: ${same}`);
  },

  // the opening of every drawn fork is arccos|γ|: R₁ = V/V₀ at the record split, π/2 at the screen split
  'P6-angle'() {
    const out = []; let worst = 0;
    for (const p of [0.1, 0.5, 0.8, 2.0]) {
      const { S, pred, R } = model({ gas: 'CH4', p }), T = recordTree(S, pred, R, { bins: 8, molecules: 2 }), L = layoutForks(T, { maxDepth: 4, thickness: 400, minThickness: 0.01 });
      for (const f of L.forks.filter(f => f.angles.length >= 2)) {
        const m = measuredOpening(L.segments, f.path), th = forkAngle(T.gamma(f.path));
        worst = Math.max(worst, Math.abs(m / th - 1));
      }
      out.push(`p = ${p}: |γ| = R₁ = ${T.recordOverlap.toFixed(3)} → record fork ${(forkAngle(T.recordOverlap) * 180 / Math.PI).toFixed(1)}°`);
    }
    return say(worst < 0.01, 'P6-angle', `${out.join('; ')}; screen forks 90° (orthogonal records); largest relative deviation of a measured opening from arccos|γ| ${worst.toExponential(1)} (limit 1 %)`);
  },

  // The followed history as a stem (js/render/fork-stem.js): at every split the followed child runs straight along the stem,
  // the gas-record fork opens by arccos R₁ (within 1 %), the screen fan spans 90°, and the conditional weights sum to 1.
  'P10-stem'() {
    let worstAngle = 0, worstSum = 0, worstStraight = 0, worstFan = 0, splits = 0, bad = []; const shown = [];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const p of [0, 0.1, 0.5, 1.5]) for (const K of [4, 8, 16]) {
      const { S, pred, R } = model({ gas: 'CH4', p }), T = recordTree(S, pred, R, { bins: K, molecules: 3 }), want = Math.acos(Math.min(1, T.recordOverlap));
      const live = T.classes.map((c, k) => k).filter(k => T.classes[k].weight > 0);
      const records = [0, 1, 2, 3].map(() => { const k = live[Math.floor(rnd() * live.length)]; return [k, Math.floor(rnd() * K)]; });
      const steps = stemSteps(T, records), L = layoutStem(steps, { stemLength: 1, sideLength: 0.72 });
      if (steps.length !== 8) bad.push(`p = ${p}, K = ${K}: ${steps.length} steps for 4 molecules`);
      steps.forEach((step, s) => {
        const kids = L.segments.filter(g => g.step === s && !g.bush), stem = kids.filter(g => g.stem), sum = kids.reduce((a, g) => a + g.weight, 0);
        if (stem.length !== 1) bad.push(`step ${s}: ${stem.length} followed children`);
        if (kids.length !== (step.kind === 'record' ? T.classes.length : K)) bad.push(`step ${s}: ${kids.length} children laid out`);
        worstStraight = Math.max(worstStraight, Math.abs(stem[0].angle), Math.abs(stem[0].y1 - stem[0].y0)); worstSum = Math.max(worstSum, Math.abs(sum - 1));
        const angles = kids.map(g => g.angle), opening = Math.max(...angles) - Math.min(...angles);
        if (step.kind === 'record') { const d = want < 1e-9 ? opening : Math.abs(opening - want) / want; worstAngle = Math.max(worstAngle, d); }
        else worstFan = Math.max(worstFan, Math.abs(opening - Math.PI / 2));
        if (Math.abs(L.nodes[s + 1][0] - (s + 1)) > 1e-12 || Math.abs(L.nodes[s + 1][1]) > 1e-12) bad.push(`step ${s}: the stem does not advance by one length`);
        splits++;
      });
      if (K === 8) shown.push(`p = ${p}: arccos R₁ = ${(want * 180 / Math.PI).toFixed(1)}°`);
    }
    const ok = !bad.length && worstStraight < 1e-12 && worstSum < 1e-12 && worstFan < 1e-12 && worstAngle < 0.01;
    return say(ok, 'P10-stem', `${splits} splits on stems of four molecules (p = 0, 0.1, 0.5, 1.5 × 10⁻⁶ mbar CH₄; 4, 8, 16 bins): followed child along the stem (largest deviation ${worstStraight.toExponential(0)}); `
      + `record fork = arccos R₁ (largest relative deviation ${worstAngle.toExponential(1)}, limit 1 %; ${shown.join(', ')}); screen fan 90° (deviation ${worstFan.toExponential(0)}); conditional weights sum to 1 (${worstSum.toExponential(0)})${bad.length ? '; ' + bad.slice(0, 3).join('; ') : ''}`);
  },

  // The branch count is (branches per molecule)^molecules exactly: 4K with gas (K screen bins × 4 gas-record classes), K without
  // gas; it equals the resolved record histories, and every detection multiplies it by the branches per molecule.
  'P10-count'() {
    const out = [], bad = [];
    for (const p of [0.5, 0]) for (const K of [4, 8, 16, 32]) {
      const { S, pred, R } = model({ gas: 'CH4', p }), T = recordTree(S, pred, R, { bins: K, molecules: 2 }), per = p > 0 ? 4 * K : K;
      if (branchCount(T, 1).perMolecule !== per) bad.push(`p = ${p}, K = ${K}: ${branchCount(T, 1).perMolecule} branches per molecule, expected ${per}`);
      for (const n of [0, 1, 2, 3]) if (branchCount(T, n).exact !== BigInt(per) ** BigInt(n)) bad.push(`p = ${p}, K = ${K}, n = ${n}: count ${branchCount(T, n).exact}`);
      for (let n = 0; n < 40; n++) {
        const a = branchCount(T, n), b = branchCount(T, n + 1);
        if (a.exact !== null && b.exact !== null && b.exact !== a.exact * BigInt(per)) bad.push(`p = ${p}, K = ${K}: ${n} → ${n + 1} does not multiply by ${per}`);
        if (Math.abs(b.log10 - a.log10 - Math.log10(per)) > 1e-9) bad.push(`p = ${p}, K = ${K}: log10 step ${n}`);
      }
      const big = branchCount(T, 3000), digits = Math.floor(3000 * Math.log10(per) + 1e-9) + 1;
      if (big.exponent + 1 !== digits) bad.push(`p = ${p}, K = ${K}: ${big.exponent + 1} digits for 3,000 molecules, expected ${digits}`);
      if (p > 0 && K === 8) out.push(`${per} per molecule: 2 molecules ${branchCountText(branchCount(T, 2)).text} (resolved histories ${((4 * K) ** 2).toLocaleString('en-US')}), 3,000 molecules ${branchCountText(big).text}`);
      if (p === 0 && K === 8) out.push(`no gas: ${per} per molecule`);
    }
    const fake = { classes: [{ weight: 0.5, bins: Array(16).fill(1 / 16) }, { weight: 0.5, bins: Array(16).fill(1 / 16) }] };
    for (const [n, want] of [[0, '1'], [2, '1,024'], [4, '1,048,576'], [9, '35,184,372,088,832'], [10, '1.1 × 10^15']]) if (branchCountText(branchCount(fake, n)).text !== want) bad.push(`32^${n}: "${branchCountText(branchCount(fake, n)).text}", expected "${want}"`);
    return say(!bad.length, 'P10-count', `count = (branches per molecule)^molecules, exact up to 15 digits, multiplied by the branches per molecule at each detection, the same text as the eraser's (1,024 … 1.1 × 10^15): ${out.join('; ')}${bad.length ? '; ' + bad.slice(0, 4).join('; ') : ''}`);
  },
};

const ids = process.argv.slice(2).filter(a => a.startsWith('P'));
if (ids.some(id => !CHECKS[id])) { console.log(`unknown id: ${ids.filter(id => !CHECKS[id]).join(', ')} (known: ${Object.keys(CHECKS).join(', ')})`); process.exit(3); }
let ok = true;
for (const id of ids.length ? ids : Object.keys(CHECKS)) ok = CHECKS[id]() && ok;
process.exit(ok ? 0 : 1);
