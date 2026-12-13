// Picture and Record. The region is the experiment with the detector, or the full dashboard.
// Frames are composed from the app's canvases (and, for the dashboard, the panels' text) into one output canvas,
// recorded with MediaRecorder at the chosen frame rate and resolution; a timer runs while recording and the video is
// offered for download when it stops.
import { COLORS } from '../render/palette.js?v=2.14.2';

const TEXT_SELECTOR = 'h1, h2, h3, figcaption, label, output, p, summary, button, select, .stage-title, .readout, .tree-crumbs button, .iview-head strong, .iview-head span';

function regionOf(name) {
  return document.getElementById(name === 'dashboard' ? 'workspace' : 'stage').getBoundingClientRect();
}
function visible(el) { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; }

/** Draw the region into ctx (output pixels per CSS pixel = scale, offset to letterbox). */
export function compose(ctx, name, scale, ox = 0, oy = 0) {
  const R = regionOf(name), X = x => ox + (x - R.left) * scale, Y = y => oy + (y - R.top) * scale;
  ctx.fillStyle = COLORS.bg; ctx.fillRect(ox, oy, R.width * scale, R.height * scale);
  const root = document.getElementById(name === 'dashboard' ? 'workspace' : 'stage');
  if (name === 'dashboard') for (const el of root.querySelectorAll('.qontic-panel, .iview, .guide')) {
    if (!visible(el)) continue; const r = el.getBoundingClientRect();
    ctx.fillStyle = '#0b1926'; ctx.strokeStyle = '#294b60'; ctx.lineWidth = scale; ctx.fillRect(X(r.left), Y(r.top), r.width * scale, r.height * scale); ctx.strokeRect(X(r.left), Y(r.top), r.width * scale, r.height * scale);
  }
  for (const cv of root.querySelectorAll('canvas')) {
    if (!visible(cv) || !cv.width) continue;
    const r = cv.getBoundingClientRect();
    if (cv.closest('.iview')) { const b = cv.closest('.iview').getBoundingClientRect(); ctx.fillStyle = 'rgba(7,19,29,0.93)'; ctx.fillRect(X(b.left), Y(b.top), b.width * scale, b.height * scale); }
    try { ctx.drawImage(cv, X(r.left), Y(r.top), r.width * scale, r.height * scale); } catch { /* a canvas without content */ }
  }
  const texts = name === 'dashboard' ? root.querySelectorAll(TEXT_SELECTOR) : root.querySelectorAll('.iview-head strong, .iview-head span, .iview-row label, .iview-row output');
  for (const el of texts) {
    if (!visible(el) || el.closest('[hidden]')) continue;
    if ([...el.children].some(ch => ch.matches(TEXT_SELECTOR))) continue;   // draw leaves only
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const text = (el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent : el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (el.tagName === 'BUTTON' || el.tagName === 'SELECT') { ctx.strokeStyle = el.getAttribute('aria-pressed') === 'true' ? '#55d8e6' : '#294b60'; ctx.lineWidth = scale; ctx.strokeRect(X(r.left), Y(r.top), r.width * scale, r.height * scale); }
    ctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * scale}px Inter, Arial, sans-serif`; ctx.fillStyle = cs.color; ctx.textBaseline = 'middle';
    ctx.textAlign = el.tagName === 'BUTTON' ? 'center' : 'left';
    const x = el.tagName === 'BUTTON' ? X(r.left + r.width / 2) : X(r.left + parseFloat(cs.paddingLeft || 0)), maxW = r.width * scale;
    const lines = wrapLines(ctx, text, maxW), lh = parseFloat(cs.fontSize) * 1.3 * scale;
    lines.slice(0, Math.max(1, Math.round(r.height / (parseFloat(cs.fontSize) * 1.3)))).forEach((l, i, a) => ctx.fillText(l, x, Y(r.top + r.height / 2) + (i - (a.length - 1) / 2) * lh));
  }
}
function wrapLines(ctx, text, w) {
  const out = []; let line = '';
  for (const word of text.split(' ')) { const t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
  out.push(line); return out;
}

export function mountMedia({ picture, record, save, region, fps, size, status }) {
  const supported = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  const mime = supported ? ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)) : null;
  if (!mime) { record.disabled = true; record.title = 'Recording is not supported in this browser'; fps.disabled = size.disabled = true; }
  let rec = null, url = null;

  picture.addEventListener('click', () => {
    const R = regionOf(region.value), dpr = Math.min(3, devicePixelRatio || 1), out = document.createElement('canvas');
    out.width = Math.round(R.width * dpr); out.height = Math.round(R.height * dpr);
    compose(out.getContext('2d'), region.value, dpr);
    const a = document.createElement('a'); a.download = `qontic-gas-decoherence-${region.value}-${stamp()}.png`; a.href = out.toDataURL('image/png'); a.click();
    status(`Picture saved (${out.width} × ${out.height}).`);
  });

  function start() {
    const R = regionOf(region.value), out = document.createElement('canvas'), dpr = Math.min(2, devicePixelRatio || 1);
    let W = Math.round(R.width * dpr), H = Math.round(R.height * dpr);
    if (size.value !== 'native') { const [tw, th] = size.value === '1080' ? [1920, 1080] : [1280, 720]; W = tw; H = th; }
    W -= W % 2; H -= H % 2;
    out.width = W; out.height = H;
    const ctx = out.getContext('2d'), scale = Math.min(W / R.width, H / R.height), ox = (W - R.width * scale) / 2, oy = (H - R.height * scale) / 2;
    const rate = Number(fps.value), stream = out.captureStream(rate), chunks = [];
    const mr = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6e6 });
    mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(';')[0] }), secs = (performance.now() - rec.t0) / 1000;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      save.href = url; save.download = `qontic-gas-decoherence-${region.value}-${stamp()}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
      save.textContent = `Save video (${clock(secs)}, ${(blob.size / 1e6).toFixed(1)} MB)`; save.hidden = false;
      record.textContent = 'Record'; record.setAttribute('aria-pressed', 'false'); region.disabled = fps.disabled = size.disabled = false;
      status(`Recording finished: ${clock(secs)} at ${W} × ${H}, ${rate} fps. Use Save video to download it.`);
      rec = null;
    };
    rec = { mr, t0: performance.now(), timer: 0, ctx, scale, ox, oy, name: region.value };
    const frame = () => { if (!rec) return; compose(rec.ctx, rec.name, rec.scale, rec.ox, rec.oy); record.textContent = `Stop ${clock((performance.now() - rec.t0) / 1000)}`; rec.timer = requestAnimationFrame(frame); };
    frame();
    mr.start(250);
    save.hidden = true; record.setAttribute('aria-pressed', 'true'); region.disabled = fps.disabled = size.disabled = true;
    status(`Recording the ${region.value === 'dashboard' ? 'full dashboard' : 'experiment and detector'} at ${W} × ${H}, ${rate} fps. Keep this tab visible.`);
  }
  record.addEventListener('click', () => { if (rec) { cancelAnimationFrame(rec.timer); rec.mr.stop(); } else start(); });
  return { recording: () => !!rec };
}
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
