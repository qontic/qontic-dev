// Schrödinger's cat, preview 0.1. Physics only: no interface code.
// Six two-state links: atom, detector, poison, cat, you, universe. Index bit i = 1 means "decayed / dead" at link i.
const N=6;
function chainStart(p){const s=new Float64Array(1<<N);s[0]=Math.sqrt(1-p);s[1]=Math.sqrt(p);return s}
function copyLink(s,i){const o=new Float64Array(s.length);for(let k=0;k<s.length;k++)o[(k>>(i-1))&1?k^(1<<i):k]=s[k];return o} // link i copies link i-1
function prob(s,i){let q=0;for(let k=0;k<s.length;k++)if((k>>i)&1)q+=s[k]*s[k];return q}
function collapse(s,i,r){const q=prob(s,i),out=r<q?1:0,n=Math.sqrt(out?q:1-q),o=new Float64Array(s.length);for(let k=0;k<s.length;k++)if(((k>>i)&1)===out)o[k]=s[k]/n;return{s:o,out}}
// Orthodox: the chain runs, with the collapse rule applied when link "cut" (1..5) is reached. Returns what you find.
function runOrthodox(p,cut,rnd){let s=chainStart(p);for(let i=1;i<N;i++){s=copyLink(s,i);if(i===cut)s=collapse(s,i,rnd()).s}return prob(s,N-1)>.5?1:0}
// Pilot Wave: definite from the start; the hidden starting point u decides. No collapse.
function runPilot(p,rnd){return rnd()<p?1:0}
// Many Worlds: the full wave stays; one branch is followed with its weight.
function runMany(p,rnd){let s=chainStart(p);for(let i=1;i<N;i++)s=copyLink(s,i);return rnd()<prob(s,N-1)?1:0}
globalThis.CatEngine={N,chainStart,copyLink,prob,collapse,runOrthodox,runPilot,runMany};
