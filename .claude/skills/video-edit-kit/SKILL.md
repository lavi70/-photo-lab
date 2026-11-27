---
name: video-edit-kit
description: Local library for editing video ads, Reels, TikToks and Shorts (Facebook/Instagram creatives). 1,031 free CC0 sound effects (whooshes, transitions, pops, risers, impacts, dings, cash register, glitches, typing, UI clicks, stings) with a search-and-mix tool, plus a reference library of open-source editing and Meta-ads skills. Use whenever the user sends a video to edit, asks for sound effects / SFX / transitions / סאונד / אפקטים / מעברים, or wants an ad, reel or creative cut.
---

# Video edit kit

Everything lives in `video-kit/` at the repo root. Run tools from the repo root.

## Sound effects (1,031 sounds, all CC0: free for commercial use, no credit needed)

| Pack | Folder | Count | Best for |
|---|---|---|---|
| SFX Kit | `video-kit/sfx/sfx-kit/` | 320 | Best metadata: each sound has a sync point, use_for/avoid_for, level. Start here. Read `GUIDE.md` (moment → sound table) and `catalogue.md`. |
| Adbertiser | `video-kit/sfx/adbertiser/` | 408 | Made for Reels/TikTok ads: whoosh, transition, pop, ding, social (like/follow/message), money, glitch, cartoon, crowd, stinger, alert, camera |
| Kenney | `video-kit/sfx/kenney/` | 303 | UI clicks, digital, casino, RPG, short jingles (.ogg) |

Tool: `video-kit/tools/sfx.py` (Python stdlib + ffmpeg)

```bash
python3 video-kit/tools/sfx.py search whoosh fast        # all words must match
python3 video-kit/tools/sfx.py search cash
python3 video-kit/tools/sfx.py play-sheet /path/sheet.wav pop   # matches back to back, for the user to audition
python3 video-kit/tools/sfx.py mix in.mp4 plan.json -o out.mp4
```

`plan.json`: `{"sfx_gain_db": -6, "music": null, "events": [{"sound": "whoosh-fast-hard", "at": 1.2, "gain_db": 0, "rate": 1.0}]}`.
`at` = the moment on the timeline the sound should MEET (the cut, the pop-in). The tool aligns the sound's
sync point (sfx-kit `sync.at`, else its loudest peak) to it, so whooshes peak on the cut and risers end on the reveal.
Ids: sfx-kit ids bare (`riser-2s-soft`), others prefixed (`adbertiser/pop_bubble_1`, `kenney/ui-sounds/click1`).
The video stream is copied untouched; only audio is re-encoded. For a full edit (cuts, captions, zooms) render
the picture first, then mix SFX last.

## Mixing rules of thumb
- SFX sit ~15-20 dB under the voice; under speech use the soft variants (`under_voiceover_db` in sounds.json).
- Whoosh/swish: peak on the cut. Riser: ends on the reveal, then a hit or shimmer. Pop: on the frame text appears.
- Do not stack more than 2 SFX at once; not every cut needs a sound. Vary sounds (don't reuse the same whoosh 10x).
- Final master for Reels/TikTok: about -14 LUFS integrated, true peak ≤ -1 dBTP.

## Short-form ad rules (from the skill library)
- Hook in the first 1-3 s (on-screen line ≤ 6 words); product or key claim by 3 s.
- Something changes every 1.5-4 s: cut, punch-in, B-roll, text pop, transition.
- 9:16 1080x1920. Keep text inside the TikTok+Reels safe zone: x 65-940, y 269-1248.
- Captions: 1-3 words per phrase, word-timed, max 2 lines.
- End on one clear CTA in the last 2-3 s. No fake testimonials, no unsupported claims.

## Skill library (reference: read the relevant SKILL.md when the task matches)
`video-kit/skills-library/`:
- `herk-edit-kit/` (MIT): `short-form-edit`, `short-form-video`, `edit-video`, `cut-silences`, `cut-mistakes`, `video-storytelling`, `style-library`, plus `docs/EDITING-PLAYBOOK.md`, `docs/SHORT-FORM.md`.
- `master-skills/edit/` (MIT): talking-head workflow + working tools in `tools/` (`deadspace.py` silence/filler cuts, `captions.py` .srt/.ass, `probe.py`, `stopmotion.py`). `virality/` for hooks.
- `vidmoat/` (text CC-BY-4.0, scripts Apache-2.0): ~30 specialist briefs: `ugc-creator`, `pacing`, `beat-sync`, `speed-ramps`, `music-montage`, `trailer-editor`, `dead-air-cleanup`, `editing-glossary`...
- `adbertiser-istayle/` (MIT): 150+ named ad styles (paper cutout, kinetic text, price slam, text behind subject...) rendered with Remotion; needs Node + setup.
- `instagram-agent/` (MIT): `ig-reel`, `ig-viral`, `ig-caption`, `ig-carousel`, `ig-story`...
- `meta-ads/` (MIT): `meta-ads-creative-ranker`, `meta-ad-copy-writer`, `meta-ad-specs-checker`, `meta-ad-rejection-fixer`, audiences, scaling...

These are reference text: tools inside them may need API keys or installs; ask before installing anything.
For Hebrew UGC ads, the user's own `video-ad-editor` skill (if available) takes precedence; use this kit for its sounds.

## Video types, brief and style words
Read `video-types.md` (next to this file) for anything that is not a plain SFX job: the 5 video types (motion graphics,
camera/talking head, cinematic, mockup, avatar) and how to build each, the 5-point brief (type, message, goal, audience,
audio), approval of the script before a long render, the style "magic words" (kinetic typography, technical drawing,
pseudo-3D, one-shot camera, cinematic finish, match cut, beat-synced) and the learning loop (write every praise and
correction from the user into the skill).

## You cannot watch or listen
Probe with ffprobe, extract frames (`ffmpeg -vf fps=2` / contact sheets), transcribe if whisper is available,
and say plainly what you checked.
