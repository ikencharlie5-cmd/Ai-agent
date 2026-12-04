// Thumbnail for a video: a clean reaction frame (no captions) + big outlined text.
//   node pipeline/thumbnail.mjs videos/<slug>   → videos/<slug>/thumbnail.jpg (1080x1920)
// story.json "thumb": { "scene": <1-based scene>, "shot": <0-based camera in that scene>, "at": 0.6, "text": "BIG WORDS" } — all optional.
// Default scene = first close-up on a main character's shock/angry/cry/cheer face; default text = story.hook.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { openScene } from './render.mjs';
import { buildTiming } from './timing.mjs';

const FACE = ['shock', 'angry', 'cry', 'cheer'];
export function pickScene(story) {
  if (story.thumb?.scene) return story.thumb.scene - 1;
  // main characters only (in 3+ scenes), so a background extra never ends up on the thumbnail
  const n = {}; story.scenes.forEach((s) => (s.actors || []).forEach((a) => (n[a.id] = (n[a.id] || 0) + 1)));
  const i = story.scenes.findIndex((s) => [].concat(s.camera || {}).some((c) => ['close', 'extreme'].includes(c.shot)) &&
    (s.actors || []).some((a) => FACE.includes(a.action) && n[a.id] >= 3));
  return i < 0 ? 0 : i;
}

export async function thumbnail(dir) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const timing = buildTiming(dir, story, { silent: !fs.existsSync(path.join(dir, 'alignment.json')) });
  const i = pickScene(story), sc = timing.scenes[i];
  const cams = [].concat(story.scenes[i].camera || {});
  const k = story.thumb?.shot ?? Math.max(0, cams.findIndex((c) => ['close', 'extreme'].includes(c.shot)));
  const t = sc.start + (sc.end - sc.start) * ((k + (story.thumb?.at ?? 0.6)) / cams.length);
  const { page, close } = await openScene(story, timing);
  const url = await page.evaluate((t) => window.renderArt(t, 540, 960), t);
  await close();
  const raw = path.join(dir, 'thumb_raw.png');
  fs.writeFileSync(raw, Buffer.from(url.split(',')[1], 'base64'));
  const text = (story.thumb?.text || story.hook || story.title).toUpperCase();
  execFileSync('python3', ['pipeline/thumbnail_text.py', raw, path.join(dir, 'thumbnail.jpg'), text]);
  fs.rmSync(raw);
  console.log(`thumbnail: ${dir}/thumbnail.jpg (scene ${i + 1}, "${text}")`);
  return text;
}

if (import.meta.url === `file://${process.argv[1]}`) thumbnail(process.argv[2]).catch((e) => { console.error(e.message); process.exit(1); });
