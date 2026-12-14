#!/usr/bin/env node
// Builds the sound-effect library: every entry in config/sfx.json without an sfx/<name>.mp3 is generated with
// ElevenLabs sound generation. Usage: node pipeline/sfxgen.mjs [--force name ...]
import fs from 'node:fs';
import path from 'node:path';
import { proxyFetch } from './util.mjs';

const LIB = JSON.parse(fs.readFileSync('config/sfx.json', 'utf8'));
const OUT = 'sfx';
fs.mkdirSync(OUT, { recursive: true });
const key = process.env.ELEVENLABS_API_KEY;
if (!key) { console.error('ELEVENLABS_API_KEY is not set.'); process.exit(1); }
const args = process.argv.slice(2), force = args[0] === '--force' ? new Set(args.slice(1)) : new Set();

for (const [name, e] of Object.entries(LIB)) {
  if (name === '_') continue;
  const file = path.join(OUT, `${name}.mp3`);
  if (fs.existsSync(file) && !force.has(name)) continue;
  const body = { text: e.text, duration_seconds: Math.max(0.5, Math.min(22, e.dur || 2)), prompt_influence: 0.6 };
  if (e.loop) body.loop = true;
  let res = await proxyFetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok && body.loop) { delete body.loop; res = await proxyFetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  if (!res.ok) { console.error(`sfx ${name}: ${res.status} ${(await res.text()).slice(0, 200)}`); continue; }
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  console.log(`sfx ${name}: saved ${file}`);
}
