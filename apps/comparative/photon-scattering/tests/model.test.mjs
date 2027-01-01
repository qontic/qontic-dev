// App model (js/model.js) against the engine. Run: node tests/model.test.mjs
import * as E from '../js/physics/engine.js';
import * as M from '../js/model.js';
// the tests below this line were written for the three-grating layout with a 4 % speed spread; the two-slit tests are at the end
const G = (o = {}) => M.setup({ geom: 'gratings', dv: 4, ...o });

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };
const TAU = 2 * Math.PI, wrapPi = (a) => a - TAU * Math.round(a / TAU);

for (const scale of ['teaching', 'lab']) {
  const su = G({ scale, d: 0.5 });
  ok(scale === 'lab' || Math.abs(su.q.sep / su.q.sigma0 - M.TEACH_SEP) < 1e-9, `${scale}: path separation at G2 = ${(su.q.sep / su.q.sigma0).toFixed(2)} sigma0, L = ${(su.q.L * 100).toFixed(2)} cm`);
  ok(Math.abs(E.separationAt(su.q, su.zL) / su.q.lam - su.d) < 1e-12, `${scale}: laser sits where the paths are d = ${su.d} lambda apart`);
  // fieldColumn (added to the engine) = psi
  const w = E.makeWave(su.q, { X0: 0.3, zL: su.zL, dK: 1.3 * su.q.k0 }), xs = Float64Array.from({ length: 50 }, (_, i) => -1 + i * 0.13), re = new Float64Array(50), im = new Float64Array(50);
  let err = 0;
  for (const t of [0.2 * su.tL, 0.5 * (su.tL + su.q.T), 1.7 * su.q.T]) { E.fieldColumn(w, t, xs, re, im); xs.forEach((x, i) => { const z = E.psi(w, x + su.q.sep * t / su.q.T / 2, t); E.fieldColumn(w, t, [x + su.q.sep * t / su.q.T / 2], re, im); err = Math.max(err, Math.abs(z[0] - re[0]), Math.abs(z[1] - im[0])); }); }
  ok(err < 1e-12, `${scale}: fieldColumn equals psi (${err.toExponential(1)})`);
  // one packet alone + the other = both
  const a = new Float64Array(50), b = new Float64Array(50), c = new Float64Array(50), d2 = new Float64Array(50);
  E.fieldColumn(w, 0.5 * su.tL, xs, re, im); E.fieldColumn(w, 0.5 * su.tL, xs, a, b, 0); E.fieldColumn(w, 0.5 * su.tL, xs, c, d2, 1);
  err = 0; for (let i = 0; i < 50; i++) err = Math.max(err, Math.abs(re[i] - a[i] - c[i]), Math.abs(im[i] - b[i] - d2[i]));
  ok(err < 1e-14, `${scale}: packet 0 + packet 1 = wave`);
  // fringe phase of a kicked wave = phi0 + record phase (-dK d)
  let worst = 0;
  for (const s of [0.2, 0.9, 1.7]) { const dK = s * su.q.k0, ww = E.makeWave(su.q, { X0: 0, zL: su.zL, dK }); worst = Math.max(worst, Math.abs(wrapPi(M.fringePhase(su, ww) - su.phi0 + dK * su.d * su.q.lam))); }
  ok(worst < 2e-3, `${scale}: fringes of a kicked wave are shifted by -dK d (${worst.toExponential(1)} rad)`);
}

// photon-record bins
for (const [name, raw] of [['one photon', { n: 1 }], ['three photons', { n: 3 }], ['Poisson 2', { kind: 'poisson', nbar: 2 }], ['Gaussian 4 +/- 1', { kind: 'gaussian', nbar: 4, sigmaN: 1 }]]) {
  const su = G({ d: 0.3, ...raw }), fine = M.recordBins(su, 400);
  const tot = fine.reduce((s, b) => s + b.w, 0), mean = fine.reduce((s, b) => s + b.w * b.s, 0), v = fine.reduce((s, b) => s + b.w * b.s * b.s, 0) - mean * mean;
  ok(Math.abs(tot - 1) < 1e-12, `${name}: bin weights add to 1`);
  ok(Math.abs(mean - su.nMean) < 3e-3 * Math.max(1, su.nMean), `${name}: mean recoil ${mean.toFixed(4)} k0 = nbar (${su.nMean.toFixed(4)})`);
  const vTh = su.nMean * E.SIGMA_K2 + su.nVar;
  ok(Math.abs(v - vTh) < 0.01 * Math.max(1, vTh), `${name}: recoil variance ${v.toFixed(4)} k0^2 = nbar 2/5 + var(n) (${vTh.toFixed(4)})`);
  const [cr, ci] = M.coherenceOfBins(fine), [br, bi] = E.betaTotal(su.d, su.dist);
  ok(Math.hypot(cr - br, ci - bi) < 4e-3, `${name}: sum over fine bins of w exp(-i dK d) = beta_total (${Math.hypot(cr - br, ci - bi).toExponential(1)})`);
}
{ const su = G({ laser: false }); ok(su.bins.length === 1 && su.bins[0].zero && su.V === 1, 'laser off: one branch, V = 1'); }

// records: fixed by seed and index, the same in any order; landing = engine.land
{
  const su = G({ d: 0.5, seed: 4 }), a = M.recordAt(su, 17); M.recordAt(su, 3); const b = M.recordAt(su, 17);
  ok(a.land === b.land && a.dK === b.dK && a.x0 === b.x0, 'record 17 is the same whenever it is asked for');
  ok(a.land === E.land(a.q, a), 'landing point = guidance trajectory of the engine, at the atom\'s own speed');
  ok(M.recordAt(G({ d: 0.5, seed: 5 }), 17).land !== a.land, 'another seed gives another atom');
  const ens = M.ensemble(su, a, 5, 120);
  ok(Math.abs(ens.paths[120] - a.land) < 1e-4, `ensemble member 0 is the atom itself (ends ${Math.abs(ens.paths[120] - a.land).toExponential(1)} um from its landing point)`);
  ok(Math.abs(M.pathAt(ens, 0, 0) - a.x0) < 1e-6, 'path starts at the record start point');
}

