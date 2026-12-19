# anim — message animations for video ads

Animated overlays that carry a message. Each one renders in headless Chromium (Playwright) as a transparent layer. It is then composited onto the footage with ffmpeg.

Everything is a pure function of time, so renders are frame-exact and repeatable. There is no CDN, GSAP or After Effects: only `runtime.js` and three OFL Hebrew fonts (Heebo, Rubik, Secular One).

```bash
node video-kit/anim/anim.mjs types                               # list element types
node video-kit/anim/anim.mjs still spec.json 2.3 look.png        # one frame, quick check
node video-kit/anim/anim.mjs render spec.json overlay.mov        # transparent overlay (qtrle argb; .webm = vp9 alpha)
node video-kit/anim/anim.mjs compose ad.mp4 spec.json out.mp4    # overlay + camera fx onto the video, keeps audio
#   --scale 0.5 for a fast preview render
```

Then add sound on the same timestamps:

```bash
python3 video-kit/tools/sfx.py mix out.mp4 sfx.json -o final.mp4
```

Finally normalise the mix to about −14 LUFS.

`examples/demo-spec.json` and `examples/demo-sfx.json` hold the 26 s demo with all types.

## Spec

```json
{"items": [{"type": "arrow", "t": 2.1, "dur": 2.0, "from": [0.12, 0.8], "to": [0.38, 0.55]}],
 "fx":    [{"type": "punch", "t": 0.0, "amount": 0.1}, {"type": "shake", "t": 4.35}]}
```

- `t` is the start time on the video timeline, in seconds. `dur` is the lifetime; it defaults to 1.6, and each item fades out over its last ~0.2 s.
- `at`, `from` and `to` are `[x, y]` as fractions of the frame (0..1).
- Sizes are in px of a 1080-wide frame, and scale with the video.
- Text is Hebrew RTL by default.
- **Timing:** start an element **on the spoken word**, at the word onset minus 0.04 s. Put its SFX at the same `t`, or at the moment it lands (a stamp hits, a price slams).

## Element types — what message each one carries

| type | message | key params | sound to pair |
|---|---|---|---|
| `pill` | modern Hebrew caption: white rounded box, bold black Heebo, `*keyword*` (+ trailing punctuation) in red; move `at` beside the subject per phrase | text, at, size, kw, bg, color, radius | — |
| `cap` | word-exact DR caption: whole line pops, white + thick black outline, `*keyword*` in yellow (Rubik 900, y≈0.70) | text, at, size, font, kw, stroke, fade | — |
| `arrow` | "look here": points at the problem/feature | from, to, bend, color, width, draw | `writing-scribble`, `adbertiser/scribble_1` |
| `ring` | marker circle around a spot (plaque, the jet, the detail) | at, r, ry, color | `writing-scribble` |
| `cross` | wrong / the old way fails (with a small shake) | at, size | `notification-error-soft` + `impact-light-hard` |
| `check` | right / solved / it works | at, size | `notification-success-sparkle` |
| `pop` | kinetic words popping one by one; `hl` = indexes of words in yellow (or `hlColor`) | text, at, size, hl, hlColor, stagger, box | `pop-large-in` on the key word |
| `highlight` | marker swipe behind one phrase: the takeaway | text, at, size, marker | `whoosh-medium-soft` |
| `bar` | headline strip / POV text-hook at the top | text, at, size, width, bg, color | `whoosh-fast-hard` |
| `counter` | number counts up (a rating, a %, a count) | from, to, decimals, prefix, suffix, label, count | `money-coin-drop`, ticks |
| `timer` | ring filling with seconds ("in N seconds") | secs, label, at, size, run | `time-countdown` (low) |
| `price` | old price struck through, new price slams in with a shake | old, now, cur, label | scribble, then `money-card-tap` on the slam |
| `stamp` | rubber stamp ("מומלץ", "חדש", "נמכר") | text, at, rot, color | `adbertiser/stamp`, `alvana/impact/classic-stamp` |
| `chips` | stacked benefit chips ✔ sliding in | items[], at (right edge), icon, stagger | `pop-large-in` per chip |
| `emoji` | emotion pop with a particle burst | char, at, size, burst | `pop-large-bubble` |
| `sparkle` | twinkles: clean, shiny, new | at, r, count | `shimmer-long-bright` (low) |
| `bubble` | speech bubble: inner voice or customer reaction | text, at, tail | `pop-large-bubble` |
| `ba` | before/after split labels with a divider | split, y, before, after | `adbertiser/swoosh_rise` |
| `cta` | pulsing button with a tapping finger | text, sub, at, color | `click-button-firm` per pulse |
| `chev` | chevrons down to the link/button | at, color | — |
| `lens` | magnifier ring (pair with a `punch` on the same spot) | at, r | `zip-in-soft` |
| `flash` | white flash on a reveal or beat drop | color, peak | `whoosh-fast-hard` |
| `dim` | vignette darkening to focus on the message | at, amount | — |

