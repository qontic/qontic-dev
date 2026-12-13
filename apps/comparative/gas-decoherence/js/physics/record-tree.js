// The Many Worlds record tree of the gas-decoherence app: the gas is the environment. Pure (no DOM).
// Each molecule splits twice:
//   1. by its gas-record class k = 0, 1, 2, ≥ 3 (number of collisions), weights w_k = ⟨Pois(k; n̄)⟩ over the speeds;
//      the overlap of the path records the gas holds is |γ| = Σ_k w_k I₁^k = R₁ = V/V₀ (1 without gas, → 0 when every
//      molecule is recorded), so the fork opens by arccos R₁;
//   2. by its screen bin b (K equal bins of the counted screen), weights P_k(b), the conditional pattern of its class;
//      different bins are orthogonal records, |γ| = 0.
// Molecules are independent, so a history of n molecules has weight Π w_k P_k(b). Σ_k w_k P_k = P, so every
// coarse-graining (K) and every selection leaves the global prediction unchanged.
import { binProbabilities } from './engine.js?v=2.14.2';

export function recordTree(S, pred, R, { bins = 8, molecules = 2 } = {}) {
  const total = R.reduce((a, r) => a + r.weight, 0);
  const classes = R.map(r => ({ k: r.k, last: r.last, weight: r.weight / total, bins: Array.from(binProbabilities(S, pred, R, r.c, bins)) }));
  const recordOverlap = Math.min(1, Math.max(0, pred.ratio ?? 1));
  return {
    bins, molecules, classes, recordOverlap, depth: 2 * molecules,
    /** Children of the node at `path` (alternating class, bin, class, bin …); weights are absolute (product along the path). */
    children(path, node = { weight: path.reduce((w, v, i) => w * (i % 2 ? classes[path[i - 1]].bins[v] : classes[v].weight), 1) }) {
      if (path.length >= 2 * molecules) return [];
      if (path.length % 2 === 0) return classes.map((c, k) => ({ weight: node.weight * c.weight, kind: 'record', k, last: c.last }));
      const c = classes[path.at(-1)];
      return c.bins.map((p, b) => ({ weight: node.weight * p, kind: 'bin', k: c.k, b }));
    },
    gamma(path) { return path.length % 2 === 0 ? recordOverlap : 0; },
    /** Screen marginal of one molecule (Σ_k w_k P_k(b)): equals the global binned prediction. */
    marginal() { return Array.from({ length: bins }, (_, b) => classes.reduce((a, c) => a + c.weight * c.bins[b], 0)); },
  };
}

/**
 * The number of record branches after n detected molecules, at the resolution of the tree T: every molecule splits every
 * branch into the (gas-record class k, screen bin b) pairs of non-zero weight, so the count is m^n with m the number of
 * such pairs (4K with gas; K at p = 0, where the classes k ≥ 1 have weight 0). The count depends on the resolution (a finer
 * screen gives more branches); the Born weights, not the count, give the probabilities. Exact (BigInt) up to 15 digits;
 * beyond that, log10 gives the power of ten.
 * → { perMolecule, classes, n, log10, exact: BigInt | null, mantissa, exponent }
 */
export function branchCount(T, n) {
  const live = T.classes.filter(c => c.weight > 1e-15);
  const perMolecule = live.reduce((a, c) => a + c.bins.filter(p => c.weight * p > 1e-15).length, 0);
  const log10 = n * Math.log10(Math.max(1, perMolecule)), exact = log10 < 15 ? BigInt(perMolecule) ** BigInt(n) : null;
  const exponent = Math.floor(log10 + 1e-12), mantissa = 10 ** (log10 - exponent);
  return { perMolecule, classes: live.length, n, log10, exact, mantissa, exponent };
}

/**
 * The record tree below the node at `base` (an absolute path), with no depth limit: molecules are independent, so the
 * tree below any node repeats the whole tree. Weights are relative to that node; every child carries its absolute path.
 * For layoutForks (the bushes of the stem, the upward tree).
 */
export function subtreeAt(T, base = []) {
  const kidsOf = (full, w) => (full.length % 2 === 0
    ? T.classes.map((c, k) => ({ weight: w * c.weight, kind: 'record', k, last: c.last, path: [...full, k] }))
    : T.classes[full.at(-1)].bins.map((p, b) => ({ weight: w * p, kind: 'bin', k: full.at(-1), b, path: [...full, b] })));
  return {
    children: (p, node) => kidsOf([...base, ...p], node.weight),
    gamma: p => ((base.length + p.length) % 2 === 0 ? T.recordOverlap : 0),
  };
}

/**
 * A followed history as the steps of a stem (js/render/fork-stem.js). records: [[gas-record class k, screen bin b], …],
 * oldest first. Every molecule gives two steps: the gas-record fork (opening arccos R₁), then the screen fan (90°).
 * The weights are conditional on the history so far, so they sum to 1 at every step.
 */
export function stemSteps(T, records) {
  const steps = []; let path = [];
  for (const [k, b] of records) {
    steps.push({ children: T.classes.map((c, i) => ({ weight: c.weight, kind: 'record', k: i, last: c.last, path: [...path, i] })), followed: k, gamma: T.recordOverlap, kind: 'record', path });
    path = [...path, k];
    steps.push({ children: T.classes[k].bins.map((p, i) => ({ weight: p, kind: 'bin', k, b: i, path: [...path, i] })), followed: b, gamma: 0, kind: 'bin', path });
    path = [...path, b];
  }
  return steps;
}

/** The count as text: in full up to 15 digits ("1,048,576"), then a power of ten ("1.1 × 10^15"; exponent separate for a superscript). */
export function branchCountText(c) {
  if (c.exact !== null) return { text: c.exact.toLocaleString('en-US'), mantissa: null, exponent: null };
  let m = Number(c.mantissa.toFixed(1)), e = c.exponent; if (m >= 10) { m = 1; e += 1; }
  return { text: `${m.toFixed(1)} × 10^${e.toLocaleString('en-US')}`, mantissa: m.toFixed(1), exponent: e.toLocaleString('en-US') };
}