// Monte Carlo against the prediction, phase included; sorting and lining up
for (const [dd, raw] of [[0.25, {}], [0.5, {}], [0.67, {}], [0.25, { n: 2 }]]) {
  const su = G({ d: dd, seed: 2, ...raw }), N = 3000, recs = Array.from({ length: N }, (_, i) => M.recordAt(su, i));
  const f = M.fringe(su, recs.map((r) => r.land));
  ok(Math.abs(f.V - su.V) < 3.5 * f.sigmaV, `d = ${dd} lambda${raw.n ? ', ' + raw.n + ' photons' : ''}: V = ${f.V.toFixed(3)} +/- ${f.sigmaV.toFixed(3)}, model ${su.V.toFixed(3)}`);
  if (su.V > 0.2) ok(Math.abs(wrapPi(f.rel - su.betaArg)) < 3.5 * f.sigmaV / su.V, `   phase ${f.rel.toFixed(3)} rad, model arg(beta) = ${su.betaArg.toFixed(3)}`);
  const lined = M.fringe(su, recs.map((r) => M.linedUp(su, r))), sinc = Math.sin(Math.PI / M.GROUPS) / (Math.PI / M.GROUPS);
  ok(Math.abs(lined.V - sinc) < 3.5 * lined.sigmaV, `   groups lined up: V = ${lined.V.toFixed(3)}, expected sinc(pi/${M.GROUPS}) = ${sinc.toFixed(3)}`);
  const h = M.foldCounts(su, recs.map((r) => r.land)); ok(h.reduce((s, x) => s + x, 0) === N, '   folded histogram holds every atom');
  const counts = new Float64Array(su.bins.length); recs.forEach((r) => counts[r.bin]++);
  let chi = 0; su.bins.forEach((b, i) => { if (b.w * N > 5) chi += (counts[i] - b.w * N) ** 2 / (b.w * N); });
  ok(chi < 30, `   atoms per branch follow the branch weights (chi2 = ${chi.toFixed(1)} for ${su.bins.length} bins)`);
}

// carpet: D of the followed wave = |psi|^2; mixture integrates to 1 on every column; crest layers bounded by D
{
  const su = G({ d: 0.5 }), rec = M.recordAt(su, 0), o = { NZ: 700, NX: 600, widthPx: 700, heightPx: 640 };
  const c = M.buildCarpet(su, rec, { ...o, kind: 'followed' }), w = E.waveOf(rec.q, rec);
  let err = 0, bound = 0;
  for (const j of [180, 350, 600]) { const zj = c.z0 + (c.z1 - c.z0) * (j + 0.5) / c.NZ, t = zj / rec.q.v * 1e3; for (let i = 0; i < c.NX; i += 7) { const x = c.x1 - (c.x1 - c.x0) * (i + 0.5) / c.NX + M.shearAt(su, zj), o2 = i * c.NZ + j; err = Math.max(err, Math.abs(c.D[o2] - E.density(w, x, t))); bound = Math.max(bound, Math.hypot(c.C[o2], c.S[o2]) - c.D[o2]); } }
  ok(err < 1e-6, `carpet density = engine density (${err.toExponential(1)})`);
  ok(bound < 1e-6 && c.crests, `crest layers: C^2 + S^2 = D^2 for one wave; crest spacing ${(TAU / c.kPx).toFixed(1)} px`);
  const m = M.buildCarpet(su, rec, { ...o, kind: 'mix' }), dx = (m.x1 - m.x0) / m.NX; let worst = 0;
  for (const j of [5, 240, 480, 699]) { let s = 0; for (let i = 0; i < m.NX; i++) s += m.D[i * m.NZ + j] * dx; worst = Math.max(worst, Math.abs(s - 1)); }
  ok(worst < 2e-3, `mixture over photon records keeps total probability 1 on every column (${worst.toExponential(1)})`);
}
{ const su = G({ d: 0.5 }), b = M.branchSummary(su, 24); ok(b.afterLaser === 9 && b.afterScreen === 216 && Math.abs(b.total - 1) < 1e-12, `branches: ${b.afterLaser} after the laser, ${b.afterScreen} after the screen, weights add to 1`); }

