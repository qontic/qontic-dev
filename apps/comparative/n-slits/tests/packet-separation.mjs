// Packet separation (4.15): centres of successive packets are separation·σₓ apart, for any
// wavelength and packet length; old links (interval in ps) convert to the same distance.
import assert from 'node:assert/strict';
import {DEFAULT_PACKET_SEPARATION,packetPeriod,separationFromPeriod,sourceEnvelope} from '../js/source-packet-model.js';
const peak=(t,p)=>{let best=-1,at=0;for(let x=-30;x<=30;x+=.01){const v=sourceEnvelope(x,t,p).rho;if(v>best){best=v;at=x;}}return at;};
for(const lambda of [20,50,70])for(const sx of [.5,1,2])for(const n of [2,10,17]){
 const p={sx,k:2*Math.PI*100/lambda,wall:2.25,screen:12.25,launch:-2.25,initialCenter:-8},T=packetPeriod(n,p),t=20/p.k;
 // a packet launched T later is n·σₓ behind
 if(n*sx<=20)assert(Math.abs(peak(t,p)-peak(t-T,p)-n*sx)<.03,`λ ${lambda}, σₓ ${sx}, ${n}σ`);
 assert(Math.abs(separationFromPeriod(T,p)-n)<1e-12);
}
// At the default the envelopes are well apart: |ψ|² midway is below 1e-5 of the peak.
{const p={sx:1,k:4*Math.PI,wall:2.25,screen:12.25,launch:-2.25,initialCenter:-8},c=peak(1,p),h=sourceEnvelope(c,1,p).rho;
 assert(sourceEnvelope(c+DEFAULT_PACKET_SEPARATION/2,1,p).rho/h<1e-5);}
// 85 ps electrons at λ = 50 nm: v = h/(mλ) = 14.55 km/s → 1236 nm = 12.4σ (σₓ = 100 nm)
{const hbar=1.054571817e-34,m=9.1093837e-31,p={sx:1,k:4*Math.PI},v=2*Math.PI*hbar/(m*50e-9),unit=m*1e-14/hbar;
 const n=separationFromPeriod(85e-12/unit,p);assert(Math.abs(n-v*85e-12/1e-7)<1e-9);assert(Math.abs(n-12.36)<.02);}
console.log('packet separation: ok');
