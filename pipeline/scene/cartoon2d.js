// 2D cartoon characters for look "cartoon": flat drawn people (big round heads, big expressive faces, thick
// outlines) on a camera-facing card inside the 3D world. The drawing is redrawn every frame from the pose/emotion,
// so faces and bodies animate like hand-drawn cut-outs.
import * as THREE from 'three';

const CW = 400, CH = 600, PX = 200;          // canvas px; 200px = 1 world unit → card is 2 × 3 units, feet at the bottom
const INK = '#1b1b22', LW = 7;

export function makeCartoon(look = {}) {
  const L = { skin: '#f2c9a0', shirt: '#4a90e2', pants: '#2f3b52', hair: '#3b2a1e', shoes: '#2a2a2e', eyes: '#2a1d16', hairStyle: 'short', height: 1, ...look };
  const canvas = document.createElement('canvas'); canvas.width = CW; canvas.height = CH;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(CW / PX, CH / PX), mat);
  card.position.y = CH / PX / 2;
  const root = new THREE.Group(), spin = new THREE.Group(); spin.add(card); root.add(spin);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45 * L.height, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; shadow.scale.set(1, 0.6, 1); root.add(shadow);
  root.userData = { is2d: true, spin, mat, draw: (st) => { drawCharacter(canvas.getContext('2d'), L, st); tex.needsUpdate = true; } };
  return root;
}

// ---------- pose from action ----------
// returns everything drawCharacter needs; t = seconds, local = 0..1 through the scene, turn = -1 (facing screen-left) … 1 (right)
export function poseFor(action, t, local, seed, turn, talk) {
  const p = { armL: 0.18, armR: 0.18, handL: null, handR: null, legL: 0, legR: 0, bob: Math.sin(t * 2.2 + seed) * 2, tilt: 0, rot: 0,
    eyes: 'normal', brow: 0, browY: 0, mouth: 'smile', open: 0, rage: 0, sweat: false, tears: false, steam: false, headDy: 0, sit: false, turn };
  const side = turn >= 0 ? 1 : -1;
  switch (action) {
    case 'walk': case 'run': {
      const sp = action === 'run' ? 11 : 7.5, sw = Math.sin(t * sp) * (action === 'run' ? 0.7 : 0.45);
      p.legL = sw; p.legR = -sw; p.armL = 0.25 - sw * 0.8; p.armR = 0.25 + sw * 0.8;
      p.bob = Math.abs(Math.cos(t * sp)) * (action === 'run' ? 12 : 5); if (action === 'run') { p.tilt = 0.12 * side; p.mouth = 'open'; p.open = 0.5; }
      break;
    }
    case 'wave': p.armR = 2.6 + Math.sin(t * 10) * 0.35; p.mouth = 'grin'; break;
    case 'talk': p.armR = 1.0 + Math.sin(t * 3) * 0.35; p.mouth = 'open'; p.open = 0.3 + Math.abs(Math.sin(t * 13)) * 0.7; p.brow = Math.max(0, Math.sin(t * 2)) * 0.2; break;
    case 'sad': p.brow = -0.45; p.mouth = 'frown'; p.eyes = 'droopy'; p.headDy = 8; p.armL = p.armR = 0.08; break;
    case 'cry': p.brow = -0.5; p.mouth = 'wail'; p.open = 0.6 + Math.abs(Math.sin(t * 9)) * 0.4; p.eyes = 'shut'; p.tears = true; p.bob = Math.abs(Math.sin(t * 9)) * 3; break;
    case 'happy': p.eyes = 'happy'; p.mouth = 'grin'; p.bob = Math.abs(Math.sin(t * 6)) * 6; break;
    case 'cheer': p.armL = p.armR = 2.7 + Math.sin(t * 12) * 0.2; p.eyes = 'happy'; p.mouth = 'open'; p.open = 1; p.bob = Math.abs(Math.sin(t * 7)) * 26; break;
    case 'smile': p.mouth = 'smile'; break;
    case 'jump': p.bob = Math.max(0, Math.sin(t * 5)) * 70; p.armL = p.armR = 2.3; p.eyes = 'happy'; p.mouth = 'grin'; break;
    case 'sit': p.sit = true; p.armL = p.armR = 0.3; break;
    case 'sit_sad': p.sit = true; p.brow = -0.45; p.mouth = 'frown'; p.eyes = 'droopy'; p.headDy = 10; break;
    case 'lie': p.rot = -Math.PI / 2 * side; p.eyes = 'shut'; p.mouth = 'line'; break;
    case 'point': if (side > 0) p.armR = Math.PI / 2; else p.armL = Math.PI / 2; p.brow = 0.25; p.mouth = 'open'; p.open = 0.35; break;
    case 'give': p.handL = [-24, 430]; p.handR = [24, 430]; p.mouth = 'smile'; break;
    case 'hug': p.handL = [-62, 420]; p.handR = [62, 420]; p.eyes = 'happy'; p.mouth = 'smile'; break;
    case 'think': p.handR = [18, 352]; p.brow = 0.25; p.eyes = 'side'; p.mouth = 'line'; break;
    case 'shock': p.armL = p.armR = 2.0; p.eyes = 'wide'; p.mouth = 'open'; p.open = 1.2; p.browY = -12; p.sweat = true;
      p.bob = local < 0.15 ? Math.sin(local * 60) * 8 : 0; break;
    case 'angry': p.armL = p.armR = 0.55; p.brow = 0.55; p.mouth = 'teeth'; p.rage = Math.min(1, local * 3); p.steam = true;
      p.bob = Math.sin(t * 30) * 2; break;
    case 'fall': { const k = Math.min(1, local * 2.5); p.rot = -Math.PI / 2 * side * k; p.eyes = 'wide'; p.mouth = 'open'; p.open = 1; break; }
    default: break;
  }
  if (talk != null) { // lip sync from the voice overrides the mouth
    if (talk > 0.12) { p.mouth = p.mouth === 'teeth' ? 'teeth' : 'open'; p.open = 0.25 + talk * 0.9; }
    else if (p.mouth === 'open') { p.mouth = 'line'; }
  }
  if ((t + seed * 1.7) % 3.6 < 0.12 && ['normal', 'wide', 'side', 'droopy'].includes(p.eyes)) p.eyes = 'blink';
  p.t = t;
  return p;
}

