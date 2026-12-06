// Gaussian environmental record states with position variance ell².
export function pointerDensity(x, center, ell) {
  return Math.exp(-0.5 * ((x - center) / ell) ** 2) / (Math.sqrt(2 * Math.PI) * ell);
}
export function drawPointers(canvas, ell, separation, dpr) {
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
  const span = separation / 2 + 3.5 * ell,
    peak = pointerDensity(0, 0, ell);
  for (const [sign, color] of [
    [-1, '#6cc9ec'],
    [1, '#efb268'],
  ]) {
    g.beginPath();
    g.strokeStyle = color;
    g.lineWidth = 2;
    if (sign === 1) g.setLineDash([5, 3]);
    for (let i = 0; i <= 120; i++) {
      const x = ((2 * i) / 120 - 1) * span;
      const y = h - 20 - ((h - 29) * pointerDensity(x, (sign * separation) / 2, ell)) / peak;
      if (i === 0) g.moveTo(6, y);
      else g.lineTo(6 + ((w - 12) * i) / 120, y);
    }
    g.stroke();
    g.setLineDash([]);
  }
  g.fillStyle = '#bbccda';
  g.font = '11px sans-serif';
  g.textAlign = 'center';
  g.fillText('Pointer coordinate · ±' + span.toFixed(2) + ' µm', w / 2, h - 3);
}
