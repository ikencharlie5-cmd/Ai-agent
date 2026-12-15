// Story world renderer. Loaded in headless Chrome by render.mjs.
// Exposes window.setup(story, timing) and window.renderAt(t) -> JPEG dataURL.
// Models come from Mini3D (assets.js); this file handles sets, lighting, animation, camera and captions.
import * as THREE from 'three';
import { PROPS, makeCharacter } from './assets.js';
import { makeCartoon, poseFor } from './cartoon2d.js';
import { rng, LOWPOLY } from './mini3d.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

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
const camera = new THREE.PerspectiveCamera(48, LW / LH, 0.3, 1200);

const rt = new THREE.WebGLRenderTarget(LW, LH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
rt.depthTexture = new THREE.DepthTexture(LW, LH);
// Looks: 'ps1' (270x480, vertex snap, 6 colours + dither) or 'toon' (540x960 cel shading, ink outlines, rich colour).
let TOON = false, CARTOON = false, CLAY = false; // cartoon = toon world + flat drawn 2D characters
const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = new THREE.ShaderMaterial({
  uniforms: { toon: { value: 0 }, dtex: { value: rt.depthTexture }, texel: { value: new THREE.Vector2(1 / LW, 1 / LH) }, tex: { value: rt.texture }, levels: { value: COLOR_LEVELS }, warm: { value: 0 }, mono: { value: 0 }, flip: { value: 0 }, clay: { value: 0 }, gseed: { value: 0 }, tint: { value: new THREE.Vector3(0, 0, 0) }, inkFade: { value: new THREE.Vector2(590, 600) }, inkW: { value: 1.5 }, glow: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tex, dtex; uniform float levels, warm, mono, toon, flip, clay, gseed; uniform vec2 texel; uniform vec3 tint; uniform vec2 inkFade; uniform float inkW, glow; varying vec2 vUv;
    float lin(vec2 uv){ float z = texture2D(dtex, uv).r; return 0.3 * 1200.0 / (1200.0 - z * (1200.0 - 0.3)); }
    float bayer(vec2 p){ int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
      float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return m[y*4+x] / 16.0 - 0.5; }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    void main(){ vec2 uv = flip > 0.5 ? vec2(1.0 - vUv.x, vUv.y) : vUv; vec3 c = toSRGB(max(texture2D(tex, uv).rgb, 0.0));
      if (clay > 0.5) {   // claymation: shallow depth of field around what's in the middle of the frame (a tabletop miniature)
        float d0 = lin(uv), df = lin(vec2(0.5, 0.52)), coc = clamp(abs(d0 - df) / max(df, 1.0) * 2.2, 0.0, 1.0);
        vec3 acc = c; float ws = 1.0;
        for (int k = 0; k < 12; k++) { float a = float(k) * 0.5236; for (int r = 1; r <= 2; r++) {
          acc += toSRGB(max(texture2D(tex, uv + vec2(cos(a), sin(a)) * texel * float(r) * 5.0 * coc * inkW).rgb, 0.0)); ws += 1.0; } }
        c = acc / ws; }
      c += vec3(warm, warm * 0.4, -warm * 0.6);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), mono); c = mix(c, tint, length(tint) > 0.0 ? 0.35 : 0.0);
      vec2 d = uv - 0.5; c *= 1.0 - 0.28 * smoothstep(0.3, 0.8, length(d * vec2(0.5625, 1.0)) * 1.5);
      if (clay > 0.5) {   // soft, warm, a little desaturated, with film grain that changes every stop-motion step
        float l = dot(c, vec3(0.3, 0.59, 0.11)); c *= mix(1.75, 1.0, smoothstep(0.08, 0.42, l)); l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.1); c = (c - 0.5) * 1.04 + 0.52;
        c += vec3(0.018, 0.008, -0.014);
        c += (fract(sin(dot(gl_FragCoord.xy + gseed * 13.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.045;
      } else if (toon > 0.5) {
        // ink outlines where depth jumps (relative, so far scenery gets lines too), then punchier colour
        float d0 = lin(uv), e = 0.0;
        for (int k = 0; k < 4; k++) { vec2 o = inkW * (k == 0 ? vec2(texel.x, 0.) : k == 1 ? vec2(-texel.x, 0.) : k == 2 ? vec2(0., texel.y) : vec2(0., -texel.y));
          e = max(e, abs(lin(uv + o) - d0) / d0); }
        float ink = smoothstep(0.05, 0.22, e) * (1.0 - smoothstep(inkFade.x, inkFade.y, d0)); // far lines fade out (fog: with the fog)
        // soft bloom: bright parts (fire, lamps, sun on white) bleed a little light around them
        vec3 b = vec3(0.0);
        for (int k = 0; k < 12; k++) { float a = float(k) * 0.5236; for (int r = 1; r <= 2; r++) {
          vec3 sm = toSRGB(max(texture2D(tex, uv + vec2(cos(a), sin(a)) * texel * 7.0 * float(r) * inkW / 1.5).rgb, 0.0));
          float sl = dot(sm, vec3(0.3, 0.59, 0.11)); b += sm * max(sl - 0.86, 0.0); } }
        c += glow * b / 24.0 * 3.0;
        float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.32); c = (c - 0.5) * 1.08 + 0.535;
        // split tone: cool shadows, warm highlights (film look)
        c += mix(vec3(-0.008, 0.0, 0.02), vec3(0.012, 0.006, -0.01), smoothstep(0.15, 0.85, l));
        c = mix(c, c * 0.18 + vec3(0.03, 0.02, 0.05), ink);
      } else
      c = floor(c * (levels - 1.0) + 0.5 + bayer(gl_FragCoord.xy)) / (levels - 1.0);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
const snapGLSL = `#include <project_vertex>
  // PS1 wobble, but only for points in front of the camera: snapping points behind it (big ground/road pieces)
  // throws whole triangles around from frame to frame = flicker
  if (gl_Position.w > 0.3) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * ${SNAP} + 0.5) / ${SNAP} * gl_Position.w;`;
const snapped = new WeakSet();
function snapAll(root) {
  if (TOON) return;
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
// toon: swap every lit material for a 3-band cel-shaded one (same colours/textures)
const grad = (() => { const t = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toonCache = new WeakMap();
function toonAll(root) {
  if (!TOON) return;
  root.traverse((o) => { if (!o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(toonOf) : toonOf(o.material); });
}
const CLAY_GLSL = `varying vec3 vClayP;
  float ch3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float cvn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(ch3(i), ch3(i + vec3(1,0,0)), f.x), mix(ch3(i + vec3(0,1,0)), ch3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(ch3(i + vec3(0,0,1)), ch3(i + vec3(1,0,1)), f.x), mix(ch3(i + vec3(0,1,1)), ch3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 clayN(vec3 p){ p *= 4.0; float n = cvn(p) + 0.5 * cvn(p * 2.3); float e = 0.15;
    return vec3(cvn(p + vec3(e,0,0)) - cvn(p), cvn(p + vec3(0,e,0)) - cvn(p), cvn(p + vec3(0,0,e)) - cvn(p)) / e + 0.0 * n; }`;
const clayCache = new Map();
const fract = (x) => x - Math.floor(x);
function clayOf(m) {   // plasticine: matte, soft sheen, thumb-print bumps in world space (no UVs needed)
  if (clayCache.has(m)) return clayCache.get(m);
  const c = new THREE.MeshStandardMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, roughness: 0.72, metalness: 0,
    transparent: m.transparent, opacity: m.opacity, side: m.side, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity ?? 1 });
  c.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vClayP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vClayP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = CLAY_GLSL + '\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + 0.22 * clayN(vClayP));');
  };
  c.customProgramCacheKey = () => 'clay'; clayCache.set(m, c); return c;
}
function toonOf(m) {
  if (CLAY) return (m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial) ? clayOf(m) : m;
  if (!(m.isMeshLambertMaterial || m.isMeshStandardMaterial)) return m;
  if (toonCache.has(m)) return toonCache.get(m);
  const t = new THREE.MeshToonMaterial({ color: m.color, map: m.map, vertexColors: m.vertexColors, gradientMap: grad,
    transparent: m.transparent, opacity: m.opacity, side: m.side, emissive: m.emissive, polygonOffset: m.polygonOffset,
    polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
  if (m.onBeforeCompile && m.emissive && m.emissive.getHex()) t.onBeforeCompile = m.onBeforeCompile;   // glowing parts glow in THEIR colour (traffic lights, lanterns), not plain white
  toonCache.set(m, t); return t;
}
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
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; if (TOON) { t.minFilter = THREE.NearestMipmapLinearFilter; } else { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } // toon: crisp up close, no far-off sparkle
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[key] = t);
}

// ---------- sky dome ----------
function skyDome(top, bottom) {
  const geo = new THREE.SphereGeometry(700, 16, 8);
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
  rain:   { top: '#6c7684', bot: '#b0b8c2', fog: '#a9b1bb', sun: '#e6ecf2', sunI: 1.0, hemiS: '#c9d2dc', hemiG: '#4a4f45', hemiI: 1.2, warm: -0.01, sunPos: [6, 20, 6], night: false, rain: true },
  snow:   { top: '#8ea4bf', bot: '#e4ebf3', fog: '#dfe6ee', sun: '#f4f8ff', sunI: 1.5, hemiS: '#e2ecf8', hemiG: '#8a96a6', hemiI: 1.35, warm: -0.015, sunPos: [8, 20, 8], night: false },
  fog:    { top: '#b9c1ca', bot: '#dde2e7', fog: '#d2d8de', sun: '#eef2f6', sunI: 1.1, hemiS: '#e2e8ee', hemiG: '#6a7078', hemiI: 1.35, warm: -0.01, sunPos: [6, 20, 6], night: false, fogNear: 6, fogFar: 64 },
  storm:  { top: '#2e3644', bot: '#5c6676', fog: '#4e5866', sun: '#aab6c6', sunI: 0.9, hemiS: '#8a96a8', hemiG: '#2a2e34', hemiI: 1.05, warm: -0.02, sunPos: [6, 20, 6], night: false, rain: true, sea: '#2a5a78', fogNear: 20, fogFar: 160 },
  indoor: { top: '#2a2a2a', bot: '#2a2a2a', fog: '#2a2420', sun: '#ffe2b8', sunI: 2.0, hemiS: '#ffe9cc', hemiG: '#6a5040', hemiI: 1.3, warm: 0.02, sunPos: [6, 12, 9], night: false },
};
// scatter: [prop, count, rMin, rMax]  — the near ring of scenery around the action
// backdrop: [prop, count, rMin, rMax, scaleMin, scaleMax, variant, arc]  — giant far pieces (mountains, skylines)
//   arc (optional) = [fromDeg, toDeg] limits where they go (0° = behind the default camera, i.e. -z)
const MTN = (v, n = 14, r0 = 140, r1 = 220, s0 = 45, s1 = 85, arc) => ['mountain', n, r0, r1, s0, s1, v, arc];
const SETS = {
  village: { ground: '#86c15a', scatter: [['house', 8, 12, 40], ['tree', 22, 9, 50], ['bush', 14, 7, 30], ['flower', 40, 4, 20], ['fence', 6, 8, 18], ['grass', 90, 3, 26]], backdrop: [MTN(0)] },
  forest:  { ground: '#5f9c48', scatter: [['pine', 60, 7, 60], ['tree', 18, 7, 45], ['rock', 12, 6, 30], ['bush', 16, 5, 22], ['grass', 90, 3, 22]], backdrop: [MTN(2, 16, 110, 180), MTN(1, 8, 220, 300, 90, 140)] },
  field:   { ground: '#9ccf5f', scatter: [['flower', 80, 3, 30], ['tree', 7, 14, 60], ['fence', 6, 9, 22], ['grass', 140, 3, 30]], backdrop: [MTN(0, 12, 170, 260, 55, 100)] },
  park:    { ground: '#7cbf52', scatter: [['tree', 24, 9, 40], ['bench', 4, 7, 14], ['lamp', 6, 7, 16], ['flower', 30, 4, 18], ['bush', 12, 6, 22], ['grass', 80, 3, 22]], backdrop: [['tower', 16, 80, 150, 1, 1.5]] },
  city:    { ground: '#7b7f87', tex: 'tiles', road: true, scatter: [['building', 26, 13, 45], ['lamp', 8, 6, 14], ['car', 6, 7, 20]], backdrop: [['tower', 26, 55, 140, 1, 1.8], MTN(1, 8, 260, 330, 90, 140)] },
  night_city: { ground: '#4a4d55', tex: 'tiles', road: true, scatter: [['building', 28, 13, 45], ['lamp', 10, 6, 16], ['car', 5, 7, 20]], backdrop: [['tower', 30, 55, 140, 1, 1.8]] },
  kitcity: { ground: '#86b86a', sink: 0.5, scatter: [], backdrop: [['tower', 40, 120, 220, 1, 2.2], MTN(1, 8, 260, 330, 90, 140)] },
  school:  { ground: '#8fbf62', scatter: [['building', 4, 16, 30], ['tree', 14, 9, 36], ['bench', 4, 7, 12], ['fence', 6, 11, 20], ['grass', 60, 3, 18]], backdrop: [MTN(0, 12, 160, 240)] },
  beach:   { ground: '#ead39a', tex: 'sand', water: true, scatter: [['rock', 10, 7, 30], ['tree', 6, 10, 26]], backdrop: [MTN(2, 9, 120, 200, 50, 90, [100, 260])] },
  mountains: { ground: '#7c9a5c', scatter: [['pine', 40, 8, 50], ['rock', 24, 6, 40], ['grass', 60, 3, 20]], backdrop: [MTN(1, 14, 70, 130, 50, 90), MTN(1, 10, 180, 280, 100, 160)] },
  desert:  { ground: '#e0b27a', tex: 'sand', scatter: [['rock', 18, 7, 50], ['mountain', 6, 30, 60]], backdrop: [MTN(3, 16, 110, 220, 35, 80)], scatterScale: { mountain: [6, 12, 3] } },
  kingdom: { ground: '#86c15a', scatter: [['house', 10, 14, 45], ['tree', 18, 10, 50], ['fence', 6, 9, 18], ['grass', 80, 3, 24]], backdrop: [['castle', 1, 70, 70, 3, 3, 0, [0, 0]], MTN(0, 14, 170, 260, 60, 110)] },
  room:    { ground: '#b98e64', room: true, scatter: [] },
  // sets built from the CC0 lowpoly kit (kit:<pack/model> scatter): real trees, rocks, buildings
  kitpark:   { ground: '#7cbf52', scatter: [['kit:lowpoly/tree_oak', 14, 9, 40], ['kit:lowpoly/tree_autumn', 8, 10, 40], ['kit:lowpoly/bush', 14, 6, 26], ['kit:lowpoly/bush_large', 6, 8, 30], ['kit:lowpoly/flower_red', 30, 4, 18], ['kit:lowpoly/rock_small', 8, 6, 22], ['grass', 80, 3, 22]], backdrop: [['tower', 16, 80, 150, 1, 1.5]] },
  kitforest: { ground: '#5f9c48', scatter: [['kit:lowpoly/tree_pine_tall', 26, 8, 60], ['kit:lowpoly/tree_pine', 26, 7, 50], ['kit:lowpoly/tree_dark', 10, 8, 45], ['kit:lowpoly/rock_large', 8, 7, 30], ['kit:lowpoly/stump', 8, 5, 22], ['kit:lowpoly/log', 5, 6, 22], ['kit:lowpoly/mushroom_red', 14, 4, 16], ['kit:lowpoly/bush', 12, 5, 22], ['grass', 80, 3, 22]], backdrop: [MTN(2, 16, 110, 180), MTN(1, 8, 220, 300, 90, 140)] },
  kitfarm:   { ground: '#9ccf5f', scatter: [['kit:lowpoly/tree_fat', 8, 12, 50], ['kit:lowpoly/tree_oak', 6, 14, 55], ['kit:lowpoly/fence', 14, 8, 20], ['kit:lowpoly/barrels', 3, 7, 14], ['kit:lowpoly/pumpkin', 10, 5, 16], ['kit:lowpoly/flower_red', 30, 4, 24], ['grass', 120, 3, 30]], backdrop: [MTN(0, 12, 170, 260, 55, 100)] },
  kitdesert: { ground: '#e0b27a', tex: 'sand', scatter: [['kit:lowpoly/cactus', 18, 6, 45], ['kit:lowpoly/rock_tall', 10, 8, 50], ['kit:lowpoly/rock_large', 12, 6, 40], ['kit:lowpoly/rock_small', 16, 4, 25]], backdrop: [MTN(3, 16, 110, 220, 35, 80)] },
  kittown:   { ground: '#86b86a', scatter: [['kit:lowpoly/building_a', 3, 13, 40], ['kit:lowpoly/building_b', 3, 13, 40], ['kit:lowpoly/building_c', 3, 13, 40], ['kit:lowpoly/building_d', 3, 13, 40], ['kit:lowpoly/building_e', 3, 13, 40], ['kit:lowpoly/building_f', 3, 13, 40], ['kit:lowpoly/tree_oak', 10, 8, 40], ['kit:lowpoly/bush', 12, 6, 24], ['grass', 60, 3, 20]], backdrop: [['kit:lowpoly/skyscraper_a', 6, 90, 160, 1, 1.4], ['tower', 20, 90, 170, 1, 1.8]] },
  kitbeach:  { ground: '#ead39a', tex: 'sand', water: true, scatter: [['kit:lowpoly/tree_palm', 12, 8, 30], ['kit:lowpoly/rock_large', 8, 7, 30], ['kit:lowpoly/crab', 4, 5, 12]], backdrop: [MTN(2, 9, 120, 200, 50, 90, [100, 260])] },
};

// ---------- actors ----------
const ease = (x) => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
function animate(a, action, t, local, seed) {
  const { body, legL, legR, armL, armR, head, eyes, browL, browR, smile, open, line, s, steam, sweat, tears } = a.userData;
  let rage = 0; steam.forEach((p) => (p.visible = false)); sweat.visible = false; tears.forEach((x) => (x.visible = false));
  eyes.scale.set(1, 1, 1);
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
      tears.forEach((x) => { x.visible = true; x.scale.y = 0.6 + Math.abs(Math.sin(t * 3)) * 0.6; });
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
      browL.position.y = browR.position.y = 0.23; body.position.y = local < 0.15 ? Math.sin(local * 40) * 0.05 : 0;
      eyes.scale.set(1.3, 1.3, 1); sweat.visible = true; sweat.position.y = 0.22 - (t * 0.25 % 0.3); break;
    case 'angry':
      browL.rotation.z = -0.4; browR.rotation.z = 0.4; mouth = 'frown'; armL.rotation.z = -0.5; armR.rotation.z = 0.5;
      body.position.y = Math.sin(t * 14) * 0.01; rage = Math.min(1, local * 3);
      steam.forEach((p, k) => { const ph = (t * 1.6 + k * 0.33) % 1; p.visible = true; p.position.y = 0.42 + ph * 0.5;
        p.scale.setScalar(0.6 + ph * 1.2); }); break;
    case 'fall': body.rotation.x = -Math.min(1, local * 2.5) * (Math.PI / 2); body.position.y = Math.min(1, local * 2.5) * 0.25; mouth = 'open'; break;
    default: body.position.y = breath; head.rotation.y = Math.sin(t * 0.7 + seed) * 0.15;
  }
  smile.visible = mouth === 'smile' || mouth === 'frown';
  smile.rotation.z = mouth === 'frown' ? Math.PI : 0; smile.position.y = mouth === 'frown' ? -0.21 : -0.17;
  open.visible = mouth === 'open'; open.scale.y = mouthOpen;
  line.visible = mouth === 'line';
  const bt = (t + seed * 1.7) % 3.6;
  if (bt < 0.12) eyes.scale.y = 0.15;
  // rage = the face flushes red-purple (cartoon anger): skin colour multiplied toward magenta
  head.traverse((o) => { if (o.userData.mat === 'skin' && o.material?.color) o.material.color.setRGB(1 - 0.35 * rage, 1 - 0.8 * rage, 1 - 0.12 * rage); });
}

// ---------- scene build ----------
let story, timing, scene, built = -1, actors = {}, lights = [];

function terrain(color, r, room, texKind, road, water) {
  const size = room ? 160 : 700, seg = room ? 16 : 140;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = [], base = new THREE.Color(color), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
    const n = Math.sin(x * 0.11) * Math.cos(z * 0.09) + Math.sin(x * 0.05 + z * 0.07) * 1.6;
    if (!room) { let y = Math.max(0, d - 30) * 0.05 * (1.2 + n) + (d > 30 ? n * 0.6 : 0);
      if (road) y *= Math.min(1, Math.max(0, (Math.abs(x + 2) - 10) / 12));   // keep the street corridor flat
      if (water && z < -12) y = Math.min(y, -0.4);                                // beach: the sea floor stays under the water
      pos.setY(i, Math.max(0, y)); }
    c.copy(base).multiplyScalar(0.9 + (Math.sin(x * 1.3) * Math.cos(z * 1.7) + 1) * 0.06 + r() * 0.04);
    if (TOON && !room) { // big soft meadow patches: lighter/yellower and darker/bluer areas, so the ground isn't one flat colour
      const k = Math.sin(x * 0.19 + 1.3) * Math.cos(z * 0.16 - 0.7) * 0.7 + Math.sin((x - z) * 0.31 + 2.1) * 0.3;
      c.offsetHSL(k * 0.018, -Math.abs(k) * 0.04, k * 0.045); }
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map: paint(texKind || (room ? 'planks' : 'grass'), room ? 10 : 260) }));
  m.receiveShadow = true; return m;
}

// Footprint radius of each prop (at scale 1), so scattered scenery never overlaps.
const FOOT = { house: 2.8, building: 4, tower: 4.8, castle: 9, mountain: 1, tree: 1.1, pine: 1.4, bush: 0.7, rock: 0.7,
  bench: 1.1, lamp: 0.4, lighthouse: 2.8, ship: 3, lens: 0.8, firetower: 2.3, carriage: 2, sack: 0.4, bridge: 13, river: 4.5, spiral: 2.4, barn: 4.2, bucket: 0.3, oven: 1.7, loaf: 0.4, ring: 0.3, goblet: 0.15, sheep: 0.5, sidewalk: 1.3, chest: 0.6, chimney: 0.6, smoke: 0.3, fireplace: 1.4, hull: 2, siegetower: 1.6, sign: 0.4, dog: 0.5, horse: 1.1, firewagon: 1.8, bus: 3.2, glow: 0.3, hydrant: 0.4, trafficlight: 0.4, speedbump: 0.6, trafficcone: 0.3, ladder: 0.5, apartment: 3.2, bicycle: 0.6, racecar: 1.7, crosswalk: 3.5, roadster: 1.6, cart: 0.5, shelf: 1.5, exitsign: 0.6, curtain: 5, train: 4, tracks: 13, pencil: 0.1, eraser: 0.1, paper: 0.1, pizzabox: 0.2, mud: 0.1, lifetower: 1.5, parasol: 1, belltower: 2.4, bigbell: 1.1, bell: 0.8, basin: 0.4, pebbles: 0.3, fence: 1.8, car: 1.4, crate: 0.6, table: 1, chair: 0.4, campfire: 0.7, bed: 1.3, door: 1.6, broom: 0.3 };
let taken = [], bobbers = [], movers = []; // bobbers: props that bounce (pr.bob), e.g. a dancing bridge
// Is there room for a prop of radius rad at x,z? Mountains may overlap each other a little (ranges), nothing else may.
function free(type, x, z, rad) {
  for (const o of taken) {
    const k = 1;
    if (Math.hypot(x - o.x, z - o.z) < (rad + o.rad) * k) return false;
  }
  return true;
}
// flat things lying on the ground: pulled toward the camera in the depth test so they never flicker against it
function decal(opts, level) { return new THREE.MeshLambertMaterial({ ...opts, polygonOffset: true, polygonOffsetFactor: -level, polygonOffsetUnits: -level * 4 }); }
function place(obj, x, z, rot = 0, scale = 1) { obj.userData.blocker = true; obj.position.set(x, 0, z); obj.rotation.y = rot; obj.scale.setScalar(scale); scene.add(obj); return obj; }
function addPointLight(x, y, z, color = '#ffd28a', power = 12) {
  if (lights.length >= 6) return;
  const l = new THREE.PointLight(color, power, 12, 1.8); l.position.set(x, y, z); scene.add(l); lights.push(l);
}
const set0 = (sc) => SETS[sc.set] || SETS.village;
const timeOf = (sc) => sc.time || (sc.set === 'room' ? 'indoor' : 'day');

function buildScene(i) {
  const sc = story.scenes[i];
  const r = rng(hash(story.slug + ':' + (sc.set || 'village')));
  scene = new THREE.Scene(); lights = []; taken = []; bobbers = []; movers = []; shotKey = ''; hidden.length = 0;
  const time = timeOf(sc), T = TIMES[time] || TIMES.day;
  scene.fog = new THREE.Fog(T.fog, T.fogNear ?? 70, T.fogFar ?? (set0(sc).room ? 120 : 420));
  postMat.uniforms.inkFade.value.set(T.fogNear != null ? T.fogNear * 1.5 : set0(sc).water ? 300 : 590, T.fogFar != null ? T.fogFar * 0.6 : set0(sc).water ? 380 : 600); // beach: no ink on the far sea edge (it shimmers)
  scene.add(skyDome(T.top, T.bot));
  // falling rain streaks (rain / storm): two stacked 18-high slabs of slanted lines riding in front of the camera
  if (camera.userData.rain) { camera.remove(camera.userData.rain); camera.userData.rain = null; }
  if (T.rain && !set0(sc).room) {
    const rr = rng(77), pos = [];
    for (let k = 0; k < 1400; k++) { const x = -10 + rr() * 20, y = rr() * 18, z = -1.5 - rr() * 16; pos.push(x, y, z, x + 0.12, y - 0.85, z); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: '#dfe8f2', transparent: true, opacity: time === 'storm' ? 0.6 : 0.45, depthWrite: false, fog: false });
    const g = new THREE.Group(); for (const y0 of [-9, 9]) { const l = new THREE.LineSegments(geo, mat); l.position.y = y0; g.add(l); }
    camera.add(g); camera.userData.rain = g; scene.add(camera);
  }
  const hemi = new THREE.HemisphereLight(T.hemiS, T.hemiG, T.hemiI * (TOON ? 1.25 : 1)); scene.add(hemi);
  const sun = new THREE.DirectionalLight(T.sun, T.sunI * (TOON ? 1.2 : 1));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 });
  scene.add(sun, sun.target); scene.userData.sun = sun; scene.userData.sunPos = T.sunPos;

  const set = SETS[sc.set] || SETS.village;
  const snowy = (time === 'snow' || sc.snow) && !set.room;
  { const tg = terrain(snowy ? '#eef2f7' : set.ground, r, set.room, snowy ? 'grass' : set.tex, set.road, set.water); tg.position.y -= set.sink || 0; scene.add(tg); }   // sink: ground under a model-pack city sits below the street tiles
  if (set.road) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 600, 2, 150), decal({ color: '#3a3d44', map: paint('road', 1) }, 2));
    road.rotation.x = -Math.PI / 2; road.position.set(-6, 0.04, 0); road.receiveShadow = true; scene.add(road);
    const dashM = decal({ color: '#f2e6a0' }, 3);
    for (let z = -150; z < 150; z += 4) { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.8), dashM); d.rotation.x = -Math.PI / 2; d.position.set(-6, 0.06, z); scene.add(d); }
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(8, 600, 2, 150), decal({ color: '#a7a9ad' }, 1));
    walk.rotation.x = -Math.PI / 2; walk.position.set(1.5, 0.02, 0); walk.receiveShadow = true; scene.add(walk);
  }
  if (set.water) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(900, 400, 90, 40), new THREE.MeshLambertMaterial({ color: T.sea || '#3fa7d6' }));
    w.rotation.x = -Math.PI / 2; w.position.set(0, 0.6, -214); scene.add(w);
  }
  if (set.room) {
    const wallM = new THREE.MeshLambertMaterial({ color: '#efe2cc', map: paint('wall', 3) });
    const addWall = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wallM); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = true; scene.add(m); };
    addWall(16, 6, 0, 3, -6, 0); addWall(16, 6, -7, 3, 0, Math.PI / 2); addWall(16, 6, 7, 3, 0, Math.PI / 2);
    if (!sc.noCeiling) { const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 44), new THREE.MeshLambertMaterial({ color: '#e9dcc4', map: paint('wall', 3) })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 6, 14); scene.add(ceil); } // faces down only: invisible from aerial shots
    const rug = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.03, 32), new THREE.MeshLambertMaterial({ color: '#a8464a' })); rug.position.y = 0.02; rug.receiveShadow = true; scene.add(rug);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ color: time === 'night' ? '#30407a' : '#cfe8ff' })); win.position.set(2.5, 3.2, -5.84); scene.add(win);
    const lamp = new THREE.PointLight('#ffd9a0', time === 'night' ? 14 : 6, 14, 1.6); lamp.position.set(-1.5, 4.5, 1); scene.add(lamp);
    if (time === 'night') { sun.intensity = 0.5; hemi.intensity = 0.7; }
  }
  if (!set.room) for (let k = 0; k < 12; k++) {
    const a = r() * Math.PI * 2, d = 120 + r() * 160, cl = PROPS.cloud(k % 3);
    cl.position.set(Math.cos(a) * d, 45 + r() * 40, Math.sin(a) * d); cl.scale.setScalar(5 + r() * 5);
    cl.traverse((o) => (o.castShadow = false)); scene.add(cl);
  }
  // the story's own props go first so scenery keeps clear of them
  for (const pr of sc.props || []) { const f = pr.type === 'kit' ? (/^(lowpoly|furniture)\//.test(pr.model) ? KIT_FOOT[pr.model] : null) : FOOT[pr.type];
    if (f) taken.push({ type: pr.type, x: pr.pos?.[0] ?? 0, z: pr.pos?.[1] ?? 0, rad: f * (pr.scale ?? 1) }); }
  const bFoot = (type) => type.startsWith('kit:') ? KIT_FOOT[type.slice(4)] ?? 1 : FOOT[type];
  const bMake = (type, v) => { if (!type.startsWith('kit:')) return PROPS[type](v); const o = kitClone(type.slice(4)) || new THREE.Group(); toonAll(o); return o; };
  for (const [type, n, rMin, rMax, s0, s1, variant, arc] of set.backdrop || []) {
    for (let k = 0; k < n; k++) {
      let x, z, sc, ok = false;
      for (let tries = 0; tries < 14 && !ok; tries++) {
        const deg = arc ? arc[0] + (n > 1 ? (k / (n - 1)) : 0.5) * (arc[1] - arc[0]) + (r() - 0.5) * 10 * (arc[1] !== arc[0]) : r() * 360;
        const a = deg * Math.PI / 180, d = rMin + r() * (rMax - rMin);
        x = Math.sin(a) * d; z = -Math.cos(a) * d; sc = s0 + r() * (s1 - s0);
        ok = !(set.road && Math.abs(x + 6) < 8 && type !== 'mountain') && !(set.water && z < -13 && type !== 'mountain') && free(type, x, z, bFoot(type) * sc);
      }
      if (!ok) continue;
      taken.push({ type, x, z, rad: bFoot(type) * sc });
      const o = place(bMake(type, snowy && type === 'mountain' ? 0 : variant ?? k % 4), x, z, type === 'mountain' ? r() * 6.3 : Math.atan2(-x, -z), sc);
      if (type !== 'mountain') o.userData.foot = bFoot(type) * sc;
      o.traverse((m) => { m.castShadow = false; });
    }
  }
  for (const [type, n, rMin, rMax] of set.scatter) {
    if (snowy && (type === 'grass' || type === 'flower')) continue; // buried under the snow
    for (let k = 0; k < n; k++) {
      const isKit = type.startsWith('kit:'), kname = type.slice(4);
      if (isKit && !KIT[kname]) break;
      const foot = isKit ? KIT_FOOT[kname] : FOOT[type];
      const big = type === 'house' || type === 'building' || (isKit && /building|skyscraper|hangar/.test(kname)), cs = set.scatterScale?.[type], solid = foot != null;
      let x, z, sc, ok = false;
      for (let tries = 0; tries < (solid ? 14 : 1) && !ok; tries++) {
        const ang = r() * Math.PI * 2, d = rMin + r() * (rMax - rMin); x = Math.cos(ang) * d; z = Math.sin(ang) * d;
        sc = cs ? cs[0] + r() * (cs[1] - cs[0]) : type === 'grass' || type === 'flower' ? 0.8 + r() * 0.6 : 0.85 + r() * 0.3;
        // big pieces keep their whole footprint off the road and out of the action area
        const rad = solid ? foot * sc : 0;
        ok = !(set.road && x < -1.5 + rad && x > -10.5 - rad) && (!solid || (d - rad > 5 && free(type, x, z, rad)));
      }
      if (!ok) continue;
      if (solid) taken.push({ type, x, z, rad: foot * sc });
      let mk = isKit ? kitClone(kname) : PROPS[type](cs ? cs[2] : k % 4);
      if (isKit) { toonAll(mk); mk.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); }
      const o = place(mk, x, z, big ? Math.atan2(-x, -z) : r() * Math.PI * 2, sc);
      if (solid && type !== 'mountain') o.userData.foot = foot * sc;
      if (T.night && type === 'lamp') addPointLight(x, 3.3, z);
    }
  }
  for (const pr of sc.props || []) {
    const x = pr.pos?.[0] ?? 0, z = pr.pos?.[1] ?? 0;
    if (pr.type === 'beam') { // glowing light beam: apex at pos (height y), pointing along rot (radians), length len
      const L = pr.len ?? 60, geo = new THREE.ConeGeometry(pr.width ?? 4, L, 24, 1, true);
      geo.translate(0, -L / 2, 0); geo.rotateX(-Math.PI / 2);
      const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: pr.color || '#fff3b0', transparent: true, opacity: pr.opacity ?? 0.3,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      b.position.set(x, pr.y ?? 12, z); b.rotation.y = pr.rot ?? 0; b.rotation.x = pr.tilt ?? 0.04; scene.add(b);
      addPointLight(x, pr.y ?? 12, z, '#fff1a0', 30); continue;
    }
    if (pr.type === 'decal') {   // painted text on a flat plate: {type:'decal', text, pos, y, rot, tilt, w, h, color, bg, mirror}
      const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * (pr.h ?? 0.4) / (pr.w ?? 2)); const g = c.getContext('2d');
      if (pr.bg) { g.fillStyle = pr.bg; g.fillRect(0, 0, c.width, c.height); }
      g.save(); if (pr.mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
      g.fillStyle = pr.color || '#d6202a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = c.height * 0.8; g.font = `900 ${fs}px Arial Black, Arial, sans-serif`;
      while (g.measureText(pr.text || '').width > c.width * 0.94 && fs > 8) { fs -= 4; g.font = `900 ${fs}px Arial Black, Arial, sans-serif`; }
      g.fillText(pr.text || '', c.width / 2, c.height / 2 + fs * 0.04); g.restore();
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(pr.w ?? 2, pr.h ?? 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: !pr.bg, toneMapped: false }));
      const d = new THREE.Group(); m.rotation.x = -(pr.tilt ?? 0); d.add(m); d.position.set(x, pr.y ?? 1, z); d.rotation.y = pr.rot ?? 0; scene.add(d);
      if (pr.to) movers.push({ o: d, a: [x, z], b: pr.to, from: pr.from ?? 0, tilt: 0 });
      continue;
    }
    if (pr.type === 'kit') {   // artist-made model from pipeline/scene/models/<pack>/<name>.glb (Kenney, MIT): {type:'kit', model:'city/road-straight', scale, rot, y}
      const o = kitClone(pr.model); if (!o) { console.log('kit: missing ' + pr.model); continue; }
      for (const d of [].concat(pr.decal || [])) o.add(decalMesh(d));   // decal: {text, mirror, x, y, z (vehicle-local), w, h, color, outline, bg, tilt}
      toonAll(o); if (pr.glass ?? /^lowpoly\/(taxi|police_car|ambulance|firetruck|sedan|suv|van|delivery|truck|garbage|hatchback|race_car|tractor)/.test(pr.model)) glassify(o);
      const flat = /road|pavement|grass\b|track-(straight|corner|finish|bump)/.test(pr.model); o.traverse((m) => { if (m.isMesh) { m.castShadow = !flat; m.receiveShadow = true; } });
      o.scale.setScalar(pr.scale ?? 1); o.position.set(x, pr.y ?? (flat ? 0.1 : 0), z); o.rotation.y = pr.rot ?? 0; scene.add(o);   // flat tiles sit just above the bumpy ground
      if (pr.to) movers.push({ o, a: [x, z], b: pr.to, from: pr.from ?? 0, until: pr.until, tilt: 0, hopZ: pr.hopZ, hopAmp: pr.hop ?? 0.25, lin: pr.drive ?? /vehicle|lowpoly/.test(pr.model) });   // hopZ: bounce once while driving over z (a speed bump)
      else if (pr.bob) bobbers.push({ o, base: o.position.y, amp: +pr.bob || 0.15, hz: pr.bobHz ?? 3, grow: pr.grow });
      continue;
    }
    if (!PROPS[pr.type]) continue;
    const o = place(PROPS[pr.type](pr.variant || 0), x, z, pr.rot ?? 0, pr.scale ?? 1);
    o.userData.blocker = false; // props the story asked for are the point of the shot: never auto-hide them
    if (pr.y) o.position.y = pr.y;
    if (pr.tilt) o.rotation.x = pr.tilt;
    if (pr.lean) { o.rotation.order = "YXZ"; o.rotation.x = pr.lean; }   // lean = tilt in the prop's OWN frame (after rot): negative = top toward the way it faces (-z local)
    if (pr.type === 'glow') o.traverse((m) => { if (m.isMesh && m.material && m.material.emissive && m.material.emissive.getHex()) m.material = new THREE.MeshBasicMaterial({ color: ['#ff2020', '#20ff50', '#fff4c0'][(pr.variant || 0) % 3] }); });   // bulbs stay pure colour // lean/tip a prop over (radians about x)
    if (pr.bob) bobbers.push({ o, base: o.position.y, amp: pr.bob, hz: pr.bobHz ?? 1.3, grow: pr.grow });
    // moving props: to [x,z] (and/or toY, toTilt in radians about the prop's own x axis, e.g. a tower tipping over), from = start fraction of the scene
    if (pr.to || pr.toY != null || pr.toTilt != null) movers.push({ o, a: [x, z], b: pr.to || [x, z], from: pr.from ?? 0, until: pr.until, tilt: pr.toTilt ?? 0, y1: pr.toY, lin: pr.drive });
    if (pr.type === 'ship' && pr.y == null) o.position.y = 0.45; // float on the sea (water level 0.6)
    if (pr.type === 'bigfire') addPointLight(x, (pr.y ?? 0) + 2, z, '#ff9a40', 40);
    if (pr.type === 'glow') addPointLight(x, pr.y ?? 0, z, ['#ff3030', '#30ff60', '#fff4c0'][(pr.variant || 0) % 3], 14);
    if (pr.type === 'campfire') addPointLight(x, 0.8, z, '#ff9a40', 18);
    if (pr.type === 'lamp' && T.night) addPointLight(x, 3.3, z);
  }
  actors = {};
  for (const ac of sc.actors || []) {
    const lk = { ...(story.cast?.[ac.id] || {}), ...(ac.look || {}) };
    const a = CARTOON ? makeCartoon(lk) : makeCharacter({ ...(TOON ? { headScale: 1.35 } : {}), ...lk });
    a.position.set(ac.pos?.[0] ?? 0, 0, ac.pos?.[1] ?? 0);
    // characters cast shadows on the world but never shadow themselves (animated self-shadow = blotchy flicker)
    a.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
    scene.add(a);
    actors[ac.id] = { obj: a, spec: ac, seed: hash(ac.id) % 10 };
  }
  // one fixed shadow area per scene (centre of all actor positions), so shadows never slide or jump mid-scene
  const pts = (sc.actors || []).flatMap((ac) => [ac.pos || [0, 0], ac.to || ac.pos || [0, 0]]);
  const cx = pts.length ? pts.reduce((a, p) => a + p[0], 0) / pts.length : 0, cz = pts.length ? pts.reduce((a, p) => a + p[1], 0) / pts.length : 0;
  sun.position.set(cx + T.sunPos[0], T.sunPos[1], cz + T.sunPos[2]); sun.target.position.set(cx, 0, cz);
  if (CARTOON) { const tint = { night: '#7d8cc0', sunset: '#ffe2cc', rain: '#cfd6de', storm: '#b4bfcf', snow: '#e6edf6', fog: '#e4e8ec', indoor: '#fff1e2' }[time] || '#ffffff';
    for (const id in actors) actors[id].obj.userData.mat?.color.set(tint); }
  toonAll(scene); snapAll(scene);
  // own copies of each head's materials, so one character's anger flush doesn't tint everyone sharing a material
  for (const id in actors) if (actors[id].obj.userData.head) actors[id].obj.userData.head.traverse((o) => { if (o.material && !o.userData.noTint) o.material = o.material.clone(); });
  postMat.uniforms.warm.value = T.warm;
  built = i;
}

