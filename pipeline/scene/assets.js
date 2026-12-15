// All characters and props, modeled with Mini3D scripts.
// To add a new prop: add a function to PROPS that calls Mini3D's API (m.box, m.sphere, m.cyl, ...).
import * as THREE from 'three';
import { build, toThree, model, rng } from './mini3d.js';

// ---------------- props ----------------
const leafCols = ['#5fae4a', '#4f9e3f', '#6dbb55', '#7cc35a'];
export const PROPS = {
  tree: (v = 0) => model('tree' + v, (m) => {
    const r = rng(11 + v * 7);
    m.mat('bark').cyl({ h: 1.6, rBot: 0.24, rTop: 0.14, seg: 7, pos: [0, 0.8, 0], color: '#7a5230', jitter: 0.02 });
    m.cyl({ h: 0.7, rBot: 0.07, rTop: 0.04, seg: 5, pos: [0.25, 1.5, 0], rot: [0, 0, -40], color: '#7a5230' });
    const c = leafCols[v % 4];
    m.mat('plastic');
    const clumps = [[0, 2.3, 0, 1.05], [0.6, 2.0, 0.2, 0.72], [-0.55, 2.05, -0.15, 0.75], [0.1, 2.9, -0.1, 0.78], [0.2, 2.2, 0.6, 0.6]];
    clumps.forEach(([x, y, z, s], i) => m.sphere({ r: s * (0.9 + r() * 0.2), seg: 7, rings: 5, pos: [x, y, z], color: i % 2 ? c : shade(c, 0.9), jitter: 0.07, seed: v * 10 + i, smooth: false }));
  }),
  pine: (v = 0) => model('pine' + v, (m) => {
    m.mat('bark').cyl({ h: 1, rBot: 0.16, rTop: 0.1, seg: 6, pos: [0, 0.5, 0], color: '#6b4527' });
    m.mat('plastic');
    [[1.25, 1.5, 1.4], [1.0, 1.3, 2.2], [0.7, 1.1, 2.9], [0.4, 0.8, 3.5]].forEach(([r, h, y], i) =>
      m.cone({ r, h, seg: 8, pos: [0, y, 0], color: i % 2 ? '#2f7a45' : '#378a50', jitter: 0.05, seed: v + i, smooth: false }));
  }),
  bush: (v = 0) => model('bush' + v, (m) => {
    [[0, 0.35, 0, 0.5], [0.4, 0.3, 0.1, 0.38], [-0.35, 0.28, 0.05, 0.36]].forEach(([x, y, z, s], i) =>
      m.sphere({ r: s, seg: 7, rings: 5, pos: [x, y, z], color: i ? '#4f9e3f' : '#5fae4a', jitter: 0.05, seed: v + i, smooth: false }));
  }),
  rock: (v = 0) => model('rock' + v, (m) => {
    m.mat('stone').sphere({ r: 0.55, seg: 7, rings: 5, scale: [1.2, 0.7, 1], pos: [0, 0.25, 0], color: '#8f9097', jitter: 0.12, seed: v, smooth: false });
  }),
  grass: (v = 0) => model('grass' + v, (m) => {
    m.radial(5, (a) => a.cone({ r: 0.05, h: 0.35, seg: 3, pos: [0.08, 0.17, 0], rot: [0, 0, -12], color: '#6cb84e' }));
  }),
  flower: (v = 0) => model('flower' + v, (m) => {
    const c = ['#ff6b9a', '#ffd34d', '#ffffff', '#b07bff'][v % 4];
    m.cyl({ h: 0.35, r: 0.02, seg: 4, pos: [0, 0.17, 0], color: '#3f8f3a' });
    m.radial(5, (a) => a.sphere({ r: 0.07, seg: 5, rings: 3, pos: [0.08, 0.36, 0], scale: [1, 0.5, 1], color: c }));
    m.sphere({ r: 0.05, seg: 5, rings: 3, pos: [0, 0.37, 0], color: '#ffb02e' });
  }),
  house: (v = 0) => model('house' + v, (m) => {
    const wall = ['#f2dcb8', '#e8c39e', '#f5e9d0', '#dcc0a0'][v % 4], roof = ['#b5453a', '#8a4b2f', '#5d6d8a', '#a35a3a'][v % 4];
    m.mat('planks').box({ size: [3.4, 2.4, 3], bevel: 0.04, pos: [0, 1.2, 0], color: wall });
    m.mat('wood').box({ size: [3.5, 0.25, 3.1], bevel: 0.03, pos: [0, 0.12, 0], color: '#9a8a78' });
    m.mat('shingles');
    m.box({ size: [3.9, 0.14, 2.05], bevel: 0.03, pos: [0, 3.05, 0.78], rot: [32, 0, 0], color: roof });
    m.box({ size: [3.9, 0.14, 2.05], bevel: 0.03, pos: [0, 3.05, -0.78], rot: [-32, 0, 0], color: roof });
    m.mat('planks').extrude({ points: [[-1.7, 0], [1.7, 0], [0, 1.05]], depth: 2.9, pos: [0, 2.4, 0], rot: [0, 90, 0], color: wall });
    m.mat('brick').box({ size: [0.45, 1.1, 0.45], pos: [1, 3.5, -0.5], color: '#9b5a48' });
    m.mat('wood').box({ size: [0.85, 1.45, 0.08], bevel: 0.02, pos: [0, 0.97, 1.52], color: '#6b4527' });
    m.mat('metal').sphere({ r: 0.04, seg: 6, pos: [0.28, 0.95, 1.58], color: '#d9b24a' });
    for (const x of [-1.05, 1.05]) {
      m.mat('wood').box({ size: [0.8, 0.8, 0.06], bevel: 0.02, pos: [x, 1.45, 1.52], color: '#ffffff' });
      m.mat('glass').box({ size: [0.62, 0.62, 0.05], pos: [x, 1.45, 1.55], color: '#9fd3f0' });
      m.mat('wood').box({ size: [0.9, 0.08, 0.16], pos: [x, 1.02, 1.57], color: '#ffffff' });
    }
    m.mat('wood').box({ size: [1.4, 0.15, 0.6], bevel: 0.02, pos: [0, 0.2, 1.8], color: '#8a6a4a' });
  }),
  building: (v = 0) => model('building' + v, (m) => {
    const r = rng(v + 3), h = 7 + Math.floor(r() * 5) * 2.4, c = ['#b7c0cc', '#d6cfc2', '#9aa6b5', '#c9b8a6'][v % 4];
    m.mat('concrete').box({ size: [5, h, 5], bevel: 0.05, pos: [0, h / 2, 0], color: c });
    m.box({ size: [5.3, 0.3, 5.3], pos: [0, h + 0.15, 0], color: shade(c, 0.8) });
    m.mat('neon');
    for (let y = 1.8; y < h - 1; y += 2.4) for (const x of [-1.5, 0, 1.5]) {
      const lit = r() > 0.45;
      m.box({ size: [0.9, 1.2, 0.05], pos: [x, y, 2.52], color: lit ? '#ffd890' : '#33404f' });
      m.box({ size: [0.05, 1.2, 0.9], pos: [2.52, y, x], color: r() > 0.5 ? '#ffd890' : '#33404f' });
    }
    m.mat('glass').box({ size: [2, 2.2, 0.06], pos: [0, 1.1, 2.53], color: '#7fb0d0' });
  }),
  bench: () => model('bench', (m) => {
    m.mat('wood');
    for (const z of [-0.12, 0.05, 0.22]) m.box({ size: [1.9, 0.06, 0.15], bevel: 0.02, pos: [0, 0.5, z], color: '#a0693b' });
    for (const y of [0.75, 0.92]) m.box({ size: [1.9, 0.13, 0.05], bevel: 0.02, pos: [0, y, -0.25], rot: [-10, 0, 0], color: '#a0693b' });
    m.mat('metal'); m.mirror('x', (a) => a.box({ size: [0.08, 0.5, 0.55], bevel: 0.02, pos: [0.8, 0.25, 0], color: '#3a3a3f' }));
  }),
  lamp: () => model('lamp', (m) => {
    m.mat('metal').cyl({ h: 3.2, rBot: 0.09, rTop: 0.06, seg: 8, pos: [0, 1.6, 0], color: '#2e3035' });
    m.cyl({ h: 0.2, r: 0.2, seg: 8, pos: [0, 0.1, 0], color: '#2e3035' });
    m.mat('neon').sphere({ r: 0.24, seg: 10, pos: [0, 3.35, 0], color: '#ffe3a1' });
    m.mat('metal').cone({ r: 0.32, h: 0.25, seg: 8, pos: [0, 3.62, 0], color: '#2e3035' });
  }),
  table: () => model('table', (m) => {
    m.mat('wood').box({ size: [1.7, 0.1, 1.05], bevel: 0.03, pos: [0, 0.82, 0], color: '#a0693b' });
    for (const [x, z] of [[-0.72, -0.42], [0.72, -0.42], [-0.72, 0.42], [0.72, 0.42]]) m.box({ size: [0.09, 0.8, 0.09], bevel: 0.02, pos: [x, 0.4, z], color: '#7a5230' });
  }),
  chair: () => model('chair', (m) => {
    m.mat('wood').box({ size: [0.55, 0.07, 0.55], bevel: 0.02, pos: [0, 0.5, 0], color: '#a0693b' });
    m.box({ size: [0.55, 0.6, 0.06], bevel: 0.02, pos: [0, 0.82, -0.25], color: '#a0693b' });
    for (const [x, z] of [[-0.23, -0.23], [0.23, -0.23], [-0.23, 0.23], [0.23, 0.23]]) m.box({ size: [0.06, 0.5, 0.06], pos: [x, 0.25, z], color: '#7a5230' });
  }),
  car: (v = 0) => model('car' + v, (m) => {
    const c = ['#d6453d', '#3d7dd6', '#f0c23b', '#ececec'][v % 4];
    m.mat('metal').box({ size: [2.2, 0.6, 1.1], bevel: 0.15, pos: [0, 0.6, 0], color: c });
    m.box({ size: [1.25, 0.55, 1.0], bevel: 0.15, pos: [-0.1, 1.05, 0], color: c });
    m.mat('glass').box({ size: [1.15, 0.42, 1.03], bevel: 0.1, pos: [-0.1, 1.07, 0], color: '#2c3e50' });
    m.mat('rubber');
    for (const [x, z] of [[-0.7, 0.52], [0.7, 0.52], [-0.7, -0.52], [0.7, -0.52]]) m.cyl({ h: 0.2, r: 0.28, seg: 12, bevel: 0.05, pos: [x, 0.3, z], rot: [90, 0, 0], color: '#222' });
    m.mat('neon'); m.mirror('z', (a) => a.box({ size: [0.05, 0.12, 0.22], pos: [1.1, 0.7, 0.35], color: '#fff6d0' }));
  }),
  fence: () => model('fence', (m) => {
    m.mat('wood');
    for (let x = -1.5; x <= 1.51; x += 0.5) m.extrude({ points: [[-0.07, 0], [0.07, 0], [0.07, 0.8], [0, 0.9], [-0.07, 0.8]], depth: 0.05, pos: [x, 0, 0], color: '#e9dcc5' });
    for (const y of [0.3, 0.62]) m.box({ size: [3.2, 0.09, 0.04], pos: [0, y, -0.05], color: '#e9dcc5' });
  }),
  campfire: () => model('campfire', (m) => {
    m.mat('bark'); m.radial(5, (a) => a.cyl({ h: 0.9, r: 0.07, seg: 6, pos: [0.2, 0.12, 0], rot: [0, 0, 70], color: '#6b4527' }));
    m.mat('stone'); m.radial(9, (a) => a.sphere({ r: 0.13, seg: 5, rings: 3, pos: [0.55, 0.06, 0], color: '#8a8a90', jitter: 0.03 }));
    m.mat('neon'); m.cone({ r: 0.28, h: 0.75, seg: 6, pos: [0, 0.45, 0], color: '#ff8a2a', jitter: 0.04 }); m.cone({ r: 0.15, h: 0.45, seg: 5, pos: [0.05, 0.35, 0.05], color: '#ffd84a' });
  }),
  broom: () => model('broom', (m) => {
    m.mat('wood').cyl({ h: 1.5, r: 0.035, seg: 6, pos: [0, 0.95, 0], color: '#b07a45' });
    m.mat('fabric').box({ size: [0.42, 0.22, 0.12], bevel: 0.03, pos: [0, 0.12, 0], color: '#d9b45a' });
    m.mat('metal').box({ size: [0.2, 0.06, 0.08], pos: [0, 0.25, 0], color: '#5a5a60' });
  }),
  crate: () => model('crate', (m) => {
    m.mat('wood').box({ size: 0.8, bevel: 0.04, pos: [0, 0.4, 0], color: '#b78a4f' });
    m.box({ size: [0.84, 0.1, 0.84], pos: [0, 0.4, 0], color: '#8a6232' });
  }),
  bed: () => model('bed', (m) => {
    m.mat('wood').box({ size: [1.3, 0.4, 2.3], bevel: 0.04, pos: [0, 0.3, 0], color: '#8a5a32' });
    m.box({ size: [1.3, 1, 0.12], bevel: 0.04, pos: [0, 0.6, -1.12], color: '#8a5a32' });
    m.mat('fabric').box({ size: [1.2, 0.2, 2.1], bevel: 0.08, pos: [0, 0.58, 0.05], color: '#e8eef7' });
    m.box({ size: [1.22, 0.22, 1.3], bevel: 0.08, pos: [0, 0.62, 0.45], color: '#5b7fc7' });
    m.box({ size: [0.8, 0.18, 0.4], bevel: 0.08, pos: [0, 0.75, -0.8], color: '#ffffff' });
  }),
  door: () => model('door', (m) => {
    m.mat('planks').box({ size: [3, 2.8, 0.4], bevel: 0.03, pos: [0, 1.4, -0.25], color: '#efdcc0' });
    m.mat('wood').box({ size: [1.25, 2.25, 0.12], bevel: 0.03, pos: [0, 1.12, 0], color: '#ffffff' });
    m.box({ size: [1.05, 2.1, 0.08], bevel: 0.02, pos: [0, 1.05, 0.04], color: '#6b4527' });
    m.mat('metal').sphere({ r: 0.05, seg: 6, pos: [0.38, 1.05, 0.1], color: '#d9b24a' });
  }),
  // ---- grand backdrop pieces (placed far away, scaled up) ----
  mountain: (v = 0) => model('mountain' + v, (m) => {
    // one clean cone (no intersecting parts = no flicker); the cap sits clearly outside the slope
    const [base, cap] = [['#5d7a4a', '#f4f6fa'], ['#6e6f78', '#d9dce2'], ['#4f6b45', null], ['#c7834f', null]][v % 4];
    m.mat('stone').cone({ r: 1, h: 1.6, seg: 6, pos: [0, 0.8, 0], color: base, smooth: false });
    if (cap) m.cone({ r: 0.4, h: 0.66, seg: 6, pos: [0, 1.3, 0], color: cap, smooth: false });
  }),
  tower: (v = 0) => model('tower' + v, (m) => {
    const r = rng(v + 41), h = 26 + Math.floor(r() * 4) * 6, c = ['#8fa3b8', '#b8c4d0', '#6f7f94', '#c7bfb0'][v % 4];
    m.mat('concrete').box({ size: [6, h, 6], pos: [0, h / 2, 0], color: c });
    m.box({ size: [4.4, 6, 4.4], pos: [0, h + 3, 0], color: shade(c, 0.85) });
    m.mat('metal').cyl({ h: 7, r: 0.15, seg: 4, pos: [0, h + 9.5, 0], color: '#cfd4da' });
    m.mat('neon').sphere({ r: 0.35, seg: 5, pos: [0, h + 13, 0], color: '#ff5050' });
    for (let y = 2; y < h - 1; y += 3) {
      m.box({ size: [6.1, 0.9, 6.1], pos: [0, y, 0], color: r() > 0.4 ? '#ffd890' : '#3a4a60' });
    }
  }),
  castle: () => model('castle', (m) => {
    m.mat('stone').box({ size: [10, 7, 7], pos: [0, 3.5, 0], color: '#a9a39a' });
    m.box({ size: [4.5, 12, 4.5], pos: [0, 6, 0], color: '#b5afa5' });
    m.mat('shingles').cone({ r: 3.4, h: 5, seg: 6, pos: [0, 14.5, 0], color: '#4a5a9a' });
    for (const [x, z] of [[-5, -3.5], [5, -3.5], [-5, 3.5], [5, 3.5]]) {
      m.mat('stone').cyl({ h: 10, r: 1.4, seg: 6, pos: [x, 5, z], color: '#9d978d' });
      m.mat('shingles').cone({ r: 1.8, h: 3.2, seg: 6, pos: [x, 11.6, z], color: '#4a5a9a' });
    }
    m.mat('wood').box({ size: [2.4, 3.6, 0.2], pos: [0, 1.8, 3.55], color: '#5a3a22' });
    m.mat('neon'); for (const x of [-3, 3]) m.box({ size: [0.8, 1.2, 0.1], pos: [x, 5, 3.55], color: '#ffd890' });
  }),
  // ---- story props: coast / inventions ----
  lighthouse: (v = 0) => model('lighthouse' + v, (m) => {   // ~13 units tall; lamp room at y≈11. v0 red/white stripes, v1 plain white, v2 black/white bands
    m.mat('stone').cyl({ h: 1.2, r: 2.6, seg: 10, pos: [0, 0.6, 0], color: '#8f8a80' });
    const band = ['#d8453b', '#f4f1ea', '#22232a'][v % 3];
    for (let i = 0; i < 5; i++) m.mat('concrete').cyl({ h: 1.9, rTop: 1.75 - (i + 1) * 0.12, rBot: 1.75 - i * 0.12, seg: 12, pos: [0, 2.15 + i * 1.9, 0], color: i % 2 ? band : '#f4f1ea' });
    m.mat('metal').cyl({ h: 0.25, r: 1.6, seg: 12, pos: [0, 11.3, 0], color: '#2e2e36' });
    m.mat('glass').cyl({ h: 1.5, r: 1.05, seg: 10, pos: [0, 12.15, 0], color: '#fff4c0' });
    m.mat('metal').cone({ r: 1.3, h: 1.1, seg: 10, pos: [0, 13.45, 0], color: '#2e2e36' });
    m.mat('neon').sphere({ r: 0.55, seg: 8, pos: [0, 12.1, 0], color: '#fff1a0' });
    m.mat('wood').box({ size: [0.9, 1.5, 0.1], pos: [0, 1.95, 1.62], color: '#5a3a22' });
  }),
  ship: (v = 0) => model('ship' + v, (m) => {      // ~6 long, sails up to ~6
    const hull = ['#6b4527', '#3d3f4a', '#7a2f2a'][v % 3];
    m.mat('wood').extrude({ points: [[-3, 0.9], [3, 0.9], [2.4, 0], [-2.2, 0]], depth: 1.6, pos: [0, 0, -0.8], color: hull });
    m.box({ size: [5.6, 0.12, 1.5], pos: [0, 0.92, 0], color: '#b08a5a' });
    m.cyl({ h: 5.2, r: 0.09, seg: 6, pos: [0.3, 3.4, 0], color: '#5a3a22' });
    m.mat('fabric').box({ size: [0.06, 2.4, 2.6], pos: [0.3, 3.6, 0], rot: [0, 90, 0], color: '#f2ecdc' });
    m.box({ size: [0.06, 1.4, 1.8], pos: [0.3, 5.4, 0], rot: [0, 90, 0], color: '#f2ecdc' });
    m.mat('fabric').box({ size: [0.6, 0.35, 0.03], pos: [0.3, 6.2, 0], color: '#d8453b' });
  }),
  lens: () => model('lens', (m) => {               // the beehive of glass rings (~1.6 tall)
    m.mat('metal').cyl({ h: 0.12, r: 0.75, seg: 12, pos: [0, 0.06, 0], color: '#8a6a2a' });
    for (let i = 0; i < 7; i++) {
      const y = 0.22 + i * 0.2, r = 0.62 - Math.abs(i - 3) * 0.06;
      m.mat('glass').cyl({ h: 0.16, rTop: r - 0.05, rBot: r, seg: 14, pos: [0, y, 0], color: '#cdeefa' });
      m.mat('metal').cyl({ h: 0.03, r: r + 0.02, seg: 14, pos: [0, y + 0.09, 0], color: '#b8923a' });
    }
    m.mat('neon').sphere({ r: 0.16, seg: 8, pos: [0, 0.82, 0], color: '#fff1a0' });
  }),
  firetower: () => model('firetower', (m) => {     // the king's giant bonfire tower (~11 tall)
    m.mat('stone').cyl({ h: 9, rTop: 1.6, rBot: 2.2, seg: 8, pos: [0, 4.5, 0], color: '#8a847a' });
    m.mat('metal').cyl({ h: 0.8, rTop: 2.0, rBot: 1.4, seg: 10, pos: [0, 9.4, 0], color: '#3a3a40' });
  }),
  bigfire: () => model('bigfire', (m) => {         // flames to sit on the firetower (place at y via 'y')
    m.mat('neon'); m.cone({ r: 1.5, h: 3.2, seg: 7, pos: [0, 1.6, 0], color: '#ff7a1a', jitter: 0.1 });
    m.cone({ r: 0.9, h: 2.2, seg: 6, pos: [0.3, 1.2, 0.2], color: '#ffd84a', jitter: 0.08 });
  }),
  carriage: (v = 0) => model('carriage' + v, (m) => { // royal carriage, ~3.4 long, faces +z
    const body = ['#7a1f3d', '#24407a', '#2f5a34'][v % 3];
    m.mat('wood').box({ size: [1.7, 1.5, 3.0], pos: [0, 1.55, 0], color: body });
    m.box({ size: [1.85, 0.18, 3.2], pos: [0, 2.38, 0], color: '#e8c050' });
    m.mat('glass').box({ size: [1.74, 0.6, 1.1], pos: [0, 1.75, 0], color: '#cfe8ff' });
    m.mat('metal').sphere({ r: 0.22, seg: 8, pos: [0, 2.6, 0], color: '#f2c230' });
    for (const x of [-0.95, 0.95]) for (const z of [-1.05, 1.05]) m.mat('wood').cyl({ h: 0.14, r: 0.55, seg: 12, pos: [x, 0.55, z], rot: [0, 0, 90], color: '#e8c050' });
    m.mat('wood').box({ size: [0.12, 0.12, 1.6], pos: [0, 0.75, 2.3], color: '#5a3a22' });
  }),
  sack: () => model('sack', (m) => {               // salt sack, ~0.9 tall
    m.mat('fabric').sphere({ r: 0.45, seg: 10, rings: 7, scale: [1, 1.1, 0.85], pos: [0, 0.45, 0], color: '#d8c49a' });
    m.cyl({ h: 0.16, rTop: 0.12, rBot: 0.2, seg: 8, pos: [0, 0.98, 0], color: '#c2ab7e' });
    m.mat('concrete').sphere({ r: 0.22, seg: 8, scale: [1, 0.4, 1], pos: [0, 1.0, 0], color: '#ffffff' });
  }),
  road: (v = 0) => model('road' + v, (m) => {      // flat strip 3 wide x 16 long; v0 dirt, v1 ice, v2 salted (wet + white grains)
    if (v >= 3) {                                   // v3 wide stone road (5 wide) with a hand-painted white middle line, v4 same road, no line, v5 line painted halfway (z>0 only)
      m.mat('concrete').box({ size: [5, 0.05, 16], pos: [0, 0.1, 0], color: '#7a736b' });
      for (const x of [-2.6, 2.6]) m.mat('stone').box({ size: [0.25, 0.14, 16], pos: [x, 0.08, 0], color: '#5e5850' });
      if (v === 3) m.mat('plastic').box({ size: [0.3, 0.03, 16], pos: [0, 0.135, 0], color: '#f6f3ea' });
      if (v === 5) m.mat('plastic').box({ size: [0.3, 0.03, 8], pos: [0, 0.135, 4], color: '#f6f3ea' });
      return;
    }
    const col = ['#8a6a4a', '#a9dcf5', '#6f7b86'][v % 3];
    m.mat(v === 1 ? 'glass' : 'concrete').box({ size: [3, 0.04, 16], pos: [0, 0.02 + v * 0.025, 0], color: col }); // own height per kind: overlapping strips never z-fight
    if (v === 2) for (let i = 0; i < 40; i++) m.box({ size: [0.12, 0.03, 0.12], pos: [Math.sin(i * 7.3) * 1.3, 0.1, Math.cos(i * 3.1) * 7.6], color: '#ffffff' });
  }),
  bridge: () => model('bridge', (m) => {           // suspension bridge along x, 26 long; deck top at y=2.1 (stand actors at y 2.1)
    m.mat('wood').box({ size: [26, 0.3, 3.2], pos: [0, 1.95, 0], color: '#8a6440' });
    for (let x = -12.5; x <= 12.5; x += 1.25) for (const z of [-1.5, 1.5]) m.box({ size: [0.12, 0.9, 0.12], pos: [x, 2.5, z], color: '#5a3a22' });
    for (const z of [-1.5, 1.5]) m.box({ size: [26, 0.1, 0.1], pos: [0, 2.95, z], color: '#5a3a22' });
    for (const x of [-9, 9]) for (const z of [-1.8, 1.8]) m.mat('stone').box({ size: [1.1, 8.5, 1.1], pos: [x, 4.25, z], color: '#9a948a' });
    for (const x of [-9, 9]) m.mat('stone').box({ size: [1.2, 0.8, 4.6], pos: [x, 8.2, 0], color: '#8a847a' });
    for (const z of [-1.7, 1.7]) {                  // iron chains: sag from tower tops to mid-deck
      const pts = []; for (let k = 0; k <= 12; k++) { const x = -9 + k * 1.5, y = 2.6 + 5.6 * Math.pow((x / 9), 2); pts.push([x, y]); }
      for (let k = 0; k < 12; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], L = Math.hypot(x1 - x0, y1 - y0);
        m.mat('metal').box({ size: [L, 0.12, 0.12], pos: [(x0 + x1) / 2, (y0 + y1) / 2, z], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI], color: '#3a3a44' }); }
    }
    for (const x of [-13, 13]) m.mat('stone').box({ size: [2.4, 2.1, 4], pos: [x + Math.sign(x) * 0.6, 1.05, 0], color: '#8f8a80' });
  }),
  river: () => model('river', (m) => {             // flat river along z, 9 wide x 80 long
    m.mat('glass').box({ size: [9, 0.05, 80], pos: [0, 0.05, 0], color: '#3fa7d6' });
    for (const x of [-4.8, 4.8]) m.mat('stone').box({ size: [0.8, 0.25, 80], pos: [x, 0.1, 0], color: '#8a8478' });
  }),
  spiral: () => model('spiral', (m) => {           // spiral staircase around a stone column: 24 steps, 30° each, +0.25 high each.
    // step k sits at angle θ=k·30° (x = 1.3cosθ, z = -1.3sinθ), top y = 0.25k + 0.3 → stand actors there (spiral turns anticlockwise from above going up)
    m.mat('stone').cyl({ h: 6.6, r: 0.42, seg: 12, pos: [0, 3.3, 0], color: '#5a564f' });
    for (let k = 0; k < 24; k++) { const a = k * 30;
      m.mat('stone').box({ size: [1.9, 0.22, 0.75], pos: [Math.cos(a * Math.PI / 180) * 1.3, 0.19 + k * 0.25, -Math.sin(a * Math.PI / 180) * 1.3], rot: [0, a, 0], color: k % 2 ? '#6f6a62' : '#7d776d' }); }
  }),
  barn: (v = 0) => model('barn' + v, (m) => {     // 6 wide (x) x 7 deep, ~6 tall; v0 red + white trim, v1 grey weathered wood, v2 sagging/broken grey
    const wall = ['#c0392b', '#8f8a7a', '#7d786a'][v % 3], trim = v === 0 ? '#f4f1ea' : '#6a655a', roof = v === 0 ? '#4a3a32' : '#5a5448';
    const tilt = v === 2 ? 9 : 0, sag = v === 2 ? -0.8 : 0;
    m.group({ rot: [0, 0, tilt] }, (b) => {
      b.mat('wood').box({ size: [6, 3.6 + sag, 7], pos: [0, (3.6 + sag) / 2, 0], color: wall });
      b.extrude({ points: [[-3.3, 0], [3.3, 0], [0, 2.4]], depth: 7.4, pos: [0, 3.6 + sag, 0], color: roof });
      b.extrude({ points: [[-3, 0], [3, 0], [0, 2.1]], depth: 0.1, pos: [0, 3.6 + sag, 3.45], color: wall });
      b.box({ size: [2.4, 2.6, 0.1], pos: [0, 1.3, 3.52], color: v === 0 ? '#a83226' : '#6f6a5c' });
      for (const s of [-1, 1]) b.box({ size: [0.16, 3.0, 0.12], pos: [s * 1.2, 1.4, 3.6], color: trim });
      b.box({ size: [2.6, 0.16, 0.12], pos: [0, 2.7, 3.6], color: trim });
      b.box({ size: [2.4, 0.14, 0.12], pos: [0, 1.3, 3.6], rot: [0, 0, 47], color: trim });
      b.box({ size: [2.4, 0.14, 0.12], pos: [0, 1.3, 3.6], rot: [0, 0, -47], color: trim });
      if (v === 2) b.mat('wood').box({ size: [1.6, 1.2, 0.12], pos: [-2.1, 0.7, 3.56], rot: [0, 0, 25], color: '#3a3630' });
    });
  }),
  bucket: () => model('bucket', (m) => {          // paint bucket of red paint, ~0.5 tall
    m.mat('wood').cyl({ h: 0.5, rTop: 0.3, rBot: 0.24, seg: 12, pos: [0, 0.25, 0], color: '#8a6440' });
    m.cyl({ h: 0.03, r: 0.27, seg: 12, pos: [0, 0.51, 0], color: '#c0392b' });
    m.mat('metal').box({ size: [0.04, 0.04, 0.62], pos: [0, 0.62, 0], color: '#3a3a44' });
  }),
  sheep: (v = 0) => model('sheep' + v, (m) => {   // fluffy sheep ~1.1 long, head toward +z; v1 = little lamb
    const k = v === 1 ? 0.62 : 1;
    m.mat('stone'); [[0, 0.62, 0, 0.36], [0.17, 0.66, 0.2, 0.26], [-0.17, 0.66, 0.2, 0.26], [0.17, 0.66, -0.22, 0.26], [-0.17, 0.66, -0.22, 0.26], [0, 0.8, 0, 0.27], [0, 0.6, -0.36, 0.24]]
      .forEach(([x, y, z, r], i) => m.sphere({ r: r * k, seg: 8, rings: 6, pos: [x * k, y * k, z * k], color: i % 2 ? '#f4f1ea' : '#ffffff' }));
    m.mat('plastic').sphere({ r: 0.19 * k, seg: 8, rings: 6, scale: [0.85, 1, 1.2], pos: [0, 0.74 * k, 0.5 * k], color: '#2e2a2a' });
    [-1, 1].forEach((e) => { m.sphere({ r: 0.07 * k, seg: 6, rings: 4, scale: [1.6, 0.6, 1], pos: [e * 0.18 * k, 0.8 * k, 0.45 * k], color: '#2e2a2a' });
      m.sphere({ r: 0.035 * k, seg: 6, rings: 4, pos: [e * 0.08 * k, 0.8 * k, 0.66 * k], color: '#ffffff' }); });
    [[0.16, 0.24], [-0.16, 0.24], [0.16, -0.26], [-0.16, -0.26]].forEach(([x, z]) => m.cyl({ h: 0.42 * k, r: 0.055 * k, seg: 6, pos: [x * k, 0.21 * k, z * k], color: '#2e2a2a' }));
  }),
  sign: (v = 0) => model('sign' + v, (m) => {           // street sign on a pole, plate centre y 2.3, faces +z. v0 red octagon STOP, v1 square white sign,
    // v2 square sign caked in snow (can't read it), v3 octagon caked in snow (the red rim and the shape still show)
    m.mat('metal').cyl({ h: 2.4, r: 0.05, seg: 8, pos: [0, 1.2, 0], color: '#8a9098' });
    const oct = v === 0 || v === 3;
    if (oct) {
      m.mat('plastic').cyl({ h: 0.05, r: 0.5, seg: 8, pos: [0, 2.3, 0.05], rot: [90, 22.5, 0], color: '#f4f1ea' });
      m.cyl({ h: 0.06, r: 0.45, seg: 8, pos: [0, 2.3, 0.07], rot: [90, 22.5, 0], color: '#d8262b' });
      if (v === 0) m.box({ size: [0.52, 0.13, 0.04], pos: [0, 2.3, 0.11], color: '#ffffff' });
      else { m.mat('concrete').cyl({ h: 0.05, r: 0.36, seg: 8, pos: [0, 2.3, 0.1], rot: [90, 22.5, 0], color: '#ffffff' });
        m.sphere({ r: 0.2, seg: 8, rings: 5, scale: [2, 0.6, 0.6], pos: [0, 2.72, 0.06], color: '#ffffff' }); }
    } else {
      m.mat('plastic').box({ size: [0.86, 0.86, 0.05], pos: [0, 2.3, 0.05], color: '#2a2a2a' });
      m.box({ size: [0.78, 0.78, 0.06], pos: [0, 2.3, 0.06], color: v === 2 ? '#ffffff' : '#f4f1ea' });
      if (v === 1) for (const y of [2.42, 2.28, 2.14]) m.box({ size: [y === 2.42 ? 0.5 : 0.36, 0.07, 0.03], pos: [0, y, 0.1], color: '#2a2a2a' });
      if (v === 2) { m.mat('concrete').box({ size: [0.84, 0.84, 0.04], pos: [0, 2.3, 0.1], color: '#ffffff' });
        m.sphere({ r: 0.22, seg: 8, rings: 5, scale: [2.1, 0.6, 0.6], pos: [0, 2.74, 0.06], color: '#ffffff' }); }
    }
  }),
  dog: () => model('dog', (m) => {                     // dalmatian ~1.1 long, head toward +z, back at y ~0.75 (use bob to make it run)
    m.mat('plastic').sphere({ r: 0.32, seg: 10, rings: 7, scale: [0.62, 0.62, 1.15], pos: [0, 0.6, -0.02], color: '#fbfaf6' });
    m.sphere({ r: 0.2, seg: 10, rings: 7, pos: [0, 0.86, 0.42], color: '#fbfaf6' });
    m.sphere({ r: 0.11, seg: 8, rings: 6, scale: [0.9, 0.8, 1.2], pos: [0, 0.8, 0.6], color: '#fbfaf6' });
    m.sphere({ r: 0.05, seg: 6, rings: 4, pos: [0, 0.83, 0.72], color: '#1e1a18' });
    for (const e of [-1, 1]) { m.sphere({ r: 0.1, seg: 6, rings: 4, scale: [0.45, 1.2, 0.8], pos: [e * 0.19, 0.83, 0.38], color: '#1e1a18' });
      m.sphere({ r: 0.04, seg: 6, rings: 4, pos: [e * 0.08, 0.92, 0.6], color: '#1e1a18' }); }
    m.torus({ R: 0.12, r: 0.025, seg: 14, tube: 6, pos: [0, 0.76, 0.33], rot: [60, 0, 0], color: '#d8262b' });
    for (const [x, z] of [[0.13, 0.22], [-0.13, 0.22], [0.13, -0.26], [-0.13, -0.26]]) m.cyl({ h: 0.46, r: 0.05, seg: 6, pos: [x, 0.23, z], color: '#fbfaf6' });
    m.cyl({ h: 0.3, rTop: 0.015, rBot: 0.035, seg: 6, pos: [0, 0.74, -0.42], rot: [-35, 0, 0], color: '#fbfaf6' });
    const r = (i) => ((Math.sin(i * 51.3) * 9973.1) % 1 + 1) % 1;
    for (let i = 0; i < 16; i++) { const a = r(i) * Math.PI * 2, z = -0.3 + r(i + 40) * 0.55, y = 0.6 + Math.sin(a) * 0.18, x = Math.cos(a) * 0.19;
      m.sphere({ r: 0.025 + r(i + 80) * 0.02, seg: 6, rings: 4, scale: [1, 1, 1.3], pos: [x, y, z], color: '#1e1a18' }); }
  }),
  horse: (v = 0) => model('horse' + v, (m) => {      // ~2.3 long, back y ~1.55, head toward +z. v0 brown, v1 white, v2 black
    const c = ['#8a5a32', '#ece6da', '#2e2622'][v % 3], d = ['#3a2416', '#b8ab98', '#141110'][v % 3];
    m.mat('plastic').sphere({ r: 0.5, seg: 12, rings: 8, scale: [0.85, 0.85, 1.75], pos: [0, 1.35, 0], color: c });
    m.cyl({ h: 0.9, rTop: 0.2, rBot: 0.32, seg: 10, pos: [0, 1.85, 0.78], rot: [38, 0, 0], color: c });
    m.sphere({ r: 0.24, seg: 10, rings: 7, scale: [0.8, 0.85, 1.7], pos: [0, 2.2, 1.18], rot: [30, 0, 0], color: c });
    m.sphere({ r: 0.15, seg: 8, rings: 6, scale: [0.9, 0.8, 1.0], pos: [0, 2.0, 1.48], color: d });
    for (const e of [-1, 1]) { m.sphere({ r: 0.05, seg: 6, rings: 4, pos: [e * 0.18, 2.28, 1.2], color: '#141110' });
      m.cone({ h: 0.24, r: 0.07, seg: 6, pos: [e * 0.11, 2.52, 1.02], color: c }); }
    m.box({ size: [0.09, 0.55, 0.95], pos: [0, 2.08, 0.72], rot: [38, 0, 0], color: d });
    for (const [x, z] of [[0.24, 0.6], [-0.24, 0.6], [0.24, -0.6], [-0.24, -0.6]]) { m.cyl({ h: 1.0, r: 0.1, seg: 8, pos: [x, 0.55, z], color: c });
      m.cyl({ h: 0.14, r: 0.12, seg: 8, pos: [x, 0.07, z], color: d }); }
    m.cyl({ h: 0.8, rTop: 0.16, rBot: 0.06, seg: 8, pos: [0, 1.2, -0.95], rot: [-25, 0, 0], color: d });
  }),
  firewagon: (v = 0) => model('firewagon' + v, (m) => {       // old horse-drawn fire wagon, ~3.6 long, faces +z (hitch pole out front), brass tank + ladder + bell. v1 = no ladder
    m.mat('wood').box({ size: [1.6, 0.3, 3.2], pos: [0, 0.95, 0], color: '#c8282b' });
    m.box({ size: [1.66, 0.12, 3.26], pos: [0, 1.12, 0], color: '#f2c230' });
    m.mat('metal').cyl({ h: 1.3, r: 0.5, seg: 14, pos: [0, 1.75, -0.6], color: '#d9a640' });
    m.sphere({ r: 0.3, seg: 10, rings: 6, scale: [1, 0.6, 1], pos: [0, 2.45, -0.6], color: '#e8b850' });
    m.mat('wood').box({ size: [1.3, 0.5, 0.9], pos: [0, 1.4, 1.0], color: '#c8282b' });
    if (v !== 1) { for (const x of [-0.55, 0.55]) m.mat('wood').box({ size: [0.1, 0.1, 3.6], pos: [x, 2.62, 0.1], color: '#c89858' });   // long ladder strapped on top
      for (let i = 0; i < 9; i++) m.box({ size: [1.1, 0.07, 0.07], pos: [0, 2.62, -1.5 + i * 0.4], color: '#b8884a' });
      for (const z of [-0.9, 0.9]) m.mat('metal').box({ size: [1.3, 0.5, 0.08], pos: [0, 2.4, z], color: '#2a2a2e' }); }
    m.mat('metal').sphere({ r: 0.16, seg: 8, rings: 5, scale: [1, 1.1, 1], pos: [0, 2.0, 1.0], color: '#f2c230' });
    for (const x of [-0.92, 0.92]) for (const z of [-1.1, 1.1]) m.mat('wood').cyl({ h: 0.12, r: 0.55, seg: 12, pos: [x, 0.55, z], rot: [0, 0, 90], color: '#f2c230' });
    m.mat('wood').box({ size: [0.1, 0.1, 1.8], pos: [0, 0.8, 2.4], color: '#5a3a22' });
  }),
  dagger: () => model('dagger', (m) => {            // small dagger lying along x, ~0.55 long (drop it with y + toY)
    m.mat('metal').box({ size: [0.34, 0.025, 0.07], pos: [0.12, 0.03, 0], color: '#d8dde4' });
    m.cone({ h: 0.1, r: 0.04, seg: 4, pos: [0.34, 0.03, 0], rot: [0, 0, -90], color: '#d8dde4' });
    m.box({ size: [0.04, 0.04, 0.2], pos: [-0.06, 0.03, 0], color: '#f2c230' });
    m.mat('wood').cyl({ h: 0.14, r: 0.025, seg: 6, pos: [-0.15, 0.03, 0], rot: [0, 0, 90], color: '#5a3a22' });
    m.mat('metal').sphere({ r: 0.035, seg: 6, rings: 4, pos: [-0.23, 0.03, 0], color: '#f2c230' });
  }),
  bus: (v = 0) => model('bus' + v, (m) => {         // old school bus ~6.4 long along x (front toward +x), ~2.6 tall. v0 yellow, v1 dark green
    const c = ['#f2b81c', '#2f4a3a'][v % 2];
    m.mat('metal').box({ size: [5.2, 1.9, 2.1], bevel: 0.2, pos: [-0.4, 1.45, 0], color: c });
    m.box({ size: [1.3, 1.1, 2.0], bevel: 0.15, pos: [2.55, 1.0, 0], color: c });
    m.box({ size: [6.4, 0.1, 2.16], pos: [0.2, 0.75, 0], color: '#1e1e22' });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) m.mat('glass').box({ size: [0.62, 0.6, 0.04], pos: [-2.6 + i * 0.82, 1.85, s * 1.06], color: '#cfe8ff' });
    m.mat('glass').box({ size: [0.04, 0.7, 1.8], pos: [1.82, 1.85, 0], color: '#cfe8ff' });
    for (const z of [-0.7, 0.7]) m.mat('neon').sphere({ r: 0.13, seg: 8, rings: 5, pos: [3.22, 1.15, z], color: '#fff4c0' });
    for (const x of [-2.0, 2.1]) for (const z of [-1.08, 1.08]) m.mat('rubber').cyl({ h: 0.3, r: 0.5, seg: 12, pos: [x, 0.5, z], rot: [90, 0, 0], color: '#1e1e22' });
  }),
  glow: (v = 0) => model('glow' + v, (m) => {       // a glowing lamp/light ball r 0.3 (ship side lights): v0 red, v1 green, v2 white. Lights things up.
    m.mat('metal').cyl({ h: 0.2, r: 0.32, seg: 10, pos: [0, -0.3, 0], color: '#2e2e36' });
    m.mat('neon').sphere({ r: 0.3, seg: 10, rings: 7, pos: [0, 0, 0], color: ['#b00000', '#00a030', '#d8cc90'][v % 3] });
  }),
  trafficlight: (v = 0) => model('trafficlight' + v, (m) => {   // faces +z. v0/1/2 = modern 3-lamp light with red/yellow/green lit (~4.3 tall, box centre y 3.6),
    // v3/4/5 = old iron lantern post (~3.6 tall) with red/yellow/green lantern lit, v6 = old post with every lantern dark
    const DARK = ['#4a1a1a', '#4a3e12', '#123a1e'], LIT = ['#ff3b30', '#ffc21a', '#2bd96a'];
    if (v < 3) {
      m.mat('metal').cyl({ h: 3.0, r: 0.09, seg: 10, pos: [0, 1.5, 0], color: '#2e3238' });
      m.cyl({ h: 0.18, r: 0.25, seg: 10, pos: [0, 0.09, 0], color: '#2e3238' });
      m.box({ size: [0.62, 1.7, 0.5], bevel: 0.1, pos: [0, 3.6, 0.05], color: '#e0b020' });
      m.box({ size: [0.7, 1.82, 0.06], bevel: 0.03, pos: [0, 3.6, -0.22], color: '#23262b' });
      [4.12, 3.6, 3.08].forEach((y, k) => {
        m.mat(k === v ? 'neon' : 'plastic').cyl({ h: 0.08, r: 0.2, seg: 16, pos: [0, y, 0.32], rot: [90, 0, 0], color: k === v ? LIT[k] : DARK[k] });
        m.mat('metal').box({ size: [0.5, 0.05, 0.3], pos: [0, y + 0.24, 0.42], rot: [-15, 0, 0], color: '#23262b' });
      });
    } else {
      const lit = v - 3;
      m.mat('metal').cyl({ h: 3.0, rBot: 0.11, rTop: 0.07, seg: 8, pos: [0, 1.5, 0], color: '#1f2226' });
      m.cyl({ h: 0.3, r: 0.22, seg: 8, pos: [0, 0.15, 0], color: '#1f2226' });
      m.box({ size: [1.3, 0.08, 0.08], pos: [0, 3.0, 0], color: '#1f2226' });
      [-0.5, 0, 0.5].forEach((x, k) => {
        const y = 2.55, on = k === lit;
        m.mat('metal').cyl({ h: 0.1, r: 0.03, seg: 6, pos: [x, 2.95, 0], color: '#1f2226' });
        m.box({ size: [0.36, 0.06, 0.36], pos: [x, y + 0.3, 0], color: '#1f2226' });
        m.cone({ r: 0.24, h: 0.18, seg: 4, pos: [x, y + 0.42, 0], rot: [0, 45, 0], color: '#1f2226' });
        m.mat(on ? 'neon' : 'glass').box({ size: [0.28, 0.48, 0.28], pos: [x, y, 0], color: on ? LIT[k] : DARK[k] });
        m.mat('metal').box({ size: [0.36, 0.06, 0.36], pos: [x, y - 0.27, 0], color: '#1f2226' });
      });
    }
  }),
  racecar: (v = 0) => model('racecar' + v, (m) => {   // old open-wheel race car, ~3.3 long along x, nose +x, cockpit at x -0.35 (seat y ~0.35: put the driver there).
    // v0 red, v1 blue, v2 yellow, v3 green; v4–7 = same colours WITH a rear-view mirror on a stalk in front of the driver
    const c = ['#d6453d', '#3d7dd6', '#f0c23b', '#4aa86a'][v % 4], mirror = v >= 4;
    m.mat('metal').box({ size: [2.3, 0.5, 0.78], bevel: 0.22, pos: [0, 0.55, 0], color: c });
    m.cone({ r: 0.36, h: 0.9, seg: 12, pos: [1.55, 0.55, 0], rot: [0, 0, -90], color: c });
    m.box({ size: [0.7, 0.42, 0.6], bevel: 0.18, pos: [-1.25, 0.6, 0], color: c });
    m.mat('plastic').cyl({ h: 0.05, r: 0.24, seg: 16, pos: [0.25, 0.58, 0.4], rot: [90, 0, 0], color: '#ffffff' });
    m.cyl({ h: 0.05, r: 0.24, seg: 16, pos: [0.25, 0.58, -0.4], rot: [90, 0, 0], color: '#ffffff' });
    m.box({ size: [0.16, 0.06, 0.06], pos: [0.25, 0.64, 0.43], color: '#1b1b22' }); m.box({ size: [0.06, 0.2, 0.06], pos: [0.25, 0.56, 0.43], color: '#1b1b22' });
    m.mat('rubber').box({ size: [0.62, 0.1, 0.56], bevel: 0.04, pos: [-0.35, 0.82, 0], color: '#1e1e22' });
    m.mat('metal').cyl({ h: 0.04, r: 0.2, seg: 14, pos: [0.05, 0.98, 0], rot: [0, 0, 70], color: '#2a2a2e' });
    m.box({ size: [0.05, 0.22, 0.05], pos: [0.12, 0.88, 0], rot: [0, 0, -20], color: '#2a2a2e' });
    m.mat('glass').box({ size: [0.05, 0.22, 0.5], pos: [0.3, 0.92, 0], rot: [0, 0, -25], color: '#a8d8f0' });
    m.mat('rubber'); for (const [x, z] of [[1.0, 0.55], [1.0, -0.55], [-1.0, 0.55], [-1.0, -0.55]]) {
      m.cyl({ h: 0.26, r: 0.42, seg: 18, bevel: 0.06, pos: [x, 0.42, z], rot: [90, 0, 0], color: '#222' });
      m.mat('metal').cyl({ h: 0.28, r: 0.18, seg: 12, pos: [x, 0.42, z], rot: [90, 0, 0], color: '#c8ccd4' }); m.mat('rubber'); }
    m.mat('metal').cyl({ h: 1.3, r: 0.07, seg: 8, pos: [-1.0, 0.62, 0.36], rot: [0, 0, 90], color: '#8a8e96' });
    if (mirror) { m.box({ size: [0.04, 0.42, 0.04], pos: [0.28, 1.12, 0.22], color: '#2a2a2e' });
      m.box({ size: [0.08, 0.2, 0.34], bevel: 0.04, pos: [0.28, 1.36, 0.22], color: '#2a2a2e' });
      m.mat('glass').box({ size: [0.02, 0.15, 0.28], pos: [0.23, 1.36, 0.22], color: '#e8f6ff' }); }
  }),
  bicycle: (v = 0) => model('bicycle' + v, (m) => {   // old bicycle, ~1.75 long along x, front wheel +x, seat y ~1.0, handlebar y ~1.15. v0 red + brass bell, v1 blue no bell, v2 green no bell
    const c = ['#d6453d', '#3d7dd6', '#4aa86a'][v % 3];
    m.mat('rubber'); for (const x of [-0.6, 0.6]) {
      m.torus({ R: 0.36, r: 0.045, seg: 22, tube: 6, pos: [x, 0.4, 0], rot: [90, 0, 0], color: '#222' });
      m.mat('metal'); for (let k = 0; k < 4; k++) m.box({ size: [0.7, 0.02, 0.02], pos: [x, 0.4, 0], rot: [0, 0, k * 45], color: '#b8bcc4' });
      m.cyl({ h: 0.1, r: 0.05, seg: 8, pos: [x, 0.4, 0], rot: [90, 0, 0], color: '#b8bcc4' }); m.mat('rubber'); }
    m.mat('metal');
    const tube = (x0, y0, x1, y1, r = 0.035) => { const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
      m.cyl({ h: L, r, seg: 8, pos: [(x0 + x1) / 2, (y0 + y1) / 2, 0], rot: [0, 0, Math.atan2(dx, dy) * -180 / Math.PI], color: c }); };
    tube(-0.6, 0.4, -0.05, 0.42); tube(-0.05, 0.42, 0.45, 0.95); tube(-0.15, 0.95, 0.45, 0.95); tube(-0.05, 0.42, -0.15, 0.95);
    tube(-0.6, 0.4, -0.15, 0.95); tube(0.6, 0.4, 0.45, 1.12);
    m.box({ size: [0.05, 0.05, 0.6], bevel: 0.02, pos: [0.43, 1.14, 0], color: '#2a2a2e' });
    m.mat('rubber').box({ size: [0.07, 0.07, 0.12], bevel: 0.02, pos: [0.43, 1.14, 0.28], color: '#2a2a2e' }); m.box({ size: [0.07, 0.07, 0.12], bevel: 0.02, pos: [0.43, 1.14, -0.28], color: '#2a2a2e' });
    m.mat('fabric').box({ size: [0.3, 0.07, 0.17], bevel: 0.03, pos: [-0.17, 1.0, 0], color: '#3a2a20' });
    m.mat('metal').cyl({ h: 0.12, r: 0.09, seg: 10, pos: [-0.05, 0.42, 0.06], rot: [90, 0, 0], color: '#8a8e96' });
    if (v === 0) { m.sphere({ r: 0.08, seg: 12, rings: 6, scale: [1, 0.7, 1], pos: [0.43, 1.22, 0.14], color: '#e8b830' });
      m.cyl({ h: 0.04, r: 0.02, seg: 6, pos: [0.43, 1.17, 0.14], color: '#e8b830' }); }
  }),
  crosswalk: (v = 0) => model('crosswalk' + v, (m) => {   // zebra stripes lying flat: 7 bars 0.5 wide x 3 long along z, spread across x -3..3 (lay it on a road that runs along z).
    // v0 bright white, v1 only 3 bars painted (half done), v2 white + wet shine (rain)
    const n = v === 1 ? 3 : 7;
    for (let i = 0; i < n; i++) m.mat(v === 2 ? 'glass' : 'plastic').box({ size: [0.5, 0.02, 3], pos: [-3 + i, 0.075, 0], color: v === 2 ? '#ffffff' : '#f6f3ea' });
  }),
  roadster: (v = 0) => model('roadster' + v, (m) => {   // old open-top car ~3.2 long along x (front +x), driver seat local x -0.3 (sit actor y 0.2). v0 red, v1 blue, v2 cream, v3 green
    const c = ['#d6453d', '#3d7dd6', '#efe2c0', '#4aa86a'][v % 4];
    m.mat('metal').box({ size: [3.0, 0.55, 1.4], bevel: 0.2, pos: [0, 0.62, 0], color: c });
    m.box({ size: [1.1, 0.3, 1.36], bevel: 0.12, pos: [0.85, 0.98, 0], color: c });
    m.box({ size: [0.7, 0.35, 1.36], bevel: 0.12, pos: [-1.05, 0.95, 0], color: c });
    m.mat('fabric').box({ size: [0.5, 0.55, 1.2], bevel: 0.08, pos: [-0.55, 1.05, 0], color: '#4a2e22' });
    m.mat('metal').box({ size: [0.05, 0.05, 1.28], pos: [0.3, 1.42, 0], color: '#c8ccd4' });   // open windshield frame (no glass: it hid the driver)
    for (const z of [-0.62, 0.62]) m.box({ size: [0.05, 0.36, 0.05], pos: [0.3, 1.24, z], color: '#c8ccd4' });
    m.box({ size: [0.12, 0.2, 1.5], bevel: 0.05, pos: [1.52, 0.45, 0], color: '#c8ccd4' });
    m.mat('rubber'); for (const [x, z] of [[-0.95, 0.7], [0.95, 0.7], [-0.95, -0.7], [0.95, -0.7]]) m.cyl({ h: 0.22, r: 0.34, seg: 14, bevel: 0.05, pos: [x, 0.34, z], rot: [90, 0, 0], color: '#222' });
    m.mat('metal'); for (const [x, z] of [[-0.95, 0.82], [0.95, 0.82], [-0.95, -0.82], [0.95, -0.82]]) m.cyl({ h: 0.03, r: 0.16, seg: 10, pos: [x, 0.34, z], rot: [90, 0, 0], color: '#c8ccd4' });
    m.cyl({ h: 0.06, r: 0.2, seg: 10, pos: [-0.05, 1.2, 0.3], rot: [0, 0, 70], color: '#2a2a2e' });
    m.mat('neon'); m.mirror('z', (a) => a.sphere({ r: 0.13, seg: 10, rings: 6, pos: [1.5, 0.82, 0.48], color: '#fff6d0' }));
  }),
  cart: (v = 0) => model('cart' + v, (m) => {   // shopping cart ~1.1 tall, ~1 long along x, handle at -x, front +x.
    // v0 modern wire cart, v1 the first one: a folding chair on wheels with two baskets (one on the seat, one underneath)
    m.mat('metal');
    if (v === 1) {
      for (const [x, z] of [[-0.25, 0.25], [0.25, 0.25], [-0.25, -0.25], [0.25, -0.25]]) m.cyl({ h: 0.9, r: 0.025, seg: 6, pos: [x, 0.5, z], color: '#7a7e86' });
      for (const z of [-0.25, 0.25]) m.cyl({ h: 0.75, r: 0.025, seg: 6, pos: [-0.3, 1.2, z], rot: [0, 0, 8], color: '#7a7e86' });
      m.mat('wood').box({ size: [0.6, 0.06, 0.6], pos: [0, 0.92, 0], color: '#a8784a' });
      m.box({ size: [0.06, 0.4, 0.58], pos: [-0.33, 1.35, 0], color: '#a8784a' });
      for (const y of [0.98, 0.18]) { m.mat('wood').box({ size: [0.52, 0.28, 0.46], pos: [0.02, y + 0.14, 0], color: '#c8a060' });
        m.box({ size: [0.44, 0.04, 0.38], pos: [0.02, y + 0.27, 0], color: '#8a6440' }); }
      m.mat('rubber'); for (const [x, z] of [[-0.25, 0.25], [0.25, 0.25], [-0.25, -0.25], [0.25, -0.25]]) m.cyl({ h: 0.05, r: 0.06, seg: 10, pos: [x, 0.06, z], rot: [90, 0, 0], color: '#222' });
      return;
    }
    for (let i = 0; i <= 5; i++) { const x = -0.45 + i * 0.18; m.box({ size: [0.02, 0.5, 0.02], pos: [x, 0.85, 0.3], color: '#b8bcc4' }); m.box({ size: [0.02, 0.5, 0.02], pos: [x, 0.85, -0.3], color: '#b8bcc4' }); }
    for (let i = 0; i <= 4; i++) { const z = -0.3 + i * 0.15; m.box({ size: [0.02, 0.5, 0.02], pos: [0.45, 0.85, z], color: '#b8bcc4' }); m.box({ size: [0.02, 0.5, 0.02], pos: [-0.45, 0.85, z], color: '#b8bcc4' }); }
    for (const y of [0.6, 1.1]) { m.box({ size: [0.92, 0.03, 0.03], pos: [0, y, 0.3], color: '#b8bcc4' }); m.box({ size: [0.92, 0.03, 0.03], pos: [0, y, -0.3], color: '#b8bcc4' });
      m.box({ size: [0.03, 0.03, 0.62], pos: [0.45, y, 0], color: '#b8bcc4' }); m.box({ size: [0.03, 0.03, 0.62], pos: [-0.45, y, 0], color: '#b8bcc4' }); }
    m.box({ size: [0.9, 0.03, 0.6], pos: [0, 0.6, 0], color: '#a8acb4' });
    for (const z of [-0.28, 0.28]) { m.box({ size: [0.03, 0.55, 0.03], pos: [-0.4, 0.32, z], color: '#8a8e96' }); m.box({ size: [0.03, 0.55, 0.03], pos: [0.4, 0.32, z], color: '#8a8e96' }); }
    m.box({ size: [0.8, 0.03, 0.56], pos: [0, 0.2, 0], color: '#8a8e96' });
    m.box({ size: [0.04, 0.3, 0.04], pos: [-0.52, 1.2, 0.28], color: '#b8bcc4' }); m.box({ size: [0.04, 0.3, 0.04], pos: [-0.52, 1.2, -0.28], color: '#b8bcc4' });
    m.mat('plastic').cyl({ h: 0.66, r: 0.04, seg: 8, pos: [-0.55, 1.33, 0], rot: [90, 0, 0], color: '#d6453d' });
    m.mat('rubber'); for (const [x, z] of [[-0.4, 0.28], [0.4, 0.28], [-0.4, -0.28], [0.4, -0.28]]) m.cyl({ h: 0.05, r: 0.06, seg: 10, pos: [x, 0.06, z], rot: [90, 0, 0], color: '#222' });
  }),
  shelf: (v = 0) => model('shelf' + v, (m) => {   // grocery shelf 3 wide (x) x 2.2 tall, faces +z, 4 levels of colourful boxes/cans. v1 = empty (sold out)
    m.mat('wood').box({ size: [3, 2.2, 0.08], pos: [0, 1.1, -0.3], color: '#c8a070' });
    for (const x of [-1.5, 1.5]) m.box({ size: [0.08, 2.2, 0.66], pos: [x, 1.1, 0], color: '#a8784a' });
    const cols = ['#d6453d', '#f0c23b', '#3d7dd6', '#4aa86a', '#e07a2a', '#efe2c0', '#b04ab0'];
    for (let l = 0; l < 4; l++) { const y = 0.1 + l * 0.55; m.box({ size: [3, 0.06, 0.66], pos: [0, y, 0], color: '#a8784a' });
      if (v === 1) continue;
      for (let i = 0; i < 9; i++) { const c = cols[(i * 3 + l * 5) % cols.length], x = -1.3 + i * 0.32;
        if ((i + l) % 3 === 0) m.mat('metal').cyl({ h: 0.34, r: 0.11, seg: 10, pos: [x, y + 0.2, 0.05], color: c });
        else m.mat('plastic').box({ size: [0.26, 0.4, 0.3], bevel: 0.02, pos: [x, y + 0.23, 0.05], color: c }); } }
  }),
  exitsign: (v = 0) => model('exitsign' + v, (m) => {   // glowing exit sign 1.2 wide, faces +z, centre at y 0 (give it y ~3 over a door). v0 green, v1 red, v2 dark (off)
    const c = ['#38e07a', '#ff3a3a', '#3a3d44'][v % 3];
    m.mat('metal').box({ size: [1.3, 0.55, 0.14], bevel: 0.03, pos: [0, 0, -0.04], color: '#2a2a2e' });
    m.mat(v === 2 ? 'plastic' : 'neon').box({ size: [1.18, 0.44, 0.04], pos: [0, 0, 0.04], color: c });
    const W = v === 2 ? '#8a8e96' : '#ffffff';
    m.mat('plastic').box({ size: [0.3, 0.34, 0.02], pos: [-0.36, 0, 0.07], color: W });
    m.box({ size: [0.2, 0.3, 0.02], pos: [-0.36, -0.02, 0.08], color: c });
    m.sphere({ r: 0.045, seg: 8, rings: 5, pos: [0.0, 0.12, 0.08], color: W });
    m.box({ size: [0.05, 0.16, 0.02], pos: [0.0, 0.0, 0.08], rot: [0, 0, -15], color: W });
    m.box({ size: [0.04, 0.13, 0.02], pos: [-0.04, -0.12, 0.08], rot: [0, 0, 30], color: W });
    m.box({ size: [0.04, 0.13, 0.02], pos: [0.05, -0.12, 0.08], rot: [0, 0, -30], color: W });
    m.box({ size: [0.04, 0.12, 0.02], pos: [-0.05, 0.03, 0.08], rot: [0, 0, 50], color: W });
    m.box({ size: [0.04, 0.12, 0.02], pos: [0.05, 0.04, 0.08], rot: [0, 0, -60], color: W });
    m.box({ size: [0.3, 0.05, 0.02], pos: [0.36, 0, 0.08], color: W });
    m.cone({ h: 0.14, r: 0.08, seg: 3, pos: [0.54, 0, 0.08], rot: [0, 0, -90], color: W });
  }),
  curtain: (v = 0) => model('curtain' + v, (m) => {   // theatre stage: 10 wide, stage floor top y 1.0, red velvet curtains 6 tall behind it, faces +z. v1 = curtains open (dark stage behind)
    m.mat('wood').box({ size: [10, 1.0, 3], pos: [0, 0.5, -1.5], color: '#6b4527' });
    m.box({ size: [10.2, 0.12, 3.1], pos: [0, 1.0, -1.5], color: '#8a5a32' });
    m.mat('fabric').box({ size: [10.6, 0.9, 0.3], bevel: 0.08, pos: [0, 6.3, -0.3], color: '#9a1e2a' });
    const open = v === 1;
    if (open) m.box({ size: [7, 5, 0.1], pos: [0, 3.5, -2.9], color: '#1a1416' });
    for (let i = 0; i < 20; i++) { const x = -5 + i * 0.52 + 0.26;
      if (open && Math.abs(x) < 3.4) continue;
      m.mat('fabric').cyl({ h: 5.2, r: 0.3, seg: 8, pos: [x, 3.6, -0.5 - (i % 2) * 0.08], color: i % 2 ? '#b0262b' : '#9a1e2a' }); }
    m.mat('metal').box({ size: [10.4, 0.15, 0.15], pos: [0, 1.06, 0.02], color: '#d9a640' });
  }),
  apartment: (v = 0) => model('apartment' + v, (m) => {   // 3-floor apartment 6×8×6, front faces +z, flat roof at y 8 (stand on it with y 8.05) + parapet. v1 = top floors on fire (glowing windows)
    m.mat('brick').box({ size: [6, 8, 6], pos: [0, 4, 0], color: '#b8583a' });
    for (const [x, z, w, d] of [[0, 2.9, 6.2, 0.2], [0, -2.9, 6.2, 0.2], [2.9, 0, 0.2, 6.2], [-2.9, 0, 0.2, 6.2]]) m.mat('concrete').box({ size: [w, 0.5, d], pos: [x, 8.25, z], color: '#d6cfc2' });
    for (let f = 0; f < 3; f++) for (const x of [-1.9, 0, 1.9]) { const fire = v === 1 && f > 0;
      m.mat('concrete').box({ size: [1.3, 1.6, 0.12], pos: [x, 1.4 + f * 2.5, 3.0], color: '#e8e0d0' });
      if (f === 0 && x === 0) { m.mat('wood').box({ size: [1.1, 1.9, 0.16], pos: [0, 0.95, 3.04], color: '#5a3a22' }); continue; }
      m.mat(fire ? 'neon' : 'plastic').box({ size: [1.0, 1.3, 0.16], pos: [x, 1.4 + f * 2.5, 3.04], color: fire ? '#ff8a2a' : '#7fb3d9' }); }
  }),
  trafficcone: (v = 0) => model('trafficcone' + v, (m) => {   // road cone ~0.8 tall on a square base. v0 plain orange, v1 orange + 2 white stripes, v2 stripes glow (night, headlights)
    m.mat('plastic').box({ size: [0.62, 0.06, 0.62], bevel: 0.04, pos: [0, 0.03, 0], color: '#2a2a2e' });
    m.cone({ r: 0.24, h: 0.74, seg: 16, pos: [0, 0.43, 0], color: '#ff6a1a' });
    const cr = (y) => 0.24 * (1 - (y - 0.06) / 0.74) + 0.012;      // band hugs the slope, just outside it
    if (v) for (const y of [0.34, 0.56]) { if (v === 2) m.mat('neon'); m.cyl({ h: 0.1, rBot: cr(y - 0.05), rTop: cr(y + 0.05), seg: 16, pos: [0, y, 0], color: v === 2 ? '#ffffff' : '#f4f4f0' }); m.mat('plastic'); }
  }),
  ladder: (v = 0) => model('ladder' + v, (m) => {   // wooden ladder 7 tall standing along y, 0.9 wide in x, faces +z (lean it with tilt, radians, negative = top toward -z)
    for (const x of [-0.42, 0.42]) m.mat('wood').box({ size: [0.12, 7, 0.12], pos: [x, 3.5, 0], color: '#c89858' });
    for (let i = 0; i < 14; i++) m.box({ size: [0.84, 0.08, 0.08], pos: [0, 0.4 + i * 0.47, 0], color: '#b8884a' });
  }),
  speedbump: (v = 0) => model('speedbump' + v, (m) => {   // speed bump across a road: 5 long along x, ~0.25 tall, ~1 deep. v0 yellow/black stripes, v1 the first one: a hump of red bricks
    if (v === 1) { for (let i = 0; i < 10; i++) for (const [z, y] of [[-0.3, 0.07], [0.3, 0.07], [0, 0.07], [-0.15, 0.2], [0.15, 0.2]]) m.mat('brick').box({ size: [0.46, 0.13, 0.26], bevel: 0.02, pos: [-2.25 + i * 0.5 + (y > 0.1 ? 0.12 : 0), y, z], rot: [0, (i * 37 % 9) - 4, 0], color: (i + z * 10) % 3 > 1 ? '#a8452a' : '#b8583a' }); return; }
    for (let i = 0; i < 8; i++) m.mat('plastic').cyl({ h: 0.62, r: 0.55, seg: 20, pos: [-2.17 + i * 0.62, -0.3, 0], rot: [0, 0, 90], color: i % 2 ? '#2a2a2e' : '#f2c230' });
  }),
  hydrant: (v = 0) => model('hydrant' + v, (m) => {   // fire hydrant ~0.95 tall. v0 bright red, v1 dull grey iron, v2 grey buried in snow (only the cap pokes out),
    // v3 red + tall marker flag on a spring rod, half in a snow drift (you can spot it)
    const c = v === 0 || v === 3 ? '#d8262b' : '#6e7076', cap = v === 0 || v === 3 ? '#f2c230' : '#55575c';
    m.mat('metal').cyl({ h: 0.12, r: 0.3, seg: 12, pos: [0, 0.06, 0], color: c });
    m.cyl({ h: 0.62, r: 0.2, seg: 12, pos: [0, 0.43, 0], color: c });
    m.cyl({ h: 0.08, r: 0.25, seg: 12, pos: [0, 0.76, 0], color: c });
    m.sphere({ r: 0.2, seg: 12, rings: 6, scale: [1, 0.75, 1], pos: [0, 0.8, 0], color: cap });
    m.cyl({ h: 0.1, r: 0.06, seg: 6, pos: [0, 0.96, 0], color: cap });
    for (const e of [-1, 1]) m.cyl({ h: 0.16, r: 0.09, seg: 8, pos: [e * 0.26, 0.5, 0], rot: [0, 0, 90], color: cap });
    m.cyl({ h: 0.12, r: 0.12, seg: 10, pos: [0, 0.48, 0.24], rot: [90, 0, 0], color: cap });
    if (v === 2 || v === 3) m.mat('concrete').sphere({ r: 0.75, seg: 14, rings: 7, scale: [1.2, v === 2 ? 1.15 : 0.7, 1.1], pos: [0, 0.05, 0], color: '#ffffff' });
    if (v === 3) { m.mat('metal').cyl({ h: 1.9, r: 0.025, seg: 6, pos: [0.22, 1.25, 0], color: '#2a2a2a' });
      m.mat('fabric').box({ size: [0.42, 0.26, 0.02], pos: [0.43, 2.05, 0], color: '#d8262b' }); }
  }),
  train: (v = 0) => model('train' + v, (m) => {     // steam locomotive + coal tender, ~8 long along x (front toward +x), ~3.3 tall, wheels sit on tracks (y 0.2).
    // v0 has no horn, v1 has a big brass horn on the cab roof
    m.mat('metal').cyl({ h: 4.2, r: 0.85, seg: 16, pos: [1.1, 1.75, 0], rot: [0, 0, 90], color: '#26272c' });
    m.cyl({ h: 0.1, r: 0.88, seg: 16, pos: [3.2, 1.75, 0], rot: [0, 0, 90], color: '#3a3b42' });
    m.mat('neon').sphere({ r: 0.26, seg: 10, rings: 6, pos: [3.3, 2.35, 0], color: '#fff4c0' });
    m.mat('metal').cyl({ h: 1.0, rTop: 0.32, rBot: 0.2, seg: 10, pos: [2.5, 3.0, 0], color: '#26272c' });
    m.sphere({ r: 0.28, seg: 10, rings: 6, scale: [1, 0.7, 1], pos: [1.2, 2.65, 0], color: '#d9a640' });
    m.mat('wood').box({ size: [1.9, 2.0, 2.0], pos: [-1.8, 2.0, 0], color: '#b0262b' });
    m.box({ size: [2.2, 0.15, 2.3], pos: [-1.8, 3.07, 0], color: '#26272c' });
    for (const z of [-1.01, 1.01]) m.mat('glass').box({ size: [0.8, 0.6, 0.03], pos: [-1.7, 2.4, z], color: '#ffd98a' });
    m.mat('metal').box({ size: [7.8, 0.3, 1.9], pos: [-0.6, 0.85, 0], color: '#b0262b' });
    m.cone({ h: 0.8, r: 0.9, seg: 4, pos: [3.6, 0.6, 0], rot: [0, 45, -90], scale: [1, 1, 1.3], color: '#3a3b42' });
    m.mat('wood').box({ size: [2.6, 1.5, 2.0], pos: [-4.0, 1.6, 0], color: '#26272c' });
    m.mat('stone').sphere({ r: 0.9, seg: 10, rings: 5, scale: [1.3, 0.35, 0.95], pos: [-4.0, 2.35, 0], color: '#141416' });
    for (const x of [-4.8, -3.2, -1.5, 0.2, 1.4, 2.6]) for (const z of [-0.78, 0.78]) {
      const big = x >= 0.2 && x <= 1.4, r = big ? 0.6 : 0.38;
      m.mat('metal').cyl({ h: 0.14, r, seg: 14, pos: [x, 0.2 + r, z], rot: [90, 0, 0], color: '#b0262b' }); }
    for (const z of [-0.88, 0.88]) m.mat('metal').box({ size: [1.5, 0.08, 0.06], pos: [0.8, 0.8, z], color: '#c8c8cc' });
    if (v === 1) { m.mat('metal').cyl({ h: 0.9, rTop: 0.28, rBot: 0.07, seg: 12, pos: [-1.2, 3.45, 0], rot: [0, 0, -90], color: '#e8b850' });
      m.cyl({ h: 0.3, r: 0.06, seg: 6, pos: [-1.65, 3.25, 0], color: '#e8b850' }); }
  }),
  tracks: () => model('tracks', (m) => {            // railway: 2 steel rails on wooden sleepers, 40 long along x, rail top y 0.2
    m.mat('stone').box({ size: [40, 0.08, 2.8], pos: [0, 0.04, 0], color: '#7d756a' });
    for (let i = 0; i < 50; i++) m.mat('wood').box({ size: [0.35, 0.1, 2.4], pos: [-19.6 + i * 0.8, 0.1, 0], color: '#6e5c4a' });
    for (const z of [-0.78, 0.78]) m.mat('metal').box({ size: [40, 0.08, 0.1], pos: [0, 0.18, z], color: '#a8acb4' });
  }),
  pencil: (v = 0) => model('pencil' + v, (m) => {   // yellow pencil lying along x, ~1 long, point toward +x (scale it up for close-ups). v0 plain flat end, v1 metal band + pink eraser on the end
    m.mat('plastic').cyl({ h: 0.8, r: 0.05, seg: 6, pos: [0, 0.05, 0], rot: [0, 0, 90], color: '#f2b81c' });
    m.mat('wood').cone({ h: 0.14, r: 0.05, seg: 6, pos: [0.47, 0.05, 0], rot: [0, 0, -90], color: '#e8c89a' });
    m.mat('stone').cone({ h: 0.04, r: 0.014, seg: 6, pos: [0.53, 0.05, 0], rot: [0, 0, -90], color: '#2a2a2a' });
    if (v === 1) { m.mat('metal').cyl({ h: 0.1, r: 0.055, seg: 10, pos: [-0.45, 0.05, 0], rot: [0, 0, 90], color: '#c8c8cc' });
      m.mat('rubber').cyl({ h: 0.1, r: 0.05, seg: 10, bevel: 0.02, pos: [-0.55, 0.05, 0], rot: [0, 0, 90], color: '#f08aa0' }); }
    else m.mat('wood').cyl({ h: 0.01, r: 0.05, seg: 6, pos: [-0.405, 0.05, 0], rot: [0, 0, 90], color: '#e8c89a' });
  }),
  paper: () => model('paper', (m) => {              // sheet of lined white paper ~0.7 x 0.95, lying flat (exam paper)
    m.mat('fabric').box({ size: [0.7, 0.006, 0.95], pos: [0, 0.003, 0], color: '#fbfaf6' });
    for (let i = 0; i < 9; i++) m.box({ size: [0.6, 0.002, 0.012], pos: [0, 0.007, -0.38 + i * 0.09], color: '#8fb4e0' });
  }),
  lifetower: (v = 0) => model('lifetower' + v, (m) => {  // lifeguard tower: 4 stilts, platform at y 3.65 (stand actors there), open front faces -z (the sea), red back + ladder on +z, ~5.8 tall.
    // v0 tall wooden tower with red/white parasol roof, v1 = short wooden step stool (~0.6, the 'old way')
    if (v === 1) { m.mat('wood').box({ size: [0.9, 0.5, 0.7], bevel: 0.04, pos: [0, 0.25, 0], color: '#c89a62' }); return; }
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) m.mat('wood').box({ size: [0.16, 3.6, 0.16], pos: [x, 1.8, z], rot: [z * -3, 0, x * 3], color: '#d8b07a' });
    for (const y of [1.2, 2.4]) { m.box({ size: [1.8, 0.1, 0.08], pos: [0, y, -0.8], color: '#c89a62' }); m.box({ size: [0.08, 0.1, 1.8], pos: [-0.8, y, 0], color: '#c89a62' }); m.box({ size: [0.08, 0.1, 1.8], pos: [0.8, y, 0], color: '#c89a62' }); }
    m.box({ size: [2.1, 0.14, 2.1], pos: [0, 3.58, 0], color: '#e8c48a' });
    for (const x of [-1.0, 1.0]) m.box({ size: [0.08, 0.7, 2.1], pos: [x, 3.95, 0], color: '#f4f1ea' });
    m.box({ size: [2.1, 0.12, 0.08], pos: [0, 4.05, -1.02], color: '#f4f1ea' });
    for (let i = 0; i < 7; i++) m.box({ size: [0.7, 0.06, 0.12], pos: [0, 0.35 + i * 0.5, 1.2 + i * 0.12], color: '#c89a62' });
    for (const x of [-0.38, 0.38]) m.box({ size: [0.07, 3.7, 0.07], pos: [x, 1.85, 1.55], rot: [-8, 0, 0], color: '#b8864e' });
    m.mat('wood').cyl({ h: 1.8, r: 0.05, seg: 6, pos: [0.7, 4.5, -0.7], color: '#f4f1ea' });
    m.mat('fabric').cone({ h: 0.7, r: 1.35, seg: 8, pos: [0.7, 5.5, -0.7], color: '#d8262b' });
    m.cone({ h: 0.35, r: 0.7, seg: 8, pos: [0.7, 5.72, -0.7], color: '#ffffff' });
    m.box({ size: [1.4, 0.32, 0.05], pos: [0, 3.95, 1.07], color: '#d8262b' });
  }),
  parasol: (v = 0) => model('parasol' + v, (m) => {      // beach umbrella ~2.4 tall + towel; v = colour
    const c = ['#2f8fd8', '#f2b81c', '#3aa06a', '#e2558a'][v % 4];
    m.mat('wood').cyl({ h: 2.3, r: 0.04, seg: 6, pos: [0, 1.15, 0], color: '#f4f1ea' });
    m.mat('fabric').cone({ h: 0.6, r: 1.2, seg: 10, pos: [0, 2.35, 0], color: c });
    m.sphere({ r: 0.06, seg: 6, rings: 4, pos: [0, 2.68, 0], color: '#ffffff' });
    m.box({ size: [0.8, 0.02, 1.7], pos: [0.5, 0.02, 0.6], color: ['#ffffff', '#e2558a', '#2f8fd8', '#f2b81c'][v % 4] });
  }),
  belltower: (v = 0) => model('belltower' + v, (m) => {  // tall stone bell tower ~14 tall, open belfry at y 10.5-12.5 with a big bronze bell (centre y ~11.4); door faces +z.
    // v0 = with bell up top, v1 = empty belfry
    m.mat('stone').box({ size: [3.2, 10.4, 3.2], pos: [0, 5.2, 0], color: '#b8ad9a' });
    m.box({ size: [3.5, 0.4, 3.5], pos: [0, 0.2, 0], color: '#9a8f7c' });
    m.box({ size: [3.5, 0.3, 3.5], pos: [0, 10.4, 0], color: '#9a8f7c' });
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) m.box({ size: [0.5, 2.4, 0.5], pos: [x, 11.7, z], color: '#b8ad9a' });
    m.box({ size: [3.5, 0.4, 3.5], pos: [0, 13.0, 0], color: '#9a8f7c' });
    m.mat('plastic').cone({ h: 2.6, r: 2.5, seg: 4, pos: [0, 14.5, 0], rot: [0, 45, 0], color: '#3a5a7a' });
    m.mat('wood').box({ size: [1.1, 1.9, 0.1], pos: [0, 0.95, 1.62], color: '#5a3a22' });
    for (const y of [4, 7.2]) m.mat('glass').box({ size: [0.5, 1.0, 0.06], pos: [0, y, 1.62], color: '#2a2a36' });
    if (v === 0) { m.mat('metal').cyl({ h: 1.2, rTop: 0.45, rBot: 0.85, seg: 16, pos: [0, 11.6, 0], color: '#d4a23a' });
      m.cyl({ h: 0.12, r: 0.9, seg: 16, pos: [0, 11.0, 0], color: '#b8862a' }); m.sphere({ r: 0.14, seg: 8, rings: 5, pos: [0, 10.85, 0], color: '#5a4a3a' });
      m.mat('wood').box({ size: [2.8, 0.18, 0.2], pos: [0, 12.3, 0], color: '#5a3a22' }); }
  }),
  bigbell: () => model('bigbell', (m) => {             // big bronze bell on the ground (~1.8 tall), sits in a low wooden cradle
    m.mat('wood').box({ size: [2.2, 0.3, 0.3], pos: [0, 0.15, 0.5], color: '#5a3a22' }); m.box({ size: [2.2, 0.3, 0.3], pos: [0, 0.15, -0.5], color: '#5a3a22' });
    m.mat('metal').cyl({ h: 1.5, rTop: 0.55, rBot: 1.0, seg: 16, pos: [0, 1.05, 0], color: '#d4a23a' });
    m.sphere({ r: 0.55, seg: 14, rings: 6, scale: [1, 0.5, 1], pos: [0, 1.8, 0], color: '#d4a23a' });
    m.cyl({ h: 0.14, r: 1.05, seg: 16, pos: [0, 0.35, 0], color: '#b8862a' });
  }),
  pizzabox: (v = 0) => model('pizzabox' + v, (m) => {   // pizza box ~0.5 square x 0.07 tall (stack them with y += 0.075). v0 closed square cardboard box,
    // v1 open square box with a pizza inside (lid up at the back, -z), v2 round metal pizza tin with a domed lid (the 'old way': it rolls)
    if (v === 2) { m.mat('metal').cyl({ h: 0.05, r: 0.26, seg: 18, pos: [0, 0.025, 0], color: '#b8bcc4' });
      m.sphere({ r: 0.26, seg: 18, rings: 6, scale: [1, 0.22, 1], pos: [0, 0.05, 0], color: '#cfd3da' });
      m.mat('plastic').cyl({ h: 0.03, r: 0.04, seg: 8, pos: [0, 0.11, 0], color: '#2a2a2e' }); return; }
    m.mat('fabric').box({ size: [0.5, 0.06, 0.5], pos: [0, 0.03, 0], color: '#c99a5e' });
    if (v === 1) { m.mat('plastic').cyl({ h: 0.02, r: 0.22, seg: 18, pos: [0, 0.065, 0], color: '#e8b04a' });
      m.cyl({ h: 0.012, r: 0.19, seg: 18, pos: [0, 0.075, 0], color: '#d8482a' });
      for (let k = 0; k < 7; k++) { const a = k * 0.9, r = k ? 0.12 : 0; m.cyl({ h: 0.014, r: 0.035, seg: 10, pos: [Math.cos(a) * r, 0.084, Math.sin(a) * r], color: '#a8282a' }); }
      m.mat('fabric').box({ size: [0.5, 0.5, 0.012], pos: [0, 0.3, -0.25], color: '#d8ac70' }); return; }
    m.box({ size: [0.5, 0.004, 0.5], pos: [0, 0.062, 0], color: '#d8ac70' });
    m.mat('plastic').cyl({ h: 0.006, r: 0.12, seg: 16, pos: [0, 0.065, 0], color: '#d8262b' });
    m.cyl({ h: 0.008, r: 0.07, seg: 16, pos: [0, 0.067, 0], color: '#f4f1ea' });
  }),
  mud: (v = 0) => model('mud' + v, (m) => {           // muddy field patch ~6 x 6 lying on the ground (a few overlapping wet brown blobs + puddles); v1 = big ~12 x 12
    const S = v === 1 ? 2 : 1, r = (i) => ((Math.sin(i * 57.3) * 43758.5) % 1 + 1) % 1;
    for (let k = 0; k < 9; k++) m.mat('rubber').cyl({ h: 0.02, r: (1.4 + r(k) * 1.2) * S, seg: 12, pos: [(r(k + 3) - 0.5) * 3.4 * S, 0.012 + k * 0.001, (r(k + 9) - 0.5) * 3.4 * S], color: k % 3 ? '#5a3e26' : '#4a321e' });
    for (let k = 0; k < 4; k++) m.mat('glass').cyl({ h: 0.02, r: (0.4 + r(k + 20) * 0.5) * S, seg: 12, pos: [(r(k + 30) - 0.5) * 3 * S, 0.03, (r(k + 40) - 0.5) * 3 * S], color: '#6e5a44' });
  }),
  eraser: () => model('eraser', (m) => {            // pink rubber eraser block ~0.3 long
    m.mat('rubber').box({ size: [0.3, 0.1, 0.15], bevel: 0.03, pos: [0, 0.05, 0], color: '#f08aa0' });
  }),
  sidewalk: (v = 0) => model('sidewalk' + v, (m) => {   // concrete path 2.4 wide x 9.6 long along z, top y 0.12
    // v0 smooth new, v1 neat cut lines every 1.2 (no cracks), v2 smooth + jagged heat cracks, v3 wet & fresh (darker)
    m.mat('concrete').box({ size: [2.4, 0.12, 9.6], pos: [0, 0.06, 0], color: v === 3 ? '#9da3a8' : '#c9c6bf' });
    m.box({ size: [0.14, 0.16, 9.6], pos: [-1.27, 0.08, 0], color: '#8f8b82' }); m.box({ size: [0.14, 0.16, 9.6], pos: [1.27, 0.08, 0], color: '#8f8b82' });
    if (v === 1) for (let k = -3; k <= 3; k++) m.mat('stone').box({ size: [2.4, 0.02, 0.05], pos: [0, 0.125, k * 1.2], color: '#6e6a63' });
    if (v === 2) { const r = (i) => ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;
      for (let c = 0; c < 5; c++) { let x = -1.1 + r(c) * 0.5, z = -4 + c * 2 + r(c + 7);
        for (let k = 0; k < 6; k++) { const a = (r(c * 10 + k) - 0.5) * 70; const len = 0.4;
          m.mat('stone').box({ size: [len, 0.025, 0.075], pos: [x + len / 2, 0.126, z], rot: [0, a, 0], color: '#3a3833' }); x += len * 0.85; z += Math.sin(a * Math.PI / 180) * len * -0.9; } } }
  }),
  hull: (v = 0) => model('hull' + v, (m) => {           // ship's hull wall 4.4 wide x 3.2 tall, faces +z; window centre y 1.8
    // v0 round brass porthole, v1 square window, v2 square window cracked at every corner + water spraying in
    m.mat('wood').box({ size: [4.4, 3.2, 0.35], pos: [0, 1.6, 0], color: '#7a5030' });
    for (let y = 0.4; y < 3.2; y += 0.4) m.box({ size: [4.42, 0.04, 0.37], pos: [0, y, 0], color: '#5a3a20' });
    if (v === 0) {
      m.mat('metal').torus({ R: 0.62, r: 0.13, seg: 20, tube: 8, pos: [0, 1.8, 0.2], rot: [90, 0, 0], color: '#d8a83a' });
      m.mat('glass').cyl({ h: 0.06, r: 0.6, seg: 20, pos: [0, 1.8, 0.2], rot: [90, 0, 0], color: '#bfe6f5' });
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; m.mat('metal').sphere({ r: 0.05, seg: 6, pos: [Math.cos(a) * 0.62, 1.8 + Math.sin(a) * 0.62, 0.33], color: '#a07820' }); }
    } else {
      m.mat('metal').box({ size: [1.3, 1.3, 0.12], pos: [0, 1.8, 0.2], color: '#d8a83a' });
      m.mat('glass').box({ size: [1.05, 1.05, 0.14], pos: [0, 1.8, 0.21], color: '#bfe6f5' });
      m.mat('metal').box({ size: [0.06, 1.05, 0.16], pos: [0, 1.8, 0.22], color: '#d8a83a' }); m.box({ size: [1.05, 0.06, 0.16], pos: [0, 1.8, 0.22], color: '#d8a83a' });
      if (v === 2) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        let x = sx * 0.66, y = 1.8 + sy * 0.66;
        for (let k = 0; k < 4; k++) { const a = Math.atan2(sy, sx) * 180 / Math.PI + (k % 2 ? 22 : -18), L = 0.32;
          m.mat('stone').box({ size: [L, 0.05, 0.05], pos: [x + Math.cos(a * Math.PI / 180) * L / 2, y + Math.sin(a * Math.PI / 180) * L / 2, 0.2], rot: [0, 0, a], color: '#1e1610' });
          x += Math.cos(a * Math.PI / 180) * L * 0.9; y += Math.sin(a * Math.PI / 180) * L * 0.9; }
        m.mat('glass').cone({ r: 0.16, h: 0.7, seg: 6, pos: [sx * 0.72, 1.8 + sy * 0.72, 0.55], rot: [90, 0, 0], color: '#7fd0f0' });
      }
    }
  }),
  moat: (v = 0) => model('moat' + v, (m) => {            // square ring of water around a castle: inner edge ±9, 4 wide (outer ±13). v1 = dry ditch (mud)
    const mat = v === 1 ? 'concrete' : 'glass', col = v === 1 ? '#6a4a2e' : '#3fa7d6';
    for (const s of [-1, 1]) {
      m.mat(mat).box({ size: [26, 0.05, 4], pos: [0, 0.05, s * 11], color: col });
      m.mat(mat).box({ size: [4, 0.05, 18], pos: [s * 11, 0.05, 0], color: col });
      m.mat('stone').box({ size: [26.6, 0.25, 0.5], pos: [0, 0.1, s * 13.1], color: '#8a8478' }); m.box({ size: [18.6, 0.25, 0.5], pos: [0, 0.1, s * 8.9], color: '#8a8478' });
      m.box({ size: [0.5, 0.25, 26.6], pos: [s * 13.1, 0.1, 0], color: '#8a8478' }); m.box({ size: [0.5, 0.25, 18.6], pos: [s * 8.9, 0.1, 0], color: '#8a8478' });
    }
  }),
  siegetower: () => model('siegetower', (m) => {       // wooden siege tower on wheels, ~8 tall, faces +z (ramp side)
    m.mat('wood').box({ size: [2.6, 7, 2.6], pos: [0, 4.3, 0], color: '#8a6440' });
    for (let y = 1.6; y < 8; y += 1.4) m.box({ size: [2.7, 0.14, 2.7], pos: [0, y, 0], color: '#5a3a22' });
    for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) m.box({ size: [0.2, 7.2, 0.2], pos: [x, 4.4, z], color: '#4a2e18' });
    m.box({ size: [2.2, 2.6, 0.16], pos: [0, 7.4, 1.32], color: '#6a4a2a' });
    m.mat('fabric').box({ size: [1.2, 0.8, 0.03], pos: [0, 9.3, 0], color: '#7a2f8a' }); m.mat('wood').cyl({ h: 1.6, r: 0.05, seg: 5, pos: [-0.6, 9.0, 0], color: '#4a2e18' });
    for (const x of [-1.4, 1.4]) for (const z of [-0.9, 0.9]) m.mat('wood').cyl({ h: 0.25, r: 0.6, seg: 12, pos: [x, 0.6, z], rot: [0, 0, 90], color: '#4a2e18' });
  }),
  chimney: (v = 0) => model('chimney' + v, (m) => {     // brick chimney ~7 tall (v1 = short fat 'wrong' one ~2.5)
    const h = v === 1 ? 2.5 : 7, w = v === 1 ? 1.6 : 0.9;
    m.mat('brick').box({ size: [w, h, w], pos: [0, h / 2, 0], color: '#a0503a' });
    for (let y = 0.5; y < h; y += 0.5) m.box({ size: [w + 0.03, 0.04, w + 0.03], pos: [0, y, 0], color: '#7d3c2c' });
    m.mat('stone').box({ size: [w + 0.3, 0.25, w + 0.3], pos: [0, h + 0.12, 0], color: '#6e6a63' });
    m.mat('plastic').box({ size: [w - 0.3, 0.05, w - 0.3], pos: [0, h + 0.26, 0], color: '#1c1a18' });
  }),
  smoke: (v = 0) => model('smoke' + v, (m) => {         // a puffy smoke column ~3 tall; v0 light grey wisps, v1 thick dark cloud
    const c = v ? ['#4a4a4e', '#5c5c62', '#3a3a3e'] : ['#d8dadd', '#c4c7cb', '#e8e9eb'];
    for (let i = 0; i < 11; i++) { const y = 0.3 + i * 0.32, r = (v ? 0.4 : 0.28) + i * (v ? 0.07 : 0.045), sp = 0.3 * (1 + i * 0.25);
      m.mat(v ? 'stone' : 'glass').sphere({ r, seg: 8, rings: 6, pos: [Math.sin(i * 1.7) * sp, y, Math.cos(i * 2.3) * sp * 0.6], color: c[i % 3] }); }
  }),
  fireplace: () => model('fireplace', (m) => {         // big stone hearth with a roaring fire, opening faces +z, ~2.4 wide
    m.mat('stone').box({ size: [2.6, 2.2, 0.9], pos: [0, 1.1, 0], color: '#8a8378' });
    m.box({ size: [3.0, 0.25, 1.1], pos: [0, 2.3, 0.05], color: '#6e675c' });
    m.mat('plastic').box({ size: [1.6, 1.2, 0.2], pos: [0, 0.65, 0.38], color: '#1e1814' });
    m.mat('bark').cyl({ h: 1.1, r: 0.09, seg: 6, pos: [0, 0.15, 0.45], rot: [0, 0, 90], color: '#5a3a20' });
    m.mat('plastic').cone({ r: 0.38, h: 0.8, seg: 6, pos: [0, 0.6, 0.47], color: '#ff6a1a', jitter: 0.05 }); m.cone({ r: 0.18, h: 0.45, seg: 5, pos: [-0.2, 0.45, 0.52], color: '#ff4a12' }); m.mat('neon').cone({ r: 0.16, h: 0.45, seg: 5, pos: [0.12, 0.45, 0.58], color: '#b86a10' });
  }),
  chest: () => model('chest', (m) => {             // treasure chest ~1 wide, lid open, heaped with gold coins (front = +z)
    m.mat('wood').box({ size: [1.0, 0.55, 0.65], bevel: 0.03, pos: [0, 0.28, 0], color: '#7a4a24' });
    m.mat('metal'); for (const x of [-0.38, 0, 0.38]) m.box({ size: [0.07, 0.57, 0.67], pos: [x, 0.28, 0], color: '#e8b830' });
    m.box({ size: [0.14, 0.16, 0.04], pos: [0, 0.42, 0.34], color: '#e8b830' });
    m.mat('wood').box({ size: [1.0, 0.08, 0.6], bevel: 0.02, pos: [0, 0.82, -0.47], rot: [-62, 0, 0], color: '#8a5a2c' });
    m.mat('metal'); for (let i = 0; i < 26; i++) { const a = i * 2.39, r = 0.06 + (i % 7) * 0.05;
      m.cyl({ h: 0.03, r: 0.07, seg: 8, pos: [Math.cos(a) * r * 1.4, 0.56 + (i % 5) * 0.03 - r * 0.15, Math.sin(a) * r * 0.8], rot: [((i * 37) % 40) - 20, 0, ((i * 53) % 40) - 20], color: i % 3 ? '#f2c230' : '#ffd84a' }); }
  }),
  goblet: (v = 0) => model('goblet' + v, (m) => {  // drinking cup ~0.35 tall; v0 gold, v1 pewter, v2 wooden mug
    if (v === 2) { m.mat('wood').cyl({ h: 0.3, r: 0.12, seg: 10, pos: [0, 0.15, 0], color: '#8a5a32' });
      m.sphere({ r: 0.07, seg: 6, rings: 4, scale: [0.5, 1, 0.3], pos: [0.15, 0.16, 0], color: '#6e4526' });
      m.cyl({ h: 0.02, r: 0.11, seg: 10, pos: [0, 0.29, 0], color: '#e8c27a' }); return; }
    const c = v === 1 ? '#a7adb6' : '#f0b92c';
    m.mat('metal').cyl({ h: 0.03, r: 0.1, seg: 10, pos: [0, 0.015, 0], color: c });
    m.cyl({ h: 0.17, r: 0.025, seg: 8, pos: [0, 0.1, 0], color: c });
    m.cyl({ h: 0.15, rTop: 0.11, rBot: 0.05, seg: 12, pos: [0, 0.25, 0], color: c });
    m.mat('plastic').cyl({ h: 0.01, r: 0.1, seg: 12, pos: [0, 0.32, 0], color: '#8b1e3a' });
  }),
  bell: () => model('bell', (m) => {               // ship/fog bell hanging in a wooden frame, ~1.7 tall
    m.mat('wood').box({ size: [0.12, 1.6, 0.12], pos: [-0.55, 0.8, 0], color: '#6e4a2c' });
    m.box({ size: [0.12, 1.6, 0.12], pos: [0.55, 0.8, 0], color: '#6e4a2c' });
    m.box({ size: [1.3, 0.14, 0.16], pos: [0, 1.62, 0], color: '#7a5232' });
    m.mat('metal').cyl({ h: 0.55, rTop: 0.2, rBot: 0.36, seg: 14, pos: [0, 1.22, 0], color: '#d4a23a' });
    m.cyl({ h: 0.07, r: 0.38, seg: 14, pos: [0, 0.94, 0], color: '#b8862a' });
    m.sphere({ r: 0.07, seg: 6, rings: 4, pos: [0, 0.86, 0], color: '#5a4a3a' });
  }),
  basin: () => model('basin', (m) => {             // wash basin on a stand with soapy water, ~0.9 tall
    m.mat('wood').cyl({ h: 0.7, r: 0.06, seg: 6, pos: [0, 0.35, 0], color: '#6e4a2c' });
    m.cyl({ h: 0.06, r: 0.3, seg: 10, pos: [0, 0.03, 0], color: '#6e4a2c' });
    m.mat('metal').cyl({ h: 0.18, rTop: 0.42, rBot: 0.28, seg: 14, pos: [0, 0.8, 0], color: '#c9ced6' });
    m.mat('glass').cyl({ h: 0.02, r: 0.38, seg: 14, pos: [0, 0.88, 0], color: '#bfe6ff' });
    [[0.12, 0.05], [-0.1, 0.12], [0.02, -0.14]].forEach(([x, z], i) => m.mat('plastic').sphere({ r: 0.06 + i * 0.015, seg: 6, rings: 4, pos: [x, 0.92, z], color: '#ffffff' }));
  }),
  pebbles: () => model('pebbles', (m) => {          // a little pile of counting pebbles ~0.6 wide
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.06 + (i % 3) * 0.08;
      m.mat('stone').sphere({ r: 0.07, seg: 6, rings: 4, scale: [1.2, 0.7, 1], pos: [Math.cos(a) * r, 0.05 + (i > 6 ? 0.08 : 0), Math.sin(a) * r], color: i % 2 ? '#a9a49a' : '#d8d2c4' }); }
  }),
  oven: () => model('oven', (m) => {              // brick bread oven, ~2.6 tall, opening faces +z, glows inside
    m.mat('stone').box({ size: [3.2, 1.0, 2.8], pos: [0, 0.5, 0], color: '#9a5a3a' });
    m.sphere({ r: 1.4, seg: 14, rings: 8, scale: [1, 0.85, 0.95], pos: [0, 1.0, 0], color: '#b0674a' });
    m.box({ size: [1.1, 0.8, 0.3], pos: [0, 1.4, 1.25], color: '#2a1a14' });
    m.mat('neon').box({ size: [0.9, 0.35, 0.1], pos: [0, 1.2, 1.36], color: '#ff9a3a' });
    m.mat('stone').cyl({ h: 1.2, r: 0.22, seg: 8, pos: [0.5, 2.5, -0.4], color: '#8a4a32' });
  }),
  loaf: (v = 0) => model('loaf' + v, (m) => {     // big round loaf ~0.9 wide; v1 = cut open, raw pale middle
    m.mat('fabric').sphere({ r: 0.45, seg: 12, rings: 8, scale: [1, 0.6, 1], pos: [0, 0.25, 0], color: v === 1 ? '#7a4a22' : '#b8732e' });
    if (v === 1) m.cyl({ h: 0.03, r: 0.36, seg: 12, pos: [0, 0.27, 0.0], rot: [90, 0, 0], color: '#f4ecd8' });
    else for (const x of [-0.18, 0, 0.18]) m.box({ size: [0.05, 0.03, 0.5], pos: [x, 0.52, 0], rot: [0, 30, 0], color: '#e0a860' });
  }),
  ring: () => model('ring', (m) => {              // ring bread (bagel/donut), ~0.7 wide, lying flat
    m.mat('fabric').torus({ R: 0.27, r: 0.11, seg: 14, tube: 8, pos: [0, 0.1, 0], rot: [90, 0, 0], color: '#c98a3e' });
  }),
  cloud: (v = 0) => model('cloud' + v, (m) => {
    [[0, 0, 0, 1.6], [1.5, -0.2, 0.2, 1.1], [-1.4, -0.25, 0, 1.15], [0.6, 0.6, -0.2, 1.0]].forEach(([x, y, z, s], i) =>
      m.sphere({ r: s, seg: 8, rings: 5, pos: [x, y, z], color: '#ffffff', jitter: 0.08, seed: v + i, smooth: false }));
  }),
};

