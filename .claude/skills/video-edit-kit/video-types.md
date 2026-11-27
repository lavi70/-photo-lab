# Video types, the brief, and the "magic words"

Learned from a Hebrew tutorial on producing studio-level video with Claude Code (motion graphics, talking camera, cinematic,
mockup, avatar). This file turns it into working rules. For the user's Hebrew DR ads from a finished voice-over,
the DR ad skill (`dr-ad-video-editor`) wins over anything here.

## 1. The five main video types: what each needs and how to build it

| Type | What it is | How to build it here | What the user must supply |
|---|---|---|---|
| **Motion graphics** | Everything drawn in code: kinetic text, icons, charts, UI, shapes, transitions. No footage. | HyperFrames (HTML+GSAP) or Remotion (React) → render to MP4. References: `video-kit/skills-library/herk-edit-kit/` (hyperframes, motion), `adbertiser-istayle/` (150+ ad styles). | Message, brand colours, logo, fonts (put them in the project folder). |
| **Camera video (talking head)** | The user films himself; the edit adds cuts, captions, zooms, B-roll, graphics that illustrate each sentence. | `master-skills/edit/tools` (`deadspace.py` cuts silences/fillers, `captions.py` word-timed captions), then overlays and SFX. | The raw recording. |
| **Cinematic** | Ad-style film: AI-generated scenes + voice-over + music, shot list written from the script. | Needs an AI video generator (Magnific, Higgsfield, …) connected as a tool/connector, or the user generates the shots from prompts I write and uploads them. | A connected generator or the generated clips; voice-over. |
| **Mockup** | A website/app shown on realistic devices (phone, laptop, tablet) with reflections and light, camera moving around them. | Screen recordings or screenshots composited onto device frames (3D device models if the user has a kit; otherwise flat device frames + light sweep + perspective). | Screen recording of the site/app; device models if available. |
| **Avatar / characters** | Talking characters, realistic or animated, telling a story. | AI image/video + voice tools (connector needed), or a character the user generates; I write the script, the shot list and the prompts, then edit. | Character tool access, or the generated clips. |

Be honest about what is available in the session: list connectors/tools before promising AI-generated video or voices.
Without them, deliver the script + shot list + generation prompts, and edit what the user uploads.

## 2. The brief: always collect these 5 things (ask once, briefly, if missing)
1. **Type** of video (one of the five, or a mix).
2. **Message**: the one thing the viewer must take away.
3. **Goal**: what the video is for (sell, explain, show off an app, background at an event, family).
4. **Audience**: who watches, where, in what state (scrolling a feed, eating at a buffet, a client reviewing work).
5. **Audio**: voice-over, music, both, or none.

Then: **write the script / shot plan first and get approval before a long render.** One minute of review saves an hour
of rendering the wrong thing. (Exception: the user's DR ads from a finished voice-over: there the script is given, so
deliver without stopping, as the DR skill says.)

## 3. The "magic words": styles to pick from (name them in the plan, use 2-4 per video, not all)
| Word | What it means in the edit | Good for |
|---|---|---|
| **Kinetic typography** | Text that moves on with the voice: words slide, scale, stack, swap; key word bigger or coloured; timed to the word. | Explainers, hooks, quotes, ads without footage. |
| **Technical drawing / blueprint** | Thin lines, grids, dimension marks, shapes that draw themselves (stroke animation), schematic look. | Explaining how something works, tech, engineering, process. |
| **Pseudo-3D elements** | Flat elements with depth: perspective tilt, parallax layers, soft shadows, extruded cards, a slow orbit. | Product/app presentation, premium feel. |
| **Continuous camera move (one-shot)** | No hard cuts: one virtual camera glides from scene to scene (push, pan, zoom through an element into the next scene). | Calm, premium, story pieces; event backgrounds. |
| **Cinematic finish** | Film grain, slight vignette, contrast and warm/teal grade, light leaks, soft bloom, 24 fps feel, letterboxed titles. | Brand films, trailers, emotional pieces. |
| **Match cut** | The cut joins two shots by shape, motion or position (a circle becomes a wheel; a swipe continues in the next shot; zoom into an object that becomes the next scene). | Smooth transitions that feel designed, not random. |
| **Beat-synced** | Cuts, text hits and element pops land on the music's beats (detect beats, place events on them). | Music-led videos, montages, reels without voice. Not for voice-led DR ads: there we cut on the voice. |
| **"Go all the way, don't spare effort"** | Means: full quality pass. Plan, build, render, LOOK at frames, fix, re-render, check audio. | Every job. |

Contrast: the DR ads style (hard cuts every ~0.8 s, flashes on turns) is the opposite of one-shot/continuous camera.
Choose by the goal: feed ads that must stop a scroll → fast hard cuts; brand/event/background → continuous, cinematic.

## 4. Project folder (ask the user to keep one per project)
`<project>/` with: `brand/` (logo, colours, fonts, design language), `assets/` (photos, clips, screen recordings),
`music/` (licensed tracks the user saved), `vo/`, `out/`. Read what is there before planning and use it.

## 5. The learning loop: the skill must grow with every video
* After a delivery the user likes: ask nothing, but when he says it is good, **write down what worked** (pacing, style
  words, sounds, transitions, what he praised) into the relevant skill as a rule.
* When he corrects something: fix it, then **write the correction into the skill** as a rule with the reason, so the
  next video starts from it. Keep rules short and testable ("cut on the voice, never on the beat").
* Rules from the user beat general advice. Never delete a user rule without asking.
