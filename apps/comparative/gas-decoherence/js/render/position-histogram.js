// Histogram of displayed positions. Group complete lattice cells and keep the
// probability outside the camera window in the original normalization.
export function positionHistogram(counts, expected, x0, dx, total, axis, unit, first = 0, end = counts.length) {
  first = Math.max(0, Math.min(counts.length, first));
  end = Math.max(first, Math.min(counts.length, end));
  const group = Math.max(1, Math.ceil((end - first) / 40));
  const bars = [], means = [];
  let visible = 0, peak = 1;
  for (let i = first; i < end; i += group) {
    let count = 0, mean = 0;
    for (let j = i; j < Math.min(i + group, end); j++) {
      count += counts[j];
      mean += expected[j];
    }
    visible += count;
    peak = Math.max(peak, count, mean);
    bars.push(count);
    means.push(mean);
  }
  return { bars, means, group, cells: end - first, total, visible, peak: Math.ceil(peak),
    lo: x0 + (first - 0.5) * dx, hi: x0 + (end - 0.5) * dx, axis, unit };
}

const format = value => Number(value.toPrecision(3)).toString();
export function drawPositionHistogram(g, x, y, w, h, data) {
  if (!data || !data.cells) return;
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(7,23,34,.94)';
  g.fillRect(0, 0, w, h);
  const L = 8, R = w - 8, top = 20, base = h - 19;
  const X = i => L + (R - L) * Math.min(i * data.group, data.cells) / data.cells;
  const Y = count => base - (base - top) * count / data.peak;
  g.fillStyle = '#8ee4ed';
  data.bars.forEach((value, i) => {
    if (value) g.fillRect(X(i), Y(value), Math.max(0.3, X(i + 1) - X(i) - 0.35), base - Y(value));
  });
  g.beginPath();
  data.means.forEach((value, i) => {
    if (i === 0) g.moveTo(X(i), Y(value));
    else g.lineTo(X(i), Y(value));
    g.lineTo(X(i + 1), Y(value));
  });
  g.strokeStyle = '#b8d8e2'; g.lineWidth = 1.15; g.stroke();
  g.font = '11px Inter, sans-serif'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#d8e8ec'; g.textAlign = 'left';
  const shown = data.visible.toLocaleString('en-US');
  const countLabel = data.visible === data.total ? shown + ' ranks' : shown + ' / ' + data.total.toLocaleString('en-US');
  g.fillText(data.axis + ' · ' + countLabel, L, 13);
  g.textAlign = 'right'; g.fillStyle = '#b8d8e2';
  g.fillText(data.curve || 'Born mean', R, 13);
  g.fillStyle = '#adc8d1'; g.textAlign = 'left'; g.fillText(format(data.lo), L, h - 4);
  g.textAlign = 'right'; g.fillText(format(data.hi) + (data.unit ? ' ' + data.unit : ''), R, h - 4);
  g.textAlign = 'center'; g.fillText('0–' + data.peak.toLocaleString('en-US') + ' / bin', w / 2, h - 4);
  g.restore();
}

export function showPositionHistogram(canvas, data, dpr) {
  canvas.hidden = !data || !data.cells;
  if (canvas.hidden) return;
  const description = data.axis + ': ' + data.visible + ' of ' + data.total +
    ' positions, from ' + format(data.lo) + ' to ' + format(data.hi) + ' ' + data.unit +
    '. Bars count positions. The line gives the expected count in each bin.';
  if (canvas.getAttribute('aria-label') !== description) canvas.setAttribute('aria-label', description);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  drawPositionHistogram(g, 0, 0, w, h, data);
}
