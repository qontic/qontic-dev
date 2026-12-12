// Colours of the canvases, for the dark and the light theme (the shared controls put qontic-light on <body>).
export const isLight = () => document.body.classList.contains('qontic-light');

const DARK = { light: false, bg: [7, 19, 29], wave: [85, 216, 230], crest: [208, 248, 255], trough: [26, 78, 196], wavelet: [255, 244, 214], particle: [255, 255, 255], atom: [255, 255, 255], photon: [255, 200, 70],
  grating: 'rgba(184,203,214,0.75)', text: '#e9f4f8', dim: '#8aa3b1', line: '#294b60', model: '#7cecff', bar: '#4a7b90', click: '#ffffff', panel: '#0b1926', grid: 'rgba(138,163,177,0.18)' };
const LIGHT = { light: true, bg: [251, 253, 254], wave: [9, 120, 138], crest: [4, 58, 92], trough: [112, 190, 226], wavelet: [120, 44, 8], particle: [20, 34, 44], atom: [10, 20, 28], photon: [186, 112, 0],
  grating: 'rgba(60,84,98,0.8)', text: '#1d2a33', dim: '#5d7180', line: '#aec2cb', model: '#075c69', bar: '#8fb1bf', click: '#101c24', panel: '#ffffff', grid: 'rgba(70,96,110,0.18)' };
export const palette = () => (isLight() ? LIGHT : DARK);
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [255 * (r + m), 255 * (g + m), 255 * (b + m)];
}
// Colour-blind safe (checked with the Machado 2009 matrices for deuteranopia and protanopia, 0.14.0): the colours of the
// branches run from blue to yellow with lightness rising all the way, since lightness and the blue-yellow axis survive
// red-green colour blindness; a hue in between keeps the ramp lively for everyone else. Ten anchors per theme, read in CIELAB.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const unlin = (c) => { c = Math.min(1, Math.max(0, c)); return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055); };
const fLab = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), iLab = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
function toLab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  const X = fLab((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = fLab(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = fLab((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
function fromLab([L, a, b]) {
  const fy = (L + 16) / 116, X = 0.95047 * iLab(fy + a / 500), Y = iLab(fy), Z = 1.08883 * iLab(fy - b / 200);
  return [unlin(3.2406 * X - 1.5372 * Y - 0.4986 * Z), unlin(-0.9689 * X + 1.8758 * Y + 0.0415 * Z), unlin(0.0557 * X - 0.2040 * Y + 1.0570 * Z)];
}
const RAMP = { dark: ['#0088ed', '#6b89dd', '#a78ace', '#d08dbe', '#ed93ae', '#ff9d9e', '#ffac8c', '#ffbd79', '#ffd062', '#ffe445'].map(toLab),
  light: ['#0b2f7a', '#3c3475', '#573a70', '#6d406a', '#814765', '#8f515b', '#995f4d', '#a16e3d', '#a97c29', '#b08a00'].map(toLab) };
function ramp(t, light) {
  const A = RAMP[light ? 'light' : 'dark'], x = Math.min(1, Math.max(0, t)) * (A.length - 1), i = Math.min(A.length - 2, Math.floor(x)), f = x - i;
  return fromLab(A[i].map((v, j) => v * (1 - f) + A[i + 1][j] * f));
}
// branch i of n (photon-record bins): blue, through mauve and salmon, to yellow (light theme: navy to ochre)
const memo = new Map();
export const branchColors = (n, light = isLight()) => { const k = `${n}${light}`; if (!memo.has(k)) memo.set(k, Array.from({ length: n }, (_, i) => ramp(n > 1 ? i / (n - 1) : 0.5, light))); return memo.get(k); };
export const branchColor = (i, n, light = isLight()) => branchColors(n, light)[i];
// fringe-shift groups of "Sort by photon record": six colours that stay at least 44 CIE76 units apart for normal,
// deuteranope and protanope vision (0.13.0: 14 for deuteranopes), each well clear of the background
const GROUP6 = { dark: ['#088c73', '#1476ff', '#8f7d00', '#35cdfe', '#fcec16', '#a1fdad'], light: ['#2008fb', '#930013', '#56a48d', '#384574', '#ff6303', '#6483fe'] };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const groupColor = (g, n, light = isLight()) => (n === 6 ? hexRgb(GROUP6[light ? 'light' : 'dark'][((g % 6) + 6) % 6]) : hsl(30 + 360 * g / n, light ? 0.85 : 0.9, light ? 0.4 : 0.64));
