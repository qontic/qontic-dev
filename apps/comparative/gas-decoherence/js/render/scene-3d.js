// The 3D stage: the same story as the 2D stage (js/render/story-stage.js), fed by the same state (storyState() in main.js), so one
// seed gives the same molecule, the same collisions and the same clicks in 2D and 3D.
// three@0.160.0 comes through the importmap from js/vendor/three/ (kept with the app, so 3D works offline); main.js loads this
// module with a time limit and falls back to 2D with a message when WebGL or three.js is unavailable.
// World axes: the flight s (G1 → G3) along +x, the transverse position X across the gratings along +y, height along +z.
// Computed and drawn: the molecule's wave ψ(X, s) as a surface whose height is |ψ| (each plane scaled to its largest |ψ|, as in 2D)
// and whose colour carries its crests (Re ψe^{ikz}) or its phase; the floor shows where this molecule's wave has been (its |ψ|²);
// the gratings; the screen fills with the clicks (this run white, earlier molecules dim); the collisions with their record packets;
// Pilot Wave particle, possible positions, paths and vacuum twin; Many Worlds kicked branches; Orthodox collapse.
// Visual encodings, said in the caption: height is |ψ|; the lift of Many Worlds branch layers; the height of a click on the screen
// (the model is one-dimensional across the gratings, so a click's height on the plate is drawn at random); gas particles' heights.
import { COLORS, sequentialLUT, cyclicColor, hexToRgb, lightRGB } from './palette.js?v=2.11.1';
import { NS, psiAt, atS } from '../physics/story.js?v=2.11.1';
import { gPath } from '../physics/scattering.js?v=2.11.1';
import { PACKET_SIGMA } from './story-stage.js?v=2.11.1';

const LUT = sequentialLUT();
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lin = v => LIN[Math.max(0, Math.min(255, Math.round(v)))];
export const SX = 2.6, SY = 1.5, HZ = 0.32, PLATE_H = 0.5, LAYER = 0.15;
export const SHOTS = { auto: 'Auto (director)', wide: 'Wide', side: 'Side', top: 'Top-down', follow: 'Follow the molecule', g2: 'At G2', screen: 'At the screen' };
const hash = (i, k = 0) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// The 3D view's own canvases (sprite masks, labels, the screen glow) skip the 2D theme mapping of palette.js; setTheme colours them.
const plainCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height, __qNoTheme: true });
const lightCss = c => { const v = parseInt(c.slice(1), 16), [r, g, b] = lightRGB(v >> 16 & 255, v >> 8 & 255, v & 255); return `rgb(${r}, ${g}, ${b})`; };

function spriteTexture(THREE, draw, n = 64) {
  const cv = plainCanvas(n, n); draw(cv.getContext('2d'), n);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowDraw = (c, n) => { const g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, n, n); };
const dotDraw = (c, n) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(n / 2, n / 2, n / 2 - 2, 0, 2 * Math.PI); c.fill(); };
const ringDraw = (c, n) => { c.strokeStyle = '#fff'; c.lineWidth = n / 9; c.beginPath(); c.arc(n / 2, n / 2, n / 2 - n / 9, 0, 2 * Math.PI); c.stroke(); };