Camera `fx` are applied to the footage by `compose` through zoompan:

| fx | use | params |
|---|---|---|
| `punch` | quick zoom-in that settles: reveal, hook, a slam | t, amount (0.06–0.14), dur |
| `push` | slow push-in over a hold, instead of a cut (UGC style) | t, amount, dur, hold |
| `shake` | decaying jitter: impact, a "no!", a price slam | t, amount (px, 10–20), dur |

## Rules that make animations sell (not decorate)

1. **One message per moment.** Never two animated elements fighting. Labels and bars are the only things allowed to sit alongside a focal element.
2. **The animation repeats the word, it does not add a new idea.**
   - VO says "פלאק" → `ring` on the plaque.
   - VO says "לא מספיק" → `cross`.
   - VO says "תוך 30 שניות" → `timer`, but **only if the claim is true**.
3. **Hook (0–3 s):**
   - Use `bar` or `pop` for the text-hook (title formula, POV, callout) plus one `emoji`.
   - Add a `punch` on frame 0.
   - The proof shot gets a `ring` or `arrow` by ~2–4 s.
4. **Problem → solution turn:** use `cross`, `flash`, then `check` or `sparkle`. The contrast sells the change.
5. **Benefits:** use `chips`, 3 max, 3–4 words each (WIFM, not specs).
6. **Offer:**
   - `price` only with a real price and real compare-at.
   - `stamp` only for true labels.
   - **No fake timers or fake stock.**
7. **CTA:** use `cta` plus `chev` in the last 2–3 s, with the reason to act now (a true one).
8. **Keep the face and the product clear.** Place text in the top third or the bottom fifth. Keep the safe area off the right edge and bottom (Reels UI).
9. **Every element gets a sound** at its landing frame. Keep SFX around −38..−32 dB under the VO, louder for slams.
10. **Rhythm:** a new visual event every 2–3 s. Hold an element 1.2–2.2 s, long enough to read.

## Transitions between shots

- ffmpeg has `xfade` built in: fade, wipeleft, slideup, circleopen, radial, pixelize, zoomin, hblur and others. Example: `xfade=transition=slideleft:duration=0.25:offset=4.75`.
- `../skills-library/xfade-easing/` adds eased custom expressions and ported GL transitions for stock ffmpeg; see `expr/*-script.txt`.
- `../skills-library/ffmpeg-transitions/` is a small TS helper that concatenates clips with xfade.
- For whip, flash and zoom-blur cuts in an ad, prefer a hard cut plus `flash`/`punch` plus a whoosh. Keep transitions short (0.15–0.3 s) so they don't slow the ad.

## Bigger motion graphics (reference)

- `../skills-library/hyperframes-motion/` covers HTML+GSAP templates: kinetic typography, product reveal, flash-sale ad, 3D camera, glitch and light-leak.
- `../skills-library/motion-skills-iart/` covers animation principles and easing curves, animated infographic, chart animation, lower thirds, talking-head b-roll, explainer video and motion art-direction.

Their GSAP templates need GSAP from npm or a CDN at render time. The GSAP licence is free but not MIT, so it is not vendored here.

Licences: the code here is MIT. Fonts are SIL OFL 1.1 (`fonts/OFL-*.txt`). The copied skills keep their own MIT `LICENSE` files.
