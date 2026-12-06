// Counts of equally spaced probability ranks on a finite quadrature grid.
// Every rank contributes to exactly one occupancy cell, including at large N.
export function occupied(weights, n) {
  let norm = 0;
  for (const v of weights) norm += Math.max(0, v);
  const bins = new Uint32Array(weights.length);
  if (!norm || n <= 0) return bins;
  let sum = 0,
    last = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += Math.max(0, weights[i]);
    const next = Math.min(n, Math.floor((n * sum) / norm + 0.5));
    bins[i] = next - last;
    last = next;
  }
  return bins;
}
export function flowArrow(ctx, x, y, dx, dy) {
  const size = Math.hypot(dx, dy);
  if (size < 0.01) return;
  const ux = dx / size,
    uy = dy / size;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx, y + dy);
  ctx.lineTo(x + dx - 4 * ux + 2 * uy, y + dy - 4 * uy - 2 * ux);
  ctx.moveTo(x + dx, y + dy);
  ctx.lineTo(x + dx - 4 * ux - 2 * uy, y + dy - 4 * uy + 2 * ux);
  ctx.stroke();
}
