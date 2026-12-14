"""post.py reels/<slug> <work>: burn captions + mix voice, ambience beds and hits -> <work>/final.mp4.
Everything is synthesised, no sound files needed: beds (plaza birds/murmur, rain, crowd claps, time-lapse ticks, dusk) and hits
(thud, whoosh, riser, pop, sting, clop, chalk, card, leaves, roll, lowhit...). Beds also: pizz/pizz2 storybook music, drone, murmur.
"captions": "none" in sound.json skips the caption burn; capSize/capMarginV/capOutline/capShadow restyle them; "title": {text, from, to, y, size} adds a top title card. Beds take "sync": true (run on the reel clock, so music sections
crossfade without restarting the bar) and "fade": seconds or [in, out]. CRF=<n> sets the final video quality (default 17). A hit can also name a WAV with "file" (looked up in $REEL_FX or next to sound.json).
Times in sound.json: seconds, "end", "<line>.start|end[+-x]" or "<line>.<word index>[+-x]"."""
import json, re, subprocess, sys, os
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

reel, work = sys.argv[1], sys.argv[2]; SR = 48000; R = np.random.default_rng(7)
tl = json.load(open(f'{work}/timeline.json')); cap = json.load(open(f'{work}/captions.json')); snd = json.load(open(f'{reel}/sound.json'))
FX = os.environ.get('REEL_FX', reel)
D = tl['duration']; N = int(D * SR)

def when(x):
    if isinstance(x, (int, float)): return float(x)
    if x == 'end': return D
    m = re.match(r'(\w+)\.(\w+)([+-][\d.]+)?$', x); line, k, off = m.group(1), m.group(2), float(m.group(3) or 0)
    if k in ('start', 'end'): return tl['lines'][line][k] + off
    return [w for w in tl['words'] if w['line'] == line][int(k)]['s'] + off

def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def low(x, f): return sosfilt(butter(2, f, 'lowpass', fs=SR, output='sos'), x)
def chirps(n, rate, gain):
    o = np.zeros(n)
    for _ in range(int(n / SR * rate)):
        a = R.integers(0, max(1, n - SR)); f0 = R.uniform(2600, 5200); k = R.integers(2, 6)
        for j in range(k):
            L = int(SR * R.uniform(0.04, 0.09)); t = np.arange(L) / SR; s = a + j * int(SR * R.uniform(0.07, 0.12))
            if s + L >= n: break
            o[s:s + L] += np.sin(2 * np.pi * (f0 * t + R.uniform(-1, 1) * 9000 * t * t)) * np.hanning(L) * gain * R.uniform(0.4, 1)
    return o
def claps(n, rate, gain):
    o = np.zeros(n); env = np.exp(-np.arange(int(SR * 0.03)) / (SR * 0.006))
    for _ in range(int(n / SR * rate)):
        a = R.integers(0, n - len(env)); o[a:a + len(env)] += band(R.standard_normal(len(env)), 900, 3500) * env * gain * R.uniform(0.3, 1)
    return o
