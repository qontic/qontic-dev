// Web Worker: histories of many molecules for fast-forward runs (no pictures). Same random numbers as the main thread.
// With extra: true it also returns, for each molecule, its vacuum twin's click (the same start, quantile and G2 draw, no kicks) and
// the fringe shift its kicks wrote, Δx = Σ (q/k) L g(s) (µm): the Pilot Wave twin screen and the record-sorted screen use them.
import { parseParams, setupFrom, nsimFn } from './engine.js?v=2.11.1';
import { draws, history } from './simulate.js?v=2.11.1';
import { gPath } from './scattering.js?v=2.11.1';

onmessage = ({ data }) => {
  const { id, params, seed, first, count, extra = false } = data;
  try {
    const p = parseParams(params), S = setupFrom(p), nf = nsimFn(S, p);
    const hit = new Float64Array(count), alive = new Uint8Array(count), ncol = new Uint16Array(count);
    const twin = extra ? new Float64Array(count) : null, dx = extra ? new Float64Array(count) : null;
    for (let i = 0; i < count; i++) {
      const dr = draws(S, seed, first + i, nf, p.dv), h = history(S, dr, { det: p.det });
      hit[i] = h.hit ?? NaN; alive[i] = h.alive ? 1 : 0; ncol[i] = h.ncol;
      if (extra) {
        twin[i] = history(S, dr, { det: p.det, kicks: [] }).hit ?? NaN;
        const k = 2 * Math.PI * dr.v / (S.v * S.lam); dx[i] = dr.q.reduce((a, q, j) => a + q / k * S.L * 1e6 * gPath(dr.times[j]), 0);
      }
    }
    const out = { id, first, count, hit, alive, ncol, twin, dx };
    postMessage(out, [hit.buffer, alive.buffer, ncol.buffer, ...(extra ? [twin.buffer, dx.buffer] : [])]);
  } catch (err) { postMessage({ id, error: String(err?.message || err) }); }
};
