// Bell Experiment: the 3D scene. Port of the three.js part of the published React app
// (bell.jsx) to a plain module. The model itself is in bell-engine.js.
import * as THREE from 'three';
import {
  STEPS, PERIOD, Z_DET, MAG_OFFSET, DIST_MIN, DIST_MAX,
  lerp, clamp, nHat, sampleRun, conditionalWeights, conditionalAt, pairState, SIG,
} from './bell-engine.js?v=2.22.0';

// 36 slabs over the default 14 units, as in the published app; the stacks now reach DIST_MAX.
const N_SLABS = 104;
const SLAB_H = 2.8;
const K_WAVE = 3.2;
// Length of the drawn packet along the beam (display only; the model has no longitudinal width).
const PACKET_LEN = 0.75;
const N_HITS = 60;

// Colours of the two results follow the magnet's own angle: cyan / violet at 0 degrees,
// amber / blue at 90 degrees, back to the first pair at 180 degrees.
const COLOR_0_UP = new THREE.Color(0x00ccff);
const COLOR_0_DN = new THREE.Color(0xcc44ff);
// 90°: amber and blue (was lime and red, which readers with red-green colour vision confuse).
const COLOR_90_UP = new THREE.Color(0xffb000);
const COLOR_90_DN = new THREE.Color(0x3d7bff);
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

    // The beam is narrow (it fits in the magnet gap), so the density is drawn with alpha
    // proportional to |psi|^2, which shows its tails, plus a faint halo three widths wide
    // that only marks where the packet is.
    float halo=0.0;
    if(uIsPost < 0.5) halo=g2(x,y,0.0,0.0,uSigXY*3.0);
    else if(uIsPost < 1.5) halo=max(g2(x,y,uCUpX,uCUpY,uSigXY*3.0)*uAmpUp, g2(x,y,uCDnX,uCDnY,uSigXY*3.0)*uAmpDown);
    else if(uIsPost < 2.5) halo=g2(x,y,uCUpX,uCUpY,uSigXY*3.0);
    else halo=g2(x,y,uCDnX,uCDnY,uSigXY*3.0);
    halo*=gzV;
    float alpha=dens*vig*uBright*2.2 + halo*vig*uBright*0.10;
    alpha=clamp(alpha,0.0,uAlphaMax);
    if(alpha<0.004) discard;
    gl_FragColor=vec4(col*(0.55+0.45*dens)*uBright*uGain*1.3, alpha);
  }
