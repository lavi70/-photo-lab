#!/usr/bin/env python3
"""Background music for ads (video-kit/music, CC0, -16 LUFS, beat maps from Alvana Audio).

  python3 video-kit/tools/music.py list                       # all tracks: mood, bpm, intensity, start
  python3 video-kit/tools/music.py search upbeat instant       # words must all match (mood/tags/title/intensity/start)
  python3 video-kit/tools/music.py fit upbeat/bouncing 29.5 out.wav [--from-drop] [--db -14]
      cuts the track to the ad length ON A BAR LINE (never mid-phrase), 1.5 s fade-out ending exactly at the length.
      --from-drop starts at the first drop (for music-only reels that must hit hard from frame 1).

Levels under a voice-over: music about 10 dB under the voice (voice -21, music -31 RMS), final mix -14 LUFS.
"start: instant" tracks have melody+beat from the first second: right for hooks. "builds" tracks start quiet.
The full library (157 tracks, 15 moods) can be fetched on demand: see skills-library/alvana-audio/USAGE.md.
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MUS = os.path.join(ROOT, "music")


def tracks():
    return json.load(open(os.path.join(MUS, "index.json")))["tracks"]


def show(t):
    return f"{t['id'].split('/', 1)[1]:<34} {t['mood']:<10} {round(t['bpm']):>4} bpm  {t['intensity']:<5} {t['start']:<8} {int(t['dur']):>4}s  {','.join(t.get('tags', []))[:40]}"


def find(tid):
    for t in tracks():
        if t["id"].endswith(tid) or t["id"].split("/", 1)[1] == tid:
            return t
    sys.exit(f"unknown track {tid}")


def fit(tid, length, out, from_drop=False, db=None):
    t = find(tid); cues = json.load(open(os.path.join(MUS, t["cues"])))
    bars = cues.get("bars") or []
    start = 0.0
    if from_drop and cues.get("drops"):
        d0 = cues["drops"][0]; start = d0 if isinstance(d0, (int, float)) else d0.get("t", d0.get("start", 0))
        start = max([b for b in bars if b <= start] or [start])
    end = start + length
    # land the fade on a bar line close to the end (prefer the bar just after the end, max +2 s)
    after = [b for b in bars if end <= b <= end + 2]
    fade_end = length
    fade = 1.5
    af = f"atrim=start={start}:duration={length + (after[0] - end if after else 0)},asetpts=PTS-STARTPTS"
    af += f",atrim=duration={length},afade=t=out:st={max(0, length - fade)}:d={fade}"
    if db is not None:
        af += f",volume={db}dB"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(MUS, t["file"]), "-af", af, "-ar", "48000", "-ac", "2", out], check=True)
    print(f"wrote {out}: {t['id']} from {start:.2f}s, {length:.2f}s, fade {fade}s")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help"):
        print(__doc__)
    elif a[0] == "list":
        for t in tracks(): print(show(t))
    elif a[0] == "search":
        w = [x.lower() for x in a[1:]]
        for t in tracks():
            hay = " ".join([t["id"], t["title"], t["mood"], t["intensity"], t["start"], " ".join(t.get("tags", []))]).lower()
            if all(x in hay for x in w): print(show(t))
    elif a[0] == "fit":
        db = float(a[a.index("--db") + 1]) if "--db" in a else None
        fit(a[1], float(a[2]), a[3], "--from-drop" in a, db)
