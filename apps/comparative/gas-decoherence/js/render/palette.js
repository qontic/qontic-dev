// Colours. Sequential map: perceptually uniform dark→teal→pale ("mako"-like, Kovesi-style linear lightness).
// Path and marker colours are shared by the stage, the screen, the record tree and the plots.
const DARK_COLORS = Object.freeze({
  bg: '#07131d', grid: '#16303f', axis: '#3b5d70', label: '#a9c4d2', text: '#e3f2f8', dim: '#7f98a6',
  // one meaning each: pathA/pathB the two paths that make one stripe; gas the gas particles and the records they carry (and the
  // molecules that were struck); theory the computed predictions; white the particle and the clicks; grey no definite phase.
  pathA: '#8ea2ff', pathB: '#ff7ab6', plus: '#63d6b0', minus: '#f08fb0', unread: '#dbe8ef',
  gas: '#f0a24a', gasDeep: '#c8742a', gasPale: '#f7cf9a',
  theory: '#b8d8e2', guide: '#7fd9d0', select: '#ffffff', collapse: '#ffffff',
});
export const COLORS = DARK_COLORS;   // dark-theme values; the canvas context maps every colour to the theme when it is set (T)

// ------------------------------------------------------------------ theme
// One palette for the stage, the screen, the plots and Under the hood. The render code is written for the dark theme; T(c) returns
// a colour as is in the dark theme and, in the light theme, the same hue with its OKLab lightness turned over (L' = 1.162 − 1.074 L):
// the dark ground (#07131d) becomes near-white, pale ink becomes dark ink, so text and lines keep their contrast. The app's 2D
// canvases apply T to every fillStyle, strokeStyle, shadowColor and gradient stop, and to the pixels of putImageData (images built
// from colour ramps: the wave, the mixture's grey, the phase hues; imageLUT, with a floor on the lightness), when they are drawn; so module constants, template colours and
// cached ramps all follow the theme, while the render code keeps writing dark-theme colours (COLORS); DOM swatches use T. main.js calls applyTheme on the shell's qontic:theme event and drops its cached images.
// Not themed here: the shared quiz's canvas (js/quiz.js draws its own light picture) and canvases marked __qNoTheme (the 3D view's
// sprite masks, labels and screen glow; render/scene-3d.js sets its own colours for each theme).
export const THEME = { light: false, version: 0 };
// 2.3.1: the C₇₀ (particle, path, collision marks, click) takes a colour by the number of gas molecules that have struck it so far,
// and a gas molecule that has struck takes its own colour. None of these is the amber of the gas. Display → Colours by collisions.
export const OPT = { byCollisions: true, probe: '#ffffff', gas: '#f0a24a' };   // probe, gas: Display → Colours (2.3.2)
const BY_COLLISIONS = ['#ffffff', '#ff5fd2', '#a98bff', '#5aa8ff', '#4fe3ff', '#ff6b6b', '#fff06a'];   // 0, 1, 2, 3, 4, 5, 6 or more
export const collisionColor = n => (!n ? OPT.probe : OPT.byCollisions ? BY_COLLISIONS[Math.min(6, n)] : OPT.gas);
export const collisionMarkColor = n => (OPT.byCollisions ? BY_COLLISIONS[Math.min(6, n)] : '#ffffff');   // the point of a collision: never the gas colour
export const gasStruckColor = () => (OPT.byCollisions ? '#c8f560' : OPT.gas);
const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; };
const RGB_MEMO = new Map();
/** The light-theme colour of a dark-theme sRGB colour (0–255 each), as [r, g, b] (0–255). */
export function lightRGB(r, g, b) {
  const key = (r << 16) | (g << 8) | b; let out = RGB_MEMO.get(key); if (out) return out;
  const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, Bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  const C = Math.hypot(A, Bb), L1 = 1.162 - 1.074 * L;   // a saturated mark (amber gas, blue and pink paths) keeps its hue: L' ≥ 0.48
  const L2 = Math.min(0.985, Math.max(C > 0.06 ? 0.48 : 0.1, L1)), k = L2 > 0.9 ? 0.5 : 1;   // a near-white ground keeps little chroma
  const l2 = (L2 + 0.3963377774 * A * k + 0.2158037573 * Bb * k) ** 3, m2 = (L2 - 0.1055613458 * A * k - 0.0638541728 * Bb * k) ** 3, s2 = (L2 - 0.0894841775 * A * k - 1.2914855480 * Bb * k) ** 3;
  out = [4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2, -1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2, -0.0041960863 * l2 - 0.7034186147 * m2 + 1.7076147010 * s2].map(v => Math.round(255 * gam(v)));
  if (RGB_MEMO.size > 50000) RGB_MEMO.clear(); RGB_MEMO.set(key, out); return out;
}
const CSS_MEMO = new Map();
/** A CSS colour (#rgb, #rrggbb, rgb(), rgba()) in the current theme; other values (gradients, names) pass unchanged. */
export function T(c) {
  if (!THEME.light || typeof c !== 'string') return c;
  let out = CSS_MEMO.get(c); if (out) return out;
  const t = c.trim(); let r, g, b, a = null, m;
  if ((m = /^#([0-9a-f]{3})$/i.exec(t))) [r, g, b] = [...m[1]].map(h => parseInt(h + h, 16));
  else if ((m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(t))) { r = parseInt(m[1].slice(0, 2), 16); g = parseInt(m[1].slice(2, 4), 16); b = parseInt(m[1].slice(4, 6), 16); if (m[2]) a = parseInt(m[2], 16) / 255; }
  else if ((m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(t))) { r = +m[1]; g = +m[2]; b = +m[3]; if (m[4] != null) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]; }
  else if (t.toLowerCase() === 'white') [r, g, b] = [255, 255, 255];
  else if (t.toLowerCase() === 'black') [r, g, b] = [0, 0, 0];
  else return c;
  const [R, G, B] = lightRGB(Math.round(r), Math.round(g), Math.round(b));
  out = a == null ? `rgb(${R}, ${G}, ${B})` : `rgba(${R}, ${G}, ${B}, ${a})`;
  if (CSS_MEMO.size > 4000) CSS_MEMO.clear(); CSS_MEMO.set(c, out); return out;
}
/** Light-theme colours of image pixels (the wave's ramp, the phase hues, the mixture's grey, the hood's maps), 5 bits per channel:
 *  RGB and an opacity factor (/256). A coloured pixel takes the turned-over lightness but never darker than OKLab L = 0.35, so the
 *  crest cores are deep teal, not black; a grey pixel (the Orthodox mixture fog) becomes a light grey (L ≥ 0.62) at 60 % opacity. */
let IMG_LUT = null;
function imageLUT() {
  if (IMG_LUT) return IMG_LUT;
  const t = new Uint8Array(32768 * 4);
  for (let q = 0; q < 32768; q++) {
    const r = ((q >> 10) & 31) * 8 + 4, g = ((q >> 5) & 31) * 8 + 4, b = (q & 31) * 8 + 4;
    const R = lin(r / 255), G = lin(g / 255), B = lin(b / 255);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, Bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    const grey = Math.hypot(A, Bb) < 0.035, L2 = Math.min(0.985, Math.max(grey ? 0.62 : 0.35, 1.162 - 1.074 * L)), k = L2 > 0.9 ? 0.5 : 1;
    const l2 = (L2 + 0.3963377774 * A * k + 0.2158037573 * Bb * k) ** 3, m2 = (L2 - 0.1055613458 * A * k - 0.0638541728 * Bb * k) ** 3, s2 = (L2 - 0.0894841775 * A * k - 1.2914855480 * Bb * k) ** 3;
    const rgb = [4.0767416621 * l2 - 3.3077115913 * m2 + 0.2309699292 * s2, -1.2684380046 * l2 + 2.6097574011 * m2 - 0.3413193965 * s2, -0.0041960863 * l2 - 0.7034186147 * m2 + 1.7076147010 * s2];
    for (let c = 0; c < 3; c++) t[4 * q + c] = Math.round(255 * gam(rgb[c]));
    t[4 * q + 3] = grey ? 154 : 256 - 1;
  }
  return (IMG_LUT = t);
}
function descriptor(o, p) { for (; o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, p); if (d) return d; } return null; }
/** Make one 2D context follow the theme (idempotent). */
export function themeContext(ctx) {
  if (!ctx || ctx.__qTheme) return ctx;
  for (const p of ['fillStyle', 'strokeStyle', 'shadowColor']) {
    const d = descriptor(ctx, p); if (!d?.set) continue;
    Object.defineProperty(ctx, p, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, T(v)); } });
  }
  for (const fn of ['createLinearGradient', 'createRadialGradient', 'createConicGradient']) {
    const f = ctx[fn]; if (typeof f !== 'function') continue;
    ctx[fn] = function (...args) { const gr = f.apply(this, args), add = gr.addColorStop; gr.addColorStop = (o, col) => add.call(gr, o, T(col)); return gr; };
  }
  const put = ctx.putImageData;
  let buf = null;
  ctx.putImageData = function (img, ...rest) {
    if (!THEME.light) return put.call(this, img, ...rest);
    const src = img.data, n = src.length, lut = imageLUT();
    if (!buf || buf.width !== img.width || buf.height !== img.height) buf = new ImageData(img.width, img.height);
    const d = buf.data;
    for (let i = 0; i < n; i += 4) {
      const a = src[i + 3]; if (!a) { d[i + 3] = 0; continue; }
      const q = ((src[i] >> 3) << 10 | (src[i + 1] >> 3) << 5 | (src[i + 2] >> 3)) * 4;
      d[i] = lut[q]; d[i + 1] = lut[q + 1]; d[i + 2] = lut[q + 2]; d[i + 3] = (a * lut[q + 3]) >> 8;
    }
    return put.call(this, buf, ...rest);
  };
  Object.defineProperty(ctx, '__qTheme', { value: true });
  return ctx;
}
/** Switch the palette; returns true when it changed. */
export function applyTheme(light) {
  light = !!light; if (light === THEME.light && THEME.version) return false;
  THEME.light = light; THEME.version++;
  return true;
}
// Every 2D context the app takes goes through themeContext, except the shared quiz's (inside #quiz) and canvases marked __qNoTheme.
if (typeof HTMLCanvasElement !== 'undefined' && !HTMLCanvasElement.prototype.__qTheme) {
  for (const C of [HTMLCanvasElement, typeof OffscreenCanvas !== 'undefined' ? OffscreenCanvas : null]) {
    if (!C) continue; const get = C.prototype.getContext;
    C.prototype.getContext = function (type, ...rest) { const ctx = get.call(this, type, ...rest); return type === '2d' && !this.__qNoTheme && !(this.closest && this.closest('#quiz')) ? themeContext(ctx) : ctx; };
  }
  Object.defineProperty(HTMLCanvasElement.prototype, '__qTheme', { value: true });
}


const SEQ = [[0.00, 11, 4, 5], [0.12, 40, 25, 52], [0.26, 64, 52, 112], [0.40, 56, 92, 158], [0.55, 52, 135, 168],
  [0.70, 64, 180, 173], [0.85, 128, 214, 178], [1.00, 222, 245, 229]];

/** 256×4 RGBA8 lookup table of the sequential map. */
export function sequentialLUT() {
  const out = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 0;
    while (k < SEQ.length - 2 && t > SEQ[k + 1][0]) k++;
    const [t0, ...c0] = SEQ[k], [t1, ...c1] = SEQ[k + 1], w = (t - t0) / (t1 - t0);
    for (let c = 0; c < 3; c++) out[4 * i + c] = Math.round(c0[c] + (c1[c] - c0[c]) * w);
    out[4 * i + 3] = 255;
  }
  return out;
}

export function hexToRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255];
}

/** Isoluminant cyclic colour (OKLab hue circle, L = 0.76) for phase; sat ∈ [0, 1]. Returns sRGB in [0, 1]. */
export function cyclicColor(phase, sat = 1) {
  const a = 0.105 * sat * Math.cos(phase), b = 0.105 * sat * Math.sin(phase), L = 0.76;
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  return lin.map(v => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; });
}
