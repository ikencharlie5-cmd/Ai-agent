// Runs the whole build for one video: voice → render.
// Usage: node pipeline/make.mjs videos/<slug> [--silent]
import fs from 'node:fs';
import path from 'node:path';
import { makeVoice } from './voice.mjs';
import { render } from './render.mjs';

const [dir, ...flags] = process.argv.slice(2);
if (!dir || !fs.existsSync(path.join(dir, 'story.json'))) {
  console.error('Usage: node pipeline/make.mjs videos/<slug>   (folder must contain story.json)');
  process.exit(1);
}
const silent = flags.includes('--silent');
try {
  if (!silent && !fs.existsSync(path.join(dir, 'voice.mp3'))) await makeVoice(dir);
  await render(dir, { silent });
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
