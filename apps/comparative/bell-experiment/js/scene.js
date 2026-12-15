// Bell Experiment: the 3D scene. Port of the three.js part of the published React app
// (bell.jsx) to a plain module. The model itself is in bell-engine.js.
import * as THREE from 'three';
import {
  SIG, KICK, STEPS, PERIOD, Z_DET, Z_DET_FAR, MAG_OFFSET, DIST_MIN, DIST_MAX,
  lerp, clamp, nHat, sampleRun, firstSide, conditionalWeights,
} from './bell-engine.js?v=2.0.0';

// 36 slabs over the default 14 units, as in the published app; the stacks now reach DIST_MAX.
const N_SLABS = 52;
const SLAB_H = 2.8;
const K_WAVE = 3.2;
const N_HITS = 60;

// Colours of the two outcomes follow the magnet's own angle: cyan / violet at 0 degrees,
// lime / red-orange at 90 degrees, back to the first pair at 180 degrees.
const COLOR_0_UP = new THREE.Color(0x00ccff);
const COLOR_0_DN = new THREE.Color(0xcc44ff);
const COLOR_90_UP = new THREE.Color(0x88ff44);
const COLOR_90_DN = new THREE.Color(0xff4422);
export function axisColors(phiDeg) {
  const mix = Math.sin((phiDeg % 180) * Math.PI / 180);
  return { up: COLOR_0_UP.clone().lerp(COLOR_90_UP, mix), dn: COLOR_0_DN.clone().lerp(COLOR_90_DN, mix) };
}

const PALETTES = {
  dark: { clear: 0x07101e, neutral: new THREE.Color(1, 1, 1), axis: 0x1a3a6e, source: 0xffffff, ring: 0xaaddff, link: 0xffee88, blending: THREE.AdditiveBlending, colorGain: 1 },
  light: { clear: 0xf6f9fb, neutral: new THREE.Color(0.20, 0.29, 0.37), axis: 0x7f97a8, source: 0x22323f, ring: 0x3f6f8f, link: 0xb07a00, blending: THREE.NormalBlending, colorGain: 2.4 },
};

const slabVert = `
  varying vec2 vUv; varying vec3 vPos;
  void main(){ vUv=uv; vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;
// uIsPost: 0 = one packet before the magnet, 1 = two branches, 2 = only the up branch,
// 3 = only the down branch.
const slabFrag = `
  uniform float uSigXY, uSigZ;
  uniform float uCUpX, uCUpY, uCDnX, uCDnY;
  uniform float uWz, uSlabZ;
  uniform float uIsPost;
  uniform float uBright, uAlphaMax, uGain;
  uniform float uAmpUp, uAmpDown;
  uniform vec3 uPreColor;
  uniform vec3 uColorUp;
  uniform vec3 uColorDn;
  varying vec2 vUv; varying vec3 vPos;

  float g2(float x,float y,float cx,float cy,float s){
    float dx=(x-cx)/s, dy=(y-cy)/s;
    return exp(-0.5*(dx*dx+dy*dy));
  }
  float gz(float z,float cz,float sz){ float d=(z-cz)/sz; return exp(-0.5*d*d); }

  void main(){
    float x=vPos.x, y=vPos.y, z=uSlabZ;
    float gzV=gz(z,uWz,uSigZ);
    float phase=cos(${K_WAVE.toFixed(1)}*(z-uWz));
    float cp=phase*0.5+0.5;

    vec3 col; float dens;
    vec2 uvC=vUv-0.5;
    float vig=1.0-smoothstep(0.38,0.50,length(uvC));

    if(uIsPost < 0.5){
      float g=g2(x,y,0.0,0.0,uSigXY);
      dens=g*gzV;
      col=uPreColor*mix(0.68,1.0,cp);
    } else if(uIsPost < 1.5){
      float gUp=g2(x,y,uCUpX,uCUpY,uSigXY)*uAmpUp;
      float gDn=g2(x,y,uCDnX,uCDnY,uSigXY)*uAmpDown;
      dens=max(gUp,gDn)*gzV;
      float tp=gUp/(gUp+gDn+1e-6);
      vec3 cUp=mix(uColorUp*0.12, uColorUp, cp);
      vec3 cDn=mix(uColorDn*0.12, uColorDn, cp);
      col=mix(cDn,cUp,tp);
    } else if(uIsPost < 2.5){
      float gUp=g2(x,y,uCUpX,uCUpY,uSigXY);
      dens=gUp*gzV;
      col=mix(uColorUp*0.12, uColorUp, cp);
    } else {
      float gDn=g2(x,y,uCDnX,uCDnY,uSigXY);
      dens=gDn*gzV;
      col=mix(uColorDn*0.12, uColorDn, cp);
    }

    if(dens<0.08) discard;
    float d2=dens*dens;
    float alpha=d2*vig*uBright*7.0;
    alpha=clamp(alpha,0.0,uAlphaMax);
    if(alpha<0.005) discard;
    gl_FragColor=vec4(col*(0.5+0.5*dens)*uBright*uGain, alpha);
  }
