// Coarse graining of the actual normal kick draw at each known collision time.
// Conditional on the times, successive kick draws are independent.
export function kickPrefix(collisions, s, ell) {
  const edge = 0.6744897501960817 / (2 * ell);
  return collisions.filter((e) => e.s <= s).map((e) => (e.q < -edge ? 0 : e.q > edge ? 2 : 1));
}
export function drawKickPrefix(canvas, records, dpr) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const visible = records.slice(-6),
    step = (w - 18) / Math.max(3, visible.length),
    weights = [0.25, 0.5, 0.25];
  let y = h * 0.5;
  for (const [j, record] of visible.entries()) {
    const x = 9 + j * step;
    for (const k of [0, 1, 2]) {
      const target = h * (0.18 + k * 0.31);
      g.strokeStyle = k === record ? '#f0a24a' : '#577283';
      g.lineWidth = weights[k] * 5 + (k === record ? 1 : 0);
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + step * 0.45, y, x + step * 0.55, target, x + step, target);
      g.stroke();
    }
    y = h * (0.18 + record * 0.31);
  }
  g.fillStyle = '#f0a24a';
  g.beginPath();
  g.arc(9 + step * visible.length, y, 3, 0, Math.PI * 2);
  g.fill();
}
