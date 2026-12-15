// Turns narration (+ ElevenLabs character alignment, if any) into word and scene timings.
import fs from 'node:fs';
import path from 'node:path';

export const fullText = (story) => story.scenes.map((s) => s.line.trim()).join(' ');

export function buildTiming(dir, story, { silent = false } = {}) {
  const text = fullText(story);
  let words;
  const alignPath = path.join(dir, 'alignment.json');
  if (!silent && fs.existsSync(alignPath)) {
    const al = JSON.parse(fs.readFileSync(alignPath, 'utf8'));
    words = wordsFromAlignment(al);
  } else {
    // estimate: ~2.6 words/sec, small pause after punctuation
    words = []; let t = 0.3;
    for (const w of text.split(/\s+/).filter(Boolean)) {
      const d = 0.16 + w.length * 0.045;
      words.push({ word: w, start: t, end: t + d });
      t += d + (/[.!?]$/.test(w) ? 0.35 : /[,;:]$/.test(w) ? 0.15 : 0.04);
    }
  }
  // map scenes to word ranges
  const scenes = []; let wi = 0;
  for (const sc of story.scenes) {
    const n = sc.line.trim().split(/\s+/).filter(Boolean).length;
    const first = words[Math.min(wi, words.length - 1)];
    scenes.push({ start: wi === 0 ? 0 : first.start - 0.1, wordCount: n });
    wi += n;
  }
  const end = words[words.length - 1].end + 0.5;
  scenes.forEach((s, i) => (s.end = scenes[i + 1]?.start ?? end));
  // punch words: scene "punch": ["word", ...] → zoom punch + boom at the moment that word is said
  let w0 = 0;
  story.scenes.forEach((sc, i) => {
    const n = scenes[i].wordCount, norm = (x) => x.toLowerCase().replace(/[^a-z0-9']/g, '');
    const want = [].concat(sc.punch || []).map(norm);
    scenes[i].punches = words.slice(w0, w0 + n).filter((w) => want.includes(norm(w.word))).map((w) => w.start);
    w0 += n;
  });
  return { words, scenes, end };
}

// Sound-effect cues for the brainrot mix: scene fx 'boom' | 'whoosh' | 'ding' | 'flash' (→ hit) + punch words (→ boom).
export function sfxCues(story, timing) {
  const cues = [];
  story.scenes.forEach((sc, i) => {
    const t = timing.scenes[i].start, fx = [].concat(sc.fx || []);
    if (fx.includes('boom')) cues.push({ t, kind: 'boom' });
    if (fx.includes('whoosh')) cues.push({ t: Math.max(0, t - 0.15), kind: 'whoosh' });
    if (fx.includes('ding')) cues.push({ t, kind: 'ding' });
    if (fx.includes('flash') && !fx.includes('boom')) cues.push({ t, kind: 'hit' });
    for (const pt of timing.scenes[i].punches || []) cues.push({ t: pt, kind: 'boom' });
    for (const c of [].concat(sc.sfx || [])) if (c && c !== true) cues.push({ t: t + (c.at || 0), kind: c.kind || c, dur: c.dur });
  });
  if (story.autosfx !== false) cues.push(...autoSfx(story, timing));
  return cues;
}

// Automatic foley + ambience from what is on screen (library: config/sfx.json → sfx/*.mp3).
//   footsteps for walkers/runners, bonk+thud for knocked, boing for jumps, laugh/cheer/gasp/yelp/grumble reactions,
//   engines/hooves/train for story vehicles that move (props with bg:true are background traffic: skipped),
//   animals, a pop under meme stickers, a swish on whip pans, and one ambience bed per set/time (merged across scenes).
//   A scene can turn it off with "sfx": false; the story with "autosfx": false.
const VEH = { tractor: 'tractor', car: 'car_pass', truck: 'truck_pass', firewagon: 'hooves', train: 'train', carriage: 'hooves', ship: null };
function ambFor(sc) {
  const props = sc.props || [], time = sc.time || (sc.set === 'room' ? 'indoor' : 'day');
  if (props.some((p) => p.type === 'bigfire' || (p.type === 'apartment' && p.variant === 1) || (p.type === 'smoke' && p.variant === 1))) return 'amb_fire';
  if (time === 'rain' || time === 'storm') return 'amb_rain';
  if (time === 'indoor' || sc.set === 'room') return 'amb_room';
  if (sc.set === 'beach' || props.some((p) => p.type === 'ship' || p.type === 'hull')) return 'amb_sea';
  if (time === 'snow' || sc.set === 'mountains') return 'amb_wind';
  if (['city', 'night_city', 'kitcity', 'school'].includes(sc.set)) return time === 'night' || sc.set === 'night_city' ? 'amb_night' : 'amb_city';
  return 'amb_nature';
}
export function autoSfx(story, timing) {
  const cues = []; let amb = null, seen = new Set();
  story.scenes.forEach((sc, i) => {
    const S = timing.scenes[i], t0 = S.start, len = S.end - S.start, at = (f) => t0 + len * f;
    const a = ambFor(sc);
    if (amb && amb.kind === a) amb.dur = S.end - amb.t; else { amb = { t: t0, kind: a, dur: len, bed: true }; cues.push(amb); }
    if (sc.sfx === false) return;
    if ((sc.time === 'storm') && i > 0 && story.scenes[i - 1].time !== 'storm') cues.push({ t: t0, kind: 'thunder' });
    const acts = sc.actors || [], once = new Set(), add = (c) => { if (!once.has(c.kind)) { once.add(c.kind); cues.push(c); } };
    for (const ac of acts) {
      const f = ac.from ?? 0, u = ac.until ?? 1, moving = ac.to && Math.hypot(ac.to[0] - ac.pos[0], ac.to[1] - ac.pos[1]) > 0.5;
      if (moving && ac.action === 'walk') add({ t: at(f), kind: 'step_walk', dur: len * (u - f) });
      if (moving && (ac.action === 'run' || ac.action === 'panic')) add({ t: at(f), kind: 'step_run', dur: len * (u - f) });
      if (ac.action === 'panic') add({ t: at(f) + 0.1, kind: 'yelp' });
      if (ac.action === 'knocked') { add({ t: at(f), kind: 'cartoon_bonk' }); add({ t: at(f + (u - f) * 0.78), kind: 'body_thud' }); }
      if (ac.action === 'fall' || ac.action === 'stumble') add({ t: at(f + (u - f) * 0.45), kind: 'body_thud' });
      if (ac.action === 'jump') add({ t: at(f), kind: 'boing' });
      if (ac.action === 'laugh') add({ t: t0 + 0.1, kind: 'laugh' });
      if (ac.action === 'cheer') add({ t: t0 + 0.1, kind: 'cheer' });
      if (ac.action === 'angry') add({ t: t0 + 0.15, kind: 'grumble' });
    }
    if (acts.filter((x) => x.action === 'shock' || x.action === 'scared').length >= 2) add({ t: t0 + 0.1, kind: 'gasp' });
    for (const p of sc.props || []) {
      if (p.bg || !p.to) continue;
      const moved = Math.hypot(p.to[0] - p.pos[0], p.to[1] - p.pos[1]) > 2;
      if (!moved) continue;
      const m = p.model || '', type = p.type === 'kit' ? (/tractor/.test(m) ? 'tractor' : /truck|digger|garbage/.test(m) ? 'truck' : /car|vehicle|taxi|police|van|sedan|suv|ambulance|hatchback/.test(m) ? 'car' : /cargo_ship/.test(m) ? 'ship' : null) : p.type;
      const k = VEH[type];
      if (k) add({ t: at(p.from ?? 0), kind: k, dur: Math.min(len, 3) });
      if (/police_car|ambulance|firetruck/.test(m)) add({ t: at(p.from ?? 0), kind: 'siren', dur: Math.min(len, 3) });
      if (type === 'firewagon') add({ t: at(p.from ?? 0), kind: 'fire_bell', dur: Math.min(len, 2) });
    }
    for (const p of sc.props || []) {
      const an = { dog: 'dog_bark', sheep: 'sheep', horse: 'horse_neigh', bell: 'bell_ring' }[p.type];
      if (an && !seen.has(p.type)) { seen.add(p.type); add({ t: t0 + 0.2, kind: an }); }
    }
    if (sc.text) add({ t: t0 + 0.02, kind: 'pop' });
    const cams = [].concat(sc.camera || []), w = cams.map((c) => c.dur ?? 1), sum = w.reduce((x, y) => x + y, 0) || 1;
    let acc = 0;
    cams.forEach((c, k) => { if (c.move === 'whip') add({ t: t0 + len * acc / sum, kind: 'swish' }); acc += w[k]; });
  });
  // the same one-shot reaction/vehicle sound never repeats within 4s (beds and footsteps excepted)
  const last = {};
  return cues.filter((c) => { if (c.bed || /^step_/.test(c.kind)) return true; const ok = !(c.kind in last) || c.t - last[c.kind] >= 4; if (ok) last[c.kind] = c.t; return ok; });
}

function wordsFromAlignment(al) {
  const chars = al.characters, st = al.character_start_times_seconds, en = al.character_end_times_seconds;
  const words = []; let cur = null;
  chars.forEach((c, i) => {
    if (/\s/.test(c)) { if (cur) { words.push(cur); cur = null; } return; }
    if (!cur) cur = { word: '', start: st[i], end: en[i] };
    cur.word += c; cur.end = en[i];
  });
  if (cur) words.push(cur);
  return words;
}