`;

// state: the app's mutable state (see app.js). hooks: { onCounts, onDistances, onFinished, onFrame }.
export function createBellScene({ host, state, hooks = {}, theme = 'dark' }) {
  let palette = PALETTES[theme] || PALETTES.dark;

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(palette.clear, 1);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
  renderer.domElement.setAttribute('aria-label', 'Bell experiment: source, two Stern–Gerlach magnets and two screens');
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const sun = new THREE.DirectionalLight(0x88aaff, 0.8);
  sun.position.set(3, 5, 3);
  scene.add(sun);

  const CAM0 = { r: 29, theta: -0.3, phi: 0.18 };
  const cam = { ...CAM0, target: new THREE.Vector3(0, 0, 0) };
  function resize() {
    const w = host.clientWidth || 700, h = host.clientHeight || 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  function updateCam() {
    camera.position.set(
      cam.target.x + cam.r * Math.sin(cam.theta) * Math.cos(cam.phi),
      cam.target.y + cam.r * Math.sin(cam.phi),
      cam.target.z + cam.r * Math.cos(cam.theta) * Math.cos(cam.phi),
    );
    camera.lookAt(cam.target);
  }
  updateCam();

  // ---- fixed parts: beam axis, source
  const axisLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -Z_DET - 0.5), new THREE.Vector3(0, 0, Z_DET + 0.5)]),
    new THREE.LineBasicMaterial({ color: palette.axis, transparent: true, opacity: 0.35 }),
  );
  scene.add(axisLine);
  const srcMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), new THREE.MeshBasicMaterial({ color: palette.source }));
  scene.add(srcMesh);
  const ring = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(Array.from({ length: 65 }, (_, i) => {
      const a = i / 64 * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0);
    })),
    new THREE.LineBasicMaterial({ color: palette.ring, transparent: true, opacity: 0.5 }),
  );
  scene.add(ring);

  // ---- screens
  function makeDetector(zPos, color) {
    const grp = new THREE.Group();
    grp.position.z = zPos;
    grp.add(new THREE.Mesh(
      new THREE.PlaneGeometry(4, 4),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false }),
    ));
    grp.add(new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2, -2, 0), new THREE.Vector3(2, -2, 0), new THREE.Vector3(2, 2, 0), new THREE.Vector3(-2, 2, 0)]),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 }),
    ));
    [[[-1.6, 0], [1.6, 0]], [[0, -1.6], [0, 1.6]]].forEach(([a, b]) => {
      grp.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a, 0), new THREE.Vector3(...b, 0)]),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.25 }),
      ));
    });
    scene.add(grp);
    return grp;
  }
  const COLOR_A = 0x44ddff, COLOR_B = 0xff9966;
  const detA = makeDetector(-Z_DET, COLOR_A);
  const detB = makeDetector(Z_DET, COLOR_B);

  // ---- line that marks the moment the first detector fires (optional cue)
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 1.8, -Z_DET, 0, 1.8, Z_DET]), 3));
  const link = new THREE.Line(linkGeo, new THREE.LineBasicMaterial({ color: palette.link, transparent: true, opacity: 0, depthWrite: false }));
  scene.add(link);

  // ---- Stern-Gerlach magnets: flat pole on the "up" side, wedge pole on the "down" side.
  // The group is rotated about z so that its local +y is the measurement axis.
  function makeMagnet(yokeColor) {
    const grp = new THREE.Group();
    const W = 1.6, H = 0.5, D = 0.42, GAP = 0.52;
    const yOff = GAP / 2 + H / 2;
    const poles = { up: [], dn: [] };

    const boxGeo = new THREE.BoxGeometry(W * 1.05, H, D);
    const upMesh = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.88 }));
    upMesh.position.y = yOff; grp.add(upMesh); poles.up.push(upMesh.material);
    const upEdges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 }));
    upEdges.position.y = yOff; grp.add(upEdges); poles.up.push(upEdges.material);

    const wedgeGeo = new THREE.BufferGeometry();
    wedgeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, H / 2, -D / 2, -W / 2, -H / 2, -D / 2, W / 2, -H / 2, -D / 2,
      0, H / 2, D / 2, -W / 2, -H / 2, D / 2, W / 2, -H / 2, D / 2,
    ]), 3));
    wedgeGeo.setIndex([0, 2, 1, 3, 4, 5, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2]);
    wedgeGeo.computeVertexNormals();
    const dnMesh = new THREE.Mesh(wedgeGeo, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
    dnMesh.position.y = -yOff; grp.add(dnMesh); poles.dn.push(dnMesh.material);
    const dnEdges = new THREE.LineSegments(new THREE.EdgesGeometry(wedgeGeo), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 }));
    dnEdges.position.y = -yOff; grp.add(dnEdges); poles.dn.push(dnEdges.material);

    const yokeGeo = new THREE.BoxGeometry(0.14, GAP + H * 2.1, D * 0.9);
    const yokeMat = new THREE.MeshLambertMaterial({ color: yokeColor, transparent: true, opacity: 0.55 });
    [-W / 2 - 0.14, W / 2 + 0.14].forEach((x) => { const m = new THREE.Mesh(yokeGeo, yokeMat); m.position.x = x; grp.add(m); });

    const lineColor = new THREE.Color(yokeColor).multiplyScalar(0.65);
    for (let i = 0; i < 6; i++) {
      const y = -GAP * 0.48 + (i / 5) * GAP * 0.96;
      const half = W * 0.52 * (1 - 0.15 * Math.abs((i - 2.5) / 2.5));
      grp.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-half, y, -D * 0.55), new THREE.Vector3(half, y, -D * 0.55)]),
        new THREE.LineBasicMaterial({ color: lineColor, transparent: true, opacity: 0.5 }),
      ));
    }
    grp.add(new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, yOff + H * 0.85, 0), 1.3, yokeColor, 0.32, 0.18));

    grp.userData.setPoleColors = (up, dn) => {
      poles.up.forEach((m) => m.color.copy(up));
      poles.dn.forEach((m) => m.color.copy(dn));
    };
    scene.add(grp);
    return grp;
  }
  const magA = makeMagnet(COLOR_A);
  const magB = makeMagnet(COLOR_B);

  // ---- marks left on the screens
  function makeHitPool(detGrp) {
    const splashes = [], dots = [];
    for (let i = 0; i < N_HITS; i++) {
      const s = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.20, 20),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide }));
      detGrp.add(s); detGrp.add(d); splashes.push(s); dots.push(d);
    }
    let count = 0;
    return {
      add(x, y, color) {
        const i = count % N_HITS;
        splashes[i].position.set(x, y, 0.01); splashes[i].material.color.set(color); splashes[i].material.opacity = 0.7;
        dots[i].position.set(x, y, 0.02); dots[i].material.color.set(color); dots[i].material.opacity = 0.95;
        count++;
      },
      clear() { splashes.forEach((m) => { m.material.opacity = 0; }); dots.forEach((m) => { m.material.opacity = 0; }); count = 0; },
    };
  }
  const hitsA = makeHitPool(detA);
  const hitsB = makeHitPool(detB);

  // ---- wave packets: stacks of transparent slabs, shaded with the two branches
  const baseUniforms = {
    uSigXY: { value: SIG * 1.1 }, uSigZ: { value: SIG * 1.5 },
    uCUpX: { value: 0 }, uCUpY: { value: 0 }, uCDnX: { value: 0 }, uCDnY: { value: 0 },
    uWz: { value: 0 }, uSlabZ: { value: 0 }, uIsPost: { value: 0 },
    uBright: { value: 0.55 }, uAlphaMax: { value: 0.32 }, uGain: { value: 1 },
    uAmpUp: { value: 1 }, uAmpDown: { value: 1 },
    uPreColor: { value: new THREE.Color(0xffffff) },
    uColorUp: { value: new THREE.Color(0xffffff) },
    uColorDn: { value: new THREE.Color(0xffffff) },
  };
  const slabGeo = new THREE.PlaneGeometry(SLAB_H * 2, SLAB_H * 2, 1, 1);
  function makeSlabStack(zFrom, zTo) {
    return Array.from({ length: N_SLABS }, (_, i) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: slabVert, fragmentShader: slabFrag,
        uniforms: THREE.UniformsUtils.clone(baseUniforms),
        transparent: true, depthWrite: false, blending: palette.blending, side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(slabGeo, mat);
      const z = zFrom + (i + 0.5) / N_SLABS * (zTo - zFrom);
      mesh.position.z = z;
      mat.uniforms.uSlabZ.value = z;
      scene.add(mesh);
      return mesh;
    });
  }
  // The stacks cover the largest distance a screen can be moved to.
  const slabsA = makeSlabStack(-DIST_MAX, -0.3);
  const slabsB = makeSlabStack(0.3, DIST_MAX);

  // ---- Pilot Wave: one particle per side, with its path
  function makeParticle() {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.10, 10, 10), new THREE.MeshBasicMaterial({ color: 0xaaddff, transparent: true, opacity: 0 }));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshBasicMaterial({ color: 0xaaddff, transparent: true, opacity: 0, depthWrite: false }));
    const pos = new Float32Array((STEPS + 1) * 3), col = new Float32Array((STEPS + 1) * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5 }));
    line.frustumCulled = false;
    scene.add(dot); scene.add(glow); scene.add(line);
    return { dot, glow, pos, col, geo, line };
  }
  const partA = makeParticle();
  const partB = makeParticle();

  // ---- the pair in flight
  let run = null;
  const cycle = { collapsed: false, outcomeA: null, outcomeB: null, hitFired: [false, false], hitRegistered: [false, false], flash: 0, flashFrom: 'A' };

  function uploadPaths() {
    if (!run) return;
    const cA = axisColors(state.phiA), cB = axisColors(state.phiB);
    const n = palette.neutral;
    [[run.A, partA, run.first !== 'A', cA], [run.B, partB, run.first !== 'B', cB]].forEach(([traj, part, isSecond, colors]) => {
      const end = traj.isUp ? colors.up : colors.dn;
      const splitStep = isSecond ? run.collapseStep : Math.round(STEPS * 0.5);
      traj.pts.forEach((p, j) => {
        part.pos[j * 3] = p.x; part.pos[j * 3 + 1] = p.y; part.pos[j * 3 + 2] = p.z;
        const t = clamp((j - splitStep) / 20, 0, 1);
        part.col[j * 3] = lerp(n.r, end.r, t); part.col[j * 3 + 1] = lerp(n.g, end.g, t); part.col[j * 3 + 2] = lerp(n.b, end.b, t);
      });
      part.geo.attributes.position.needsUpdate = true;
      part.geo.attributes.color.needsUpdate = true;
      part.geo.setDrawRange(0, traj.pts.length);
    });
  }
  function newPair() {
    run = sampleRun({ phiA: state.phiA, phiB: state.phiB, detDistA: state.detDistA, detDistB: state.detDistB });
    cycle.collapsed = false; cycle.outcomeA = null; cycle.outcomeB = null; cycle.flash = 0;
    cycle.hitFired[0] = cycle.hitFired[1] = false;
    cycle.hitRegistered[0] = cycle.hitRegistered[1] = false;
    uploadPaths();
  }
  // Start again from the source with a new pair (used when a setting changes).
  function restartPair() {
    state.tick = Math.floor(state.tick / PERIOD) * PERIOD;
    state.finished = false;
    newPair();
  }
  newPair();

  // ---- pointer: drag a screen along the beam, drag elsewhere to orbit, wheel to zoom
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let draggingDet = null, dragStartX = 0, dragStartDist = 0, orbit = null;
  function screenDxToWorldDz(dx) {
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(cam.target, camera.position).normalize(), new THREE.Vector3(0, 1, 0)).normalize();
    const unitsPerPx = 2 * cam.r * Math.tan(camera.fov * Math.PI / 360) / (host.clientWidth || 1);
    return right.z * dx * unitsPerPx * 3.5;
  }
  function hitTest(e) {
    const rect = host.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([detA.children[0], detB.children[0]], false);
    if (!hits.length) return null;
    return hits[0].object.parent === detA ? 'A' : 'B';
  }
  function onDown(e) {
    if ((e.button ?? 0) === 0) {
      const which = hitTest(e);
      if (which) {
        draggingDet = which; dragStartX = e.clientX;
        dragStartDist = which === 'A' ? state.detDistA : state.detDistB;
        host.setPointerCapture(e.pointerId); host.style.cursor = 'ew-resize';
        return;
      }
    }
    orbit = { btn: e.button ?? 0, x: e.clientX, y: e.clientY };
    host.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (draggingDet) {
      const dz = screenDxToWorldDz(e.clientX - dragStartX);
      const d = clamp(dragStartDist + (draggingDet === 'A' ? -1 : 1) * dz, DIST_MIN, DIST_MAX);
      api.setDistance(draggingDet, Math.round(d * 10) / 10);
      return;
    }
    if (!orbit) { host.style.cursor = hitTest(e) ? 'ew-resize' : 'grab'; return; }
    const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y;
    orbit.x = e.clientX; orbit.y = e.clientY;
    if (orbit.btn === 0) {
      cam.theta -= dx * 0.007;
      cam.phi = clamp(cam.phi + dy * 0.007, -1.2, 1.2);
    } else {
      const fwd = new THREE.Vector3().subVectors(cam.target, camera.position).normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      cam.target.addScaledVector(right, -dx * cam.r * 0.001);
      cam.target.addScaledVector(up, dy * cam.r * 0.001);
    }
    updateCam();
  }
  function onUp(e) {
    draggingDet = null; orbit = null;
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    host.style.cursor = 'grab';
  }
  function onWheel(e) {
    e.preventDefault();
    cam.r = clamp(cam.r * (e.deltaY > 0 ? 1.10 : 0.91), 3, 50);
    updateCam();
  }
  const onContext = (e) => e.preventDefault();
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);
  host.addEventListener('wheel', onWheel, { passive: false });
  host.addEventListener('contextmenu', onContext);
  host.style.cursor = 'grab';

  // ---- one frame
  function updateSlabs(slabs, wZ, phi, outcome, particleFrac, thisMeasured, ampUp, ampDown, detDist, colors, partnerOutcome, partnerColors) {
    const splitFrac = (detDist - MAG_OFFSET) / detDist;
    const post = particleFrac > splitFrac ? (particleFrac - splitFrac) / (1 - splitFrac) : 0;
    const sep = post * KICK;
    const sigXY = SIG * (1 + post * 0.4);
    const nn = nHat(phi);
    let isPost = 0, aUp = 1, aDn = 1;
    if (particleFrac >= splitFrac) {
      if (thisMeasured && outcome !== null) isPost = outcome === 1 ? 2 : 3;
      else { isPost = 1; aUp = ampUp; aDn = ampDown; }
    }
    slabs.forEach((mesh) => {
      if (!state.showWave) { mesh.visible = false; return; }
      const u = mesh.material.uniforms;
      u.uColorUp.value.copy(colors.up);
      u.uColorDn.value.copy(colors.dn);
      // Once the first detector has fired, the packet still in flight takes the colour
      // opposite to the first result.
      if (cycle.collapsed && !thisMeasured) u.uPreColor.value.copy(partnerOutcome === 1 ? partnerColors.dn : partnerColors.up);
      else u.uPreColor.value.copy(palette.neutral);
      u.uSigXY.value = sigXY;
      u.uCUpX.value = nn.x * sep; u.uCUpY.value = nn.y * sep;
      u.uCDnX.value = -nn.x * sep; u.uCDnY.value = -nn.y * sep;
      u.uWz.value = wZ;
      u.uIsPost.value = isPost;
      u.uBright.value = 0.55 * state.waveBright;
      u.uAlphaMax.value = Math.min(0.32 * state.waveBright * (palette === PALETTES.light ? 1.6 : 1), 0.95);
      u.uGain.value = palette.colorGain;
      u.uAmpUp.value = aUp; u.uAmpDown.value = aDn;
      mesh.visible = true;
    });
  }

  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  let raf = 0, lastTime = 0, disposed = false;
  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 1 / 60;
    lastTime = now;
    if (state.running) advance(state.speed * dt * 60);
    draw();
  }
  // Advance the clock by `ticks` (one tick is 1/60 s at speed 1).
  function advance(ticks) {
    const before = Math.floor(state.tick / PERIOD);
    state.tick += ticks;
    if (Math.floor(state.tick / PERIOD) !== before) {
      if (state.autoRun) newPair();
      else {
        // One pair per Start: hold the last frame of this pair.
        state.tick = (before + 1) * PERIOD - 1e-6;
        state.running = false;
        state.finished = true;
        hooks.onFinished?.();
      }
    }
  }
  function draw() {
    const frac = (state.tick % PERIOD) / PERIOD;
    const { detDistA, detDistB } = state;
    const travel = Math.max(detDistA, detDistB) * frac;
    const tIdxA = clamp(Math.round(Math.min(travel, detDistA) / detDistA * STEPS), 0, STEPS);
    const tIdxB = clamp(Math.round(Math.min(travel, detDistB) / detDistB * STEPS), 0, STEPS);
    const firstFired = travel >= Math.min(detDistA, detDistB);
    const secondFired = travel >= Math.max(detDistA, detDistB) * 0.99;
    const firstIsA = run.first === 'A';

    if (firstFired && !cycle.collapsed) {
      cycle.collapsed = true;
      cycle.flash = state.showNLCue ? 1 : 0;
      cycle.flashFrom = run.first;
      cycle.outcomeA = run.A.isUp ? 1 : -1;
      cycle.outcomeB = run.B.isUp ? 1 : -1;
      state.counts[run.key]++;
      hooks.onCounts?.(state.counts);
    }
    const { collapsed, outcomeA, outcomeB } = cycle;

    detA.position.z = -detDistA;
    detB.position.z = detDistB;
    const colorsA = axisColors(state.phiA), colorsB = axisColors(state.phiB);
    magA.position.z = -(detDistA - MAG_OFFSET);
    magA.rotation.z = -state.phiA * Math.PI / 180;
    magB.position.z = detDistB - MAG_OFFSET;
    magB.rotation.z = -state.phiB * Math.PI / 180;
    magA.userData.setPoleColors(colorsA.up, colorsA.dn);
    magB.userData.setPoleColors(colorsB.up, colorsB.dn);
    const reach = Math.max(detDistA, detDistB) + 0.5;
    const ap = axisLine.geometry.attributes.position.array;
    ap[2] = -reach; ap[5] = reach; axisLine.geometry.attributes.position.needsUpdate = true;

    // optional cue: a line from the detector that fired to the packet still in flight
    {
      const p = link.geometry.attributes.position.array;
      p[0] = 0; p[1] = 1.8; p[2] = cycle.flashFrom === 'A' ? -detDistA : detDistB;
      p[3] = 0; p[4] = 0.6; p[5] = cycle.flashFrom === 'A' ? Math.min(travel, detDistB) : -Math.min(travel, detDistA);
      link.geometry.attributes.position.needsUpdate = true;
      link.material.opacity = state.showNLCue ? Math.min(0.9, cycle.flash * 0.8) : 0;
    }

    const fracA = Math.min(travel, detDistA) / detDistA;
    const fracB = Math.min(travel, detDistB) / detDistB;
    const measuredA = firstIsA ? collapsed : secondFired;
    const measuredB = firstIsA ? secondFired : collapsed;
    let ampUpA = 1, ampDownA = 1, ampUpB = 1, ampDownB = 1;
    if (collapsed && state.interp === 'orthodox') {
      const w = conditionalWeights(state.phiA, state.phiB, firstIsA ? outcomeA : outcomeB);
      if (firstIsA) { ampUpB = w.up; ampDownB = w.down; } else { ampUpA = w.up; ampDownA = w.down; }
    }
    updateSlabs(slabsA, -Math.min(travel, detDistA), state.phiA, outcomeA, fracA, measuredA, ampUpA, ampDownA, detDistA, colorsA, outcomeB, colorsB);
    updateSlabs(slabsB, Math.min(travel, detDistB), state.phiB, outcomeB, fracB, measuredB, ampUpB, ampDownB, detDistB, colorsB, outcomeA, colorsA);

    // Pilot Wave: the particles
    const showP = state.showParticles && state.interp === 'pilot-wave';
    [
      [run.A, partA, hitsA, tIdxA, 0, colorsA, measuredA, outcomeB, colorsB, detDistA],
      [run.B, partB, hitsB, tIdxB, 1, colorsB, measuredB, outcomeA, colorsA, detDistB],
    ].forEach(([traj, part, pool, tIdx, key, colors, thisMeasured, partnerOutcome, partnerColors, dist]) => {
      part.dot.visible = part.glow.visible = part.line.visible = showP;
      if (!showP) return;
      const magnetStep = Math.round((dist - MAG_OFFSET) / dist * STEPS);
      let color;
      if (tIdx >= magnetStep || thisMeasured) color = traj.isUp ? colors.up : colors.dn;
      else if (collapsed && !thisMeasured) color = partnerOutcome === 1 ? partnerColors.dn : partnerColors.up;
      else color = palette.neutral;
      const pt = traj.pts[Math.min(tIdx, STEPS)];
      part.dot.position.set(pt.x, pt.y, pt.z);
      part.glow.position.set(pt.x, pt.y, pt.z);
      part.dot.material.color.copy(color); part.glow.material.color.copy(color);
      part.dot.material.opacity = 0.95; part.glow.material.opacity = 0.18;
      part.geo.setDrawRange(0, tIdx + 1);
      if (tIdx >= STEPS - 1 && !cycle.hitRegistered[key]) {
        cycle.hitRegistered[key] = true;
        const end = traj.pts[STEPS];
        pool.add(end.x, end.y, color.getHex());
      }
    });

    // Orthodox: a mark on each screen when its detector fires
    if (state.interp === 'orthodox') {
      const jitter = () => (Math.random() - 0.5) * SIG * 0.9;
      const mark = (side) => {
        const oc = side === 'A' ? outcomeA : outcomeB;
        const nn = nHat(side === 'A' ? state.phiA : state.phiB);
        const colors = side === 'A' ? colorsA : colorsB;
        (side === 'A' ? hitsA : hitsB).add(nn.x * KICK * oc + jitter(), nn.y * KICK * oc + jitter(), (oc === 1 ? colors.up : colors.dn).getHex());
      };
      if (collapsed && !cycle.hitFired[0]) { cycle.hitFired[0] = true; mark(run.first); }
      if (secondFired && !cycle.hitFired[1]) { cycle.hitFired[1] = true; mark(firstIsA ? 'B' : 'A'); }
    }

    renderer.render(scene, camera);

    // where the two screens are on the page, for the labels
    const w = host.clientWidth || 1;
    detA.getWorldPosition(tmpA); detB.getWorldPosition(tmpB);
    hooks.onFrame?.({
      xA: (tmpA.project(camera).x * 0.5 + 0.5) * w,
      xB: (tmpB.project(camera).x * 0.5 + 0.5) * w,
      flash: state.showNLCue ? cycle.flash : 0,
      flashFrom: cycle.flashFrom,
      first: firstSide(detDistA, detDistB),
    });
    if (cycle.flash > 0 && state.running) cycle.flash *= 0.965;
  }

  const api = {
    canvas: renderer.domElement,
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    // the setting changed: empty the record and start a new pair from the source
    settingsChanged() { api.clearRecord(); restartPair(); },
    clearRecord() {
      state.counts.pp = state.counts.pm = state.counts.mp = state.counts.mm = 0;
      hitsA.clear(); hitsB.clear();
      hooks.onCounts?.(state.counts);
    },
    reset() { state.tick = 0; state.finished = false; api.clearRecord(); newPair(); },
    // after a pair has finished with auto-rerun off: begin the next pair on Start
    nextPair() { state.tick = Math.ceil(state.tick / PERIOD) * PERIOD; state.finished = false; newPair(); },
    setDistance(side, value) {
      const v = clamp(value, DIST_MIN, DIST_MAX);
      if (side === 'A') { if (state.detDistA === v) return; state.detDistA = v; } else { if (state.detDistB === v) return; state.detDistB = v; }
      api.settingsChanged();
      hooks.onDistances?.({ A: state.detDistA, B: state.detDistB });
    },
    setTheme(name) {
      palette = PALETTES[name] || PALETTES.dark;
      renderer.setClearColor(palette.clear, 1);
      axisLine.material.color.set(palette.axis);
      srcMesh.material.color.set(palette.source);
      ring.material.color.set(palette.ring);
      link.material.color.set(palette.link);
      [...slabsA, ...slabsB].forEach((m) => { m.material.blending = palette.blending; m.material.needsUpdate = true; });
      uploadPaths();
    },
    resetCamera() { Object.assign(cam, CAM0); cam.target.set(0, 0, 0); updateCam(); },
    // for tests: advance by a number of ticks and draw once, without the clock
    step(ticks) { advance(ticks); draw(); },
    currentPair: () => run,
    dispose() {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect();
      host.removeEventListener('pointerdown', onDown); host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerup', onUp); host.removeEventListener('pointercancel', onUp);
      host.removeEventListener('wheel', onWheel); host.removeEventListener('contextmenu', onContext);
      renderer.dispose(); renderer.domElement.remove();
    },
  };
  return api;
}