// ---------------- characters ----------------
// Rigged out of separate Mini3D parts so limbs/head/brows/mouth can animate.
const HAIR = {
  short: (m, c) => { m.sphere({ r: 0.47, seg: 14, rings: 8, scale: [1, 0.62, 1], pos: [0, 0.2, -0.03], color: c, mat: 'hair' });
    m.sphere({ r: 0.3, seg: 12, rings: 6, scale: [1.3, 0.38, 0.7], pos: [0.08, 0.33, 0.26], rot: [20, 0, -10], color: c, mat: 'hair' }); },
  spiky: (m, c) => { m.sphere({ r: 0.46, seg: 14, rings: 8, scale: [1, 0.55, 1], pos: [0, 0.22, -0.03], color: c, mat: 'hair' });
    for (let i = 0; i < 6; i++) m.cone({ r: 0.12, h: 0.3, seg: 5, pos: [-0.3 + i * 0.12, 0.45, 0.1 - (i % 2) * 0.2], rot: [20 - (i % 2) * 40, 0, 25 - i * 10], color: c, mat: 'hair' }); },
  long: (m, c) => { m.sphere({ r: 0.48, seg: 14, rings: 8, scale: [1.02, 0.66, 1.02], pos: [0, 0.18, -0.04], color: c, mat: 'hair' });
    m.box({ size: [0.9, 0.85, 0.3], bevel: 0.14, pos: [0, -0.22, -0.26], color: c, mat: 'hair' });
    m.mirror('x', (a) => a.box({ size: [0.16, 0.7, 0.3], bevel: 0.07, pos: [0.4, -0.15, 0.02], color: c, mat: 'hair' })); },
  bun: (m, c) => { m.sphere({ r: 0.47, seg: 14, rings: 8, scale: [1, 0.62, 1], pos: [0, 0.2, -0.04], color: c, mat: 'hair' });
    m.sphere({ r: 0.2, seg: 10, pos: [0, 0.5, -0.3], color: c, mat: 'hair' }); },
  bald: (m, c) => { m.mirror('x', (a) => a.sphere({ r: 0.16, seg: 8, scale: [0.6, 1, 1], pos: [0.42, 0.02, -0.12], color: c, mat: 'hair' })); },
  cap: (m, c, L) => { m.sphere({ r: 0.48, seg: 14, rings: 8, scale: [1, 0.6, 1], pos: [0, 0.22, -0.03], color: L.capColor || '#d6453d', mat: 'fabric' });
    m.box({ size: [0.5, 0.05, 0.35], bevel: 0.02, pos: [0, 0.27, 0.42], rot: [-8, 0, 0], color: L.capColor || '#d6453d', mat: 'fabric' }); },
};