// ---------- beam: a spread of speeds and of starting cells
{
  const one = G({ d: 0.5, dv: 0, beam: 0 });
  ok(one.V === one.V1 && Math.abs(one.V - E.visibility(0.5, one.dist)) < 1e-14, 'no speed spread: V is the engine value at d');
  ok(M.recordAt(one, 5).v === 1400 && M.recordAt(one, 5).q === one.q, 'no speed spread: every atom has the beam speed');
  // speeds: mean v, rms dv times 0.9546 (unit Gaussian cut at 2.5)
  const su = G({ d: 0.5, dv: 6 }), N = 4000, vs = Array.from({ length: N }, (_, i) => M.recordAt(su, i).v);
  const mean = vs.reduce((a, b) => a + b, 0) / N, rms = Math.sqrt(vs.reduce((a, b) => a + (b - mean) ** 2, 0) / N) / 1400;
  ok(Math.abs(mean / 1400 - 1) < 4 * 0.06 / Math.sqrt(N) && Math.abs(rms / (0.06 * 0.9546) - 1) < 0.05, `speeds: mean ${mean.toFixed(1)} m/s, rms ${(100 * rms).toFixed(2)} % for dv = 6 %`);
  const r = M.recordAt(su, 11);
  ok(Math.abs(r.zL - su.zL) < 1e-15 && Math.abs(r.phase + r.dK * su.d * 1400 / r.v * su.q.lam) < 1e-12, 'every atom meets the laser at the same plane; its path separation there is d v / v\'');
  // laser off: the three-grating fringes do not depend on the speed (white-light interferometer)
  const off = G({ laser: false, dv: 10, beam: 3, seed: 3 }), xs = Array.from({ length: 2500 }, (_, i) => M.recordAt(off, i).land), f0 = M.fringe(off, xs);
  ok(f0.V > 0.97 && Math.abs(f0.rel) < 0.05, `laser off, speeds spread by 10 %, beam 3 um wide: V = ${f0.V.toFixed(3)}, phase ${f0.rel.toFixed(3)} rad (numerical, 2500 atoms)`);
  // laser on, large d: the speed average lowers V below the one-speed value, and the atoms agree
  for (const [dd, dv] of [[1.2, 8], [0.25, 8]]) {
    const s2 = G({ d: dd, dv, seed: 6 }), rc = Array.from({ length: 4000 }, (_, i) => M.recordAt(s2, i)), f = M.fringe(s2, rc.map((x) => x.land));
    ok(Math.abs(f.V - s2.V) < 3.5 * f.sigmaV, `d = ${dd} lambda, speeds spread by ${dv} %: V = ${f.V.toFixed(3)} +/- ${f.sigmaV.toFixed(3)}, model ${s2.V.toFixed(3)} (one speed: ${s2.V1.toFixed(3)})`);
    const lined = M.fringe(s2, rc.map((x) => M.linedUp(s2, x)));
    ok(lined.V > 0.9, `   sorted by each atom's own photon record and lined up: V = ${lined.V.toFixed(3)}`);
  }
  // the path drawn for a flying atom ends where the record says it lands
  const pr = M.recordAt(su, 21), path = M.flightPath(su, pr);
  ok(Math.abs(path[path.length - 1] - pr.land) < 2e-3 && path[0] === Math.fround(pr.x0), `flight path ends at the landing point (${Math.abs(path[path.length - 1] - pr.land).toExponential(1)} um)`);
}

console.log('\nthe landing point also records the kick');
{
  // d = 0.5 lambda, defaults: all atoms give |beta|, the atoms of one fifth of the screen give fringes several times stronger,
  // and the phase of those fringes advances from one fifth to the next (the kick moves the envelope farther than the fringes)
  const su = G({ d: 0.5 }), N = 20000, recs = Array.from({ length: N }, (_, i) => M.recordAt(su, i)), kg = su.q.kg;
  const lands = recs.map((r) => r.land).sort((a, b) => a - b), cut = [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => f < 1 ? lands[Math.floor(f * N)] : Infinity);
  const vis = (list) => { let re = 0, im = 0; for (const r of list) { re += Math.cos(kg * r.land); im += Math.sin(kg * r.land); } return { V: 2 * Math.hypot(re, im) / list.length, ph: Math.atan2(im, re) }; };
  const all = vis(recs), parts = [0, 1, 2, 3, 4].map((k) => recs.filter((r) => r.land >= cut[k] && r.land < cut[k + 1])), loc = parts.map(vis);
  const kick = parts.map((l) => l.reduce((a, r) => a + r.dK, 0) / l.length / su.q.k0), steps = [1, 2, 3, 4].map((k) => wrapPi(loc[k].ph - loc[k - 1].ph));
  ok(Math.abs(all.V - su.V) < 0.03, `all ${N} atoms: V = ${all.V.toFixed(3)}, model ${su.V.toFixed(3)}`);
  ok(loc.every((l) => l.V > 0.5), `the atoms of each fifth of the screen alone: V = ${loc.map((l) => l.V.toFixed(2)).join(', ')} (numerical)`);
  ok(kick.every((x, k) => k === 0 || x > kick[k - 1]) && kick[0] < 0.4 && kick[4] > 1.6, `   mean kick of each fifth, from the low end of the screen: ${kick.map((x) => x.toFixed(2)).join(', ')} hbar k0`);
  ok(steps.every((x) => x > 0.5), `   fringe phase from one fifth to the next advances by ${steps.map((x) => x.toFixed(2)).join(', ')} rad`);
}


// ---------- the two-slit layout (the simplified option)
const SL = (o = {}) => M.setup({ geom: 'slits', ...o });
{
  const su = SL(), q = su.q, th = q.kappa * 2 * q.T / q.sigma0 ** 2;
  ok(su.geom === 'slits' && su.shear === 0 && su.view.x0 < 0 && su.view.x1 >= -su.view.x0, "two-slit layout: source on the axis, inside the stage window");
  const dGeom = q.slit * (1 - su.zL / (2 * q.L)) * th * th / (1 + th * th);
  ok(Math.abs(dGeom - su.d * q.lam) < 1e-9, `d is the distance between the lines from the slits to a screen point, at the laser: ${dGeom.toFixed(4)} um = ${su.d} lambda`);
  ok(Math.abs(su.phi0) < 1e-6 && Math.abs(su.V - Math.hypot(...E.betaTotal(su.d, su.dist))) < 0.01, `laser on: model V = ${su.V.toFixed(3)}, |beta| = ${Math.hypot(...E.beta(su.d)).toFixed(3)}`);
  // the wave in front of the laser does not know the photon; behind it the kick moves the pattern by dK d
  const w0 = E.makeSlitWave(q, { X0: 0, zL: su.zL, dK: 0 }), w1 = E.makeSlitWave(q, { X0: 0, zL: su.zL, dK: 7 });
  let dev = 0; for (const x of [-1, 0.2, 0.9]) for (const t of [0.2 * su.tL, 0.9 * su.tL]) dev = Math.max(dev, Math.abs(E.density(w0, x, t) - E.density(w1, x, t)));
  ok(dev < 1e-12, 'before the laser the wave is the same whatever the photon will do');
  const sh = 7 * su.d * q.lam / q.kg; let dv2 = 0; for (const x of [-3, 0.4, 2.2]) dv2 = Math.max(dv2, Math.abs(E.density(w0, x, 2 * q.T) - E.density(w1, x + sh, 2 * q.T)));
  ok(dv2 < 1e-9, `on the screen a kick dK moves the whole pattern by dK d / kg (${sh.toFixed(2)} um for dK = 7 / um)`);
  for (const [dd, dv] of [[0.25, 2], [0.4367, 2], [0.674, 2], [0.674, 0]]) {
    const s2 = SL({ d: dd, dv, seed: 3 }), f = M.fringe(s2, Array.from({ length: 6000 }, (_, i) => M.recordAt(s2, i).land));
    ok(Math.abs(f.V - s2.V) < 3.2 * f.sigmaV, `two slits d = ${dd}, speed spread ${dv} %: atoms V = ${f.V.toFixed(3)} +/- ${f.sigmaV.toFixed(3)}, model ${s2.V.toFixed(3)}`);
  }
  const off = SL({ laser: false }), recs = Array.from({ length: 6000 }, (_, i) => M.recordAt(off, i)), f0 = M.fringe(off, recs.map((r) => r.land));
  ok(off.V === 1 && Math.abs(f0.V - 1) < 3.2 * f0.sigmaV, `laser off: atoms V = ${f0.V.toFixed(3)} relative to the model's ${off.norm.toFixed(3)} of full contrast`);
  ok(recs.every((r) => Math.sign(r.land) === Math.sign(r.x0)), 'laser off: no guided path crosses the middle line');
  const a = M.recordAt(su, 11), b = M.recordAt(su, 11); ok(a.land === b.land && a.dK === b.dK, 'a record is fixed by the seed and its index');
  const c = M.buildCarpet(su, a, { NZ: 600, NX: 400, widthPx: 600, heightPx: 400, kind: 'mix' }); let bad = 0, top = 0; for (const v of c.D) { if (!Number.isFinite(v)) bad++; if (v > top) top = v; }
  ok(bad === 0 && top > 0.2 * c.ref && top < 4.5 * c.ref, `carpet for two slits: finite, peak ${(top / c.ref).toFixed(2)} of the reference`);
  const en = M.ensemble(su, a, 20, 60); ok(Math.abs(M.pathAt(en, 0, en.T2) - a.land) < 2e-3, 'the Pilot Wave path of the atom ends at its recorded landing point');
}

