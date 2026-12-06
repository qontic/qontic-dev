// Panel layout: drag splitters (double-click resets), stage aspect ratio, full screen and presentation mode.
// Layout changes only resize canvases; they never touch the detector record (see tests/resize-state.test.mjs).

export const LAYOUT_DEFAULTS = Object.freeze({ left: 300, right: 280, bottom: 260 });
const KEY = 'qontic-gas-decoherence-layout';

export function loadLayout(storage = globalThis.localStorage) {
  try { return { ...LAYOUT_DEFAULTS, ...JSON.parse(storage?.getItem(KEY) || '{}') }; } catch { return { ...LAYOUT_DEFAULTS }; }
}
export function saveLayout(layout, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(layout)); } catch { /* storage may be blocked */ }
}

/** Clamp a splitter value so that every panel keeps a usable size. */
export function clampLayout(layout, { width, height }) {
  const out = { ...layout };
  out.left = Math.round(Math.max(240, Math.min(out.left, Math.min(520, width * 0.4))));
  out.right = Math.round(Math.max(180, Math.min(out.right, Math.max(180, (width - out.left) * 0.5))));
  out.bottom = Math.max(90, Math.floor(Math.min(out.bottom, height * 0.45)));   // the stage keeps at least 55 % of the workspace
  return out;
}

export function mountLayout({ root = document.documentElement, workspace, onChange }) {
  let layout = loadLayout();
  const apply = () => {
    layout = clampLayout(layout, { width: workspace.clientWidth || innerWidth, height: workspace.clientHeight || innerHeight });
    root.style.setProperty('--left-w', layout.left + 'px');
    root.style.setProperty('--right-w', layout.right + 'px');
    root.style.setProperty('--bottom-h', layout.bottom + 'px');
    onChange?.('layout');
  };
  const bind = (el, key, axis, sign) => {
    let drag = null;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('dragging'); document.body.classList.add('dragging-split');
      drag = { id: e.pointerId, start: axis === 'x' ? e.clientX : e.clientY, value: layout[key] };
    });
    el.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      layout[key] = drag.value + sign * ((axis === 'x' ? e.clientX : e.clientY) - drag.start); apply();
    });
    const end = () => { if (!drag) return; drag = null; el.classList.remove('dragging'); document.body.classList.remove('dragging-split'); saveLayout(layout); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('dblclick', () => { layout[key] = LAYOUT_DEFAULTS[key]; apply(); saveLayout(layout); });
    el.addEventListener('keydown', e => {
      const step = e.shiftKey ? 40 : 10, keys = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
      if (!keys.includes(e.key)) return;
      e.preventDefault(); layout[key] += sign * (e.key === keys[1] ? step : -step); apply(); saveLayout(layout);
    });
  };
  bind(document.getElementById('splitLeft'), 'left', 'x', 1);
  bind(document.getElementById('splitRight'), 'right', 'x', -1);
  bind(document.getElementById('splitBottom'), 'bottom', 'y', -1);
  new ResizeObserver(() => onChange?.('resize')).observe(workspace);
  addEventListener('resize', apply);
  apply();
  return { get: () => ({ ...layout }), reset: () => { layout = { ...LAYOUT_DEFAULTS }; apply(); saveLayout(layout); },
    set: partial => { layout = { ...layout, ...partial }; apply(); } };
}

/** Size the stage box inside its cell for the chosen aspect ratio ('free' fills the cell). */
export function fitStage(cell, box, aspect) {
  const w = cell.clientWidth, h = cell.clientHeight;
  if (aspect === 'free' || !w || !h) { box.style.width = '100%'; box.style.height = '100%'; return; }
  const [a, b] = aspect.split(':').map(Number), r = a / b;
  const bw = Math.min(w, h * r), bh = bw / r;
  box.style.width = Math.floor(bw) + 'px'; box.style.height = Math.floor(bh) + 'px';
}

export function mountPresentation({ button, onChange }) {
  const set = on => {
    document.body.classList.toggle('presenting', on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Exit presentation' : 'Presentation';
    onChange?.('presentation');
  };
  button.addEventListener('click', () => set(!document.body.classList.contains('presenting')));
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, select, textarea')) return;
    if (e.key === 'p' || e.key === 'P') set(!document.body.classList.contains('presenting'));
    if (e.key === 'Escape' && document.body.classList.contains('presenting')) set(false);
  });
  if (new URLSearchParams(location.search).get('controls') === 'hidden') set(true);
  return { set };
}

export function mountFullscreen({ button, target, onChange }) {
  button.addEventListener('click', async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await target.requestFullscreen(); }
    catch { /* full screen may be refused in embedded frames */ }
  });
  document.addEventListener('fullscreenchange', () => { button.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; onChange?.('fullscreen'); });
}
