---
name: "176-ai-maps-graphics-story"
description: "Writes and renders a finished vertical map explainer short in the style of viral geography Shorts: a satellite world map, one camera that flies smoothly between countries, regions that flash white then fill with colour, country names popping in as the narrator says them, coloured region tags, big zoom titles, a '?' tease, slice lines, a ranked chart with continent shapes, counters, person icons, circles, arrows, cartoon eyes and a cloud fly-through, with captions, music and sound. Claude writes the script, times every graphic to the voice (a neural voice or the user's own recording) and delivers an MP4. Use when the user wants a geography, map, borders, regions, countries or 'the difference between' explainer, a world-map short, or a map animation, made without any video model."
---

# 176 · Maps Graphics Story

Job: turn a geography topic (or nothing) into a 40-90 s vertical map explainer. Everything is code: no video model, no credits.
`system.md` holds the script formula, the look, every graphic and the QA gate; `engine/example/` is a complete finished reel
("Europe's regions, the UN way") to copy from.

## Collect the inputs

Ask once, in one short message; if the user says to decide, decide everything.

1. Topic: a place and what to explain about it (default: Claude picks a "the difference between ..." topic with a twist).
2. Length: default about 60 s.
3. Voice: default `en-US-AndrewNeural` (free draft voice), or the user's own recording as an MP3 of the exact script.
4. Output: `render` (default, the finished MP4) or `script` (script plus the graphics plan only).

## 1. Write the script first

Follow system.md section 1. Check every fact (country lists, numbers) against a reliable source; say which. Show the user the
script and get a yes or edits before building. If the user will record their own voice, give them the script as paste-ready text.

## 2. Set up (once)

`cd <this skill>/engine && ./setup.sh` (add `--whisper` to time your own recording). Needs node 18+, python 3.10+, ffmpeg, Google Chrome.
It downloads the public-domain map data (NASA Blue Marble, Natural Earth countries).

## 3. Build the reel

Copy `engine/example` to `engine/reels/<slug>`, write `script.txt` (one sentence per row, `id | text`) and `story.js`
(camera keys, regions, graphics; system.md sections 2-4). All times come from the voice, so they follow any recording.

```
./run.sh reels/<slug> --preview                       # draft voice, half size: check timing
node render.mjs reels/<slug> reels/<slug>/work still 1,8.5,20   # full-size stills: check every beat
./run.sh reels/<slug> [voice.mp3]                     # the finished reel -> reels/<slug>/<slug>.mp4
```

A region far from Europe looks softer when zoomed close: add a sharp layer once with `tools/fetch_map.py --hires` (README).

## 4. Deliver

The MP4 path and length, the script, the sources of the facts, and a ready-to-post caption. If the user chose `script`, deliver
the script and a beat-by-beat graphics plan instead.

## Rules

- Original scripts and wording; facts checked; no logos, flags or images copied from other videos.
- Name countries only when the voice says them; the camera always moves; captions stay readable.
- Never claim a render finished unless the MP4 exists and you looked at a contact sheet of it (system.md section 6).
