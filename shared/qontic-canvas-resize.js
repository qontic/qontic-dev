// Optional shared tool: let the visitor resize the picture of a Q-Ontic app.
// Apps that do not mount it are unchanged.
//
// mountQonticCanvasResize({
//   stage,        // the stage panel (.qontic-stage); its width is limited
//   canvas,       // the positioned element that holds the picture; its height is set
//   storageKey,   // optional: remember the size between visits
//   minWidth: 360, minHeight: 280, maxHeight: 1400,
//   breakpoint: 900,   // at or below this window width the tool is off and the app's own layout applies
//   onResize,     // optional: called after every change (apps that redraw on a ResizeObserver need not pass it)
//   getLayout,    // optional: () => string. An app whose picture has more than one layout (for example a
//                 // taller one for two views) returns the name of the current one; a size is kept for each.
//                 // Call refresh() after the layout changes.
// }) -> { element, reset(), forget(), getSize(), refresh() }
//
// A grip sits at the lower right corner of the picture. Drag it to change the width and the
// height; double-click it, or press Home on it, to return to the app's own size. Arrow keys move
// it by 20 px (Shift: 60 px). The size is set with inline styles only (max-width on the stage,
// height on the canvas holder), so the app's stylesheet still gives the default size. The grip is
// an ordinary element, not a canvas: screenshots and video do not include it.
let styled = false;
export function mountQonticCanvasResize({ stage, canvas, storageKey = '', minWidth = 360, minHeight = 280, maxHeight = 1400, breakpoint = 900, onResize = null, getLayout = () => '' } = {}) {
  if (!stage || !canvas || canvas.dataset.qonticCanvasResize) return null;
  canvas.dataset.qonticCanvasResize = 'true';
  if (!styled) {
    styled = true;
    const style = document.createElement('style');
    style.textContent = `.qontic-canvas-grip{position:absolute;right:0;bottom:0;z-index:30;width:22px;height:22px;padding:0;border:0;background:transparent;color:inherit;cursor:nwse-resize;touch-action:none;opacity:.55}
.qontic-canvas-grip:hover,.qontic-canvas-grip:focus-visible{opacity:1}
.qontic-canvas-grip:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
.qontic-canvas-grip svg{display:block;width:100%;height:100%}
.qontic-canvas-grip[hidden]{display:none}
body.qontic-canvas-resizing{cursor:nwse-resize;user-select:none}
@media (pointer:coarse){.qontic-canvas-grip{width:30px;height:30px}}`;
    document.head.append(style);
  }
  if (getComputedStyle(canvas).position === 'static') canvas.style.position = 'relative';
  const grip = document.createElement('button');
  grip.type = 'button'; grip.className = 'qontic-canvas-grip';
  grip.setAttribute('aria-label', 'Resize the picture');
  grip.title = 'Drag to resize the picture. Double-click to return to the starting size.';
  grip.innerHTML = '<svg viewBox="0 0 22 22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M19 8 8 19M19 13l-6 6M19 18l-1 1"/></svg>';
  canvas.append(grip);

  const desktop = matchMedia(`(min-width: ${breakpoint + 1}px)`);
  // sizes chosen by the visitor, one for each layout; a layout without one has the app's own size
  const sizes = {};
  const valid = (s) => s && Number.isFinite(s.w) && Number.isFinite(s.h);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (valid(saved)) sizes[''] = { w: saved.w, h: saved.h };   // 1.0 stored one size
    else if (saved && typeof saved === 'object') for (const [key, s] of Object.entries(saved)) if (valid(s)) sizes[key] = { w: s.w, h: s.h };
  } catch (_) { /* works without storage */ }
  let size = sizes[getLayout()] || null;

  /** Widest the stage can be: from its left edge to the right edge of its container. */
  const widthLimit = () => { const parent = stage.parentElement.getBoundingClientRect(); return Math.max(minWidth, parent.right - stage.getBoundingClientRect().left); };
  const clampSize = (s) => ({ w: Math.round(Math.max(minWidth, Math.min(widthLimit(), s.w))), h: Math.round(Math.max(minHeight, Math.min(maxHeight, s.h))) });
  function apply() {
    grip.hidden = !desktop.matches;
    if (!desktop.matches || !size) { stage.style.removeProperty('max-width'); canvas.style.removeProperty('height'); }
    else { const s = clampSize(size); stage.style.maxWidth = `${s.w}px`; canvas.style.height = `${s.h}px`; }
    if (onResize) onResize(getSize());
  }
  const getSize = () => ({ width: Math.round(stage.getBoundingClientRect().width), height: Math.round(canvas.getBoundingClientRect().height), custom: !!size && desktop.matches });
  const save = () => {
    const key = getLayout(); if (size) sizes[key] = size; else delete sizes[key];
    if (!storageKey) return;
    try { if (Object.keys(sizes).length) localStorage.setItem(storageKey, JSON.stringify(sizes)); else localStorage.removeItem(storageKey); } catch (_) {}
  };
  /** The app changed the layout of its picture: show the size kept for the new one. */
  function refresh() { size = sizes[getLayout()] || null; apply(); }
  function reset() { size = null; apply(); save(); }

  let drag = null;
  grip.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !desktop.matches) return;
    event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, w: stage.getBoundingClientRect().width, h: canvas.getBoundingClientRect().height };
    grip.setPointerCapture(event.pointerId);
    document.body.classList.add('qontic-canvas-resizing');
  });
  grip.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    size = clampSize({ w: drag.w + event.clientX - drag.x, h: drag.h + event.clientY - drag.y });
    apply();
  });
  const finish = () => { if (!drag) return; drag = null; document.body.classList.remove('qontic-canvas-resizing'); save(); };
  grip.addEventListener('pointerup', finish);
  grip.addEventListener('pointercancel', finish);
  grip.addEventListener('lostpointercapture', finish);
  grip.addEventListener('dblclick', reset);
  grip.addEventListener('keydown', (event) => {
    if (event.key === 'Home') { event.preventDefault(); event.stopPropagation(); reset(); return; }
    const step = event.shiftKey ? 60 : 20, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    event.preventDefault(); event.stopPropagation();
    const now = getSize();
    size = clampSize({ w: now.width + move[0], h: now.height + move[1] });
    apply(); save();
  });
  desktop.addEventListener('change', () => { finish(); apply(); });
  apply();
  return { element: grip, reset, refresh, forget() { size = null; for (const key of Object.keys(sizes)) delete sizes[key]; if (storageKey) { try { localStorage.removeItem(storageKey); } catch (_) {} } }, getSize };
}
