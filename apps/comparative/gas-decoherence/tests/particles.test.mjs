// Pilot Wave particles in real time (js/physics/simulate.js Flight, js/physics/guidance.js). One id per check:
//   node tests/particles.test.mjs P5-ks | P5-barrier | P5-step | P5-hits   (no id: all)
//   P5-step options: --stage-height=<px> (default 713: a stage of ≥ 55 % of 1440 × 900 at its planned width) and
//   --flight=<s> (default FLIGHT_SECONDS_1X): pixels per µm = (height − 64 px of margins) / (2w), 60 frames per second.
// Exit 0: pass; 1: fail; 3: unknown id.
import { parseParams, setupFrom, nsimFn, predict, recordHarmonics, binProbabilities } from '../js/physics/engine.js';
import { draws, history, Flight } from '../js/physics/simulate.js';
import { GuidedWave, guide, guideMolecule } from '../js/physics/guidance.js';
import { bandLimited } from '../js/physics/quantile.js';
import { ifft, uniform, chiSquare } from '../js/physics/numerics.js';
import { FLIGHT_SECONDS_1X } from '../js/physics/constants.js';

const say = (ok, id, text) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${text}`); return ok; };
const arg = (name, dflt) => { const a = process.argv.find(x => x.startsWith(`--${name}=`)); return a ? Number(a.split('=')[1]) : dflt; };
const prm = parseParams({ gas: 'CH4', p: 0.5 }), S = setupFrom(prm), nf = nsimFn(S, prm);
const waveOf = W => { const re = W.kr.slice(), im = W.ki.slice(); ifft(re, im); return [re, im]; };
/** Kolmogorov–Smirnov p-value (asymptotic, with Stephens' correction). */
function ksP(D, n) { const l = (Math.sqrt(n) + 0.12 + 0.11 / Math.sqrt(n)) * D; let q = 0; for (let j = 1; j <= 100; j++) q += 2 * (-1) ** (j - 1) * Math.exp(-2 * j * j * l * l); return Math.min(1, Math.max(0, q)); }
const ksD = (xs, F) => { const v = [...xs].sort((a, b) => a - b), n = v.length; let D = 0; v.forEach((x, i) => { const f = F(x); D = Math.max(D, Math.abs(f - i / n), Math.abs(f - (i + 1) / n)); }); return D; };

const CHECKS = {
  // RK4 integration of dX/ds = 2D Im(ψ′/ψ) keeps the particles distributed as |ψ(s)|² (equivariance), through kicks and G2
  'P5-ks'() {
    const out = []; let ok = true, ctr = 0; const rand = () => uniform(5150, ctr++, 0);
    for (const [u, kicks] of [[0.12, []], [-0.2, [[0.15, 10], [0.62, -14]]], [0.3, [[0.33, 18]]]]) {
      const { re, im } = S.packet(0, u), n = 2000, q0 = bandLimited(S, re, im, 4);
      const X = Float64Array.from({ length: n }, () => q0.quantile(rand())), passU = Float64Array.from({ length: n }, rand), W = new GuidedWave(S, re, im), ps = [];
      guide(S, W, X, { to: 0.75, frame: 1 / 360, kicks, passU, onFrame: (s, Y, alive) => {
        if (![0.25, 0.4, 0.75].some(t => Math.abs(s - t) < 1e-9)) return;
        const [r, i] = waveOf(W), B = bandLimited(S, r, i, 4), live = Array.from(Y).filter((_, p) => alive[p]);
        const D = ksD(live, x => B.cdf(x)), p = ksP(D, live.length); ps.push(`s = ${s.toFixed(2)}: p = ${p.toFixed(2)} (n = ${live.length})`); ok = ok && p > 0.01;
      } });
      out.push(`entry ${u} µm, ${kicks.length} kick(s): ${ps.join(', ')}`);
    }
    return say(ok, 'P5-ks', `${out.join('; ')} (KS against the band-limited |ψ(s)|²; after G2 the survivors against |T₂ψ|²)`);
  },

  // no particle starts on a G1 bar or survives G2 on a bar (|T|² < 1e-6), in the RK integrator and in the app's engine
  'P5-barrier'() {
    let ctr = 0, bad = 0, starts = 0, survivors = 0; const rand = () => uniform(5151, ctr++, 0);
    for (const u of [-0.3, 0, 0.25]) {
      const { re, im } = S.packet(0, u), q0 = bandLimited(S, re, im, 4), n = 3000;
      const X = Float64Array.from({ length: n }, () => q0.quantile(rand())); starts += n;
      for (const x of X) if (S.grating(x, 0) ** 2 < 1e-6) bad++;
      const alive = guide(S, new GuidedWave(S, re, im), X, { to: 0.5, frame: 1 / 360, passU: Float64Array.from({ length: n }, rand) });
      X.forEach((x, p) => { if (alive[p]) { survivors++; if (S.grating(x, 0, S.g2) ** 2 < 1e-6) bad++; } });
    }
    let fl = 0;
    for (let k = 0; k < 2000; k++) {
      const F = new Flight(S, draws(S, 5152, k, nf, prm.dv), { det: prm.det }); starts++; if (S.grating(F.X, 0) ** 2 < 1e-6) bad++;
      F.advanceTo(0.5 + 1e-9); if (F.alive) { fl++; if (S.grating(F.X, 0, S.g2) ** 2 < 1e-6) bad++; }
    }
    return say(bad === 0, 'P5-barrier', `${starts.toLocaleString('en-US')} particles started inside the G1 slits; ${survivors.toLocaleString('en-US')} (RK integrator) and ${fl.toLocaleString('en-US')} (app engine) passed G2; on a bar (|T|² < 1e-6): ${bad}`);
  },

  // the largest per-frame displacement at speed 1× (60 frames per second), in pixels of the stage
  'P5-step'() {
    const H = arg('stage-height', 713), flight = arg('flight', FLIGHT_SECONDS_1X), pxPerUm = (H - 64) / (2 * S.visWindow()), frames = Math.round(60 * flight);
    let worst = 0, at = null; const all = [];
    for (let k = 0; k < 300; k++) {
      const F = new Flight(S, draws(S, 5153, k, nf, prm.dv), { det: prm.det }); let prev = F.X;
      for (let f = 1; f <= frames; f++) { const X = F.advanceTo(f / frames), d = Math.abs(X - prev) * pxPerUm; all.push(d); if (d > worst) { worst = d; at = [k, f / frames]; } prev = X; if (F.passed && !F.alive) break; }
    }
    all.sort((a, b) => a - b);
    return say(worst < 2, 'P5-step', `300 molecules, ${frames} frames per flight (${flight} s at 1×), ${pxPerUm.toFixed(1)} px/µm (stage ${H} px high): per-frame displacement median ${all[all.length >> 1].toFixed(3)} px, 99.9 % ${all[Math.floor(0.999 * (all.length - 1))].toFixed(2)} px, largest ${worst.toFixed(2)} px (molecule ${at[0]} at s = ${at[1].toFixed(3)}) (limit 2 px)`);
  },

  // the clicks of the frame-by-frame engine: identical to the histories, and χ² against the screen theory at N = 10,000
  'P5-hits'() {
    const pred = predict(S, prm), R = recordHarmonics(S, prm, 4), w = S.visWindow(), bins = 40, counts = new Float64Array(bins);
    let hits = 0, k = 0, worst = 0, fate = 0; const t0 = performance.now();
    while (hits < 10000) {
      const dr = draws(S, 5154, k++, nf, prm.dv), F = new Flight(S, dr, { det: prm.det });
      for (let f = 1; f <= 10; f++) F.advanceTo(f / 10);
      const r = F.hit(), h = history(S, dr, { det: prm.det });
      if ((r.hit === null) !== (h.hit === null)) fate++; else if (r.hit !== null) worst = Math.max(worst, Math.abs(r.hit - h.hit));
      if (r.hit === null) continue;
      hits++; const b = Math.floor((r.hit + w) / (2 * w) * bins); if (b >= 0 && b < bins) counts[b]++;
    }
    const exp = Array.from(binProbabilities(S, pred, R, 'all', bins), p => p * counts.reduce((a, b) => a + b, 0)), chi = chiSquare(counts, exp);
    // independent check: Dormand–Prince integration of dX/ds = 2D Im(ψ′/ψ) with ψ, ψ′ summed from the spectrum, compared
    // with the engine as probability to the left of X in the molecule's final wave, both started at the same quantile u
    // (in a low-density region a tiny
    // difference of probability is a large distance, so distances alone overstate the difference)
    let ctr = 0; const du = [], dx = [];
    for (let j = 0; ctr < 40; j++) {
      const dr = draws(S, 5154, j, nf, prm.dv), { re, im } = S.packet(0, dr.u), F = new Flight(S, dr); F.advanceTo(1);
      if (!F.alive) continue;
      const X0 = bandLimited(S, re, im, 16).quantile(dr.uq);   // the same quantile u, on a finer representation of the sharp G1 packet
      const g = guideMolecule(S, re, im, X0, { kicks: dr.times.map((s, i) => [s, dr.q[i]]), passU: 0, frame: 1 / 360, D: S.D * S.v / dr.v, tol: 1e-7, keepFrames: false });
      const B = bandLimited(S, F.re, F.im, 4); du.push(Math.abs(B.cdf(g.X) - B.cdf(F.X))); dx.push(Math.abs(g.X - F.X)); ctr++;
    }
    du.sort((a, b) => a - b); dx.sort((a, b) => a - b);
    const ok = chi.p > 0.01 && fate === 0 && worst < 1e-9 && du[du.length >> 1] < 1e-3;
    return say(ok, 'P5-hits', `${hits.toLocaleString('en-US')} clicks of ${k.toLocaleString('en-US')} molecules moved frame by frame (${((performance.now() - t0) / 1000).toFixed(0)} s): χ² = ${chi.chi2.toFixed(1)}, dof = ${chi.dof}, p = ${chi.p.toFixed(3)} against N∫P dx; same fate and clicks as history() (largest difference ${worst.toExponential(1)} µm); independent Dormand–Prince integration of dX/ds for ${ctr} survivors lands at the engine's quantile to ${du[du.length >> 1].toExponential(1)} of probability (median; limit 1e-3), largest ${du.at(-1).toExponential(1)}; median distance ${dx[dx.length >> 1].toExponential(1)} µm`);
  },
};

const ids = process.argv.slice(2).filter(a => a.startsWith('P'));
if (ids.some(id => !CHECKS[id])) { console.log(`unknown id: ${ids.filter(id => !CHECKS[id]).join(', ')} (known: ${Object.keys(CHECKS).join(', ')})`); process.exit(3); }
let ok = true;
for (const id of ids.length ? ids : Object.keys(CHECKS)) ok = CHECKS[id]() && ok;
process.exit(ok ? 0 : 1);
