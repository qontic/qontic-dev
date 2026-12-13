// Layout of a followed history as a stem with side branches (pure geometry, no DOM; shared by the two apps).
// The stem runs along +x. At every split the followed child continues straight along the stem and its siblings leave
// at their true angles: the children of a split are spread evenly over the opening α = arccos|γ| of that split (as in
// fork-layout.js), and the whole fork is turned so that the followed child points along the stem. The angle between
// any two children is therefore the same as in the symmetric tree. A child's weight is conditional on the stem at
// that split, so the weights of the children of every split sum to 1. What happens after a sibling (its own future
// splits) is drawn by the caller's `bush`, usually layoutForks at a smaller scale: the picture repeats at each event.
//
// layoutStem(steps, opts) → { segments, forks, nodes, bounds }
//   steps:    [{ children: [{ weight, … }], followed: index, gamma, grow?: 0…1 }], oldest first
//   segment:  { step, index, weight, stem, x0, y0, x1, y1, angle, data }        (bush segments: stem false, bush true)
//   fork:     { step, gamma, alpha, angles: [direction of every child] }
//   nodes:    stem points, nodes[0] the origin and nodes[i + 1] the end of step i
import { forkAngle } from './fork-layout.js?v=2.10.0';

export function layoutStem(steps, { origin = [0, 0], stemLength = 1, sideLength = 0.62, bush = null } = {}) {
  const segments = [], forks = [], nodes = [[origin[0], origin[1]]];
  let x = origin[0], y = origin[1];
  steps.forEach((step, s) => {
    const kids = step.children, n = kids.length, alpha = forkAngle(step.gamma), grow = step.grow ?? 1;
    const spread = i => (n > 1 ? alpha * (i / (n - 1) - 0.5) : 0), turn = -spread(step.followed);   // the followed child along +x
    const angles = kids.map((_, i) => spread(i) + turn);
    forks.push({ step: s, gamma: step.gamma, alpha, angles });
    kids.forEach((kid, i) => {
      const stem = i === step.followed, len = (stem ? stemLength : sideLength) * grow, a = angles[i];
      const seg = { step: s, index: i, weight: kid.weight, stem, x0: x, y0: y, x1: x + len * Math.cos(a), y1: y + len * Math.sin(a), angle: a, data: kid };
      segments.push(seg);
      if (!stem && bush && grow >= 1) for (const b of bush(kid, s, [seg.x1, seg.y1], a, seg) || []) segments.push({ ...b, step: s, stem: false, bush: true, parent: i });
    });
    x += stemLength * grow; nodes.push([x, y]);
  });
  let x0 = origin[0], y0 = origin[1], x1 = x, y1 = y;
  for (const g of segments) { x0 = Math.min(x0, g.x0, g.x1); x1 = Math.max(x1, g.x0, g.x1); y0 = Math.min(y0, g.y0, g.y1); y1 = Math.max(y1, g.y0, g.y1); }
  return { segments, forks, nodes, bounds: { x0, y0, x1, y1 } };
}

/**
 * The number of record branches after n particles with `per` branches each (the outcomes of one particle that have a
 * non-zero weight), exact: { exact: BigInt, digits, text }. Up to 15 digits the text is the number in full; beyond
 * that a power of ten, for example "1.0 × 10^4,515".
 */
export function branchCount(per, n) {
  const exact = BigInt(Math.max(1, Math.round(per))) ** BigInt(Math.max(0, Math.round(n))), s = exact.toString();
  const text = s.length <= 15 ? exact.toLocaleString('en-US') : `${s[0]}.${s[1]} × 10^${(s.length - 1).toLocaleString('en-US')}`;
  return { exact, digits: s.length, text };
}