def bed(kind, n):
    w = R.standard_normal(n)
    if kind == 'plaza': return low(w, 380) * 0.5 + band(w, 300, 1800) * 0.05 + chirps(n, 1.2, 0.05)
    if kind == 'dusk': return low(w, 300) * 0.4 + chirps(n, 0.5, 0.035)
    if kind == 'rain': return band(w, 1200, 9000) * 0.22 + low(R.standard_normal(n), 200) * 0.5
    if kind == 'crowd': return low(w, 380) * 0.5 + claps(n, 45, 0.5) * np.clip(np.linspace(0, 6, n), 0, 1) * np.clip(np.linspace(4, 0, n), 0.25, 1)
    if kind == 'time':
        o = low(w, 300) * 0.3; t = np.arange(int(SR * 0.012))
        for i in range(int(n / SR * 9)): a = int(i * SR / 9); o[a:a + len(t)] += np.sin(2 * np.pi * 2400 * t / SR) * np.exp(-t / 120) * 0.12 if a + len(t) < n else 0
        return o
    if kind == 'music': return music(n)
    if kind in ('pizz', 'pizz2'): return pizz(n, kind == 'pizz2')
    if kind == 'drone': t = np.arange(n) / SR; return low(sum(np.sin(2 * np.pi * f * t + k) for k, f in enumerate((55, 55.4, 82.4, 110))), 400) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.25 * t)) + low(w, 120) * 0.3
    if kind == 'tense':  # low dark pad: slow-beating fifths with a steady mid tone, breathing filter
        t = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * f * t + k) * g for k, (f, g) in enumerate(((65.4, 1), (65.9, .8), (98, .6), (130.8, .35), (240, .22), (241.3, .18))))
        return low(x, 420) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.11 * t)) + low(w, 160) * 0.25
    if kind == 'engine':  # four radials heard from inside: low harmonic hum with a slow beat, plus filtered rush
        t = np.arange(n) / SR; x = sum(np.sin(2 * np.pi * f * k * t) / k for f in (41.5, 42.2) for k in (1, 2, 3, 4)); return low(x, 380) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.7 * t)) + band(w, 120, 900) * 0.45
    if kind == 'night':  # crickets and a soft wind
        t = np.arange(n) / SR; cr = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 28 * t) > 0.3) * (np.sin(2 * np.pi * 0.9 * t) > -0.2) * 0.06
        return low(w, 260) * 0.35 + cr + band(w, 400, 1400) * 0.04 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.08 * t))
    if kind == 'fire':  # roaring flames with crackles
        c = np.zeros(n); idx = R.integers(0, max(1, n - 400), max(1, n // 2400)); [c.__setitem__(slice(i, i + 400), c[i:i + 400] + band(R.standard_normal(400), 1500, 7000) * np.exp(-np.arange(400) / 60) * R.uniform(0.3, 1)) for i in idx]
        return low(w, 500) * 0.6 * (0.8 + 0.2 * low(R.standard_normal(n), 2) * 8) + c * 1.4
    if kind == 'murmur': return band(sum(low(R.standard_normal(n), 3) * band(R.standard_normal(n), 250 + 90 * k, 900 + 150 * k) for k in range(5)), 200, 1600) + low(w, 300) * 0.2
def tone(f, d, kind='pluck'):
    t = np.arange(int(SR * d)) / SR
    if kind == 'pluck': return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 9)
    if kind == 'tuba': x = np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + np.sin(2 * np.pi * f * t); return low(x, 700) * np.minimum(1, t / 0.02) * np.exp(-t * 4)
    if kind == 'bell': return sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3 + k)) / k for k in (1, 2.76, 5.4))
def pizz(n, dense=False):
    # whimsical storybook bed, 150 bpm: plucked bass on the beat, pizzicato arpeggios, now and then a gliding lead (D major: I vi IV V)
    b = 0.4; o = np.zeros(n + 4 * SR); prog = [(146.8, [587, 740, 880, 740]), (123.5, [494, 587, 740, 587]), (196, [587, 784, 988, 784]), (220, [554, 659, 880, 659])]
    t, bar = 0.0, 0
    while t * SR < n:
        root, arp = prog[bar % 4]
        for i in range(4):
            a = int((t + i * b) * SR); x = tone(root / (2 if i % 2 else 1), 0.35, 'pluck') * 0.8; o[a:a + len(x)] += x
            for j in range(2 if dense else 1):
                if not dense and (i + bar) % 2: continue
                a2 = int((t + i * b + j * b / 2) * SR); y = tone(arp[(i + j + bar) % 4] * (2 if (i + j + bar) % 5 == 0 else 1), 0.2) * (0.5 if j else 0.6); o[a2:a2 + len(y)] += y
        if bar % 4 == 1 and not dense:  # gliding lead line (slide-whistle feel)
            a = int(t * SR); d = int(4 * b * SR); tt = np.arange(d) / SR; f = np.interp(tt, [0, 0.4, 0.8, 1.2, 1.6], [587, 880, 740, 988, 660])
            g = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.006 * np.sin(2 * np.pi * 5.5 * tt))) / SR) * np.minimum(1, tt / 0.08) * np.minimum(1, (tt[-1] - tt) / 0.2) * 0.32; o[a:a + d] += g
        t += 4 * b; bar += 1
    return o[:n]
