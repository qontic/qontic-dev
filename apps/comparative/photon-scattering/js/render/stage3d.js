// The 3D stage: the same carpet as the 2D stage (model.buildCarpet, from engine.js), drawn as a field over the plane of
// the interferometer: one sheet with a grid on it, raised and lit where the atom's wave is. Height and brightness are the
// probability density under the moving envelope, with the crests riding on it. The picture is rendered in linear light
// and finished by a glow pass (this file, class Glow). Three.js is kept with the app (js/vendor/three).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pathAt, flightX, GROUPS, binOf, envelopeAt, waveletRadii, WAVELET } from '../model.js?v=0.14.1';
import { branchColors, groupColor } from './palette.js?v=0.14.1';
import { CREST } from './stage2d.js?v=0.14.1';

const A = 12;                       // length of the stage along the beam, scene units
const TAU = 2 * Math.PI;
const GZ = new Float32Array(512); { let s = 12345; const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296); for (let i = 0; i < 512; i++) { let z; do { z = Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r()); } while (Math.abs(z) > 1.6); GZ[i] = z; } GZ[0] = 0; }
const col3 = (c) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);     // a screen colour, for three's materials
const raw3 = (c) => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255);                                    // a screen colour, for this file's shaders

// value of the wave at a point of the stage, shared by the vertex and the fragment shader
// x: brightness (density under the envelope, with crests); y: height of the sheet (crests at a third of their size)
const FIELD = /* glsl */`
uniform sampler2D tField; uniform vec2 uCrest; uniform float uShift[7]; uniform float uNS, uZc, uSig, uMode, uGuide, uFloor, uPow, uCr, uRef, uGain, uPulse, uFront, uFrontW;
float gT, gE;       // crest share (0 trough, 1 crest) and envelope at the last point asked for
float envAt(float x, out float wk) {
  if (uMode > 1.5) { float e = 1.0 / (1.0 + exp(clamp((x - uFront) / uFrontW, -30.0, 30.0))); wk = 1.0 - e; return e; }              // a steady beam behind its leading edge: only the crests move
  if (uMode > 0.5) { float dz = x - uZc, e = exp(-dz * dz / (2.0 * uSig * uSig)); wk = x < uZc ? 1.0 : e; return e; }
  wk = 1.0; return 0.0;
}
vec2 valAt(vec2 uv) {
  float wk, e = envAt(uv.x, wk); vec3 t = vec3(0.0);
  for (int s = 0; s < 7; s++) if (float(s) < uNS) t += texture2D(tField, vec2(uv.x, uv.y + uShift[s])).rgb;
  t /= uNS;
  // cosine of the phase -> a narrow bright wavefront on a dim beam (the same curve as the 2D stage)
  float k = uGain / uRef * 0.62, cn = clamp((t.g * uCrest.x + t.b * uCrest.y) / max(t.r, 1e-12), -1.0, 1.0);
  float tc = pow(0.5 + 0.5 * cn, uPow), F = mix(0.62, uFloor + (1.0 - uFloor) * tc, uCr); gT = tc; gE = e * uCr;
  return vec2(max(0.0, (e * F + wk * uGuide) * t.r * k), min(3.0, max(0.0, (e * mix(0.62, F, 0.45) + wk * uGuide) * t.r * k)));
}`;
const WAVE_VERT = /* glsl */`
uniform float uHeight, uA, uB;
varying vec2 vUv; varying vec3 vWorld;
${FIELD}
void main() {
  vUv = vec2(position.x / uA + 0.5, position.z / uB + 0.5);
  vec3 p = position; p.y = uHeight * valAt(vUv).y;
  vWorld = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const WAVE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tCol; uniform vec2 uTexel; uniform float uHeight, uA, uB, uUseCol, uLight, uGrid;
uniform vec3 uWave, uCam, uSheet, uGridCol, uCrestCol, uTrough;
varying vec2 vUv; varying vec3 vWorld;
${FIELD}
void main() {
  float v = valAt(vUv).x, a = 1.0 - exp(-2.4 * v), tC = gT, eC = gE;
  float hx = (valAt(vUv + vec2(uTexel.x, 0.0)).y - valAt(vUv - vec2(uTexel.x, 0.0)).y) * uHeight / (2.0 * uTexel.x * uA);
  float hz = (valAt(vUv + vec2(0.0, uTexel.y)).y - valAt(vUv - vec2(0.0, uTexel.y)).y) * uHeight / (2.0 * uTexel.y * uB);
  vec3 n = normalize(vec3(-hx, 1.0, -hz)), view = normalize(uCam - vWorld), key = normalize(vec3(-0.45, 0.75, 0.5));
  float diff = max(dot(n, key), 0.0), spec = pow(max(dot(n, normalize(key + view)), 0.0), 60.0), fres = pow(1.0 - max(dot(n, view), 0.0), 3.0);
  vec4 c = texture2D(tCol, vec2(vUv.x, vUv.y + uShift[0])); float isCol = uUseCol * step(0.5, c.a);
  // two colours across a wavelength, as on the 2D stage: trough colour to crest colour; a branch colour lighter at the crest, darker at the trough
  float sC = eC * (uLight > 0.5 ? 0.5 - tC : tC - 0.45);
  vec3 bc = sC > 0.0 ? mix(c.rgb, vec3(1.0), sC) : c.rgb * (1.0 + (uLight > 0.5 ? 0.9 : 1.1) * sC);
  vec3 base = mix(mix(uWave, mix(uTrough, uCrestCol, tC), eC), bc, isCol);
  // the grid on the sheet: square cells, lines that follow the surface, faded where a cell is smaller than two pixels
  vec2 gc = vec2(vUv.x * uA, vUv.y * uB) * uGrid, gw = fwidth(gc) * 1.25, gd = abs(fract(gc - 0.5) - 0.5) / gw;
  float line = (1.0 - min(min(gd.x, gd.y), 1.0)) * clamp(1.6 - 2.4 * max(gw.x, gw.y), 0.0, 1.0);
  vec3 rgb;
  if (uLight < 0.5) {
    rgb = uSheet * (0.55 + 0.45 * diff) + uSheet * fres * 1.4;
    rgb += base * a * (0.32 + 0.8 * diff) + base * a * a * a * 0.6 + vec3(spec) * (0.12 + 0.9 * a) + base * fres * a * 0.5;
    rgb += mix(uGridCol, base * 1.35 + 0.15, a) * line * (0.55 + 1.0 * a);
  } else {
    rgb = uSheet * (0.84 + 0.16 * diff);
    rgb = mix(rgb, base * (0.5 + 0.5 * diff), a * 0.93) + vec3(spec) * 0.3 * a;
    rgb = mix(rgb, mix(uGridCol, base * 0.5, a), line * 0.75);
  }
  float edge = smoothstep(0.0, 0.03, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  gl_FragColor = vec4(pow(max(rgb, 0.0), vec3(2.2)), edge);
}`;
const SHELL_VERT = /* glsl */`varying vec3 vDir; varying vec3 vN; varying vec3 vV; void main() { vDir = normalize(position); vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const SHELL_FRAG = /* glsl */`
precision highp float; uniform vec3 uColor; uniform float uFade, uUseBins, uBins; uniform vec3 uCols[16]; varying vec3 vDir; varying vec3 vN; varying vec3 vV;
void main() {
  float u = -vDir.z;                                   // component along the laser (+x of the model is -z of the scene)
  vec3 c = uColor; if (uUseBins > 0.5) { int i = int(clamp(floor((1.0 - u) * 0.5 * uBins), 0.0, uBins - 1.0)); for (int k = 0; k < 16; k++) if (k == i) c = uCols[k]; }
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);        // a thin bubble: bright at its edge
  gl_FragColor = vec4(pow(c, vec3(2.2)), uFade * (0.006 + 0.3 * rim * rim) * 0.5 * (1.0 + u * u));      // a thin bubble: nearly clear in front of the stage, a line at its rim
}`;

function label(text, color) {
  const cv = document.createElement('canvas'), F = '600 52px Inter, system-ui, sans-serif'; let g = cv.getContext('2d'); g.font = F;
  cv.width = Math.ceil(g.measureText(text).width) + 28; cv.height = 96; g = cv.getContext('2d');      // as wide as its text, so that no label is cut
  g.font = F; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cv.width / 2, 50);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false })); sp.renderOrder = 7; sp.scale.set(0.49 * cv.width / 96, 0.49, 1); return sp;
}

// The glow pass: the scene is rendered in linear light into a float target; its bright parts are blurred at half and at
// quarter size and added back; the sum gets a soft shoulder, a vignette (dark theme) and the screen's transfer curve.
const QUAD_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BRIGHT_FRAG = /* glsl */`precision highp float; uniform sampler2D tSrc; uniform float uThr; varying vec2 vUv;
void main() { vec3 c = texture2D(tSrc, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.3, l), 1.0); }`;
const BLUR_FRAG = /* glsl */`precision highp float; uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
void main() { vec3 c = texture2D(tSrc, vUv).rgb * 0.227027;
  c += (texture2D(tSrc, vUv + uDir * 1.3846).rgb + texture2D(tSrc, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture2D(tSrc, vUv + uDir * 3.2308).rgb + texture2D(tSrc, vUv - uDir * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0); }`;
const FINAL_FRAG = /* glsl */`precision highp float; uniform sampler2D tScene, tB1, tB2; uniform float uStrength, uVig; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb + uStrength * (texture2D(tB1, vUv).rgb * 0.8 + texture2D(tB2, vUv).rgb * 1.0);
  c = mix(c, 0.8 + 0.2 * (1.0 - exp(-(c - 0.8) / 0.2)), step(0.8, c));
  vec2 q = vUv - 0.5; c *= 1.0 - uVig * dot(q, q) * 1.5;
  gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0);
}`;
class Glow {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.bright = mk(BRIGHT_FRAG, { tSrc: { value: null }, uThr: { value: 0.42 } });
    this.blur = mk(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.final = mk(FINAL_FRAG, { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, uStrength: { value: 1 }, uVig: { value: 1 } });
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.h1 = new THREE.WebGLRenderTarget(2, 2, opt); this.h2 = new THREE.WebGLRenderTarget(2, 2, opt); this.q1 = new THREE.WebGLRenderTarget(1, 1, opt); this.q2 = new THREE.WebGLRenderTarget(1, 1, opt);
  }
  setSize(w, h) { this.rt.setSize(w, h); const a = Math.max(2, w >> 1), b = Math.max(2, h >> 1), c = Math.max(1, w >> 2), d = Math.max(1, h >> 2); this.h1.setSize(a, b); this.h2.setSize(a, b); this.q1.setSize(c, d); this.q2.setSize(c, d); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, { strength, vignette }) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, camera);
    if (strength > 0) {
      this.bright.uniforms.tSrc.value = this.rt.texture; this.pass(this.bright, this.h1);
      const b = this.blur.uniforms;
      b.tSrc.value = this.h1.texture; b.uDir.value.set(1 / this.h1.width, 0); this.pass(this.blur, this.h2);
      b.tSrc.value = this.h2.texture; b.uDir.value.set(0, 1 / this.h1.height); this.pass(this.blur, this.h1);
      b.tSrc.value = this.h1.texture; b.uDir.value.set(1.6 / this.q1.width, 0); this.pass(this.blur, this.q1);
      b.tSrc.value = this.q1.texture; b.uDir.value.set(0, 1.6 / this.q1.height); this.pass(this.blur, this.q2);
      b.tSrc.value = this.q2.texture; b.uDir.value.set(2.4 / this.q1.width, 0); this.pass(this.blur, this.q1);
      b.tSrc.value = this.q1.texture; b.uDir.value.set(0, 2.4 / this.q1.height); this.pass(this.blur, this.q2);
    }
    const f = this.final.uniforms; f.tScene.value = this.rt.texture; f.tB1.value = this.h1.texture; f.tB2.value = this.q2.texture; f.uStrength.value = strength; f.uVig.value = vignette;
    this.pass(this.final, null);
  }
}

const MAXDOTS = 1300, MAXSEG = 36000, MAXARC = 9000, ARCSEG = 14;
export class Scene3D {
  constructor(host, { onMove = () => {} } = {}) {
    this.host = host;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); host.append(r.domElement); this.canvas = r.domElement;
    this.floatLinear = r.capabilities.isWebGL2 && !!r.extensions.get('OES_texture_float_linear');
    r.extensions.get('EXT_color_buffer_float'); r.extensions.get('EXT_color_buffer_half_float');
    this.glow = new Glow(r);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1.5, 0.05, 200);
    this.controls = new OrbitControls(this.camera, r.domElement); this.controls.enablePan = true; this.controls.maxPolarAngle = Math.PI * 0.495; this.controls.minDistance = 2; this.controls.maxDistance = 40;
    this.controls.addEventListener('change', onMove);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(-4, 9, 6); this.scene.add(sun);
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.B = 8; this.cameraMode = 'wide'; this.recN = -1; this.recKey = '';
    this.resize(); this.setCamera('wide');
  }
  moving() { return false; }
  resize() {
    const w = Math.max(50, this.host.clientWidth), h = Math.max(50, this.host.clientHeight), pr = this.renderer.getPixelRatio();
    this.renderer.setSize(w, h, false); this.glow.setSize(Math.round(w * pr), Math.round(h * pr)); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.cameraMode && this.c) this.setCamera(this.cameraMode);
  }
  X(z) { const c = this.c; return ((z - c.z0) / (c.z1 - c.z0) - 0.5) * A; }
  Z(x, z = 0) { const c = this.c; return (0.5 - (x - (this.su ? this.su.off(z) : 0) - c.x0) / (c.x1 - c.x0)) * this.B; }   // largest x at the far side (negative scene z)

  setTheme(pal) { this.pal = pal; this.built = ''; }
  setCarpet(c, su, pal) {
    this.c = c; this.su = su; this.pal = pal;
    const n = c.NZ * c.NX, data = new Float32Array(4 * n);
    const gz = c.gz; for (let o = 0; o < n; o++) { const gj = gz ? gz[o % c.NZ] : 1; data[4 * o] = c.D[o] * gj; data[4 * o + 1] = c.C[o] * gj; data[4 * o + 2] = c.S[o] * gj; }      // brightened along the beam as on the 2D stage
    const tex = new THREE.DataTexture(data, c.NZ, c.NX, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = this.floatLinear ? THREE.LinearFilter : THREE.NearestFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
    const cb = new Uint8Array(4 * n); if (c.col) for (let o = 0; o < n; o++) if (c.col[3 * o] >= 0) { cb[4 * o] = c.col[3 * o]; cb[4 * o + 1] = c.col[3 * o + 1]; cb[4 * o + 2] = c.col[3 * o + 2]; cb[4 * o + 3] = 255; }
    const ctex = new THREE.DataTexture(cb, c.NZ, c.NX, THREE.RGBAFormat, THREE.UnsignedByteType); ctex.minFilter = ctex.magFilter = THREE.LinearFilter; ctex.needsUpdate = true;
    const key = [su.key, (c.NX / c.NZ).toFixed(2), pal.light].join('|');      // the scene is kept when only the resolution of the wave changes
    if (key !== this.built) { this.built = key; this.build(c.NX / c.NZ); }
    const u = this.wave.material.uniforms; u.tField.value?.dispose(); u.tCol.value?.dispose();
    u.tField.value = tex; u.tCol.value = ctex; u.uUseCol.value = c.col ? 1 : 0; u.uRef.value = c.ref; u.uTexel.value.set(1 / c.NZ, 1 / c.NX);
  }

  build(aspect) {
    const { pal, su } = this, q = su.q, g = this.group, B = this.B = A * Math.min(0.9, Math.max(0.45, aspect)), dark = !pal.light;
    for (const ch of [...g.children]) { g.remove(ch); ch.geometry?.dispose?.(); ch.material?.dispose?.(); }
    this.scene.background = col3(dark ? [3, 8, 14] : [238, 243, 247]);
    // the field: one sheet over the whole stage
    const geo = new THREE.PlaneGeometry(A, B, Math.min(480, this.c.NZ - 1), Math.min(340, this.c.NX - 1)); geo.rotateX(-Math.PI / 2);
    this.wave = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: WAVE_VERT, fragmentShader: WAVE_FRAG, transparent: true, side: THREE.DoubleSide,
      uniforms: { tField: { value: null }, tCol: { value: null }, uCrest: { value: new THREE.Vector2(1, 0) }, uTexel: { value: new THREE.Vector2(0.002, 0.002) }, uShift: { value: new Float32Array(7) }, uNS: { value: 1 }, uPulse: { value: 0 },
        uZc: { value: 0 }, uSig: { value: 0.055 }, uMode: { value: 0 }, uGuide: { value: 0.3 }, uFloor: { value: CREST.floor }, uPow: { value: CREST.power }, uCr: { value: 1 }, uRef: { value: 1 }, uGain: { value: 1 }, uHeight: { value: 1.25 }, uA: { value: A }, uB: { value: B },
        uUseCol: { value: 0 }, uLight: { value: dark ? 0 : 1 }, uGrid: { value: 4 }, uWave: { value: raw3(pal.wave) }, uCrestCol: { value: raw3(pal.crest) }, uTrough: { value: raw3(pal.trough) }, uFront: { value: 9 }, uFrontW: { value: 0.014 }, uCam: { value: new THREE.Vector3() },
        uSheet: { value: raw3(dark ? [9, 24, 38] : [226, 234, 240]) }, uGridCol: { value: raw3(dark ? [26, 70, 96] : [150, 172, 186]) } } }));
    this.wave.renderOrder = 1; g.add(this.wave);
    // gratings: bars to scale when the period can be drawn
    const ppu = B / (this.c.x1 - this.c.x0), per = q.dg * ppu >= 0.05 ? q.dg * ppu : 0.14, nb = Math.floor(B / per), bar = new THREE.BoxGeometry(0.03, 0.62, per * 0.5);
    const mat = new THREE.MeshStandardMaterial({ color: dark ? 0x9fb4c2 : 0x6d8492, roughness: 0.3, metalness: 0.8, emissive: dark ? 0x0c2230 : 0x000000 });
    this.gx = [0, q.L, 2 * q.L].map((z) => this.X(z));
    if (su.geom === 'slits') {
      // the wall with two slits and its label; the screen follows below
      const zU = this.Z(q.slit / 2), zD = this.Z(-q.slit / 2), gap = Math.max(0.09, 4 * q.sigma0 * ppu), x = this.gx[0];
      for (const [z0, z1] of [[-B / 2, zU - gap / 2], [zU + gap / 2, zD - gap / 2], [zD + gap / 2, B / 2]]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, z1 - z0), mat); w.position.set(x, 0.31, (z0 + z1) / 2); g.add(w); }
      const lb = label('two slits', pal.text); lb.position.set(x, 1.05, -B / 2); g.add(lb);
      const ls = label('screen', pal.text); ls.position.set(this.gx[2], 3.4, -B / 2 + 0.6); g.add(ls);
    } else {
    this.names = []; const names = ['grating 1 · splits', 'grating 2 · turns back', 'grating 3 · screen'];
    this.gx.forEach((x, i) => {
      const zg = [0, q.L, 2 * q.L][i], im = new THREE.InstancedMesh(bar, mat, nb), m = new THREE.Matrix4(), ph = ((((q.dg * ppu >= 0.05 ? this.Z(q.dg / 2, zg) : this.Z(0)) + B / 2) % per) + per) % per;      // openings at laboratory x = m dg, as in the engine
      for (let k = 0; k < nb; k++) { m.makeTranslation(x + (i === 2 ? 0.02 : 0), 0.31, -B / 2 + ph + k * per); im.setMatrixAt(k, m); }
      g.add(im);
      for (const zz of [-B / 2 - 0.03, B / 2 + 0.03]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, 0.06), mat); post.position.set(x, 0.36, zz); g.add(post); }
      const lb = label(names[i], pal.text); lb.position.set(x, i === 2 ? 3.4 : 1.05, -B / 2 + (i === 2 ? 1.3 : 0)); g.add(lb); lb.name = names[i]; this.names.push(lb);
    });
    }
    // the screen: a tall panel facing the beam. Each atom is a dot on it, and the counts stand in front of it as columns.
    this.screenX = this.gx[2] + 0.12; this.screenH = 3.1;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(B, this.screenH), new THREE.MeshBasicMaterial({ color: dark ? 0x0a1a27 : 0xffffff, transparent: true, opacity: dark ? 0.92 : 0.95, side: THREE.DoubleSide }));
    scr.rotation.y = -Math.PI / 2; scr.position.set(this.screenX + 0.02, this.screenH / 2, 0); g.add(scr);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(B, this.screenH)), new THREE.LineBasicMaterial({ color: dark ? 0x5f8aa3 : 0x6d8492 })); edge.rotation.y = -Math.PI / 2; edge.position.copy(scr.position); g.add(edge);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 6000), 3)); pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * 6000), 3)); pg.setDrawRange(0, 0);
    this.clicks = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, sizeAttenuation: true, transparent: true, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending })); this.clicks.frustumCulled = false; this.clicks.renderOrder = 5; g.add(this.clicks); this.recN = -1; this.recKey = '';
    this.NBAR = 96; this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, B / this.NBAR * 0.82), new THREE.MeshBasicMaterial({ color: dark ? new THREE.Color(0.75, 0.56, 0.2) : col3(pal.atom), transparent: true, opacity: 0.9 }), this.NBAR);
    this.bars.count = 0; this.bars.frustumCulled = false; this.bars.renderOrder = 4; g.add(this.bars);
    // the predicted number of atoms in each column, as a line the columns grow toward
    this.NPRED = 4 * this.NBAR; const prg = new THREE.BufferGeometry(); prg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * this.NPRED), 3));      // 0.14.1: four points per column, so that the fringes are curves, not spikes
    this.pred = new THREE.Line(prg, new THREE.LineBasicMaterial({ color: dark ? new THREE.Color(0.5, 1.5, 1.7) : col3([7, 92, 105]), transparent: true, depthTest: false })); this.pred.frustumCulled = false; this.pred.renderOrder = 6; this.pred.visible = false; g.add(this.pred);
    // oven
    const oven = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.3), mat); oven.position.set(-A / 2 - 0.3, 0.15, this.Z(0)); g.add(oven);
    const na = label('oven', pal.text); na.position.set(-A / 2 - 0.3, 0.62, this.Z(0)); g.add(na);
    // laser along the model's +x (scene -z)
    this.laser = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, B * 1.25, 20, 1, true), new THREE.MeshBasicMaterial({ color: col3(pal.photon), transparent: true, opacity: dark ? 0.3 : 0.5, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.laser.rotation.x = Math.PI / 2; g.add(this.laser);
    this.laserCore = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, B * 1.25, 8), new THREE.MeshBasicMaterial({ color: dark ? new THREE.Color(1.6, 1.3, 0.6) : col3(pal.photon) })); this.laserCore.rotation.x = Math.PI / 2; g.add(this.laserCore);
    this.pulses = new THREE.InstancedMesh(new THREE.TorusGeometry(0.09, 0.01, 8, 24), new THREE.MeshBasicMaterial({ color: col3(pal.photon), transparent: true, opacity: 0.9 }), 24); g.add(this.pulses);
    this.laserLabel = label('laser', `rgb(${pal.photon.join(',')})`); g.add(this.laserLabel);
    // photons: shells from the two path centres, and a bead in the recorded direction
    this.shells = []; this.beads = [];
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ vertexShader: SHELL_VERT, fragmentShader: SHELL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: { uColor: { value: raw3(pal.photon) }, uFade: { value: 0 }, uUseBins: { value: 0 }, uBins: { value: 9 }, uCols: { value: Array.from({ length: 16 }, () => new THREE.Vector3(1, 1, 1)) } } }));
      m.visible = false; m.renderOrder = 3; g.add(m); this.shells.push(m);
    }
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshBasicMaterial({ color: col3(pal.photon) })); b.visible = false; g.add(b); this.beads.push(b); }
    // photons of a bulk run: one streak for each, in its own direction
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * 2 * MAXDOTS), 3)); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * 2 * 2 * MAXDOTS), 3)); sg.setDrawRange(0, 0);
    this.streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending })); this.streaks.frustumCulled = false; this.streaks.renderOrder = 4; g.add(this.streaks);
    // Pilot Wave particles, the atom, and paths
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: dark ? new THREE.Color(1.5, 1.6, 1.7) : col3(pal.particle) }), MAXDOTS); this.dots.count = 0; this.dots.frustumCulled = false; this.dots.renderOrder = 2; g.add(this.dots);
    this.atom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), new THREE.MeshBasicMaterial({ color: dark ? new THREE.Color(2.2, 2.0, 1.5) : col3(pal.atom) })); this.atom.visible = false; this.atom.renderOrder = 2; g.add(this.atom);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 8, 32), new THREE.MeshBasicMaterial({ color: col3(pal.photon) })); this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 2; g.add(this.ring);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * 120 * 100), 3)); lg.setDrawRange(0, 0);
    this.paths = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col3(pal.particle), transparent: true, opacity: dark ? 0.3 : 0.4, depthTest: false })); this.paths.frustumCulled = false; this.paths.renderOrder = 2; g.add(this.paths); this.pathKey = '';
    // the line the beam keeps with the laser off (the view follows the pushed beam), and the guided paths of a run
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.axis = new THREE.Line(ag, new THREE.LineDashedMaterial({ color: dark ? 0xdfeaf0 : 0x4a5f6c, dashSize: 0.22, gapSize: 0.14, transparent: true, opacity: 0.95, depthTest: false })); this.axis.frustumCulled = false; this.axis.renderOrder = 3; g.add(this.axis);
    this.axisLabel = label('dashed: beam axis, laser off', dark ? '#dfeaf0' : '#4a5f6c'); this.axisLabel.scale.multiplyScalar(0.95); g.add(this.axisLabel);
    this.arcsLabel = label('Huygens construction (not the computed wave)', pal.text); this.arcsLabel.scale.multiplyScalar(0.95); this.arcsLabel.position.set(this.gx[1], 0.3, B / 2 + 0.5); this.arcsLabel.visible = false; g.add(this.arcsLabel);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * MAXSEG), 3)); fg.setDrawRange(0, 0);
    this.flights = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: col3(pal.particle), transparent: true, opacity: dark ? 0.2 : 0.3, depthTest: false })); this.flights.frustumCulled = false; this.flights.renderOrder = 2; g.add(this.flights);
    // Huygens wavelets behind grating 1 and grating 2 (model.wavelets): arcs lying on the sheet
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * MAXARC), 3)); wg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(4 * 2 * MAXARC), 4)); wg.setDrawRange(0, 0);
    this.arcs = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending })); this.arcs.frustumCulled = false; this.arcs.renderOrder = 2; g.add(this.arcs);
    this.setCamera(this.cameraMode);
  }

  // the nearest camera along dir from target that keeps the whole stage (sheet, oven, labels) in the picture
  fit(dir, target, margin = 0.93) {
    const B = this.B, c = this.camera, d = new THREE.Vector3(...dir).normalize(), pts = [], v = new THREE.Vector3();
    for (const x of [-A / 2 - 0.55, A / 2 + 0.2]) for (const z of [-B / 2, B / 2]) for (const y of [0, x > 0 ? 3.6 : 1.15]) pts.push([x, y, z]);
    let lo = 2, hi = 80;
    for (let it = 0; it < 22; it++) {
      const mid = (lo + hi) / 2; c.position.set(target[0] + d.x * mid, target[1] + d.y * mid, target[2] + d.z * mid); c.lookAt(target[0], target[1], target[2]); c.updateMatrixWorld(); c.updateProjectionMatrix();
      const ok = pts.every((q) => { v.set(q[0], q[1], q[2]).project(c); return Math.abs(v.x) < margin && Math.abs(v.y) < margin && v.z < 1; });
      if (ok) hi = mid; else lo = mid;
    }
    c.position.set(target[0] + d.x * hi, target[1] + d.y * hi, target[2] + d.z * hi); this.controls.target.set(target[0], target[1], target[2]);
  }
  // Grating 1's label stands above the far end of the laser and on the oven's side of it, so that the two do not touch; close to
  // the laser there is room right above the grating. From above, the label of the screen moves in from the edge.
  placeNames(mode) {
    if (!this.names?.length || this.su.geom === 'slits') return; const [a, , c] = this.names, near = mode === 'laser';
    a.position.x = this.gx[0] - (near ? 0 : 0.7); a.position.y = near ? 1.7 : 2.75; c.position.x = this.gx[2] - (mode === 'top' ? 0.6 : 0);
  }
  setCamera(mode) {
    this.cameraMode = mode; const B = this.B, c = this.camera, t = this.controls.target, xl = this.c ? this.X(this.su.zL) : -3, xs = this.gx ? this.gx[2] : A / 2;
    if (mode === 'top') this.fit([0, 1, 0.002], [-0.15, 0, 0]);
    else if (mode === 'laser') { c.position.set(xl - 2.4, 2.2, B * 0.62); t.set(xl + 0.7, 0.2, -B * 0.08); }
    else if (mode === 'screen') { c.position.set(xs - 6.2, 2.4, B * 0.3); t.set(xs, 0.9, 0); }
    else { const as = c.aspect, up = as > 1.5 ? 0.5 : 0.5 + (1.5 - Math.max(0.6, as)) * 1.0; this.fit([-0.86, up + 0.12, 0.52], [-0.15, 0.7, 0.05], 0.97); }      // from behind the oven and to one side: the face of the screen is in view      // a taller picture is looked at from higher up, so the stage still fills it
    this.placeNames(mode); this.controls.update();
  }

  // height of the sheet at a point of the stage: the shader's formula on the same numbers
  heightAt(z, x) {
    const c = this.c, u = this.wave.material.uniforms, ux = (z - c.z0) / (c.z1 - c.z0), j = Math.min(c.NZ - 1, Math.max(0, Math.floor(ux * c.NZ)));
    let e, wk;
    if (u.uMode.value > 1.5) { e = 1 / (1 + Math.exp(Math.max(-30, Math.min(30, (ux - u.uFront.value) / u.uFrontW.value)))); wk = 1 - e; }
    else if (u.uMode.value > 0.5) { const dz = ux - u.uZc.value; e = Math.exp(-dz * dz / (2 * u.uSig.value ** 2)); wk = dz < 0 ? 1 : e; } else { e = 0; wk = 1; }
    let D = 0, C = 0, S = 0; const ns = u.uNS.value, sh = u.uShift.value;
    for (let s = 0; s < ns; s++) { const i = Math.floor(((c.x1 - x + this.su.off(z)) / (c.x1 - c.x0) + sh[s]) * c.NX); if (i < 0 || i >= c.NX) continue; const o = i * c.NZ + j; D += c.D[o]; C += c.C[o]; S += c.S[o]; }
    const gj = c.gz ? c.gz[j] : 1, k = u.uGain.value / c.ref / ns * 0.62 * gj, cn = Math.max(-1, Math.min(1, (C * u.uCrest.value.x + S * u.uCrest.value.y) / Math.max(D, 1e-12)));
    const F = u.uCr.value ? CREST.floor + (1 - CREST.floor) * Math.pow(0.5 + 0.5 * cn, CREST.power) : 0.62;
    return u.uHeight.value * Math.min(3, Math.max(0, (e * (0.62 + (F - 0.62) * 0.45) + wk * u.uGuide.value) * D * k));
  }

  render(f) {
    if (!this.c || !this.wave) return;
    const c = this.c, su = f.su, q = su.q, pal = f.pal, u = this.wave.material.uniforms, zEnd = 2 * q.L, B = this.B, dark = !pal.light, span = c.x1 - c.x0;
    u.uCrest.value.set(Math.cos(f.crestPhase), Math.sin(f.crestPhase)); u.uZc.value = (f.zc - c.z0) / (c.z1 - c.z0); u.uSig.value = f.sigZ / (c.z1 - c.z0);
    u.uMode.value = f.mode === 'beam' ? 2 : f.mode === 'atom' ? 1 : 0; u.uGuide.value = f.mode === 'atom' ? 0.035 : f.mode === 'beam' ? 0.12 : 0.3; u.uGain.value = f.gain; u.uCam.value.copy(this.camera.position);
    const sh = f.shifts && f.shifts.length ? f.shifts : [0]; u.uNS.value = Math.min(7, sh.length); for (let i = 0; i < 7; i++) u.uShift.value[i] = (sh[i] || 0) / span;
    u.uPulse.value = f.stream ? (((3 * f.stream.pulse) % 1) + 1) % 1 : 0;
    u.uCr.value = c.crests && f.crests ? 1 : 0;
    u.uFront.value = f.front === Infinity ? 9 : (f.front - c.z0) / (c.z1 - c.z0); u.uFrontW.value = f.frontW / (c.z1 - c.z0);
    // wavelets: the circles of the 2D stage (pixels of that stage) laid on the sheet
    { let n = 0; const wl = f.mode !== 'idle' && u.uCr.value ? f.wavelets : null;
      if (wl) {
        const pos = this.arcs.geometry.attributes.position.array, colr = this.arcs.geometry.attributes.color.array, sx = A / c.widthPx, sz = B / c.heightPx, zPerPx = (c.z1 - c.z0) / c.widthPx, lam = TAU / c.kPx, R = WAVELET.reach * lam, H = WAVELET.half, rr = [];
        const wc = pal.wavelet, cr = Math.pow(wc[0] / 255, 2.2), cg = Math.pow(wc[1] / 255, 2.2), cb = Math.pow(wc[2] / 255, 2.2), top = dark ? 1.3 : 0.9;
        for (const gr of wl) { const xg = this.X(gr.z);
          for (const w of gr.list) { const zc = (0.5 - (w.x - c.x0) / span) * B;
            for (const r of waveletRadii(c, w, f.crestPhase, rr)) {
              const al = top * w.a * envelopeAt(f, gr.z + r * zPerPx) * (1 - r / R) * Math.min(1, r / 4); if (al < 0.03 || n + ARCSEG > MAXARC) continue;
              let px = 0, py = 0, pz = 0;
              for (let k = 0; k <= ARCSEG; k++) {
                const th = -H + 2 * H * k / ARCSEG, x = xg + r * Math.cos(th) * sx, z = zc - r * Math.sin(th) * sz, zm = gr.z + r * Math.cos(th) * zPerPx, y = this.heightAt(zm, c.x1 - (z / B + 0.5) * span + su.off(zm)) + 0.025;
                if (k) { const o = 6 * n, o4 = 8 * n; pos[o] = px; pos[o + 1] = py; pos[o + 2] = pz; pos[o + 3] = x; pos[o + 4] = y; pos[o + 5] = z; for (let e = 0; e < 2; e++) { colr[o4 + 4 * e] = cr; colr[o4 + 4 * e + 1] = cg; colr[o4 + 4 * e + 2] = cb; colr[o4 + 4 * e + 3] = Math.min(1, al); } n++; }
                px = x; py = y; pz = z;
              }
            } } }
        this.arcs.geometry.attributes.position.needsUpdate = true; this.arcs.geometry.attributes.color.needsUpdate = true;
      }
      this.arcs.geometry.setDrawRange(0, 2 * n); this.arcs.visible = this.arcsLabel.visible = n > 0; }
    // laser
    const xl = this.X(su.zL), on = su.raw.laser; this.laser.visible = this.laserCore.visible = this.pulses.visible = this.laserLabel.visible = on;
    if (on) {
      this.laser.position.set(xl, 0.3, 0); this.laserCore.position.set(xl, 0.3, 0); this.laserLabel.position.set(xl + 0.6, 1.0, B / 2 + 0.85);
      const lamS = Math.max(0.3, q.lam * B / span), m = new THREE.Matrix4(), len = B * 1.25, n = Math.min(24, Math.floor(len / lamS));
      for (let k = 0; k < 24; k++) { const zz = len / 2 - (((k + f.laserPhase) * lamS) % len + len) % len; m.makeTranslation(xl, 0.3, k < n ? zz : 1e4); this.pulses.setMatrixAt(k, m); }
      this.pulses.instanceMatrix.needsUpdate = true;
    }
    { const show = on && su.bend > 0, zE = 2 * q.L; this.axis.visible = this.axisLabel.visible = show;
      if (show) { const pp = this.axis.geometry.attributes.position.array, za0 = this.Z(su.shear * su.zL, su.zL), za1 = this.Z(su.shear * zE, zE), x1 = this.X(zE); pp[0] = xl; pp[1] = 0.03; pp[2] = za0; pp[3] = x1; pp[4] = 0.03; pp[5] = za1; this.axis.geometry.attributes.position.needsUpdate = true; this.axis.computeLineDistances(); this.axisLabel.position.set((xl + x1) / 2 + 0.6, 0.12, B / 2 + 0.9); } }
    // photons of the followed atom
    const ph = f.photon, X0 = su.geom === 'slits' ? -su.d * q.lam / 2 : f.rec ? f.rec.X0 : 0, za = this.Z(X0, su.zL), zb = this.Z(X0 + su.d * q.lam, su.zL);
    this.shells.forEach((s) => { s.visible = false; }); this.beads.forEach((b) => { b.visible = false; });
    if (ph) {
      const R = B * 0.5, cols = ph.colorOf ? branchColors(su.bins.length, pal.light) : null;
      for (let k = 0; k < Math.min(3, ph.n); k++) {
        const age = ph.age - 0.22 * k; if (age <= 0) continue;
        const r = 1.5 * age;
        if (r < R) [za, zb].forEach((zc, s) => {
          const shl = this.shells[2 * k + s], su2 = shl.material.uniforms; shl.visible = true; shl.position.set(xl, 0.3, zc); shl.scale.setScalar(r); su2.uFade.value = 1 - r / R;
          su2.uUseBins.value = cols ? 1 : 0; if (cols) { su2.uBins.value = cols.length; cols.forEach((cc, i) => { if (i < 16) su2.uCols.value[i].set(cc[0] / 255, cc[1] / 255, cc[2] / 255); }); }
        });
        if (ph.showDot && r < R * 1.5) {
          const uu = f.rec.us[k], s = Math.sqrt(Math.max(0, 1 - uu * uu)), az = f.rec.azimuth + 2.1 * k, b = this.beads[k];
          b.visible = true; b.position.set(xl + s * Math.cos(az) * r, 0.3 + Math.abs(s * Math.sin(az)) * r, (za + zb) / 2 - uu * r);
          const cc = cols ? cols[binOf(su, { n: 1, dK: (1 - uu) * q.k0 })] : pal.photon; b.material.color.setRGB(cc[0] / 255, cc[1] / 255, cc[2] / 255, THREE.SRGBColorSpace); if (dark) b.material.color.multiplyScalar(1.8);
        }
      }
    }
    // Pilot Wave: the followed atom's possible positions, or the atoms of a bulk run
    const ens = f.ens, m = new THREE.Matrix4(); let cnt = 0, nSeg = 0;
    this.atom.visible = this.ring.visible = false; this.paths.visible = false;
    if (ens) {
      const v = (f.rec.v || q.v) * 1e-3, n = Math.min(f.nShow, ens.N, 400);
      for (let i = 0; i < n; i++) {
        const z = f.zc + GZ[i % 512] * f.sigZ * 0.75; if (z < c.z0) continue;
        const zi = Math.min(zEnd, z), x = zi <= 0 ? ens.paths[i * (ens.NT + 1)] : pathAt(ens, i, zi / v), px = this.X(zi), pz = this.Z(x, zi), py = this.heightAt(zi, x);
        if (i === 0) { this.atom.visible = this.ring.visible = true; this.atom.position.set(px, py + 0.08, pz); this.ring.position.set(px, py + 0.08, pz); }
        else { m.makeTranslation(px, py + 0.035, pz); this.dots.setMatrixAt(cnt++, m); }
      }
      const np = Math.min(n, f.pathsDrawn, 100), key = [su.key, f.rec.index, np, ens.N].join('|'), STEP = 2, NS = ens.NT / STEP;
      if (np > 0) {
        if (key !== this.pathKey) {                 // segments ordered by time so that a draw range reveals the paths up to the packet
          this.pathKey = key; const pos = this.paths.geometry.attributes.position.array; let o = 0;
          for (let k = 0; k < NS; k++) for (let i = 0; i < np; i++) {
            const base = i * (ens.NT + 1), k0 = k * STEP, k1 = k0 + STEP;
            pos[o++] = this.X(zEnd * k0 / ens.NT); pos[o++] = 0.02; pos[o++] = this.Z(ens.paths[base + k0], zEnd * k0 / ens.NT);
            pos[o++] = this.X(zEnd * k1 / ens.NT); pos[o++] = 0.02; pos[o++] = this.Z(ens.paths[base + k1], zEnd * k1 / ens.NT);
          }
          this.paths.geometry.attributes.position.needsUpdate = true; this.pathNp = np;
        }
        const kMax = Math.max(0, Math.min(NS, Math.floor(Math.min(zEnd, f.zc) / zEnd * NS)));
        this.paths.geometry.setDrawRange(0, 2 * this.pathNp * kMax); this.paths.visible = kMax > 0;
      }
    }
    const st = f.stream; let nFl = 0; const fpos = this.flights.geometry.attributes.position.array;
    if (st) {
      const lead = -c.z0, full = zEnd + lead, pL = (su.zL + lead) / full, life = 0.9, speed = 0.6 * B, pos = this.streaks.geometry.attributes.position.array, colr = this.streaks.geometry.attributes.color.array;
      for (const fl of st.list) {
        const p = (st.clock - fl.t0) / fl.dur; if (p < 0 || p > 1 || !fl.path) continue;
        const rec = fl.rec, z = -lead + p * full;
        if (st.particles && cnt < MAXDOTS) {
          const x = flightX(su, fl.path, z / zEnd);
          m.makeTranslation(this.X(z), this.heightAt(z, x) + 0.04, this.Z(x, z)); this.dots.setMatrixAt(cnt++, m);
          // its whole guided path from grating 1 to here, on the floor of the stage (in front of it only the atoms, as in 2D)
          const grid = su.grid, path = fl.path, s = z / zEnd; let px = this.X(0), pz = this.Z(path[0], 0);
          if (z > 0) for (let k = 0; k <= grid.length && nFl < MAXSEG; k++) {
            const end = k === grid.length || grid[k] >= s, nx = end ? this.X(z) : this.X(grid[k] * zEnd), nz = end ? this.Z(x, z) : this.Z(path[k], grid[k] * zEnd), o = 6 * nFl++;
            fpos[o] = px; fpos[o + 1] = 0.02; fpos[o + 2] = pz; fpos[o + 3] = nx; fpos[o + 4] = 0.02; fpos[o + 5] = nz; px = nx; pz = nz; if (end) break;
          }
        }
        if (rec.n > 0 && p > pL) {
          const age = (p - pL) * fl.dur; if (age < life && nSeg < 2 * MAXDOTS - 4) {
            const a = 1 - age / life, cc = st.colorOf ? st.colorOf(rec) : pal.photon, z0 = this.Z(su.geom === 'slits' ? 0 : rec.X0 + su.d * q.lam / 2, su.zL), k1 = dark ? 1.6 * a : 1, bg = dark ? 0 : 1 - a;
            for (let k = 0; k < Math.min(rec.n, 2); k++) {
              const uu = rec.us[k], s = Math.sqrt(Math.max(0, 1 - uu * uu)), az = rec.azimuth + 2.4 * k, dx = s * Math.cos(az), dy = Math.abs(s * Math.sin(az)), dz = -uu, r1 = speed * age, r0 = Math.max(0, r1 - 0.32), o = 6 * nSeg;
              pos[o] = xl + dx * r0; pos[o + 1] = 0.3 + dy * r0; pos[o + 2] = z0 + dz * r0; pos[o + 3] = xl + dx * r1; pos[o + 4] = 0.3 + dy * r1; pos[o + 5] = z0 + dz * r1;
              for (let e = 0; e < 2; e++) for (let ch = 0; ch < 3; ch++) colr[o + 3 * e + ch] = Math.pow(cc[ch] / 255, 2.2) * k1 + bg * (1 - Math.pow(cc[ch] / 255, 2.2)) * 0.9;
              nSeg++;
            }
          }
        }
      }
    }
    this.flights.geometry.setDrawRange(0, 2 * nFl); this.flights.visible = nFl > 0; if (nFl) this.flights.geometry.attributes.position.needsUpdate = true;
    this.dots.count = cnt; if (cnt) this.dots.instanceMatrix.needsUpdate = true;
    this.streaks.geometry.setDrawRange(0, 2 * nSeg); if (nSeg) { this.streaks.geometry.attributes.position.needsUpdate = true; this.streaks.geometry.attributes.color.needsUpdate = true; }
    // clicks on the screen
    const recs = f.recs || [], rk = [recs.length, f.sort, pal.light, su.key, !!f.density].join('|');
    if (rk !== this.recKey) {
      this.recKey = rk; const pos = this.clicks.geometry.attributes.position.array, colr = this.clicks.geometry.attributes.color.array, first = Math.max(0, recs.length - 6000), boost = dark ? 1.5 : 1;
      let o = 0; for (let i = first; i < recs.length; i++) {
        const r = recs[i]; let h = Math.imul(r.index + 1, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13;
        pos[3 * o] = this.screenX - 0.01; pos[3 * o + 1] = 0.08 + ((h >>> 0) / 4294967296) * (this.screenH - 0.16); pos[3 * o + 2] = this.Z(r.land, zEnd);
        const cc = f.sort ? groupColor(r.group, GROUPS, pal.light) : pal.atom; for (let ch = 0; ch < 3; ch++) colr[3 * o + ch] = Math.pow(cc[ch] / 255, 2.2) * boost; o++;
      }
      this.clicks.geometry.attributes.position.needsUpdate = true; this.clicks.geometry.attributes.color.needsUpdate = true; this.clicks.geometry.setDrawRange(0, o);
      // counts across the screen, as columns standing in front of it
      const NB = this.NBAR, cnt = new Float32Array(NB), B2 = this.B; let top = 0;
      for (const r of recs) { const k = Math.floor((this.Z(r.land, zEnd) + B2 / 2) / B2 * NB); if (k >= 0 && k < NB) { cnt[k]++; if (cnt[k] > top) top = cnt[k]; } }
      const m4 = new THREE.Matrix4(), sc = top > 0 ? Math.min(0.9 * this.screenH / top, 0.2) : 0;
      for (let k = 0; k < NB; k++) { const hh = Math.max(1e-4, cnt[k] * sc); m4.makeScale(1, hh, 1); m4.setPosition(this.screenX - 0.1, hh / 2, -B2 / 2 + (k + 0.5) * B2 / NB); this.bars.setMatrixAt(k, m4); }
      this.bars.count = recs.length ? NB : 0; this.bars.instanceMatrix.needsUpdate = true;
      if (f.density) {
        const e = new Float32Array(NB), { xs, rho } = f.density, dx = xs[1] - xs[0]; let emax = 0;
        for (let i = 0; i < xs.length; i++) { const k = Math.floor((0.5 - (xs[i] - c.x0) / (c.x1 - c.x0)) * NB + NB / 2); if (k >= 0 && k < NB) e[k] += rho[i] * dx; }
        for (let k = 0; k < NB; k++) emax = Math.max(emax, e[k]);
        const ps = recs.length >= 40 ? recs.length * sc : 0.55 * this.screenH / (emax || 1), pp = this.pred.geometry.attributes.position.array;
        // the model as atoms per column, sampled four times finer than the columns: the density at each point times the width
        // of one column, so that the columns of the atoms stand around this curve
        const NP = this.NPRED, w = (c.x1 - c.x0) / NB, last = xs.length - 1;
        for (let j = 0; j < NP; j++) {
          const t = (j + 0.5) / NP, x = c.x0 + (1 - t) * (c.x1 - c.x0), u = (x - xs[0]) / dx, i0 = Math.min(last - 1, Math.max(0, Math.floor(u))), f1 = Math.min(1, Math.max(0, u - i0));
          const r = rho[i0] * (1 - f1) + rho[i0 + 1] * f1;
          pp[3 * j] = this.screenX - 0.13; pp[3 * j + 1] = Math.min(this.screenH, r * w * ps); pp[3 * j + 2] = -B2 / 2 + t * B2;
        }
        this.pred.geometry.attributes.position.needsUpdate = true; this.pred.visible = true;
      }
    }
    if (this.cameraMode === 'follow' && f.mode === 'atom') { const px = this.X(Math.min(zEnd, Math.max(c.z0, f.zc))); this.controls.target.set(px + 0.8, 0.2, -B * 0.1); this.camera.position.set(px - 3.2, 2.6, B * 0.5); this.camera.lookAt(this.controls.target); }
    this.glow.render(this.scene, this.camera, { strength: dark ? 0.4 : 0, vignette: dark ? 1 : 0 });
  }
}
