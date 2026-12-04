// Builds the dashboard data (docs/data/status.json) and copies thumbnails + videos into docs/.
// GitHub Pages serves docs/ so you can watch what the agent is doing.
// Usage: node pipeline/dashboard.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const read = (p, d = null) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const text = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');

fs.mkdirSync('docs/data', { recursive: true });
const videos = [];
for (const slug of fs.existsSync('videos') ? fs.readdirSync('videos').sort() : []) {
  const dir = path.join('videos', slug);
  if (!fs.statSync(dir).isDirectory()) continue;
  const story = read(path.join(dir, 'story.json'), {});
  const meta = read(path.join(dir, 'meta.json'), {});
  const pub = path.join('docs/videos', slug);
  fs.mkdirSync(pub, { recursive: true });
  // thumbnail: frame 2s in (after the hook), small
  const final = path.join(dir, 'final.mp4');
  let thumb = null, video = null;
  if (fs.existsSync(final)) {
    const t = path.join(pub, 'thumb.jpg');
    if (!fs.existsSync(t) || fs.statSync(t).mtimeMs < fs.statSync(final).mtimeMs) {
      execSync(`ffmpeg -loglevel error -y -ss 3 -i "${final}" -frames:v 1 -vf scale=360:640 "${t}"`);
      execSync(`ffmpeg -loglevel error -y -i "${final}" -vf scale=540:960 -c:v libx264 -preset veryfast -crf 28 -c:a aac -b:a 96k -movflags +faststart "${path.join(pub, 'video.mp4')}"`);
    }
    thumb = `videos/${slug}/thumb.jpg`; video = `videos/${slug}/video.mp4`;
  }
  const stills = fs.existsSync(path.join(dir, 'stills')) ? fs.readdirSync(path.join(dir, 'stills')).filter((f) => f.endsWith('.jpg')).sort() : [];
  const pubStills = [];
  for (const f of stills) {
    const dst = path.join(pub, f);
    execSync(`ffmpeg -loglevel error -y -i "${path.join(dir, 'stills', f)}" -vf scale=180:320 "${dst}"`);
    pubStills.push(`videos/${slug}/${f}`);
  }
  const status = meta.status || (meta.youtube_id ? 'posted' : fs.existsSync(final) ? 'rendered' : fs.existsSync(path.join(dir, 'voice.mp3')) ? 'voiced' : 'scripted');
  videos.push({
    slug, title: story.title || slug, hook: story.hook || '', moral: story.moral || '', status,
    scenes: (story.scenes || []).length, script: (story.scenes || []).map((s) => s.line).join(' '),
    thumb, video, stills: pubStills, ...meta, status_label: status,
  });
}

const ideas = text('ideas/bank.md').split('\n').filter((l) => /^\s*[-*] \[ \]/.test(l)).map((l) => l.replace(/^\s*[-*] \[ \]\s*/, ''));
const learnings = text('memory/learnings.md').split('\n').filter((l) => /^\s*[-*] /.test(l)).map((l) => l.replace(/^\s*[-*]\s*/, ''));
const log = text('memory/log.jsonl').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean).slice(-40).reverse();
const channel = read('config/channel.json', {});
const current = read('memory/current.json', null);

const totals = videos.reduce((a, v) => ({ views: a.views + (v.stats?.views || 0), likes: a.likes + (v.stats?.likes || 0), posted: a.posted + (v.status === 'posted' ? 1 : 0) }), { views: 0, likes: 0, posted: 0 });
fs.writeFileSync('docs/data/status.json', JSON.stringify({ updated: new Date().toISOString(), channel: { name: channel.name, niche: channel.niche }, current, totals, videos: videos.reverse(), ideas, learnings, log }, null, 2));
console.log(`dashboard: ${videos.length} videos, ${ideas.length} ideas, ${learnings.length} learnings → docs/data/status.json`);
