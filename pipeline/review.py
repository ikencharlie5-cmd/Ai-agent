#!/usr/bin/env python3
"""Watch + listen to a finished video the way a viewer does (as far as an agent can).

  python3 pipeline/review.py <video.mp4|webm> [--out DIR] [--every 0.5]

Writes to DIR (default: <video dir>/review/):
  transcript.txt  what is actually said, with word timings (ElevenLabs speech-to-text, scribe_v1)
  audio.txt       speaking rate per 5s, pauses > 0.35s, voice pitch, loudness over time
  sheet_N.jpg     filmstrip: a frame every --every seconds, each labelled with its time and the words heard then
Look at the sheets in order to "watch" it; read transcript/audio to "hear" it.
"""
import json, os, subprocess, sys, wave, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('--out'); ap.add_argument('--every', type=float, default=0.5)
a = ap.parse_args()
vid = a.video
out = a.out or os.path.join(os.path.dirname(os.path.abspath(vid)), 'review')
os.makedirs(out, exist_ok=True)
run = lambda *c: subprocess.run(c, check=True, capture_output=True)

dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', vid],
                           capture_output=True, text=True).stdout.strip())

# ---- hear: transcript with word timings -------------------------------------------------------
wav, mp3 = os.path.join(out, 'audio.wav'), os.path.join(out, 'audio.mp3')
run('ffmpeg', '-v', 'error', '-y', '-i', vid, '-ac', '1', '-ar', '16000', wav)
run('ffmpeg', '-v', 'error', '-y', '-i', wav, '-b:a', '64k', mp3)
words = []
key = os.environ.get('ELEVENLABS_API_KEY')
if key:
    r = subprocess.run(['curl', '-s', '-X', 'POST', 'https://api.elevenlabs.io/v1/speech-to-text', '-H', f'xi-api-key: {key}',
                        '-F', 'model_id=scribe_v1', '-F', f'file=@{mp3}'], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
        words = [w for w in d.get('words', []) if w.get('type') == 'word']
        with open(os.path.join(out, 'transcript.txt'), 'w') as f:
            f.write(d.get('text', '') + '\n\n')
            for w in words: f.write(f"{w['start']:6.2f}-{w['end']:6.2f}  {w['text']}\n")
    except Exception as e:
        print('speech-to-text failed:', r.stdout[:300], e)
else:
    print('no ELEVENLABS_API_KEY: skipping transcript')

# ---- hear: rate, pauses, pitch, loudness -------------------------------------------------------
w = wave.open(wav); sr = w.getframerate()
x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
fr, hop = int(0.04 * sr), int(0.02 * sr); f0 = []
for i in range(0, len(x) - fr, hop):
    s = x[i:i + fr]
    if np.sqrt((s ** 2).mean()) < 0.02: continue
    s = s - s.mean(); ac = np.correlate(s, s, 'full')[fr - 1:]; lo, hi = sr // 400, sr // 70
    k = lo + np.argmax(ac[lo:hi])
    if ac[k] > 0.4 * ac[0]: f0.append(sr / k)
lines = [f'duration {dur:.1f}s, {len(words)} words, {len(words) / dur:.2f} words/s overall']
if f0:
    p = np.percentile(f0, [25, 50, 75])
    lines.append('(pitch is only reliable on a voice-only track; music in a final mix pulls it around)')
    lines.append(f'voice pitch median {p[1]:.0f} Hz (25-75%: {p[0]:.0f}-{p[2]:.0f}); typical deep male ~100-130, bright male ~130-170, female/young ~170-250')
lines.append('\nwords per second, 5s windows:')
for t in np.arange(0, dur, 5):
    n = sum(1 for wd in words if t <= wd['start'] < t + 5)
    lines.append(f'  {t:4.0f}-{t + 5:3.0f}s  {n / 5:4.1f}  ' + '#' * n)
gaps = [(words[i]['end'], words[i + 1]['start']) for i in range(len(words) - 1) if words[i + 1]['start'] - words[i]['end'] > 0.35]
lines.append(f'\npauses > 0.35s: {len(gaps)}')
for g in gaps: lines.append(f'  {g[0]:6.2f}s  {g[1] - g[0]:.2f}s')
lines.append('\nloudness (RMS dBFS) per second, between words = music/sfx bed:')
for t in range(int(dur)):
    s = x[t * sr:(t + 1) * sr]; db = 20 * np.log10(np.sqrt((s ** 2).mean()) + 1e-9)
    lines.append(f'  {t:3d}s {db:6.1f}  ' + '|' * max(0, int((db + 50) / 2)))
bed = [x[int(g[0] * sr):int(g[1] * sr)] for g in gaps if g[1] - g[0] > 0.2]
if bed:
    bd = 20 * np.log10(np.sqrt(np.mean(np.concatenate(bed) ** 2)) + 1e-9)
    lines.append(f'\nbackground level in pauses: {bd:.1f} dBFS (below ~-45 = basically silent, -30..-20 = clear music bed)')
open(os.path.join(out, 'audio.txt'), 'w').write('\n'.join(lines) + '\n')

# ---- see: labelled filmstrip --------------------------------------------------------------------
fdir = os.path.join(out, 'frames'); os.makedirs(fdir, exist_ok=True)
for f in os.listdir(fdir): os.remove(os.path.join(fdir, f))
has_video = 'video' in subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', vid], capture_output=True, text=True).stdout
if has_video: run('ffmpeg', '-v', 'error', '-i', vid, '-vf', f'fps=1/{a.every},scale=240:-2', os.path.join(fdir, 'f%04d.jpg'))
frames = sorted(os.listdir(fdir))
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except Exception: font = ImageFont.load_default()
cols, per = 10, 30
for si in range(0, len(frames), per):
    chunk = frames[si:si + per]; im0 = Image.open(os.path.join(fdir, chunk[0])); w0, h0 = im0.size
    rows = (len(chunk) + cols - 1) // cols; lab = 40
    sheet = Image.new('RGB', (w0 * cols, (h0 + lab) * rows), 'black'); dr = ImageDraw.Draw(sheet)
    for j, fn in enumerate(chunk):
        t = (si + j) * a.every; x0, y0 = (j % cols) * w0, (j // cols) * (h0 + lab)
        sheet.paste(Image.open(os.path.join(fdir, fn)), (x0, y0))
        said = ' '.join(wd['text'] for wd in words if t <= wd['start'] < t + a.every)
        dr.text((x0 + 4, y0 + h0 + 2), f'{t:.1f}s', fill='#ffd83b', font=font)
        dr.text((x0 + 4, y0 + h0 + 20), said[:26], fill='white', font=font)
    sheet.save(os.path.join(out, f'sheet_{si // per + 1}.jpg'), quality=85)
print(f'review: {out} (transcript.txt, audio.txt, {(len(frames) + per - 1) // per} sheet(s))')
