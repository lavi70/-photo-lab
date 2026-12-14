#!/usr/bin/env python3
"""Narration and word timings for one reel.  Usage: voice.py reels/<slug> <work-dir>
Writes voice.wav, timeline.json ({duration, lines:{id:{start,end}}, words}) and captions.json in the work dir."""
import asyncio, json, re, subprocess, sys
from pathlib import Path
import edge_tts, numpy as np

SR = 48000


async def say(text, voice, rate, pitch="+0Hz"):
    audio, words = b"", []
    async for m in edge_tts.Communicate(text, voice=voice, rate=rate, pitch=pitch, boundary="WordBoundary").stream():
        if m["type"] == "audio": audio += m["data"]
        elif m["type"] == "WordBoundary": words.append([m["offset"] / 1e7, (m["offset"] + m["duration"]) / 1e7])
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", "-", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], input=audio, capture_output=True, check=True).stdout
    return np.frombuffer(pcm, np.float32), words


async def main():
    reel, work = Path(sys.argv[1]), Path(sys.argv[2]); work.mkdir(parents=True, exist_ok=True)
    s = json.load(open(reel / "script.json")); t = s.get("lead", 0.2)
    chunks, lines, words = [np.zeros(int(t * SR), np.float32)], {}, []
    for ln in s["lines"]:
        if ln.get("at") is not None and ln["at"] > t + 1e-3:  # optional fixed start time (to match a reference beat): pad with silence
            chunks.append(np.zeros(int((ln["at"] - t) * SR), np.float32)); t += int((ln["at"] - t) * SR) / SR
        elif ln.get("at") is not None and ln["at"] < t - 0.05: print(f'line {ln["id"]} starts {t - ln["at"]:.2f} s late')
        a, w = await say(ln["text"], s["voice"], s.get("rate", "+0%"), s.get("pitch", "+0Hz"))
        tok = ln["text"].split()
        if "cap" in ln or len(tok) != len(w):  # captions in another script (e.g. Roman Hinglish over a Devanagari voice): spread the words over the line by length
            tok = ln.get("cap", ln["text"]).split(); b0, e0 = w[0][0], w[-1][1]; L = [len(x) + 2 for x in tok]; c = np.cumsum([0] + L) / sum(L)
            w = [[b0 + (e0 - b0) * c[i], b0 + (e0 - b0) * c[i + 1]] for i in range(len(tok))]
        loud = np.where(np.abs(a) > 0.012)[0]; i0 = max(0, loud[0] - int(.02 * SR)); i1 = min(len(a), loud[-1] + int(.06 * SR))
        a = a[i0:i1]; off = i0 / SR
        lines[ln["id"]] = {"start": round(t, 3), "end": round(t + len(a) / SR, 3)}
        words += [{"w": x, "s": round(t + b - off, 3), "e": round(t + e - off, 3), "line": ln["id"]} for x, (b, e) in zip(tok, w)]
        g = ln.get("gap", 0.0 if "at" in ln else 0.08); chunks += [a, np.zeros(int(g * SR), np.float32)]; t += len(a) / SR + int(g * SR) / SR
    if s.get("end", 0) > t: chunks.append(np.zeros(int((s["end"] - t) * SR), np.float32)); t += int((s["end"] - t) * SR) / SR  # optional total length
    v = np.concatenate(chunks)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", str(work / "voice.wav")], input=v.tobytes(), check=True)
    # captions: 1 to 3 words, never across a line or a sentence ("captions": "word" in script.json = one word, a short
    # function word rides with the next word, like the one-word caption style)
    caps, cur, one = [], [], s.get("captions") == "word"
    SHORT = {"a", "an", "the", "his", "her", "its", "to", "of", "in", "on", "was", "and", "but", "so", "it", "he", "they", "we", "i", "my", "for", "by", "at", "is", "it's", "he's"}
    for k, w in enumerate(words):
        cur.append(w); nxt = words[k + 1] if k + 1 < len(words) else None
        if one and nxt and nxt["line"] == w["line"] and len(cur) == 1 and w["w"].lower() in SHORT and not re.search(r"[.,:?!]$", w["w"]): continue
        if (one and len(cur) >= 1) or len(cur) == 3 or len(" ".join(x["w"] for x in cur)) > 13 or re.search(r"[.,:?!]$" if one else r"[.,]$", w["w"]) or not nxt or nxt["line"] != w["line"]:
            caps.append({"t": (lambda x: x if one else re.sub(r"[.,]$", "", x))(" ".join(x["w"] for x in cur)), "s": cur[0]["s"], "e": cur[-1]["e"]}); cur = []
    for a, b in zip(caps, caps[1:]): a["e"] = b["s"] if b["s"] - a["e"] < .75 else a["e"] + .4
    caps[-1]["e"] += .9
    json.dump(caps, open(work / "captions.json", "w")); json.dump({"duration": round(t, 3), "lines": lines, "words": words}, open(work / "timeline.json", "w"), indent=1)
    print(round(t, 2), "s", {k: x["start"] for k, x in lines.items()}); print(" | ".join(c["t"] for c in caps))


asyncio.run(main())
