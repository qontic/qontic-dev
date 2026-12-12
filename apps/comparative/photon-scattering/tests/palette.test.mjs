// Colour-blind check of the colours that tell atoms apart (0.14.0): the six groups of "Sort by photon record" and the Many
// Worlds branches, for normal vision and for deuteranopia and protanopia (Machado, Oliveira and Fernandes 2009, severity 1,
// applied in linear RGB), as CIE76 differences. Run: node tests/palette.test.mjs
globalThis.document = { body: { classList: { contains: () => false } } };
const P = await import('../js/render/palette.js');
let failed = 0; const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) failed++; };
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, unlin = (c) => { c = Math.min(1, Math.max(0, c)); return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055); };
const DEU = [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]];
const PRO = [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]];
const sim = (c, M) => { if (!M) return c; const l = c.map(lin); return M.map((r) => unlin(r[0] * l[0] + r[1] * l[1] + r[2] * l[2])); };
const lab = (c) => { const [r, g, b] = c.map(lin), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const least = (cs, pairs) => Math.min(...[null, DEU, PRO].map((M) => Math.min(...pairs.map(([i, j]) => dE(sim(cs[i], M), sim(cs[j], M))))));
const all = (n) => { const r = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) r.push([i, j]); return r; }, adj = (n) => Array.from({ length: n - 1 }, (_, i) => [i, i + 1]);
const BG = { false: [7, 19, 29], true: [251, 253, 254] };
for (const light of [false, true]) {
  const g = Array.from({ length: 6 }, (_, i) => P.groupColor(i, 6, light)), mg = least(g, all(6)), bg = Math.min(...g.map((c) => dE(c, BG[light])));
  ok(mg > 40 && bg > 40, `${light ? 'light' : 'dark'}: the six sort groups differ by at least ${mg.toFixed(1)} for normal, deuteranope and protanope vision (0.13.0: 14.1 dark, 13.2 light for deuteranopes); ${bg.toFixed(0)} from the background`);
  const b = P.branchColors(10, light), mb = least(b, adj(10)), m4 = least(P.branchColors(4, light), all(4));
  ok(mb > 7.5 && m4 > 20, `${light ? 'light' : 'dark'}: neighbouring Many Worlds branches (10, the default) differ by at least ${mb.toFixed(1)}, four branches by ${m4.toFixed(1)} (0.13.0: 3.7 dark, 2.0 light for deuteranopes)`);
  const L = b.map((c) => lab(c)[0]); ok(L.every((v, i) => !i || v > L[i - 1]), `${light ? 'light' : 'dark'}: the lightness of the branch colours rises from the first branch to the last`);
}
// control: the 0.13.0 colours fail the same test
const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [255 * (r + m), 255 * (g + m), 255 * (b + m)]; };
{ const old = (light) => Array.from({ length: 10 }, (_, i) => hsl(205 + 200 * i / 9, light ? 0.8 : 0.9, light ? 0.42 : 0.66)), v = [least(old(false), adj(10)), least(old(true), adj(10))]; ok(Math.min(...v) < 7.5, `control: the branch colours of 0.13.0 fail this test (neighbours ${v.map((x) => x.toFixed(1)).join(', ')})`); }
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