// Like a game camera: any scenery piece between the camera and the subject is hidden for that frame.
const ray = new THREE.Raycaster(), hidden = [];
function findBlockers(from, to) {
  scene.updateMatrixWorld();
  const out = [];
  // anything right next to the camera, or standing in front of the subject inside the view (horizontal fov ~ ±20°)
  const vx = to.x - from.x, vz = to.z - from.z, D = Math.hypot(vx, vz) || 1, ux = vx / D, uz = vz / D;
  for (const o of scene.children) {
    const f = o.userData.foot; if (!f) continue;
    const wx = o.position.x - from.x, wz = o.position.z - from.z, along = wx * ux + wz * uz, lat = Math.abs(wx * uz - wz * ux);
    if (Math.hypot(wx, wz) < f + 5 || (along > 0 && along < D - f * 0.5 && lat - f < along * 0.37 + 1)) out.push(o);
  }
  // and anything the line of sight passes through
  const dir = to.clone().sub(from), len = dir.length(); dir.normalize();
  for (const y of [0, 0.8]) {
    ray.set(from, dir.clone().add(new THREE.Vector3(0, y / Math.max(1, len), 0)).normalize()); ray.far = len - 0.5;
    for (const hit of ray.intersectObjects(scene.children, true)) {
      let o = hit.object; while (o && !o.userData.blocker) o = o.parent;
      if (o && o.parent === scene) out.push(o);
    }
  }
  return out;
}