// ---------- drawing ----------
function mix(a, b, k) { const x = new THREE.Color(a).lerp(new THREE.Color(b), k); return '#' + x.getHexString(); }
function shape(g, fill, fn, lw = LW) { g.beginPath(); fn(); if (fill) { g.fillStyle = fill; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); } }
function limb(g, x0, y0, x1, y1, w, color) {
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = w + LW * 2; g.strokeStyle = INK; g.stroke();
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = w; g.strokeStyle = color; g.stroke();
}

function drawCharacter(g, L, p) {
  g.clearRect(0, 0, CW, CH);
  g.save(); g.lineJoin = 'round'; // miter joins make spikes at sharp corners
  const s = L.height, cx = CW / 2, feet = CH - 12;
  // everything is laid out for height 1 around the feet, then scaled
  g.translate(cx, feet); if (p.rot) { g.translate(0, -40); g.rotate(p.rot); g.translate(0, 40); }
  g.scale(s, s); g.translate(0, -p.bob - (p.sit ? -40 : 0)); g.rotate(p.tilt);
  const turn = p.turn || 0, tx = turn * 10;
  const hipY = -95, shY = -205, headY = -285 + (p.headDy || 0), R = 74;

  // legs
  const leg = (dx, a) => {
    if (p.sit) { limb(g, dx, hipY + 4, dx + 46 * (turn >= 0 ? 1 : -1), hipY + 8, 30, L.pants); limb(g, dx + 46 * (turn >= 0 ? 1 : -1), hipY + 8, dx + 50 * (turn >= 0 ? 1 : -1), -10, 28, L.pants);
      shape(g, L.shoes, () => g.ellipse(dx + 56 * (turn >= 0 ? 1 : -1), -8, 22, 12, 0, 0, Math.PI * 2)); return; }
    const fx = dx + Math.sin(a) * 85, fy = hipY + Math.cos(a) * 85;
    limb(g, dx, hipY, fx, fy - 6, 30, L.pants);
    shape(g, L.shoes, () => g.ellipse(fx + turn * 8, fy, 23, 12, 0, 0, Math.PI * 2));
  };
  leg(-22, p.legL); leg(22, p.legR);

  // long hair goes behind the body/head
  if (L.hairStyle === 'long') shape(g, L.hair, () => roundRect(g, -R - 8 + tx, headY - R * 0.6, 2 * R + 16, R * 2.1, 40));

  // arms behind? (drawn after torso so hands read)
  const arm = (sx, a, hand) => {
    const x0 = sx * 52, y0 = shY + 14;
    const [hx, hy] = hand || [x0 + sx * Math.sin(a) * 92, y0 + Math.cos(a) * 92];
    const sword = L.sword && sx > 0; // sword: true → a cartoon sword in the right hand, pointing along the arm
    return () => { limb(g, x0, y0, hx, hy, 24, L.jacket || L.shirt);
      if (sword) { const d = Math.hypot(hx - x0, hy - y0) || 1, ux = (hx - x0) / d, uy = (hy - y0) / d;
        shape(g, '#d9dee6', () => { g.moveTo(hx + uy * 9, hy - ux * 9); g.lineTo(hx + ux * 95 + uy * 7, hy + uy * 95 - ux * 7); g.lineTo(hx + ux * 112, hy + uy * 112);
          g.lineTo(hx + ux * 95 - uy * 7, hy + uy * 95 + ux * 7); g.lineTo(hx - uy * 9, hy + ux * 9); g.closePath(); }, 5);
        limb(g, hx + ux * 8 - uy * 22, hy + uy * 8 + ux * 22, hx + ux * 8 + uy * 22, hy + uy * 8 - ux * 22, 10, '#b8923a'); }
      shape(g, L.skin, () => g.arc(hx, hy, 14, 0, Math.PI * 2)); };
  };
  const armL = arm(-1, p.armL, p.handL), armR = arm(1, p.armR, p.handR);

  // torso
  shape(g, L.jacket || L.shirt, () => roundRect(g, -56, shY, 112, hipY - shY + 14, 30));
  if (L.jacket) shape(g, L.shirt, () => { g.moveTo(-18 + tx, shY + 3); g.lineTo(18 + tx, shY + 3); g.lineTo(10 + tx, hipY + 6); g.lineTo(-10 + tx, hipY + 6); g.closePath(); }, 4);
  shape(g, L.pants, () => roundRect(g, -56, hipY - 8, 112, 26, 10), 5);
  armL(); armR();

  // head
  const hx = tx * 1.4, hy = headY, face = mix(L.skin, '#8e3fb0', 0.75 * (p.rage || 0));
  const fx = turn * 26; // face features shift toward where they look
  if (L.hairStyle === 'bun') shape(g, L.hair, () => g.arc(hx, hy - R - 10, 30, 0, Math.PI * 2));
  shape(g, face, () => g.arc(hx, hy, R, 0, Math.PI * 2));
  // ears
  if (Math.abs(turn) < 0.7) [-1, 1].forEach((e) => shape(g, face, () => g.ellipse(hx + e * (R - 2) - turn * 10, hy + 4, 12, 17, 0, 0, Math.PI * 2), 5));
  hair(g, L, hx, hy, R, turn);
  if (L.crown) shape(g, '#f2c230', () => { const by = hy - R * 0.78, w = 58; g.moveTo(hx - w, by); g.lineTo(hx - w, by - 34); g.lineTo(hx - w / 2, by - 14);
    g.lineTo(hx, by - 44); g.lineTo(hx + w / 2, by - 14); g.lineTo(hx + w, by - 34); g.lineTo(hx + w, by); g.closePath(); }, 6);
  if (L.beard) shape(g, L.beard, () => { g.ellipse(hx + fx * 0.5, hy + 40, R * 0.78, 46, 0, 0, Math.PI); });
  // blush
  g.fillStyle = 'rgba(255,120,120,0.45)'; [-1, 1].forEach((e) => { g.beginPath(); g.ellipse(hx + fx + e * 44, hy + 22, 15, 9, 0, 0, Math.PI * 2); g.fill(); });
  eyes(g, L, hx + fx, hy - 6, p);
  brows(g, L, hx + fx, hy - 44 + (p.browY || 0), p);
  mouth(g, hx + fx * 1.1, hy + 36, p);
  if (L.helmet) {                                   // knight helmet: helmet: '#9aa3ad' (steel colour), visor: 'down' hides the face, 'up' shows it; plume: colour
    const steel = typeof L.helmet === 'string' ? L.helmet : '#9aa3ad';
    if (L.plume) shape(g, L.plume, () => { g.moveTo(hx - 8, hy - R * 0.95); g.quadraticCurveTo(hx + 40, hy - R * 1.7, hx + 70, hy - R * 1.05); g.quadraticCurveTo(hx + 30, hy - R * 1.2, hx + 10, hy - R * 0.9); g.closePath(); }, 5);
    shape(g, steel, () => { g.arc(hx, hy - 4, R * 1.04, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); }, 6);
    shape(g, steel, () => { g.rect(hx - R * 1.04, hy - 8, 26, R * 0.95); g.rect(hx + R * 1.04 - 26, hy - 8, 26, R * 0.95); }, 6);
    if (L.visor === 'down') { shape(g, steel, () => roundRect(g, hx - R * 0.86, hy - 34, R * 1.72, R * 1.25, 30), 6);
      g.lineWidth = 8; g.strokeStyle = INK; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(hx + fx + e * 28 - 20, hy - 6); g.lineTo(hx + fx + e * 28 + 20, hy - 6); g.stroke(); }
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(hx + fx - 27 + k * 18, hy + 34, 3.5, 0, Math.PI * 2); g.fillStyle = INK; g.fill(); } }
    else shape(g, steel, () => roundRect(g, hx - R * 0.86, hy - R * 1.02, R * 1.72, 34, 14), 6);
  }
  if (L.patch) { const e = L.patch === 'right' ? 1 : -1, ex = hx + fx + e * 28, ey = hy - 6;   // pirate eye patch (patch: true | 'left' | 'right')
    g.lineWidth = 7; g.strokeStyle = INK; g.beginPath(); g.moveTo(hx - R * 0.95, hy - 40 - e * 6); g.lineTo(hx + R * 0.95, hy - 22 + e * 6); g.stroke();
    shape(g, '#1c1c22', () => g.ellipse(ex, ey, 24, 27, 0, 0, Math.PI * 2), 6); }
  if (L.glasses) { g.lineWidth = 6; g.strokeStyle = INK; [-1, 1].forEach((e) => { g.beginPath(); g.arc(hx + fx + e * 28, hy - 6, 23, 0, Math.PI * 2); g.stroke(); });
    g.beginPath(); g.moveTo(hx + fx - 5, hy - 8); g.lineTo(hx + fx + 5, hy - 8); g.stroke(); }

  // cartoon extras
  if (p.sweat) { const k = (p.t * 0.8) % 1; shape(g, '#4cc3ff', () => { const x = hx + R * 0.75, y = hy - R * 0.55 + k * 30; g.moveTo(x, y - 22); g.quadraticCurveTo(x + 15, y, x, y + 10); g.quadraticCurveTo(x - 15, y, x, y - 22); }, 5); }
  if (p.tears) [-1, 1].forEach((e) => { g.fillStyle = 'rgba(76,195,255,0.9)'; g.beginPath(); const x = hx + fx + e * 28; g.moveTo(x - 7, hy + 6);
    for (let y = 0; y <= 70; y += 10) g.lineTo(x - 7 + Math.sin(p.t * 9 + y * 0.2) * 4, hy + 6 + y); g.lineTo(x + 7, hy + 76); g.lineTo(x + 7, hy + 6); g.fill(); });
  if (p.steam) [0, 1, 2].forEach((k) => { const ph = (p.t * 1.4 + k / 3) % 1, x = hx + (k - 1) * 58, y = hy - R - 10 - ph * 70, r = 14 + ph * 20;
    shape(g, '#ffffff', () => g.arc(x + r * 0.7, y + 4, r * 0.7, 0, Math.PI * 2), 5); shape(g, '#ffffff', () => g.arc(x, y, r, 0, Math.PI * 2), 5); });
  g.restore();
}

