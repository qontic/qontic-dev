// Every number quoted in the quiz against the value the page shows: V from the display model at the default settings
// (beam with its spread of speeds), D and the best guess from the engine. Run: node tests/quiz-numbers.test.mjs
import * as E from '../js/physics/engine.js';
import * as M from '../js/model.js';
import { QUESTIONS } from '../js/quiz-text.js';
let failed = 0, n = 0;
for (const q of QUESTIONS) for (const c of q.numbers || []) {
  const dist = { kind: 'fixed', n: c.n };
  const got = c.kind === 'V' ? M.setup({ d: c.d, n: c.n, laser: c.n > 0 }).V : c.kind === 'D' ? E.distinguishability(c.d, dist) : c.kind === 'guess' ? (1 + E.distinguishability(c.d, dist)) / 2 : Math.sin(Math.PI / c.groups) / (Math.PI / c.groups);
  const ok = Math.abs(got - c.value) < 0.006; n++; if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${q.id}: ${c.kind} quoted ${c.value}, ${c.kind === 'V' ? 'page' : 'engine'} ${got.toFixed(4)}`);
}
for (const q of QUESTIONS) { const ok = q.answers.some((a) => a.id === q.answer) && q.question && q.explain; if (!ok) { failed++; console.log(`FAIL ${q.id}: answer id or text missing`); } }
console.log(failed ? `${failed} FAILED` : `all passed (${n} numbers, ${QUESTIONS.length} questions)`); process.exit(failed ? 1 : 0);