// 0.6.0: checks against the papers
{
  // Arsenovic, Bozic, Sanz, Davidovic, arXiv:0905.2405, Eq. (29): the relative contrast B(d_p / lambda_i), with the phase d_p k_i of Eq. (28)
  const B = (x) => { const a = TAU * x; return 3 / (4 * Math.PI * x) * ((1 - 1 / (a * a)) * Math.sin(a) + Math.cos(a) / a); };
  let worst = 0; for (let x = 0.01; x <= 3; x += 0.01) { const [re, im] = E.beta(x), a = TAU * x; worst = Math.max(worst, Math.abs(re - B(x) * Math.cos(a)), Math.abs(im + B(x) * Math.sin(a))); }
  ok(worst < 1e-12, `engine beta(d) equals Eq. (29) of arXiv:0905.2405 times exp(-i k0 d), 300 points up to 3 lambda (largest difference ${worst.toExponential(1)})`);
  // Chapman et al. 1995, Fig. 2: the best fit has 5 % of the atoms with no photon and 18 % with two
  const pm = E.photonNumberPmf(M.CHAPMAN_FIT); ok(Math.abs(pm[0] - 0.05) < 2e-4 && Math.abs(pm[1] - 0.77) < 6e-4 && Math.abs(pm[2] - 0.18) < 2e-4 && pm[3] < 1e-3, `the 1995 fit: P(0..3) = ${[0, 1, 2, 3].map((n) => pm[n].toFixed(4)).join(', ')}`);
  const su = G({ kind: 'chapman', dv: 0, d: 0.5 }), direct = (x) => { const [r, i] = E.beta(x); return Math.hypot(0.05 + 0.77 * r + 0.18 * (r * r - i * i), 0.77 * i + 0.18 * 2 * r * i); };
  let w2 = 0; for (let x = 0.05; x <= 2; x += 0.05) w2 = Math.max(w2, Math.abs(su.Vof(x) - direct(x))); ok(w2 < 1.5e-3, `"1995 fit" visibility equals |0.05 + 0.77 beta + 0.18 beta^2| (largest difference ${w2.toExponential(1)})`);
  // the pattern shift: 2 pi d / lambda toward the push for one photon, with a jump of pi past each zero of the fringes
  const s1 = G({ dv: 0, d: 0.5 }); let w3 = 0; for (const [x, jump] of [[0.1, 0], [0.3, 0], [0.43, 0], [0.5, 1], [0.9, 1], [1.2, 2]]) w3 = Math.max(w3, Math.abs(wrapPi(M.shiftOf(s1, x) - TAU * x - jump * Math.PI)));
  ok(w3 < 1e-9, 'one photon, one speed: the fringe shift is 2 pi d / lambda, plus pi after each zero (slope 2 pi per wavelength, as measured in 1995)');
  // lab numbers quoted on the Physics page
  const ldb = 2 * Math.PI * E.HBAR / (E.M_NA * 1400), lam = 589e-9;
  ok(Math.abs(0.65 * ldb / 200e-9 * 1e6 - 40.3) < 0.1 && Math.abs(lam * 200e-9 / ldb * 1e3 - 9.5) < 0.05, 'lab scale: paths 40.3 um apart at G2 and one wavelength apart 9.5 mm behind G1 (d = z lambda_dB / d_g)');
  ok(Math.abs(2 * (ldb / lam) * 1.3 * 1e6 - 54.7) < 0.1 && Math.abs(2 * (ldb / lam) * 1.3 / 200e-9 - 274) < 1, 'lab scale: a push of 2 hbar k0 near G1 moves the atom 54.7 um at G3, 274 fringe periods (the paper: 100 to 200 fringes for the mean push)');
  ok(Math.abs(15e-6 / 1400 * 1e9 - 10.7) < 0.05 && Math.abs(1400 * 16.2e-9 * ldb / 200e-9 * 1e9 - 1.41) < 0.01, 'the laser: 15 um crossed in 10.7 ns; d changes by 1.4 nm during one 16.2 ns lifetime');
}

