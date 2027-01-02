// Many Worlds bookkeeping for the Stern–Gerlach app. No DOM, no Three.js: importable from node.
//
// At each detection every world splits in two: one copy records "up", the other "down".
// A split needs two possible results: with P(+) = 1 or 0 there is one result and no split.
// The number of worlds is 2^splits. The canvas draws at most `maxShown` of them; past that
// limit each drawn world goes on into one of its two copies, drawn with the Born weights.

const EPS = 1e-9;

// Grid for 2^k pictures: 1, 2×1, 2×2, 4×2, 4×4 …
export function gridFor(k) {
  return { cols: 2 ** Math.ceil(k / 2), rows: 2 ** Math.floor(k / 2) };
}

export function createWorlds(maxShown = 16) {
  let worlds, splits, level, parentLevel;
  function reset() {
    splits = 0; level = 0; parentLevel = 0;
    // `actual` marks the world whose record the counters on the right follow.
    worlds = [{ record: [], weight: 1, actual: true, col: 0, row: 0, from: null }];
  }
  reset();
  // hit: {x, y, up}, the result in the followed world.
  // sampleHit(up) → {x, y}, a position on the screen for that result.
  // Returns true if the drawn pictures divided.
  function detect({ pP, pM, hit, sampleHit, random = Math.random }) {
    const both = pP > EPS && pM > EPS;
    const make = (w, up) => {
      const at = w.actual && up === hit.up ? { x: hit.x, y: hit.y } : sampleHit(up);
      return { x: at.x, y: at.y, up };
    };
    if (both) splits++;
    if (both && worlds.length * 2 <= maxShown) {
      const next = [], splitCols = gridFor(level + 1).cols > gridFor(level).cols;
      for (const w of worlds) for (const up of [true, false]) {
        const k = up ? 0 : 1;
        next.push({
          record: [...w.record, make(w, up)],
          weight: w.weight * (up ? pP : pM),
          actual: w.actual && up === hit.up,
          col: splitCols ? w.col * 2 + k : w.col,
          row: splitCols ? w.row : w.row * 2 + k,
          from: { col: w.col, row: w.row },
        });
      }
      parentLevel = level; level++; worlds = next;
      return true;
    }
    for (const w of worlds) {
      const up = w.actual ? hit.up : random() < pP;
      w.record.push(make(w, up));
      w.weight *= up ? pP : pM;
    }
    return false;
  }
  return {
    reset, detect,
    get worlds() { return worlds; },
    get splits() { return splits; },
    get level() { return level; },
    get parentLevel() { return parentLevel; },
  };
}

// Rectangle of a picture inside `area`, and the part of the scene it shows: the box
// x0…x1, y0…y1 (magnet and screen) is enlarged to fill the picture. At level 0 the
// whole scene is shown. scene: {w, h, x0, x1, y0, y1}.
export function tileRect(area, level, col, row, scene) {
  const { cols, rows } = gridFor(level);
  const pad = level ? Math.max(1.5, 5 - level) : 0;
  const cw = area.w / cols, ch = area.h / rows;
  const w = cw - 2 * pad, h = ch - 2 * pad;
  const box = level ? scene : { x0: 0, x1: scene.w, y0: 0, y1: scene.h };
  const s = Math.max(Math.min(w / (box.x1 - box.x0), h / (box.y1 - box.y0)), 1e-6);
  const crop = Math.min(scene.w, w / s), cropH = Math.min(scene.h, h / s);
  const tw = crop * s, th = cropH * s;
  const place = (a, b, size, full) => Math.min(full - size, Math.max(0, (a + b) / 2 - size / 2));
  return {
    x: area.x + col * cw + (cw - tw) / 2, y: area.y + row * ch + (ch - th) / 2, w: tw, h: th,
    sx: place(box.x0, box.x1, crop, scene.w), sy: place(box.y0, box.y1, cropH, scene.h), crop, cropH,
  };
}
