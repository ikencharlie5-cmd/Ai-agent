// Channel art (pfp + banner) rendered with the same PS1 engine as the videos.
//   node pipeline/branding.mjs   → branding/pfp.png (800x800), branding/banner.png (2560x1440)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { openScene } from './render.mjs';

const story = JSON.parse(fs.readFileSync('branding/scene.json', 'utf8'));
const timing = { scenes: story.scenes.map((_, i) => ({ start: i * 4, end: i * 4 + 4, wordCount: 0 })), words: [], duration: story.scenes.length * 4 };
const { page, close } = await openScene(story, timing);
const shots = [['banner', 0, 1280, 720], ['pfp', 4, 400, 400]]; // rendered at half size, upscaled 2× smoothly
for (const [name, t, w, h] of shots) {
  const url = await page.evaluate((t, w, h) => window.renderArt(t + 2.4, w, h), t, w, h);
  const raw = `branding/${name}_raw.png`;
  fs.writeFileSync(raw, Buffer.from(url.split(',')[1], 'base64'));
}
await close();
execFileSync('python3', ['pipeline/branding_text.py']);
console.log('saved branding/pfp.png and branding/banner.png');