`;

// state: the app's mutable state (see app.js). hooks: { onCounts, onDistances, onFinished, onFrame }.
export function createBellScene({ host, state, hooks = {}, theme = 'dark' }) {
  // + and − on the magnet poles, drawn for the theme: light ink on the dark theme, dark ink on the light one
  const signs = [];
  let signLight = theme === 'light';
  function drawSign({ c, tex, text }) {
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.font = 'bold 56px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10;
    g.strokeStyle = signLight ? '#ffffff' : '#07101e'; g.strokeText(text, 32, 34);
    g.fillStyle = signLight ? '#183747' : '#ffffff'; g.fillText(text, 32, 34);
    tex.needsUpdate = true;
  }
  let palette = PALETTES[theme] || PALETTES.dark;

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setClearColor(palette.clear, 1);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
  renderer.domElement.setAttribute('aria-hidden', 'true'); // the host carries a text description
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 200);
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const sun = new THREE.DirectionalLight(0x88aaff, 0.8);
  sun.position.set(3, 5, 3);
  scene.add(sun);

  // Default view. The experiment is long and low, so on a wide picture the camera looks more
  // from the side, aims at the middle between the two screens and comes as close as it can
  // with both screens inside the picture. It stops adjusting once the user moves the camera.
  const cam = { r: 29, theta: -0.3, phi: 0.18, target: new THREE.Vector3(0, 0, 0) };
  let userMoved = false;
  const corner = new THREE.Vector3();
  // both screens inside the view (with room for the labels at the top)
  function insideView() {
    camera.updateMatrixWorld();
    for (const z of [-state.detDistA, state.detDistB]) for (const x of [-2, 2]) for (const y of [-2, 2.6]) {
      corner.set(x, y, z).project(camera);
      if (Math.abs(corner.x) > 0.93 || corner.y > 0.74 || corner.y < -0.9 || corner.z > 1) return false;
    }
    return true;
  }
  function fitCamera() {
    const aspect = camera.aspect || 1;
    cam.theta = -(0.3 + 0.8 * clamp((aspect - 1) / 1.0, 0, 1));
    cam.phi = 0.18;
    cam.target.set(0, 0, (state.detDistB - state.detDistA) / 2);
    for (cam.r = 8; cam.r < 70; cam.r += 0.5) { updateCam(); if (insideView()) break; }
  }
  // Closest distance at which both screens fit a view of this aspect, with the present angles.
  const fitCache = new Map();
  function fitR(aspect) {
    const key = `${aspect.toFixed(3)}|${cam.theta.toFixed(4)}|${cam.phi.toFixed(4)}|${cam.target.z.toFixed(3)}|${state.detDistA}|${state.detDistB}`;
    if (fitCache.has(key)) return fitCache.get(key);
    const saveR = cam.r, saveA = camera.aspect;
    camera.aspect = aspect; camera.updateProjectionMatrix();
    let r = 6;
    for (; r < 90; r += 0.25) { cam.r = r; updateCam(); if (insideView()) break; }
    cam.r = saveR; camera.aspect = saveA; camera.updateProjectionMatrix(); updateCam();
    if (fitCache.size > 40) fitCache.clear();
    fitCache.set(key, r);
    return r;
  }
  function resize() {
    const w = host.clientWidth || 700, h = host.clientHeight || 440;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!userMoved) fitCamera();
  }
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
  resize();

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
    const W = 1.6, H = 0.5, D = 0.42, GAP = 1.0; // the beam (3.5 widths) fits in the gap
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
    // + on the up pole, − on the down pole, readable without colour
    const mark = (text, y) => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const tex = new THREE.CanvasTexture(c);
      signs.push({ c, tex, text }); drawSign(signs[signs.length - 1]);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(0.6, 0.6, 1); sp.position.set(W / 2 + 0.55, y, 0); grp.add(sp);
    };
    mark('+', yOff); mark('−', -yOff);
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
    let count = 0, keepAll = false, wiped = false;
    // With keepAll off only the hit of the pair in flight is shown: the screen is wiped when a
    // new pair is emitted. The hits are kept and come back when keepAll is on.
    const refresh = () => {
      const last = (count - 1 + N_HITS) % N_HITS;
      for (let i = 0; i < N_HITS; i++) {
        const on = i < Math.min(count, N_HITS) && (keepAll || (i === last && !wiped));
        splashes[i].visible = dots[i].visible = on;
      }
    };
    return {
      add(x, y, color) {
        const i = count % N_HITS;
        splashes[i].position.set(x, y, 0.01); splashes[i].material.color.set(color); splashes[i].material.opacity = 0.7;
        dots[i].position.set(x, y, 0.02); dots[i].material.color.set(color); dots[i].material.opacity = 0.95;
        count++; wiped = false;
        refresh();
      },
      wipe() { wiped = true; refresh(); },
      clear() { splashes.forEach((m) => { m.material.opacity = 0; }); dots.forEach((m) => { m.material.opacity = 0; }); count = 0; refresh(); },
      setKeepAll(v) { if (v !== keepAll) { keepAll = v; refresh(); } },
      // hide or show every mark (the Many Worlds pictures draw the pair in flight themselves)
      setHidden(h) { if (h) { splashes.forEach((m) => { m.visible = false; }); dots.forEach((m) => { m.visible = false; }); } else refresh(); },
      shown: () => (keepAll ? Math.min(count, N_HITS) : wiped ? 0 : Math.min(count, 1)),
    };
  }
  const hitsA = makeHitPool(detA);
  const hitsB = makeHitPool(detB);
  // Many Worlds pictures: the mark of the pair in flight, which differs from branch to branch
  function makeCurrentMark(detGrp) {
    const s = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.20, 20),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
    s.position.z = 0.01; d.position.z = 0.02; s.visible = d.visible = false;
    detGrp.add(s); detGrp.add(d);
    return {
      show(x, y, color) { s.position.x = d.position.x = x; s.position.y = d.position.y = y; s.material.color.set(color); d.material.color.set(color); s.visible = d.visible = true; },
      hide() { s.visible = d.visible = false; },
    };
  }
  const curA = makeCurrentMark(detA), curB = makeCurrentMark(detB);

  // ---- wave packets: stacks of transparent slabs, shaded with the two branches
  const baseUniforms = {
    uSigXY: { value: SIG * 1.1 }, uSigZ: { value: PACKET_LEN },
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
  const cycle = { hit: [false, false], counted: false, cueDetected: false, cueBranch: false, flash: 0, flashFrom: 'A', flashKind: 'detected', phase: 'flight', tPhase: 0, tReady: null };
  // Many Worlds with the splitting shown: one picture per branch
  // (a pair that has already put a hit on a screen in another view keeps that result)
  const branchPictures = () => state.interp === 'many-worlds' && state.showSplit && !cycle.recordedElsewhere;
  // Many Worlds with the pictures: after both screens have fired the clock waits while a branch
  // is chosen (phase 'choose'), shows the choice ('chosen'), merges into it ('merging'), and
  // only then goes on ('done'). The pair is counted, and its marks put on the screens, when the
  // branch is chosen.
  const AUTO_WAIT = 900, CHOSEN_MS = 650;
  const END_HOLD = 36; // frames (about 0.6 s) with both hits shown at the end of a pair
  // Phones: one branch picture enlarged to the whole canvas (null: all shown). While one is
  // enlarged the app does not move on to the next pair.
  let zoom = null;
  function chooseBranch(br) {
    if (cycle.phase !== 'choose') return false;
    zoom = null;
    run.result = { A: br.A, B: br.B };
    recordPair();
    cycle.phase = 'chosen'; cycle.tPhase = performance.now(); cycle.mergeStarted = false;
    return true;
  }
  // the marks and the count of the pair, with the results of run.result
  function recordPair() {
    const cA = axisColors(run.phiA), cB = axisColors(run.phiB);
    [[run.A, hitsA, cA, 0], [run.B, hitsB, cB, 1]].forEach(([traj, pool, colors, k]) => {
      if (cycle.hit[k]) return;
      cycle.hit[k] = true;
      const end = traj.pts[STEPS], r = run.result[k ? 'B' : 'A'];
      const n = nHat(k ? run.phiB : run.phiA), same = (end.u > 0 ? 1 : -1) === r;
      pool.add(same ? end.x : end.x - 2 * end.u * n.x, same ? end.y : end.y - 2 * end.u * n.y, (r === 1 ? colors.up : colors.dn).getHex());
    });
    if (!cycle.counted) {
      cycle.counted = true;
      state.counts[(run.result.A === 1 ? 'p' : 'm') + (run.result.B === 1 ? 'p' : 'm')]++;
      hooks.onCounts?.(state.counts);
    }
  }
  // the pictures were turned off or the view changed while a branch was being chosen: keep the
  // sampled results, as in the other views
  function settlePhases() {
    if (branchPictures() || cycle.phase === 'flight' || cycle.phase === 'done') return;
    if (cycle.phase === 'choose') { cycle.phase = 'chosen'; recordPair(); }
    cycle.phase = 'done';
  }
  function progressPhases(now) {
    if (zoom) { cycle.tReady = null; cycle.tPhase = now; return; }
    if (cycle.phase === 'choose' && state.mwFollow !== 'manual') {
      // Random: the branch of the sampled results, which is a choice with the weights
      if (!state.running || anim) { cycle.tReady = null; return; }
      cycle.tReady ??= now;
      if (now - cycle.tReady > AUTO_WAIT) chooseBranch(run.result);
    } else if (cycle.phase === 'chosen' && now - cycle.tPhase > CHOSEN_MS) cycle.phase = 'merging';
    else if (cycle.phase === 'merging' && ((cycle.mergeStarted && !anim) || now - cycle.tPhase > CHOSEN_MS + MERGE_MS + 400)) cycle.phase = 'done';
  }
  const magnetStep = (dist) => Math.round((dist - MAG_OFFSET) / dist * STEPS);

  function uploadPaths() {
    if (!run) return;
    const cA = axisColors(run.phiA), cB = axisColors(run.phiB);
    const n = palette.neutral;
    [[run.A, partA, cA, run.detDistA], [run.B, partB, cB, run.detDistB]].forEach(([traj, part, colors, dist]) => {
      const end = traj.isUp ? colors.up : colors.dn;
      const split = magnetStep(dist);
      traj.pts.forEach((p, j) => {
        part.pos[j * 3] = p.x; part.pos[j * 3 + 1] = p.y; part.pos[j * 3 + 2] = p.z;
        // neutral up to the magnet, then the colour of the branch the particle is in
        const t = clamp((j - split) / (STEPS * 0.08), 0, 1);
        part.col[j * 3] = lerp(n.r, end.r, t); part.col[j * 3 + 1] = lerp(n.g, end.g, t); part.col[j * 3 + 2] = lerp(n.b, end.b, t);
      });
      part.geo.attributes.position.needsUpdate = true;
      part.geo.attributes.color.needsUpdate = true;
      part.geo.setDrawRange(0, traj.pts.length);
    });
  }
  function newPair() {
    run = sampleRun({ phiA: state.phiA, phiB: state.phiB, detDistA: state.detDistA, detDistB: state.detDistB });
    // The result on each side: where the path ends. In Many Worlds it is the branch whose
    // results are counted.
    run.result = { A: run.A.isUp ? 1 : -1, B: run.B.isUp ? 1 : -1 };
    cycle.phase = 'flight'; cycle.tReady = null; cycle.recordedElsewhere = false; cycle.endHold = 0;
    hitsA.wipe(); hitsB.wipe(); // a new pair: the screens show only its hits (unless all are kept)
    cycle.hit[0] = cycle.hit[1] = false;
    cycle.counted = cycle.cueDetected = cycle.cueBranch = false;
    cycle.flash = 0;
    uploadPaths();
  }
  // Start again from the source with a new pair (used when a setting changes).
  function restartPair() {
    state.tick = Math.floor(state.tick / PERIOD) * PERIOD;
    state.finished = false;
    newPair();
  }
  newPair();

  // Marks on the screens and the count, for a pair that has flown `travel`. A particle leaves
  // its mark where its path meets the screen. The pair is counted when both have landed.
  function registerEvents(travel) {
    if (branchPictures() && cycle.phase !== 'done') return; // recorded when a branch is chosen
    if (cycle.phase === 'flight' && (travel >= run.detDistA * (1 - 0.5 / STEPS) || travel >= run.detDistB * (1 - 0.5 / STEPS))) cycle.recordedElsewhere = true;
    const cA = axisColors(run.phiA), cB = axisColors(run.phiB);
    [[run.A, hitsA, run.detDistA, cA, 0], [run.B, hitsB, run.detDistB, cB, 1]].forEach(([traj, pool, dist, colors, k]) => {
      if (cycle.hit[k] || travel < dist * (1 - 0.5 / STEPS)) return;
      cycle.hit[k] = true;
      const end = traj.pts[STEPS], r = run.result[k ? 'B' : 'A'];
      // a followed branch other than the path's end: the mark goes on the other side
      const n = nHat(k ? run.phiB : run.phiA), same = (end.u > 0 ? 1 : -1) === r;
      pool.add(same ? end.x : end.x - 2 * end.u * n.x, same ? end.y : end.y - 2 * end.u * n.y, (r === 1 ? colors.up : colors.dn).getHex());
    });
    if (cycle.hit[0] && cycle.hit[1] && !cycle.counted) {
      cycle.counted = true;
      state.counts[(run.result.A === 1 ? 'p' : 'm') + (run.result.B === 1 ? 'p' : 'm')]++;
      hooks.onCounts?.(state.counts);
    }
  }

  // ---- pointer: drag a screen along the beam, drag elsewhere to orbit, wheel to zoom
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let draggingDet = null, dragStartZ = null, dragStartDist = 0, orbit = null;
  // z of the point on the beam axis that is closest to the ray under the pointer
  const axisDir = new THREE.Vector3(0, 0, 1);
  function beamZUnder(e) {
    const rect = host.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    const b = d.dot(axisDir), denom = 1 - b * b;
    if (denom < 0.02) return null; // looking along the beam: the pointer does not fix a z
    return (o.dot(axisDir) - b * o.dot(d)) / denom;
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
    if (e.target !== renderer.domElement) return; // overlays on the picture (world split) handle their own pointer
    if ((e.button ?? 0) === 0) {
      const which = hitTest(e);
      if (which) {
        draggingDet = which; dragStartZ = beamZUnder(e);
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
      const z = beamZUnder(e);
      if (z === null || dragStartZ === null) return;
      const d = clamp(dragStartDist + (draggingDet === 'A' ? -1 : 1) * (z - dragStartZ), DIST_MIN, DIST_MAX);
      api.setDistance(draggingDet, Math.round(d * 10) / 10);
      return;
    }
    if (!orbit) { host.style.cursor = hitTest(e) ? 'ew-resize' : 'grab'; return; }
    const dx = e.clientX - orbit.x, dy = e.clientY - orbit.y;
    orbit.x = e.clientX; orbit.y = e.clientY;
    userMoved = true;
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
    const wasDragging = draggingDet;
    draggingDet = null; orbit = null;
    if (wasDragging && !userMoved) fitCamera();
    if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
    host.style.cursor = 'grab';
  }
  function onWheel(e) {
    e.preventDefault();
    userMoved = true;
    cam.r = clamp(cam.r * (e.deltaY > 0 ? 1.10 : 0.91), 3, 80);
    updateCam();
  }
  const onContext = (e) => e.preventDefault();
  function onKey(e) {
    const step = e.shiftKey ? 0.2 : 0.07;
    const keys = { ArrowLeft: () => { cam.theta += step; }, ArrowRight: () => { cam.theta -= step; }, ArrowUp: () => { cam.phi = clamp(cam.phi + step, -1.2, 1.2); }, ArrowDown: () => { cam.phi = clamp(cam.phi - step, -1.2, 1.2); }, '+': () => { cam.r = clamp(cam.r * 0.91, 3, 80); }, '=': () => { cam.r = clamp(cam.r * 0.91, 3, 80); }, '-': () => { cam.r = clamp(cam.r * 1.1, 3, 80); } };
    if (e.key === 'Home') { e.preventDefault(); userMoved = false; fitCamera(); return; }
    if (!keys[e.key]) return;
    e.preventDefault(); userMoved = true; keys[e.key](); updateCam();
  }
  host.addEventListener('keydown', onKey);
  host.addEventListener('dblclick', () => { userMoved = false; fitCamera(); });
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerup', onUp);
  host.addEventListener('pointercancel', onUp);
  host.addEventListener('wheel', onWheel, { passive: false });
  host.addEventListener('contextmenu', onContext);
  host.style.cursor = 'grab';

  // ---- one frame
  // look: { isPost, ampUp, ampDown, preColor } for one side
  function updateSlabs(slabs, wZ, phi, st, colors, look) {
    const nn = nHat(phi);
    const light = palette === PALETTES.light;
    slabs.forEach((mesh) => {
      if (!state.showWave) { mesh.visible = false; return; }
      const u = mesh.material.uniforms;
      u.uColorUp.value.copy(colors.up);
      u.uColorDn.value.copy(colors.dn);
      u.uPreColor.value.copy(look.preColor);
      u.uSigXY.value = st.sig * 1.1;
      u.uCUpX.value = nn.x * st.c; u.uCUpY.value = nn.y * st.c;
      u.uCDnX.value = -nn.x * st.c; u.uCDnY.value = -nn.y * st.c;
      u.uWz.value = wZ;
      u.uIsPost.value = look.isPost;
      u.uBright.value = 0.55 * state.waveBright;
      u.uAlphaMax.value = Math.min(0.5 * state.waveBright * (light ? 1.8 : 1), 0.95);
      u.uGain.value = palette.colorGain;
      u.uAmpUp.value = look.ampUp; u.uAmpDown.value = look.ampDown;
      mesh.visible = true;
    });
  }

  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  const mixColor = new THREE.Color(), mixA = new THREE.Color(), mixB = new THREE.Color();
  let raf = 0, lastTime = 0, disposed = false;
  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 1 / 60;
    lastTime = now;
    if (state.running) advance(state.speed * dt * 60);
    if (host.clientWidth > 0) draw();
  }
  // Advance the clock by `ticks` (one tick is 1/60 s at speed 1).
  function advance(ticks) {
    settlePhases();
    // Many Worlds: the clock waits while a branch is chosen and the pictures merge
    if (branchPictures() && cycle.phase !== 'flight' && cycle.phase !== 'done') return;
    const before = Math.floor(state.tick / PERIOD);
    state.tick += ticks;
    if (Math.floor(state.tick / PERIOD) !== before) {
      if (branchPictures() && cycle.phase === 'flight') {
        cycle.phase = 'choose'; cycle.tReady = null;
        state.tick = (before + 1) * PERIOD - 1e-6;
        return;
      }
      // both hits stay on the screens for END_HOLD frames before the next pair clears them
      const frames = ticks / Math.max(state.speed || 1, 1e-3);
      if (!branchPictures() && state.autoRun && cycle.endHold + frames < END_HOLD) {
        cycle.endHold += frames;
        state.tick = (before + 1) * PERIOD - 1e-6;
        return;
      }
      registerEvents(Infinity); // the pair that just ended is always marked and counted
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
  // Many Worlds: the branches to show. Two after the first screen has fired (weights 1/2), four
  // (or two, when two weights are zero) after both. Rows: result of the first screen; columns:
  // result of the second. `counted` marks the branch whose results go into the counts.
  function branchTiles(firstIsA, landedA, landedB, firstLanded) {
    if (!branchPictures() || !firstLanded || host.clientWidth === 0 || cycle.phase === 'merging' || cycle.phase === 'done') { zoom = null; return []; }
    const f = firstIsA ? 'A' : 'B', g = firstIsA ? 'B' : 'A';
    const both = landedA && landedB, W = run.grid.W, out = [];
    for (const r1 of [1, -1]) {
      if (!both) { out.push({ [f]: r1, [g]: null, w: 0.5, row: r1 > 0 ? 0 : 1, col: 0 }); continue; }
      for (const r2 of [1, -1]) {
        const a = f === 'A' ? r1 : r2, b = f === 'A' ? r2 : r1;
        const w = W[(a > 0 ? 'p' : 'm') + (b > 0 ? 'p' : 'm')];
        const sampled = a === run.result.A && b === run.result.B;
        if (w > 5e-4 || sampled) out.push({ A: a, B: b, w, row: r1 > 0 ? 0 : 1, col: r2 > 0 ? 0 : 1 });
      }
    }
    const cols = Math.max(...[0, 1].map((r) => out.filter((t) => t.row === r).length));
    const W0 = host.clientWidth, H0 = host.clientHeight, gap = 3;
    out.forEach((t) => {
      const c = cols === 1 ? 0 : t.col;
      t.counted = cycle.phase === 'chosen' && t.A === run.result.A && t.B === run.result.B;
      t.choosable = cycle.phase === 'choose' && state.mwFollow === 'manual';
      t.first = f;
      t.rect = { x: c * W0 / cols + (c ? gap / 2 : 0), y: t.row * H0 / 2 + (t.row ? gap / 2 : 0), w: W0 / cols - (cols > 1 ? gap / 2 : 0), h: H0 / 2 - gap / 2 };
    });
    if (zoom) {
      const z = out.find((t) => `${t.A}${t.B}` === zoom);
      if (!z) zoom = null; // that picture has split again
      else out.forEach((t) => { if (t === z) { t.rect = { x: 0, y: 0, w: W0, h: H0 }; t.zoomed = true; } else t.offstage = true; });
    }
    return out;
  }
  let lastTilesKey = '';
  const tilesKey = (tiles) => tiles.map((t) => `${t.A}${t.B}${t.counted ? '*' : ''}${t.choosable ? '?' : ''}${t.zoomed ? 'z' : t.offstage ? 'o' : ''}${Math.round(t.rect.w)}x${Math.round(t.rect.h)}`).join('|');
  // Draw each branch into its own part of the canvas, with the camera fitted to that part.
  // The split and the merge are animated in real time, as in N-Slits: the pictures first peel
  // apart a little, then spread into their places; labels fade in at the end. When the next
  // pair begins, the counted picture grows back to the whole canvas.
  const SPLIT_MS = 1100, PEEL = 0.3, MERGE_MS = 550;
  const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const smooth = (x) => x * x * (3 - 2 * x);
  const lerpRect = (a, b, e) => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e) });
  let anim = null, lastTiles = [], lastIds = '';
  const tileId = (t) => `${t.A}${t.B}`;
  function animateTiles(tiles) {
    if (reducedMotion()) anim = null; // no movement: the pictures appear in place
    const now = performance.now(), W0 = host.clientWidth, H0 = host.clientHeight, full = { x: 0, y: 0, w: W0, h: H0 };
    const ids = tiles.map(tileId).join('|');
    if (ids !== lastIds) {
      if (tiles.length) {
        // each new picture comes out of the picture it belongs to (as shown at this moment)
        const from = new Map();
        tiles.forEach((t) => {
          const parent = lastTiles.find((q) => q[t.first] === t[t.first]);
          from.set(tileId(t), parent ? { ...parent.shown } : { ...full });
        });
        const sib = new Map();
        tiles.forEach((t) => { const k = t[t.first]; const i = sib.get(k) ?? 0; sib.set(k, i + 1); t.sibling = i; });
        anim = { kind: 'split', t0: now, from, sib: new Map(tiles.map((t) => [tileId(t), t.sibling])) };
      } else if (lastTiles.length && branchPictures()) {
        const c = lastTiles.find((q) => q.counted);
        anim = c ? { kind: 'merge', t0: now, from: { ...c.shown } } : null;
        cycle.mergeStarted = true;
      } else anim = null;
      lastIds = ids;
    }
    if (anim?.kind === 'split') {
      const p = Math.min(1, (now - anim.t0) / SPLIT_MS), peel = smooth(Math.min(1, p / PEEL)), spread = Math.max(0, (p - PEEL) / (1 - PEEL)), e = smooth(spread);
      tiles.forEach((t) => {
        const f = anim.from.get(tileId(t)) || full, i = anim.sib.get(tileId(t)) || 0, d = (i ? 1 : -1) * 14 * peel, k = 1 - 0.06 * peel;
        const start = { x: f.x + f.w * (1 - k) / 2 + d, y: f.y + f.h * (1 - k) / 2 + d, w: f.w * k, h: f.h * k };
        t.shown = lerpRect(start, t.rect, e);
        t.fromAspect = f.w / f.h; t.ease = e;
        t.labelAlpha = spread > 0.75 ? (spread - 0.75) / 0.25 : 0;
      });
      if (p >= 1) anim = null;
    } else tiles.forEach((t) => { t.shown = { ...t.rect }; t.fromAspect = t.rect.w / t.rect.h; t.ease = 1; t.labelAlpha = 1; });
    lastTiles = tiles;
    // the merge: one picture, growing from the counted picture to the whole canvas
    if (anim?.kind === 'merge') {
      const p = Math.min(1, (now - anim.t0) / MERGE_MS), e = smooth(p);
      const rect = lerpRect(anim.from, full, e);
      if (p >= 1) anim = null;
      return { rect, fromAspect: anim ? anim.from.w / anim.from.h : W0 / H0, ease: e };
    }
    return null;
  }
  // One picture drawn into part of the canvas (the merge).
  function renderInRect(m) {
    const H0 = host.clientHeight, fullAspect = camera.aspect, rFull = fitR(fullAspect), saveR = cam.r;
    const { x, y, w, h } = m.rect;
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, host.clientWidth, H0); renderer.setScissor(0, 0, host.clientWidth, H0); renderer.clear();
    camera.aspect = w / h; camera.updateProjectionMatrix();
    cam.r = saveR * lerp(fitR(m.fromAspect), rFull, m.ease) / rFull; updateCam();
    renderer.setViewport(x, H0 - y - h, w, h); renderer.setScissor(x, H0 - y - h, w, h);
    renderer.render(scene, camera);
    cam.r = saveR; camera.aspect = fullAspect; camera.updateProjectionMatrix(); updateCam();
    renderer.setScissorTest(false); renderer.setViewport(0, 0, host.clientWidth, H0);
  }
  function renderTiles(tiles, paintWave, colorsA, colorsB) {
    const H0 = host.clientHeight, fullAspect = camera.aspect, rFull = fitR(fullAspect), saveR = cam.r;
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, host.clientWidth, H0); renderer.setScissor(0, 0, host.clientWidth, H0);
    renderer.clear();
    for (const t of tiles) {
      if (t.offstage) continue;
      paintWave(t.A ?? 0, t.B ?? 0);
      if (!state.keepHits) { hitsA.setHidden(t.A !== null); hitsB.setHidden(t.B !== null); }
      [[curA, run.A, run.phiA, t.A, colorsA], [curB, run.B, run.phiB, t.B, colorsB]].forEach(([cur, traj, phi, r, colors]) => {
        if (r === null) { cur.hide(); return; }
        const end = traj.pts[STEPS], n = nHat(phi), same = (end.u > 0 ? 1 : -1) === r;
        cur.show(same ? end.x : end.x - 2 * end.u * n.x, same ? end.y : end.y - 2 * end.u * n.y, (r === 1 ? colors.up : colors.dn).getHex());
      });
      const { x, y, w, h } = t.shown, aspect = w / h;
      camera.aspect = aspect; camera.updateProjectionMatrix();
      // distance: eased between the fits of the start and end shapes (no refit every frame)
      cam.r = saveR * lerp(fitR(t.fromAspect), fitR(t.rect.w / t.rect.h), t.ease) / rFull; updateCam();
      renderer.setViewport(x, H0 - y - h, w, h); renderer.setScissor(x, H0 - y - h, w, h);
      renderer.render(scene, camera);
    }
    cam.r = saveR; camera.aspect = fullAspect; camera.updateProjectionMatrix(); updateCam();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, host.clientWidth, H0);
    curA.hide(); curB.hide();
    hitsA.setHidden(false); hitsB.setHidden(false);
    paintWave(run.result.A, run.result.B);
  }
  function draw() {
    hitsA.setKeepAll(!!state.keepHits); hitsB.setKeepAll(!!state.keepHits);
    settlePhases();
    progressPhases(performance.now());
    const frac = (state.tick % PERIOD) / PERIOD;
    const { detDistA, detDistB } = run; // the pair in flight keeps the settings it was sent with
    const travel = Math.max(detDistA, detDistB) * frac;
    const tIdxA = clamp(Math.round(Math.min(travel, detDistA) / detDistA * STEPS), 0, STEPS);
    const tIdxB = clamp(Math.round(Math.min(travel, detDistB) / detDistB * STEPS), 0, STEPS);
    const firstIsA = run.first === 'A';
    const landedA = travel >= detDistA * (1 - 0.5 / STEPS), landedB = travel >= detDistB * (1 - 0.5 / STEPS);
    const firstLanded = firstIsA ? landedA : landedB;
    // Many Worlds: within each branch, the picture is that of the Orthodox view
    const orthodox = state.interp !== 'pilot-wave';
    registerEvents(travel);

    detA.position.z = -detDistA;
    detB.position.z = detDistB;
    const colorsA = axisColors(run.phiA), colorsB = axisColors(run.phiB);
    magA.position.z = -(detDistA - MAG_OFFSET);
    magA.rotation.z = -run.phiA * Math.PI / 180;
    magB.position.z = detDistB - MAG_OFFSET;
    magB.rotation.z = -run.phiB * Math.PI / 180;
    magA.userData.setPoleColors(colorsA.up, colorsA.dn);
    magB.userData.setPoleColors(colorsB.up, colorsB.dn);
    const reach = Math.max(detDistA, detDistB) + 0.5;
    const ap = axisLine.geometry.attributes.position.array;
    ap[2] = -reach; ap[5] = reach; axisLine.geometry.attributes.position.needsUpdate = true;

    // What each side looks like. Pilot Wave: the conditional wave of each side, given where
    // the other particle is. Orthodox: the wave function, reduced when a screen fires.
    const cs = conditionalAt(run, travel);
    const { A: stA, B: stB } = pairState(travel, detDistA, detDistB);
    const pastMagA = travel >= detDistA - MAG_OFFSET, pastMagB = travel >= detDistB - MAG_OFFSET;
    const opposite = (inBranchOrOutcome, colors) => (inBranchOrOutcome > 0 ? colors.dn : colors.up);
    function look(side, outcomeA, outcomeB) {
      const isA = side === 'A';
      const pastMag = isA ? pastMagA : pastMagB, landed = isA ? landedA : landedB;
      const outcome = isA ? outcomeA : outcomeB, partnerOutcome = isA ? outcomeB : outcomeA;
      const partnerColors = isA ? colorsB : colorsA, partner = isA ? cs.B : cs.A, own = isA ? cs.A : cs.B;
      const out = { isPost: 0, ampUp: 1, ampDown: 1, preColor: (isA ? mixA : mixB).copy(palette.neutral) };
      if (orthodox) {
        const otherLandedFirst = firstLanded && (isA ? !firstIsA : firstIsA);
        if (otherLandedFirst && !landed) out.preColor.copy(opposite(partnerOutcome, partnerColors));
        if (pastMag) {
          if (landed) out.isPost = outcome === 1 ? 2 : 3;
          else {
            out.isPost = 1;
            if (otherLandedFirst) { const w = conditionalWeights(run.phiA, run.phiB, partnerOutcome); const m = Math.max(w.up, w.down); out.ampUp = w.up / m; out.ampDown = w.down / m; }
          }
        }
      } else {
        // before its magnet the packet takes the colour opposite to the partner's branch,
        // as far as the partner is inside one
        out.preColor.lerp(opposite(partner.inBranch, partnerColors), Math.abs(partner.inBranch));
        if (pastMag) { out.isPost = 1; const m = Math.max(own.up, own.down) || 1; out.ampUp = own.up / m; out.ampDown = own.down / m; }
      }
      return out;
    }
    // the picture of one branch (or of the whole run): the wave as it looks with these results
    function paintWave(outA, outB) {
      const lA = look('A', outA, outB), lB = look('B', outA, outB);
      updateSlabs(slabsA, -Math.min(travel, detDistA), run.phiA, stA, colorsA, lA);
      updateSlabs(slabsB, Math.min(travel, detDistB), run.phiB, stB, colorsB, lB);
      return [lA, lB];
    }
    const [lookA, lookB] = paintWave(run.result.A, run.result.B);

    // optional cue. Orthodox: the first screen fires. Pilot Wave: the first particle has taken
    // a branch at its magnet (the wave that guides the other one has changed).
    {
      // each moment is marked once per pair, and only if the mark is on when it happens
      const firstIn = firstIsA ? cs.A.inBranch : cs.B.inBranch;
      const flashNow = (kind) => { if (state.showNLCue && cycle.flash === 0) { cycle.flash = 1; cycle.flashFrom = run.first; cycle.flashKind = kind; } };
      if (firstLanded && !cycle.cueDetected) { cycle.cueDetected = true; if (orthodox) flashNow(state.interp === 'many-worlds' ? 'split' : 'detected'); }
      if (Math.abs(firstIn) > 0.9 && !cycle.cueBranch) { cycle.cueBranch = true; if (!orthodox) flashNow('branch'); }
    }
    {
      const fromA = cycle.flashFrom === 'A';
      const dFrom = fromA ? detDistA : detDistB;
      const zFrom = cycle.flashKind === 'detected' ? dFrom : dFrom - MAG_OFFSET;
      const p = link.geometry.attributes.position.array;
      p[0] = 0; p[1] = 1.8; p[2] = fromA ? -zFrom : zFrom;
      p[3] = 0; p[4] = 0.6; p[5] = fromA ? Math.min(travel, detDistB) : -Math.min(travel, detDistA);
      link.geometry.attributes.position.needsUpdate = true;
      link.material.opacity = state.showNLCue ? Math.min(0.9, cycle.flash * 0.8) : 0;
    }

    // Pilot Wave: the particles. Colour: the packet's colour before the magnet, then the
    // colour of the branch the particle is in.
    const showP = state.showParticles && !orthodox;
    [
      [run.A, partA, tIdxA, colorsA, cs.A, lookA],
      [run.B, partB, tIdxB, colorsB, cs.B, lookB],
    ].forEach(([traj, part, tIdx, colors, own, lk]) => {
      part.dot.visible = part.glow.visible = part.line.visible = showP;
      if (!showP) return;
      mixColor.copy(lk.preColor).lerp(own.inBranch > 0 ? colors.up : colors.dn, Math.abs(own.inBranch));
      const pt = traj.pts[tIdx];
      part.dot.position.set(pt.x, pt.y, pt.z);
      part.glow.position.set(pt.x, pt.y, pt.z);
      part.dot.material.color.copy(mixColor); part.glow.material.color.copy(mixColor);
      part.dot.material.opacity = 0.95; part.glow.material.opacity = 0.18;
      part.geo.setDrawRange(0, tIdx + 1);
    });

    const tiles = branchTiles(firstIsA, landedA, landedB, firstLanded);
    const merging = animateTiles(tiles);
    if (!tiles.length) { curA.hide(); curB.hide(); if (merging) renderInRect(merging); else renderer.render(scene, camera); }
    else renderTiles(tiles, paintWave, colorsA, colorsB);
    // labels: every frame while they move, otherwise only when they change
    if (anim || tilesKey(tiles) !== lastTilesKey) { lastTilesKey = anim ? '#moving' : tilesKey(tiles); hooks.onTiles?.(tiles); }

    // where the two screens are on the page, for the labels
    const w = host.clientWidth || 1;
    detA.getWorldPosition(tmpA); detB.getWorldPosition(tmpB);
    hooks.onFrame?.({
      xA: (tmpA.project(camera).x * 0.5 + 0.5) * w,
      xB: (tmpB.project(camera).x * 0.5 + 0.5) * w,
      flash: state.showNLCue ? cycle.flash : 0,
      flashFrom: cycle.flashFrom,
      flashKind: cycle.flashKind,
      run, travel, landedA, landedB,
    });
    if (cycle.flash > 0) cycle.flash *= 0.965;
  }

  const api = {
    canvas: renderer.domElement,
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    // the setting changed: clear the marks on the screens and start a new pair from the
    // source. The counts belong to the app (one set per pair of angles).
    settingsChanged() { hitsA.clear(); hitsB.clear(); restartPair(); },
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
      if (!userMoved && !draggingDet) fitCamera();
      hooks.onDistances?.({ A: state.detDistA, B: state.detDistB });
    },
    setTheme(name) {
      signLight = name === 'light'; signs.forEach(drawSign);
      palette = PALETTES[name] || PALETTES.dark;
      renderer.setClearColor(palette.clear, 1);
      axisLine.material.color.set(palette.axis);
      srcMesh.material.color.set(palette.source);
      ring.material.color.set(palette.ring);
      link.material.color.set(palette.link);
      [...slabsA, ...slabsB].forEach((m) => { m.material.blending = palette.blending; m.material.needsUpdate = true; });
      uploadPaths();
    },
    resetCamera() { userMoved = false; fitCamera(); },
    // for tests: advance by a number of ticks and draw once, without the clock
    step(ticks) { advance(ticks); draw(); },
    pairResult: () => ({ ...run.result }),
    // Many Worlds: follow this branch ({A, B}); only while a branch is being chosen
    chooseBranch: (br) => chooseBranch(br),
    setZoom: (id) => { zoom = id; },
    zoom: () => zoom,
    phase: () => cycle.phase,
    hitsShown: () => ({ A: hitsA.shown(), B: hitsB.shown() }),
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
