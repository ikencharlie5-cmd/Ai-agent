// Steps 3+4: build the low-poly scenes and render the final 1080x1920 MP4.
// Usage: node pipeline/render.mjs videos/<slug> [--silent] [--preview] [--stills] [--remix]
//   --remix    keep final.mp4's frames, rebuild its audio (voice + sound effects)
//   --silent   no voice needed (estimated timings, no audio) — for testing
//   --preview  540x960, 15fps, fast
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { buildTiming, sfxCues } from './timing.mjs';

const CHROME_PATHS = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

function serve(root) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary' };
  const srv = http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((r) => srv.listen(0, () => r(srv)));
}

export async function render(dir, { silent = false, preview = false } = {}) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const voice = path.join(dir, 'voice.mp3');
  const hasVoice = !silent && fs.existsSync(voice);
  if (!silent && !hasVoice) throw new Error('No voice.mp3 — run voice step first, or use --silent');
  const timing = buildTiming(dir, story, { silent: !hasVoice });
  const fps = preview ? 15 : 30;
  const frames = Math.ceil(timing.end * fps);

  const srv = await serve(process.cwd());
  const exe = process.env.CHROME_PATH || CHROME_PATHS.find((p) => fs.existsSync(p));
  const browser = await puppeteer.launch({
    headless: true,
    executablePath: exe,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://localhost:${srv.address().port}/pipeline/scene/index.html`);
  await page.waitForFunction('window.ready === true', { timeout: 30000 });
  await page.evaluate((s, t) => window.setup(s, t), withLook(story), timing);

  // optional background music: music/*.mp3 (or story.music)
  const musicDir = 'music';
  const tracks = fs.existsSync(musicDir) ? fs.readdirSync(musicDir).filter((f) => /\.(mp3|wav|m4a)$/i.test(f)) : [];
  // Charlie (2026-12-08): the generated synth beats sound "so AI" -> no music unless a story names a track (and not 'none'),
  // or channel.json sets music: true to pick one automatically.
  const autoMusic = JSON.parse(fs.readFileSync('config/channel.json', 'utf8')).music === true;
  const music = story.music && story.music !== 'none' && !/^beat_/.test(story.music) ? path.join(musicDir, story.music)
    : autoMusic && tracks.length ? path.join(musicDir, tracks[story.slug.length % tracks.length]) : null;

  // brainrot sound effects, synthesized with ffmpeg (no downloaded samples needed)
  const cues = hasVoice ? sfxCues(story, timing) : [];
  const sfxFile = cues.length ? makeSfxTrack(cues, timing.end) : null;

  const outFile = path.join(dir, preview ? 'preview.mp4' : 'final.mp4');
  const args = ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'];
  const ins = [];
  if (hasVoice) { args.push('-i', voice); ins.push('voice'); }
  if (sfxFile) { args.push('-i', sfxFile); ins.push('sfx'); }
  if (music) { args.push('-stream_loop', '-1', '-i', music); ins.push('music'); }
  const scale = preview ? ['-vf', 'scale=540:960'] : [];
  let audioMap = [];
  if (ins.length) {
    const vol = { voice: 1, sfx: 0.7, music: hasVoice ? 0.14 : 0.25 };
    const parts = ins.map((k, j) => `[${j + 1}:a]volume=${vol[k]}[a${j}]`);
    const mix = ins.length > 1 ? `${ins.map((_, j) => `[a${j}]`).join('')}amix=inputs=${ins.length}:duration=first:normalize=0,alimiter=limit=0.95[a]` : '[a0]anull[a]';
    args.push('-filter_complex', [...parts, mix].join(';'));
    audioMap = ['-map', '0:v', '-map', '[a]'];
  }
  args.push(...audioMap, ...scale, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-t', String(timing.end), '-movflags', '+faststart', outFile);

  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = ''; ff.stderr.on('data', (d) => (ffErr = (ffErr + d).slice(-3000)));
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg failed:\n' + ffErr)))));

  const t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    const url = await page.evaluate((t) => window.renderAt(t), f / fps);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % (fps * 5) === 0) console.log(`render: ${Math.round((f / frames) * 100)}% (${f}/${frames})`);
  }
  ff.stdin.end();
  await done;
  await browser.close(); srv.close();
  console.log(`render: done → ${outFile} (${timing.end.toFixed(1)}s video, took ${Math.round((Date.now() - t0) / 1000)}s)`);
  return outFile;
}

