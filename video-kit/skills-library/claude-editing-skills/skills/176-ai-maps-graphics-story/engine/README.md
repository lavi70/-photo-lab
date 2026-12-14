# maps-graphics-story

Vertical (1080x1920, 30 fps) **map explainer shorts**: a satellite map, one camera that flies between countries, regions that flash white then fill with colour, country names popping in as they are spoken, tags, titles, charts, counters, arrows, circles, cartoon eyes, a cloud fly-through, captions, and synthesised music and sound effects.

Modelled on the viral geography Shorts format. Everything is drawn in code from public map data. No footage, logos or images are taken from any video.

## Make a short
```bash
./setup.sh                                   # once: npm package + map data (about 20 MB, see Data)
./run.sh reels/<slug>                        # draft voice (free, edge-tts)
./run.sh reels/<slug> my-voice.mp3           # your own voice (e.g. ElevenLabs): word times found by whisper
./run.sh reels/<slug> --preview              # half size, fast, for checking timing
```
Output: `reels/<slug>/<slug>.mp4`. Work files go in `reels/<slug>/work/`; delete it when you're done.

A reel folder needs two files:
- **`script.txt`**: one spoken sentence per row, `id | text`. Ids are how `story.js` times things.
- **`story.js`**: what happens and when. It exports `(T) => ({ cam, regions, fx })`, where `T` gives times from the voice:
  - `T('north')`: start of line `north`
  - `T('north', .4)`: 0.4 s after that
  - `T('north.3')`: word 3 of that line
  - `T.w('north', 'Baltic')`: the first word in that line starting with "Baltic"
  - `T.end('north')`: end of that line

  Times follow the voice automatically, so a new recording needs no edits.

Start from `example/` (Europe's regions). Copy it to `reels/<new-slug>/` and change the script and the story.

## story.js pieces
| Piece | What | Key fields |
|---|---|---|
| `cam[]` | Camera keys. Moves are eased; between moves the camera keeps drifting slowly | `at, lon, lat, span` (degrees of longitude across the screen), `dur`, `fly` (zoom out and back in, for big jumps), `blur` (zoom-blur whoosh), `cut`, `drift` |
| `regions[]` | Countries that flash white and fill with a colour, with outline and labels | `countries[]`, `color`, `at`, `until`, `fill` (opacity), `labels[]` (`{name, at}`; a country fills when its label pops; `pop:false` to only label it), `tag` (`{text, lon, lat, at}` or `{x, y}`) |
| `fx[]` type `title` | Big word; `from:'big'` zooms out of the screen | `text, size, color, stroke, x, y` |
| `question` | Bobbing "?" | `lon, lat` or `x, y` |
| `slice` | White cut lines | `lines: [[x1,y1,x2,y2]]` in 0..1 |
| `tag` | Coloured name box | `text, color, ink, lon, lat` or `x, y` |
| `chart` | Full-screen ranked list on a blue grid, with each row's satellite-textured shape | `title, items: [{label, value, continent \| countries, hi}]`, `step` |
| `people` | Person icons popping across countries | `countries, bbox, n, spread` |
| `counter` | Number counting up | `value, from, suffix, label, format` |
| `circle` | Circle drawn round a place | `lon, lat, r` (degrees) |
| `arrow` | Curved arrow | `from: [lon, lat], to: [lon, lat], bend` |
| `eyes` | Cartoon eyes looking around | `lon, lat` |
| `clouds` | Fly through clouds with floating words | `words[]` |
| `flash` | White flash | |
| `image` | Your own drawing function | `draw(g, helpers)` |

Every fx has `at` and `end`, and optionally `out` (fade time) and `sound` (to replace its default sound cue). Country names follow the map data (Natural Earth short names): run `node render.mjs <reel> <reel>/work names` to list them, or use the aliases in `lib/map.js` (e.g. "North Macedonia" → "Macedonia").

## Checking
```bash
node render.mjs reels/<slug> reels/<slug>/work still 1,5.5,12      # full-size stills
.venv/bin/python tools/sheet.py sheet.jpg 7 250 reels/<slug>/work/still_*.jpg
```

## Data (downloaded by `tools/fetch_map.py`; not in git)
- **Basemap:** NASA Blue Marble Next Generation, July 2004, topography + bathymetry (public domain, NASA Earth Observatory). It's reprojected to Mercator and colour-graded to a brighter teal ocean. `base.jpg` covers the world; `hires-<name>.jpg` is an optional sharper region made from 21600 px tiles (`--hires B1,C1 --region=-32,70,25,75 --name europe`). Tiles: A1–D1 north, A2–D2 south, each 90° wide starting at 180°W.
- **Countries:** world-atlas 2.0.2 `countries-50m.json` (ISC, made from Natural Earth public-domain data).
- **Libraries:** d3 7.9.0, topojson-client 3.1.0 (ISC). **Font:** Inter (SIL Open Font License).

## Files
`render.mjs` (headless Chrome → frames → ffmpeg) · `lib/map.js` (all drawing) · `lib/page.html` · `lib/timing.js` · `tools/voice.py` (edge-tts or whisper alignment) · `tools/mix.py` (music bed, sound effects, -14 LUFS) · `tools/fetch_map.py` · `tools/sheet.py` · `setup.sh`, `run.sh`.