// actor movement: `to` over the scene, or over [from, until] (fractions of the scene). Walkers/runners move at a steady
// speed with a short speed-up/slow-down (no gliding ease); others ease. Knocked actors fly back fast and land.
const LOCO = ['walk', 'run', 'panic'];
const cruise = (q) => { const a = 0.12; if (q <= 0) return 0; if (q >= 1) return 1; const v = 1 / (1 - a);   // trapezoid speed profile
  return q < a ? v * q * q / (2 * a) : q > 1 - a ? 1 - v * (1 - q) * (1 - q) / (2 * a) : v * (q - a / 2); };
function actorQ(spec, p) { const f = spec.from ?? 0, u = spec.until ?? 1; return Math.max(0, Math.min(1, (p - f) / Math.max(0.05, u - f))); }
function actorK(spec, q) { const act = spec.action; if (spec.drive) return q;   // drive: true = rides in a vehicle (same steady speed as kit cars)
  return LOCO.includes(act) ? cruise(q) : act === 'knocked' ? 1 - Math.pow(1 - Math.min(1, q * 1.25), 2) : ease(q); }
function actorPos(spec, p) {
  const a = spec.pos || [0, 0], b = spec.to || a, k = spec.to ? actorK(spec, actorQ(spec, p)) : 0;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

let shotKey = '';
// Lip sync: the speaking actor's mouth follows the voice — open/close per syllable while a word is being said,
// shut between words. Speaker = scene "speaker" (actor id), else the actor doing "talk" in a line with its own voice.
function speakerOf(sc) {
  if (sc.speaker) return sc.speaker;
  if (!sc.voice) return null;
  const a = (sc.actors || []).find((x) => x.action === 'talk');
  return a ? a.id : null;
}
const syllables = (w) => Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length);
function talkLevel(t) {
  const w = timing.words.find((x) => t >= x.start && t < x.end);
  if (!w) return 0;
  const k = (t - w.start) / Math.max(0.05, w.end - w.start); return Math.abs(Math.sin(Math.PI * syllables(w.word.replace(/[^a-z]/gi, '')) * k));
}
function lipSync(obj, t) {
  const { smile, open, line } = obj.userData;
  const lvl = talkLevel(t);
  const isOpen = lvl > 0.12;
  smile.visible = false; open.visible = isOpen; line.visible = !isOpen;
  if (isOpen) open.scale.y = 0.35 + lvl * 1.0;
}
function updateScene(i, t, p, probe = false) {
  const sc = story.scenes[i];
  // bouncing props (pr.bob = height in units, bobHz, grow: amplitude ramps up over the scene); actors with bob:true ride along
  let bobOff = 0;
  for (const b of bobbers) { bobOff = b.amp * (b.grow ? p : 1) * Math.sin(t * b.hz * Math.PI * 2); b.o.position.y = b.base + bobOff; }
  if (camera.userData.rain) camera.userData.rain.position.y = -((t * 16) % 18);
  for (const mv of movers) {
    if (mv.y0 == null) mv.y0 = mv.o.position.y;
    const q = Math.max(0, Math.min(1, (p - mv.from) / Math.max(0.05, (mv.until ?? 1) - mv.from))), k = mv.lin ? q : ease(q);   // kit vehicles drive at a steady speed (drive:false eases)
    mv.o.position.x = mv.a[0] + (mv.b[0] - mv.a[0]) * k; mv.o.position.z = mv.a[1] + (mv.b[1] - mv.a[1]) * k;
    if (mv.y1 != null) mv.o.position.y = mv.y0 + (mv.y1 - mv.y0) * k;
    if (mv.hopZ != null) { const d = Math.abs(mv.o.position.z - mv.hopZ); mv.o.position.y = mv.y0 + (d < 1.3 ? mv.hopAmp * Math.cos(d / 1.3 * Math.PI / 2) : 0); mv.o.rotation.x = d < 1.3 ? -0.12 * Math.sin((mv.o.position.z - mv.hopZ) / 1.3 * Math.PI) : 0; }
    if (mv.tilt) mv.o.rotation.x = mv.tilt * k;
  }
  for (const id in actors) {
    const { obj, spec, seed } = actors[id];
    const [x, z] = actorPos(spec, p);
    const q = actorQ(spec, p);
    let action = spec.action || 'idle', arc = 0;
    if (spec.to && (action === 'jump' || action === 'knocked')) arc = Math.sin(Math.PI * Math.min(1, q * (action === 'knocked' ? 1.25 : 1))) * (spec.arc ?? (action === 'knocked' ? 1.4 : 1.6));
    obj.position.x = x; obj.position.z = z; obj.position.y = (spec.y ?? 0) + (spec.bob ? bobOff : 0) + arc;
    const loco = LOCO.includes(action), moving = spec.to && loco && q > 0 && q < 1;
    if (spec.to && q >= 1 && (loco || action === 'jump')) action = spec.then || 'idle';
    else if (spec.to && q <= 0 && (spec.from ?? 0) > 0 && loco) action = spec.before || 'idle';
    // stride phase from distance walked so feet plant (≈0.9 units per walk cycle, 1.7 per run cycle)
    let phase;
    if (moving) { const a = spec.pos || [0, 0], d = Math.hypot(spec.to[0] - a[0], spec.to[1] - a[1]) * actorK(spec, q); phase = d / (action === 'walk' ? 0.9 : 1.7) * Math.PI * 2 + seed; }
    let yaw;
    if (moving || (spec.to && action === 'jump' && q < 1)) yaw = Math.atan2(spec.to[0] - spec.pos[0], spec.to[1] - spec.pos[1]);
    else if (spec.to && action === 'knocked') yaw = Math.atan2(spec.pos[0] - spec.to[0], spec.pos[1] - spec.to[1]);   // faces where the hit came from
    else if (spec.face && actors[spec.face]) { const o = actors[spec.face].obj.position; yaw = Math.atan2(o.x - x, o.z - z); }
    else yaw = spec.yaw ?? 0;
    if (obj.userData.is2d) { obj.userData.pending = { action, t, p: spec.to ? q : p, phase, seed, yaw, talk: id === speakerOf(sc) ? talkLevel(t) : null }; continue; }
    obj.rotation.y = yaw;
    animate(obj, action, t, p, seed);
    if (id === speakerOf(sc)) lipSync(obj, t);
  }
  // camera: one shot, or an array of shots that split the scene into hard jump-cuts
  const cams = Array.isArray(sc.camera) ? sc.camera : [sc.camera || {}];
  const wts = cams.map((c) => c.dur ?? 1), wsum = wts.reduce((x, y) => x + y, 0);
  let ci = 0, acc = 0; while (ci < cams.length - 1 && p >= (acc + wts[ci]) / wsum) acc += wts[ci++];
  const cam = cams[ci], cp = Math.min(1, (p - acc / wsum) / (wts[ci] / wsum));
  const sceneDur = Math.max(0.3, (timing.scenes[i].end - timing.scenes[i].start) * wts[ci] / wsum);
  const shotT = cp * sceneDur;                         // seconds since this shot started
  const tgtId = cam.target || (cam.at ? null : Object.keys(actors)[0]);
  const tgt = actors[tgtId] ? actors[tgtId].obj.position.clone() : new THREE.Vector3(cam.at?.[0] ?? 0, 0, cam.at?.[1] ?? 0);
  let spread = 0;
  if (cam.target2 && actors[cam.target2]) { spread = tgt.distanceTo(actors[cam.target2].obj.position); tgt.lerp(actors[cam.target2].obj.position, 0.5); }
  const SHOTS = { wide: [18, 5, 1.4], medium: [5.6, 2.2, 1.35], close: [3.3, 1.9, 1.75], extreme: [2.3, 1.95, 1.9],
    aerial: [16, 26, 0.5], top: [1.6, 8, 0.1], low: [4.5, 0.5, 1.6], epic: [20, 1.0, 3.5], drone: [22, 13, 1], establishing: [40, 12, 3] };
  if (CARTOON) Object.assign(SHOTS, { medium: [5.4, 1.7, 1.2], close: [3.3, 1.55, 1.5], extreme: [2.3, 1.55, 1.55], low: [4.5, 0.5, 1.4] });
  else if (TOON) Object.assign(SHOTS, { medium: [6.2, 2.3, 1.5], close: [4.0, 2.05, 1.95], extreme: [2.9, 2.1, 2.05], low: [5, 0.5, 1.8] }); // big heads
  let [dist, h, look] = SHOTS[cam.shot || 'medium'] || SHOTS.medium;
  if (cam.lookY != null) { h += cam.lookY - look; look = cam.lookY; } // aim higher/lower (tall props like a lighthouse)
  let fov = { epic: 62, establishing: 55, extreme: 40, close: 44 }[cam.shot] || 48;
  // two-shot of actors standing far apart: back off until both fit
  if (spread && !['epic', 'aerial', 'drone', 'establishing'].includes(cam.shot)) dist = Math.max(dist, spread * (CARTOON ? 2.6 : 2.1) + 2);
  if (cam.zoom) { dist *= cam.zoom; if (cam.shot === 'aerial' || cam.shot === 'top') h = look + (h - look) * cam.zoom; } // overhead shots: zoom brings the camera down too
  // default: camera sits in front of whoever it's following (slightly to the side), so we see faces
  let ang = cam.angle != null ? cam.angle * Math.PI / 180 : (actors[tgtId] ? actors[tgtId].obj.rotation.y : 0) + 0.4;
  const k = ease(cp), fast = 1 - Math.pow(1 - Math.min(1, shotT / 0.35), 3);
  switch (cam.move) {
    case 'push': dist *= 1 - 0.28 * k; break;
    case 'pull': dist *= 0.78 + 0.32 * k; break;
    case 'orbit': ang += 0.6 * k; break;
    case 'spin': ang += -1.2 + 2.4 * k; break;                            // big fast orbit, centred on the front
    case 'pan': ang += -0.3 + 0.6 * k; break;
    case 'rise': h += 4 * k; break;
    case 'crane': h += 10 * k; dist *= 1 + 0.5 * k; look += 2 * k; break; // big rise + pull-back reveal
    case 'fly': dist *= 1.6 - 0.9 * k; h *= 1.3 - 0.5 * k; break;         // drone flying in
    case 'crash': dist *= 1.9 - 0.9 * fast; break;                        // brainrot crash-zoom in
    case 'whip': ang += (1 - fast) * 1.4; break;                          // whip pan landing on target
    case 'dolly': dist *= 0.7 + 0.8 * k; fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * 0.7 / (0.7 + 0.8 * k)) * 180 / Math.PI; break;
    default: dist *= 1 - 0.05 * k;
  }
  // actors standing up on something (spec.y, e.g. a bridge deck) or cam.y for 'at' shots: lift the whole shot
  const baseY = actors[tgtId] ? (actors[tgtId].spec.y ?? 0) : (cam.y ?? 0);
  h += baseY; look += baseY;
  if (actors[tgtId]?.obj.userData.head && (cam.shot === 'close' || cam.shot === 'extreme')) {
    const hp = new THREE.Vector3(); actors[tgtId].obj.userData.head.getWorldPosition(hp);
    h += hp.y - look; look = hp.y - 0.05;
  } else if (actors[tgtId]?.obj.userData.headH && (cam.shot === 'close' || cam.shot === 'extreme') && cam.lookY == null) {
    // 2D cartoon close-ups: aim from the character's real head height (kids are shorter) and sit the face a bit
    // above frame centre, so the captions (lower-middle, ~63% down) never cover the face
    const hy = actors[tgtId].obj.userData.headH * (actors[tgtId].obj.scale?.y || 1) + baseY, nl = hy - (cam.shot === 'extreme' ? 0.1 : 0.24);
    h += nl - look; look = nl;
  }
  camera.position.set(tgt.x + Math.sin(ang) * dist, h, tgt.z + Math.cos(ang) * dist);
  // brainrot fx: zoom punches (scene start 'boom', and on punch words), shakes
  const fx = [].concat(sc.fx || []);
  let punch = 0, shake = cam.move === 'shake' ? 0.05 : 0;
  if (fx.includes('boom') && ci === 0) punch = Math.max(punch, Math.max(0, 1 - (t - timing.scenes[i].start) / 0.4));
  for (const pt of timing.scenes[i].punches || []) if (t >= pt && t < pt + 0.4) punch = Math.max(punch, 1 - (t - pt) / 0.4);
  if (fx.includes('shake')) shake = Math.max(shake, 0.12);
  shake = Math.max(shake, punch * 0.25);
  if (window.__qa) shake = 0;   // QA ignores deliberate camera shake
  if (fx.includes('zoom')) fov *= 1 - 0.25 * ease(p);
  fov *= 1 - 0.22 * punch * punch;
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (shake) { camera.position.x += Math.sin(t * 47) * shake; camera.position.y += Math.cos(t * 39) * shake; }
  camera.lookAt(tgt.x, look, tgt.z);
  const blockers = findBlockers(camera.position, new THREE.Vector3(tgt.x, Math.min(look, 1.5), tgt.z));
  if (probe) return blockers;
  // decide what to hide ONCE per shot (sampled over the whole shot), so nothing pops in and out while the camera moves
  const key = i + ':' + ci;
  if (key !== shotKey) {
    shotKey = key;
    for (const o of hidden) o.visible = true; hidden.length = 0;
    const all = new Set(blockers), t0 = timing.scenes[i].start, sd = timing.scenes[i].end - t0;
    for (const f of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
      const ps = (acc + f * wts[ci] * 0.999) / wsum;
      for (const o of updateScene(i, t0 + ps * sd, ps, true)) all.add(o);
    }
    for (const o of all) { o.visible = false; hidden.push(o); }
    return updateScene(i, t, p);
  }
  if (shake) camera.rotation.z += Math.sin(t * 31) * shake * 0.25;
  // 2D cartoon actors: turn the card to the camera, then draw them looking the way they face
  for (const id in actors) { const { obj } = actors[id], q = obj.userData.pending; if (!q) continue;
    const cy = Math.atan2(camera.position.x - obj.position.x, camera.position.z - obj.position.z);
    obj.userData.spin.rotation.y = cy;
    let turn = Math.max(-1, Math.min(1, Math.sin(q.yaw - cy) * 1.2));
    // sticky side: near face-on, keep the side the character was last drawn facing, so a slow pan past the front
    // doesn't flip the pointing arm / profile back and forth (it only flips once the turn is clearly the other way)
    const ud = obj.userData; if (turn > 0.18) ud.side = 1; else if (turn < -0.18) ud.side = -1;
    if (ud.side && Math.sign(turn) !== ud.side) turn = ud.side * Math.max(Math.abs(turn) * 0.2, 1e-3);
    obj.userData.draw(poseFor(q.action, q.t, q.p, q.seed, turn, q.talk, q.phase)); }
  postMat.uniforms.mono.value = fx.includes('mono') ? 1 : 0;
  postMat.uniforms.flip.value = fx.includes('flip') && p >= (sc.flipFrom ?? 0) ? 1 : 0;   // mirror the picture (captions stay readable): 'flip' + flipFrom 0-1
  postMat.uniforms.tint.value.set(...(fx.includes('red') ? [1, 0.05, 0.05] : fx.includes('blue') ? [0.1, 0.3, 1] : [0, 0, 0]));

}

