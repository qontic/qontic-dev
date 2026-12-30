// node dev/schrodingers-cat/tests/engine.test.mjs
import assert from 'node:assert/strict';
import '../engine.js';
const {N,chainStart,copyLink,prob,collapse,runOrthodox,runPilot,runMany}=globalThis.CatEngine;
let a=20261230;const rnd=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-12,`${x} vs ${y}`);
for(const p of[.5,.2,.9]){
  // The full chain holds only "all alive" and "all dead", with the atom's own weights.
  let s=chainStart(p);for(let i=1;i<N;i++)s=copyLink(s,i);
  near(s.reduce((n,x)=>n+x*x,0),1);near(s[2**N-1]**2,p);near(s[0]**2,1-p);
  for(let i=0;i<N;i++)near(prob(s,i),p);
  // The counts do not depend on where the line is, or on the view.
  const M=100000,sg=Math.sqrt(p*(1-p)/M);
  const runs=[1,2,3,4,5].map(c=>['line at link '+c,()=>runOrthodox(p,c,rnd)]).concat([['Pilot Wave',()=>runPilot(p,rnd)],['Many Worlds',()=>runMany(p,rnd)]]);
  for(const[name,run]of runs){let d=0;for(let i=0;i<M;i++)d+=run();const z=(d/M-p)/sg;assert.ok(Math.abs(z)<4.5,`${name}, p=${p}: z=${z}`)}
}
// After a collapse at link 3, links 0 to 3 agree.
let s=chainStart(.5);for(let i=1;i<4;i++)s=copyLink(s,i);
for(const r of[.1,.9]){const c=collapse(s,3,r);for(let i=0;i<4;i++)near(prob(c.s,i),c.out)}
console.log('engine: all checks passed');
