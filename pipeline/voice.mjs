// Step 4: ElevenLabs voiceover with word timings. The agent picks the voices.
// Usage:
//   node pipeline/voice.mjs videos/<slug>     make voice.mp3 + alignment.json
//   node pipeline/voice.mjs --list            refresh + print the voices on the account (config/voices.json)
//
// story.json:  "narrator": "<voice name or id>"            (voice for every line)
//              scenes[i].voice: "<voice name or id>"        (optional: that line in another voice, e.g. a character speaking)
// Names are matched against config/voices.json + config/library_voices.json (case-insensitive, partial match ok).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { loadEnv, proxyFetch } from './util.mjs';
import { FormData } from 'undici';

const API = 'https://api.elevenlabs.io/v1';

async function listVoices(key) {
  const res = await proxyFetch(`${API}/voices`, { headers: { 'xi-api-key': key } });
  if (!res.ok) throw new Error(`ElevenLabs voices ${res.status}: ${await res.text()}`);
  const { voices } = await res.json();
  const slim = voices.map((v) => ({ id: v.voice_id, name: v.name, category: v.category, labels: v.labels || {}, description: v.description || '' }));
  fs.writeFileSync('config/voices.json', JSON.stringify(slim, null, 2));
  return slim;
}

function resolve(spec, voices) {
  if (!spec) return null;
  const s = String(spec).toLowerCase();
  return voices.find((v) => v.id === spec) || voices.find((v) => v.name.toLowerCase() === s) || voices.find((v) => v.name.toLowerCase().includes(s)) || null;
}

// Default narrator if the story doesn't name one: a voice labelled for narration/stories.
function defaultNarrator(voices) {
  const score = (v) => { const l = JSON.stringify(v.labels).toLowerCase() + ' ' + v.description.toLowerCase();
    return (/narrat|story|audiobook/.test(l) ? 3 : 0) + (/calm|warm|deep|soft/.test(l) ? 1 : 0); };
  return voices.slice().sort((a, b) => score(b) - score(a))[0];
}

const duration = (f) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

export async function makeVoice(dir) {
  loadEnv();
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('ELEVENLABS_API_KEY is not set (see README).');
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync('config/channel.json', 'utf8'));
  const voices = (fs.existsSync('config/voices.json') ? JSON.parse(fs.readFileSync('config/voices.json', 'utf8')) : await listVoices(key))
    // Voice Library voices used by id (not added to the account); --list never overwrites this file
    .concat(fs.existsSync('config/library_voices.json') ? JSON.parse(fs.readFileSync('config/library_voices.json', 'utf8')) : []);

  const narrator = resolve(story.narrator || process.env.ELEVENLABS_VOICE_ID || cfg.voice.voice_id, voices) || defaultNarrator(voices);
  if (!narrator) throw new Error('No voices on this ElevenLabs account.');

  // group consecutive lines that use the same voice into one request (sounds more natural)
  const groups = [];
  for (const sc of story.scenes) {
    const v = resolve(sc.voice, voices) || narrator;
    if (sc.voice && !resolve(sc.voice, voices)) console.warn(`voice: "${sc.voice}" not found, using narrator ${narrator.name}`);
    const last = groups[groups.length - 1];
    if (last && last.voice.id === v.id) last.text += ' ' + sc.line.trim(); else groups.push({ voice: v, text: sc.line.trim() });
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-'));
  const files = [], al = { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] };
  let offset = 0;
  for (const [i, g] of groups.entries()) {
    const res = await proxyFetch(`${API}/text-to-speech/${g.voice.id}/with-timestamps`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: g.text, model_id: story.voice_model || cfg.voice.model_id || 'eleven_multilingual_v2', voice_settings: { ...cfg.voice.settings, ...(story.voice_settings || {}), ...(story.voice_speed ? { speed: story.voice_speed } : {}) } }),
    });
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const f = path.join(tmp, `${i}.mp3`);
    fs.writeFileSync(f, Buffer.from(data.audio_base64, 'base64'));
    files.push(f);
    if (i > 0) { al.characters.push(' '); al.character_start_times_seconds.push(offset); al.character_end_times_seconds.push(offset); }
    al.characters.push(...data.alignment.characters);
    al.character_start_times_seconds.push(...data.alignment.character_start_times_seconds.map((t) => t + offset));
    al.character_end_times_seconds.push(...data.alignment.character_end_times_seconds.map((t) => t + offset));
    offset += duration(f);
    console.log(`voice: part ${i + 1}/${groups.length} — ${g.voice.name}`);
  }
  const list = path.join(tmp, 'list.txt');
  fs.writeFileSync(list, files.map((f) => `file '${f}'`).join('\n'));
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c:a', 'libmp3lame', '-b:a', '192k', path.join(dir, 'voice.mp3')]);
  // tempo: speed the finished voice up without changing pitch (ElevenLabs caps speed at 1.2), and scale the word timings to match
  const tempo = story.tempo ?? cfg.voice.tempo ?? 1;
  if (tempo !== 1) {
    const vf = path.join(dir, 'voice.mp3'), fast = path.join(tmp, 'fast.mp3');
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', vf, '-filter:a', `atempo=${tempo}`, '-c:a', 'libmp3lame', '-b:a', '192k', fast]);
    fs.copyFileSync(fast, vf);
    al.character_start_times_seconds = al.character_start_times_seconds.map((t) => t / tempo);
    al.character_end_times_seconds = al.character_end_times_seconds.map((t) => t / tempo);
  }
  // tighten: cut dead air between words down to max_gap seconds (Ricks Clips talks non-stop: 1 pause in 58s; ours had 24 = ~13s of silence)
  // eleven_v3 returns smeared timings (silences spread over the letters): measure real ones from the finished audio
  const model = story.voice_model || cfg.voice.model_id || '';
  if (story.realign ?? cfg.voice.realign ?? /v3/.test(model)) {
    const text = groups.map((g) => g.text).join(' ');
    const form = new FormData();
    form.append('file', new Blob([fs.readFileSync(path.join(dir, 'voice.mp3'))], { type: 'audio/mpeg' }), 'voice.mp3');
    form.append('text', text);
    const res = await proxyFetch(`${API}/forced-alignment`, { method: 'POST', headers: { 'xi-api-key': key }, body: form });
    if (!res.ok) console.warn(`voice: forced alignment failed (${res.status}), keeping TTS timings`);
    else {
      const fa = await res.json();
      al.characters = fa.characters.map((c) => c.text);
      al.character_start_times_seconds = fa.characters.map((c) => c.start);
      al.character_end_times_seconds = fa.characters.map((c) => c.end);
      console.log(`voice: re-aligned ${fa.characters.length} chars from the audio (loss ${fa.loss?.toFixed(2)})`);
    }
  }
  const maxGap = story.max_gap ?? cfg.voice.max_gap ?? 0.18;
  if (maxGap > 0) tighten(path.join(dir, 'voice.mp3'), al, maxGap, tmp);
  fs.writeFileSync(path.join(dir, 'alignment.json'), JSON.stringify(al));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`voice: saved voice.mp3 + alignment.json (narrator: ${narrator.name}, ${new Set(groups.map((g) => g.voice.name)).size} voice(s))`);
}