export async function createScene3D(host, { reducedMotion = false } = {}) {
  const THREE = await import('three');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'stage-3d'; host.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(COLORS.bg); scene.fog = new THREE.Fog(COLORS.bg, 6, 13);
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.01, 60); camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.09; controls.minDistance = 0.3; controls.maxDistance = 12;
  controls.maxPolarAngle = Math.PI / 2 - 0.12;   // the camera stays above the floor
  const hemi = new THREE.HemisphereLight(0xcfe6f0, 0x0a1620, 0.75); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(-1.6, -2.4, 3.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.5); rim.position.set(2.5, 2.0, 1.2); scene.add(rim);
  const sW = s => -SX / 2 + SX * s;
  let w = 5, view = 'orthodox', light = false;
  const yW = X => X / w * SY / 2;

  // ---------------------------------------------------------------- floor, wake and backdrop
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(SX + 1.2, SY + 0.9), new THREE.MeshStandardMaterial({ color: 0x0a1824, roughness: 0.95, metalness: 0 }));
  floor.position.set(0.25, 0, -0.004); scene.add(floor);
  const mkGrid = (a, b) => { const g = new THREE.GridHelper(SX + 1.2, 26, a, b); g.rotation.x = Math.PI / 2; g.position.set(0.25, 0, -0.002); g.material.transparent = true; g.material.opacity = 0.5; scene.add(g); return g; };
  let grid = mkGrid(0x16303f, 0x10222e);
  const wakeCv = Object.assign(document.createElement('canvas'), { width: 640, height: 300 }), wakeCtx = wakeCv.getContext('2d');
  const wakeTex = new THREE.CanvasTexture(wakeCv); wakeTex.colorSpace = THREE.SRGBColorSpace; wakeTex.anisotropy = 4;
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(SX, SY), new THREE.MeshBasicMaterial({ map: wakeTex, transparent: true, depthWrite: false, toneMapped: false }));
  wake.position.set(0, 0, 0.001); scene.add(wake);

  // ---------------------------------------------------------------- gratings, oven, screen
  const BAR_H = 0.26, barGeo = new THREE.BoxGeometry(0.016, 1, BAR_H), barMat = new THREE.MeshStandardMaterial({ color: 0x4f6672, metalness: 0.55, roughness: 0.45, envMapIntensity: 0.55 });
  const bars = new THREE.InstancedMesh(barGeo, barMat, 200); bars.count = 0; bars.frustumCulled = false; scene.add(bars);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b5d70, metalness: 0.5, roughness: 0.5 });
  const rails = []; for (const s of [0, 0.5]) for (const sg of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, BAR_H + 0.02), frameMat); r.position.set(sW(s), sg * (SY / 2 + 0.015), BAR_H / 2); scene.add(r); rails.push(r); }
  const oven = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.16), new THREE.MeshStandardMaterial({ color: 0x1d3a4a, metalness: 0.3, roughness: 0.6 }));
  oven.position.set(sW(-0.13), 0, 0.08); scene.add(oven);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xcfe9f2, transparent: true, opacity: 0.55 })); mouth.rotation.y = Math.PI / 2; mouth.position.set(sW(-0.13) + 0.081, 0, 0.08); scene.add(mouth);
  // the plate glows with the accumulated density of the clicks (smoothed across, uniform up the plate), so the fringes read from every shot
  const glowCv = plainCanvas(256, 4), glowCtx = glowCv.getContext('2d'), plateTex = new THREE.CanvasTexture(glowCv); plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(SY + 0.06, PLATE_H), new THREE.MeshStandardMaterial({ color: 0x0f2533, metalness: 0.2, roughness: 0.7, transparent: true, opacity: 0.95, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: plateTex, emissiveIntensity: 0.9 }));
  plate.rotation.set(Math.PI / 2, -Math.PI / 2, 0); plate.position.set(sW(1) + 0.012, 0, PLATE_H / 2); scene.add(plate);
  const plateEdge = new THREE.LineSegments(new THREE.EdgesGeometry(plate.geometry), new THREE.LineBasicMaterial({ color: 0x3b5d70 })); plateEdge.rotation.copy(plate.rotation); plateEdge.position.copy(plate.position); scene.add(plateEdge);

  // the count of clicks per bin, a skyline standing on the plate (earlier molecules and this run together)
  const HB = 50, histBars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x5fb8b0, roughness: 0.5, metalness: 0.1, emissive: 0x1d4d4a }), HB); histBars.count = 0; histBars.frustumCulled = false; scene.add(histBars);
  // ---------------------------------------------------------------- sprites and points
  const glowTex = spriteTexture(THREE, glowDraw), dotTex = spriteTexture(THREE, dotDraw, 32), ringTex = spriteTexture(THREE, ringDraw);
  const sprites = [];
  const sprite = (color, size, tex = glowTex, additive = true) => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }));
    m.scale.setScalar(size); m.visible = false; m.renderOrder = 5; scene.add(m); sprites.push(m); return m;
  };
  const pool = (n, color, size, tex, additive) => { const a = Array.from({ length: n }, () => sprite(color, size, tex, additive)); let k = 0; return { reset() { k = 0; }, take() { return a[k++] ?? null; }, end() { for (let i = k; i < a.length; i++) a[i].visible = false; } }; };
  const particle = sprite(0xffffff, 0.09), twinRing = sprite(0xffffff, 0.06, ringTex, false), striker = pool(4, new THREE.Color(COLORS.gas), 0.09);
  const recA = pool(4, new THREE.Color(COLORS.pathA), 0.12), recB = pool(4, new THREE.Color(COLORS.pathB), 0.12), marks = pool(8, new THREE.Color(COLORS.gas), 0.06, ringTex, false);
  const batchGlows = pool(64, 0xffffff, 0.06), batchRings = pool(64, 0xffffff, 0.04, ringTex, false), hitGlow = sprite(0xffffff, 0.16), collapseGlow = sprite(0xffffff, 0.3);
  const pointsOf = (n, size, color, opacity = 1, vertexColors = false) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    if (vertexColors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    g.setDrawRange(0, 0);
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dotTex, color, vertexColors, transparent: true, opacity, depthWrite: false, alphaTest: 0.05, toneMapped: false, sizeAttenuation: true }));
    p.frustumCulled = false; scene.add(p); return p;
  };
  const gasPts = pointsOf(2600, 0.016, new THREE.Color(COLORS.gas), 0.75);
  const cloudPts = pointsOf(130, 0.02, 0xd7faf6, 0.95);
  const clickPts = pointsOf(42000, 0.0075, 0xffffff, 1, true);
  // lines: trails (particle, twin, batch), the two paths of one fringe, the γ ribbon, ensemble paths
  const lineOf = (n, color, opacity = 1, dashed = false) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); g.setDrawRange(0, 0);
    const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.03, gapSize: 0.03, transparent: true, opacity, toneMapped: false }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity, toneMapped: false });
    const l = new THREE.Line(g, mat); l.frustumCulled = false; l.dashed = dashed; scene.add(l); return l;
  };
  const setLine = (l, pts) => { const a = l.geometry.attributes.position.array, n = Math.min(pts.length, a.length / 3); for (let i = 0; i < n; i++) { a[3 * i] = pts[i][0]; a[3 * i + 1] = pts[i][1]; a[3 * i + 2] = pts[i][2]; } l.geometry.setDrawRange(0, n); l.geometry.attributes.position.needsUpdate = true; if (l.dashed && n > 1) l.computeLineDistances(); l.visible = n > 1; };
  const trail = lineOf(NS + 2, 0xffffff, 0.9), twinLine = lineOf(NS + 2, 0xffffff, 0.5, true), pathA = lineOf(3, new THREE.Color(COLORS.pathA), 0.8), pathB = lineOf(3, new THREE.Color(COLORS.pathB), 0.8);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, toneMapped: false })); bead.renderOrder = 8; bead.visible = false; scene.add(bead);
  { const halo = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthTest: false, depthWrite: false, toneMapped: false })); halo.renderOrder = 7; bead.add(halo); }   // a halo, so the particle is easy to find
  const beadTrail = lineOf(14, 0xffffff, 0.9); beadTrail.renderOrder = 7; beadTrail.material.depthTest = false;
  const stem = lineOf(2, 0xffffff, 0.8), gammaLine = lineOf(64, 0xe3f2f8, 0.9), gammaBase = lineOf(2, 0x3b5d70, 0.8);
  const strikerTracks = Array.from({ length: 4 }, () => lineOf(2, new THREE.Color(COLORS.gas), 0.4, true));
  const batchLines = Array.from({ length: 30 }, () => lineOf(NS + 2, 0xffffff, 0.45)), batchTwins = Array.from({ length: 30 }, () => lineOf(NS + 2, 0xffffff, 0.25, true));
  // ensemble paths (Pilot Wave, the possible positions' whole paths): one LineSegments
  const ensGeo = new THREE.BufferGeometry(); ensGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(130 * 2 * NS * 3), 3)); ensGeo.setDrawRange(0, 0);
  const ensLines = new THREE.LineSegments(ensGeo, new THREE.LineBasicMaterial({ color: 0xbfeee6, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false })); ensLines.frustumCulled = false; scene.add(ensLines);
  // Pilot Wave: the guidance field dx/ds as short segments on the surface (St.arrows, as the 2D stage)
  const arrGeo = new THREE.BufferGeometry(); arrGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * 1600), 3)); arrGeo.setDrawRange(0, 0);
  const arrows = new THREE.LineSegments(arrGeo, new THREE.LineBasicMaterial({ color: 0xe8faff, transparent: true, opacity: 0.85, toneMapped: false, depthTest: false })); arrows.frustumCulled = false; arrows.renderOrder = 6; scene.add(arrows);
  // Many Worlds: screen branches (Born weight per screen bin) as bars out of the plate
  const flashBars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false }), 32); flashBars.count = 0; flashBars.frustumCulled = false; scene.add(flashBars);
  flashBars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(96), 3);
  // text labels
  const label = (text, size = 0.075, color = '#e3f2f8') => {
    const cv = plainCanvas(8, 8), c = cv.getContext('2d'), px = 64; c.font = `600 ${px}px Inter, sans-serif`; const tw = Math.ceil(c.measureText(text).width) + 16;
    cv.width = tw; cv.height = px + 20; c.font = `600 ${px}px Inter, sans-serif`; c.fillStyle = light ? lightCss(color) : color; c.textBaseline = 'middle'; c.fillText(text, 8, cv.height / 2);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, sizeAttenuation: false })); const hS = 0.045; sp.scale.set(hS * cv.width / cv.height, hS, 1); sp.userData.aspect = cv.width / cv.height; sp.renderOrder = 9; sp.userData.label = true; sp.userData.text = text; sp.userData.color = color; scene.add(sp); return sp;   // one size on screen, readable on a projector
  };
  const L1 = label('G1'), L2 = label('G2'), L3 = label('G3 · screen'), LO = label('C₇₀', 0.06), LG = label('γ', 0.042, '#c7dbe5');
  function setLabel(sp, text) {   // new text on a label sprite (the γ value changes only at collisions)
    sp.userData.text = text; const cv = sp.material.map.image, c = cv.getContext('2d'), px = 64; c.font = `600 ${px}px Inter, sans-serif`; cv.width = Math.max(8, Math.ceil(c.measureText(text).width) + 16); cv.height = px + 20;
    c.font = `600 ${px}px Inter, sans-serif`; c.fillStyle = light ? lightCss(sp.userData.color) : sp.userData.color; c.textBaseline = 'middle'; c.fillText(text, 8, cv.height / 2); sp.material.map.dispose(); sp.material.map = new THREE.CanvasTexture(cv); sp.material.map.colorSpace = THREE.SRGBColorSpace; sp.material.needsUpdate = true;
    const h = sp.userData.screenH ?? sp.scale.y; sp.scale.set(h * cv.width / cv.height, h, 1); sp.userData.aspect = cv.width / cv.height;
  }
  LG.visible = false;   // γ is named in the caption under the 3D picture (with its value), never floating off the frame
  L1.position.set(sW(0), SY / 2 + 0.12, BAR_H + 0.08); L2.position.set(sW(0.5), SY / 2 + 0.12, BAR_H + 0.08); L3.position.set(sW(1), SY / 2 + 0.12, PLATE_H + 0.32); LO.position.set(sW(-0.13), 0, 0.26);

  // ---------------------------------------------------------------- wave surfaces (the followed wave and up to 8 kicked branches)
  const mkSurface = (NZ, NX) => {
    const g = new THREE.BufferGeometry(), n = NZ * NX, idx = [];
    for (let i = 0; i < NZ - 1; i++) for (let j = 0; j < NX - 1; j++) { const a = i * NX + j, b = a + 1, c = a + NX, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * n), 4));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * n), 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.55, side: THREE.DoubleSide, depthWrite: true });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = 2; scene.add(m); return { m, g, NZ, NX };
  };
  const surfaces = [mkSurface(84, 200), ...Array.from({ length: 8 }, () => mkSurface(56, 110))];
  const psi = [0, 0];
  // ψ (or the Orthodox reduced density) of one drawn wave at (X, s): returns rho/peak in o[0], and the crest phase cos in o[1], phase angle in o[2]
  function sample(St, wv, X, s, th, o) {
    const S = St.setup, W = wv.W;
    if (s < 0) { const inc = St.incoming; if (!inc) { o[0] = 0; return o; } const dx = X - inc.c; o[0] = Math.exp(-dx * dx / (2 * inc.sig * inc.sig)); o[1] = Math.cos(th); o[2] = -th; return o; }
    psiAt(S, W, X - wv.shift, s, psi); const re = psi[0], im = psi[1], pk = Math.max(1e-30, atS(W.peak, s));
    let rho = (re * re + im * im) / pk;
    const red = wv.red;
    if (red && s >= wv.redFrom) {
      const u = s * (red.frames.length - 1), f = Math.min(red.frames.length - 2, Math.floor(u)), b = u - f;
      if (red.frames[f] && red.frames[f + 1]) {
        const rp = red.peakAt(f) * (1 - b) + red.peakAt(f + 1) * b, t = (X - wv.shift - red.grid.x[0]) / red.grid.dx, i = Math.floor(t), a = t - i;
        rho = i < 0 || i >= red.grid.N - 1 ? 0 : ((1 - b) * ((1 - a) * red.frames[f][i] + a * red.frames[f][i + 1]) + b * ((1 - a) * red.frames[f + 1][i] + a * red.frames[f + 1][i + 1])) / rp;
      }
    }
    const amp = Math.hypot(re, im) || 1e-30; o[0] = rho; o[1] = (re * Math.cos(th) + im * Math.sin(th)) / amp; o[2] = Math.atan2(im, re) - th; return o;
  }
  const smp = [0, 0, 0];
  function fillSurface(surf, St, wv, s0, s1, lift, colorMode) {
    const { g, NZ, NX } = surf, P = g.attributes.position.array, C = g.attributes.color.array, sig = PACKET_SIGMA, Wf = St.ts ? 1 : 1;
    const kS = St.ts.kPx * St.wfPx, zc = St.sc * St.wfPx, crest = St.crests ? wv.crest : 0, sat = wv.sat ?? 1, col = St.collapse;
    let any = false;
    for (let i = 0; i < NZ; i++) {
      const s = s0 + (s1 - s0) * i / (NZ - 1), env = Math.exp(-((s - St.sc) ** 2) / (2 * sig * sig)) * (wv.from !== undefined && s < wv.from ? 0 : 1), th = kS * s - St.ts.kPx * zc / 2;
      const x = sW(Math.min(1, s));
      for (let j = 0; j < NX; j++) {
        const X = w * (1 - 2 * j / (NX - 1)), k = i * NX + j;
        let rho = 0, cphi = 1, ph = 0;
        if (env > 0.01 && s <= 1) { sample(St, wv, X, s, th, smp); rho = smp[0]; cphi = smp[1]; ph = smp[2]; }
        let a = Math.sqrt(Math.max(0, rho)) * env;
        if (col) { const sc = Math.max(0.03, (1 - col.K) * w * 0.9), d = (X - col.hit) / sc; a *= Math.exp(-0.5 * d * d) * (1 + 2.5 * col.K); }
        a = Math.min(1.6, a);
        P[3 * k] = x; P[3 * k + 1] = yW(X); P[3 * k + 2] = lift + HZ * a * (wv.hScale ?? 1) + 0.003;
        let r, gg, b;
        if (colorMode === 'interference' && wv.inc && s >= 0.5) {   // |ψ|² − Σₙ|ψₙ|² over the plane's peak: white constructive, violet destructive
          const u = Math.max(NS / 2, Math.min(NS, s * NS)), f = Math.min(NS - 1, Math.floor(u)), bb = u - f, S0 = St.setup, t = (X - wv.shift - S0.x[0]) / S0.dx, ii = Math.floor(t), aa = t - ii;
          const inc = ii < 0 || ii >= S0.N - 1 || !wv.inc[f] || !wv.inc[f + 1] ? 0 : (1 - bb) * ((1 - aa) * wv.inc[f][ii] + aa * wv.inc[f][ii + 1]) + bb * ((1 - aa) * wv.inc[f + 1][ii] + aa * wv.inc[f + 1][ii + 1]);
          psiAt(S0, wv.W, X - wv.shift, s, psi); const pk = Math.max(1e-30, atS(wv.W.peak, s)), T = Math.max(-1, Math.min(1, ((psi[0] ** 2 + psi[1] ** 2) - inc) / pk * 1.4)), kk = Math.abs(T) ** 0.6, C = T > 0 ? [242, 255, 249] : [122, 60, 255];
          r = lin(11 + (C[0] - 11) * kk); gg = lin(29 + (C[1] - 29) * kk); b = lin(41 + (C[2] - 41) * kk);
        } else if (colorMode === 'phase') { const cc = cyclicColor(ph, sat), v = Math.min(1, 0.25 + 0.95 * Math.min(1, a)); r = lin(cc[0] * 255 * v); gg = lin(cc[1] * 255 * v); b = lin(cc[2] * 255 * v); }
        else {
          let I = Math.min(1, Math.max(0, rho) ** 0.6) * env; I *= 1 - crest * 0.62 * (0.5 - 0.5 * cphi);
          const li = Math.round(Math.min(1, 0.12 + I * 1.1) * 255) * 4; let R = LUT[li], G = LUT[li + 1], B = LUT[li + 2];
          if (sat < 1) { const Lm = 0.3 * R + 0.59 * G + 0.11 * B, dim = 0.62 + 0.38 * sat; R = (Lm + (R - Lm) * sat) * dim; G = (Lm + (G - Lm) * sat + 4 * (1 - sat)) * dim; B = (Lm + (B - Lm) * sat + 10 * (1 - sat)) * dim; }
          r = lin(R); gg = lin(G); b = lin(B);
        }
        const al = Math.min(1, 2.6 * a) * wv.alpha; if (al > 0.02) any = true;
        C[4 * k] = r; C[4 * k + 1] = gg; C[4 * k + 2] = b; C[4 * k + 3] = al;
      }
    }
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.computeVertexNormals(); surf.m.visible = any;
  }

  // ---------------------------------------------------------------- camera: named shots and the director
  let shot = reducedMotion ? 'wide' : 'auto', free = false, aspect = 16 / 9, lastT = null, haveCam = false;
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantTgt = new THREE.Vector3();
  controls.addEventListener('start', () => { if (!free) { free = true; onFree?.(); } });
  let onFree = null, director = 'wide';
  function shotFor(name, St) {
    const s = Math.max(-0.05, Math.min(1, St?.sc ?? 0.5)), X = St?.focusX ?? 0, P = new THREE.Vector3(sW(s), yW(X), 0.12);
    const back = Math.max(1, (1.55 / aspect) ** 0.9);
    switch (name) {
      case 'side': return [new THREE.Vector3(0.2, -3.0 * back, 0.75), new THREE.Vector3(0.2, 0, 0.3)];
      case 'top': return [new THREE.Vector3(0.12, -0.001, 4.2 * back), new THREE.Vector3(0.12, 0, 0)];
      case 'follow': return [P.clone().add(new THREE.Vector3(-0.95, -1.25 * back, 0.72)), P.clone().add(new THREE.Vector3(0.4, 0, 0.06))];
      case 'g2': return [new THREE.Vector3(sW(0.5) - 0.6, yW(X) * 0.5 - 1.45 * back, 1.0), new THREE.Vector3(sW(0.5) + 0.4, yW(X) * 0.5, 0.06)];   // G2 and the fan behind it, the grating's label in frame
      case 'screen': return [new THREE.Vector3(sW(0.58), -1.55 * back, 1.05), new THREE.Vector3(sW(1) - 0.1, 0, 0.4)];
      default: return [new THREE.Vector3(-0.35, -3.2 * back, 2.0), new THREE.Vector3(0.2, 0, 0.18)];
    }
  }
  function directorShot(St) {   // the cinematic auto-camera: where the story is
    if (!St?.mol) return 'wide';
    const s = St.sc, near = St.mol.collisions.some(c => Math.abs(s - c.s) < 0.07);
    if (St.phase === 'landed') return St.fade > 0.35 ? 'screen' : 'wide';
    if (s < 0.03) return 'wide';
    if (near) return 'follow';
    if (s > 0.4 && s < 0.6) return 'g2';
    if (s > 0.86) return 'screen';
    return 'follow';
  }
  let stepped = false;   // render mode: the camera advances with the simulation steps (camStep), so a frame's camera depends only on its index
  function updateCamera(St, t, dtStep = null) {
    const dt = dtStep ?? (lastT === null ? 1 : Math.max(0, Math.min(0.25, t - lastT))); if (dtStep === null) lastT = t;
    if (free) return;
    const name = shot === 'auto' ? (director = directorShot(St)) : shot, [p, q] = shotFor(name, St);
    wantPos.copy(p); wantTgt.copy(q);
    const k = !haveCam || reducedMotion ? 1 : 1 - Math.exp(-dt * (shot === 'auto' ? 1.6 : 4));
    camPos.lerp(wantPos, k); camTgt.lerp(wantTgt, k); haveCam = true;
    camera.position.copy(camPos); controls.target.copy(camTgt);
  }

  // ---------------------------------------------------------------- per-frame state
  let barKey = '', clickKey = '';
  function setBars(S) {
    const k = `${S.d}/${S.slit}/${S.g2}/${w}`; if (k === barKey) return; barKey = k;
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(); let n = 0;
    for (const [s, open] of [[0, S.slit], [0.5, S.g2]]) for (let j = Math.floor(-w / S.d) - 1; j <= Math.ceil(w / S.d) + 1; j++) {
      const a = Math.max(-w, j * S.d + open / 2), b = Math.min(w, (j + 1) * S.d - open / 2); if (b <= a || n >= 200) continue;
      pos.set(sW(s), yW((a + b) / 2), BAR_H / 2); sc.set(1, (b - a) / w * SY / 2, 1); M.compose(pos, q, sc); bars.setMatrixAt(n++, M);
    }
    bars.count = n; bars.instanceMatrix.needsUpdate = true;
  }
  function setClicks(o) {   // the screen: earlier molecules dim, this run's clicks white; the height on the plate is drawn at random
    const pf = o.prefill, hits = o.hits, k = `${pf?.key ?? ''}/${pf?.count ?? 0}/${hits.length}/${w}`; if (k === clickKey) return; clickKey = k;
    const P = clickPts.geometry.attributes.position.array, C = clickPts.geometry.attributes.color.array, cap = P.length / 3, x = sW(1) - 0.002; let n = 0;
    const put = (X, id, v) => { if (n >= cap || !(Math.abs(X) < w)) return; P[3 * n] = x; P[3 * n + 1] = yW(X); P[3 * n + 2] = 0.03 + (PLATE_H - 0.06) * hash(id, 7); C[3 * n] = v * 0.86; C[3 * n + 1] = v; C[3 * n + 2] = v * 0.97; n++; };
    if (pf?.hit) { const m = Math.min(pf.count, 24000); for (let i = 0; i < m; i++) if (pf.alive[i]) put(pf.hit[i], 1e6 + i, 0.32); }
    for (const h of hits) put(h.X, h.id, 1);
    const cnt = new Float32Array(HB); for (let i = 0; i < n; i++) { const b = Math.floor((P[3 * i + 1] / (SY / 2) + 1) / 2 * HB); if (b >= 0 && b < HB) cnt[b]++; }
    const mx = Math.max(1, ...cnt), M = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), Hh = 0.14;
    for (let b = 0; b < HB; b++) { const h = Math.max(0.002, Hh * cnt[b] / mx); pos.set(sW(1) + 0.012, -SY / 2 + SY * (b + 0.5) / HB, PLATE_H + h / 2); sc.set(0.02, SY / HB * 0.86, h); M.compose(pos, q, sc); histBars.setMatrixAt(b, M); }
    histBars.count = n ? HB : 0; histBars.instanceMatrix.needsUpdate = true;
    clickPts.geometry.setDrawRange(0, n); clickPts.geometry.attributes.position.needsUpdate = true; clickPts.geometry.attributes.color.needsUpdate = true;
    // the plate's glow: the clicks' density in 128 bins, smoothed (σ = 1.2 bins), in the teal map
    const NB = 128, den = new Float32Array(NB), sm = new Float32Array(NB);
    for (let i = 0; i < n; i++) { const b = Math.floor((P[3 * i + 1] / (SY / 2) + 1) / 2 * NB); if (b >= 0 && b < NB) den[b] += C[3 * i + 1] > 0.5 ? 1 : 0.6; }
    for (let b = 0; b < NB; b++) { let a = 0, ws = 0; for (let j = -4; j <= 4; j++) { const q = b + j; if (q < 0 || q >= NB) continue; const wt = Math.exp(-(j * j) / (2 * 1.44)); a += wt * den[q]; ws += wt; } sm[b] = a / ws; }
    const mxs = Math.max(1e-9, ...sm), Wg = glowCv.width; glowCtx.clearRect(0, 0, Wg, glowCv.height);
    for (let px = 0; px < Wg; px++) { const v = n ? Math.pow(sm[Math.min(NB - 1, Math.floor((1 - (px + 0.5) / Wg) * NB))] / mxs, 0.9) : 0; const q = v * v; glowCtx.fillStyle = `rgb(${Math.round(4 + 70 * q)},${Math.round(14 + 150 * q)},${Math.round(20 + 135 * q)})`; glowCtx.fillRect(px, 0, 1, glowCv.height); }
    plateTex.needsUpdate = true;
  }
  function drawWake(St) {   // the floor: the backdrop of many molecules (dim), and this molecule's |ψ|² behind its packet
    const c = wakeCtx, Wc = wakeCv.width, Hc = wakeCv.height; c.clearRect(0, 0, Wc, Hc); c.imageSmoothingEnabled = true;
    if (St.backdrop) { c.globalAlpha = St.backdropAlpha ?? 0.25; c.drawImage(St.backdrop, 0, 0, Wc, Hc); }
    if (St.carpetImg) { c.globalAlpha = St.carpetAlpha; c.drawImage(St.carpetImg, 0, 0, Wc, Hc); }
    (St.pastWakes ?? []).slice(0, 2).forEach((pw, i) => { c.globalAlpha = [0.2, 0.09][i] * (i === 0 && St.phase === 'landed' ? 1 - St.fade : 1);   // the last two molecules' waves, faint
      for (const seg of pw.segs ?? [{ img: pw.img, s0: 0, s1: 1 }]) { if (!seg.img || seg.s1 <= seg.s0) continue; const P = seg.img.width; c.drawImage(seg.img, seg.s0 * (P - 1), 0, (seg.s1 - seg.s0) * (P - 1), seg.img.height, seg.s0 * Wc, 0, (seg.s1 - seg.s0) * Wc, Hc); } });
    const m = St.mol; if (!m || St.phase === 'none') { c.globalAlpha = 1; wakeTex.needsUpdate = true; return; }
    const front = Math.min(1, St.sc - 0.6 * PACKET_SIGMA), N = 56;   // fine steps: the fade has no visible seams
    if (front > 0) for (const seg of St.wakeSegments || [{ img: St.wake, s0: 0, s1: 1 }]) {
      const P = seg.img.width;
      for (let j = 0; j < N; j++) { const s0 = Math.max(seg.s0, front * j / N), s1 = Math.min(seg.s1, front * (j + 1) / N); if (s1 <= s0) continue;
        c.globalAlpha = (0.12 + 0.55 * ((j + 0.5) / N) ** 2) * St.fade; c.drawImage(seg.img, s0 * (P - 1), 0, Math.max(0.01, (s1 - s0) * (P - 1)), seg.img.height, s0 * Wc, 0, (s1 - s0) * Wc + 0.5, Hc); }
    }
    for (const sw of St.sibWakes || []) { if (front <= sw.s) continue; const P = sw.img.width; c.globalAlpha = 0.12 * St.fade; c.drawImage(sw.img, sw.s * (P - 1), 0, (front - sw.s) * (P - 1), sw.img.height, sw.s * Wc, 0, (front - sw.s) * Wc, Hc); }
    if (St.ensemble) {   // Pilot Wave: the whole paths of the possible positions, on the floor (fine lines)
      c.globalAlpha = 0.5 * St.fade; c.strokeStyle = 'rgba(205,245,238,0.55)'; c.lineWidth = 1;
      for (const [j, X] of St.ensemble.paths.entries()) { c.beginPath(); const n = Math.round(Math.min(1, St.sc) * NS) * 0 + (St.ensemble.alive[j] ? Math.round(Math.min(1, St.sc) * NS) : Math.min(NS / 2, Math.round(Math.min(1, St.sc) * NS))); for (let f = 0; f <= n; f++) { const xx = f / NS * Wc, yy = (1 - (X[f] + St.ensemble.shift + w) / (2 * w)) * Hc; if (f) c.lineTo(xx, yy); else c.moveTo(xx, yy); } c.stroke(); }
    }
    c.globalAlpha = 1; wakeTex.needsUpdate = true;
  }
  const surfaceZ = (St, s, X) => { const wv = St.waves?.[0]; if (!wv || s > 1) return 0.01; const th = 0; sample(St, wv, X, Math.max(0, s), th, smp); const env = Math.exp(-((s - St.sc) ** 2) / (2 * PACKET_SIGMA ** 2)); return HZ * Math.min(1.6, Math.sqrt(Math.max(0, smp[0])) * env) + 0.012; };

  function update(St) {
    w = St.w; view = St.view; setBars(St.setup); if (!stepped) updateCamera(St, St.t ?? 0); else { camera.position.copy(camPos); controls.target.copy(camTgt); }
    drawWake(St);
    // the wave surfaces
    const lo = St.sc - 3.3 * PACKET_SIGMA, hi = Math.min(1, St.sc + 3.3 * PACKET_SIGMA), showWave = St.mol && St.phase !== 'none' && (St.phase !== 'landed' || St.fade > 0) && hi > lo;
    const waves = showWave ? St.waves || [] : [];
    surfaces.forEach((sf, i) => {
      const wv = waves[i]; if (!wv) { sf.m.visible = false; return; }
      const lift = view === 'mw' && i > 0 ? LAYER * (wv.layer ?? i) * smooth((St.sc - wv.from) / 0.05) : 0;
      if (i > 0 && (wv.fadeK ?? 1) <= 0.01) { sf.m.visible = false; return; }
      fillSurface(sf, St, i === 0 ? { ...wv, alpha: wv.alpha * (St.phase === 'landed' ? St.fade : 1) } : { ...wv, alpha: Math.min(0.7, wv.alpha * 1.8) * (wv.fadeK ?? 1) }, Math.max(lo, St.incoming ? lo : 0), hi, lift, St.colorMode);
    });
    // gas particles (illustrative heights)
    const gp = gasPts.geometry.attributes.position.array, G = St.gasOn ? St.gas : null, ng = G ? Math.min(G.n, gp.length / 3) : 0;
    for (let i = 0; i < ng; i++) { gp[3 * i] = sW(G.x[i]); gp[3 * i + 1] = SY / 2 - SY * G.y[i]; gp[3 * i + 2] = 0.04 + 0.62 * hash(i, 3); }
    gasPts.geometry.setDrawRange(0, ng); gasPts.geometry.attributes.position.needsUpdate = true;
    // collisions: the striking atom, the two record packets, the two paths of one fringe, marks of passed collisions
    striker.reset(); recA.reset(); recB.reset(); marks.reset(); strikerTracks.forEach(l => { l.visible = false; }); pathA.visible = pathB.visible = false;
    const m = St.mol;
    if (m) m.collisions.forEach((col, j) => {
      const age = St.sc - col.s, X = St.colX[j], dir = St.atomDir[j], p0 = new THREE.Vector3(sW(col.s), yW(X), surfaceZ(St, col.s, X));
      const d3 = new THREE.Vector3(dir[0], dir[1], -0.55).normalize(), sp = St.atomSpeed * SX * 0.5;
      if (col.s <= St.sc && Math.abs(X) < w) { const mk = marks.take(); if (mk) { mk.visible = true; mk.position.set(p0.x, p0.y, 0.01); } }
      if (age < -0.12 || age > 0.16) return;
      const tr = strikerTracks[j % 4]; setLine(tr, [p0.clone().addScaledVector(d3, -sp * 0.06).toArray(), p0.clone().addScaledVector(d3, sp * 0.06).toArray()]);
      const at = p0.clone().addScaledVector(d3, sp * age);
      if (age < 0) { const a = striker.take(); if (a) { a.visible = true; a.position.copy(at); a.material.opacity = 1; } }
      else {
        const fade = Math.max(0, 1 - age / 0.16), r = 0.05, sep = Math.min(4.2 * r, r * Math.sqrt(Math.max(0, 8 * 0.35 * Math.log(1 / Math.max(col.eta, 1e-9))))), nrm = new THREE.Vector3(-d3.y, d3.x, 0).normalize();
        const a = recA.take(), b = recB.take();
        if (a) { a.visible = true; a.position.copy(at).addScaledVector(nrm, sep / 2); a.material.opacity = 0.9 * fade; }
        if (b) { b.visible = true; b.position.copy(at).addScaledVector(nrm, -sep / 2); b.material.opacity = 0.9 * fade; }
      }
      const show = Math.max(0, 1 - Math.abs(age) / 0.12);
      if (show > 0) { const pts = sg => [0, 0.5, 1].map(s => [sW(s), yW(X + sg * m.xi / 2 * gPath(s)), 0.012]); setLine(pathA, pts(1)); setLine(pathB, pts(-1)); pathA.material.opacity = pathB.material.opacity = 0.85 * show; }
    });
    striker.end(); recA.end(); recB.end(); marks.end();
    // the γ ribbon along the near edge: path coherence after the collisions passed (height), amber ticks at the collisions
    const yR = -SY / 2 - 0.1;
    setLine(gammaBase, [[sW(0), yR, 0.002], [sW(1), yR, 0.002]]);
    if (m && St.sc > 0) { const pts = [[sW(0), yR, 0.002 + 0.14]]; let gm = 1; for (const c of m.collisions) { if (c.s > St.sc) break; pts.push([sW(c.s), yR, 0.002 + 0.14 * gm]); gm = c.gamma; pts.push([sW(c.s), yR, 0.002 + 0.14 * gm]); } pts.push([sW(Math.min(1, St.sc)), yR, 0.002 + 0.14 * gm]); setLine(gammaLine, pts); }
    else gammaLine.visible = false;
    { const gNow = m && St.sc > 0 ? m.collisions.filter(c => c.s <= St.sc).reduce((a, c) => c.gamma, 1) : null, sup = k => String(k).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]), txt = gNow === null ? '' : `path coherence γ = ${gNow >= 0.01 ? gNow.toFixed(2) : gNow > 0 ? '10' + sup(Math.round(Math.log10(gNow))) : '0'}`;
      LG.userData.gamma = gNow; LG.visible = false; if (false) if (txt) { LG.position.set(sW(Math.min(1, St.sc)), yR, 0.03 + 0.14 * gNow); LG.center.set(1, -0.25); } }   // on the ribbon it names, ending where the ribbon ends (inside the frame)
    // Pilot Wave
    const pilot = view === 'pilot' && m && St.sc > -0.2;
    particle.visible = twinRing.visible = false; trail.visible = twinLine.visible = false; stem.visible = false; bead.visible = false; beadTrail.visible = false; cloudPts.geometry.setDrawRange(0, 0);
    if (pilot) {
      const sc = Math.min(1, St.sc), e = St.e, trackX = f => (!m.track.alive && f / NS >= 0.5 ? m.track.Xg : m.track.X[f]) + e.shift;
      if (St.sc > 0) {
        const n = Math.round(sc * NS), pts = []; for (let f = 0; f <= n; f++) pts.push([sW(f / NS), yW(trackX(f)), 0.008]);
        const Xn = (!m.track.alive && sc >= 0.5 ? m.track.Xg : atS(m.track.X, sc)) + e.shift; pts.push([sW(sc), yW(Xn), 0.008]); setLine(trail, pts);
        const zb = St.phase === 'landed' ? 0.03 : surfaceZ(St, sc, Xn) + 0.025;   // the particle has a place (s, x), no height: a bead on a pin from that place, held just above the wave so it is never hidden
        particle.visible = true; particle.position.set(sW(sc), yW(Xn), zb); bead.visible = true; bead.position.copy(particle.position);
        setLine(stem, St.phase === 'landed' ? [] : [[sW(sc), yW(Xn), 0.004], [sW(sc), yW(Xn), zb]]);
        { const tp = []; for (let f = Math.max(0, n - 10); f <= n; f++) { const xx = trackX(f); tp.push([sW(f / NS), yW(xx), (f === n ? zb : surfaceZ(St, f / NS, xx) + 0.025)]); } tp.push([sW(sc), yW(Xn), zb]); setLine(beadTrail, St.phase === 'landed' ? [] : tp); }
        if (St.twinOn && m.collisions.length && sc > m.collisions[0].s) {
          const tX = f => (!m.twin.alive && f / NS >= 0.5 ? m.twin.Xg : m.twin.X[f]) + e.shift, tp = []; for (let f = 0; f <= n; f++) tp.push([sW(f / NS), yW(tX(f)), 0.006]); setLine(twinLine, tp);
          const Xt = (!m.twin.alive && sc >= 0.5 ? m.twin.Xg : atS(m.twin.X, sc)) + e.shift; twinRing.visible = true; twinRing.position.set(sW(sc), yW(Xt), 0.03);
        }
      }
      if (St.cloudOn && St.phase !== 'landed') {
        const cl = m.cloud, a = cloudPts.geometry.attributes.position.array; let k = 0;
        for (let j = 0; j < cl.n; j++) { const s = St.sc + cl.dz[j] * PACKET_SIGMA; if (s < 0) continue; const sj = Math.min(1, s), X = atS(cl.X[j], sj) + e.shift; if (Math.abs(X) > w || (!cl.alive[j] && sj >= 0.5)) continue;
          a[3 * k] = sW(sj); a[3 * k + 1] = yW(X); a[3 * k + 2] = 0.02; k++; }
        cloudPts.geometry.setDrawRange(0, k); cloudPts.geometry.attributes.position.needsUpdate = true;
      }
    }
    // velocity arrows
    { const a = arrGeo.attributes.position.array; let k = 0;
      if (pilot && St.arrows) for (const col of St.arrows) for (const [X, u] of col.pts) { if (k >= a.length / 6) break; const x0 = sW(col.s), y0 = yW(X), dy = Math.max(-0.09, Math.min(0.09, u * 0.05 * (St.arrowGain ?? 1) / w * SY / 2)), z = surfaceZ(St, col.s, X) + 0.01;   // sideways drift beyond the straight ray, ×gain as in 2D
        if (Math.abs(dy) < 0.004) continue; a[6 * k] = x0; a[6 * k + 1] = y0; a[6 * k + 2] = z; a[6 * k + 3] = x0; a[6 * k + 4] = y0 + dy; a[6 * k + 5] = z; k++; }
      arrGeo.setDrawRange(0, 2 * k); arrGeo.attributes.position.needsUpdate = true; }
    // a batch of molecules (Pilot Wave): each one's path and its vacuum twin
    batchGlows.reset(); batchRings.reset();
    batchLines.forEach((l, i) => { const p = St.batch?.[i]; if (!p) { l.visible = false; batchTwins[i].visible = false; return; }
      setLine(l, p.trail.map(([s, X]) => [sW(s), yW(X), 0.006])); l.material.color.copy(ink(p.struck ? COLORS.gas : '#ffffff')); l.material.opacity = p.stopped ? 0.18 : 0.45;
      const [s, X] = p.trail.at(-1); if (!p.stopped) { const g = batchGlows.take(); if (g) { g.visible = true; g.position.set(sW(s), yW(X), 0.03); g.material.color.copy(ink(p.struck ? COLORS.gas : '#ffffff')); } }
      if (p.twin) { setLine(batchTwins[i], p.twin.map(([s2, X2]) => [sW(s2), yW(X2), 0.005])); const t = p.twin.at(-1), r = batchRings.take(); if (r) { r.visible = true; r.position.set(sW(t[0]), yW(t[1]), 0.02); } } else batchTwins[i].visible = false; });
    batchGlows.end(); batchRings.end();
    // the screen: clicks; the newest flashes; Orthodox collapse; Many Worlds screen branches
    setClicks(St); hitGlow.visible = false; collapseGlow.visible = false;
    if (St.flash) { hitGlow.visible = true; hitGlow.position.set(sW(1) - 0.02, yW(St.flash.X), 0.03 + (PLATE_H - 0.06) * hash(St.flash.id, 7)); hitGlow.material.opacity = St.flash.k; hitGlow.scale.setScalar(0.08 + 0.12 * St.flash.k); }
    if (St.collapse) { collapseGlow.visible = true; collapseGlow.position.set(sW(1) - 0.03, yW(St.collapse.hit), 0.06 + 0.1 * St.collapse.K); collapseGlow.scale.setScalar(0.12 + 0.3 * smooth(St.collapse.K)); collapseGlow.material.opacity = 1 - 0.4 * St.collapse.K; }
    flashBars.count = 0;
    if (St.branchFlash) {
      const F = St.branchFlash, K = F.p.length, top = Math.max(...F.p) || 1, fade = Math.min(1, F.left / 0.8), M = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), cc = new THREE.Color();
      for (let b = 0; b < K; b++) { const X0 = -w + 2 * w * (b + 0.5) / K, len = 0.02 + 0.32 * F.p[b] / top; pos.set(sW(1) - len / 2 - 0.01, yW(X0), 0.02); sc.set(len, SY / K * 0.8, 0.02 + 0.0 * fade); M.compose(pos, q, sc); flashBars.setMatrixAt(b, M);
        const col = b === F.hit ? '#ffffff' : '#8fe0d0', f = fade * (b === F.hit ? 1 : 0.25 + 0.5 * F.p[b] / top);   // weak branches fade into the floor
        if (light) cc.copy(floor.material.color).lerp(ink(col), f); else cc.set(col).multiplyScalar(f); flashBars.setColorAt(b, cc); }
      flashBars.count = K; flashBars.instanceMatrix.needsUpdate = true; flashBars.instanceColor.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- theme
  // Light theme: a light background, floor and grid, and dark ink for what is drawn over the floor (the particle, trails, paths,
  // gas, arrows, labels). The wave's colour map, the screen plate with its glow and clicks, and the gratings keep their colours.
  const onPlate = new Set([clickPts, hitGlow, collapseGlow, plateEdge]);
  const inks = [];
  scene.traverse(o => { if ((o.isSprite && !o.userData.label) || (o.isPoints && !onPlate.has(o)) || (o.isLine && o !== grid && !onPlate.has(o)) || o === bead || o.parent === bead)
    inks.push({ mat: o.material, dark: o.material.color.clone(), blending: o.material.blending }); });
  const inkMemo = new Map();
  function ink(c) {   // a colour of the dark theme as drawn in the current theme
    const key = `${light}|${c}`; let out = inkMemo.get(key); if (out) return out;
    out = new THREE.Color(c);
    if (light) { const h = out.getHex(), [r, g, b] = lightRGB(h >> 16 & 255, h >> 8 & 255, h & 255); out = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); }
    inkMemo.set(key, out); return out;
  }
  const BG_LIGHT = (([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace))(lightRGB(...hexToRgb(COLORS.bg).map(v => Math.round(v * 255))));
  function setTheme(on) {
    on = !!on; if (on === light) return; light = on;
    const bg = light ? BG_LIGHT : new THREE.Color(COLORS.bg);
    scene.background = bg; scene.fog.color.copy(bg);
    floor.material.color.set(light ? 0xdde6eb : 0x0a1824); hemi.groundColor.set(light ? 0x8d9ca6 : 0x0a1620);
    scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = light ? mkGrid(0x9fb2bd, 0xbfcdd5) : mkGrid(0x16303f, 0x10222e);
    for (const k of inks) {
      k.mat.color.copy(light ? ink(`#${k.dark.getHexString()}`) : k.dark);
      k.mat.blending = light ? THREE.NormalBlending : k.blending; k.mat.needsUpdate = true;
    }
    for (const L of [L1, L2, L3, LO, LG]) setLabel(L, L.userData.text);
  }

  return {
    canvas: renderer.domElement, SHOTS, setTheme,
    setShot(name, { snap = false } = {}) { shot = SHOTS[name] ? name : 'auto'; free = false; if (snap) { haveCam = false; lastT = null; } },
    shot: () => (free ? 'free' : shot), directorShot: () => director,
    onFree(fn) { onFree = fn; },
    update,
    camStep(cs, dt) { stepped = true; w = cs.w; updateCamera(cs, 0, dt); },
    render(wd, ht, dpr) {
      const W = Math.round(wd * dpr), H = Math.round(ht * dpr);
      if (renderer.domElement.width !== W || renderer.domElement.height !== H) { renderer.setPixelRatio(dpr); renderer.setSize(wd, ht, false); camera.aspect = aspect = wd / ht; camera.updateProjectionMatrix(); haveCam = false; }
      controls.update();
      camera.updateMatrixWorld();   // this frame's camera, not the last drawn one (render mode must not depend on the frame drawn before)
      for (const L of [L1, L2, L3, LO]) {   // a label whose box would leave the picture, or sit under the buttons at its top and bottom, is not drawn
        L.visible = true; const v = L.position.clone().project(camera), px = (v.x + 1) / 2 * wd, py = (1 - v.y) / 2 * ht, hw = 0.045 * ht * L.userData.aspect / 2 + 8, hh = 0.045 * ht / 2 + 4;
        if (v.z > 1 || px - hw < 4 || px + hw > wd - 4 || py - hh < 30 || py + hh > ht - 34) L.visible = false;
      }
      if (free) { const xmax = sW(1) - 0.08; if (camera.position.x > xmax) camera.position.x = xmax; if (camera.position.z < 0.1) camera.position.z = 0.1; }   // never behind the plate, never under the floor
      renderer.render(scene, camera);
    },
    show(on) { renderer.domElement.hidden = !on; },
    gamma: () => LG.userData.gamma ?? null,
    info: () => ({ hist: histBars.count, shot: free ? 'free' : shot, director, surfaces: surfaces.filter(s => s.m.visible).length, clicks: clickPts.geometry.drawRange.count, gas: gasPts.geometry.drawRange.count, particle: particle.visible, layers: surfaces.slice(1).filter(s => s.m.visible).length }),
    dispose() { renderer.dispose(); renderer.domElement.remove(); },
  };
}
