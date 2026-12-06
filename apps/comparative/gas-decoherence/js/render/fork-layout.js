// Fork geometry of a Many Worlds record tree: pure, no DOM, no app imports (shared by the Q-Ontic comparative apps).
// Every split is a Y-fork. Its children leave the parent's end point with directions spread evenly over an opening
// angle α = angleScale · arccos|γ|, where |γ| is the overlap of the alternative records made at that split (|γ| = 1:
// nothing recorded, the fork stays closed; |γ| = 0: orthogonal records, α = angleScale · π/2). A child's thickness is
// proportional to its Born weight; segment length shrinks by `lengthDecay` per level, so the recursion is self-similar.
// Children too thin to draw are merged into one aggregated segment (its weight is the sum), so every level still sums
// to the parent's weight. Nothing here changes a weight: the tree supplies them.
//
// tree = { children(path, node) → [{ weight, ...data }], gamma(path, node) → |γ| of the split below `path` }
// layoutForks(tree, opts) → { segments, forks, bounds }
//   segment: { path, depth, weight, gamma, x0, y0, x1, y1, angle, thickness, aggregated, data }
//   fork:    { path, depth, gamma, alpha, angles: [child directions, aggregated excluded] }

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function forkAngle(gamma, angleScale = 1) { return angleScale * Math.acos(clamp(Math.abs(gamma), 0, 1)); }

export function layoutForks(tree, { origin = [0, 0], direction = 0, length = 1, lengthDecay = 0.62, thickness = 24, minThickness = 0.6,
  maxDepth = 4, angleScale = 1, minWeight = 0, maxSegments = 20000 } = {}) {
  const segments = [], forks = [];
  const root = { path: [], depth: 0, weight: 1, x1: origin[0], y1: origin[1], angle: direction };
  const queue = [root];
  while (queue.length && segments.length < maxSegments) {
    const node = queue.shift();
    if (node.depth >= maxDepth || node.aggregated) continue;
    const kids = tree.children(node.path, node) || [];
    if (!kids.length) continue;
    const gamma = tree.gamma(node.path, node), alpha = forkAngle(gamma, angleScale), len = length * lengthDecay ** node.depth;
    const shown = [], thin = [];
    kids.forEach((k, i) => ((k.weight * thickness >= minThickness && k.weight > minWeight) ? shown : thin).push({ ...k, index: i }));
    const n = shown.length, angles = shown.map((_, i) => node.angle + (n > 1 ? alpha * (i / (n - 1) - 0.5) : 0));
    forks.push({ path: node.path, depth: node.depth, gamma, alpha, angles });
    const add = (k, angle, aggregated) => {
      const seg = { path: aggregated ? [...node.path, -1] : [...node.path, k.index], depth: node.depth + 1, weight: k.weight, gamma, x0: node.x1, y0: node.y1,
        x1: node.x1 + len * Math.cos(angle), y1: node.y1 + len * Math.sin(angle), angle, thickness: k.weight * thickness, aggregated, data: k };
      segments.push(seg); if (!aggregated) queue.push(seg);
    };
    shown.forEach((k, i) => add(k, angles[i], false));
    if (thin.length) add({ weight: thin.reduce((a, k) => a + k.weight, 0), index: -1, count: thin.length }, node.angle, true);
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of segments) { x0 = Math.min(x0, s.x0, s.x1); x1 = Math.max(x1, s.x0, s.x1); y0 = Math.min(y0, s.y0, s.y1); y1 = Math.max(y1, s.y0, s.y1); }
  return { segments, forks, bounds: { x0, y0, x1, y1 } };
}

/** Measured opening of a laid-out fork: the angle between its outermost child segments (radians). */
export function measuredOpening(segments, path) {
  const kids = segments.filter(s => !s.aggregated && s.path.length === path.length + 1 && path.every((v, i) => s.path[i] === v));
  if (kids.length < 2) return 0;
  const a = kids.map(s => Math.atan2(s.y1 - s.y0, s.x1 - s.x0));
  return Math.max(...a) - Math.min(...a);
}
