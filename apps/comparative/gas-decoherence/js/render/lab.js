// Two-body collision model (1-D): one molecule (x) and one gas particle (y) as one two-body wave Ψ(x, y, t), computed
// by tests/reference/qontic_gas/collisionlab.py (split-operator, exact kinetic step) and shipped precomputed in
// data/collisionlab.json (every third frame). The card draws |Ψ|² with the phase as hue, the molecule's reduced
// density matrix ρ(x, x′) = ∫ Ψ(x, y) Ψ*(x′, y) dy, and the coherence γ between its two packets, purity and entropy.
import { COLORS, cyclicColor, sequentialLUT } from './palette.js?v=2.14.2';

const LUT = sequentialLUT();
const decode = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
export const PRESETS = { hard: 'Hard collision', soft: 'Soft collision', single: 'One packet', contact: 'Contact-like' };

export class CollisionLab {
  constructor({ joint, rho, readout, slider, play, presetButtons, status }) {
    Object.assign(this, { joint, rho, readout, slider, play, presetButtons, status });
    this.data = null; this.preset = 'hard'; this.frame = 0; this.playing = false; this.last = 0; this.loading = null;
    slider.addEventListener('input', () => { this.frame = Number(slider.value); this.dirty = true; });
    play.addEventListener('click', () => { this.playing = !this.playing; play.textContent = this.playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(this.playing)); });
    for (const b of presetButtons) b.addEventListener('click', () => { this.preset = b.dataset.preset; this.frame = 0; this.dirty = true; presetButtons.forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  }
  async load() {
    if (this.data || this.loading) return this.loading;
    this.status('Loading the precomputed collision lab (2.8 MB)…');
    this.loading = fetch(new URL('../../data/collisionlab.json?v=2.14.2', import.meta.url)).then(r => r.json()).then(d => {
      for (const p of Object.values(d)) for (const k of ['img', 'phase', 'rho', 'cond']) if (p[k]) p[k].bytes = decode(p[k].amp);
      this.data = d; this.dirty = true; this.status('');
    }).catch(err => this.status('Two-body collision model not loaded: ' + err.message));
    return this.loading;
  }
  render(dpr, now) {
    if (!this.data) { this.load(); return; }
    const d = this.data[this.preset], nf = d.t.length;
    this.slider.max = String(nf - 1);
    if (this.playing && now - this.last > 220) { this.frame = (this.frame + 1) % nf; this.last = now; this.dirty = true; }
    if (!this.dirty && this.joint.width === Math.round(this.joint.clientWidth * dpr) && this.joint.height === Math.round(this.joint.clientHeight * dpr)) return;
    this.dirty = false; this.slider.value = String(this.frame);
    const f = this.frame;
    // |Ψ(x, y)|² with phase hue: image rows = molecule x (64), columns = gas y (144)
    const [, nx, ny] = d.img.shape, img = new ImageData(ny, nx), off = f * nx * ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = d.img.bytes[off + i * ny + j] / 255, ph = d.phase.bytes[off + i * ny + j] / 255 * 2 * Math.PI - Math.PI, col = cyclicColor(ph, 1), o = 4 * ((nx - 1 - i) * ny + j);
      img.data[o] = 255 * col[0] * a; img.data[o + 1] = 255 * col[1] * a; img.data[o + 2] = 255 * col[2] * a; img.data[o + 3] = 255;
    }
    this.blit(this.joint, img, dpr, 'gas particle position y', 'molecule x');
    const [, rn] = d.rho.shape, rimg = new ImageData(rn, rn), roff = f * rn * rn;
    for (let i = 0; i < rn * rn; i++) { const li = d.rho.bytes[roff + i] * 4; rimg.data[4 * i] = LUT[li]; rimg.data[4 * i + 1] = LUT[li + 1]; rimg.data[4 * i + 2] = LUT[li + 2]; rimg.data[4 * i + 3] = 255; }
    this.blit(this.rho, rimg, dpr, 'x′', 'x');
    const g = d.gamma?.[f], fmt = v => (v === null || v === undefined ? '–' : (+v).toFixed(3));
    this.readout.textContent = `${PRESETS[this.preset]}, frame ${f + 1}/${nf}, t = ${(+d.t[f]).toFixed(2)}\nPacket coherence γ = ${fmt(g)}\nPurity ${fmt(d.purity?.[f])}, entropy ${fmt(d.entropy?.[f])} bits`;
  }
  blit(canvas, img, dpr, xl, yl) {
    const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const c = canvas.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = img.width; tmp.height = img.height; tmp.getContext('2d').putImageData(img, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = COLORS.bg; c.fillRect(0, 0, W, H); c.imageSmoothingEnabled = true;
    const L = 16, B = H - 16; c.drawImage(tmp, L, 2, W - L - 2, B - 2);
    c.font = '400 12px Inter, Arial, sans-serif'; c.fillStyle = COLORS.dim; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(xl, (L + W) / 2, B + 2);
    c.save(); c.translate(11, B / 2); c.rotate(-Math.PI / 2); c.textBaseline = 'middle'; c.fillText(yl, 0, 0); c.restore();
  }
}
