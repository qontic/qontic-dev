// node apps/comparative/measurement-detector/tests/engine.test.mjs
import { createModel, DEFAULTS, X0, Y0, Z0, VX, sampleBornSeed, waveSeeds } from '../js/engine.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) { pass++; console.log(`ok   ${name}`); } else { fail++; console.log(`FAIL ${name} ${detail}`); } };
const close = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
// seeded generator so the statistical checks are repeatable
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296; }; }
const SETTINGS = [{}, { coupling: 0.1 }, { coupling: 3 }, { dur: 0 }, { dur: 2.5, coupling: 1.2 }, { offset: -1.2, sx: 1.4 }, { offset: 1.5, sy: 0.35, coupling: 0.25 }];

// 1. the closed-form pointer shift against a direct integration of dY/dt = g(t) A(X(t))
{
  let worst = 0;
  for (const over of SETTINGS) {
    const m = createModel(over), p = m.params, steps = 20000, t1 = p.tm + p.dur + 0.3;
    for (const xi of [-5, -3.6, -3, -2.2, -0.4]) {
      let y = 0; const h = t1 / steps;
      for (let i = 0; i < steps; i++) { const a = i * h, b = a + h, mid = (a + b) / 2; y += p.coupling * m.A(xi + VX * mid) * (m.couplingProgress(b) - m.couplingProgress(a)); }
      worst = Math.max(worst, Math.abs(y - m.shift(xi, t1)));
    }
  }
  check('pointer shift equals a direct numerical integration of the guidance equation (7 settings)', worst < 2e-3, String(worst));
}

// 2. after the shift the pointer reading is A exactly, plus the pointer's own starting offset
{
  let ok = true;
  for (const over of SETTINGS) {
    const m = createModel(over);
    for (const s of [{ nx: 0, ny: 0, nz: 0 }, { nx: 1.3, ny: -0.7, nz: 0.4 }, { nx: -2, ny: 1.9, nz: -1 }]) {
      const st = m.initial(s), c = m.config(m.readoutEnd(), st);
      if (!close(c.reading, c.a + (st.y - Y0) / m.params.coupling, 1e-10)) ok = false;
      if (!close(c.record, c.reading + (st.z - Z0) / m.params.gz, 1e-10)) ok = false;
      if (!close((c.z - Z0) / m.params.gz, c.record, 1e-10)) ok = false;
    }
  }
  check('reading = A + (pointer start)/G and record = reading + (record start)/gz, in every setting', ok);
  const m = createModel(); const c = m.config(m.tCentre(), m.initial({ nx: 0, ny: 0, nz: 0 }));
  check('the packet centre at the middle of the interaction has A = offset', close(c.a, DEFAULTS.offset));
  const before = m.config(m.params.tm - 0.5, m.initial({ nx: 0.3, ny: 0.2, nz: 0.1 })), st = m.initial({ nx: 0.3, ny: 0.2, nz: 0.1 });
  check('before the interaction only x changes', close(before.y, st.y) && close(before.z, st.z));
}

// 3. the duration does not change what is measured: A at the middle of the interaction
{
  let worst = 0;
  for (const dur of [0, 0.5, 1.5, 2.5]) { const m = createModel({ dur }); const st = m.initial({ nx: 0.7, ny: 0, nz: 0 }); worst = Math.max(worst, Math.abs(m.config(m.readoutEnd(), st).reading - m.config(m.readoutEnd(), st).a)); }
  check('a pointer that starts at its centre reads A exactly, for any duration', worst < 1e-12, String(worst));
}

// 4. the mean of many records is <A>; their spread is sqrt(sx² + (sy/G)² + (sz/gz)²)
{
  let ok = true;
  for (const over of SETTINGS) {
    const m = createModel(over), rng = mulberry(20261216), N = 60000, t = m.readoutEnd();
    let s1 = 0, s2 = 0, a1 = 0;
    for (let i = 0; i < N; i++) { const c = m.config(t, m.initial(sampleBornSeed(rng))); s1 += c.record; s2 += c.record ** 2; a1 += c.a; }
    const mean = s1 / N, sd = Math.sqrt(s2 / N - mean ** 2), se = m.readingSpread() / Math.sqrt(N);
    const okMean = Math.abs(mean - m.params.offset) < 4 * se, okSd = Math.abs(sd / m.readingSpread() - 1) < 0.02, okA = Math.abs(a1 / N - m.params.offset) < 4 * m.params.sx / Math.sqrt(N);
    if (!(okMean && okSd && okA)) ok = false;
    console.log(`     ${JSON.stringify(over)}: mean ${mean.toFixed(3)} (<A> ${m.params.offset}, s.e. ${se.toFixed(3)}), spread ${sd.toFixed(3)} (predicted ${m.readingSpread().toFixed(3)})`);
  }
  check('60,000 random runs in 7 settings: mean record = <A> within 4 s.e.; spread within 2 % of the prediction', ok);
}

// 5. weak against sharp: how far one reading strays from the system's own A
{
  const rms = (over) => { const m = createModel(over), rng = mulberry(3); let s = 0; const N = 20000; for (let i = 0; i < N; i++) { const c = m.config(m.readoutEnd(), m.initial(sampleBornSeed(rng))); s += (c.reading - c.a) ** 2; } return Math.sqrt(s / N); };
  const weak = rms({ coupling: 0.25 }), sharp = rms({ coupling: 3 });
  check('one reading strays from A by sy/G: weak 3.28, sharp 0.27', Math.abs(weak - 0.82 / 0.25) < 0.08 && Math.abs(sharp - 0.82 / 3) < 0.01, `${weak} ${sharp}`);
}

// 6. sampling and wave samples
{
  const rng = mulberry(7), N = 40000; let sx = 0, sxx = 0;
  for (let i = 0; i < N; i++) { const s = sampleBornSeed(rng); sx += s.nx; sxx += s.nx * s.nx; }
  check('sampled standardized coordinates have mean 0 and variance 1', Math.abs(sx / N) < 0.02 && Math.abs(sxx / N - 1) < 0.03);
  const w = waveSeeds(); let m2 = 0; for (const s of w) m2 += s.nx * s.nx + s.ny * s.ny + s.nz * s.nz;
  check('wave samples: 5200 points with unit variance', w.length === 5200 && Math.abs(m2 / (3 * w.length) - 1) < 0.05);
  const m = createModel(), e = m.ensemble({ nx: 0.1, ny: 0.2, nz: 0.3 }, 500, 1), meanX = e.reduce((a, q) => a + q.x, 0) / e.length;
  check('ensemble of 500 runs: first is the sampled run, mean x near the packet centre', e.length === 500 && close(e[0].x, X0 + 0.092) && Math.abs(meanX - X0) < 0.1);
  check('the readout cannot start sooner than 0.8 after the shift ends', close(createModel({ strongDetectorX: 0.5 }).readoutStart(), DEFAULTS.tm + DEFAULTS.dur + 0.8));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