// 0.7.0: the drawing frame that follows the mean push, the lazy wave build, the Many Worlds count
{
  const REF = [[0.1, 0.9225498002869245], [0.3, 0.41272740528346097], [0.5, 0.15160214550770804], [0.67, 0.33337845971277114], [1.2, 0.190145536200732]];      // su.V of draft 0.6.0 (defaults)
  let dV = 0, dPhi = 0; for (const [d, V] of REF) { const su = M.setup({ d }); dV = Math.max(dV, Math.abs(su.V - V)); dPhi = Math.max(dPhi, Math.abs(su.phi0)); }
  ok(dV < 1e-14 && dPhi < 1e-12, `the frame changes no prediction: V at five d equals draft 0.6.0 (largest difference ${dV.toExponential(1)}), phi0 = 0 (${dPhi.toExponential(1)})`);
  const su = G({ d: 0.5 }), q = su.q, zE = 2 * q.L;
  ok(Math.abs(su.offEnd - (q.sep + su.bend * (2 * q.T - su.tL))) < 1e-12 && Math.abs(su.bend - 2 * q.kappa * su.nMean * q.k0) < 1e-15 && su.off(-0.01) === 0 && Math.abs(su.off(su.zL) - su.shear * su.zL) < 1e-15, `frame: off(2L) = sep + bend (2T - tL) = ${su.offEnd.toFixed(4)} um, bend = 2 kappa nbar k0, no bend in front of the laser`);
  ok(Math.abs(su.view.x0 + su.view.x1) < 1e-12, `the window is symmetric about the oven (${su.view.x0.toFixed(3)} to ${su.view.x1.toFixed(3)} um)`);
  const N = 4000; let m = 0, m2 = 0, inside = 0; for (let i = 0; i < N; i++) { const x = M.recordAt(su, i).land - su.offEnd; m += x; m2 += x * x; if (x > su.view.x0 && x < su.view.x1) inside++; }
  m /= N; const se = Math.sqrt((m2 / N - m * m) / N);
  ok(Math.abs(m) < 3 * se, `one photon: the clicks are centred on the oven's line in the frame of the stage (mean ${m.toFixed(4)} +/- ${se.toFixed(4)} um, ${N} atoms; numerical)`);
  ok(inside / N > 0.995, `   ${(100 * inside / N).toFixed(2)} % of the clicks land inside the window`);
  for (const [name, raw] of [['two photons', { n: 2 }], ['Poisson, mean 2', { kind: 'poisson', nbar: 2 }], ['1995 fit', { kind: 'chapman' }]]) {
    const s2 = G({ d: 0.5, ...raw }); let a = 0, a2 = 0; const n2 = 3000; for (let i = 0; i < n2; i++) { const x = M.recordAt(s2, i).land - s2.offEnd; a += x; a2 += x * x; } a /= n2; const e2 = Math.sqrt((a2 / n2 - a * a) / n2);
    ok(Math.abs(a) < 3.3 * e2, `   ${name}: mean ${a.toFixed(4)} +/- ${e2.toFixed(4)} um`);
  }
  const off = G({ laser: false }); ok(off.bend === 0 && Math.abs(off.offEnd - off.q.sep) < 1e-12, 'laser off: no bend, the frame is the one that follows the middle of the two paths');
  const sl = M.setup({ geom: 'slits' }); let b = 0, b2 = 0; for (let i = 0; i < 3000; i++) { const x = M.recordAt(sl, i).land - sl.offEnd; b += x; b2 += x * x; } b /= 3000; const eb = Math.sqrt((b2 / 3000 - b * b) / 3000);
  ok(Math.abs(sl.offEnd - sl.bend * (2 * sl.q.T - sl.tL)) < 1e-12 && Math.abs(sl.view.x0 + sl.view.x1) < 1e-12 && Math.abs(b) < 3.3 * eb, `two slits: same frame behind the laser; clicks centred (mean ${b.toFixed(4)} +/- ${eb.toFixed(4)} um)`);
  // the detector slit and the screen density use the same frame: the density integrates to 1 over the window and its mean is the clicks' mean
  const den = M.screenDensity(su, 0, 1200, M.recordBins(su, 48)); let tot = 0, mx = 0; const dx = den.xs[1] - den.xs[0]; for (let i = 0; i < den.xs.length; i++) { tot += den.rho[i] * dx; mx += den.rho[i] * dx * den.xs[i]; }
  ok(Math.abs(tot - 1) < 5e-3 && Math.abs(mx / tot) < 0.02, `screen density in the frame: total ${tot.toFixed(4)}, mean ${(mx / tot).toFixed(4)} um`);
  const win = M.detWindow(su, { pos: 0.5, width: 0.2 }); ok(Math.abs(win.lo + win.hi) < 1e-12, 'detector slit at 50 % is centred on the oven line');
  // lazy build = build at once
  const opt = { NZ: 300, NX: 200, widthPx: 600, heightPx: 400, kind: 'mix' }, c1 = M.buildCarpet(su, null, opt), c2 = M.buildCarpet(su, null, { ...opt, lazy: true }); let steps = 0; while (!c2.step(0.5)) steps++;
  let dd = 0; for (let o = 0; o < c1.D.length; o++) dd = Math.max(dd, Math.abs(c1.D[o] - c2.D[o]), Math.abs(c1.C[o] - c2.C[o]));
  ok(dd === 0 && c1.z0 === -M.LEAD * zE, `the wave built a few columns at a time equals the wave built at once (${steps} pauses); the incoming beam takes ${M.LEAD} of the flight`);
  // Many Worlds count
  const live = M.liveBins(su), Mb = live.length; let sum2 = 0; for (const x of live) for (const y of live) sum2 += 10 ** M.historyWeight(su.bins, [{ bin: x.index }, { bin: y.index }]);
  ok(Mb === 9 && Math.abs(sum2 - 1) < 1e-12 && Math.abs(M.branchCount(Mb, 2) - Math.log10(81)) < 1e-12 && M.branchCount(Mb, 0) === 0, `Many Worlds: the ${Mb * Mb} histories of two atoms have weights that add to ${sum2.toFixed(12)}; count 9^2 = 81`);
  const recs = []; for (let i = 0; i < 500; i++) recs.push(M.recordAt(su, i)); const lw = M.historyWeight(su.bins, recs), ent = -live.reduce((a, x) => a + x.w * Math.log10(x.w), 0);
  ok(Math.abs(lw / 500 + ent) < 0.03, `   log10 weight of a recorded history of 500 atoms: ${lw.toFixed(1)}, per atom ${(lw / 500).toFixed(4)} against minus the entropy of the weights ${(-ent).toFixed(4)} (numerical)`);
  ok(M.liveBins(G({ laser: false })).length === 1, '   laser off: one branch however many atoms pass');
}

