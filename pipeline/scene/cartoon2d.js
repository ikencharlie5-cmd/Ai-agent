// 2D cartoon characters for look "cartoon": flat drawn people (big round heads, big expressive faces, thick
// outlines) on a camera-facing card inside the 3D world. The drawing is redrawn every frame from the pose/emotion,
// so faces and bodies animate like hand-drawn cut-outs.
import * as THREE from 'three';

const CW = 400, CH = 600, PX = 200;          // canvas px; 200px = 1 world unit → card is 2 × 3 units, feet at the bottom
const INK = '#1b1b22', LW = 7, SS = 2;

export function makeCartoon(look = {}) {
  const L = { skin: '#f2c9a0', shirt: '#4a90e2', pants: '#2f3b52', hair: '#3b2a1e', shoes: '#2a2a2e', eyes: '#2a1d16', hairStyle: 'short', height: 1, ...look };
  const canvas = document.createElement('canvas'); canvas.width = CW * SS; canvas.height = CH * SS; // drawn at SS× for crisp close-ups at full res
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(CW / PX, CH / PX), mat);
  const PY = (12 + 84 * L.height) / PX;                  // pivot (hip-ish, ~body half-width up): lying/falling rotates the whole card here,
  card.position.y = CH / PX / 2 - PY;                     // so a lying body is never clipped by the canvas
  const root = new THREE.Group(), spin = new THREE.Group(), pivot = new THREE.Group(); pivot.position.y = PY; pivot.add(card); spin.add(pivot); root.add(spin);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45 * L.height, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.03; shadow.scale.set(1, 0.6, 1); spin.add(shadow);   // in the camera-facing group, so a lying body's shadow stretches along it
  root.userData = { is2d: true, headH: ((285 - 12) / PX) * L.height, spin, mat, draw: (st) => { const r3 = -(st.rot || 0); pivot.rotation.z = r3;
    shadow.position.x = 0; shadow.scale.x = 1 + Math.abs(Math.sin(r3)) * 2.4; shadow.position.x = -Math.sin(r3) * 1.0 * L.height;
    const g = canvas.getContext('2d'); g.setTransform(SS, 0, 0, SS, 0, 0); drawCharacter(g, L, st); tex.needsUpdate = true; } };
  return root;
}

