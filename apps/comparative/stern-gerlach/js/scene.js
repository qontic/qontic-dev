// Stern–Gerlach scene: three.js picture of the model in sg-engine.js. No controls, no page text.
import * as THREE from 'three';
import { Z_SRC, Z_MAG, Z_DET, STEPS, clamp, lerp, nHat, probabilities, waveAt, dividingPlaneAtMagnet, sampleRun, sampleHit, sigmaAt, SIG, LIMITS } from './sg-engine.js?v=2.0.0';
import { createWorlds, tileRect } from './worlds.js?v=2.0.0';

const POLE_GAP = 2.4, POLE_D = 1.2;      // half-gap and depth of the drawn magnet
const PERIOD_MS = 3833;                  // one flight at speed 1
const MAX_P = LIMITS.nPart[1];
const HIT_POOL = 60;                     // hits kept on the screen
const MAX_WORLDS_SHOWN = 16;             // the count goes on doubling; the pictures stop here
const SPLIT_MS = 550;                    // duration of the split animation
const FIRST_VIEW = { camR: 12.5, camTheta: -2.5, camPhi: 0.22 };
export const CAMERAS = {
  '3d': FIRST_VIEW,
  front: { camR: 14, camTheta: 0, camPhi: 0 },                       // from behind the screen: the x–y plane
  top: { camR: 14, camTheta: 0, camPhi: Math.PI / 2 - 0.01 },        // from above: the x–z plane
  side: { camR: 14, camTheta: -Math.PI / 2, camPhi: 0 },             // from the side: the y–z plane
};

const THEMES = {
  dark: {
    clear: 0x07101e, page: '#0b1725', beam: 0x1a3a6e, screen: 0x081830, screenOpacity: 0.55, border: 0x2244aa, cross: 0x112244,
    spin: 0xffffff, axis: 0x66aaff, divide: 0xffee44, edge: 0x7799cc, neutral: 0xaaccff, up: 0x22ee66, down: 0xff4422,
    hitUp: ['rgba(34,205,92,0.85)', '#c8ffd8'], hitDown: ['rgba(255,72,40,0.85)', '#ffd8cc'],
    frame: 'rgba(120,150,210,0.45)', followed: '#bb88ff', label: '#e0c8ff', blending: THREE.AdditiveBlending,
  },
  light: {
    clear: 0xf6f9fb, page: '#e9f0f4', beam: 0x8ba3b4, screen: 0xc9dbe6, screenOpacity: 0.5, border: 0x3a6a94, cross: 0x9db6c6,
    spin: 0x22323f, axis: 0x1f6fc0, divide: 0xa87400, edge: 0x27496b, neutral: 0x2b5f94, up: 0x0b8a3c, down: 0xc92a0c,
    hitUp: ['rgba(11,138,60,0.85)', '#063f1b'], hitDown: ['rgba(201,42,12,0.85)', '#5c1305'],
    frame: 'rgba(60,90,110,0.45)', followed: '#7a3fc4', label: '#5b2a99', blending: THREE.NormalBlending,
  },
};

