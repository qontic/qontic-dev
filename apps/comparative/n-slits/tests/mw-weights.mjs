// Weights under the Many Worlds pictures (4.15.2): always written, short form in small tiles.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {branchLabel} from '../js/mw-branching.js';
assert.equal(branchLabel(49,.038),'50 · 3.80%');
assert.equal(branchLabel(0,8.49e-5),'1 · 0.00849%');
assert.equal(branchLabel(0,1e-9),'1 · <0.001%');
assert.equal(branchLabel(0,0),'1 · 0%');
assert.equal(branchLabel(49,.038,true),'3.8%');
assert.equal(branchLabel(49,.25,true),'25%');
assert.equal(branchLabel(0,8.49e-5,true),'<0.1%');
for(let i=0;i<=1000;i++)assert(!/e/.test(branchLabel(0,i/1000,true)+branchLabel(0,i/1000)),`no exponent at ${i/1000}`);
assert(!/mw-show-probabilities/.test(fs.readFileSync(new URL('../js/mw-branching.js',import.meta.url),'utf8')));
console.log('mw weights: ok');
