// Worker for the density-matrix computations of the stage (js/physics/master.js, js/physics/carpet.js):
//   { id, kind: 'molecule', params, u, times, v } → the reduced density of one molecule along its flight (its collisions
//     unread: ρ → η(x − x′)ρ at each of them), at 61 planes, on the carpet grid; with `w`, also ρ(x, x′) itself on an M × M window
//     [−w, w]² of the molecule's frame (nearest grid points; interleaved re/im), for the under-the-hood panel;
//   { id, kind: 'carpet', params, nbar } → the harmonics of the beam density at 61 planes (the ensemble carpet).
import { parseParams, setupFrom } from './engine.js?v=2.11.1';
import { carpetSetup, ensembleCarpet } from './carpet.js?v=2.11.1';
import { initialRho, evolveRho, density } from './master.js?v=2.11.1';

const STEPS = 60;
self.onmessage = ({ data }) => {
  try {
    const S = setupFrom(parseParams(data.params));
    if (data.kind === 'carpet') {
      const K = ensembleCarpet(S, { nbar: data.nbar, steps: STEPS });
      self.postMessage({ id: data.id, kind: 'carpet', c: K.c, V: Array.from(K.V) });
      return;
    }
    const C=carpetSetup(S), rho=initialRho(C,{u:data.u});
    const grid={x0:C.x[0],dx:C.dx,N:C.N};
    let chunk=[];
    const M=data.M||128, wantWin=!!data.w;   // ρ(x, x′) on M × M points at the grid's own spacing, centred on the molecule at each plane
    const win=state=>{const N=C.N,d=density(C,state);let m0=0,m1=0;for(let i=0;i<N;i++){m0+=d[i];m1+=d[i]*i;}
      const i0=Math.max(0,Math.min(N-M,Math.round(m1/Math.max(1e-300,m0))-M/2)),out=new Float32Array(2*M*M);
      for(let i=0;i<M;i++)for(let j=0;j<M;j++){const k=(i0+i)*N+i0+j,o=2*(i*M+j);out[o]=state.re[k];out[o+1]=state.im[k];}return {out,i0};};
    function stream(frame,state){
      const W=wantWin?win(state):null;chunk.push([frame,Float32Array.from(density(C,state)),W?W.out:null,W?W.i0:0]);
      if(chunk.length===4||frame===STEPS){
        self.postMessage({id:data.id,grid,win:wantWin?{M}:null,chunk,done:frame===STEPS},chunk.flatMap(a=>a[2]?[a[1].buffer,a[2].buffer]:[a[1].buffer]));chunk=[];
      }
    }
    stream(0,rho);
    evolveRho(C,{rho,steps:STEPS,collisions:data.times,D:C.D*C.v/data.v,onStep:(s,r)=>stream(Math.round(s*STEPS),r)});
  } catch (err) { self.postMessage({ id: data.id, error: String(err?.message || err) }); }
};