// ---------- pose from action ----------
// returns everything drawCharacter needs; t = seconds, local = 0..1 through the scene, turn = -1 (facing screen-left) … 1 (right)
export function poseFor(action, t, local, seed, turn, talk, phase) {
  const p = { armL: 0.18, armR: 0.18, handL: null, handR: null, legL: 0, legR: 0, bob: Math.sin(t * 2.2 + seed) * 2, tilt: 0, rot: 0,
    eyes: 'normal', brow: 0, browY: 0, mouth: 'smile', open: 0, rage: 0, sweat: false, tears: false, steam: false, headDy: 0, sit: false, turn };
  const side = turn >= 0 ? 1 : -1;
  switch (action) {
    case 'walk': case 'run': case 'panic': {
      // ph = stride phase: driven by the distance actually travelled (feet plant instead of sliding), else by time
      const run = action !== 'walk', ph = phase ?? t * (run ? 11 : 7.5), sw = Math.sin(ph) * (run ? 0.75 : 0.45);
      const side3 = 0.3 + 0.7 * Math.min(1, Math.abs(turn) * 1.3);   // seen from the front a stride is mostly lift, from the side it's swing
      p.legL = sw * side3; p.legR = -sw * side3; const aw = Math.sin(ph) * (run ? 1.05 : 0.8) * side3; p.armL = 0.18 + aw; p.armR = 0.18 + aw;   // arms mirror-mapped: same angle = opposite swing
      p.liftL = Math.max(0, Math.cos(ph)) * (run ? 26 : 13); p.liftR = Math.max(0, -Math.cos(ph)) * (run ? 26 : 13);   // knee lift on the swing leg
      p.bob = Math.abs(Math.cos(ph)) * (run ? 14 : 6); p.headDy = Math.abs(Math.sin(ph)) * (run ? 5 : 3);
      p.tilt = (run ? 0.13 : 0.04) * side;
      if (action === 'run') { p.mouth = 'open'; p.open = 0.5; p.brow = 0.2; }
      if (action === 'panic') { p.armL = 2.5 + Math.sin(ph * 1.7) * 0.5; p.armR = 2.5 - Math.sin(ph * 1.7) * 0.5; p.eyes = 'wide'; p.mouth = 'wail'; p.open = 1; p.sweat = true; p.browY = -10; p.tilt = 0.05 * side; }
      break;
    }
    case 'duck': { const k = Math.min(1, local * 6); p.legL = 0.9 * k; p.legR = -0.9 * k; p.bob = -36 * k; p.handL = [-46, -320]; p.handR = [46, -320];
      p.eyes = 'shut'; p.mouth = 'wail'; p.open = 0.6; p.headDy = 14 * k; p.bob += Math.sin(t * 40) * 1.5; break; }
    case 'scared': p.armL = p.armR = 0.7; p.handL = [-30, -175]; p.handR = [30, -175]; p.eyes = 'wide'; p.mouth = 'wail'; p.open = 0.4; p.sweat = true;
      p.bob = Math.sin(t * 45) * 2.5; p.tilt = Math.sin(t * 37) * 0.02; p.browY = -8; break;
    case 'knocked': { // hit → leans back → flies (world arc) → lands flat with a bounce → dizzy. Give it a `to` 3–5 units back.
      const k = local, air = Math.min(1, k / 0.8), sm = air * air * (3 - 2 * air);
      p.rot = -side * (k < 0.08 ? (k / 0.08) * 0.35 : 0.35 + (Math.PI / 2 - 0.35) * Math.min(1, (k - 0.08) / 0.72 * 1.15));
      if (k < 0.8) { p.eyes = 'wide'; p.mouth = 'wail'; p.open = 1; p.browY = -12; p.sweat = true;
        p.armL = 2.4 + Math.sin(t * 22) * 0.35; p.armR = 2.4 - Math.sin(t * 22) * 0.35; p.legL = 0.35 * side; p.legR = 0.6 * side; }
      else { const u = (k - 0.8) / 0.2; p.bob = Math.abs(Math.sin(u * Math.PI * 2)) * 18 * (1 - u); p.eyes = u > 0.25 ? 'dizzy' : 'shut'; p.mouth = 'open'; p.open = 0.35;
        p.armL = 1.4; p.armR = 1.1; p.legL = 0.15; p.legR = -0.1; }
      p.flat = true; break; }
    case 'stumble': { const w = Math.sin(t * 9); p.tilt = side * (0.18 + w * 0.08); p.armL = 2.2 + Math.sin(t * 14) * 0.8; p.armR = 2.2 - Math.sin(t * 14) * 0.8;
      p.legL = 0.3 + w * 0.2; p.legR = -0.2; p.eyes = 'wide'; p.mouth = 'open'; p.open = 0.8; break; }
    case 'dance': { const b = Math.sin(t * 9); p.armL = 1.6 + b * 1.1; p.armR = 1.6 - b * 1.1; p.legL = Math.max(0, b) * 0.4; p.legR = Math.min(0, b) * 0.4;
      p.tilt = b * 0.1; p.bob = Math.abs(b) * 10; p.eyes = 'happy'; p.mouth = 'grin'; break; }
    case 'laugh': p.handL = [-36, -140]; p.handR = [36, -140]; p.eyes = 'happy'; p.mouth = 'open'; p.open = 0.6 + Math.abs(Math.sin(t * 16)) * 0.5;
      p.bob = Math.abs(Math.sin(t * 16)) * 5; p.tilt = Math.sin(t * 3) * 0.06 - 0.06; break;
    case 'facepalm': p.handR = [22, -288]; p.armOver = 'R'; p.mouth = 'frown'; p.brow = 0.3; p.eyes = 'shut'; p.headDy = 6; break;
    case 'push': p.handL = [side * 70 - 30, -190]; p.handR = [side * 70 + 30, -190]; p.tilt = side * 0.16; p.brow = 0.45; p.mouth = 'teeth'; p.legL = -0.35 * side; p.legR = 0.2 * side; break;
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
    case 'give': p.handL = [-34, -150]; p.handR = [34, -150]; p.mouth = 'smile'; break;
    case 'hug': p.handL = [-74, -168]; p.handR = [74, -168]; p.eyes = 'happy'; p.mouth = 'smile'; break;
    case 'think': p.handR = [30, -214]; p.brow = 0.25; p.eyes = 'side'; p.mouth = 'line'; break;
    case 'shock': p.armL = p.armR = 2.35; p.eyes = 'wide'; p.mouth = 'open'; p.open = 1.2; p.browY = -12; p.sweat = true;
      p.bob = local < 0.15 ? Math.sin(local * 60) * 8 : 0; break;
    case 'angry': p.armL = p.armR = 0.55; p.brow = 0.55; p.mouth = 'teeth'; p.rage = Math.min(1, local * 3); p.steam = true;
      p.bob = Math.sin(t * 30) * 2; break;
    case 'fall': { const k = Math.min(1, local * 2.5); p.rot = -Math.PI / 2 * side * k; p.eyes = 'wide'; p.mouth = 'open'; p.open = 1; break; }
    default: p.tilt = Math.sin(t * 1.1 + seed * 3) * 0.025; p.headDy = Math.sin(t * 2.2 + seed) * 1.5; break;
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

export function drawCharacter(g, L, p) {
  g.clearRect(0, 0, CW, CH);
  g.save(); g.lineJoin = 'round'; // miter joins make spikes at sharp corners
  const s = L.height, cx = CW / 2, feet = CH - 12;
  // everything is laid out for height 1 around the feet, then scaled
  g.translate(cx, feet);
  g.scale(s, s); g.translate(0, -p.bob - (p.sit ? -40 : 0)); g.rotate(p.tilt);
  const turn = p.turn || 0, tx = turn * 10, prof = Math.min(1, Math.abs(turn) * 1.25);   // prof: 0 = facing us, 1 = side-on
  const nearS = turn >= 0 ? 1 : -1;                     // side-on, the limbs on screen side nearS are nearer to us; the others go BEHIND the body
  const kid = L.height < 0.9, B = { big: 1.42, stocky: 1.2, slim: 0.8 }[L.build] || 1;   // build: torso width; kids get bigger heads
  const hipY = -95, shY = -205 + (L.build === 'stocky' ? 8 : 0), R = 74 * (L.headSize || (kid ? 1.14 : 1)), headY = -285 + (p.headDy || 0) + (R - 74) * 0.6 + (shY + 205);
  const TW = 56 * B;

  // legs
  const leg = (dx, a, far) => {
    if (p.sit) { limb(g, dx, hipY + 4, dx + 46 * (turn >= 0 ? 1 : -1), hipY + 8, 30, L.pants); limb(g, dx + 46 * (turn >= 0 ? 1 : -1), hipY + 8, dx + 50 * (turn >= 0 ? 1 : -1), -10, 28, L.pants);
      shape(g, L.shoes, () => g.ellipse(dx + 56 * (turn >= 0 ? 1 : -1), -8, 22, 12, 0, 0, Math.PI * 2)); return; }
    const lift = dx < 0 ? (p.liftL || 0) : (p.liftR || 0), fx = dx + Math.sin(a) * 85, fy = hipY + Math.cos(a) * 85 - lift;
    const dk = far ? 0.22 * prof : 0;
    limb(g, dx, hipY, fx, fy - 6, 30, mix(L.pants, '#1b1b22', dk));
    shape(g, mix(L.shoes, '#1b1b22', dk), () => g.ellipse(fx + turn * 8, fy, 23, 12, 0, 0, Math.PI * 2));
  };
  const hip = 22 * Math.sqrt(B) * (1 - 0.55 * prof);                   // hips narrow side-on; far leg first so the near one overlaps it
  if (nearS > 0) { leg(-hip, p.legL, true); leg(hip, p.legR, false); } else { leg(hip, p.legR, true); leg(-hip, p.legL, false); }

  // long hair goes behind the body/head

  if (L.veil) { const vx = tx * 1.4, vy = headY, w = R * 1.18;      // bridal veil hangs BEHIND the head and body
    gloss(g, typeof L.veil === 'string' ? L.veil : '#ffffff', () => { g.moveTo(vx - R * 0.6, vy - R * 0.85); g.bezierCurveTo(vx - w * 1.2, vy - R * 0.2, vx - w, vy + R * 1.2, vx - w * 1.05, vy + R * 2.3);
      g.quadraticCurveTo(vx, vy + R * 2.45, vx + w * 1.05, vy + R * 2.3); g.bezierCurveTo(vx + w, vy + R * 1.2, vx + w * 1.2, vy - R * 0.2, vx + R * 0.6, vy - R * 0.85); g.closePath(); }, vx - w, vy - R, 2 * w, R * 3.3, 6, 0.14); }

  if (L.hairStyle === 'long') hairBack(g, L, tx * 1.4, headY, R, turn);   // long hair hangs BEHIND the body
  // arms behind? (drawn after torso so hands read)
  const UA = 42, FA = 40;                                     // upper arm + forearm (a short cartoon arm with an elbow)
  const arm = (sx, a, hand) => {
    const far = sx !== nearS && prof > 0.35, x0 = sx * (TW - 8) * (1 - 0.7 * prof), y0 = shY + 16;
    let hx, hy, ex, ey;
    if (hand) {                                               // reach for a point: 2-bone IK, elbow bends outward
      let dx = hand[0] - x0, dy = hand[1] - y0, d = Math.hypot(dx, dy) || 1; const m = Math.min(d, UA + FA - 1); dx *= m / d; dy *= m / d; d = m;
      hx = x0 + dx; hy = y0 + dy; const k = (UA * UA - FA * FA + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UA * UA - k * k));
      ex = x0 + dx * k / d + sx * Math.abs(dy / d) * h; ey = y0 + dy * k / d - sx * (dx / d) * h * (sx * dx > 0 ? -1 : 1) * 0.6;
    } else {                                                  // swing by angle a (0 = down, π = up); the forearm bends a little toward the body when down, outward when up
      const b = a + (a > 1.4 ? 0.35 : -0.3);
      ex = x0 + sx * Math.sin(a) * UA; ey = y0 + Math.cos(a) * UA; hx = ex + sx * Math.sin(b) * FA; hy = ey + Math.cos(b) * FA;
    }
    const sword = L.sword && sx > 0; // sword: true → a cartoon sword in the right hand, pointing along the arm
    const fn = () => { const col = mix(L.jacket || L.shirt, '#1b1b22', far ? 0.22 * prof : 0);
      g.lineCap = 'round'; g.lineJoin = 'round';
      const path = () => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.lineTo(hx, hy); };
      path(); g.lineWidth = 22 + LW * 2; g.strokeStyle = INK; g.stroke(); path(); g.lineWidth = 22; g.strokeStyle = col; g.stroke();
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,0.16)'; g.stroke();
      if (sword) { const d = Math.hypot(hx - x0, hy - y0) || 1, ux = (hx - x0) / d, uy = (hy - y0) / d;
        shape(g, '#d9dee6', () => { g.moveTo(hx + uy * 9, hy - ux * 9); g.lineTo(hx + ux * 95 + uy * 7, hy + uy * 95 - ux * 7); g.lineTo(hx + ux * 112, hy + uy * 112);
          g.lineTo(hx + ux * 95 - uy * 7, hy + uy * 95 + ux * 7); g.lineTo(hx - uy * 9, hy + ux * 9); g.closePath(); }, 5);
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(hx + ux * 14 + uy * 2, hy + uy * 14 - ux * 2); g.lineTo(hx + ux * 92 + uy * 2, hy + uy * 92 - ux * 2); g.stroke();
        limb(g, hx + ux * 8 - uy * 22, hy + uy * 8 + ux * 22, hx + ux * 8 + uy * 22, hy + uy * 8 - ux * 22, 10, '#b8923a'); }
      const ux = (hx - ex) / FA, uy = (hy - ey) / FA;            // mitten hand + thumb, along the forearm
      shape(g, mix(L.skin, '#1b1b22', far ? 0.18 * prof : 0), () => g.ellipse(hx + ux * 6, hy + uy * 6, 15, 17, Math.atan2(uy, ux) - Math.PI / 2, 0, Math.PI * 2), 6);
    };
    fn.far = far; return fn;
  };
  const caneX = TW + 24 + tx * 0.5, caneTop = hipY - 18;
  const caneHeld = L.cane && !p.sit && !p.handR && Math.abs(p.armR || 0) < 1.2;
  const armL = arm(-1, p.armL, p.handL), armR = arm(1, p.armR, caneHeld ? [caneX - 2, caneTop + 4] : p.handR);
  for (const a of [armL, armR]) if (a.far) a();         // side-on: the far arm swings BEHIND the torso

  // torso
  if (L.build === 'big') {                            // round belly that bulges past the hips
    gloss(g, L.jacket || L.shirt, () => { g.moveTo(-TW * 0.78, shY + 6); g.quadraticCurveTo(0, shY - 14, TW * 0.78, shY + 6);
      g.bezierCurveTo(TW * 1.22, shY + 60, TW * 1.12, hipY + 4, TW * 0.7, hipY + 10); g.lineTo(-TW * 0.7, hipY + 10);
      g.bezierCurveTo(-TW * 1.12, hipY + 4, -TW * 1.22, shY + 60, -TW * 0.78, shY + 6); g.closePath(); }, -TW * 1.2, shY, TW * 2.4, hipY - shY + 12, LW, 0.18);
  } else shape(g, L.jacket || L.shirt, () => roundRect(g, -TW, shY, TW * 2, hipY - shY + 14, 30 * Math.min(1, B)));
  if (L.apron) shape(g, L.apron, () => { roundRect(g, -TW * 0.62 + tx * 0.5, shY + 34, TW * 1.24, hipY - shY + 30, 12); }, 5);
  if (L.scarf) { shape(g, L.scarf, () => roundRect(g, -TW * 0.75 + tx, shY - 14, TW * 1.5, 30, 14), 5);
    shape(g, L.scarf, () => roundRect(g, TW * 0.25 + tx, shY + 4, 24, 64, 8), 5); }
  if (L.jacket) shape(g, L.shirt, () => { g.moveTo(-18 + tx, shY + 3); g.lineTo(18 + tx, shY + 3); g.lineTo(10 + tx, hipY + 6); g.lineTo(-10 + tx, hipY + 6); g.closePath(); }, 4);
  if (L.dress) {                                     // dress: a flared skirt (gloss + folds) that sways a little with the legs
    const sw = ((p.legL || 0) - (p.legR || 0)) * 10, hem = p.sit ? hipY + 30 : hipY + 62;
    const skirt = () => { g.moveTo(-54, hipY - 14); g.lineTo(54, hipY - 14); g.quadraticCurveTo(70, hipY + 20, 84 + sw, hem); g.quadraticCurveTo(0, hem + 16, -84 + sw, hem); g.quadraticCurveTo(-70, hipY + 20, -54, hipY - 14); g.closePath(); };
    gloss(g, L.dress, skirt, -84, hipY - 14, 168, hem - hipY + 30, 6, 0.22);
    g.strokeStyle = mix(L.dress, '#1b1b22', 0.3); g.lineWidth = 3; for (const e of [-1, 0, 1]) { g.beginPath(); g.moveTo(e * 22, hipY + 4); g.lineTo(e * 40 + sw * 0.6, hem + 4); g.stroke(); }
  } else shape(g, L.pants, () => roundRect(g, -TW * 0.92 - 4, hipY - 8, TW * 1.84 + 8, 26, 10), 5);
  for (const a of [armL, armR]) if (!a.far && !(p.armOver && a === (p.armOver === 'R' ? armR : armL))) a();
  if (caneHeld) { const cx0 = caneX, top = caneTop;          // walking cane planted beside the body, held by the right hand
    limb(g, cx0, top, cx0 + 6, -4, 9, L.cane === true ? '#7a4a24' : L.cane);
    g.lineCap = 'round'; g.lineWidth = 9 + LW * 2; g.strokeStyle = INK; g.beginPath(); g.arc(cx0 - 14, top, 14, 0, Math.PI, true); g.stroke();
    g.lineWidth = 9; g.strokeStyle = L.cane === true ? '#7a4a24' : L.cane; g.stroke();
    if (!armR.far) armR(); }

  // head
  const hx = tx * 1.4, hy = headY, face = mix(L.skin, '#8e3fb0', 0.75 * (p.rage || 0));
  const fx = turn * 26; // face features shift toward where they look
  if (L.hairStyle !== 'long') hairBack(g, L, hx, hy, R, turn);
  // ears sit BEHIND the head circle, so they can never float off it: the ear on the side the face turns toward
  // slides in behind the head as the head turns (smoothly, no popping)
  if (L.hairStyle !== 'long' || Math.abs(turn) > 0.25) [-1, 1].forEach((e) => {
    const far = e * turn > 0 ? Math.abs(turn) : 0, ex = hx + e * (R * 0.96 - far * R * 0.55), ey = hy + 6;
    shape(g, face, () => g.ellipse(ex, ey, 13, 18, 0, 0, Math.PI * 2), 5);
    g.strokeStyle = mix(face, '#1b1b22', 0.3); g.lineWidth = 3; g.beginPath(); g.arc(ex + e * 2, ey, 7, e > 0 ? -1.2 : Math.PI - 1.2 + 2.4 - 2.4, e > 0 ? 1.2 : Math.PI + 1.2); g.stroke(); });
  shape(g, face, () => g.arc(hx, hy, R, 0, Math.PI * 2));
  hair(g, L, hx, hy, R, turn);
  if (L.beard) beard(g, L.beard, hx, hy, R, fx);          // locked to the face (mouth sits at fx), so it never slides
  if (L.crown) crown(g, hx, hy - R * 0.78, fx);
  // blush
  g.fillStyle = 'rgba(255,120,120,0.45)'; [-1, 1].forEach((e) => { g.beginPath(); g.ellipse(hx + fx + e * 44, hy + 22, 15, 9, 0, 0, Math.PI * 2); g.fill(); });
  eyes(g, L, hx + fx, hy - 6, p);
  brows(g, L, hx + fx, hy - 44 + (p.browY || 0), p);
  mouth(g, hx + fx * 1.1, hy + 36, p);
  if (L.veil) for (let k = -2; k <= 2; k++) { const fxk = hx + k * 26, fy = hy - R * 0.86 + Math.abs(k) * 7;   // flower band on the veil
    shape(g, k % 2 ? '#ffd0e0' : '#ffffff', () => g.arc(fxk, fy, 11, 0, Math.PI * 2), 4); g.fillStyle = '#f2c230'; g.beginPath(); g.arc(fxk, fy, 4, 0, Math.PI * 2); g.fill(); }
  if (L.mask) { const mx = hx + fx, mc = typeof L.mask === 'string' ? L.mask : '#2b2b33';            // bandit bandana over nose + mouth, locked to the face
    gloss(g, mc, () => { g.moveTo(mx - R * 0.96, hy + 2); g.quadraticCurveTo(mx, hy - 8, mx + R * 0.96, hy + 2);
      g.quadraticCurveTo(mx + R * 0.82, hy + R * 0.62, mx, hy + R * 1.12); g.quadraticCurveTo(mx - R * 0.82, hy + R * 0.62, mx - R * 0.96, hy + 2); g.closePath(); }, mx - R, hy, 2 * R, R * 1.1, 6, 0.25);
    g.strokeStyle = mix(mc, '#1b1b22', 0.35); g.lineWidth = 3; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(mx + e * 40, hy + 14); g.quadraticCurveTo(mx + e * 22, hy + 50, mx, hy + R * 1.05); g.stroke(); }
    if (new THREE.Color(mc).getHSL({}).l > 0.35) { g.fillStyle = mix(mc, '#ffffff', 0.35); } else g.fillStyle = 'rgba(0,0,0,0)'; for (const [dx, dy] of [[-30, 30], [10, 44], [34, 22], [-8, 62]]) { g.beginPath(); g.arc(mx + dx, hy + dy, 5, 0, Math.PI * 2); g.fill(); } }
  if (L.helmet) helmet(g, L, hx, hy, R, fx);
  if (L.freckles) { g.fillStyle = mix(L.skin, '#5a2e14', 0.5); for (const e of [-1, 1]) for (const [dx, dy] of [[34, 18], [48, 12], [42, 28], [56, 24]]) { g.beginPath(); g.arc(hx + fx + e * dx, hy + dy, 3.2, 0, Math.PI * 2); g.fill(); } }
  if (L.mustache && !L.beard) { const mc = L.mustache === true ? L.hair : L.mustache, mx = hx + fx * 1.1, my = hy + 24;   // moustache only, curled ends
    for (const e of [-1, 1]) gloss(g, mc, () => { g.moveTo(mx, my - 6); g.bezierCurveTo(mx + e * 22, my - 14, mx + e * 44, my - 6, mx + e * 50, my - 18);
      g.bezierCurveTo(mx + e * 52, my + 2, mx + e * 30, my + 10, mx, my + 4); g.closePath(); }, mx - 52, my - 18, 104, 28, 5, 0.25); }
  if (L.bow) { const bx = hx + R * 0.55, by = hy - R * 0.82;                    // hair bow
    for (const e of [-1, 1]) shape(g, L.bow, () => { g.moveTo(bx, by); g.quadraticCurveTo(bx + e * 30, by - 30, bx + e * 34, by); g.quadraticCurveTo(bx + e * 30, by + 26, bx, by); }, 5);
    shape(g, mix(L.bow, '#1b1b22', 0.2), () => g.arc(bx, by, 9, 0, Math.PI * 2), 5); }
  if (L.hat) hat(g, L, hx, hy, R, fx);
  if (p.armOver) (p.armOver === 'R' ? armR : armL)();      // a hand ON the face (facepalm) goes over the head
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