// 0.7.1: the crests in the frame of the stage, the wavefronts of the mixture, the brightness along the beam
{
  const NZ = 728, NX = 718, opt = { NZ, NX, widthPx: 728, heightPx: 718, kind: 'mix' }, wrap = (a) => a - TAU * Math.round(a / TAU);
  const colOf = (c, z) => Math.round((z - c.z0) / (c.z1 - c.z0) * NZ - 0.5), rowOf = (c, xDisp) => Math.round((c.x1 - xDisp) / (c.x1 - c.x0) * NX - 0.5), ph = (c, i, j) => Math.atan2(c.S[i * NZ + j], c.C[i * NZ + j]);
  // wavefronts at right angles to the rays: a beam that moves across the frame with the velocity 2 kappa q has rays of slope 2 kappa q ppu / (px per ms)
  { const su = M.setup({ laser: false }), q = su.q, c = M.buildCarpet(su, null, opt), ppu = 718 / (c.x1 - c.x0), pxPerMs = 728 / ((c.z1 - c.z0) / q.v * 1e3), ray = 2 * q.kappa * (q.kg / 2) * ppu / pxPerMs;
    const j = colOf(c, 0.5 * q.L), i = rowOf(c, q.sep / 4), pj = wrap(ph(c, i, j + 1) - ph(c, i, j)), pi = wrap(ph(c, i + 1, j) - ph(c, i, j)), ang = (Math.atan(-pi / pj) - Math.atan(ray)) * 180 / Math.PI;
    ok(pj > 0 && pi < 0 && Math.abs(ang) < 1.5, `wavefronts of the upper beam between G1 and G2: normal at ${(Math.atan(-pi / pj) * 180 / Math.PI).toFixed(1)} deg, ray at ${(Math.atan(ray) * 180 / Math.PI).toFixed(1)} deg above the beam axis (difference ${ang.toFixed(2)} deg)`);
    const jb = colOf(c, -0.1 * 2 * q.L), ib = rowOf(c, 0), flat = Math.abs(wrap(ph(c, ib + 12, jb) - ph(c, ib - 12, jb)));
    ok(flat < 0.05, `incoming beam: flat wavefronts (phase differs by ${flat.toFixed(3)} rad over 24 rows about the axis)`);
    const g = M.columnGain(c); let lo = 9, hi = 0; for (let jj = 8; jj < NZ - 8; jj++) { let m = 0; for (let ii = 0; ii < NX; ii++) m = Math.max(m, c.D[ii * NZ + jj]); const v = g[jj] * m / c.ref; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    ok(lo > 0.6 && hi < 2.4, `brightness along the beam: the largest density of a column times its gain stays between ${lo.toFixed(2)} and ${hi.toFixed(2)} of the reference`);
  }
  // the mixture behind the laser: crests of the two beams of the mean-push wave, never stronger than the density, at full contrast where one beam stands alone
  { const su = M.setup({ d: 0.5 }), q = su.q, c = M.buildCarpet(su, null, opt); let worst = 0; for (let o = 0; o < c.D.length; o++) worst = Math.max(worst, Math.hypot(c.C[o], c.S[o]) - c.D[o]);
    const j = colOf(c, 0.6 * q.L), i = rowOf(c, q.sep / 2 * 0.6), o = i * NZ + j, con = Math.hypot(c.C[o], c.S[o]) / c.D[o];
    ok(c.mixed && worst < 1e-6 * c.ref && con > 0.97, `mixture: crest layer never above the density (${(worst / c.ref).toExponential(1)}); crest contrast in the upper beam at 0.6 L = ${con.toFixed(3)} (0.6.0 summed the crests of all photon records there)`);
    const old = M.liveBins(su).reduce((a, b) => a + b.w * Math.cos(b.dK * 0.3), 0);          // what a sum over records leaves 0.3 um off the axis
    ok(Math.abs(old) < 0.5, `   for comparison, the crests of all records added 0.3 um from the beam centre keep ${Math.abs(old).toFixed(2)} of their size`);
  }
  // crests run through the laser plane unbroken (the constant phase of the push is taken out)
  { const su = M.setup({ d: 2 }), q = su.q, c = M.buildCarpet(su, null, opt), jL = colOf(c, su.zL), i = rowOf(c, -su.d * q.lam / 2 - 0.5 * q.sigma0);      // on the outer side of the lower beam, where the other beam is weak
    const step = wrap(ph(c, i, jL - 3) - ph(c, i, jL - 4)), across = wrap(ph(c, i, jL + 2) - ph(c, i, jL - 2) - 4 * step);
    ok(Math.abs(across) < 0.35, `crests cross the laser plane without a break: phase advance over four columns differs from the free one by ${across.toFixed(3)} rad (d = 2 lambda)`);
    const rec = M.recordAt(su, 3), cf = M.buildCarpet(su, rec, { ...opt, kind: 'followed' }), i2 = rowOf(cf, rec.X0 - su.d * q.lam / 2), st2 = wrap(ph(cf, i2, jL - 3) - ph(cf, i2, jL - 4)), ac2 = wrap(ph(cf, i2, jL + 2) - ph(cf, i2, jL - 2) - 4 * st2);
    ok(Math.abs(ac2) < 0.35, `   the same at the centre of the lower beam for the wave of one atom with its own photon (push ${(rec.dK / q.k0).toFixed(2)} hbar k0): ${ac2.toFixed(3)} rad; away from the centre its wavefronts turn by the push, as they should`);
  }
  { const su = M.setup({ geom: 'slits' }), c = M.buildCarpet(su, null, opt); let bad = 0, worst = 0; for (let o = 0; o < c.D.length; o++) { if (!Number.isFinite(c.D[o] + c.C[o] + c.S[o])) bad++; worst = Math.max(worst, Math.hypot(c.C[o], c.S[o]) - c.D[o]); }
    ok(bad === 0 && worst < 1e-6 * c.ref, 'two slits: the same crest layers are finite and never above the density'); }
}
// 0.7.2: Huygens wavelets (a construction on the stage, checks/REVIEW5.md)
{
  const NZ = 728, NX = 718, opt = { NZ, NX, widthPx: 728, heightPx: 718, kind: 'mix' }, wrap = (a) => a - TAU * Math.round(a / TAU);
  for (const [name, raw] of [['laser off', { laser: false }], ['one photon, d = 0.5 lambda', { d: 0.5 }]]) {
    const su = M.setup(raw), q = su.q, c = M.buildCarpet(su, null, opt); c.gz = M.columnGain(c); const wl = M.wavelets(su, c, [0]);
    // the centres are openings of the engine's gratings: laboratory x = m dg, where the wave behind grating 1 is strongest
    let off = 0, n = 0; for (const gr of wl) for (const w of gr.list) { const m = (w.x + su.off(gr.z)) / q.dg; off = Math.max(off, Math.abs(m - Math.round(m))); n++; }
    const w0 = E.makeWave(q, { X0: 0, zL: su.zL, dK: 0 }), at = (x) => E.density(w0, x, 1e-9);
    ok(wl.length === 2 && n >= 4 && off < 1e-9 && at(0) > 100 * at(q.dg / 2), `${name}: ${n} wavelet centres at laboratory x = m dg (every ${wl.step}. opening), where the engine's wave behind grating 1 is ${(at(0) / at(q.dg / 2)).toExponential(0)} times stronger than at (m + 1/2) dg`);
    // tangent to the crests of both beams: along a beam's ray the phase of the wavelet equals the phase of the wave on the stage
    const kT = q.kg / 2 / (718 / (c.x1 - c.x0)), th = Math.atan(kT / c.kPx); let worst = 0, tried = 0;
    // (of the two rays through a point, one belongs to the beam that is there is never ahead of the wave: its phase at a point is that of the wave on the ray through the point, or later)
    for (const gr of wl) for (const w of gr.list) { if (w.a < 0.5) continue; for (const nl of [2, 4]) { let best = 9;
      for (const sg of [1, -1]) {
        const r = nl * TAU / w.k, jg = (gr.z - c.z0) / (c.z1 - c.z0) * NZ, ig = (c.x1 - w.x) / (c.x1 - c.x0) * NX, i = Math.round(ig - 0.5 - sg * r * Math.sin(th)), j = Math.round(jg + r * Math.cos(th) - 0.5), o = i * NZ + j;
        if (i < 0 || i >= NX || Math.hypot(c.C[o], c.S[o]) < 0.9 * c.D[o] || c.D[o] * c.gz[j] < 0.2 * c.ref) continue;      // only where one beam stands alone
        const d = wrap(w.ph + w.k * Math.hypot(j + 0.5 - jg, i + 0.5 - ig) - Math.atan2(c.S[o], c.C[o])); best = Math.min(best, Math.abs(d)); }
      if (best < 9) { worst = Math.max(worst, best); tried++; } } }
    ok(tried >= 4 && worst < 0.8, `   ${name}: the arcs touch the crests of the beams: phase of wavelet and wave differ by at most ${worst.toFixed(2)} rad (an eighth of a wavelength is 0.79) at 2 and 4 wavelengths along the rays (${tried} points; rays ${(th * 180 / Math.PI).toFixed(1)} deg from the axis)`);
    const rr = M.waveletRadii(c, wl[0].list[0], 1.234), lam = TAU / wl[0].list[0].k;
    ok(rr.length >= 6 && rr.every((r, k) => r < M.WAVELET.reach * TAU / c.kPx && (k === 0 || Math.abs(r - rr[k - 1] - lam) < 1e-9)) && Math.abs(M.waveletRadii(c, wl[0].list[0], 1.234 + 0.5)[0] - rr[0] - 0.5 / wl[0].list[0].k) < 1e-9, `   ${name}: one arc a wavelength (${lam.toFixed(1)} px), out to ${M.WAVELET.reach} wavelengths; the radius grows with the crest phase`);
  }
  ok(M.wavelets(M.setup({ geom: 'slits' }), M.buildCarpet(M.setup({ geom: 'slits' }), null, opt)) === null && M.wavelets(M.setup({ scale: 'lab' }), M.buildCarpet(M.setup({ scale: 'lab' }), null, opt)) === null, 'no wavelets with two slits (the engine wave is already curved) or at lab scale (bars not to scale)');
  const f = { mode: 'beam', front: 0.2, frontW: 0.01 }; ok(M.envelopeAt(f, 0.1) > 0.999 && M.envelopeAt(f, 0.3) < 0.001 && M.envelopeAt({ mode: 'beam', front: Infinity }, 5) === 1 && M.envelopeAt({ mode: 'idle' }, 0) === 0, 'leading edge of a run: full wave behind the front, none ahead; a steady beam once it has reached the screen');
}
// 0.9.0: the detector cases of the 1995 experiment (Fig. 3). Three routes: the acceptance in the momentum, the density on the screen, the atoms
{ const C = (c, o = {}) => M.setup({ cas: c, scale: 'lab', kind: 'chapman', v: M.CASES[c].v, d: 0.5, ...o }), all = M.setup({ scale: 'lab', kind: 'chapman', d: 0.5 }).V;
  const boxes = C('I').settings.collimator; ok(Math.abs(boxes[0] - boxes[1] - 10) < 1e-9 && Math.abs(boxes[0] + boxes[1] - 40.6) < 0.1, `1995 cases: the laser-off beam at the third grating is a trapezoid, ${(boxes[0] - boxes[1]).toFixed(0)} um at the top and ${(boxes[0] + boxes[1]).toFixed(0)} um at the foot (inset of Fig. 3, read: 10 and 37)`);
  for (const c of ['I', 'II', 'III']) { const su = C(c), win = M.detWindow(su, {}), w = M.windowV(su, M.beamDensity(su), win), b = E.betaThrough(su.d, su.dist, M.caseAcceptance(su)), V = M.caseVof(su, 0.5), N = 5000, got = [];
    for (let i = 0; i < N; i++) { const r = M.recordAt(su, i); if (M.inWindow(su, win, r)) got.push(r); } const f = M.fringe(su, got.map((r) => r.land)), K = got.reduce((a, r) => a + r.dK, 0) / got.length / su.q.k0;
    ok(Math.abs(w.V - V) < 0.025 && Math.abs(w.share - b.share) < 0.005 && Math.abs(f.V - V) < 3.5 * f.sigmaV && Math.abs(got.length / N - b.share) < 3.5 * Math.sqrt(b.share / N) && Math.abs(K - b.meanK) < 0.08, `   case ${c}, d = 0.5: V in the slit ${V.toFixed(3)} (acceptance), ${w.V.toFixed(3)} (density), ${f.V.toFixed(3)} +/- ${f.sigmaV.toFixed(3)} (${got.length} of ${N} atoms); share ${b.share.toFixed(3)}, mean push ${b.meanK.toFixed(2)} hbar k0`); }
  const curve = [0.25, 0.5, 0.75, 1].map((d) => M.caseVof(C('I'), d)), read = [0.93, 0.71, 0.47, 0.28];
  ok(curve.every((v, i) => Math.abs(v - read[i]) < 0.03), `   case I against the curve of Fig. 3 (read from the figure, +/- 0.02) at d = 0.25, 0.5, 0.75, 1: ${curve.map((v) => v.toFixed(2)).join(', ')} and ${read.join(', ')}`);
  const back = (curve[1] - all) / (1 - all); ok(back > 0.6 && back < 0.75, `   regained at d = lambda / 2: ${(100 * back).toFixed(0)} % of the lost visibility (the paper: "over 60%"); without the slit V = ${all.toFixed(3)}`);
  ok(Math.abs(E.betaThrough(0.5, C('II').dist, M.caseAcceptance(C('II'))).meanK - 1.5) < 0.05, '   case II: the mean accepted push is the 1.5 hbar k0 of the text');
  const c3 = M.caseVof(C('III'), 0.5); ok(Math.abs(c3 - 0.44) < 0.04, `   case III at d = 0.5: ${c3.toFixed(2)} (curve of Fig. 3: 0.44; the place of the slit was chosen for this, the paper does not give it)`);
}
// 0.9.3: numbers quoted in the Physics tab
{ for (const [geom, mean] of [['gratings', 10.4], ['slits', 0.5]]) { const su = M.setup({ geom, d: 0.5 }), q = su.q;
    const per = 2 * q.kappa * q.k0 * (2 * q.T - su.zL / q.v * 1e3) / q.dg; let got = per;
    if (geom === 'gratings') got = (E.centreAtG3(q, { X0: 0, zL: su.zL, dK: q.k0 }) - E.centreAtG3(q, { X0: 0, zL: su.zL, dK: 0 })) / q.dg;
    ok(Math.abs(per - mean) < 0.05 && Math.abs(got - per) < 1e-9, `text, ${geom}: at d = lambda / 2 one photon moves the atom by ${per.toFixed(2)} fringe periods on average and ${(2 * per).toFixed(2)} at most`);
    ok(Math.abs(M.flightGrid(su).length - 100) < 5, `   ${geom}: a guided path is stored at ${M.flightGrid(su).length} points ("about 100")`); } }
// 0.13.0: the mixture over photon records from shifted copies of one wave (model.mixtureColumn) against the wave for every record
{ const rel = (a, b) => { let m = 0, top = 0; for (let i = 0; i < a.length; i++) { m = Math.max(m, Math.abs(a[i] - b[i])); top = Math.max(top, Math.abs(b[i])); } return m / top; };
  for (const [name, o] of [['default', {}], ['d = 0.1', { d: 0.1 }], ['d = 1.9', { d: 1.9 }], ['3 photons', { n: 3 }], ['Poisson', { kind: 'poisson', nbar: 2 }], ['beam 0', { beam: 0 }], ['two slits', { geom: 'slits' }], ['lab scale', { scale: 'lab' }], ['case I', { cas: 'I', scale: 'lab', kind: 'chapman' }]]) {
    const su = M.setup(o); M.MIX.fast = false; const d0 = M.beamDensity(su), c0 = M.buildCarpet(su, null, { NZ: 300, NX: 460, widthPx: 820, heightPx: 760, kind: 'mix' }); M.MIX.fast = true; const d1 = M.beamDensity(su), c1 = M.buildCarpet(su, null, { NZ: 300, NX: 460, widthPx: 820, heightPx: 760, kind: 'mix' });
    ok(rel(d1.rho, d0.rho) < 2e-5 && rel(c1.D, c0.D) < 5e-3, `mixture from shifted copies, ${name}: density on the screen to ${rel(d1.rho, d0.rho).toExponential(1)}, the stage to ${rel(c1.D, c0.D).toExponential(1)} of its largest value`); } }
console.log(failed ? `${failed} FAILED` : 'all passed'); process.exit(failed ? 1 : 0);
