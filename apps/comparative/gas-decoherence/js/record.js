// The detector record of the molecules, shared by every interpretation view. A molecule's history depends only on
// (run seed, molecule number) and the parameters, so the clicks are identical in all three views; switching view
// changes what is drawn and what a record means, never the record.
export const VIEW_LABEL = Object.freeze({ orthodox: 'Orthodox', pilot: 'Pilot Wave', mw: 'Many Worlds' });
export const RECORD_MEANING = Object.freeze({
  orthodox: 'clicks: one Born-rule outcome per molecule; gas collisions decohere the molecule without being read',
  pilot: 'landing positions of guided molecules; a collision kicks the guiding wave, the particle keeps its place',
  mw: 'records in the branch you follow; every collision writes a record into the gas, and every screen outcome happens in its own branch',
});

export class MoleculeRecord {
  constructor({ seed = 1 } = {}) { this.seed = seed; this.clear(); }
  clear() { this.events = []; this.hits = []; this.next = 0; this.revision = 0; this.landCount = 0; this.launched = 0; }
  /** Add a computed history (from simulate.history or the worker) as an event not yet on the screen. */
  add(h, meta = {}) {
    const e = { id: this.events.length, index: h.index, alive: h.alive, hit: h.hit, ncol: h.ncol, landed: false, ...meta };
    this.events.push(e); this.launched++; this.next = Math.max(this.next, h.index + 1);
    return e;
  }
  land(e, time) {
    if (e.landed) return;
    e.landed = true; e.tLand = time; e.tWall = performance.now() / 1000; e.landSeq = this.landCount++;
    if (e.alive) this.hits.push(e.id);
    this.revision++;
  }
  get detected() { return this.hits.length; }
  hitCoordinates() { return Float64Array.from(this.hits, id => this.events[id].hit); }
  /** Counts in `bins` equal bins over the counted screen [−w, w); subset 'all' | 'k0' (no collision) | 'k1' (≥ 1). */
  histogram(bins, w, subset = 'all') {
    const out = new Float64Array(bins);
    for (const id of this.hits) {
      const e = this.events[id];
      if ((subset === 'k0' && e.ncol !== 0) || (subset === 'k1' && e.ncol === 0)) continue;
      const b = Math.floor((e.hit + w) / (2 * w) * bins);
      if (b >= 0 && b < bins) out[b]++;
    }
    return out;
  }
}
