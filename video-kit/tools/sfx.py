#!/usr/bin/env python3
"""SFX helper for the video-kit sound library (Python 3 stdlib + ffmpeg).

  python3 video-kit/tools/sfx.py index                 # rebuild video-kit/sfx/index.json
  python3 video-kit/tools/sfx.py search whoosh fast     # find sounds (all words must match)
  python3 video-kit/tools/sfx.py play-sheet out.wav whoosh   # audition: matches back to back
  python3 video-kit/tools/sfx.py mix in.mp4 plan.json -o out.mp4

plan.json:
  {"sfx_gain_db": -6, "duck_db": 0, "music": null,
   "events": [{"sound": "whoosh-fast-hard", "at": 1.20, "gain_db": 0},
              {"sound": "adbertiser/pop_bubble_1", "at": 2.05}]}

"at" is the moment on the video timeline the sound should MEET (a cut, a pop-in).
The sound's sync point (sfx-kit "sync.at"; else its loudness peak) is placed there,
so whooshes peak on the cut and risers end on the reveal.
"""
import json, os, subprocess, sys, struct, wave, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SFX = os.path.join(ROOT, "sfx")
INDEX = os.path.join(SFX, "index.json")


def build_index():
    out = []
    kit = json.load(open(os.path.join(SFX, "sfx-kit", "sounds.json")))
    for s in kit["sounds"]:
        out.append({
            "id": s["id"], "pack": "sfx-kit", "category": s["category"],
            "file": os.path.join("sfx-kit", s["file"]), "duration": s["duration"],
            "sync": s["sync"]["at"], "desc": s["description"],
            "tags": s.get("tags", []) + [u.lower() for u in s.get("use_for", [])],
            "avoid": s.get("avoid_for", []), "under_vo_db": s.get("under_voiceover_db"),
        })
    for s in json.load(open(os.path.join(SFX, "adbertiser", "catalog.json"))):
        out.append({
            "id": "adbertiser/" + s["name"], "pack": "adbertiser", "category": s["category"],
            "file": os.path.join("adbertiser", s["file"]), "duration": s["duration"],
            "sync": None, "desc": s.get("description", ""), "tags": s.get("tags", []),
        })
    al = os.path.join(SFX, "alvana", "index.json")
    if os.path.exists(al):
        for s in json.load(open(al))["sfx"]:
            out.append({
                "id": "alvana/" + s["id"].split("/", 1)[1], "pack": "alvana", "category": s.get("cat", ""),
                "file": os.path.join("alvana", s["file"]), "duration": s.get("dur"),
                "sync": s.get("peak"), "desc": " ".join(s.get("tags", [])) + (" (ambience bed, loops)" if s.get("bed") else ""),
                "tags": s.get("tags", []) + [s.get("cat", "")],
            })
    kdir = os.path.join(SFX, "kenney")
    for cat in sorted(os.listdir(kdir)):
        p = os.path.join(kdir, cat)
        if not os.path.isdir(p):
            continue
        for dp, _, fs in sorted(os.walk(p)):
          for f in sorted(fs):
            if f.endswith(".ogg"):
                name = f[:-4]
                rel = os.path.relpath(os.path.join(dp, f), SFX)
                out.append({
                    "id": f"kenney/{cat}/{name}", "pack": "kenney", "category": cat,
                    "file": rel, "duration": None,
                    "sync": None, "desc": f"{cat.replace('-', ' ')}: {name}", "tags": [cat, name],
                })
    json.dump(out, open(INDEX, "w"), ensure_ascii=False, indent=0)
    print(f"indexed {len(out)} sounds -> {INDEX}")


def load():
    if not os.path.exists(INDEX):
        build_index()
    return json.load(open(INDEX))


def find(idx, sid):
    for s in idx:
        if s["id"] == sid or s["id"].split("/")[-1] == sid:
            return s
    sys.exit(f"unknown sound: {sid} (try: sfx.py search ...)")