function tighten(vf, al, maxGap, tmp) {
  const S = al.character_start_times_seconds, E = al.character_end_times_seconds, C = al.characters;
  // spoken spans = runs of non-space characters; gaps between them longer than maxGap get shortened
  const cuts = []; let lastEnd = null;
  for (let i = 0; i < C.length; i++) {
    if (!/[\p{L}\p{N}]/u.test(C[i])) continue;   // only letters/digits count as speech (punctuation timings span the pause)
    if (lastEnd != null && S[i] - lastEnd > maxGap) cuts.push([lastEnd + maxGap / 2, S[i] - maxGap / 2]);
    lastEnd = Math.max(lastEnd ?? 0, E[i]);
  }
  if (!cuts.length) return;
  const total = duration(vf), keep = []; let pos = 0;
  for (const [a, b] of cuts) { if (a > pos) keep.push([pos, a]); pos = b; }
  keep.push([pos, total]);
  const parts = keep.map(([a, b], i) => `[0:a]atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, b - a - 0.01).toFixed(3)}:d=0.01[p${i}]`);
  const fc = parts.join(';') + ';' + keep.map((_, i) => `[p${i}]`).join('') + `concat=n=${keep.length}:v=0:a=1[o]`;
  const out = path.join(tmp, 'tight.mp3'), script = path.join(tmp, 'fc.txt');
  fs.writeFileSync(script, fc);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', vf, '-filter_complex_script', script, '-map', '[o]', '-c:a', 'libmp3lame', '-b:a', '192k', out]);
  fs.copyFileSync(out, vf);
  const shift = (t) => { let s = 0; for (const [a, b] of cuts) { if (t >= b) s += b - a; else if (t > a) s += t - a; } return t - s; };
  al.character_start_times_seconds = S.map(shift); al.character_end_times_seconds = E.map(shift);
  const removed = cuts.reduce((s, [a, b]) => s + b - a, 0);
  console.log(`voice: tightened ${cuts.length} pauses, cut ${removed.toFixed(1)}s of dead air`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv[2];
  (async () => {
    if (arg === '--list') {
      loadEnv();
      if (!process.env.ELEVENLABS_API_KEY) throw new Error('ELEVENLABS_API_KEY is not set.');
      for (const v of await listVoices(process.env.ELEVENLABS_API_KEY))
        console.log(`${v.name} — ${Object.values(v.labels).join(', ')}${v.description ? ' — ' + v.description.slice(0, 80) : ''}`);
    } else await makeVoice(arg);
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