def music(n):
    # bouncy cartoon loop, 136 bpm: tuba oom-pah + pizzicato line + light tick, C major / F / G
    bpm = 136; b = 60 / bpm; o = np.zeros(n + 4 * SR); prog = [(130.8, [523, 659, 784, 659]), (174.6, [698, 880, 1047, 880]), (196, [784, 988, 1175, 988]), (130.8, [659, 523, 784, 1047])]
    bar = 0; t = 0.0
    while t * SR < n:
        root, mel = prog[bar % 4]
        for i in range(4):
            a = int((t + i * b) * SR); x = tone(root / (1 if i % 2 == 0 else 0.75), b * 0.9, 'tuba') * 0.9; o[a:a + len(x)] += x
            for j in range(2):
                a2 = int((t + i * b + j * b / 2) * SR); y = tone(mel[(i + j + bar) % 4] * (1 if (i + j) % 3 else 0.5), 0.25) * (0.5 if j else 0.65); o[a2:a2 + len(y)] += y
            a3 = int((t + i * b + b / 2) * SR); z = band(R.standard_normal(int(SR * 0.03)), 6000, 12000) * np.exp(-np.arange(int(SR * 0.03)) / 200); o[a3:a3 + len(z)] += z * 0.25
        t += 4 * b; bar += 1
    return o[:n]
