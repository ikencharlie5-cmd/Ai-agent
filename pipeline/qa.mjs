// Motion QA: finds flicker that single stills can't show.
// For every shot it renders 3 frames in a row (A, B, C — 1/30s apart) at a few points in the shot and looks at
// 9x16-pixel blocks. Flicker = a block that changes A→B and changes back B→C (A ≈ C). Normal camera motion keeps going.
// Usage: node pipeline/qa.mjs videos/<slug>        → prints flagged shots; exits 1 if any shot flickers
//        --save   also saves a strip of the 3 frames for each flagged shot to videos/<slug>/qa/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildTiming } from './timing.mjs';
import { openScene } from './render.mjs';

const N = 135 * 240;
// pixels that jump >20 levels one way and straight back the next frame (A→B→A). Camera motion moves things
// steadily, so it makes few of these; flicker (self-shadow acne, z-fighting, popping) is mostly these.
function flicker(A, B, C) {
  let flip = 0, moved = 0;
  for (let i = 0; i < N; i++) {
    const d1 = B[i] - A[i], d2 = C[i] - B[i];
    if (Math.abs(d1) > 20) moved++;
    if (Math.abs(d1) > 20 && Math.abs(d2) > 20 && Math.sign(d1) !== Math.sign(d2) && Math.abs(C[i] - A[i]) < 12) flip++;
  }
  return { flip, ratio: moved ? flip / moved : 0 };
}

export async function qa(dir, { save = false } = {}) {
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const timing = buildTiming(dir, story, { silent: !fs.existsSync(path.join(dir, 'alignment.json')) });
  const { page, close } = await openScene(story, timing);
  fs.rmSync(path.join(dir, 'qa'), { recursive: true, force: true });
  const bad = [];
  for (const [i, sc] of timing.scenes.entries()) {
    const cams = [].concat(story.scenes[i].camera || {}), w = cams.map((c) => c.dur ?? 1), sum = w.reduce((a, b) => a + b, 0);
    let acc = 0;
    for (const [k] of cams.entries()) {
      let worst = { ratio: 0, flip: 0 }, at = 0;
      for (const f of [0.2, 0.5, 0.75]) {
        const t = sc.start + (sc.end - sc.start) * (acc + w[k] * f) / sum;
        const fr = [];
        for (const d of [0, 1, 2, 3, 4]) fr.push(await page.evaluate((t) => window.qaFrame(t), t + d / 30));
        for (let j = 0; j + 2 < fr.length; j++) {
          const r = flicker(fr[j], fr[j + 1], fr[j + 2]);
          if (r.flip >= 60 && r.ratio > worst.ratio) { worst = r; at = t + j / 30; }
        }
      }
      acc += w[k];
      const name = `scene ${i + 1}${cams.length > 1 ? 'abcdef'[k] : ''}`;
      if (worst.ratio >= 0.3) {
        bad.push({ name, t: at, ...worst });
        console.log(`qa: FLICKER  ${name}  at ${at.toFixed(2)}s  (${worst.flip} px, ${Math.round(worst.ratio * 100)}% of changes snap back)`);
        if (save) {   // the 3 frames + a map of the flipping pixels (red), to judge real flicker vs fast motion
          fs.mkdirSync(path.join(dir, 'qa'), { recursive: true });
          const tag = name.replace(' ', ''), fr = [];
          for (const d of [0, 1, 2]) {
            fr.push(await page.evaluate((t) => window.qaFrame(t), at + d / 30));
            const url = await page.evaluate((t) => window.renderAt(t), at + d / 30);
            fs.writeFileSync(path.join(dir, 'qa', `${tag}_${d}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
          }
          const [A, B, C] = fr, rgb = Buffer.alloc(N * 3);
          for (let p = 0; p < N; p++) {
            const d1 = B[p] - A[p], d2 = C[p] - B[p];
            const f = Math.abs(d1) > 20 && Math.abs(d2) > 20 && Math.sign(d1) !== Math.sign(d2) && Math.abs(C[p] - A[p]) < 12;
            rgb[p * 3] = f ? 255 : A[p] * 0.4; rgb[p * 3 + 1] = f ? 0 : A[p] * 0.4; rgb[p * 3 + 2] = f ? 0 : A[p] * 0.4;
          }
          execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '135x240', '-i', '-', '-vf', 'scale=270:480:flags=neighbor', path.join(dir, 'qa', `${tag}_mask.png`)], { input: rgb });
        }
      }
    }
  }
  await close();
  console.log(bad.length ? `qa: ${bad.length} shot(s) flicker — fix before rendering` : 'qa: no flicker found');
  return bad;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, ...flags] = process.argv.slice(2);
  qa(dir, { save: flags.includes('--save') }).then((b) => process.exit(b.length ? 1 : 0)).catch((e) => { console.error(e.message); process.exit(2); });
}
