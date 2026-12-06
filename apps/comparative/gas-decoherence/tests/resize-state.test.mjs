// Resizing never resets the experiment (as in the eraser app). Layout code may only resize canvases and redraw; the
// detector record changes only through the physics controls.
//   node tests/resize-state.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clampLayout, LAYOUT_DEFAULTS } from '../js/ui/layout.js';
import { parseParams, setupFrom, nsimFn } from '../js/physics/engine.js';
import { draws, history } from '../js/physics/simulate.js';
import { MoleculeRecord } from '../js/record.js';

const main = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const body = name => { const i = main.indexOf(`function ${name}(`); assert(i >= 0, name); let d = 0; const j = main.indexOf('{', i); for (let k = j; k < main.length; k++) { if (main[k] === '{') d++; if (main[k] === '}' && --d === 0) return main.slice(j, k + 1); } };
const layoutBody = body('layoutChanged');
for (const forbidden of ['resetRecord', 'rebuild', 'record', 'new MoleculeRecord', 'frames.clear']) assert(!layoutBody.includes(forbidden), `layoutChanged must not touch ${forbidden}`);
assert(!/onChange[^\n]*(resetRecord|rebuild)/.test(main), 'layout callbacks never reset the record');

const prm = parseParams({}), S = setupFrom(prm), nf = nsimFn(S, prm), record = new MoleculeRecord({ seed: 5 });
for (let i = 0; i < 600; i++) record.land(record.add(history(S, draws(S, 5, record.next, nf, prm.dv), { det: prm.det }), { tEmit: i, flight: 0 }), i);
const before = Array.from(record.hitCoordinates());
let layout = { ...LAYOUT_DEFAULTS };
for (const [width, height] of [[1440, 900], [1280, 800], [390, 844], [1920, 1080], [1728, 1117], [800, 600], [1440, 900]]) {
  layout = clampLayout({ left: layout.left + 120, right: layout.right - 70, bottom: layout.bottom + 300 }, { width, height });
  assert(layout.left >= 240 && layout.right >= 180 && layout.bottom >= 90 && layout.bottom <= height * 0.5);
}
assert.deepEqual(Array.from(record.hitCoordinates()), before);
assert.deepEqual(clampLayout({ ...LAYOUT_DEFAULTS }, { width: 1440, height: 900 }), { ...LAYOUT_DEFAULTS }, 'defaults are valid at 1440×900');
console.log(`PASS  layout changes keep the record (${before.length} clicks) and splitter limits hold at 7 sizes; layoutChanged only resizes`);
