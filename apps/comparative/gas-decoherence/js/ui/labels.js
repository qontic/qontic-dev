// Label registry: every text drawn on a canvas is requested here and placed once per frame, so labels never overlap.
// Pure module (no DOM access except the 2D context and the canvas handed in); shared unchanged by the Q-Ontic comparative apps.
//
//   const labels = new LabelRegistry();
//   labels.begin();                                            // start of a frame
//   labels.add('screen', 'screen', x, y, { priority: 100 });   // anchor in canvas CSS pixels, y at the middle of the text
//   labels.end(ctx, { x: 0, y: 0, w: W, h: H });               // place in priority order, draw, remember the boxes
//   labels.boxes(canvas)                                       // placed boxes in viewport pixels (for window.__qonticAudit.labels)
//
// Placement: higher priority first. A label that would overlap a placed one tries its offsets in order; with no free
// offset it is dropped for this frame (see `dropped`). Labels are clamped inside `bounds`.

const DEFAULT_OFFSETS = [[0, 0], [0, -15], [0, 15], [12, 0], [-12, 0], [0, -30], [0, 30]];
export const PRIORITY = Object.freeze({ apparatus: 100, selected: 80, scale: 60, readout: 40, caption: 20, tick: 10 });

const overlap = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

export class LabelRegistry {
  constructor({ family = 'Inter, Arial, sans-serif' } = {}) {
    this.family = family; this.requests = []; this.placed = []; this.dropped = [];
  }

  begin() { this.requests.length = 0; }

  add(id, text, x, y, { priority = 0, align = 'left', color = '#b9d0dc', size = 12, weight = 400, background = null, offsets = DEFAULT_OFFSETS } = {}) {
    if (text === '' || text == null) return;
    this.requests.push({ id, text: String(text), x, y, priority, align, color, size, weight, background, offsets, order: this.requests.length });
  }

  /** Width and height of the box a request needs (text plus padding). */
  measure(ctx, r) {
    ctx.font = `${r.weight} ${r.size}px ${this.family}`;
    const pad = r.background ? 4 : 2;
    return { w: Math.ceil(ctx.measureText(r.text).width) + 2 * pad, h: Math.round(r.size * (r.background ? 1.5 : 1.25)), pad };
  }

  end(ctx, bounds) {
    this.placed = []; this.dropped = [];
    const queue = [...this.requests].sort((a, b) => b.priority - a.priority || a.order - b.order);
    for (const r of queue) {
      const { w, h, pad } = this.measure(ctx, r);
      let box = null;
      for (const [dx, dy] of r.offsets) {
        let x = r.x + dx - (r.align === 'right' ? w : r.align === 'center' ? w / 2 : 0), y = r.y + dy - h / 2;
        x = Math.min(bounds.x + bounds.w - w, Math.max(bounds.x, x));
        y = Math.min(bounds.y + bounds.h - h, Math.max(bounds.y, y));
        const candidate = { id: r.id, text: r.text, priority: r.priority, x, y, w, h };
        if (!this.placed.some(p => overlap(p, candidate))) { box = candidate; break; }
      }
      if (!box) { this.dropped.push(r.id); continue; }
      this.placed.push(box);
      if (r.background) { ctx.fillStyle = r.background; ctx.fillRect(box.x, box.y, box.w, box.h); }
      ctx.font = `${r.weight} ${r.size}px ${this.family}`; ctx.fillStyle = r.color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(r.text, box.x + pad, box.y + box.h / 2 + 0.5);
    }
    return this.placed;
  }

  /** Placed boxes of the last frame in viewport CSS pixels. */
  boxes(canvas) {
    const r = canvas.getBoundingClientRect();
    return this.placed.map(p => ({ ...p, x: p.x + r.left, y: p.y + r.top }));
  }
}

/** Pairs of placed boxes that overlap (for tests; empty by construction after end()). */
export function collisions(boxes) {
  const out = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) out.push([boxes[i].id, boxes[j].id]);
  return out;
}
