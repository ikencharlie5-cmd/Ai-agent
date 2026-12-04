// Steps 3+4: build the low-poly scenes and render the final 1080x1920 MP4.
// Usage: node pipeline/render.mjs videos/<slug> [--silent] [--preview]
//   --silent   no voice needed (estimated timings, no audio) — for testing
//   --preview  540x960, 15fps, fast
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer';
import { buildTiming } from './timing.mjs';

const CHROME_PATHS = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

function serve(root) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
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
  await page.evaluate((s, t) => window.setup(s, t), story, timing);

  // optional background music: music/*.mp3 (or story.music)
  const musicDir = 'music';
  const tracks = fs.existsSync(musicDir) ? fs.readdirSync(musicDir).filter((f) => /\.(mp3|wav|m4a)$/i.test(f)) : [];
  const music = story.music ? path.join(musicDir, story.music) : tracks.length ? path.join(musicDir, tracks[story.slug.length % tracks.length]) : null;

  const outFile = path.join(dir, preview ? 'preview.mp4' : 'final.mp4');
  const args = ['-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-'];
  if (hasVoice) args.push('-i', voice);
  if (music) args.push('-stream_loop', '-1', '-i', music);
  const scale = preview ? ['-vf', 'scale=540:960'] : [];
  let audioMap = [];
  if (hasVoice && music) {
    args.push('-filter_complex', '[2:a]volume=0.12[m];[1:a][m]amix=inputs=2:duration=first:dropout_transition=0[a]');
    audioMap = ['-map', '0:v', '-map', '[a]'];
  } else if (hasVoice) audioMap = ['-map', '0:v', '-map', '1:a'];
  else if (music) { args.push('-filter_complex', '[1:a]volume=0.25[a]'); audioMap = ['-map', '0:v', '-map', '[a]']; }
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
  await page.evaluate((s, t) => window.setup(s, t), story, timing);
  fs.mkdirSync(path.join(dir, 'stills'), { recursive: true });
  for (const [i, sc] of timing.scenes.entries()) {
    const url = await page.evaluate((t) => window.renderAt(t), (sc.start + sc.end) / 2);
    fs.writeFileSync(path.join(dir, 'stills', `scene${String(i + 1).padStart(2, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close(); srv.close();
  console.log(`stills: saved ${timing.scenes.length} to ${dir}/stills`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, ...flags] = process.argv.slice(2);
  const job = flags.includes('--stills') ? stills(dir) : render(dir, { silent: flags.includes('--silent'), preview: flags.includes('--preview') });
  job.catch((e) => { console.error(e.message); process.exit(1); });
}