export function createScene({ host, state, hooks = {}, theme = 'dark' }) {
  let pal = THEMES[theme] || THEMES.dark;

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.domElement.className = 'sg-canvas';
  // Many Worlds is drawn on this 2D canvas: one picture of the scene per world, each with its own
  // hits. It lets the pointer through, so turning and zooming still act on the scene below.
  const mwCanvas = document.createElement('canvas');
  mwCanvas.className = 'sg-canvas sg-worlds';
  const mwCtx = mwCanvas.getContext('2d');
  host.prepend(renderer.domElement, mwCanvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0xffffff, 1.7));
  const sun = new THREE.DirectionalLight(0x88aaff, 2.8);
  sun.position.set(3, 5, 3); scene.add(sun);

  // ---- camera
  const cam = { ...FIRST_VIEW, target: new THREE.Vector3() };
  function updateCam() {
    const r = cam.camR * Math.max(1, 1.25 / camera.aspect);   // narrow pictures: step back so that it all fits
    camera.position.set(
      cam.target.x + r * Math.sin(cam.camTheta) * Math.cos(cam.camPhi),
      cam.target.y + r * Math.sin(cam.camPhi),
      cam.target.z + r * Math.cos(cam.camTheta) * Math.cos(cam.camPhi));
    camera.lookAt(cam.target);
  }
  function setCamera(name) { Object.assign(cam, CAMERAS[name]); cam.target.set(0, 0, 0); updateCam(); }
  function turned() { hooks.onCameraMoved?.(); updateCam(); }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    mwCanvas.width = renderer.domElement.width; mwCanvas.height = renderer.domElement.height;
    updateCam();
  }
  new ResizeObserver(resize).observe(host);

  // ---- fixed parts
  const basic = (o) => new THREE.MeshBasicMaterial({ transparent: true, ...o });
  const lineMat = (o) => new THREE.LineBasicMaterial({ transparent: true, ...o });
  const geo = (pts) => new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
  const beam = new THREE.Line(geo([[0, 0, Z_SRC], [0, 0, Z_DET]]), lineMat({ opacity: 0.5 }));
  scene.add(beam);
  const arrowAt = (z, len, head, width) => { const a = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, z), len, 0xffffff, head, width); scene.add(a); return a; };
  const spinArrow = arrowAt(Z_SRC, 0.9, 0.22, 0.12);   // direction of the prepared spin
  const axisArrow = arrowAt(0.5, 1.2, 0.26, 0.14);     // magnet axis n̂

  const screen = new THREE.Group(); screen.position.z = Z_DET; scene.add(screen);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), basic({ side: THREE.DoubleSide, depthWrite: false }));
  const border = new THREE.LineLoop(geo([[-2.5, -2.5, 0], [2.5, -2.5, 0], [2.5, 2.5, 0], [-2.5, 2.5, 0]]), lineMat({ opacity: 0.7 }));
  const crossMat = lineMat({ opacity: 0.4 });
  screen.add(plate, border, new THREE.Line(geo([[-2, 0, 0], [2, 0, 0]]), crossMat), new THREE.Line(geo([[0, -2, 0], [0, 2, 0]]), crossMat));

  // Magnet: a flat pole and a knife-edge pole along the local y axis; the group turns with φ.
  const magnet = new THREE.Group(); scene.add(magnet);
  const edgeMat = lineMat({ opacity: 0.35 });
  const withEdges = (g, color) => { const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color, transparent: true, opacity: 0.92 })); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat)); magnet.add(m); return m; };
  const flat = withEdges(new THREE.BoxGeometry(2.2, 1.1, POLE_D), 0xcc1122);
  flat.position.y = -(POLE_GAP + 0.55);
  {
    const hw = 1.1, hd = POLE_D / 2, tip = POLE_GAP, top = POLE_GAP + 1.6;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, tip, hd, 0, tip, -hd, -hw, top, hd, -hw, top, -hd, hw, top, hd, hw, top, -hd]), 3));
    g.setIndex([0, 4, 2, 1, 3, 5, 0, 3, 1, 0, 2, 3, 0, 5, 4, 0, 1, 5, 2, 5, 3, 2, 4, 5]);
    const flatShaded = g.toNonIndexed(); flatShaded.computeVertexNormals();
    withEdges(flatShaded, 0x1133cc);
  }
  // where the dividing plane of the paths crosses the magnet (Pilot Wave)
  const divideLine = new THREE.Line(geo([[-1.1, 0, 0], [1.1, 0, 0]]), lineMat({ opacity: 0 }));
  scene.add(divideLine);

  // ---- hits on the screen
  const hitRing = new THREE.RingGeometry(0.05, 0.22, 24), hitDisc = new THREE.CircleGeometry(0.07, 16);
  const hitMarks = Array.from({ length: HIT_POOL }, () => {
    const ring = new THREE.Mesh(hitRing, basic({ opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
    const dot = new THREE.Mesh(hitDisc, basic({ opacity: 0.95, side: THREE.DoubleSide }));
    ring.visible = dot.visible = false; screen.add(ring, dot);
    return { ring, dot, up: true, used: false };
  });
  let hitSeq = 0;
  function markHit({ x, y, up }) {
    const m = hitMarks[hitSeq++ % HIT_POOL];
    m.ring.position.set(x, y, 0.01); m.dot.position.set(x, y, 0.02);
    m.up = up; m.used = true; paintHit(m);
  }
  function paintHit(m) { const c = m.up ? pal.up : pal.down; m.ring.material.color.set(c); m.dot.material.color.set(c); }

  // ---- wave: a stack of planes across the beam, each drawing the packet at its own z
  const N_SLABS = 40, K_WAVE = 3.5;
  const slabGeo = new THREE.PlaneGeometry(6.4, 6.4);
  const slabVert = 'varying vec2 vUv; varying vec3 vPos; void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const slabFrag = `
    uniform float uSigXY, uSigZ, uPp, uPm, uWz, uSlabZ, uDivided, uWavefronts, uBright, uAlphaMax, uLight;
    uniform vec2 uArm;
    varying vec2 vUv; varying vec3 vPos;
    float gauss(vec2 d, float s){ return exp(-0.5 * dot(d, d) / (s * s)); }
    void main(){
      float dz = (uSlabZ - uWz) / uSigZ, gz = exp(-0.5 * dz * dz);
      float cp = 0.5 + 0.5 * cos(${K_WAVE.toFixed(1)} * (uSlabZ - uWz));   // the ripples are only a mark of the phase along the beam
      vec3 col; float dens;
      if (uDivided < 0.5) {
        dens = gauss(vPos.xy, uSigXY) * gz;
        col = uLight > 0.5 ? mix(vec3(0.03,0.20,0.50), vec3(0.10,0.45,0.80), cp) : mix(vec3(0.02,0.20,0.50), vec3(0.40,0.85,1.00), cp);
      } else {
        float dP = gauss(vPos.xy - uArm, uSigXY) * gz * uPp, dM = gauss(vPos.xy + uArm, uSigXY) * gz * uPm;
        vec3 colP = uLight > 0.5 ? mix(vec3(0.0,0.28,0.10), vec3(0.02,0.58,0.24), cp) : mix(vec3(0.0,0.4,0.0), vec3(0.25,1.0,0.35), cp);
        vec3 colM = uLight > 0.5 ? mix(vec3(0.50,0.06,0.0), vec3(0.85,0.20,0.06), cp) : mix(vec3(0.4,0.0,0.0), vec3(1.0,0.2,0.08), cp);
        col = mix(colM, colP, smoothstep(0.4, 0.6, dP / (dP + dM + 1e-6)));
        dens = dP + dM;
      }
      float vig = 1.0 - smoothstep(0.38, 0.50, length(vUv - 0.5)), alpha;
      if (uWavefronts < 0.5) {
        if (dens < 0.08) discard;
        alpha = clamp(dens * dens * vig * uBright * 8.0, 0.0, uAlphaMax * 1.8);
        if (uLight < 0.5) col *= (0.5 + 0.5 * dens) * uBright;
      } else {
        if (dens < 0.12) discard;
        alpha = clamp(sqrt(dens) * gz * vig * uBright * 3.5, 0.0, uAlphaMax);
        if (uLight < 0.5) col *= 0.85 * uBright;
      }
      if (uLight > 0.5) alpha *= 0.5;              // ink on a light page covers more than light on a dark one
      if (alpha < 0.006) discard;
      gl_FragColor = vec4(col, alpha);
    }`;
  const shared = { uSigXY: { value: 1 }, uSigZ: { value: 1 }, uPp: { value: 1 }, uPm: { value: 0 }, uWz: { value: 0 }, uDivided: { value: 0 }, uWavefronts: { value: 0 }, uBright: { value: 1 }, uAlphaMax: { value: 0.2 }, uLight: { value: 0 }, uArm: { value: new THREE.Vector2() } };
  const slabs = Array.from({ length: N_SLABS }, (_, i) => {
    const z = lerp(Z_SRC, Z_DET, (i + 0.5) / N_SLABS);
    const m = new THREE.Mesh(slabGeo, new THREE.ShaderMaterial({ vertexShader: slabVert, fragmentShader: slabFrag, uniforms: { ...shared, uSlabZ: { value: z } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.position.z = z; scene.add(m); return m;
  });

  // ---- particles (Pilot Wave)
  const dotGeo = new THREE.SphereGeometry(0.10, 12, 12), glowGeo = new THREE.SphereGeometry(0.23, 12, 12);
  const marks = Array.from({ length: MAX_P }, () => {
    const dot = new THREE.Mesh(dotGeo, basic({ opacity: 0.95 })), glow = new THREE.Mesh(glowGeo, basic({ opacity: 0.18, depthWrite: false }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3));
    const line = new THREE.Line(g, lineMat({ vertexColors: true, opacity: 0.7 }));
    line.frustumCulled = false;
    line.renderOrder = 1; glow.renderOrder = 2; dot.renderOrder = 3;   // over the wave
    scene.add(dot, glow, line);
    return { dot, glow, line };
  });

  // ---- the packet in flight
  let packet = null;            // { settings, runs }
  let progress = 0;             // fraction of the flight
  const worlds = createWorlds(MAX_WORLDS_SHOWN);
  let splitAt = -Infinity;
  const settingsNow = () => ({ theta: state.theta, phi: state.phi, field: state.field, magL: state.magL });
  let planeFor = '', planeAtMagnet = 0;
  function newPacket() {
    const settings = settingsNow(), key = JSON.stringify(settings);
    if (key !== planeFor) { planeFor = key; planeAtMagnet = dividingPlaneAtMagnet(settings); }
    packet = { settings, runs: Array.from({ length: state.nPart }, () => sampleRun(settings)) };
    progress = 0; state.finished = false;
    paintPaths();
  }
  const cN = new THREE.Color(), cA = new THREE.Color();
  function paintPaths() {
    packet.runs.forEach(({ path, up }, i) => {
      const { position, color } = marks[i].line.geometry.attributes;
      cN.set(pal.neutral);
      path.forEach((p, j) => {
        position.setXYZ(j, p.x, p.y, p.z);
        cA.set(up ? pal.up : pal.down).lerp(cN, 1 - clamp((j / STEPS - 0.5) / 0.115, 0, 1));
        color.setXYZ(j, cA.r, cA.g, cA.b);
      });
      position.needsUpdate = color.needsUpdate = true;
    });
  }

  function land() {
    const { settings, runs } = packet, { pP, pM } = probabilities(settings.theta, settings.phi);
    const ups = runs.map(({ path, up }) => {
      const e = path[STEPS], hit = { x: e.x, y: e.y, up };
      markHit(hit);
      if (up) state.counts.up++; else state.counts.down++;
      // Every view keeps the record of the worlds, so a change of view loses nothing.
      if (worlds.detect({ pP, pM, hit, sampleHit: (u) => sampleHit(settings, u) })) splitAt = performance.now();
      return up;
    });
    for (const w of worlds.worlds) if (w.record.length > HIT_POOL) w.record.splice(0, w.record.length - HIT_POOL);
    state.splits = worlds.splits;
    hooks.onHits?.(ups);
  }

  function clearRecord() {
    hitMarks.forEach((m) => { m.used = false; }); hitSeq = 0;
    worlds.reset(); splitAt = -Infinity;
    state.counts.up = state.counts.down = 0; state.splits = 0;
  }
  /** New settings: the record belongs to the old ones, so it is emptied. */
  function settingsChanged({ keepRecord = false } = {}) { if (!keepRecord) clearRecord(); newPacket(); }

  function advance(ms) {
    if (!state.running) return;
    progress += ms * state.speed / PERIOD_MS;
    if (progress < 1) return;
    progress = 1; land();
    if (state.autoRun) newPacket();
    else { state.finished = true; state.running = false; hooks.onFinished?.(); }
  }

  // ---- drawing
  const nudge = (x, y) => new THREE.Vector3(Math.abs(x) < 1e-3 ? 1e-3 : x, y, 0).normalize();
  function draw() {
    const { settings, runs } = packet;
    const { pP, pM } = probabilities(settings.theta, settings.phi), n = nHat(settings.phi), phi = settings.phi * Math.PI / 180;
    const pilot = state.interp === 'pilot-wave', worldsView = state.interp === 'many-worlds';
    magnet.rotation.z = -phi;                 // the local +y axis becomes n̂
    magnet.scale.z = settings.field === 'finite' ? settings.magL / POLE_D : 1;
    axisArrow.setDirection(nudge(n.x, n.y));
    axisArrow.position.z = Math.max(0.5, magnet.scale.z * POLE_D / 2 + 0.05);
    const s = nHat(settings.theta); spinArrow.setDirection(nudge(s.x, s.y));

    // the wave; after the screen has absorbed the packet nothing is left in flight
    const wave = waveAt(progress, settings);
    const grow = settings.field === 'finite' ? sigmaAt(wave.z) / SIG : wave.divided ? 1 + 0.5 * (progress - 0.5) / 0.5 : 1;
    const sigXY = state.waveWidth * grow, sigZ = state.waveWidth * 1.6;
    shared.uSigXY.value = sigXY; shared.uSigZ.value = sigZ; shared.uWz.value = wave.z;
    shared.uDivided.value = wave.divided ? 1 : 0; shared.uArm.value.set(n.x * wave.sep, n.y * wave.sep);
    shared.uPp.value = pP; shared.uPm.value = pM;
    shared.uWavefronts.value = state.waveStyle === 'wavefronts' ? 1 : 0;
    shared.uBright.value = state.waveBright; shared.uAlphaMax.value = state.waveOpacity;
    slabs.forEach((m) => { m.visible = state.showWave && !state.finished && Math.abs(m.material.uniforms.uSlabZ.value - wave.z) <= 2.2 * sigZ; });

    // Pilot Wave: dividing line, particles, paths
    const showP = pilot && state.showParticles;
    divideLine.visible = showP && Math.min(pP, pM) > 1e-9;
    divideLine.material.opacity = clamp(1.1 - Math.abs(wave.z - Z_MAG) * 0.45, 0, 0.9);
    divideLine.rotation.z = -phi;
    divideLine.position.set(n.x * planeAtMagnet, n.y * planeAtMagnet, Z_MAG);
    const at = progress * STEPS, j = Math.min(STEPS - 1, Math.floor(at)), f = at - j;
    marks.forEach(({ dot, glow, line }, i) => {
      const on = showP && i < runs.length;
      dot.visible = glow.visible = line.visible = on;
      if (!on) return;
      const { path, up } = runs[i], a = path[j], b = path[j + 1];
      dot.position.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f)); glow.position.copy(dot.position);
      cA.set(pal.neutral).lerp(cN.set(up ? pal.up : pal.down), clamp((progress - 0.5) / 0.12, 0, 1));
      dot.material.color.copy(cA); glow.material.color.copy(cA);
      line.geometry.setDrawRange(0, Math.ceil(at) + 1);
    });

    // in Many Worlds the hits belong to one world each and are drawn per picture
    hitMarks.forEach((m) => { m.ring.visible = m.dot.visible = m.used && !worldsView; });
    renderer.render(scene, camera);
    mwCanvas.style.display = worldsView ? 'block' : 'none';
    if (worldsView) drawWorlds(performance.now(), n);
  }

  const proj = new THREE.Vector3();
  function drawWorlds(now, n) {
    const gl = renderer.domElement, W = gl.width, H = gl.height, c = mwCtx, k = W / Math.max(1, host.clientWidth);
    const px = (x, y, z) => { proj.set(x, y, z).project(camera); return [(proj.x + 1) / 2 * W, (1 - proj.y) / 2 * H]; };
    const { worlds: list, level, parentLevel, splits } = worlds;
    const t0 = clamp((now - splitAt) / SPLIT_MS, 0, 1), t = t0 * t0 * (3 - 2 * t0);
    const area = (lv) => (lv === 0 ? { x: 0, y: 0, w: W, h: H } : { x: 8 * k, y: 40 * k, w: W - 16 * k, h: H - 48 * k });
    // the part of the scene every picture must show: the magnet and the screen
    const box = [];
    for (const q of [-1, 1]) for (const e of [-1, 1]) {
      box.push(px(2.7 * q, 2.7 * e, Z_DET));
      box.push(px(n.x * 3.7 * q + n.y * 1.1 * e, n.y * 3.7 * q - n.x * 1.1 * e, Z_MAG));
    }
    const xs = box.map((b) => b[0]), ys = box.map((b) => b[1]);
    let x0 = clamp(Math.min(...xs), 0, W), x1 = clamp(Math.max(...xs), 0, W), y0 = clamp(Math.min(...ys), 0, H), y1 = clamp(Math.max(...ys), 0, H);
    if (x1 - x0 < 0.15 * W || y1 - y0 < 0.15 * H) { x0 = 0; x1 = W; y0 = 0; y1 = H; }   // zoomed or moved away
    const sc = { w: W, h: H, x0, x1, y0, y1 }, R = 0.2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = pal.page; c.fillRect(0, 0, W, H);
    for (const w of list) {
      const b = tileRect(area(level), level, w.col, w.row, sc);
      if (t < 1 && w.from) {
        const a = tileRect(area(parentLevel), parentLevel, w.from.col, w.from.row, sc);
        for (const q of ['x', 'y', 'w', 'h', 'sx', 'sy', 'crop', 'cropH']) b[q] = a[q] + (b[q] - a[q]) * t;
      }
      c.save();
      c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip();
      c.drawImage(gl, b.sx, b.sy, b.crop, b.cropH, b.x, b.y, b.w, b.h);
      const s = b.w / b.crop, big = clamp(0.5 / s, 1, 1.7);   // keep hits visible in small pictures
      c.translate(b.x - b.sx * s, b.y - b.sy * b.h / b.cropH); c.scale(s, b.h / b.cropH);
      for (const h of w.record) {
        const o = px(h.x, h.y, Z_DET), u = px(h.x + R * big, h.y, Z_DET), v = px(h.x, h.y + R * big, Z_DET), cols = h.up ? pal.hitUp : pal.hitDown;
        for (const [f, col] of [[1, cols[0]], [0.36, cols[1]]]) {
          c.save();
          c.transform((u[0] - o[0]) * f, (u[1] - o[1]) * f, (v[0] - o[0]) * f, (v[1] - o[1]) * f, o[0], o[1]);
          c.beginPath(); c.arc(0, 0, 1, 0, 2 * Math.PI); c.restore();
          c.fillStyle = col; c.fill();
        }
      }
      c.restore();
      if (level) {
        c.lineWidth = (w.actual ? 2.5 : 1) * k; c.strokeStyle = w.actual ? pal.followed : pal.frame;
        c.strokeRect(b.x, b.y, b.w, b.h);
      }
    }
    c.fillStyle = pal.label; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${18 * k}px Inter, Arial, sans-serif`;
    c.fillText(`Worlds: ${formatWorlds(splits)}${splits > 4 ? `  (${list.length} shown)` : ''}`, W / 2, 21 * k);
  }

  // ---- theme
  function setTheme(name) {
    pal = THEMES[name] || THEMES.dark;
    renderer.setClearColor(pal.clear, 1);
    beam.material.color.set(pal.beam);
    plate.material.color.set(pal.screen); plate.material.opacity = pal.screenOpacity;
    border.material.color.set(pal.border); crossMat.color.set(pal.cross);
    edgeMat.color.set(pal.edge); divideLine.material.color.set(pal.divide);
    spinArrow.setColor(pal.spin); axisArrow.setColor(pal.axis);
    hitMarks.forEach(paintHit);
    shared.uLight.value = name === 'light' ? 1 : 0;
    slabs.forEach((m) => { m.material.blending = pal.blending; m.material.needsUpdate = true; });
    paintPaths();
  }

  // ---- pointer, wheel, keys
  const pointers = new Map(); let pinch = 0;
  host.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;      // the resize grip
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey });
    host.setPointerCapture(e.pointerId); pinch = 0;
  });
  host.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (pointers.size > 1) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) cam.camR = clamp(cam.camR * pinch / d, 2, 45);
      pinch = d;
    } else if (p.pan) {
      const fwd = new THREE.Vector3().subVectors(cam.target, camera.position).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      cam.target.addScaledVector(right, -dx * cam.camR * 0.001).addScaledVector(up, dy * cam.camR * 0.001);
    } else { cam.camTheta -= dx * 0.007; cam.camPhi = clamp(cam.camPhi + dy * 0.007, -1.5, 1.5); }
    turned();
  });
  const release = (e) => { pointers.delete(e.pointerId); pinch = 0; };
  host.addEventListener('pointerup', release); host.addEventListener('pointercancel', release);
  host.addEventListener('contextmenu', (e) => e.preventDefault());
  host.addEventListener('wheel', (e) => { e.preventDefault(); cam.camR = clamp(cam.camR * (e.deltaY > 0 ? 1.12 : 0.89), 2, 45); turned(); }, { passive: false });
  host.addEventListener('keydown', (e) => {
    if (e.target !== host) return;
    const turn = { ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
    if (turn) { cam.camTheta += turn[0]; cam.camPhi = clamp(cam.camPhi + turn[1], -1.5, 1.5); turned(); }
    else if (e.key === '+' || e.key === '=') { cam.camR = clamp(cam.camR * 0.89, 2, 45); turned(); }
    else if (e.key === '-') { cam.camR = clamp(cam.camR * 1.12, 2, 45); turned(); }
    else if (e.key === 'Home') hooks.onFirstView?.();
    else return;
    e.preventDefault();
  });

  newPacket(); setTheme(theme); resize();
  let last = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = Math.min(100, now - last); last = now;
    if (!host.clientWidth) return;              // another tab of the app is open
    advance(ms); draw();
  }
  requestAnimationFrame((now) => { last = now; frame(now); });

  return {
    newPacket, clearRecord, settingsChanged, setTheme, setCamera, advance, draw, worlds,
    visibleCanvases: () => [state.interp === 'many-worlds' ? mwCanvas : renderer.domElement],
    get progress() { return progress; }, set progress(v) { progress = v; },
    get packet() { return packet; },
  };
}

/** 2^splits, in full up to 8,192 and then as a power of ten. */
export function formatWorlds(splits) {
  if (splits < 14) return (2 ** splits).toLocaleString('en-US');
  const log10 = splits * Math.log10(2); let e = Math.floor(log10), m = (10 ** (log10 - e)).toFixed(2);
  if (m === '10.00') { m = '1.00'; e++; }
  return `${m} × 10${String(e).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`;
}
