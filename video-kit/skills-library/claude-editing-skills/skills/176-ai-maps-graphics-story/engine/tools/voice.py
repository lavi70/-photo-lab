"""voice.py <reel folder> <work folder> [--mp3 FILE]: the narration and its word times -> <work>/voice.wav + <work>/words.json.

Without --mp3: a free neural voice (edge-tts, needs internet), one line at a time, joined with short pauses. Good for drafts.
With --mp3: the user's own recording (e.g. ElevenLabs). faster-whisper finds the word times and they are matched to script.txt.
script.txt: one spoken line per row, "id | text" (lines starting with # are ignored). Optional reel/voice.json: {"voice", "rate", "pitch", "gap"}.
words.json: [{"w": word, "s": start, "e": end, "line": id}, ...]"""
import asyncio, difflib, json, os, re, subprocess, sys, tempfile

def script(reel):
    out = []
    for l in open(os.path.join(reel, 'script.txt'), encoding='utf-8'):
        if not l.strip() or l.lstrip().startswith('#'): continue
        i, t = l.split('|', 1); out.append((i.strip(), t.strip()))
    return out

def dur(f): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)

async def tts(lines, cfg, work):
    import edge_tts
    tmp = tempfile.mkdtemp(); parts, words, t = [], [], .25
    for n, (lid, text) in enumerate(lines):
        c = edge_tts.Communicate(text, cfg.get('voice', 'en-US-AndrewNeural'), rate=cfg.get('rate', '+8%'), pitch=cfg.get('pitch', '+0Hz'), boundary='WordBoundary')
        mp3 = os.path.join(tmp, f'{n}.mp3'); bounds = []
        with open(mp3, 'wb') as f:
            async for ch in c.stream():
                if ch['type'] == 'audio': f.write(ch['data'])
                elif ch['type'] == 'WordBoundary': bounds.append((ch['offset'] / 1e7, (ch['offset'] + ch['duration']) / 1e7, ch['text']))
        toks = text.split(); # keep the script's own spelling and punctuation for captions
        for k, (s, e, w) in enumerate(bounds): words.append({'w': toks[k] if k < len(toks) and len(bounds) == len(toks) else w, 's': round(t + s, 3), 'e': round(t + e, 3), 'line': lid})
        parts.append((mp3, t)); t += dur(mp3) + cfg.get('gap', .18)
    total = t + .9
    inputs, filt = [], []
    for k, (f, at) in enumerate(parts): inputs += ['-i', f]; filt.append(f'[{k}]adelay={int(at * 1000)}|{int(at * 1000)}[a{k}]')
    filt.append(''.join(f'[a{k}]' for k in range(len(parts))) + f'amix=inputs={len(parts)}:normalize=0,apad,atrim=0:{total:.3f}[o]')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(filt), '-map', '[o]', '-ar', '48000', '-ac', '1', os.path.join(work, 'voice.wav')], check=True)
    return words

def align(lines, mp3, work):
    from faster_whisper import WhisperModel
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ar', '48000', '-ac', '1', os.path.join(work, 'voice.wav')], check=True)
    import numpy as np  # decode with ffmpeg (faster-whisper's own decoder breaks on some av versions)
    pcm = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
    heard = [w for s in WhisperModel(os.environ.get('WHISPER', 'medium.en'), device='cpu', compute_type='int8').transcribe(pcm, word_timestamps=True)[0] for w in s.words]
    norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
    toks = [(w, lid) for lid, t in lines for w in t.split()]
    sm = difflib.SequenceMatcher(a=[norm(w) for w, _ in toks], b=[norm(h.word) for h in heard], autojunk=False)
    times = [None] * len(toks)
    for a, b, n in sm.get_matching_blocks():
        for k in range(n): times[a + k] = (heard[b + k].start, heard[b + k].end)
    for k in range(len(toks)):  # words whisper heard differently: spread them between their neighbours
        if times[k] is None:
            p = next((times[j][1] for j in range(k - 1, -1, -1) if times[j]), 0); q = next((times[j][0] for j in range(k + 1, len(toks)) if times[j]), p + .3)
            times[k] = (p, max(p + .05, min(q, p + .3)))
    miss = sum(1 for k in range(len(toks)) if not any(a <= k < a + n for a, _, n in sm.get_matching_blocks()))
    print(f'matched {len(toks) - miss}/{len(toks)} script words to the recording')
    return [{'w': w, 's': round(s, 3), 'e': round(e, 3), 'line': lid} for (w, lid), (s, e) in zip(toks, times)]

if __name__ == '__main__':
    reel, work = sys.argv[1], sys.argv[2]; os.makedirs(work, exist_ok=True); lines = script(reel)
    cfgf = os.path.join(reel, 'voice.json'); cfg = json.load(open(cfgf)) if os.path.exists(cfgf) else {}
    words = align(lines, sys.argv[sys.argv.index('--mp3') + 1], work) if '--mp3' in sys.argv else asyncio.run(tts(lines, cfg, work))
    json.dump(words, open(os.path.join(work, 'words.json'), 'w'), indent=0)
    for lid, _ in lines:
        L = [w for w in words if w['line'] == lid]; print(f"{lid:8s} {L[0]['s']:6.2f} -> {L[-1]['e']:6.2f}  {' '.join(w['w'] for w in L)[:70]}")
    print('voice', round(dur(os.path.join(work, 'voice.wav')), 2), 's')