// hair shading: base fill, a darker band under the fringe, and a glossy shine streak across the crown
function hairFill(g, c, fn, x, y, R, turn) {
  g.save(); g.beginPath(); fn(); g.fillStyle = c; g.fill(); g.clip();
  g.fillStyle = mix(c, '#1b1b22', 0.28); g.beginPath(); g.ellipse(x + R * 0.35, y + R * 0.15, R * 1.2, R * 0.75, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = c; g.beginPath(); g.ellipse(x - R * 0.15, y - R * 0.55, R * 1.05, R * 0.62, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.arc(x - turn * 8, y + 8, R * 0.84, Math.PI * 1.27, Math.PI * 1.5); g.stroke();
  g.restore(); g.beginPath(); fn(); g.lineWidth = 6; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke();
}
function hairBack(g, L, x, y, R, turn) {
  const c = L.hair, st = L.hairStyle, bx = x - turn * 12;
  if (st === 'long') hairFill(g, c, () => {               // flowing hair behind the head, down past the shoulders, flipped-out ends
    g.moveTo(bx - R * 1.02, y - R * 0.2);
    g.bezierCurveTo(bx - R * 1.12, y + R * 0.5, bx - R * 1.05, y + R * 1.05, bx - R * 1.25, y + R * 1.42);
    g.quadraticCurveTo(bx - R * 0.6, y + R * 1.62, bx, y + R * 1.5);
    g.quadraticCurveTo(bx + R * 0.6, y + R * 1.62, bx + R * 1.25, y + R * 1.42);
    g.bezierCurveTo(bx + R * 1.05, y + R * 1.05, bx + R * 1.12, y + R * 0.5, bx + R * 1.02, y - R * 0.2);
    g.arc(bx, y - 2, R + 10, -0.06 * Math.PI, -0.94 * Math.PI, true); g.closePath(); }, bx, y + R * 0.6, R * 1.1, turn);
  if (st === 'bun') {                                      // top-knot bun with a hair tie
    const ux = x - turn * 20, uy = y - R - 4;
    hairFill(g, c, () => g.arc(ux, uy, 32, 0, Math.PI * 2), ux, uy + 10, 36, turn);
    shape(g, L.tie || '#e2455a', () => g.ellipse(ux, uy + 26, 20, 7, 0, 0, Math.PI * 2), 5);
  }
  if (st === 'bald') [-1, 1].forEach((e) => {              // fluffy side tufts, attached above the ears
    const far = e * turn > 0 ? Math.abs(turn) : 0, tx = x + e * (R * 0.9 - far * R * 0.55);
    shape(g, c, () => { g.arc(tx, y - 18, 16, 0, Math.PI * 2); g.moveTo(tx + e * 8 + 14, y - 2); g.arc(tx + e * 8, y - 2, 14, 0, Math.PI * 2); }, 5); });
}
function hair(g, L, x, y, R, turn) {
  const c = L.hair, st = L.hairStyle, pt = turn * 20;
  if (st === 'bald') { g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - R * 0.3 - turn * 10, y - R * 0.62, 18, 9, -0.5, 0, Math.PI * 2); g.fill(); return; }
  if (st === 'cap') {
    const cc = L.capColor || '#d6453d';
    gloss(g, cc, () => { g.arc(x, y - 30, R + 2, Math.PI * 1.02, Math.PI * 1.98); g.closePath(); }, x - R, y - R - 34, 2 * R, R);
    shape(g, mix(cc, '#ffffff', 0.25), () => g.arc(x, y - R - 33, 9, 0, Math.PI * 2), 5);
    shape(g, mix(cc, '#1b1b22', 0.25), () => g.ellipse(x + (turn >= 0 ? 1 : -1) * 40 + turn * 20, y - 38, 58, 12, 0, 0, Math.PI * 2), 6);   // brim sits above the eyes
    return;
  }
  const r = R + 7, a0 = Math.PI * 1.04, a1 = Math.PI * 1.96;
  const P = (a, rr = r) => [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
  const [lx, ly] = P(a0), [rx, ry] = P(a1);
  let fn;
  if (st === 'spiky') fn = () => {                        // one solid shape: crown spikes + jagged bangs (not separate triangles)
    g.moveTo(lx, ly); const n = 7;
    for (let i = 0; i < n; i++) { const am = a0 + (a1 - a0) * (i + 0.5) / n, ae = a0 + (a1 - a0) * (i + 1) / n, lean = 0.12 + turn * 0.1;
      const [tx, ty] = P(am + lean * (i < n / 2 ? -1 : 1) * 0.3 + turn * 0.08, r + 26 + (i === 3 ? 10 : 0) - Math.abs(i - 3) * 3); g.lineTo(tx, ty); g.lineTo(...P(ae)); }
    const yb = y - R * 0.42; [[0.92, 0.1], [0.62, -0.05], [0.4, 0.14], [0.12, -0.02], [-0.18, 0.15], [-0.45, -0.04], [-0.72, 0.12], [-0.95, 0]]
      .forEach(([fx, dy]) => g.lineTo(x + fx * R + pt * (1 - Math.abs(fx)), yb + dy * R)); g.closePath(); };
  else if (st === 'long') fn = () => {                    // curtain bangs from a centre part + side locks framing the face
    g.moveTo(lx, ly); g.arc(x, y, r, a0, a1);
    g.bezierCurveTo(x + R * 1.08, y - R * 0.1, x + R * 1.02, y + R * 0.4, x + R * 0.98, y + R * 0.62);
    g.quadraticCurveTo(x + R * 0.8, y + R * 0.2, x + R * 0.74, y - R * 0.12);
    g.quadraticCurveTo(x + R * 0.5 + pt * 0.5, y - R * 0.42, x + pt, y - R * 0.66);
    g.quadraticCurveTo(x - R * 0.5 + pt * 0.5, y - R * 0.42, x - R * 0.74, y - R * 0.12);
    g.quadraticCurveTo(x - R * 0.8, y + R * 0.2, x - R * 0.98, y + R * 0.62);
    g.bezierCurveTo(x - R * 1.02, y + R * 0.4, x - R * 1.08, y - R * 0.1, lx, ly); g.closePath(); };
  else if (st === 'bun') fn = () => {                     // pulled back: smooth hairline with a gentle widow's peak
    g.moveTo(lx, ly); g.arc(x, y, r, a0, a1);
    g.quadraticCurveTo(x + R * 0.7, y - R * 0.48, x + pt, y - R * 0.6); g.quadraticCurveTo(x - R * 0.7, y - R * 0.48, lx, ly); g.closePath(); };
  else fn = () => {                                       // short: side-swept fringe with a part
    g.moveTo(lx, ly); g.arc(x, y, r, a0, a1);
    g.bezierCurveTo(x + R * 0.98, y - R * 0.25, x + R * 0.62, y - R * 0.32, x + R * 0.42 + pt, y - R * 0.58);
    g.bezierCurveTo(x + R * 0.05 + pt, y - R * 0.38, x - R * 0.5, y - R * 0.42, x - R * 0.78, y - R * 0.3);
    g.quadraticCurveTo(x - R * 0.95, y - R * 0.22, lx, ly); g.closePath(); };
  hairFill(g, c, fn, x, y, R, turn);
  if (st === 'short' || st === 'bun') { g.strokeStyle = mix(c, '#1b1b22', 0.45); g.lineWidth = 3.5; g.lineCap = 'round';      // a few strand lines
    g.beginPath(); g.moveTo(x + R * 0.42 + pt, y - R * 0.6); g.quadraticCurveTo(x + R * 0.3 + pt * 0.5, y - R * 0.85, x + R * 0.05, y - R * 1.0); g.stroke();
    g.beginPath(); g.moveTo(x - R * 0.2 + pt * 0.5, y - R * 0.5); g.quadraticCurveTo(x - R * 0.35, y - R * 0.8, x - R * 0.55, y - R * 0.85); g.stroke(); }
  if (st === 'long') { g.strokeStyle = mix(c, '#1b1b22', 0.45); g.lineWidth = 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + pt, y - R * 0.66); g.lineTo(x + pt * 0.5, y - R * 1.02); g.stroke(); }
}

function eyes(g, L, x, y, p) {
  const look = (p.turn || 0) * 6 + (p.eyes === 'side' ? 8 : 0);
  for (const e of [-1, 1]) {
    const ex = x + e * 28, ey = y;
    g.lineWidth = 6; g.strokeStyle = INK; g.lineCap = 'round';
    if (p.eyes === 'happy') { g.beginPath(); g.arc(ex, ey + 8, 14, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); continue; }
    if (p.eyes === 'dizzy') { shape(g, '#fff', () => g.ellipse(ex, ey, 18, 21, 0, 0, Math.PI * 2), 5); g.lineWidth = 3.5; g.beginPath();   // spiral eyes
      for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = 1.5 + a * 0.95, aa = a * e + (p.t || 0) * 6 * e; g.lineTo(ex + Math.cos(aa) * r, ey + Math.sin(aa) * r * 1.1); } g.stroke(); continue; }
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

// ---------- accessories (shaded so they read as metal / gold / fluff, not flat cut-outs) ----------
// fill a path, then inside it a soft shadow on the lower right and a glossy streak on the upper left, then ink it
function gloss(g, base, fn, x, y, w, h, lw = LW, shade = 0.3, hl = 0.55) {
  g.save(); g.beginPath(); fn(); g.fillStyle = base; g.fill(); g.clip();
  g.fillStyle = mix(base, '#1b1b22', shade); g.beginPath(); g.ellipse(x + w * 0.95, y + h * 1.05, w * 0.6, h * 0.55, 0, 0, Math.PI * 2); g.fill();
  if (hl) { g.fillStyle = `rgba(255,255,255,${hl})`; g.beginPath(); g.ellipse(x + w * 0.24, y + h * 0.32, Math.max(4, w * 0.06), h * 0.22, 0.4, 0, Math.PI * 2); g.fill(); }
  g.restore(); if (lw) { g.beginPath(); fn(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); }
}
function spark(g, x, y, r) { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, Math.PI * 2); g.fill(); }

function crown(g, hx, by, fx) {
  const gold = '#f7c531', w = 62, bh = 28, tip = [[hx - w, by - bh - 26], [hx, by - bh - 40], [hx + w, by - bh - 26]];
  const path = () => { g.moveTo(hx - w, by); g.lineTo(...tip[0]); g.lineTo(hx - w * 0.5, by - bh); g.lineTo(...tip[1]); g.lineTo(hx + w * 0.5, by - bh); g.lineTo(...tip[2]); g.lineTo(hx + w, by); g.closePath(); };
  gloss(g, gold, path, hx - w, by - bh - 40, 2 * w, bh + 40, 6, 0.35);
  g.lineWidth = 5; g.strokeStyle = INK; g.beginPath(); g.moveTo(hx - w, by - bh + 2); g.lineTo(hx + w, by - bh + 2); g.stroke();   // band edge
  tip.forEach(([x, y]) => { shape(g, gold, () => g.arc(x, y, 9, 0, Math.PI * 2), 5); spark(g, x, y, 8); });
  const gx = hx, gy = by - bh * 0.48;
  shape(g, '#e2304d', () => g.ellipse(gx, gy, 10, 12, 0, 0, Math.PI * 2), 4); spark(g, gx, gy, 10);
  [-1, 1].forEach((e) => { shape(g, '#3d8bff', () => g.arc(gx + e * 36, gy, 7, 0, Math.PI * 2), 4); spark(g, gx + e * 36, gy, 7); });
}

function beard(g, c, hx, hy, R, fx) {     // full jaw beard that follows the head outline: sideburns → round chin, skin around the mouth, curled moustache
  const bx = hx + fx * 0.8, o = R * 1.02, top = hy - 10, dark = mix(c, '#1b1b22', 0.35);
  const outer = () => { g.moveTo(hx - o, top);
    g.bezierCurveTo(hx - o * 1.02, hy + R * 0.75, bx - R * 0.62, hy + R * 1.32, bx, hy + R * 1.36);
    g.bezierCurveTo(bx + R * 0.62, hy + R * 1.32, hx + o * 1.02, hy + R * 0.75, hx + o, top);
    g.lineTo(hx + R * 0.8, top); g.quadraticCurveTo(hx + R * 0.74, hy + 26, bx + 34, hy + 32);      // inner edge: cheek → around the mouth
    g.bezierCurveTo(bx + 30, hy + 62, bx - 30, hy + 62, bx - 34, hy + 32);
    g.quadraticCurveTo(hx - R * 0.74, hy + 26, hx - R * 0.8, top); g.closePath(); };
  gloss(g, c, outer, hx - o, top, 2 * o, R * 1.5, 6, 0.22, 0.25);
  g.strokeStyle = dark; g.lineWidth = 3.5; g.lineCap = 'round';                                     // a few hair strands
  for (const [dx, y0, y1] of [[-0.62, 0.55, 0.95], [-0.3, 0.95, 1.2], [0.3, 0.95, 1.2], [0.62, 0.55, 0.95], [0, 1.0, 1.25]]) {
    g.beginPath(); g.moveTo(bx + dx * R, hy + y0 * R); g.quadraticCurveTo(bx + dx * R * 0.9 - 4, hy + (y0 + y1) / 2 * R, bx + dx * R * 0.8, hy + y1 * R); g.stroke(); }
  [-1, 1].forEach((e) => shape(g, c, () => { g.moveTo(bx + e * 2, hy + 20);                         // moustache: two lobes curling out
    g.bezierCurveTo(bx + e * 20, hy + 10, bx + e * 40, hy + 14, bx + e * 46, hy + 28);
    g.quadraticCurveTo(bx + e * 50, hy + 34, bx + e * 54, hy + 26);
    g.bezierCurveTo(bx + e * 50, hy + 42, bx + e * 24, hy + 34, bx + e * 2, hy + 30); g.closePath(); }, 5));
}

// knight helmet: helmet: steel colour, visor: 'down' (full faceplate) | 'up' (open face, nose guard), plume: colour
function hat(g, L, hx, hy, R, fx) {            // hat: top | cowboy | beanie | chef | hard | bowler (hatColor)
  const c = L.hatColor || { top: '#24242c', cowboy: '#9a6a3a', beanie: '#d8453d', chef: '#ffffff', hard: '#f2c230', bowler: '#2e2a26' }[L.hat] || '#333';
  const x = hx + fx * 0.25, top = hy - R * 0.72;
  if (L.hat === 'top') { gloss(g, c, () => roundRect(g, x - R * 0.58, top - R * 1.05, R * 1.16, R * 1.1, 10), x - R * 0.6, top - R * 1.05, R * 1.2, R * 1.1, 6, 0.3);
    shape(g, '#b8322c', () => g.rect(x - R * 0.58, top - R * 0.2, R * 1.16, R * 0.16), 4);
    shape(g, c, () => g.ellipse(x, top + 6, R * 0.98, R * 0.16, 0, 0, Math.PI * 2), 6); }
  else if (L.hat === 'cowboy') { shape(g, c, () => { g.moveTo(x - R * 1.25, top + 2); g.quadraticCurveTo(x, top + R * 0.38, x + R * 1.25, top + 2); g.quadraticCurveTo(x + R * 1.1, top + R * 0.22, x, top + R * 0.25); g.quadraticCurveTo(x - R * 1.1, top + R * 0.22, x - R * 1.25, top + 2); }, 6);
    gloss(g, c, () => { g.moveTo(x - R * 0.62, top + 6); g.bezierCurveTo(x - R * 0.7, top - R * 0.9, x - R * 0.2, top - R * 0.7, x, top - R * 0.55); g.bezierCurveTo(x + R * 0.2, top - R * 0.7, x + R * 0.7, top - R * 0.9, x + R * 0.62, top + 6); g.closePath(); }, x - R * 0.7, top - R * 0.9, R * 1.4, R, 6, 0.28);
    shape(g, '#3a2414', () => g.rect(x - R * 0.62, top - R * 0.12, R * 1.24, R * 0.14), 4); }
  else if (L.hat === 'beanie') { gloss(g, c, () => { g.moveTo(x - R * 0.98, top + R * 0.3); g.bezierCurveTo(x - R * 1.0, top - R * 0.75, x + R * 1.0, top - R * 0.75, x + R * 0.98, top + R * 0.3); g.closePath(); }, x - R, top - R * 0.6, R * 2, R * 0.9, 6, 0.25);
    shape(g, mix(c, '#ffffff', 0.25), () => roundRect(g, x - R * 1.0, top + R * 0.12, R * 2.0, R * 0.3, 12), 5);
    shape(g, mix(c, '#ffffff', 0.5), () => g.arc(x, top - R * 0.6, R * 0.2, 0, Math.PI * 2), 5); }
  else if (L.hat === 'chef') { gloss(g, c, () => { g.moveTo(x - R * 0.6, top + R * 0.15); g.lineTo(x - R * 0.62, top - R * 0.5); g.arc(x - R * 0.4, top - R * 0.85, R * 0.4, Math.PI * 0.8, Math.PI * 1.8);
      g.arc(x + R * 0.05, top - R * 1.05, R * 0.42, Math.PI * 1.1, Math.PI * 1.95); g.arc(x + R * 0.45, top - R * 0.8, R * 0.38, Math.PI * 1.3, Math.PI * 0.25); g.lineTo(x + R * 0.6, top + R * 0.15); g.closePath(); }, x - R, top - R * 1.5, R * 2, R * 1.6, 6, 0.15);
    shape(g, c, () => roundRect(g, x - R * 0.64, top - R * 0.06, R * 1.28, R * 0.28, 8), 5); }
  else if (L.hat === 'hard') { gloss(g, c, () => { g.moveTo(x - R * 0.92, top + R * 0.22); g.bezierCurveTo(x - R * 0.95, top - R * 0.8, x + R * 0.95, top - R * 0.8, x + R * 0.92, top + R * 0.22); g.closePath(); }, x - R, top - R * 0.6, R * 2, R * 0.85, 6, 0.3);
    shape(g, c, () => roundRect(g, x - R * 1.12, top + R * 0.12, R * 2.24, R * 0.18, 8), 5);
    shape(g, mix(c, '#1b1b22', 0.12), () => roundRect(g, x - R * 0.12, top - R * 0.55, R * 0.24, R * 0.7, 6), 4); }
  else if (L.hat === 'bowler') { shape(g, c, () => g.ellipse(x, top + 8, R * 0.95, R * 0.17, 0, 0, Math.PI * 2), 6);
    gloss(g, c, () => { g.moveTo(x - R * 0.62, top + 8); g.bezierCurveTo(x - R * 0.66, top - R * 0.85, x + R * 0.66, top - R * 0.85, x + R * 0.62, top + 8); g.closePath(); }, x - R * 0.7, top - R * 0.7, R * 1.4, R * 0.8, 6, 0.3); }
}
function helmet(g, L, hx, hy, R, fx) {
  hx += fx * 0.5; fx *= 0.5;                                        // the helmet turns with the head (half the face shift), so it never slides off
  const vx = hx + fx * 0.4;                                          // the visor moves as ONE piece with the face
  const steel = typeof L.helmet === 'string' ? L.helmet : '#aab3be', dark = mix(steel, '#1b1b22', 0.32), W = R * 1.16, rim = hy - R * 0.42;
  if (L.plume) for (let k = 2; k >= 0; k--) {                         // three swept-back feathers
    const col = mix(L.plume, k === 1 ? '#ffffff' : '#1b1b22', 0.18 * (k !== 0)), ox = k * 10, oy = k * 12;
    shape(g, col, () => { g.moveTo(hx - 6, hy - R * 1.08); g.bezierCurveTo(hx + 20 + ox, hy - R * 1.9 + oy, hx + 80 + ox, hy - R * 1.6 + oy, hx + 92 + ox, hy - R * 0.9 + oy);
      g.bezierCurveTo(hx + 62 + ox, hy - R * 1.3 + oy, hx + 30, hy - R * 1.2, hx + 12, hy - R * 0.98); g.closePath(); }, 5);
  }
  // dome + cheek guards as one piece
  const dome = () => { g.moveTo(hx - W, hy + R * 0.5); g.lineTo(hx - W, rim); g.bezierCurveTo(hx - W, hy - R * 1.6, hx + W, hy - R * 1.6, hx + W, rim);
    g.lineTo(hx + W, hy + R * 0.5); g.quadraticCurveTo(hx + W - 12, hy + R * 0.62, hx + W - 24, hy + R * 0.45); g.lineTo(hx + W - 24, rim + 18);
    g.lineTo(hx - W + 24, rim + 18); g.lineTo(hx - W + 24, hy + R * 0.45); g.quadraticCurveTo(hx - W + 12, hy + R * 0.62, hx - W, hy + R * 0.5); g.closePath(); };
  gloss(g, steel, dome, hx - W, hy - R * 1.25, 2 * W, R * 1.8, 6, 0.28);
  g.strokeStyle = dark; g.lineWidth = 4; g.beginPath(); g.moveTo(hx, hy - R * 1.2); g.quadraticCurveTo(hx + 2, hy - R * 0.9, hx, rim); g.stroke();   // centre ridge
  if (L.visor === 'down') {
    const fp = () => roundRect(g, vx - R * 0.86, rim + 6, R * 1.72, hy + R * 0.66 - rim - 6, 32);
    gloss(g, steel, fp, vx - R * 0.86, rim + 6, R * 1.72, R * 1.0, 6, 0.25);
    shape(g, '#23232b', () => roundRect(g, vx - R * 0.66, hy - 16, R * 1.32, 16, 8), 5);       // eye slit
    g.strokeStyle = dark; g.lineWidth = 4; g.beginPath(); g.moveTo(vx, hy + 6); g.lineTo(vx, hy + R * 0.6); g.stroke();  // snout ridge
    g.fillStyle = INK; for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(vx + 16 + k * 14, hy + 26 + r * 14, 3.5, 0, Math.PI * 2); g.fill(); }
  } else {
    shape(g, steel, () => roundRect(g, hx + fx * 2 - 7, rim + 10, 14, 50, 6), 5);                   // nose guard
  }
  // brow band with rivets
  gloss(g, dark, () => roundRect(g, hx - W - 3, rim - 6, 2 * W + 6, 22, 9), hx - W, rim - 6, 2 * W, 22, 6, 0.2);
  for (let k = -3; k <= 3; k++) { g.fillStyle = mix(steel, '#ffffff', 0.5); g.beginPath(); g.arc(hx + k * W * 0.28, rim + 5, 4, 0, Math.PI * 2); g.fill(); }
}
