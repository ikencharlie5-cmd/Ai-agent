// Story world renderer. Loaded in headless Chrome by render.mjs.
// Exposes window.setup(story, timing) and window.renderAt(t) -> JPEG dataURL.
// Models come from Mini3D (assets.js); this file handles sets, lighting, animation, camera and captions.
import * as THREE from 'three';
import { PROPS, makeCharacter } from './assets.js';
import { rng } from './mini3d.js';

const hash = (str) => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// ---------- renderer: PS1 look (settings from the construction explainer) ----------
// Renders at 270x480, snaps vertices to a 2px grid, quantizes colour to 6 levels with Bayer dithering,
// then scales up 4x with no smoothing. Captions are drawn crisp on top at full 1080x1920.
const W = 1080, H = 1920;
const LW = 270, LH = 480;                 // internal render resolution (9:16)
const SNAP = 'vec2(67.5, 120.0)';         // vertex snap grid (2px cells)
const COLOR_LEVELS = 6;                   // per-channel color levels before dithering
const gl = document.createElement('canvas'); gl.width = LW; gl.height = LH;
const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, preserveDrawingBuffer: true });
renderer.setSize(LW, LH, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const out = document.createElement('canvas'); out.width = W; out.height = H;
const ctx = out.getContext('2d'); ctx.imageSmoothingEnabled = false; document.body.appendChild(out);
const camera = new THREE.PerspectiveCamera(48, LW / LH, 0.1, 500);

const rt = new THREE.WebGLRenderTarget(LW, LH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: { tex: { value: rt.texture }, levels: { value: COLOR_LEVELS }, warm: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tex; uniform float levels, warm; varying vec2 vUv;
    float bayer(vec2 p){ int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return m[y*4+x] / 16.0 - 0.5; }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    void main(){ vec3 c = toSRGB(max(texture2D(tex, vUv).rgb, 0.0));
      c += vec3(warm, warm * 0.4, -warm * 0.6);
      vec2 d = vUv - 0.5; c *= 1.0 - 0.28 * smoothstep(0.3, 0.8, length(d * vec2(0.5625, 1.0)) * 1.5);
      c = floor(c * (levels - 1.0) + 0.5 + bayer(gl_FragCoord.xy)) / (levels - 1.0);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
const snapGLSL = `#include <project_vertex>
  gl_Position.xy = floor(gl_Position.xy / gl_Position.w * ${SNAP} + 0.5) / ${SNAP} * gl_Position.w;`;
const snapped = new WeakSet();
function snapAll(root) {
  root.traverse((o) => { if (!o.material) return; [].concat(o.material).forEach((m) => {
    if (snapped.has(m) || m.isShaderMaterial) return; snapped.add(m);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { prev && prev.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', snapGLSL); };
    m.needsUpdate = true; }); });
}
function renderFrame() {
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

// ---------- 64px code-painted textures ----------
const texCache = {};
function paint(kind, repeat = 1) {
  const key = kind + repeat; if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = rng(hash(kind));
  g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
  const dot = (x, y, w, h, a) => { g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(x, y, w, h); };
  if (kind === 'grass') { for (let i = 0; i < 260; i++) dot(r() * 64 | 0, r() * 64 | 0, 1, 1 + (r() * 3 | 0), 0.05 + r() * 0.12); }
  else if (kind === 'road') { for (let i = 0; i < 400; i++) dot(r() * 64 | 0, r() * 64 | 0, 1, 1, r() * 0.18); }
  else if (kind === 'tiles') { for (let i = 0; i <= 64; i += 16) { dot(i, 0, 1, 64, 0.18); dot(0, i, 64, 1, 0.18); } for (let i = 0; i < 120; i++) dot(r() * 64 | 0, r() * 64 | 0, 1, 1, 0.08); }
  else if (kind === 'planks') { for (let y = 0; y < 64; y += 8) dot(0, y, 64, 1, 0.22); for (let i = 0; i < 80; i++) dot(r() * 64 | 0, r() * 64 | 0, 3, 1, 0.08); }
  else if (kind === 'wall') { for (let i = 0; i < 200; i++) dot(r() * 64 | 0, r() * 64 | 0, 2, 2, r() * 0.06); }
  else if (kind === 'sand') { for (let i = 0; i < 300; i++) dot(r() * 64 | 0, r() * 64 | 0, 1, 1, r() * 0.14); }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[key] = t);
}

// ---------- sky dome ----------
function skyDome(top, bottom) {
  const geo = new THREE.SphereGeometry(300, 16, 8);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, bot: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top, bot; varying vec3 vp; void main(){ float h = clamp(normalize(vp).y * 1.6 + 0.1, 0.0, 1.0); gl_FragColor = vec4(mix(bot, top, pow(h, 0.7)), 1.0); }',
  });
  return new THREE.Mesh(geo, m);
}

// ---------- looks ----------
const TIMES = {
  day:    { top: '#4f9be0', bot: '#cfe8ff', fog: '#cfe3f2', sun: '#fff1d8', sunI: 2.6, hemiS: '#bfe0ff', hemiG: '#6b7a4a', hemiI: 1.2, warm: 0.0, sunPos: [14, 22, 10], night: false },
  sunset: { top: '#5a5aa8', bot: '#ffb27a', fog: '#f2b08a', sun: '#ffb06a', sunI: 2.4, hemiS: '#ffc9a0', hemiG: '#5a4a5a', hemiI: 1.0, warm: 0.035, sunPos: [-18, 7, -6], night: false },
  night:  { top: '#0d1430', bot: '#2a3a6a', fog: '#1e2a4e', sun: '#9fb6ff', sunI: 0.7, hemiS: '#3a4f8a', hemiG: '#1a1a2a', hemiI: 0.8, warm: -0.01, sunPos: [-10, 18, 8], night: true },
  rain:   { top: '#6c7684', bot: '#b0b8c2', fog: '#a9b1bb', sun: '#e6ecf2', sunI: 1.0, hemiS: '#c9d2dc', hemiG: '#4a4f45', hemiI: 1.2, warm: -0.01, sunPos: [6, 20, 6], night: false },
  indoor: { top: '#2a2a2a', bot: '#2a2a2a', fog: '#2a2420', sun: '#ffe2b8', sunI: 2.0, hemiS: '#ffe9cc', hemiG: '#6a5040', hemiI: 1.3, warm: 0.02, sunPos: [6, 12, 9], night: false },
};
const SETS = {
  village: { ground: '#86c15a', scatter: [['house', 5, 10, 24], ['tree', 12, 7, 28], ['bush', 10, 5, 18], ['flower', 30, 3, 12], ['fence', 4, 6, 10], ['grass', 60, 2, 16]] },
  forest:  { ground: '#5f9c48', scatter: [['pine', 30, 5, 30], ['tree', 12, 5, 26], ['rock', 8, 4, 18], ['bush', 12, 3, 14], ['grass', 70, 2, 14]] },
  field:   { ground: '#9ccf5f', scatter: [['flower', 50, 2, 18], ['tree', 4, 10, 26], ['fence', 5, 7, 12], ['grass', 90, 2, 18]] },
  park:    { ground: '#7cbf52', scatter: [['tree', 14, 7, 24], ['bench', 3, 5, 9], ['lamp', 4, 5, 10], ['flower', 20, 3, 12], ['bush', 8, 4, 14], ['grass', 60, 2, 14]] },
  city:    { ground: '#7b7f87', tex: 'tiles', road: true, scatter: [['building', 18, 11, 32], ['lamp', 6, 4, 9], ['car', 4, 5, 12]] },
  night_city: { ground: '#4a4d55', tex: 'tiles', road: true, scatter: [['building', 20, 11, 32], ['lamp', 8, 4, 10], ['car', 3, 5, 12]] },
  school:  { ground: '#8fbf62', scatter: [['building', 3, 12, 20], ['tree', 8, 6, 22], ['bench', 3, 4, 8], ['fence', 4, 8, 14], ['grass', 40, 2, 12]] },
  beach:   { ground: '#ead39a', tex: 'sand', water: true, scatter: [['rock', 6, 5, 18], ['tree', 3, 8, 16]] },
  room:    { ground: '#b98e64', room: true, scatter: [] },
};

// ---------- actors ----------
const ease = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function animate(a, action, t, local, seed) {
  const { body, legL, legR, armL, armR, head, eyes, browL, browR, smile, open, line, s } = a.userData;
  for (const p of [legL, legR, armL, armR, head, browL, browR]) p.rotation.set(0, 0, 0);
  body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
  browL.position.y = browR.position.y = 0.17;
  let mouth = 'line', mouthOpen = 1;
  const breath = Math.sin(t * 2.2 + seed) * 0.012;
  armL.rotation.z = -0.12; armR.rotation.z = 0.12;
  switch (action) {
    case 'walk': case 'run': {
      const sp = action === 'run' ? 11 : 7.5, amp = action === 'run' ? 0.95 : 0.6, sw = Math.sin(t * sp) * amp;
      legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * 0.9; armR.rotation.x = sw * 0.9;
      body.position.y = Math.abs(Math.cos(t * sp)) * (action === 'run' ? 0.1 : 0.04);
      if (action === 'run') body.rotation.x = 0.14;
      head.rotation.z = Math.sin(t * sp) * 0.04; break;
    }
    case 'wave': armR.rotation.z = 2.7 + Math.sin(t * 10) * 0.3; mouth = 'smile'; body.position.y = breath; break;
    case 'talk':
      armR.rotation.x = -0.55 + Math.sin(t * 3) * 0.25; armR.rotation.z = 0.25; armL.rotation.x = -0.15 + Math.sin(t * 2.3 + 1) * 0.12;
      head.rotation.x = Math.sin(t * 5) * 0.05; head.rotation.y = Math.sin(t * 1.3) * 0.12; mouth = 'open'; mouthOpen = 0.35 + Math.abs(Math.sin(t * 13)) * 0.9;
      browL.position.y = browR.position.y = 0.17 + Math.max(0, Math.sin(t * 2)) * 0.03; body.position.y = breath; break;
    case 'sad':
      head.rotation.x = 0.4; body.rotation.x = 0.06; armL.rotation.z = -0.04; armR.rotation.z = 0.04;
      browL.rotation.z = 0.35; browR.rotation.z = -0.35; mouth = 'frown'; body.position.y = breath * 0.5; break;
    case 'cry':
      head.rotation.x = 0.35; armL.rotation.x = -2.2; armR.rotation.x = -2.2; armL.rotation.z = -0.45; armR.rotation.z = 0.45;
      browL.rotation.z = 0.4; browR.rotation.z = -0.4; mouth = 'frown'; body.position.y = Math.abs(Math.sin(t * 9)) * 0.02; break;
    case 'happy': case 'cheer':
      armL.rotation.z = -2.6; armR.rotation.z = 2.6; body.position.y = Math.abs(Math.sin(t * 7)) * 0.22; mouth = 'open'; mouthOpen = 1.1;
      browL.position.y = browR.position.y = 0.21; break;
    case 'smile': mouth = 'smile'; body.position.y = breath; head.rotation.z = Math.sin(t * 1.5) * 0.06; break;
    case 'jump': body.position.y = Math.max(0, Math.sin(t * 5)) * 0.7; armL.rotation.z = -2.2; armR.rotation.z = 2.2; mouth = 'smile'; break;
    case 'sit': legL.rotation.x = -1.57; legR.rotation.x = -1.57; body.position.y = -0.33 * s + breath; break;
    case 'sit_sad':
      legL.rotation.x = -1.57; legR.rotation.x = -1.57; body.position.y = -0.33 * s; head.rotation.x = 0.45;
      browL.rotation.z = 0.35; browR.rotation.z = -0.35; mouth = 'frown'; armL.rotation.x = -0.6; armR.rotation.x = -0.6; break;
    case 'lie': body.rotation.x = -Math.PI / 2; body.position.y = 0.25; break;
    case 'point': armR.rotation.x = -1.5; armR.rotation.z = 0; body.position.y = breath; break;
    case 'give': armR.rotation.x = -1.2; armL.rotation.x = -1.2; armR.rotation.z = -0.2; armL.rotation.z = 0.2; mouth = 'smile'; body.position.y = breath; break;
    case 'hug': armL.rotation.x = -1.35; armR.rotation.x = -1.35; armL.rotation.z = 0.55; armR.rotation.z = -0.55; mouth = 'smile'; head.rotation.z = 0.12; break;
    case 'think': armR.rotation.x = -2.3; armR.rotation.z = 0.55; head.rotation.z = 0.15; browL.position.y = 0.2; body.position.y = breath; break;
    case 'shock':
      armL.rotation.z = -0.9; armR.rotation.z = 0.9; head.rotation.x = -0.12; mouth = 'open'; mouthOpen = 1.3;
      browL.position.y = browR.position.y = 0.23; body.position.y = local < 0.15 ? Math.sin(local * 40) * 0.05 : 0; break;
    case 'angry':
      browL.rotation.z = -0.4; browR.rotation.z = 0.4; mouth = 'frown'; armL.rotation.z = -0.5; armR.rotation.z = 0.5;
      body.position.y = Math.sin(t * 14) * 0.01; break;
    case 'fall': body.rotation.x = -Math.min(1, local * 2.5) * (Math.PI / 2); body.position.y = Math.min(1, local * 2.5) * 0.25; mouth = 'open'; break;
    default: body.position.y = breath; head.rotation.y = Math.sin(t * 0.7 + seed) * 0.15;
  }
  smile.visible = mouth === 'smile' || mouth === 'frown';
  smile.rotation.z = mouth === 'frown' ? Math.PI : 0; smile.position.y = mouth === 'frown' ? -0.21 : -0.17;
  open.visible = mouth === 'open'; open.scale.y = mouthOpen;
  line.visible = mouth === 'line';
  const bt = (t + seed * 1.7) % 3.6;
  eyes.scale.y = bt < 0.12 ? 0.15 : 1;
}

// ---------- scene build ----------
let story, timing, scene, built = -1, actors = {}, lights = [];

function terrain(color, r, room, texKind) {
  const size = 160, seg = room ? 1 : 40;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], base = new THREE.Color(color), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
    const n = Math.sin(x * 0.11) * Math.cos(z * 0.09) + Math.sin(x * 0.05 + z * 0.07) * 1.6;
    if (!room) pos.setY(i, Math.max(0, d - 16) * 0.06 * (1.2 + n) + (d > 16 ? n * 0.4 : 0));
    c.copy(base).multiplyScalar(0.9 + (Math.sin(x * 1.3) * Math.cos(z * 1.7) + 1) * 0.06 + r() * 0.04);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: paint(texKind || (room ? 'planks' : 'grass'), room ? 10 : 60) }));
  m.receiveShadow = true; return m;
}

