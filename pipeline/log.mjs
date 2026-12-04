// Records what the agent is doing, for the dashboard's live status + activity feed.
// Usage:
//   node pipeline/log.mjs "Wrote script for 002-the-lost-dog"
//   node pipeline/log.mjs --step render --video 002-the-lost-dog "Rendering video"
//   node pipeline/log.mjs --done            (marks the current run finished)
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf('--' + k); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const done = args.includes('--done'); if (done) args.splice(args.indexOf('--done'), 1);
const step = opt('step'), video = opt('video');
const msg = args.join(' ');
fs.mkdirSync('memory', { recursive: true });
const time = new Date().toISOString();
if (msg) fs.appendFileSync('memory/log.jsonl', JSON.stringify({ time, step, video, msg }) + '\n');
let cur = {}; try { cur = JSON.parse(fs.readFileSync('memory/current.json', 'utf8')); } catch {}
if (done) cur = { step: 'idle', msg: msg || 'Finished', time };
else if (step || video) cur = { step: step || cur.step, video: video || cur.video, msg, time };
fs.writeFileSync('memory/current.json', JSON.stringify(cur, null, 2));
console.log('log:', msg || (done ? 'done' : ''));
