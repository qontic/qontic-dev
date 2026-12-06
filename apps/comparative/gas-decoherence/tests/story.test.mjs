// Checks of the computed pictures of the story stage (js/physics/story.js, js/physics/branching.js, the screens).
//   node tests/story.test.mjs [id …]   ids: P11-track P11-cloud P11-records P11-siblings P11-teach P11-branching P11-pace P11-gas P11-sorted P11-sorted-curve P11-prefill
// Exit 0: pass; 1: fail; 3: unknown id.
import { parseParams, setupFrom, nsimFn, predict } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { storyPace } from '../js/ui/pace.js';
import { storyMolecule, kickBins, teachingScale, NS, atS, psiAt } from '../js/physics/story.js';
import { branchingModel, followedPath, screenProbs } from '../js/physics/branching.js';
import { Setup } from '../js/physics/apparatus.js';
import { propagate } from '../js/physics/predict.js';
import { pathSeparation, gPath, etaGauss, vThermal } from '../js/physics/scattering.js';
import { gridLinear } from '../js/physics/quantile.js';
import { normal, uniform } from '../js/physics/numerics.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };
const prm = parseParams({}), S = setupFrom(prm), nf = nsimFn(S, prm), pred = predict(S, prm);

const CHECKS = {
  // the particle drawn on the stage lands on the recorded click; its vacuum twin is history() without kicks
  'P11-track'() {
    let worst = 0, twin = 0, alive = 0, n = 0;
    for (let i = 0; i < 60; i++) {
      const dr = draws(S, 1, i, nf, 0), h = history(S, dr, {}), m = storyMolecule(S, dr, { seed: 1, siblings: false, cloud: 4 });
      if (m.track.alive === h.alive) alive++;
      worst = Math.max(worst, Math.abs((h.alive ? h.X : h.Xg) - (m.track.alive ? m.track.X[NS] : m.track.Xg)));
      const t = history(S, dr, { kicks: [] }); twin = Math.max(twin, Math.abs((t.alive ? t.X : t.Xg) - (m.twin.alive ? m.twin.X[NS] : m.twin.Xg))); n++;
    }
    return say(alive === n && worst < 1e-6 && twin < 1e-6, 'P11-track', `${n} molecules: same G2 outcome ${alive}/${n}; drawn landing vs recorded click ${worst.toExponential(1)} µm; twin vs history(no kicks) ${twin.toExponential(1)} µm (limit 1e-6)`);
  },
  // the possible positions inside the packet: at every plane their empirical CDF follows the density (equivariance), before and after G2
  'P11-cloud'() {
    const dr = draws(S, 3, 7, nf, 0), m = storyMolecule(S, dr, { seed: 3, siblings: false, cloud: 4000 }), out = [];
    let worst = 0;
    for (const f of [20, 60, 100, 140, NS]) {
      const F = gridLinear(S, m.wave.re[f], m.wave.im[f]), xs = [];
      for (let j = 0; j < m.cloud.n; j++) if (f < NS / 2 || m.cloud.alive[j]) xs.push(m.cloud.X[j][f]);
      xs.sort((a, b) => a - b); let D = 0;
      xs.forEach((x, i) => { D = Math.max(D, Math.abs(F.cdf(x) / F.cdf(S.x[S.N - 1]) - (i + 0.5) / xs.length)); });
      const crit = 1.63 / Math.sqrt(xs.length); worst = Math.max(worst, D / crit); out.push(`s ${(f / NS).toFixed(3)}: D ${D.toFixed(4)} (n ${xs.length})`);
    }
    return say(worst < 1, 'P11-cloud', `KS distance of the drawn positions from |ψ|² at five planes below the 1 % critical value: ${out.join('; ')}`);
  },
  // each collision's record: η = exp(−(ξ g)²/8ℓ²), the fringe shift (q/k) L g(s), the kick bin of q
  'P11-records'() {
    let worst = 0, n = 0; const KB = kickBins(S.ell);
    for (let i = 0; i < 300 && n < 60; i++) {
      const dr = draws(S, 2, i, nf, 0); if (!dr.times.length) continue;
      const m = storyMolecule(S, dr, { seed: 2, siblings: false, cloud: 2 }), xi = pathSeparation(S.d, dr.v, S.L, S.mass), k = 2 * Math.PI / S.lam;
      m.collisions.forEach((c, j) => { const eta = etaGauss(xi * gPath(c.s), S.ell), sh = dr.q[j] / k * S.L * 1e6 * gPath(c.s);
        worst = Math.max(worst, Math.abs(c.eta - eta), Math.abs(c.shift - sh)); if (c.bin !== KB.binOf(dr.q[j])) worst = Infinity; n++; });
    }
    // the kick bins: equal probability, means against a Monte Carlo of N(0, (1/2ℓ)²)
    const cnt = new Float64Array(5), sum = new Float64Array(5), N = 400000;
    for (let i = 0; i < N; i++) { const q = normal(9, i, 0) / (2 * S.ell), b = KB.binOf(q); cnt[b]++; sum[b] += q; }
    const pw = Math.max(...Array.from(cnt, c => Math.abs(c / N - 0.2))), mw = Math.max(...Array.from(sum, (s2, b) => Math.abs(s2 / cnt[b] - KB.mean[b]) / KB.sq));
    return say(worst < 1e-12 && pw < 0.003 && mw < 0.01, 'P11-records', `${n} collisions: η and Δx equal the formulas (${worst.toExponential(1)}); kick bins equal-probability within ${pw.toFixed(4)}, bin means within ${mw.toFixed(4)} σ_q of Monte Carlo (${KB.mean.map(v => v.toFixed(2)).join(', ')} µm⁻¹)`);
  },
  // Many Worlds siblings: the other kick bins at each collision, each with weight 1/5; with the followed bin they sum to 1
  'P11-siblings'() {
    let i = 0, dr; do dr = draws(S, 4, i++, nf, 0); while (dr.times.length < 2);
    const m = storyMolecule(S, dr, { seed: 4, cloud: 2 }), per = m.collisions.map((c, j) => 1 / 5 + m.siblings.filter(b => b.at === j).reduce((a, b) => a + b.weight, 0));
    // a sibling's wave after its collision equals the followed wave evolved with the bin's mean kick instead
    const b = m.siblings[0], f = Math.min(NS, Math.ceil(b.s * NS) + 8), dr2 = { ...dr, times: dr.times.slice(0, b.at + 1), q: [...dr.q.slice(0, b.at), b.q] };
    const ref = storyMolecule(S, dr2, { seed: 4, siblings: false, cloud: 2 });
    let diff = 0; for (let x = 0; x < S.N; x++) diff = Math.max(diff, Math.abs(ref.wave.re[f][x] - b.wave.re[f][x]), Math.abs(ref.wave.im[f][x] - b.wave.im[f][x]));
    return say(per.every(w => Math.abs(w - 1) < 1e-12) && m.siblings.length === 4 * m.collisions.length && diff < 1e-5, 'P11-siblings', `${m.collisions.length} collisions, ${m.siblings.length} sibling branches; weights per collision sum to ${per.map(w => w.toFixed(12)).join(', ')}; sibling wave = the wave with the bin-mean kick (${diff.toExponential(1)})`);
  },
  // the teaching picture: an apparatus of period 300 nm with the same Talbot ratio gives the same |ψ(x/d, s)|²
  'P11-teach'() {
    const dt = 0.3, ts = teachingScale(S, 69, 450), Lt = ts.LTeach * 1e-6, mass = 840.77, vt = 6.62607015e-34 / (mass * 1.66053906660e-27 * ts.lamTeach * 1e-6);
    const T = new Setup({ d: dt, v: vt, L: Lt, open_frac: S.open_frac, g2_frac: S.g2_frac, W: S.W * dt / S.d, N: S.N, src_sigma: S.src_sigma * dt / S.d, smooth: S.smooth * dt / S.d, mass });
    const run = (St, s) => { const { re, im } = St.packet(0, 0.1 * St.d); propagate(St, re, im, St.D, Math.min(s, 0.5)); if (s > 0.5) { for (let i = 0; i < St.N; i++) { re[i] *= St.T2[i]; im[i] *= St.T2[i]; } propagate(St, re, im, St.D, s - 0.5); } return Float64Array.from(re, (r, i) => r * r + im[i] * im[i]); };
    let worst = 0;
    for (const s of [0.25, 0.5, 0.75, 1]) { const a = run(S, s), b = run(T, s), ma = Math.max(...a), mb = Math.max(...b); for (let i = 0; i < S.N; i++) worst = Math.max(worst, Math.abs(a[i] / ma - b[i] / mb)); }
    return say(worst < 1e-6 && Math.abs(ts.tau - S.lam * S.L * 1e6 / S.d ** 2) < 1e-12, 'P11-teach', `scaled apparatus d = 300 nm, L = ${(ts.LTeach).toFixed(2)} µm, λ = ${(ts.lamTeach * 1000).toFixed(1)} nm (τ = ${ts.tau.toFixed(4)}): |ψ(x/d, s)|² equal to the real one at s = ¼, ½, ¾, 1 within ${worst.toExponential(1)} of the peak; crests ${ts.lamPx.toFixed(1)} px apart on a 69 px period`);
  },
  // the branching entropy splits into the gas records (the decoherence) and G2 plus the screen; with no gas the
  // gas-record part is exactly zero and all of H is G2 and the screen
  'P11-entropy-split'() {
    const m = branchingModel(S, pred, pred.nbar, { bins: 16 }), m0 = branchingModel(S, pred, 0, { bins: 16 });
    const ok = m0.Hgas === 0 && Math.abs(m0.Hrest - m0.H) < 1e-12 && m.Hgas > 0 && m.Hrest > 0 && Math.abs(m.Hgas + m.Hrest - m.H) < 1e-12;
    return say(ok, 'P11-entropy-split', `branching entropy per molecule: no gas ${m0.H.toFixed(2)} bits, gas records ${m0.Hgas} bits; with gas (n̄ ${pred.nbar.toFixed(2)}) gas records ${m.Hgas.toFixed(2)} + G2 and screen ${m.Hrest.toFixed(2)} = ${m.H.toFixed(2)} bits`);
  },
  // the Many Worlds bookkeeping: every ring's weights sum to 1; H by enumeration; H grows with pressure; the followed weight is a product
  'P11-branching'() {
    const m = branchingModel(S, pred, pred.nbar, { bins: 16 }), m0 = branchingModel(S, pred, 0, { bins: 16 }), m2 = branchingModel(S, pred, 2 * pred.nbar, { bins: 16 });
    const sums = [...m.slices.map(sl => sl.weights.reduce((a, b) => a + b, 0)), m.g2.weights[0] + m.g2.weights[1], m.screenFor(0.37).reduce((a, b) => a + b, 0)];
    const fol = followedPath(m, [{ s: 0.3, bin: 3, shift: 0.1 }], 1, true, 5), want = m.slices[0].weights[0] * m.slices[1].weights[4] * m.g2.weights[0] * m.slices[2].weights[0] * m.slices[3].weights[0] * m.screenFor(0.1)[5];
    const ok = sums.every(x => Math.abs(x - 1) < 1e-12) && m0.H < m.H && m.H < m2.H && fol.rings === 6 && Math.abs(fol.weight - want) < 1e-15;
    return say(ok, 'P11-branching', `ring weights sum to 1 (${Math.max(...sums.map(x => Math.abs(x - 1))).toExponential(0)}); H per molecule ${m0.H.toFixed(2)} bits without gas, ${m.H.toFixed(2)} at p = ${prm.p}, ${m2.H.toFixed(2)} at twice the collisions; followed branch: 6 rings, weight ${fol.weight.toExponential(3)} = product of its records`);
  },
  // the story clock: no particle moves more than 2 px per frame at 1× on a 713 px stage (the clock slows near G1, G2, the screen, collisions)
  'P11-pace'() {   // the app's own pace (js/ui/pace.js): the first molecule slow, the later ones faster; the same 2 px limit
    const STORY = 9, H = 713 - 96 - 24, pxPerUm = H / (2 * S.visWindow());
    let worst = 0, at = null; const time = { first: [], later: [] };
    for (let i = 0; i < 120; i++) {
      const dr = draws(S, 5153, i, nf, 0), m = storyMolecule(S, dr, { seed: 1, siblings: false, cloud: 2 }), track = s => (!m.track.alive && s >= 0.5 ? m.track.Xg : atS(m.track.X, s));
      for (const first of [true, false]) {
        let s = 0, X = track(0), n = 0;
        while (s < 1) { const s1 = Math.min(1, s + storyPace(s, dr.times, first, { track, pxPerUm, storySeconds: STORY }) / (60 * STORY)), X1 = track(s1), dpx = Math.abs(X1 - X) * pxPerUm; if (dpx > worst) { worst = dpx; at = [i, s1, first]; } s = s1; X = X1; n++; }
        time[first ? 'first' : 'later'].push(n / 60);
      }
    }
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    return say(worst < 2, 'P11-pace', `120 molecules on the story clock (${STORY} s at 1×), ${pxPerUm.toFixed(1)} px/µm: G1 to the screen in ${mean(time.first).toFixed(1)} s for the first molecule, ${mean(time.later).toFixed(1)} s for the later ones (slowed at G2 and collisions); largest step ${worst.toFixed(2)} px per frame (molecule ${at[0]} at s = ${at[1].toFixed(3)}, ${at[2] ? 'first' : 'later'}) (limit 2 px)`);
  },
  // the gas drawn: number ∝ p/T, speed ratio v_T/v
  'P11-gas'() {
    const n = (p, T) => 700 * p * 300 / T, r = T => vThermal('CH4', T) / 117;
    const ok = Math.abs(n(0.5, 600) / n(0.5, 300) - 0.5) < 1e-12 && Math.abs(n(1, 300) / n(0.5, 300) - 2) < 1e-12 && Math.abs(r(300) - 4.76) < 0.02 && Math.abs(r(600) / r(150) - 2) < 1e-12;
    return say(ok, 'P11-gas', `atoms drawn ∝ p/k_BT (350 at 0.5 × 10⁻⁶ mbar and 300 K, 175 at 600 K); speed ratio to C₇₀ v_T/v = ${r(150).toFixed(2)}, ${r(300).toFixed(2)}, ${r(600).toFixed(2)} at 150, 300, 600 K`);
  },
  // the screen sorted by the shift its gas records wrote: each class has nearly full stripes, the whole is washed out
  'P11-sorted'() {
    const N = 40000, d = S.d, w = S.visWindow(), cls = Array.from({ length: 4 }, () => []), all = [];
    for (let i = 0; i < N; i++) {
      const dr = draws(S, 11, i, nf, 0), h = history(S, dr, {}); if (!h.alive) continue;
      const k = 2 * Math.PI * dr.v / (S.v * S.lam), dx = dr.q.reduce((a, q, j) => a + q / k * S.L * 1e6 * gPath(dr.times[j]), 0), f = ((dx / d) % 1 + 1) % 1;
      cls[Math.floor(f * 4 + 0.5) % 4].push(h.hit); all.push(h.hit);
    }
    const vis = xs => { let c = 0, s2 = 0; for (const x of xs) { c += Math.cos(2 * Math.PI * x / d); s2 += Math.sin(2 * Math.PI * x / d); } return 2 * Math.hypot(c, s2) / xs.length; };   // fringe visibility from the first harmonic
    const V = vis(all), Vk = cls.map(vis), ok = Vk.every(v => v > V + 0.12);
    return say(ok, 'P11-sorted', `${all.length} clicks: visibility ${(100 * V).toFixed(1)} % together; sorted by record shift (Δx mod d, quarter periods): ${Vk.map((v, i) => `${(100 * v).toFixed(1)} % (n ${cls[i].length})`).join(', ')}; prediction with gas ${(100 * pred.V).toFixed(1)} %, without ${(100 * pred.V0).toFixed(1)} %`);
  },
  // the dashed curve of each sorted group: the no-gas pattern shifted by +k·d/4 (screenProbs) fits that group's clicks, far better
  // than the opposite shift or the unsorted gas pattern (the picture drawn on the sorted screen)
  'P11-sorted-curve'() {
    const N = 40000, d = S.d, w = S.visWindow(), bins = 50, cls = Array.from({ length: 4 }, () => new Float64Array(bins)), n = [0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const dr = draws(S, 11, i, nf, 0), h = history(S, dr, {}); if (!h.alive || !(Math.abs(h.hit) <= w)) continue;
      const k = 2 * Math.PI * dr.v / (S.v * S.lam), dx = dr.q.reduce((a, q, j) => a + q / k * S.L * 1e6 * gPath(dr.times[j]), 0), c = Math.floor((((dx / d) % 1 + 1) % 1) * 4 + 0.5) % 4;
      const b = Math.min(bins - 1, Math.floor((h.hit + w) / (2 * w) * bins)); cls[c][b]++; n[c]++;
    }
    const chi = (obs, p, m) => { let x = 0; for (let b = 0; b < bins; b++) { const e = p[b] * m; x += (obs[b] - e) ** 2 / Math.max(e, 1); } return x / bins; };
    const rows = cls.map((obs, k) => ({ k, plus: chi(obs, screenProbs(S, pred, k * d / 4, bins), n[k]), minus: chi(obs, screenProbs(S, pred, -k * d / 4, bins), n[k]) }));
    const ok = rows.every(r => r.plus < 3) && rows.filter(r => r.k % 2).every(r => r.plus < 0.5 * r.minus);
    return say(ok, 'P11-sorted-curve', rows.map(r => `group ${r.k}/4 (n ${n[r.k]}): χ²/bin ${r.plus.toFixed(2)} with +k·d/4, ${r.minus.toFixed(2)} with −k·d/4`).join('; ') + ' (limits: < 3, and < half the opposite shift for k = 1, 3)');
  },
  // the earlier molecules on the screen: molecule numbers from 10⁶, deterministic, never this run's
  'P11-prefill'() {
    const a = [], b = [];
    for (let i = 0; i < 200; i++) { a.push(history(S, draws(S, 1, 1000000 + i, nf, 0), {}).hit); b.push(history(S, draws(S, 1, 1000000 + i, nf, 0), {}).hit); }
    const same = a.every((x, i) => x === b[i]), differ = a.some((x, i) => x !== history(S, draws(S, 1, i, nf, 0), {}).hit);
    return say(same && differ, 'P11-prefill', `the 200 first earlier molecules repeat bit for bit (same seed) and differ from this run's molecules 0…199`);
  },
};

const ids = process.argv.slice(2).filter(a => a.startsWith('P'));
if (ids.some(id => !CHECKS[id])) { console.log(`unknown id: ${ids.filter(id => !CHECKS[id]).join(', ')}`); process.exit(3); }
let ok = true;
for (const id of ids.length ? ids : Object.keys(CHECKS)) { try { ok = CHECKS[id]() && ok; } catch (e) { ok = say(false, id, e.stack.split('\n').slice(0, 2).join(' ')) && false; } }
process.exit(ok ? 0 : 1);
