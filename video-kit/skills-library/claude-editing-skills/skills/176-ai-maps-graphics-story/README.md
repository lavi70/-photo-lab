# 176 · Maps Graphics Story

## Results

**Viral-style map explainer Shorts, rendered by Claude.** A satellite world map with one camera that flies smoothly between
countries. Regions flash white and fill with colour country by country, exactly when the narrator names them. Big zoom titles, a
"?" tease, slice lines, a ranked chart with continent shapes, counters, person icons, circles, arrows, cartoon eyes and a cloud
fly-through land on the words. No video model and no credits: Claude writes and fact-checks the script, times every graphic to the
voice, adds music and sound, and hands back the MP4.

![Maps Graphics Story demo](https://raw.githubusercontent.com/pihu26112005/motion-graphics-skills-media/main/gifs/176-ai-maps-graphics-story.gif)

**Format:** 9:16, 1080×1920, 30 fps · 40-90 s · demo: "Europe's regions, the UN way" (65 s)

## The reel

The hook gives a place and a number, the tease asks what people get wrong, and then the map settles it region by region and ends on
a twist and "Now you know". The camera never stops, captions run low on the screen, and each graphic has its own sound.

**Give it:** a geography topic (or say "decide"), a length, and a voice (the free draft voice, or your own recording of the script).

**What you get back:** the finished MP4, its script and sources, and a caption. Or, in script mode, the script and a beat-by-beat
graphics plan.

**What's inside:**
- [SKILL.md](SKILL.md): how Claude writes, builds, checks and delivers the reel.
- [system.md](system.md): the script formula, the look, every graphic and the QA gate.
- [description.md](description.md): the parameter table.
- [engine/](engine/): the renderer (canvas + d3-geo in headless Chrome), voice timing, music and sound, `setup.sh` and `run.sh`.
- [engine/example/](engine/example/): the demo reel to copy (`script.txt` + `story.js`).

Map data is downloaded by `setup.sh`: NASA Blue Marble (public domain) and Natural Earth countries via world-atlas (public domain /
ISC). Needs node 18+, python 3.10+, ffmpeg and Google Chrome. The 65 s demo renders in about 6 minutes on a laptop.