mix = np.zeros(N)
for b in snd['beds']:
    # "sync": the bed runs on the reel's own clock from 0 (music keeps its bar position across sections); "fade": in/out seconds (or [in, out])
    a, e = int(when(b['from']) * SR), min(N, int(when(b['to']) * SR)); x = bed(b['type'], e)[a:e] if b.get('sync') else bed(b['type'], e - a)
    fd = b.get('fade', 0.08); fi, fo = (fd if isinstance(fd, list) else [fd, fd]); fi, fo = min(int(fi * SR), (e - a) // 2), min(int(fo * SR), (e - a) // 2)
    pk = np.abs(bed(b['type'], min(N, 20 * SR))).max() if b.get('sync') else np.abs(x).max()
    if fi: x[:fi] *= np.linspace(0, 1, fi)
    if fo: x[-fo:] *= np.linspace(1, 0, fo)
    mix[a:e] += x / (pk + 1e-9) * b['gain'] * 0.25
LEN = {'thud': 0.9, 'whoosh': 0.8, 'riser': 2.2, 'pop': 0.15, 'sting': 1.6, 'clacks': 1.4, 'clank': 0.5, 'fridge': 0.6, 'ice': 0.5, 'whistle': 0.7, 'meow': 0.7, 'scratch': 0.6, 'boom': 1.6,
       'ooaa': 1.0, 'squish': 0.35, 'kaching': 1.0, 'choir': 1.6, 'piano': 2.5, 'trombone': 2.6, 'sip': 0.7, 'violin': 1.4, 'snare': 1.0, 'pat': 0.5, 'boing': 0.6, 'flip': 0.5, 'slam': 0.6, 'airhorn': 1.2, 'dundun': 2.2, 'ding': 1.2, 'bruh': 0.6, 'tick': 0.15,
       'clop': 0.25, 'chalk': 0.5, 'card': 0.25, 'leaves': 0.7, 'roll': 2.0, 'shimmer': 1.5, 'lowhit': 2.5,
       'explode': 2.6, 'ratchet': 1.0, 'click': 0.12, 'roar': 2.0, 'ignite': 1.4, 'crackle': 2.0, 'cannon': 1.5}
def hit(kind, L=None):
    t = np.arange(int(SR * (L or LEN[kind]))) / SR; n = len(t); w = R.standard_normal(n)
    if kind == 'clacks': o = np.zeros(n); [o.__setitem__(slice(a, a + 900), o[a:a + 900] + band(R.standard_normal(900), 1500, 7000) * np.exp(-np.arange(900) / 120)) for a in range(0, n - 900, int(SR * 0.09))]; return o
    if kind == 'clank': return sum(np.sin(2 * np.pi * f * t) for f in (420, 1130, 2210, 3470)) * np.exp(-t * 9) + band(w, 2000, 8000) * np.exp(-t * 60)
    if kind == 'fridge': return np.sin(2 * np.pi * 70 * t) * np.exp(-t * 14) + low(w, 400) * np.exp(-t * 25) * 0.8
    if kind == 'ice': o = np.zeros(n); [o.__setitem__(slice(a, a + 2400), o[a:a + 2400] + tone(2600 + 900 * k, 0.05, 'bell') * 0.5) for k, a in enumerate((0, 5000, 9000, 15000))]; return o
    if kind == 'whistle': f = 1900 + 90 * np.sin(2 * np.pi * 9 * t); return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.7 + band(w, 1500, 6000) * 0.5) * np.minimum(1, t / 0.04) * np.minimum(1, (t[-1] - t) / 0.12)
    if kind == 'meow': f = np.interp(t, [0, .25, .7], [520, 820, 430]); x = np.sin(2 * np.pi * np.cumsum(f) / SR); x = band(np.sign(x) * 0.3 + x, 300, 3500); return x * np.sin(np.pi * t / t[-1]) ** 0.6
    if kind == 'scratch': f = np.interp(t, [0, .15, .3, .45, .6], [300, 2200, 400, 1800, 200]); return band(w, 200, 6000) * 0.4 + np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.6 * np.exp(-t * 2)
    if kind == 'boom': return np.tanh(3 * np.sin(2 * np.pi * (58 * t - 6 * t * t)) * np.exp(-t * 1.6)) + np.sin(2 * np.pi * 116 * t) * np.exp(-t * 3) * 0.3
    if kind == 'ooaa': o = np.zeros(n); [o.__setitem__(slice(a, a + 9600), o[a:a + 9600] + band(np.sign(np.sin(2 * np.pi * np.cumsum(np.interp(np.arange(9600) / SR, [0, .2], [f0, f1])) / SR)), 500, 2500) * np.sin(np.pi * np.arange(9600) / 9600)) for a, f0, f1 in ((0, 380, 620), (14000, 520, 900), (28000, 600, 1000))]; return o
    if kind == 'squish': return band(w, 200, 1500) * np.exp(-t * 14) + np.sin(2 * np.pi * (300 * t - 500 * t * t)) * np.exp(-t * 20) * 0.5
    if kind == 'kaching': o = band(w, 3000, 9000) * np.exp(-t * 40) * 0.6; a = int(0.12 * SR); b = tone(2093, n / SR - 0.12, 'bell') + tone(2637, n / SR - 0.12, 'bell'); o[a:a + len(b)] += b[:n - a]; return o
    if kind == 'choir': return low(sum(np.sign(np.sin(2 * np.pi * f * t * (1 + 0.004 * np.sin(2 * np.pi * 5 * t)))) for f in (262, 330, 392, 523)), 1800) * np.sin(np.pi * t / t[-1])
    if kind == 'piano': return sum(tone(f, n / SR, 'bell') for f in (110, 130.8, 164.8, 220, 261.6)) * 0.6
    if kind == 'trombone': o = np.zeros(n); [o.__setitem__(slice(int(a * SR), int(a * SR) + int(d * SR)), o[int(a * SR):int(a * SR) + int(d * SR)] + low(np.sign(np.sin(2 * np.pi * np.cumsum(f * (1 + 0.02 * np.sin(2 * np.pi * 6 * np.arange(int(d * SR)) / SR))) / SR)), 1200) * np.minimum(1, np.arange(int(d * SR)) / 800) * np.exp(-np.arange(int(d * SR)) / SR * 1.2)) for a, d, f in ((0, .45, 293.7), (.5, .45, 277.2), (1.0, .45, 261.6), (1.5, 1.0, 246.9))]; return o
    if kind == 'sip': return band(w, 400, 3000) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * t)) * np.sin(np.pi * t / t[-1])
    if kind == 'violin': f = np.interp(t, [0, 1.4], [659, 587]) * (1 + 0.01 * np.sin(2 * np.pi * 6 * t)); x = np.cumsum(f) / SR; return low((x % 1) * 2 - 1, 3500) * np.minimum(1, t / 0.15) * np.exp(-t * 1.2)
    if kind == 'snare': o = np.zeros(n); [o.__setitem__(slice(a, a + 1500), o[a:a + 1500] + band(R.standard_normal(1500), 1500, 8000) * np.exp(-np.arange(1500) / 300) * (0.4 + a / n)) for a in range(0, n - 1500, 2000)]; return o
    if kind == 'pat': o = np.zeros(n); [o.__setitem__(slice(a, a + 2000), o[a:a + 2000] + low(R.standard_normal(2000), 900) * np.exp(-np.arange(2000) / 300)) for a in (0, int(SR * .22))]; return o
    if kind == 'boing': return np.sin(2 * np.pi * np.cumsum(220 + 160 * np.sin(2 * np.pi * 14 * t) * np.exp(-t * 4)) / SR) * np.exp(-t * 4)
    if kind == 'slam': return np.tanh(4 * (np.sin(2 * np.pi * (90 * t - 40 * t * t)) * np.exp(-t * 9) + band(w, 800, 6000) * np.exp(-t * 45)))
    if kind == 'airhorn': x = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (466, 554, 698)); return low(x, 3500) * np.minimum(1, t / 0.02) * np.where(t % 0.4 < 0.3, 1, 0.15) * np.exp(-t * 0.6)
    if kind == 'dundun': o = np.zeros(n); [o.__setitem__(slice(int(a * SR), int(a * SR) + int(d * SR)), o[int(a * SR):int(a * SR) + int(d * SR)] + low(np.sign(np.sin(2 * np.pi * f * np.arange(int(d * SR)) / SR)) + np.sin(2 * np.pi * f / 2 * np.arange(int(d * SR)) / SR), 1500) * np.exp(-np.arange(int(d * SR)) / SR * 2.5)) for a, d, f in ((0, .45, 196), (.5, .45, 185), (1.0, 1.2, 147))]; return o
    if kind == 'ding': return tone(1568, n / SR, 'bell') + 0.5 * tone(2093, n / SR, 'bell')
    if kind == 'bruh': x = np.sign(np.sin(2 * np.pi * np.cumsum(np.interp(t, [0, .6], [125, 95])) / SR)); return (band(x, 250, 900) + 0.5 * band(x, 1000, 2400)) * np.minimum(1, t / 0.03) * np.minimum(1, (t[-1] - t) / 0.1)
    if kind == 'tick': return band(w, 3000, 9000) * np.exp(-t * 120)
    if kind == 'clop': return np.sin(2 * np.pi * (320 * t - 900 * t * t)) * np.exp(-t * 55) + band(w, 900, 4000) * np.exp(-t * 90) * 0.7 + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 30) * 0.5
    if kind == 'chalk': return band(w, 2500, 9000) * (0.6 + 0.4 * np.sin(2 * np.pi * 31 * t)) * np.sin(np.pi * t / t[-1]) * (0.5 + 0.5 * (R.random(n) > 0.6))
    if kind == 'card': return band(w, 800, 6000) * np.exp(-t * 35) + band(w, 2000, 8000) * np.exp(-((t - 0.06) * 80) ** 2) * 0.6
    if kind == 'leaves': return band(w, 600, 7000) * np.sin(np.pi * t / t[-1]) ** 1.5 * (0.6 + 0.4 * (R.random(n) > 0.85))
    if kind == 'roll': o = np.zeros(n); [o.__setitem__(slice(a, a + 2600), o[a:a + 2600] + (np.sin(2 * np.pi * 98 * np.arange(2600) / SR) + 0.5 * low(R.standard_normal(2600), 900)) * np.exp(-np.arange(2600) / 500) * (0.15 + a / n)) for a in range(0, n - 2600, 2100)]; return o
    if kind == 'shimmer': return sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 2.5) * (0.5 + 0.5 * np.sin(2 * np.pi * (6 + k) * t)) for k, f in enumerate((1760, 2217, 2637, 3520))) * np.minimum(1, t / 0.05)
    if kind == 'lowhit': return np.tanh(2.5 * np.sin(2 * np.pi * (49 * t - 4 * t * t)) * np.exp(-t * 1.1)) + low(w, 250) * np.exp(-t * 12) * 0.6
    if kind == 'flip': return band(w, 300, 3000) * np.exp(-t * 10) + np.sin(2 * np.pi * 90 * t) * np.exp(-((t - .3) * 30) ** 2)
    if kind == 'thud': return np.sin(2 * np.pi * (55 * t - 18 * t * t)) * np.exp(-t * 6) + low(w, 200) * np.exp(-t * 30) * 0.6
    if kind == 'whoosh': return band(w, 300, 4000) * np.sin(np.pi * t / t[-1]) ** 2
    if kind == 'riser': return band(w, 500, 6000) * (t / t[-1]) ** 2 + np.sin(2 * np.pi * (200 * t + 300 * t * t)) * (t / t[-1]) ** 3 * 0.3
    if kind == 'pop': return np.sin(2 * np.pi * (900 * t - 1500 * t * t)) * np.exp(-t * 40)
    if kind == 'explode': return np.tanh(3 * (low(w, 900) * np.exp(-t * 1.4) + np.sin(2 * np.pi * (45 * t - 8 * t * t)) * np.exp(-t * 1.0))) + band(w, 1500, 8000) * np.exp(-t * 6) * 0.4
    if kind == 'ratchet': o = np.zeros(n); [o.__setitem__(slice(a, a + 700), o[a:a + 700] + band(R.standard_normal(700), 1800, 8000) * np.exp(-np.arange(700) / 90) + np.sin(2 * np.pi * 2400 * np.arange(700) / SR) * np.exp(-np.arange(700) / 70) * 0.4) for a in range(0, n - 700, int(SR * 0.075))]; return o
    if kind == 'click': return band(w, 2000, 9000) * np.exp(-t * 160) + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 90) * 0.6 + np.sin(2 * np.pi * 900 * t) * np.exp(-((t - 0.05) * 140) ** 2) * 0.5
    if kind == 'roar': env = np.sin(np.pi * np.clip(t / t[-1], 0, 1)) ** 0.7; x = sum(np.sin(2 * np.pi * np.cumsum(np.interp(t, [0, t[-1]], [38, 52]) * k) / SR) / k for k in (1, 2, 3, 5)); return (low(x, 500) + band(w, 150, 2500) * 0.9) * env
    if kind == 'ignite': return low(w, 1200) * np.minimum(1, t / 0.04) * np.exp(-t * 2.2) + np.sin(2 * np.pi * (70 * t + 40 * t * t)) * np.exp(-t * 3) * 0.6
    if kind == 'crackle': o = np.zeros(n); [o.__setitem__(slice(i, i + 300), o[i:i + 300] + band(R.standard_normal(300), 1500, 7000) * np.exp(-np.arange(300) / 50) * R.uniform(0.2, 1)) for i in R.integers(0, n - 300, n // 1500)]; return o + low(w, 400) * 0.15
    if kind == 'cannon': return np.tanh(4 * (np.sin(2 * np.pi * (70 * t - 30 * t * t)) * np.exp(-t * 7) + low(w, 1500) * np.exp(-t * 14))) + band(w, 300, 3000) * np.exp(-t * 3) * 0.3
    if kind == 'sting': return sum(np.sin(2 * np.pi * f * t) for f in (220, 261.6, 329.6)) * np.exp(-t * 2.2) / 3
for h in snd['hits']:
    if 'synth' in h: x = hit(h['synth'], h.get('len'))
    else:
        sr, x = wavfile.read(os.path.join(FX, h['file'])); x = x.astype(np.float64); x = x.mean(1) if x.ndim > 1 else x
        if sr != SR: x = np.interp(np.arange(int(len(x) * SR / sr)) * sr / SR, np.arange(len(x)), x)
    x /= np.abs(x).max() + 1e-9; a = int(when(h['at']) * SR); x = x[:N - a]; mix[a:a + len(x)] += x * h['gain'] * 0.5
sr, v = wavfile.read(f'{work}/voice.wav'); v = v.astype(np.float64); v = v.mean(1) if v.ndim > 1 else v; v /= np.abs(v).max() + 1e-9; v = v + 0.6 * band(v, 1800, 5000); v = sosfilt(butter(2, 90, 'highpass', fs=SR, output='sos'), v); v = np.tanh(2.2 * v) / np.tanh(2.2)
out = np.zeros(N); out[:min(N, len(v))] += v[:N] * 0.9; out += mix; out /= max(1, np.abs(out).max() / 0.97)
wavfile.write(f'{work}/mix.wav', SR, (out * 32767).astype(np.int16))

def ts(t): return f'{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}'
ass = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1080', 'PlayResY: 1920', '', '[V4+ Styles]',
       'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
       f"Style: C,Fredoka,{snd.get('capSize', 84)},&H00FFFFFF,&H00FFFFFF,&H50000000,&H64000000,-1,0,0,0,100,100,0,0,1,{snd.get('capOutline', 4)},{snd.get('capShadow', 2.5)},2,80,80,{snd.get('capMarginV', 330)},1",
       f"Style: T,Fredoka,{snd.get('title', {}).get('size', 72)},&H00FFFFFF,&H00FFFFFF,&H50000000,&H64000000,-1,0,0,0,100,100,0,0,1,3,3,8,70,70,0,1", '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
POP = snd.get('captions') == 'pop'
if POP:  # big pop-in captions: bounce in, emphasis words in yellow
    ass[[k for k, x in enumerate(ass) if x.startswith('Style:')][0]] = 'Style: C,Fredoka,108,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,-1,0,0,0,100,100,1,0,1,7,4,2,60,60,420,1'
    sj = json.load(open(f'{reel}/script.json')); EM = {w.lower() for w in sj.get('emph', [])}
    def paint(t): return ' '.join(('{\\c&H2BD8FF&}' + w + '{\\c&HFFFFFF&}') if re.sub(r'[^\w]', '', w).lower() in EM else w for w in t.split())
for c in cap:
    if POP: ass.append(f"Dialogue: 0,{ts(c['s'])},{ts(c['e'])},C,,0,0,0,,{{\\fscx60\\fscy60\\t(0,90,\\fscx118\\fscy118)\\t(90,170,\\fscx100\\fscy100)}}{paint(c['t'])}")
    else: ass.append(f"Dialogue: 0,{ts(c['s'])},{ts(c['e'])},C,,0,0,0,,{{\\fscx92\\fscy92\\t(0,70,\\fscx100\\fscy100)}}{c['t']}")
if snd.get('title'):  # a title card at the top (\\N for line breaks), faded in and out: {text, from, to, y (fraction of height), size}
    T_ = snd['title']; ass.append(f"Dialogue: 1,{ts(when(T_.get('from', 0)))},{ts(when(T_['to']))},T,,0,0,0,,{{\\an8\\pos(540,{int(1920 * T_.get('y', 0.16))})\\fad(150,350)}}{T_['text']}")
open(f'{work}/captions.ass', 'w').write('\n'.join(ass) + '\n')
fonts = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fonts'))
PIC = f'{work}/picture.mp4'
if snd.get('fx'):  # post camera fx on the rendered picture: punch-in zoom, shake, white flash, freeze frame
    import cv2
    FX_ = [dict(f, t=when(f['at'])) for f in snd['fx']]; Wd, Hd, FPS = 1080, 1920, 30
    rd = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', PIC, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE)
    wr = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{Wd}x{Hd}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', f'{work}/picture_fx.mp4'], stdin=subprocess.PIPE)
    i = 0; held = {}; rs = np.random.default_rng(3)
    while True:
        b = rd.stdout.read(Wd * Hd * 3)
        if len(b) < Wd * Hd * 3: break
        fr = np.frombuffer(b, np.uint8).reshape(Hd, Wd, 3); t = i / FPS; z, dx, dy, fl = 1.0, 0.0, 0.0, 0.0
        for f in FX_:
            u = t - f['t']; d = f.get('dur', 0.4)
            if f['type'] == 'freeze' and 0 <= u < d: fr = held.setdefault(id(f), fr.copy())
            if u < 0 or u > d: continue
            env = min(1, u / 0.05) * (1 - u / d) ** 1.5
            if f['type'] == 'punch': z *= 1 + (f.get('zoom', 1.15) - 1) * (min(1, u / 0.06) if f.get('hold') else env)
            if f['type'] == 'shake': a = f.get('amp', 28) * (1 - u / d); dx += rs.uniform(-a, a); dy += rs.uniform(-a, a); z *= 1 + a / 900
            if f['type'] == 'flash': fl = max(fl, f.get('amt', 0.9) * (1 - u / d) ** 2)
        if z != 1 or dx or dy:
            M = cv2.getRotationMatrix2D((Wd / 2, Hd / 2), 0, z); M[0, 2] += dx; M[1, 2] += dy; fr = cv2.warpAffine(fr, M, (Wd, Hd), borderMode=cv2.BORDER_REFLECT)
        if fl > 0: fr = cv2.addWeighted(fr, 1 - fl, np.full_like(fr, 255), fl, 0)
        wr.stdin.write(np.ascontiguousarray(fr).tobytes()); i += 1
    wr.stdin.close(); wr.wait(); PIC = f'{work}/picture_fx.mp4'
VF = [] if snd.get('captions') == 'none' else ['-vf', f"ass={work}/captions.ass:fontsdir={fonts}"]  # "captions": "none" -> clean picture
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', PIC, '-i', f'{work}/mix.wav', *VF,
                '-c:v', 'libx264', '-crf', os.environ.get('CRF', '17'), '-preset', 'medium', '-pix_fmt', 'yuv420p', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', f'{work}/final.mp4'], check=True)
print('wrote', f'{work}/final.mp4')
