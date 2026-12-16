// Bell Experiment, Many Worlds view: the world split shown when a screen fires.
// Modelled on the branching tour of N-Slits (apps/comparative/n-slits/js/mw-branching.js):
// the picture divides into one small picture per result, each with its weight; one branch is
// followed (chosen with its weight, or by the user) and the view zooms into it.
//
// mountWorldSplit({ host, getCanvas, isRunning, palette }) returns
//   { begin({ side, weights: [up, down], follow, manual, project, onSelect }), cancel(), busy }
// `project(r)` gives the landing point of result r (+1 / -1) in host pixels; `onSelect(r)` is
// called with the result of the branch followed.

const SPLIT_MS = 1100, WAIT_MS = 900, ZOOM_MS = 1300;

export function mountWorldSplit({ host, getCanvas, isRunning, light = () => false }) {
  const overlay = document.createElement('div');
  overlay.className = 'mw-split';
  overlay.hidden = true;
  overlay.innerHTML = '<p class="mw-split-status" role="status"></p><canvas class="mw-split-canvas"></canvas><div class="mw-split-tiles"></div>';
  host.append(overlay);
  const status = overlay.querySelector('.mw-split-status');
  const cvs = overlay.querySelector('canvas');
  const tilesBox = overlay.querySelector('.mw-split-tiles');
  let active = null;

  function cancel() {
    if (!active) return;
    cancelAnimationFrame(active.frame);
    active = null;
    overlay.hidden = true;
    tilesBox.replaceChildren();
  }

  function begin({ side, weights, follow, manual, project, onSelect }) {
    cancel();
    const W = host.clientWidth, H = host.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    const snap = document.createElement('canvas');
    snap.width = cvs.width; snap.height = cvs.height;
    snap.getContext('2d').drawImage(getCanvas(), 0, 0, snap.width, snap.height);
    const results = [1, -1];
    const marks = results.map((r) => project(r));
    const labels = results.map((r, i) => `${side} gives ${r === 1 ? '+' : '−'} · weight ${Math.round(weights[i] * 100)}%`);
    const peak = Math.max(...weights, 1e-9);
    const opacity = weights.map((w) => (w > 0 ? 0.3 + 0.7 * w / peak : 0.12));
    // destination of each picture: two side by side, with room for a label below
    const gap = 14, top = 44, labelH = 22;
    const tw = Math.min((W - 3 * gap) / 2, (H - top - labelH - gap) * W / H);
    const th = tw * H / W;
    const x0 = (W - 2 * tw - gap) / 2;
    const dest = results.map((_, i) => ({ x: x0 + i * (tw + gap), y: top + Math.max(0, (H - top - labelH - th) / 2 - 10), w: tw, h: th }));
    const bg = light() ? '#f6f9fb' : '#07101e';
    const ink = light() ? '#183747' : '#e9faff';

    const paint = (g, i, x, y, w, h, alpha, labelAlpha) => {
      g.save();
      g.globalAlpha = 1;
      g.drawImage(snap, x * dpr, y * dpr, w * dpr, h * dpr);
      // the result of this branch, on its screen
      const m = marks[i];
      const mx = (x + m.x / W * w) * dpr, my = (y + m.y / H * h) * dpr, rad = Math.max(4, 7 * w / W) * dpr;
      g.beginPath(); g.arc(mx, my, rad, 0, Math.PI * 2);
      g.fillStyle = '#ffe66b'; g.fill(); g.lineWidth = 2 * dpr; g.strokeStyle = '#172332'; g.stroke();
      g.fillStyle = bg; g.globalAlpha = 1 - alpha; g.fillRect(x * dpr, y * dpr, w * dpr, h * dpr);
      g.globalAlpha = 1;
      g.strokeStyle = '#55d8e6'; g.lineWidth = 1.5 * dpr; g.strokeRect(x * dpr, y * dpr, w * dpr, h * dpr);
      if (labelAlpha > 0) {
        g.globalAlpha = labelAlpha; g.fillStyle = ink; g.font = `${13 * dpr}px Inter, Arial, sans-serif`; g.textAlign = 'center';
        g.fillText(labels[i], (x + w / 2) * dpr, (y + h + 17) * dpr);
      }
      g.restore();
    };
    const ease = (t) => t * t * (3 - 2 * t);
    const session = { frame: 0, t: 0, last: performance.now(), phase: 'split', chosen: manual ? null : follow, zoomT: 0 };
    active = session;
    overlay.hidden = false;
    tilesBox.replaceChildren();

    const draw = () => {
      const g = cvs.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, cvs.width, cvs.height);
      if (session.phase === 'split') {
        const p = ease(Math.min(1, session.t / SPLIT_MS));
        results.forEach((_, i) => {
          const d = dest[i], off = (1 - p) * 10 * (i ? 1 : -1);
          paint(g, i, d.x * p + off, d.y * p, W + (d.w - W) * p, H + (d.h - H) * p, 1 + (opacity[i] - 1) * p, p > 0.8 ? (p - 0.8) * 5 : 0);
        });
      } else if (session.phase === 'wait') {
        results.forEach((_, i) => paint(g, i, dest[i].x, dest[i].y, dest[i].w, dest[i].h, opacity[i], 1));
      } else {
        // one camera moves into the branch followed; the other leaves the picture
        const p = ease(Math.min(1, session.zoomT / ZOOM_MS));
        const d = dest[session.index];
        const s = 1 + (W / d.w - 1) * p;
        results.forEach((_, i) => {
          const e = dest[i];
          paint(g, i, (e.x - d.x) * s + d.x * (1 - p), (e.y - d.y) * s + d.y * (1 - p), e.w * s, e.h * s,
            i === session.index ? opacity[i] + (1 - opacity[i]) * p : opacity[i], 1 - p);
        });
      }
    };
    const choose = (i) => {
      if (session.phase !== 'wait' || weights[i] <= 0) return;
      session.index = i; session.phase = 'zoom'; session.zoomT = 0;
      tilesBox.replaceChildren();
    };
    const makeButtons = () => {
      results.forEach((r, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mw-split-tile';
        Object.assign(b.style, { left: `${dest[i].x}px`, top: `${dest[i].y}px`, width: `${dest[i].w}px`, height: `${dest[i].h + labelH}px` });
        b.setAttribute('aria-label', `Follow the branch in which ${labels[i]}`);
        b.disabled = weights[i] <= 0;
        b.addEventListener('click', () => choose(i));
        tilesBox.append(b);
      });
      tilesBox.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    };
    const tick = (now) => {
      if (active !== session) return;
      const dt = Math.min(100, now - session.last); session.last = now;
      if (isRunning()) {
        if (session.phase === 'split') {
          session.t += dt;
          status.textContent = `Screen ${side} fires · the world splits into one branch for each result`;
          if (session.t >= SPLIT_MS) {
            session.phase = 'wait'; session.t = 0;
            if (manual) makeButtons();
          }
        } else if (session.phase === 'wait') {
          session.t += dt;
          status.textContent = manual ? 'Two branches · click a picture to follow it' : 'Two branches · following one, chosen with its weight…';
          if (!manual && session.t >= WAIT_MS) { session.index = results.indexOf(follow); session.phase = 'zoom'; session.zoomT = 0; }
        } else {
          session.zoomT += dt;
          status.textContent = `Following the branch in which ${side} gives ${results[session.index] === 1 ? '+' : '−'} · the other branch continues`;
          if (session.zoomT >= ZOOM_MS + 250) { const r = results[session.index]; cancel(); onSelect(r); return; }
        }
      } else status.textContent = 'Paused · press Start to continue';
      draw();
      session.frame = requestAnimationFrame(tick);
    };
    draw();
    session.frame = requestAnimationFrame(tick);
  }
  return { begin, cancel, get busy() { return !!active; } };
}