def search(words):
    words = [w.lower() for w in words]
    hits = []
    for s in load():
        hay = " ".join([s["id"], s["category"], s["desc"], " ".join(s["tags"])]).lower()
        if all(w in hay for w in words):
            hits.append(s)
    for s in hits:
        d = f'{s["duration"]:.2f}s' if s["duration"] else "   ?"
        print(f'{s["id"]:<48} {d:>6}  {s["category"]:<16} {s["desc"][:70]}')
    print(f"{len(hits)} match(es)", file=sys.stderr)
    return hits


def peak_time(path):
    """Loudest point of a sound, used as its sync point when the pack gives none."""
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", path,
                        "-ac", "1", "-ar", "8000", "-c:a", "pcm_s16le", t.name], check=True)
        w = wave.open(t.name)
        n = w.getnframes()
        data = struct.unpack(f"<{n}h", w.readframes(n))
        if not data:
            return 0.0
        i = max(range(n), key=lambda k: abs(data[k]))
        return i / 8000.0


def sync_of(s):
    if s["sync"] is not None:
        return s["sync"]
    return peak_time(os.path.join(SFX, s["file"]))


def has_audio(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries",
                        "stream=index", "-of", "csv=p=0", path], capture_output=True, text=True)
    return bool(r.stdout.strip())


def mix(video, plan_path, out):
    idx = load()
    plan = json.load(open(plan_path))
    base_gain = plan.get("sfx_gain_db", -6)
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", video]
    filt, labels = [], []
    n = 1
    if plan.get("music"):
        cmd += ["-stream_loop", "-1", "-i", plan["music"]]
        filt.append(f"[{n}:a]volume={plan.get('music_gain_db', -20)}dB,aformat=sample_rates=48000:channel_layouts=stereo[mus]")
        labels.append("[mus]")
        n += 1
    for k, e in enumerate(plan["events"]):
        s = find(idx, e["sound"])
        start = max(0.0, float(e["at"]) - sync_of(s))
        cmd += ["-i", os.path.join(SFX, s["file"])]
        ms = int(round(start * 1000))
        rate = e.get("rate")
        chain = f"[{n}:a]aformat=sample_rates=48000:channel_layouts=stereo"
        if rate:
            chain += f",asetrate={int(48000*rate)},aresample=48000"
        chain += f",volume={base_gain + e.get('gain_db', 0)}dB,adelay={ms}|{ms}[s{k}]"
        filt.append(chain)
        labels.append(f"[s{k}]")
        n += 1
    if has_audio(video):
        filt.append("[0:a]aformat=sample_rates=48000:channel_layouts=stereo[v0]")
        labels.insert(0, "[v0]")
    if not labels:
        sys.exit("nothing to mix")
    filt.append("".join(labels) + f"amix=inputs={len(labels)}:duration=first:normalize=0,"
                "alimiter=limit=0.89[aout]" if has_audio(video) else
                "".join(labels) + f"amix=inputs={len(labels)}:normalize=0,alimiter=limit=0.89[aout]")
    cmd += ["-filter_complex", ";".join(filt), "-map", "0:v", "-map", "[aout]",
            "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", out]
    subprocess.run(cmd, check=True)
    print("wrote", out)


def play_sheet(out, words):
    hits = search(words)[:40]
    if not hits:
        return
    lst = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False)
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y"]
    parts = []
    for i, s in enumerate(hits):
        cmd += ["-i", os.path.join(SFX, s["file"])]
        parts.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad=pad_dur=0.4[a{i}]")
    parts.append("".join(f"[a{i}]" for i in range(len(hits))) + f"concat=n={len(hits)}:v=0:a=1[o]")
    cmd += ["-filter_complex", ";".join(parts), "-map", "[o]", out]
    subprocess.run(cmd, check=True)
    print("wrote", out)


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help"):
        print(__doc__)
    elif a[0] == "index":
        build_index()
    elif a[0] == "search":
        search(a[1:])
    elif a[0] == "play-sheet":
        play_sheet(a[1], a[2:])
    elif a[0] == "mix":
        o = a[a.index("-o") + 1] if "-o" in a else "out.mp4"
        mix(a[1], a[2], o)
    else:
        print(__doc__)
