// Every number the quiz states comes from the model: each question's facts are recomputed from the engine at the
// question's settings (methane, 300 K) and must read the same, and every percentage or decimal in a question's text must
// be one of its facts or a measured constant. Also: each answer id and each setup is valid.   node tests/quiz-numbers.test.mjs
import assert from 'node:assert/strict';
import { parseParams, setupFrom, predict, recordHarmonics } from '../js/physics/engine.js';
import { pct } from '../js/ui/format.js';
import { QUESTIONS } from '../js/quiz-text.js';

const run = p => { const q = parseParams(p ? { gas: 'CH4', p } : { gas: 'none', p: 0 }); const S = setupFrom(q); return { S, q, r: predict(S, q) }; };
const at = new Map([0, 0.5, 2].map(p => [p, run(p)]));
const subset = p => {   // the model's visibility of the molecules with no collision (k0) and with at least one (k1)
  const { S, q } = at.get(p), R = recordHarmonics(S, q, 4);
  const vis = cls => { let c0 = 0, re = 0, im = 0; for (const r of cls) { c0 += r.c[0][0]; re += r.c[1][0]; im += r.c[1][1]; } return 2 * Math.hypot(re, im) / c0; };
  return { k0: vis(R.filter(r => r.k === 0)), k1: vis(R.filter(r => r.k > 0)) };
};
const V0 = at.get(0).r.V0, nbar = p => at.get(p).r.nbar;
const VALUE = {
  V0: () => pct(V0),
  'V0/4': () => pct(V0 / 4),
  'V@0.5': () => pct(at.get(0.5).r.V),
  'V@2': () => pct(at.get(2).r.V),
  'P0@0.5': () => pct(Math.exp(-nbar(0.5))),
  'P0@2': () => pct(Math.exp(-nbar(2))),
  '1-nbar@0.5': () => pct(1 - nbar(0.5)),
  'nbar@0.5': () => nbar(0.5).toFixed(2),
  'nbar%@0.5': () => pct(nbar(0.5)),
  'Vk0@0.5': () => pct(subset(0.5).k0),
  'Vk1@0.5': () => pct(subset(0.5).k1),
  T2: () => pct(at.get(2).r.transmission_G2),
  p0: () => at.get(0.5).r.rate.p0.toFixed(2),
};
const CONSTANTS = new Set(['39 %', '0.5', '0 %']);   // the 2003 measurement without gas; a pressure setting; no fringes at all
const NUMBER = /\d+(?:\.\d+)?\s?%|\b\d+\.\d+\b/g;
const textOf = q => [q.question, q.caption, q.plain, q.explain, ...q.answers.map(a => a.label)].join('\n');
const say = (ok, id, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${id}: ${msg}`); if (!ok) process.exitCode = 1; };

assert.ok(QUESTIONS.length >= 8 && QUESTIONS.length <= 10, 'eight to ten questions');
const kinds = new Set(QUESTIONS.map(q => q.kind));
for (const k of ['predict', 'read', 'explain', 'compare', 'misconception']) assert.ok(kinds.has(k), `a question of kind ${k}`);
for (const q of QUESTIONS) {
  const bad = [];
  assert.ok(q.answers.some(a => a.id === q.answer), `${q.id}: the answer is one of the options`);
  assert.equal(q.explain.split('\n').length, q.answers.length, `${q.id}: one line for the right answer and one per wrong answer`);
  assert.ok(['orthodox', 'pilot', 'mw', undefined].includes(q.setup.view) && (q.setup.send > 0 || q.setup.send === 'start'), `${q.id}: a valid setup`);
  for (const [text, key] of q.facts) {
    assert.ok(VALUE[key], `${q.id}: unknown quantity ${key}`);
    const v = VALUE[key](); if (v !== text) bad.push(`${key} is ${v}, the text says ${text}`);
  }
  const declared = new Set(q.facts.map(f => f[0]));
  for (const m of textOf(q).match(NUMBER) ?? []) { const t = m.replace(/(\d)%/, '$1 %'); if (!declared.has(t) && !CONSTANTS.has(t)) bad.push(`"${t}" is not declared`); }
  say(!bad.length, `quiz-${q.id}`, bad.length ? bad.join('; ') : `${q.facts.length ? q.facts.map(([t, k]) => `${k} = ${t}`).join(', ') : 'no model numbers'}`);
}
