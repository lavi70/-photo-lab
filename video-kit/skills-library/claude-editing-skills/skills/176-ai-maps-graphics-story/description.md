# 176 · Maps Graphics Story

| P-ID | Name | Required | Default | Type | Where |
|---|---|---|---|---|---|
| P0 | Output | no | render | render or script | render = finished MP4; script = script and graphics plan |
| P1 | Topic | no | Claude picks a "the difference between ..." topic | text | script.txt lines |
| P2 | Length | no | about 60 s | duration, 40-90 s | script.txt |
| P3 | Narrator voice | no | en-US-AndrewNeural | edge-tts voice, or your own MP3 | run.sh voice argument |
| P4 | Region colours | no | chosen per region | colours | story.js regions |

## What you get

**render:** a 1080×1920 MP4 at 30 fps: a satellite map, a flying camera, regions lighting up country by country, titles, tags,
charts and callouts, narration with captions, music and sound effects mixed to -14 LUFS, plus the script.
**script:** the script and a beat-by-beat graphics plan, without rendering.

## How it works

1. Claude writes and fact-checks the script and confirms it with you.
2. It writes `story.js`: where the camera flies, which countries light up on which word, and every graphic.
3. `voice.py` times every word (draft voice or your recording), `render.mjs` draws each frame in headless Chrome,
   `mix.py` adds music and sound. Needs node, python, ffmpeg and Chrome; no video model or credits.