// Open the scene page in headless Chrome (used by stills and QA).
// Default look comes from config/channel.json → look ('toon' or 'ps1'); a story can override with "look".
const withLook = (story) => ({ look: JSON.parse(fs.readFileSync('config/channel.json', 'utf8')).look || 'ps1', ...story });
export async function openScene(story, timing) {
  story = withLook(story);
  const srv = await serve(process.cwd());
  const exe = process.env.CHROME_PATH || CHROME_PATHS.find((p) => fs.existsSync(p));
  const browser = await puppeteer.launch({ headless: true, executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://localhost:${srv.address().port}/pipeline/scene/index.html`);
  await page.waitForFunction('window.ready === true');
  await page.evaluate((s, t) => window.setup(s, t), withLook(story), timing);
  return { page, close: async () => { await browser.close(); srv.close(); } };
}

// One WAV with every sound-effect cue placed on the timeline. Effects are synthesized:
//   boom = falling sub-bass hit, whoosh = swept noise, hit = short punch, ding = bright bell.
const SFX = {
  boom: "aevalsrc='0.95*sin(2*PI*(38+90*exp(-t*14))*t)*exp(-t*2.6)+0.25*sin(2*PI*76*t)*exp(-t*6)':s=44100:d=1.3",
  whoosh: "anoisesrc=d=0.55:c=pink:a=0.9:r=44100,bandpass=f=900:w=1200,afade=t=in:d=0.3,afade=t=out:st=0.3:d=0.25",
  hit: "aevalsrc='0.8*sin(2*PI*(70+140*exp(-t*30))*t)*exp(-t*9)':s=44100:d=0.4",
  ding: "aevalsrc='0.45*(sin(2*PI*1568*t)+0.5*sin(2*PI*2352*t))*exp(-t*4)':s=44100:d=1.0",
};
const SFXLIB = (() => { try { return JSON.parse(fs.readFileSync('config/sfx.json', 'utf8')); } catch { return {}; } })();
function makeSfxTrack(cues, dur) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sfx-')), out = path.join(tmp, 'sfx.wav');
  const lib = (k) => k !== '_' && SFXLIB[k] && fs.existsSync(path.join('sfx', `${k}.mp3`));
  const use = cues.filter((c) => (SFX[c.kind] || lib(c.kind)) && c.t < dur);
  if (!use.length) return null;
  const args = ['-loglevel', 'error', '-y'];
  const chains = use.map((c, j) => {
    if (SFX[c.kind]) { args.push('-f', 'lavfi', '-i', SFX[c.kind]); return `[${j}:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=${Math.round(c.t * 1000)}:all=1[s${j}]`; }
    const e = SFXLIB[c.kind], d = Math.max(0.2, Math.min(c.dur ?? 99, dur - c.t));
    const loop = e.loop || /^step_/.test(c.kind);
    if (loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join('sfx', `${c.kind}.mp3`));
    const fin = c.bed ? 0.15 : 0.02, fout = Math.min(c.bed ? 0.35 : 0.2, d / 3);
    return `[${j}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:${d.toFixed(2)},asetpts=PTS-STARTPTS,afade=t=in:d=${fin},afade=t=out:st=${(d - fout).toFixed(2)}:d=${fout.toFixed(2)},volume=${(e.vol ?? 0.4).toFixed(2)},adelay=${Math.round(c.t * 1000)}:all=1[s${j}]`;
  });
  args.push('-filter_complex', chains.join(';') + ';' + use.map((_, j) => `[s${j}]`).join('') + `amix=inputs=${use.length}:normalize=0,alimiter=limit=0.9,apad,atrim=0:${dur.toFixed(2)}[o]`, '-map', '[o]', out);
  execFileSync('ffmpeg', args);
  return out;
}

// Grab single still frames (one per scene) to eyeball the look fast.
export async function stills(dir) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const timing = buildTiming(dir, story, { silent: !fs.existsSync(path.join(dir, 'alignment.json')) });
  const srv = await serve(process.cwd());
  const exe = process.env.CHROME_PATH || CHROME_PATHS.find((p) => fs.existsSync(p));
  const browser = await puppeteer.launch({ headless: true, executablePath: exe, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://localhost:${srv.address().port}/pipeline/scene/index.html`);
  await page.waitForFunction('window.ready === true');
  await page.evaluate((s, t) => window.setup(s, t), withLook(story), timing);
  fs.mkdirSync(path.join(dir, 'stills'), { recursive: true });
  for (const f of fs.readdirSync(path.join(dir, 'stills'))) fs.rmSync(path.join(dir, 'stills', f));
  for (const [i, sc] of timing.scenes.entries()) {
    // one still per shot (camera arrays = several jump-cuts per scene), taken at 60% through each shot
    const cams = [].concat(story.scenes[i].camera || {}), w = cams.map((c) => c.dur ?? 1), sum = w.reduce((a, b) => a + b, 0);
    let acc = 0;
    for (const [k, c] of cams.entries()) {
      const t = sc.start + (sc.end - sc.start) * (acc + w[k] * 0.6) / sum; acc += w[k];
      const url = await page.evaluate((t) => window.renderAt(t), t);
      const name = `scene${String(i + 1).padStart(2, '0')}${cams.length > 1 ? 'abcdef'[k] : ''}.jpg`;
      fs.writeFileSync(path.join(dir, 'stills', name), Buffer.from(url.split(',')[1], 'base64'));
    }
  }
  await browser.close(); srv.close();
  console.log(`stills: saved ${timing.scenes.length} to ${dir}/stills`);
}

// Rebuild only the audio of an existing final.mp4 (voice + sfx), keeping its frames: new sound without a re-render.
export async function remix(dir) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const timing = buildTiming(dir, story), src = path.join(dir, 'final.mp4'), tmp = path.join(dir, 'final.remix.mp4');
  const sfxFile = makeSfxTrack(sfxCues(story, timing), timing.end);
  const args = ['-loglevel', 'error', '-y', '-i', src, '-i', path.join(dir, 'voice.mp3')];
  if (sfxFile) args.push('-i', sfxFile);
  const mix = sfxFile ? '[1:a]volume=1[a0];[2:a]volume=0.7[a1];[a0][a1]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]' : '[1:a]anull[a]';
  args.push('-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', String(timing.end), '-movflags', '+faststart', tmp);
  execFileSync('ffmpeg', args);
  fs.renameSync(tmp, src);
  console.log(`remix: new audio → ${src}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, ...flags] = process.argv.slice(2);
  const job = flags.includes('--stills') ? stills(dir) : flags.includes('--remix') ? remix(dir) : render(dir, { silent: flags.includes('--silent'), preview: flags.includes('--preview') });
  job.catch((e) => { console.error(e.message); process.exit(1); });
}
