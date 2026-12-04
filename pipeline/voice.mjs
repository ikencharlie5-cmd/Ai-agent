// Step 2: ElevenLabs voiceover with word timings.
// Usage: node pipeline/voice.mjs videos/<slug>
import fs from 'node:fs';
import path from 'node:path';
import { fullText } from './timing.mjs';
import { loadEnv, proxyFetch } from './util.mjs';

export async function makeVoice(dir) {
  loadEnv();
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync('config/channel.json', 'utf8'));
  const key = process.env.ELEVENLABS_API_KEY;
  const voice = story.voice_id || process.env.ELEVENLABS_VOICE_ID || cfg.voice.voice_id;
  if (!key) throw new Error('ELEVENLABS_API_KEY is not set (see README).');
  if (!voice) throw new Error('No voice id. Set ELEVENLABS_VOICE_ID or config/channel.json voice.voice_id');

  const res = await proxyFetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: fullText(story),
      model_id: cfg.voice.model_id || 'eleven_multilingual_v2',
      voice_settings: cfg.voice.settings,
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`);
  const data = await res.json();
  fs.writeFileSync(path.join(dir, 'voice.mp3'), Buffer.from(data.audio_base64, 'base64'));
  fs.writeFileSync(path.join(dir, 'alignment.json'), JSON.stringify(data.alignment));
  console.log('voice: saved voice.mp3 + alignment.json');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  makeVoice(process.argv[2]).catch((e) => { console.error(e.message); process.exit(1); });
}