function place(obj, x, z, rot = 0, scale = 1) { obj.position.set(x, 0, z); obj.rotation.y = rot; obj.scale.setScalar(scale); scene.add(obj); return obj; }
function addPointLight(x, y, z, color = '#ffd28a', power = 12) {
  if (lights.length >= 6) return;
  const l = new THREE.PointLight(color, power, 12, 1.8); l.position.set(x, y, z); scene.add(l); lights.push(l);
}
const timeOf = (sc) => sc.time || (sc.set === 'room' ? 'indoor' : 'day');

function buildScene(i) {
  const sc = story.scenes[i];
  const r = rng(hash(story.slug + ':' + (sc.set || 'village')));
  scene = new THREE.Scene(); lights = [];
  const time = timeOf(sc), T = TIMES[time] || TIMES.day;
  scene.fog = new THREE.Fog(T.fog, 30, 120);
  scene.add(skyDome(T.top, T.bot));
  const hemi = new THREE.HemisphereLight(T.hemiS, T.hemiG, T.hemiI); scene.add(hemi);
  const sun = new THREE.DirectionalLight(T.sun, T.sunI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512); sun.shadow.bias = -0.001; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 80 });
  scene.add(sun, sun.target); scene.userData.sun = sun; scene.userData.sunPos = T.sunPos;

  const set = SETS[sc.set] || SETS.village;
  scene.add(terrain(set.ground, r, set.room, set.tex));
  if (set.road) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 160), new THREE.MeshLambertMaterial({ color: '#3a3d44', map: paint('road', 1) }));
    road.rotation.x = -Math.PI / 2; road.position.set(-6, 0.02, 0); road.receiveShadow = true; scene.add(road);
    const dashM = new THREE.MeshLambertMaterial({ color: '#f2e6a0' });
    for (let z = -70; z < 70; z += 4) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.8), dashM); d.rotation.x = -Math.PI / 2; d.position.set(-6, 0.03, z); scene.add(d); }
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(8, 160), new THREE.MeshLambertMaterial({ color: '#a7a9ad' }));
    walk.rotation.x = -Math.PI / 2; walk.position.set(1.5, 0.015, 0); walk.receiveShadow = true; scene.add(walk);
  }
  if (set.water) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(300, 120), new THREE.MeshLambertMaterial({ color: '#3fa7d6' }));
    w.rotation.x = -Math.PI / 2; w.position.set(0, 0.12, -70); scene.add(w);
  }
  if (set.room) {
    const wallM = new THREE.MeshLambertMaterial({ color: '#efe2cc', map: paint('wall', 3) });
    const addWall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wallM); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = true; scene.add(m); };
    addWall(16, 6, 0, 3, -6, 0); addWall(16, 6, -7, 3, 0, Math.PI / 2); addWall(16, 6, 7, 3, 0, Math.PI / 2);
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.03, 32), new THREE.MeshLambertMaterial({ color: '#a8464a' })); rug.position.y = 0.02; rug.receiveShadow = true; scene.add(rug);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ color: time === 'night' ? '#30407a' : '#cfe8ff' })); win.position.set(2.5, 3.2, -5.84); scene.add(win);
    const lamp = new THREE.PointLight('#ffd9a0', time === 'night' ? 14 : 6, 14, 1.6); lamp.position.set(-1.5, 4.5, 1); scene.add(lamp);
    if (time === 'night') { sun.intensity = 0.5; hemi.intensity = 0.7; }
  }
  if (!set.room) for (let k = 0; k < 7; k++) {
    const a = r() * Math.PI * 2, d = 70 + r() * 50, cl = PROPS.cloud(k % 3);
    cl.position.set(Math.cos(a) * d, 28 + r() * 14, Math.sin(a) * d); cl.scale.setScalar(2.5 + r() * 2);
    cl.traverse((o) => (o.castShadow = false)); scene.add(cl);
  }
  for (const [type, n, rMin, rMax] of set.scatter) {
    for (let k = 0; k < n; k++) {
      const ang = r() * Math.PI * 2, d = rMin + r() * (rMax - rMin), x = Math.cos(ang) * d, z = Math.sin(ang) * d;
      if (set.road && x < -1.5 && x > -10.5) continue;
      const big = type === 'house' || type === 'building';
      place(PROPS[type](k % 4), x, z, big ? Math.atan2(-x, -z) : r() * Math.PI * 2, type === 'grass' || type === 'flower' ? 0.8 + r() * 0.6 : 0.85 + r() * 0.3);
      if (T.night && type === 'lamp') addPointLight(x, 3.3, z);
    }
  }
  for (const pr of sc.props || []) {
    if (!PROPS[pr.type]) continue;
    const x = pr.pos?.[0] ?? 0, z = pr.pos?.[1] ?? 0;
    place(PROPS[pr.type](pr.variant || 0), x, z, pr.rot ?? 0, pr.scale ?? 1);
    if (pr.type === 'campfire') addPointLight(x, 0.8, z, '#ff9a40', 18);
    if (pr.type === 'lamp' && T.night) addPointLight(x, 3.3, z);
  }
  actors = {};
  for (const ac of sc.actors || []) {
    const a = makeCharacter({ ...(story.cast?.[ac.id] || {}), ...(ac.look || {}) });
    a.position.set(ac.pos?.[0] ?? 0, 0, ac.pos?.[1] ?? 0);
    scene.add(a);
    actors[ac.id] = { obj: a, spec: ac, seed: hash(ac.id) % 10 };
  }
  snapAll(scene);
  postMat.uniforms.warm.value = T.warm;
  built = i;
}

