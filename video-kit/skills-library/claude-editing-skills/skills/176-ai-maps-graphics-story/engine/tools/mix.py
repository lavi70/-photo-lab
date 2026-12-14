"""mix.py <work folder> [--music 0..1] [--sfx 0..1]: voice + a synthesised music bed + sound effects at the render's cues
-> <work>/audio.wav, loudness -14 LUFS (Instagram / Shorts). Everything is generated here: no sound files are used."""
import json, os, subprocess, sys
import numpy as np
SR = 48000
R = np.random.default_rng(5)
def env(n, a=.004, d=None):
    t = np.arange(n) / SR; e = np.minimum(1, t / a); return e * np.exp(-t / d) if d else e
def tone(f, dur, d=.08, kind='sine'):
    n = int(SR * dur); t = np.arange(n) / SR; f = np.broadcast_to(f, n) if np.ndim(f) else np.full(n, f); ph = np.cumsum(2 * np.pi * f / SR)
    w = np.sin(ph) if kind == 'sine' else np.sign(np.sin(ph)) * .3 + np.sin(ph) * .7
    return w * env(n, .003, d)
def noise(dur, lo, hi):  # band-limited noise, cutoff sweeping lo -> hi
    n = int(SR * dur); x = R.standard_normal(n); out = np.zeros(n); y = 0; cut = np.geomspace(lo, hi, n)
    a = 1 - np.exp(-2 * np.pi * cut / SR)
    for i in range(n): y += a[i] * (x[i] - y); out[i] = y
    return out - np.convolve(out, np.ones(30) / 30, 'same') * .0
def add(*xs):  # sum of sounds of different lengths
    out = np.zeros(max(len(x) for x in xs))
    for x in xs: out[:len(x)] += x
    return out
def shape(x, attack, release):
    n = len(x); e = np.ones(n); a, r = int(attack * SR), int(release * SR); e[:a] = np.linspace(0, 1, a); e[n - r:] = np.linspace(1, 0, r) ** 2; return x * e
SFX = {
    'whoosh': lambda: shape(noise(.55, 300, 6000), .3, .25) * 2.2,
    'swish':  lambda: shape(noise(.32, 800, 5000), .14, .16) * 1.1,
    'slice':  lambda: shape(noise(.22, 3000, 9000), .02, .18) * 1.6,
    'pop':    lambda: tone(np.geomspace(500, 900, int(SR * .12)), .12, .035) * .55,
    'tag':    lambda: tone(np.geomspace(700, 1100, int(SR * .1)), .1, .03) * .4,
    'tick':   lambda: tone(1800, .05, .012) * .25,
    'boom':   lambda: add(tone(np.geomspace(110, 45, int(SR * .7)), .7, .22) * 1.1, shape(noise(.4, 200, 1500), .01, .3) * .5),
    'bubbles': lambda: sum(np.pad(tone(np.geomspace(600 + 120 * k, 1000 + 150 * k, int(SR * .08)), .08, .025), (int(SR * .11 * k), int(SR * .11 * (7 - k)))) for k in range(8)) * .35,
    'count':  lambda: sum(np.pad(tone(1400 + 60 * k, .04, .01), (int(SR * .09 * k), int(SR * .09 * (14 - k)))) for k in range(15)) * .22,
    'boing':  lambda: tone(220 + 160 * np.sin(np.linspace(0, 9 * np.pi, int(SR * .5))) * np.linspace(1, 0, int(SR * .5)), .5, .22) * .5,
}
def music(dur, bpm=104):
    """light, curious bed: soft pad chords + a plucked arpeggio, I-vi-IV-V in C"""
    n = int(SR * dur) + SR; out = np.zeros(n); beat = 60 / bpm; bar = 4 * beat
    chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]; hz = lambda m: 440 * 2 ** ((m - 69) / 12)
    for b in range(int(dur / bar) + 1):
        c = chords[b % 4]; s = int(b * bar * SR); L = int(bar * SR)
        for m in c:  # pad
            t = np.arange(L) / SR; w = (np.sin(2 * np.pi * hz(m - 12) * t) + .3 * np.sin(2 * np.pi * hz(m) * t * 1.003)) * .05
            seg = w * np.minimum(1, t / .3) * np.minimum(1, (bar - t) / .3); out[s:s + L] += seg[:max(0, min(L, n - s))]
        for k in range(8):  # pluck, eighth notes
            m = c[[0, 1, 2, 1, 0, 2, 1, 2][k]] + 12; p = tone(hz(m), beat / 2, .12, 'square') * .07; q = s + int(k * beat / 2 * SR); out[q:q + len(p)] += p[:max(0, n - q)]
        q = s; k = tone(np.geomspace(90, 45, int(SR * .25)), .25, .08) * .18  # soft kick on 1 and 3
        for off in (0, 2):
            q = s + int(off * beat * SR); out[q:q + len(k)] += k[:max(0, n - q)]
    return out[:int(SR * dur)]
def lufs(f):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(r.rsplit('I:', 1)[1].split('LUFS')[0])
if __name__ == '__main__':
    work = sys.argv[1]; arg = lambda k, d: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    cues = json.load(open(os.path.join(work, 'cues.json'))); dur = cues['duration']
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(work, 'voice.wav'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    voice = np.frombuffer(raw, np.float32).astype(np.float64); n = int(SR * dur); voice = np.pad(voice, (0, max(0, n - len(voice))))[:n]
    fx = np.zeros(n); last = {}
    for c in sorted(cues['cues'], key=lambda c: c['t']):
        k = c['type']
        if k not in SFX or c['t'] - last.get(k, -9) < (.06 if k == 'tick' else .2): continue  # no machine-gun repeats
        last[k] = c['t']; s = SFX[k](); i = int(max(0, c['t'] - (.25 if k == 'whoosh' else 0)) * SR); fx[i:i + len(s)] += s[:max(0, n - i)]
    bed = music(dur); fade = np.minimum(1, np.minimum(np.arange(n) / (SR * .6), (n - np.arange(n)) / (SR * 1.2)))
    venv = np.convolve(np.abs(voice), np.ones(SR // 5) / (SR // 5), 'same'); duck = 1 - .45 * np.clip(venv / (venv.max() * .25 + 1e-9), 0, 1)  # music dips under speech
    mix = voice + fx * arg('--sfx', .5) * .5 + bed * fade * duck * arg('--music', .7)
    mix = np.tanh(mix * 1.2) / 1.2
    tmp = os.path.join(work, 'mix_raw.wav'); out = os.path.join(work, 'audio.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', tmp], input=mix.astype(np.float32).tobytes(), check=True)
    gain = -14 - lufs(tmp)  # one exact gain + a peak limiter (one-pass loudnorm lands about 1 dB low)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f'volume={gain:.2f}dB,alimiter=limit=0.84:level=false', '-ar', str(SR), '-ac', '2', out], check=True); os.remove(tmp)
    print('audio', out, round(lufs(out), 1), 'LUFS')
