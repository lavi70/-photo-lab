# Maps Graphics Story: the system

A narrated geography explainer on a satellite map. One camera flies between places, regions light up country by country as the
narrator names them, and graphics pop on top. Everything is code: canvas in headless Chrome (d3-geo for the shapes), edge-tts
or a recording for the voice, synthesised music and sound.

## 1. The script

- **Formula** (what makes these Shorts work):
  1. **Hook (0-3 s):** the place and one number ("Europe has forty-four countries").
  2. **Tease (3-8 s):** two or three questions people get wrong, each shown as a graphic (a giant title, a red region with "?").
  3. **Promise:** "Let's settle it."
  4. **One context beat:** a chart or a population counter.
  5. **The regions, one by one:** name the region, then its countries in a natural order, west to east or north to south.
  6. **Twist:** something surprising about the categories (a region that doesn't officially exist, an odd exception).
  7. **"Now you know"** over the whole map.
- Plain spoken English, 8-25 words per line. 140-200 words is about 55-70 s.
- Every claim must be checkable. Prefer official lists (for example UN M49 for regions) and say which list you use. No guesses.
- `script.txt`: one sentence per row, `id | text`. Ids are short words used for timing (`hook`, `north`, `twist`).

## 2. The look (keep it)

- **Basemap:** satellite terrain, Mercator, teal-green ocean, thin white country borders, light vignette. Summer imagery, not snow.
- **Select:** a country flashes white (about 0.3 s), then fills with the region colour at about 75 % opacity, so the terrain still
  shows. The region gets a bright outline in a lighter shade of its colour.
- **Colours per region:** strong and distinct (blue, green, yellow, red, cyan, orange, purple). Dark text on yellow.
- **Labels:** white bold sans with a soft shadow, popping in with a small overshoot on the spoken word.
- **Tags:** rounded box in the region colour, pinned near the region inside the camera view.
- **Captions:** small white text, 2-4 words, about 70 % down the screen.
- **Motion:** the camera never stops; it drifts between moves. Big jumps use `fly: true` (zoom out and back in); scene changes use
  `blur: true` (zoom-blur whoosh). Something new on screen at least every second.

## 3. story.js

```js
export default (T) => ({          // T('line'), T('line', .4), T('line.3'), T.w('line', 'word'), T.end('line')
  cam: [{ at: 0, lon: 16, lat: 53, span: 62 }, { at: T('north', -.2), lon: 12, lat: 62, span: 46, dur: 1.1 }],
  regions: [{ countries: NORTH, color: '#2f8fe0', at: T('north', .3), tag: { text: 'Northern Europe', lon: 2, lat: 66 },
              labels: [{ name: 'Norway', at: T.w('north', 'Norway') }] }],
  fx: [{ type: 'title', text: 'Europe', at: .15, end: 1.2, from: 'big' }],
});
```
- `span` = degrees of longitude across the screen (60 = a continent, 20 = a few countries, 8 = a small country).
- A region's countries fill when their label pops. Countries the voice doesn't name fill when the region starts.
- Country names follow Natural Earth short names ("Bosnia and Herz.", "Macedonia", "Czechia", "N. Cyprus"). `node render.mjs <reel> <work> names` lists them all.

## 4. Graphics (`fx[]`, each with `at` and `end`)

`title` (big word; `from: 'big'` zooms out of the screen) · `question` ("?" on a place) · `slice` (white cut lines) · `tag` ·
`chart` (full-screen ranked list on a blue grid, with each row's satellite-textured shape: `continent` or `countries`) ·
`people` (person icons across countries) · `counter` (counts up) · `circle` (drawn around a place) · `arrow` (curved, between two
places) · `eyes` (cartoon eyes looking around) · `clouds` (fly-through with floating words) · `flash` · `image` (your own drawing
function). Each graphic triggers its own sound: whoosh, pop, tick, boom, slice, bubbles, count, boing.

## 5. Sound

`mix.py`: the voice, a light synthesised music bed (it dips under speech), and the graphics' sound cues. Output: -14 LUFS.
`--music 0..1` and `--sfx 0..1` change the levels.

## 6. QA gate (before calling a reel done)

1. The script was confirmed and its facts checked; the voice says the script exactly (the whisper match prints "matched N/N").
2. Stills at every beat: labels readable, tags inside the frame, nothing hidden under captions, each region lit on its words.
3. The MP4 exists, its length matches the voice plus about 1 s, and you looked at a 2 fps contact sheet:
   `ffmpeg -i reel.mp4 -vf "fps=2,scale=150:-1,tile=15x10" -frames:v 1 sheet.jpg`.

## Gotchas

- `voice.py` without an MP3 needs internet (edge-tts). With an MP3 it needs faster-whisper (`setup.sh --whisper`).
- A tag outside the view of its camera key is cut off: check stills.
- Small countries (Monaco, Malta) are only a few pixels wide until `span` is under about 12: circle them, or zoom in.
