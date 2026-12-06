// The noun for the gas (js/gas-noun.js): molecules for CH₄, N₂, H₂, D₂; atoms for He, Ne, Ar, Kr, Xe; "gas particle" otherwise.
//   node tests/gas-noun.test.mjs
import assert from 'node:assert/strict';
import { gasNoun } from '../js/gas-noun.js';
import { GASES } from '../js/physics/constants.js';
for (const g of ['CH4', 'N2', 'H2', 'D2']) assert.equal(gasNoun(g), 'gas molecule');
for (const g of ['He', 'Ne', 'Ar', 'Kr', 'Xe']) assert.equal(gasNoun(g, { plural: true }), 'gas atoms');
assert.equal(gasNoun('none'), 'gas particle');
assert.deepEqual(Object.keys(GASES).filter(g => !['CH4', 'N2', 'H2', 'D2', 'He', 'Ne', 'Ar', 'Kr', 'Xe'].includes(g)), [], 'a new gas needs its noun');
console.log('PASS  gas noun: molecules CH₄, N₂, H₂, D₂; atoms He, Ne, Ar, Kr, Xe');