function roundRect(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function hair(g, L, x, y, R, turn) {
  const c = L.hair, st = L.hairStyle;
  if (st === 'bald') { [-1, 1].forEach((e) => shape(g, c, () => g.ellipse(x + e * (R - 10), y - 22, 8, 14, e * 0.3, 0, Math.PI * 2), 4)); return; }
  if (st === 'cap') {
    const cc = L.capColor || '#d6453d';
    shape(g, cc, () => { g.arc(x, y - 6, R + 4, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); });
    shape(g, cc, () => g.ellipse(x + (turn >= 0 ? 1 : -1) * 40 + turn * 20, y - 10, 58, 13, 0, 0, Math.PI * 2), 6);
    return;
  }
  // top hair: a cap of hair over the top of the head with a wavy fringe
  shape(g, c, () => {
    g.arc(x, y, R + 5, Math.PI * 1.05, Math.PI * 1.95);
    const n = 5, x0 = x + Math.cos(Math.PI * 1.95) * (R + 5), x1 = x + Math.cos(Math.PI * 1.05) * (R + 5), yb = y - R * 0.32;
    for (let i = 0; i <= n; i++) { const xx = x0 + (x1 - x0) * i / n + (i > 0 && i < n ? turn * 14 : 0); g.lineTo(xx, yb + (i % 2 ? -14 : 8)); }
    g.closePath();
  });
  if (st === 'spiky') for (let i = -2; i <= 2; i++) shape(g, c, () => { const bx = x + i * 26 + turn * 8, by = y - R * 0.85 + Math.abs(i) * 8;
    g.moveTo(bx - 16, by + 10); g.lineTo(bx + i * 6, by - 40 + Math.abs(i) * 6); g.lineTo(bx + 16, by + 10); g.closePath(); }, 6);
  if (st === 'long') [-1, 1].forEach((e) => shape(g, c, () => roundRect(g, x + e * (R - 4) - 14, y - 30, 28, R * 1.25, 12), 6));
}

function eyes(g, L, x, y, p) {
  const look = (p.turn || 0) * 6 + (p.eyes === 'side' ? 8 : 0);
  for (const e of [-1, 1]) {
    const ex = x + e * 28, ey = y;
    g.lineWidth = 6; g.strokeStyle = INK; g.lineCap = 'round';
    if (p.eyes === 'happy') { g.beginPath(); g.arc(ex, ey + 8, 14, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); continue; }
    if (p.eyes === 'shut' || p.eyes === 'blink') { g.beginPath(); g.moveTo(ex - 14, ey); g.quadraticCurveTo(ex, ey + 8, ex + 14, ey); g.stroke(); continue; }
    const rx = p.eyes === 'wide' ? 22 : 17, ry = p.eyes === 'wide' ? 28 : 21, pr = p.eyes === 'wide' ? 7 : 10;
    shape(g, '#ffffff', () => g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2), 5);
    g.fillStyle = L.eyes; g.beginPath(); g.arc(ex + look, ey + 3, pr, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + look + 3, ey - 1, pr * 0.35, 0, Math.PI * 2); g.fill();
    if (p.eyes === 'droopy') { g.fillStyle = mix(L.skin, '#8e3fb0', 0); g.beginPath(); g.ellipse(ex, ey - ry * 0.55, rx + 2, ry * 0.6, 0, Math.PI, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(ex - rx, ey - 4); g.lineTo(ex + rx, ey - 4); g.stroke(); }
  }
}

function brows(g, L, x, y, p) {
  g.lineWidth = 8; g.strokeStyle = INK; g.lineCap = 'round';
  for (const e of [-1, 1]) { const a = p.brow; // + = angry (inner ends down), - = sad (inner ends up)
    g.beginPath(); g.moveTo(x + e * 14, y + a * 22); g.lineTo(x + e * 42, y - a * 22); g.stroke(); }
}

function mouth(g, x, y, p) {
  g.lineWidth = 6; g.strokeStyle = INK; g.lineCap = 'round';
  switch (p.mouth) {
    case 'smile': g.beginPath(); g.arc(x, y - 12, 20, Math.PI * 0.2, Math.PI * 0.8); g.stroke(); break;
    case 'frown': g.beginPath(); g.arc(x, y + 14, 18, Math.PI * 1.2, Math.PI * 1.8); g.stroke(); break;
    case 'line': g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.stroke(); break;
    case 'grin': shape(g, '#5a1e1e', () => { g.moveTo(x - 28, y - 8); g.quadraticCurveTo(x, y + 40, x + 28, y - 8); g.closePath(); }, 6);
      g.fillStyle = '#fff'; g.fillRect(x - 20, y - 6, 40, 9); break;
    case 'teeth': shape(g, '#ffffff', () => roundRect(g, x - 26, y - 10, 52, 22, 8), 6);
      g.beginPath(); g.moveTo(x - 24, y + 1); g.lineTo(x + 24, y + 1); for (let i = -2; i <= 2; i++) { g.moveTo(x + i * 10, y - 9); g.lineTo(x + i * 10, y + 11); } g.lineWidth = 3; g.stroke(); break;
    case 'wail': case 'open': default: {
      const h = 8 + 22 * (p.open || 0.6), w = p.mouth === 'wail' ? 24 : 18;
      shape(g, '#5a1e1e', () => g.ellipse(x, y + 2, w, h, 0, 0, Math.PI * 2), 6);
      if (h > 16) { g.fillStyle = '#e0656a'; g.beginPath(); g.ellipse(x, y + 2 + h * 0.55, w * 0.6, h * 0.35, 0, Math.PI, Math.PI * 2); g.fill(); }
    }
  }
}