function actorPos(spec, p) {
  const a = spec.pos || [0, 0], b = spec.to || a, k = spec.to ? ease(Math.min(1, p)) : 0;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

function updateScene(i, t, p) {
  const sc = story.scenes[i];
  for (const id in actors) {
    const { obj, spec, seed } = actors[id];
    const [x, z] = actorPos(spec, p);
    obj.position.x = x; obj.position.z = z;
    let action = spec.action || 'idle';
    const moving = spec.to && p < 1 && (action === 'walk' || action === 'run');
    if (spec.to && p >= 1 && (action === 'walk' || action === 'run')) action = spec.then || 'idle';
    let yaw;
    if (moving) yaw = Math.atan2(spec.to[0] - spec.pos[0], spec.to[1] - spec.pos[1]);
    else if (spec.face && actors[spec.face]) { const o = actors[spec.face].obj.position; yaw = Math.atan2(o.x - x, o.z - z); }
    else yaw = spec.yaw ?? 0;
    obj.rotation.y = yaw;
    animate(obj, action, t, p, seed);
  }
  const cam = sc.camera || {};
  const tgtId = cam.target || Object.keys(actors)[0];
  const tgt = actors[tgtId] ? actors[tgtId].obj.position.clone() : new THREE.Vector3(cam.at?.[0] ?? 0, 0, cam.at?.[1] ?? 0);
  if (cam.target2 && actors[cam.target2]) tgt.lerp(actors[cam.target2].obj.position, 0.5);
  let [dist, h, look] = { wide: [12, 4.5, 1.2], medium: [5.6, 2.2, 1.35], close: [3.3, 1.9, 1.75], extreme: [1.7, 1.95, 1.9], aerial: [9, 15, 0.5], low: [4.5, 0.5, 1.6] }[cam.shot || 'medium'];
  // default: camera sits in front of whoever it's following (slightly to the side), so we see faces
  let ang = cam.angle != null ? cam.angle * Math.PI / 180 : (actors[tgtId] ? actors[tgtId].obj.rotation.y : 0) + 0.4;
  const k = ease(p);
  switch (cam.move) {
    case 'push': dist *= 1 - 0.28 * k; break;
    case 'pull': dist *= 0.78 + 0.32 * k; break;
    case 'orbit': ang += 0.6 * k; break;
    case 'pan': ang += -0.3 + 0.6 * k; break;
    case 'rise': h += 4 * k; break;
    default: dist *= 1 - 0.05 * k;
  }
  if (actors[tgtId] && (cam.shot === 'close' || cam.shot === 'extreme')) {
    const hp = new THREE.Vector3(); actors[tgtId].obj.userData.head.getWorldPosition(hp);
    h += hp.y - look; look = hp.y - 0.05;
  }
  camera.position.set(tgt.x + Math.sin(ang) * dist, h, tgt.z + Math.cos(ang) * dist);
  if (cam.move === 'shake') { camera.position.x += Math.sin(t * 40) * 0.05; camera.position.y += Math.cos(t * 33) * 0.04; }
  camera.lookAt(tgt.x, look, tgt.z);
  const sun = scene.userData.sun, sp = scene.userData.sunPos;
  sun.position.set(tgt.x + sp[0], sp[1], tgt.z + sp[2]); sun.target.position.copy(tgt);
}

// ---------- captions ----------
function drawCaptions(t) {
  const words = timing.words;
  if (!timing.chunks) {
    const chunks = []; let cur = [];
    words.forEach((w, i) => { cur.push(i); if (cur.length >= 3 || /[.,!?;:]$/.test(w.word)) { chunks.push(cur); cur = []; } });
    if (cur.length) chunks.push(cur);
    timing.chunks = chunks;
  }
  const chunk = timing.chunks.find((c) => t >= words[c[0]].start - 0.05 && t < (words[c[c.length - 1] + 1]?.start ?? words[c[c.length - 1]].end + 0.4));
  if (!chunk) return;
  ctx.font = '900 84px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const parts = chunk.map((i) => words[i].word.toUpperCase());
  const widths = parts.map((s) => ctx.measureText(s).width);
  const gap = 24, total = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
  let x = (W - total) / 2; const y = H * 0.68;
  const pop = Math.min(1, Math.max(0, (t - words[chunk[0]].start + 0.05) / 0.1));
  ctx.save(); ctx.translate(W / 2, y); ctx.scale(0.85 + 0.15 * pop, 0.85 + 0.15 * pop); ctx.translate(-W / 2, -y);
  parts.forEach((s, j) => {
    const w = words[chunk[j]], active = t >= w.start && t < w.end + 0.08;
    ctx.lineWidth = 18; ctx.strokeStyle = '#000'; ctx.strokeText(s, x, y + 4);
    ctx.lineWidth = 14; ctx.strokeText(s, x, y);
    ctx.fillStyle = active ? '#ffd83b' : '#ffffff'; ctx.fillText(s, x, y);
    x += widths[j] + gap;
  });
  ctx.restore();
}
function drawHook(t) {
  if (!story.hook || t > 2.8) return;
  ctx.globalAlpha = t < 2.4 ? 1 : 1 - (t - 2.4) / 0.4;
  ctx.font = '900 66px "Arial Black", Arial, sans-serif';
  const lines = wrap(story.hook.toUpperCase(), 900), lh = 82, top = 250;
  ctx.fillStyle = '#ffd83b'; roundRect(70, top - 66, W - 140, lines.length * lh + 50, 28); ctx.fill();
  ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + i * lh));
  ctx.globalAlpha = 1;
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function wrap(text, max) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > max && line) { out.push(line); line = w; } else line = test; }
  if (line) out.push(line); return out;
}

// ---------- public API ----------
window.setup = (s, tm) => { story = s; timing = tm; built = -1; return true; };
window.renderAt = (t) => {
  let i = timing.scenes.findIndex((sc) => t >= sc.start && t < sc.end);
  if (i < 0) i = t < timing.scenes[0].start ? 0 : timing.scenes.length - 1;
  if (i !== built) buildScene(i);
  const sc = timing.scenes[i];
  const p = Math.min(1, Math.max(0, (t - sc.start) / (sc.end - sc.start)));
  updateScene(i, t, p);
  renderFrame();
  ctx.drawImage(gl, 0, 0, W, H);
  const since = t - sc.start;
  if (i > 0 && since < 0.2) { ctx.fillStyle = `rgba(0,0,0,${1 - since / 0.2})`; ctx.fillRect(0, 0, W, H); }
  if (t > timing.end - 0.6) { ctx.fillStyle = `rgba(0,0,0,${(t - (timing.end - 0.6)) / 0.6})`; ctx.fillRect(0, 0, W, H); }
  drawCaptions(t); drawHook(t);
  return out.toDataURL('image/jpeg', 0.92);
};
window.ready = true;
