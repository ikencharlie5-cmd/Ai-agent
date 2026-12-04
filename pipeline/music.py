# Makes original, royalty-free background loops (synth beat) into music/. No samples, all math.
#   python3 pipeline/music.py   → music/beat_<name>.mp3
import numpy as np, subprocess, wave, os
SR = 44100
def env(n, a=0.005, d=0.2):
    t = np.arange(n) / SR; return np.minimum(1, t / a) * np.exp(-t / d)
def kick(n):
    t = np.arange(n) / SR; f = 45 + 110 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
def hat(n, rng):
    x = rng.standard_normal(n); x = np.diff(x, prepend=0); return x * np.exp(-np.arange(n) / SR * 60) * 0.25
def snare(n, rng):
    t = np.arange(n) / SR; return (rng.standard_normal(n) * 0.5 + np.sin(2 * np.pi * 190 * t) * 0.5) * np.exp(-t * 18)
def tone(f, n, kind):
    t = np.arange(n) / SR
    if kind == 'square': return np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t) * 0.3
    if kind == 'saw': return 2 * ((t * f) % 1) - 1
    return np.sin(2 * np.pi * f * t)
note = lambda m: 440 * 2 ** ((m - 69) / 12)
def make(name, bpm, bass, lead, kind, seed, bars=8):
    rng = np.random.default_rng(seed); beat = 60 / bpm; step = beat / 4; n16 = int(step * SR)
    out = np.zeros(n16 * 16 * bars + SR)
    for b in range(bars):
        for s in range(16):
            i = (b * 16 + s) * n16
            def add(x, g): out[i:i + len(x)] += x * g
            if s in (0, 6, 8, 10) or (b % 2 and s == 14): add(kick(int(SR * 0.35)), 0.9)
            if s in (4, 12): add(snare(int(SR * 0.2), rng), 0.35)
            if s % 2 == 0: add(hat(int(SR * 0.06), rng), 0.5 if s % 4 else 0.3)
            bn = bass[(b * 4 + s // 4) % len(bass)]
            if s % 4 in (0, 3): add(tone(note(bn), n16 * 2, 'sine') * env(n16 * 2, 0.003, 0.12), 0.45)
            ln = lead[(b * 16 + s) % len(lead)]
            if ln: add(tone(note(ln), n16, kind) * env(n16, 0.002, 0.05), 0.09)
    out = out[: n16 * 16 * bars]; out = np.tanh(out * 1.2) * 0.8
    pcm = (np.repeat(out[:, None], 2, 1) * 32767).astype(np.int16)
    tmp = f'/tmp/{name}.wav'
    with wave.open(tmp, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-b:a', '160k', f'music/beat_{name}.mp3'], check=True)
    os.remove(tmp)
# A minor / D minor bouncy loops, 0 = rest
make('bounce', 140, [45, 45, 41, 43], [69, 0, 72, 0, 76, 0, 72, 74, 0, 72, 0, 69, 67, 0, 69, 0], 'square', 1)
make('chase', 150, [38, 38, 41, 36], [74, 0, 0, 77, 0, 0, 81, 0, 79, 0, 77, 0, 74, 0, 72, 0], 'saw', 2)
make('sneaky', 120, [40, 40, 43, 38], [64, 0, 0, 0, 67, 0, 66, 0, 64, 0, 0, 0, 62, 0, 0, 0], 'square', 3)
print('ok')
