---
name: video-edit-kit
description: Local library for editing video ads, Reels, TikToks and Shorts (Facebook/Instagram creatives). 1,031 free CC0 sound effects (whooshes, transitions, pops, risers, impacts, dings, cash register, glitches, typing, UI clicks, stings) with a search-and-mix tool, a message-animation engine (arrows, rings, check/X, kinetic Hebrew text, counters, timers, price slams, stamps, benefit chips, CTA buttons, flashes, punch-zoom/shake), plus a reference library of open-source editing and Meta-ads skills. Use whenever the user sends a video to edit, asks for sound effects / SFX / transitions / animations / motion graphics / סאונד / אפקטים / מעברים / אנימציות, or wants an ad, reel or creative cut.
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

## Background music (video-kit/music: 44 CC0 tracks, 11 moods, -16 LUFS, beat maps)
`python3 video-kit/tools/music.py search <mood/words>` · `music.py fit <mood/track> <seconds> out.wav [--from-drop]`
(cuts on a bar line, 1.5 s fade ending exactly at the ad length). Every track has a cue file (`*.json`): bpm, beats, bars,
drops, breaks, intro_end, energy curve, to cut and land flashes on the beat.
Which mood for which ad:
| Ad | Mood | Tracks |
|---|---|---|
| Product demo, UGC "wow", offer, sale | upbeat / funk (start: instant) | upbeat/bouncing, upbeat/happy-dance, funk/breath, funk/make-money |
| Friendly UGC talk, lifestyle, voice-message feel | lofi / chill | lofi/2-hour-delay, lofi/something-in-the-air, chill/childhood |
| Problem / fear / "what's really happening" | dark / ambient (low) | dark/game-over-4, ambient/cave-5, ambient/cave-1 |
| Emotional regret / pain story | sad | sad/mixed-signals, sad/all-the-way-sad |
| Trendy reel, fast cuts, tech | hiphop / synthwave | hiphop/hard-mode, synthwave/50-over-the-speed-limit |
| Brand intro / logo / opener | intro | intro/beginning-7, intro/beginning-5 |
| Calm, premium, wellness | calm | calm/you-loved-me-once |
A problem→solution ad switches mood at the reveal flash (dark → upbeat). "instant" tracks have beat+melody from frame 1
(hooks); "builds" tracks start quiet. The full Alvana library (157 tracks, 15 moods) can be fetched on demand:
`node video-kit/skills-library/alvana-audio/tools/get.mjs search <words>` / `get <id>` (GitHub raw, no key).

## Background sound / ambience (not only hits)
Every shot gets the sound of its world, quietly (~-26 dB under the voice): water hiss under jet/flosser shots, a running
tap under a tap shot, bathroom/room tone, footsteps, door, paper, keyboard. Search: `sfx.py search ambience bed`,
`sfx.py search water`, `sfx.py search footsteps`… (`alvana/ambience/*` are seamless loops, `bed: true`).

## Message animations (video-kit/anim — renders transparent overlays, then composites)
Full reference: `video-kit/anim/README.md`. It has the types table, which message each type carries, the sound to pair with it, and the rules.

```bash
node video-kit/anim/anim.mjs still spec.json 2.3 look.png       # check one frame (then Read the png)
node video-kit/anim/anim.mjs compose ad.mp4 spec.json out.mp4   # overlay + punch/push/shake camera fx, keeps audio
python3 video-kit/tools/sfx.py mix out.mp4 sfx.json -o final.mp4  # sounds on the same timestamps
```

**Types:**
- arrow, ring, cross, check
- pop (kinetic words, `hl` yellow), highlight, bar (text-hook strip)
- counter, timer, price, stamp, chips
- emoji, sparkle, bubble, ba (before/after)
- cta, chev, lens, flash, dim

**Fx:** punch, push, shake.

**How to use them:**
- Start each element on its spoken word.
- One focal animation at a time.
- Every element gets a sound.
- Keep text in the top third or bottom fifth.
- No fake timers or prices: animate only true claims.

Always check a contact sheet of `still` frames before the full render; a full render takes ~35 s for 26 s of video.

Bigger GSAP motion graphics (reference) live in `skills-library/hyperframes-motion`. Animation principles, lower thirds and infographics are in `skills-library/motion-skills-iart`. Eased and GL xfade transitions are in `skills-library/xfade-easing`.

## Replacing the hook of an existing ad (user rules)
1. **No footage that already appears in the ad.**
   - Frame-match every library clip and source video against the ad. Normalised 18x32 grey thumbnails at 6 fps work; a median best match ≥ 0.86 means "used".
   - Also exclude other clips of the same people or source, not only the exact clip.
   - Take hook shots from *other* creatives.
2. **Few shots, held.** For a ~4 s hook, use 3 shots of ~1–1.5 s (one per idea), not 5 fast cuts. Move inside a shot with a slow push or pull instead of cutting.
3. **Keep the ad's own music under the new hook.**
   - Remove the voice from the old hook (`pip install "audio-separator[cpu]"`, model `UVR-MDX-NET-Inst_HQ_3.onnx`).
   - Lay the instrumental stretch that **ends exactly at the join**, so the music continues seamlessly into the ad.
   - Don't swap in new music.
4. **Background sound must fit the picture.**
   - Use the source clip's real sound when it has some (plier clicks, room tone).
   - Otherwise design one: a scrub texture for brushing, a wet slime for food. Keep it under the voice.
5. **A hook is built, not filled:**
   - A pattern-interrupt first frame (unusual image + punch-in).
   - The avatar.
   - A belief-breaking line (open loop).
   - **Proof on screen by ~3 s.**
   - End with a small music effect into the join (riser + soft hit + white flash).
6. **Match the ad's caption style exactly.** Use the anim `cap` type. Reframe shots so the action sits above the caption line.

## Levels (voice-led ads)
Voice ≈ -21 LUFS-short, music ≈ 10 dB under the voice (-31), SFX hits ≈ -38 average but peaks on the moment,
ambience -26 to -30, final master -14 LUFS / -1 dBTP. Never an effect louder than the voice; max 4-5 uses of the same sound.

## Skills catalog (downloaded 2026-12, 185 skills)
`video-kit/skills-library/CATALOG_2026-12.md` lists every new skill with what it does. Highlights:
* **On-screen effects / animation / demos**: `claude-editing-skills/` (88 motion-graphics skills: animated captions,
  highlight, circles, stickers, kinetic text, glitch, transitions), `motion-graphics-skills/` (launch video, motion effects,
  3D title, reel export), `bang-motion/` (HTML+GSAP openers, kinetic typography), `motion-video-kit/`.
* **Ads**: `remotion-ads/` (Reels/carousel ads), `inreels-ad-skills/` (UGC ads, static creatives), `ugc-reaction-studio/`
  (phone-real UGC reaction ads), `ai-video-marketing/` (hooks, UGC scripts), `ad-creative-evaluator/` (score an ad on an
  8-dimension rubric before delivery).
* **Editing pipelines**: `ai-video-editing-skills/` (41 skills: captions, pauses, b-roll), `favstash-video-editing/`,
  `video-agent-skills/`, `pro-video-editor/` (ffmpeg, hooks, pacing), `remotion-skill/`.
* **Audio**: `alvana-audio/` (skill + tools: search/get/mix with correct levels, cue/beat maps).
Tools inside these skills may need Node/Remotion/API keys; read their setup first and never run a third-party installer
without reason.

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
