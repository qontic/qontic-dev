// node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../js/sg-engine.js';

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const test = (name, fn) => { fn(); console.log('ok -', name); };
const CASES = [[90, 0], [45, 0], [120, 30], [60, 150]].flatMap(([theta, phi]) => [['thin', 1], ['finite', 1], ['finite', 3.2]].map(([field, magL]) => ({ theta, phi, field, magL })));

// The reference is 1.1.1's own code run with 64 times finer steps: the same equations, without
// the error of its first-order steps (up to 0.09 in these cases).
test('paths and probabilities are those of the equations of version 1.1.1', () => {
  const { cases } = JSON.parse(readFileSync(new URL('./published-reference.json', import.meta.url)));
  let worst = 0;
  for (const c of cases) {
    const s = { theta: c.theta, phi: c.phi, field: c.field, magL: c.L }, p = E.integrate(c.x, c.y, s);
    [40, 65, 80, 130].forEach((i, k) => ['x', 'y', 'z'].forEach((q, j) => { worst = Math.max(worst, Math.abs(p[i][q] - c.path[k][j])); }));
    assert.ok(Math.abs(E.probabilities(c.theta, c.phi).pP - c.pP) < 1e-15);
  }
  assert.ok(worst < 0.002, `largest difference ${worst}`);
});

test('Born probabilities against the spinor product', () => {
  for (const [t, f] of [[0, 0], [90, 0], [37, 110], [180, 45]]) {
    const r = Math.PI / 360, amp = Math.cos(t * r) * Math.cos(f * r) + Math.sin(t * r) * Math.sin(f * r);
    const { pP, pM } = E.probabilities(t, f);
    assert.ok(Math.abs(pP - amp * amp) < 1e-14 && Math.abs(pP + pM - 1) < 1e-14);
  }
});

test('the dividing plane separates the two arms', () => {
  // thin magnet: the arms are ten widths apart at the screen, so the side of the hit is the result
  for (const s of CASES.filter((q) => q.field === 'thin')) {
    const n = E.nHat(s.phi), c = E.dividingPlane(s);
    for (const [d, sign] of [[0.004, 1], [-0.004, -1]]) { const e = E.integrate((c + d) * n.x, (c + d) * n.y, s)[E.STEPS]; assert.equal(Math.sign(e.x * n.x + e.y * n.y), sign); }
  }
});

test('counts follow the Born rule and the hits follow |Ψ|² at the screen', () => {
  const N = 6000;
  for (const s of CASES) {
    const { pP, pM } = E.probabilities(s.theta, s.phi), n = E.nHat(s.phi);
    const sig = (s.field === 'finite' ? E.sigmaAt(E.Z_DET) : E.SIG * 1.5) / Math.SQRT2, sep = E.waveAt(1, s).sep;
    let up = 0, m = 0, v = 0, vt = 0;
    for (let i = 0; i < N; i++) {
      const r = E.sampleRun(s, rnd), e = r.path[E.STEPS], a = e.x * n.x + e.y * n.y, t = e.x * n.y - e.y * n.x;
      up += r.up / N; m += a / N; v += a * a / N; vt += t * t / N;
    }
    const mean = (pP - pM) * sep, sq = sig * sig + sep * sep;    // moments of the two-arm density
    const ok = (what, x, want, err) => assert.ok(Math.abs(x - want) < 4 * err, `${JSON.stringify(s)} ${what}: ${x} vs ${want} ± ${err}`);
    ok('P+', up, pP, Math.sqrt(pP * pM / N));
    ok('mean', m, mean, Math.sqrt((sq - mean * mean) / N));
    ok('mean square', v, sq, Math.sqrt((2 * sig ** 4 + 4 * sig * sig * sep * sep) / N));
    ok('across', vt, sig * sig, sig * sig * Math.sqrt(2 / N));
  }
});

test('a certain result: every particle gives it', () => {
  for (const field of ['thin', 'finite']) for (let i = 0; i < 300; i++) {
    assert.equal(E.sampleRun({ theta: 0, phi: 0, field, magL: 1 }, rnd).up, true);
    assert.equal(E.sampleRun({ theta: 180, phi: 0, field, magL: 1 }, rnd).up, false);
  }
});

test('sampleHit: thin magnet, the hit is on the side asked for', () => {
  for (const s of CASES.filter((q) => q.field === 'thin')) {
    const n = E.nHat(s.phi);
    for (let i = 0; i < 100; i++) for (const up of [true, false]) { const h = E.sampleHit(s, up, rnd); assert.equal(h.x * n.x + h.y * n.y > 0, up); }
  }
});

test('the drawn arms and the guiding arms have the same centres', () => {
  const s = { theta: 90, phi: 0, field: 'finite', magL: 2 };
  assert.equal(E.waveAt(1, s).sep, E.finiteSep(E.Z_DET, 2));
  assert.equal(E.waveAt(1, { ...s, field: 'thin' }).sep, E.KICK);
  assert.equal(E.waveAt(0.2, s).divided, false);
});
console.log('engine: all checks pass');