export function makeCharacter(look = {}) {
  const L = { skin: '#f2c9a0', shirt: '#4a90e2', pants: '#2f3b52', hair: '#3b2a1e', shoes: '#2a2a2e', eyes: '#3a2a1e', hairStyle: 'short', height: 1, ...look };
  const s = L.height, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mk = (fn) => toThree(build(fn));
  const hipY = 0.72 * s;
  // legs
  const leg = () => mk((m) => {
    m.cyl({ h: 0.55 * s, r: 0.13, seg: 10, bevel: 0.05, pos: [0, -0.3 * s, 0], color: L.pants, mat: 'fabric' });
    m.box({ size: [0.24, 0.14, 0.36], bevel: 0.06, pos: [0, -0.62 * s, 0.06], color: L.shoes, mat: 'rubber' });
  });
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.add(leg()); legR.add(leg()); legL.position.set(-0.15, hipY, 0); legR.position.set(0.15, hipY, 0); body.add(legL, legR);
  // torso
  const torso = mk((m) => {
    m.lathe({ points: [[0, -0.02], [0.3, 0], [0.34, 0.2], [0.33, 0.45], [0.26, 0.62], [0.1, 0.68], [0, 0.68]], seg: 14, scale: [1, s, 0.78], color: L.shirt, mat: 'fabric', smooth: 70 });
    m.cyl({ h: 0.12, r: 0.32, seg: 14, scale: [1, 1, 0.8], pos: [0, 0.02, 0], color: L.pants, mat: 'fabric' });
    m.cyl({ h: 0.12, r: 0.1, seg: 8, pos: [0, 0.7 * s, 0], color: L.skin, mat: 'skin' });
    if (L.jacket) m.mirror('x', (a) => a.box({ size: [0.12, 0.55 * s, 0.05], bevel: 0.02, pos: [0.1, 0.33 * s, 0.25], rot: [0, 0, 8], color: L.jacket, mat: 'fabric' }));
  }); torso.position.set(0, hipY - 0.04, 0); body.add(torso);
  // arms
  const arm = () => mk((m) => {
    m.cyl({ h: 0.48 * s, rTop: 0.1, rBot: 0.085, seg: 8, bevel: 0.04, pos: [0, -0.22 * s, 0], color: L.shirt, mat: 'fabric' });
    m.sphere({ r: 0.1, seg: 8, pos: [0, -0.5 * s, 0], color: L.skin, mat: 'skin' });
  });
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.add(arm()); armR.add(arm()); armL.position.set(-0.4, hipY + 0.55 * s, 0); armR.position.set(0.4, hipY + 0.55 * s, 0); body.add(armL, armR);
  // head
  const head = new THREE.Group(); head.position.set(0, hipY + 0.68 * s + 0.4, 0); body.add(head);
  head.add(mk((m) => {
    m.sphere({ r: 0.44, seg: 18, rings: 12, scale: [1, 0.96, 0.95], color: L.skin, mat: 'skin' });
    m.mirror('x', (a) => a.sphere({ r: 0.09, seg: 8, scale: [0.6, 1, 1], pos: [0.43, 0, 0], color: L.skin, mat: 'skin' }));
    m.sphere({ r: 0.06, seg: 8, scale: [1, 0.85, 1], pos: [0, -0.06, 0.42], color: shade(L.skin, 0.92), mat: 'skin' });
    if (L.blush !== false) m.mirror('x', (a) => a.sphere({ r: 0.07, seg: 8, scale: [1, 0.6, 0.3], pos: [0.24, -0.1, 0.36], color: '#f0a090', mat: 'skin' }));
    (HAIR[L.hairStyle] || HAIR.short)(m, L.hair, L);
    if (L.beard) m.sphere({ r: 0.3, seg: 12, rings: 8, scale: [1.2, 0.8, 0.8], pos: [0, -0.3, 0.18], color: L.beard, mat: 'hair' });
    if (L.glasses) { m.mat('metal'); m.mirror('x', (a) => a.torus({ R: 0.11, r: 0.015, seg: 14, tube: 4, pos: [0.15, 0.04, 0.42], rot: [90, 0, 0], color: '#222' })); m.box({ size: [0.1, 0.02, 0.02], pos: [0, 0.06, 0.44], color: '#222' }); }
  }));
  // eyes (separate so they can blink)
  const eyes = new THREE.Group(); head.add(eyes);
  eyes.add(mk((m) => m.mirror('x', (a) => {
    a.sphere({ r: 0.085, seg: 10, scale: [0.9, 1.1, 0.5], pos: [0.15, 0.04, 0.38], color: '#ffffff', mat: 'plastic' });
    a.sphere({ r: 0.055, seg: 10, scale: [0.9, 1.1, 0.5], pos: [0.15, 0.03, 0.41], color: L.eyes, mat: 'plastic' });
    a.sphere({ r: 0.018, seg: 6, pos: [0.13, 0.06, 0.44], color: '#ffffff', mat: 'plastic' });
  })));
  eyes.position.y = 0.04; eyes.children[0].position.y = -0.04;
  const brow = () => mk((m) => m.box({ size: [0.14, 0.035, 0.04], bevel: 0.015, color: shade(L.hair, 0.8), mat: 'hair' }));
  const browL = brow(), browR = brow(); browL.position.set(-0.15, 0.17, 0.4); browR.position.set(0.15, 0.17, 0.4); head.add(browL, browR);
  // mouths
  const smileArc = mk((m) => m.tube({ path: [[-0.09, 0.02, 0], [-0.05, -0.03, 0], [0, -0.045, 0], [0.05, -0.03, 0], [0.09, 0.02, 0]], r: 0.017, seg: 5, color: '#7a3b2e', mat: 'skin' }));
  smileArc.position.set(0, -0.17, 0.41); head.add(smileArc);
  const open = mk((m) => m.sphere({ r: 0.07, seg: 10, scale: [1, 0.7, 0.4], color: '#4a1f1a', mat: 'skin' }));
  open.position.set(0, -0.19, 0.39); head.add(open);
  const line = mk((m) => m.box({ size: [0.12, 0.025, 0.02], bevel: 0.01, color: '#7a3b2e', mat: 'skin' }));
  line.position.set(0, -0.19, 0.42); head.add(line);
  // cartoon emotion extras (hidden until an action shows them): steam puffs, sweat drop, tears
  const fx = new THREE.Group(); head.add(fx);
  const steam = [0, 1, 2].map((k) => { const p = mk((m) => m.sphere({ r: 0.1, seg: 10, color: '#ffffff', mat: 'plastic' }));
    p.position.set(k === 0 ? -0.42 : k === 1 ? 0.42 : 0, 0.42, 0); fx.add(p); return p; });
  const sweat = mk((m) => { m.sphere({ r: 0.07, seg: 10, scale: [1, 1.3, 0.6], color: '#45b8ff', mat: 'plastic' });
    m.cone({ r: 0.06, h: 0.1, seg: 10, pos: [0, 0.1, 0], color: '#45b8ff', mat: 'plastic' }); });
  sweat.position.set(0.36, 0.22, 0.26); fx.add(sweat);
  const tears = [-1, 1].map((sx) => { const tr = mk((m) => m.box({ size: [0.05, 0.3, 0.03], color: '#45b8ff', mat: 'plastic' }));
    tr.position.set(sx * 0.15, -0.08, 0.41); fx.add(tr); return tr; });
  fx.traverse((o) => (o.userData.noTint = true));
  // big-head (chibi) option: grow the head upward from the neck
  const hs = L.headScale || 1; head.scale.setScalar(hs); head.position.y += 0.42 * (hs - 1);
  root.userData = { body, legL, legR, armL, armR, head, eyes, browL, browR, smile: smileArc, open, line, s, steam, sweat, tears };
  return root;
}

export function shade(hex, k) {
  const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString();
}