// ---------- captions ----------
// Brainrot style: 1-2 words at a time, huge, popping in, highlight colour rotates each chunk.
const HL = ['#ffd83b', '#3bff6f', '#3be3ff', '#ff4fd8', '#ff6a3b'];
function drawCaptions(t) {
  const words = timing.words;
  if (!timing.chunks) {
    const chunks = []; let cur = [];
    words.forEach((w, i) => { cur.push(i); if (cur.length >= 2 || w.word.length > 7 || /[.,!?;:]$/.test(w.word)) { chunks.push(cur); cur = []; } });
    if (cur.length) chunks.push(cur);
    timing.chunks = chunks;
  }
  const ci = timing.chunks.findIndex((c) => t >= words[c[0]].start - 0.05 && t < (words[c[c.length - 1] + 1]?.start ?? words[c[c.length - 1]].end + 0.4));
  if (ci < 0) return;
  const chunk = timing.chunks[ci];
  ctx.font = '900 112px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const parts = chunk.map((i) => words[i].word.toUpperCase());
  let widths = parts.map((s) => ctx.measureText(s).width);
  const gap = 28; let total = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
  const fit = Math.min(1, (W - 90) / total);
  const y = H * 0.64, age = t - words[chunk[0]].start + 0.05;
  const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.55 : age < 0.22 ? 1.15 - ((age - 0.12) / 0.1) * 0.15 : 1;
  const tilt = ((ci * 7919) % 5 - 2) * 0.018;
  ctx.save(); ctx.translate(W / 2, y); ctx.rotate(tilt); ctx.scale(pop * fit, pop * fit); ctx.translate(-W / 2, -y);
  let x = (W - total) / 2;
  parts.forEach((s, j) => {
    const w = words[chunk[j]], active = t >= w.start - 0.03;
    ctx.lineWidth = 24; ctx.strokeStyle = '#000'; ctx.strokeText(s, x + 6, y + 8);
    ctx.lineWidth = 18; ctx.strokeText(s, x, y);
    ctx.fillStyle = active && j === parts.length - 1 ? HL[ci % HL.length] : '#ffffff'; ctx.fillText(s, x, y);
    x += widths[j] + gap;
  });
  ctx.restore();
}
// Meme sticker text for a scene ("text": "BRO WHAT"): slams in tilted near the top.
function drawSticker(i, t) {
  const sc = story.scenes[i]; if (!sc.text) return;
  const age = t - timing.scenes[i].start; if (age < 0) return;
  ctx.font = '900 92px "Arial Black", Arial, sans-serif';
  const lines = wrap(sc.text.toUpperCase(), 860), lh = 104, top = 330;
  const sc0 = age < 0.15 ? 2.2 - (age / 0.15) * 1.2 : 1, rot = (i % 2 ? 1 : -1) * 0.07;
  ctx.save(); ctx.translate(W / 2, top + (lines.length - 1) * lh / 2); ctx.rotate(rot); ctx.scale(sc0, sc0); ctx.translate(-W / 2, -(top + (lines.length - 1) * lh / 2));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  lines.forEach((l, k) => {
    ctx.lineWidth = 26; ctx.strokeStyle = '#000'; ctx.strokeText(l, W / 2, top + k * lh);
    ctx.fillStyle = sc.textColor || '#ff3b3b'; ctx.fillText(l, W / 2, top + k * lh);
  });
  ctx.restore();
}
function drawHook(t) {
  // the first thing anyone sees: huge outlined words that slam in (thumbnail style), alternating yellow / white lines
  if (!story.hook || t > 2.8) return;
  ctx.save(); ctx.globalAlpha = t < 2.45 ? 1 : 1 - (t - 2.45) / 0.35;
  ctx.font = '900 124px "Arial Black", Arial, sans-serif';
  const lines = wrap(story.hook.toUpperCase(), 960), lh = 138, top = 230, cy = top + (lines.length - 1) * lh / 2;
  const s = t < 0.16 ? 1.9 - (t / 0.16) * 0.9 : 1;
  ctx.translate(W / 2, cy); ctx.rotate(-0.035); ctx.scale(s, s); ctx.translate(-W / 2, -cy);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  lines.forEach((l, i) => {
    const y = top + i * lh;
    ctx.lineWidth = 34; ctx.strokeStyle = '#000'; ctx.strokeText(l, W / 2 + 7, y + 9); ctx.strokeText(l, W / 2, y);
    ctx.fillStyle = i % 2 ? '#ffffff' : '#ffd83b'; ctx.fillText(l, W / 2, y);
  });
  ctx.restore();
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function wrap(text, max) {
  const out = []; let line = '';
  for (const w of text.split(' ')) { const test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > max && line) { out.push(line); line = w; } else line = test; }
  if (line) out.push(line); return out;
}

