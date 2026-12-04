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
    for (const c of [].concat(sc.sfx || [])) cues.push({ t: t + (c.at || 0), kind: c.kind || c });
  });
  return cues;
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