// ---------- public API ----------
window.setup = (s, tm) => {
  story = s; timing = tm; built = -1;
  CARTOON = s.look === 'cartoon'; CLAY = s.look === 'clay'; TOON = s.look === 'toon' || CARTOON || CLAY; LOWPOLY.on = !TOON; // toon = smooth round models
  const lw = TOON ? 1080 : LW, lh = TOON ? 1920 : LH;
  gl.width = lw; gl.height = lh; renderer.setSize(lw, lh, false); rt.setSize(lw, lh);
  postMat.uniforms.texel.value.set(1 / lw, 1 / lh); postMat.uniforms.toon.value = TOON ? 1 : 0; postMat.uniforms.clay.value = CLAY ? 1 : 0;
  postMat.uniforms.inkW.value = TOON ? 1.5 * lw / 540 * 0.9 : 1.5; postMat.uniforms.glow.value = TOON ? 1 : 0;
  ctx.imageSmoothingEnabled = TOON;
  if (TOON) { renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
  return true;
};
window.renderAt = (t0, opts = {}) => {
  // claymation: the world moves in 12 fps steps (animated "on twos"), with a tiny boil each step; captions stay smooth
  const step = CLAY ? Math.floor(t0 * 12) : 0, t = CLAY ? Math.max(t0 - (t0 * 12 - step) / 12, 0) : t0;
  let i = timing.scenes.findIndex((sc) => t >= sc.start && t < sc.end);
  if (i < 0) i = t < timing.scenes[0].start ? 0 : timing.scenes.length - 1;
  if (i !== built) buildScene(i);
  const sc = timing.scenes[i];
  const p = Math.min(1, Math.max(0, (t - sc.start) / (sc.end - sc.start)));
  updateScene(i, t, p);
  if (CLAY) { postMat.uniforms.gseed.value = step % 61;
    // stop-motion figures are posed for the camera: anyone not walking/driving turns most of the way to the lens
    for (const id in actors) { const A = actors[id], o = A.obj, sp = A.spec; if (!o || sp.drive || sp.action === 'sit' || sp.action === 'lie') continue;
      const moving = sp.to && ['walk', 'run', 'panic', 'jump', 'knocked'].includes(sp.action);
      if (moving) continue; const want = Math.atan2(camera.position.x - o.position.x, camera.position.z - o.position.z);
      let d = want - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * 0.8; } const h = (k) => fract(Math.sin(step * 91.7 + k * 13.3) * 43758.5);
    let k = 0; for (const id in actors) { const o = actors[id].obj; if (!o) continue; o.position.x += (h(k++) - 0.5) * 0.02; o.position.z += (h(k++) - 0.5) * 0.02; }
    camera.rotation.z += (h(99) - 0.5) * 0.004; }
  renderFrame();
  ctx.drawImage(gl, 0, 0, W, H);
  const since = t - sc.start, fx = [].concat(story.scenes[i].fx || []);
  // hard cuts (no fades). 'flash' = white flash frame on the cut.
  if (fx.includes('flash') && since < 0.18) { ctx.fillStyle = `rgba(255,255,255,${1 - since / 0.18})`; ctx.fillRect(0, 0, W, H); }
  drawSticker(i, t);
  drawCaptions(t0); drawHook(t0);
  return out.toDataURL('image/jpeg', 0.92);
};
// QA: render the 3D picture only (no captions/stickers/flash) and return it as 135x240 grey levels.
const qa = document.createElement('canvas'); qa.width = 135; qa.height = 240; const qctx = qa.getContext('2d', { willReadFrequently: true });
window.qaFrame = (t) => {
  window.__qa = true;
  let i = timing.scenes.findIndex((sc) => t >= sc.start && t < sc.end);
  if (i < 0) i = timing.scenes.length - 1;
  if (i !== built) buildScene(i);
  const sc = timing.scenes[i], p = Math.min(1, Math.max(0, (t - sc.start) / (sc.end - sc.start)));
  updateScene(i, t, p); renderFrame();
  qctx.drawImage(gl, 0, 0, 135, 240);
  const d = qctx.getImageData(0, 0, 135, 240).data, g = new Array(135 * 240);
  for (let k = 0; k < g.length; k++) g[k] = (d[k * 4] * 3 + d[k * 4 + 1] * 6 + d[k * 4 + 2]) / 10 | 0;
  return g;
};
// Channel art: render only the 3D picture at a custom low-res size (any aspect), same PS1 look.
window.renderArt = (t, lw, lh) => {
  window.__qa = true; // no camera shake
  gl.width = lw; gl.height = lh; renderer.setSize(lw, lh, false); rt.setSize(lw, lh); postMat.uniforms.texel.value.set(1 / lw, 1 / lh);
  camera.aspect = lw / lh; camera.updateProjectionMatrix();
  let i = timing.scenes.findIndex((sc) => t >= sc.start && t < sc.end);
  if (i < 0) i = timing.scenes.length - 1;
  if (i !== built) buildScene(i);
  const sc = timing.scenes[i], p = Math.min(1, Math.max(0, (t - sc.start) / (sc.end - sc.start)));
  updateScene(i, t, p); camera.aspect = lw / lh; camera.updateProjectionMatrix(); renderFrame();
  return gl.toDataURL('image/png');
};
// preload the artist model packs (pipeline/scene/models), then tell the renderer we're ready
const KIT = {};
const KIT_LIST = { city: ['building-garage', 'building-small-a', 'building-small-b', 'building-small-c', 'building-small-d', 'grass-trees-tall', 'grass-trees', 'grass', 'pavement-fountain', 'pavement', 'road-corner', 'road-intersection', 'road-split', 'road-straight-lightposts', 'road-straight'],
  racing: ['decoration-empty', 'decoration-forest', 'decoration-tents', 'track-bump', 'track-corner', 'track-finish', 'track-straight', 'track-tents', 'vehicle-motorcycle', 'vehicle-truck-green', 'vehicle-truck-purple', 'vehicle-truck-red', 'vehicle-truck-yellow'] };
KIT_LIST.lowpoly = ['ambulance', 'apple', 'banana', 'barrel', 'barrels', 'building_a', 'building_b', 'building_c', 'building_d', 'building_e', 'building_f', 'building_g', 'building_h', 'burger', 'bush', 'bush_large', 'cactus', 'cake', 'campfire', 'cargo_ship', 'carrot', 'cat', 'cheese', 'chest', 'coin', 'column', 'column_broken', 'cookie', 'crab', 'crate', 'cupcake', 'deer', 'delivery_flat', 'delivery_van', 'digger', 'donut', 'fence', 'firetruck', 'fish', 'flower_red', 'fox', 'fries', 'frog', 'garbage_truck', 'hangar', 'hatchback_sports', 'hot_dog', 'husky', 'ice_cream', 'log', 'mushroom_red', 'obelisk', 'pizza', 'police_car', 'pug', 'pumpkin', 'race_car', 'rock_large', 'rock_small', 'rock_tall', 'rocket', 'satellite_dish', 'sedan', 'sedan_sports', 'shiba', 'skyscraper_a', 'skyscraper_b', 'skyscraper_c', 'stag', 'stump', 'sushi', 'suv', 'suv_luxury', 'taco', 'target', 'taxi', 'tent', 'tractor', 'tree_autumn', 'tree_dark', 'tree_fat', 'tree_oak', 'tree_palm', 'tree_pine', 'tree_pine_tall', 'truck', 'truck_flat', 'van', 'watermelon', 'wolf'];
KIT_LIST.furniture = ['bathroomMirror', 'bathroomSink', 'bear', 'bedDouble', 'bookcaseClosedWide', 'bookcaseOpen', 'books', 'cabinetBedDrawerTable', 'cabinetTelevisionDoors', 'chairDesk', 'chairModernCushion', 'computerKeyboard', 'computerScreen', 'desk', 'hoodModern', 'kitchenCabinet', 'kitchenCoffeeMachine', 'kitchenFridgeBuiltIn', 'kitchenSink', 'kitchenStove', 'lampRoundFloor', 'lampRoundTable', 'lampSquareTable', 'loungeChairRelax', 'loungeSofa', 'loungeSofaCorner', 'plantSmall1', 'plantSmall2', 'pottedPlant', 'radio', 'rugRectangle', 'rugRound', 'shower', 'speaker', 'table', 'tableCoffee', 'tableRound', 'televisionModern', 'toilet'];
// lowpoly (Quaternius + Kenney CC0) and furniture (Kenney CC0) are normalized on load to a real-world size, standing on y=0, centred:
//   h = height, m = longest side, k = plain scale factor. A prop's own `scale` multiplies on top.
const CAR = { m: 3.5 }, BIG = { m: 5.6 }, FOOD = { m: 0.35 };
const KIT_SIZE = { taxi: CAR, police_car: CAR, sedan: CAR, sedan_sports: CAR, hatchback_sports: CAR, race_car: CAR, suv: { m: 3.7 }, suv_luxury: { m: 3.7 },
  van: { m: 4 }, delivery_van: { m: 4 }, ambulance: { m: 4.4 }, delivery_flat: BIG, truck: BIG, truck_flat: BIG, garbage_truck: BIG, firetruck: BIG, tractor: { m: 3.2 }, digger: { m: 5 },
  cargo_ship: { m: 30 }, rocket: { h: 12 },
  cat: { h: 0.5 }, pug: { h: 0.5 }, shiba: { h: 0.7 }, husky: { h: 0.85 }, fox: { h: 0.6 }, wolf: { h: 0.95 }, deer: { h: 1.7 }, stag: { h: 2.2 }, frog: { h: 0.3 }, crab: { h: 0.35 }, fish: { m: 0.6 },
  tree_oak: { h: 6 }, tree_pine: { h: 7 }, tree_pine_tall: { h: 10 }, tree_autumn: { h: 6 }, tree_palm: { h: 7 }, tree_fat: { h: 5 }, tree_dark: { h: 6 }, bush: { h: 0.9 }, bush_large: { h: 1.6 },
  rock_large: { h: 1.8 }, rock_small: { h: 0.5 }, rock_tall: { h: 3.5 }, stump: { h: 0.6 }, log: { m: 2.2 }, mushroom_red: { h: 0.45 }, flower_red: { h: 0.45 }, cactus: { h: 2.5 },
  cake: { m: 0.5 }, pizza: { m: 0.45 }, watermelon: { m: 0.45 }, pumpkin: { m: 0.6 },
  building_a: { h: 9 }, building_b: { h: 9 }, building_c: { h: 9 }, building_d: { h: 9 }, building_e: { h: 9 }, building_f: { h: 9 }, building_g: { h: 9 }, building_h: { h: 9 },
  skyscraper_a: { h: 30 }, skyscraper_b: { h: 30 }, skyscraper_c: { h: 30 }, hangar: { h: 7 }, tent: { h: 2.4 },
  barrel: { h: 1.1 }, barrels: { h: 1.2 }, crate: { h: 0.9 }, fence: { h: 1.1 }, campfire: { m: 1.1 }, chest: { h: 0.8 }, column: { h: 5 }, column_broken: { h: 3 },
  satellite_dish: { h: 3.5 }, coin: { m: 0.5 }, target: { h: 1.6 }, obelisk: { h: 6 } };
export const KIT_FOOT = {};   // footprint radius of each normalized kit model (for scatter spacing)
function normalizeKit(pack, n, root) {
  if (pack !== 'lowpoly' && pack !== 'furniture') return root;
  let skinned = false; root.traverse((m) => { if (m.isSkinnedMesh) { skinned = true; m.frustumCulled = false; } });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), sz = box.getSize(new THREE.Vector3());
  const want = pack === 'furniture' ? { k: 2.3 } : KIT_SIZE[n] || (/burger|donut|hot_dog|ice_cream|apple|banana|carrot|cheese|cookie|cupcake|fries|taco|sushi/.test(n) ? FOOD : { h: 1 });
  const f = want.k ?? (want.h ? want.h / Math.max(1e-6, sz.y) : want.m / Math.max(1e-6, sz.x, sz.y, sz.z));
  const g = new THREE.Group(); root.scale.multiplyScalar(f);
  const c = box.getCenter(new THREE.Vector3()).multiplyScalar(f);
  root.position.set(root.position.x * f - c.x, root.position.y * f - box.min.y * f, root.position.z * f - c.z);
  g.add(root); g.userData.skinned = skinned;
  KIT_FOOT[pack + '/' + n] = Math.max(sz.x, sz.z) * f * 0.5;
  return g;
}
const glassCache = new Map();
function glassify(o) {   // car-kit windows (the light-blue palette cell) become open: you see the driver inside; body panels show their inside
  o.traverse((m) => { if (!m.isMesh) return;
    const one = (mt) => { if (glassCache.has(mt)) return glassCache.get(mt); const g = mt.clone(); g.side = THREE.DoubleSide;
      g.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n if (diffuseColor.b > 0.88 && diffuseColor.g > 0.55 && diffuseColor.r > 0.4 && diffuseColor.b - diffuseColor.r > 0.12) discard;'); };
      g.customProgramCacheKey = () => 'glass'; glassCache.set(mt, g); return g; };
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material); });
}
function decalMesh(d) {   // painted lettering: lit like the paint it sits on, dark ink outline, fits its plate
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(64, Math.round(1024 * (d.h ?? 0.3) / (d.w ?? 1.5))); const g = c.getContext('2d');
  if (d.bg) { g.fillStyle = d.bg; g.fillRect(0, 0, c.width, c.height); }
  g.save(); if (d.mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let fs = c.height * 0.78; const font = (f) => `900 ${f}px "Arial Black", Impact, Arial, sans-serif`; g.font = font(fs);
  while (g.measureText(d.text || '').width > c.width * 0.9 && fs > 8) { fs -= 4; g.font = font(fs); }
  const y = c.height / 2 + fs * 0.05;
  if (d.outline !== false) { g.lineWidth = fs * 0.16; g.strokeStyle = d.outline || '#1b1b22'; g.strokeText(d.text || '', c.width / 2, y); }
  g.fillStyle = d.color || '#d6202a'; g.fillText(d.text || '', c.width / 2, y); g.restore();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = TOON ? new THREE.MeshToonMaterial({ map: tex, gradientMap: grad, transparent: !d.bg, alphaTest: 0.05 }) : new THREE.MeshLambertMaterial({ map: tex, transparent: !d.bg, alphaTest: 0.05 });
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w ?? 1.5, d.h ?? 0.3), mat); m.rotation.x = -(d.tilt ?? 0); m.position.set(d.x ?? 0, d.y ?? 1, d.z ?? 0); return m;
}
export function kitClone(name) {
  const src = KIT[name]; if (!src) return null;
  const o = src.userData.skinned ? SkeletonUtils.clone(src) : src.clone(true); o.userData = {}; return o;
}
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
Promise.all(Object.entries(KIT_LIST).flatMap(([pack, names]) => names.map((n) => loader.loadAsync(`./models/${pack}/${n}.glb`)
  .then((g) => { KIT[pack + '/' + n] = normalizeKit(pack, n, g.scene); }).catch((e) => console.log('kit load failed ' + pack + '/' + n + ': ' + e.message)))))
  .finally(() => { window.ready = true; });
