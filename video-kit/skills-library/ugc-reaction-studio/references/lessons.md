# Lessons learned — UGC Reaction Ad build

What went wrong, why, and how we refined it to get to the current (good) state. Written to feed the skill so others skip these mistakes. Companion to `realism-playbook-notes.md` (the "how", this is the "what we learned the hard way").

---

## AUDIO / VOICE

### 1. Per-line VO generation → voice drift (the big one)
- **Mistake:** Generated each of the 8 VO lines as a *separate* TTS render. The voice character drifted line-to-line — "deep at the start, different accents as it went." Sounded like 8 different takes stitched together.
- **Why:** TTS engines (ElevenLabs incl.) re-roll tone/intonation/energy on every separate generation. No continuity between calls.
- **Fix:** Generate the **entire script as ONE continuous read**, then split into beats. Voice stays locked start-to-finish.
- **Rule:** One continuous VO gen → split per beat. Never stitch independent per-line renders for a single speaker.

### 2. Voice-selection churn (wasted many rounds)
- **Mistake:** Cody (sounded feminine) → pitched-down Desmond/Fraser/Reid (sounded OLD) → lots of back-and-forth.
- **Why:** (a) Judged voices only on the long hook line (long lines expose drawl); (b) pitch-shifting DOWN to fake depth just ages the voice.
- **Fix:** Audition voices with the **built-in preview samples first (zero cost)** to filter by timbre/age, then test the finalists on a **short punchy line** too. Never pitch-shift for depth — pick a naturally deeper voice.
- **Landed on:** Knox (naturally deeper, still young).

### 3. "Cowboy actor" / too slow / "drunk"
- **Mistake:** ElevenLabs default read was slow + theatrical, especially on long lines.
- **Fix:** Speed up with **pitch-preserving time-stretch** (`atempo=1.13`) — keeps the voice, kills the drawl. The "actor" feel was pace + engine, not the voice.

### 4. Heavy processing masked the voice ("wrong voice!")
- **Mistake:** User said "that's the wrong voice." It was the RIGHT voice — the **heavy fuzz** (bit-crush + heavy muffle) had buried it so it sounded different/worse.
- **Fix:** When someone says "wrong voice," **A/B clean vs processed first** to isolate voice-vs-treatment. (Heavy fuzz is still wanted — it's the mic realism — just diagnose separately.)

---

## LIP-SYNC

### 5. Used general video models for lip-sync (they can't)
- **Mistake:** Tried Seedance `audio_references` and Wan 2.7 to get lip-sync. Both gave loose/no sync. Wasted generations.
- **Why:** General text/image-to-video models approximate mouth motion; they don't tightly sync to a given audio.
- **Fix:** Use the **dedicated lip-sync model — `sync_so` (Sync Lipsync 3)**: input_video + input_audio → re-drives ONLY the mouth to match. HeyGen-class result.
- **Bonus:** It works on clips we already generated — **no character regeneration needed**. Search the catalog for the purpose-built tool before improvising.

---

## VISUAL / CORNER CUT-OUT

### 6. Green screen doesn't work on AI video
- **Mistake:** Generated the corner creator on a "green screen" to chroma-key. Seedance renders a **low-saturation green** (#3E8A28 / #4FA12C) that will NOT key cleanly — the subject goes translucent/ghosted; chroma-key even nuked his skin/shirt.
- **Fix:** Don't green-screen AI video. Use **`remove_background` (media_type: video)** → subject on pure black → ffmpeg `colorkey=0x000000` → clean cut-out. (Borderless corner-cam is a no-key alternative.)

### 7. Alpha webm won't encode in this ffmpeg
- **Mistake:** Tried VP9 then VP8 alpha webm so Remotion could float the cut-out — alpha silently dropped (subject came out on black).
- **Fix:** **Bake the corner into the main clips with ffmpeg** `colorkey` overlay (works reliably); Remotion just sequences the pre-composited "stage" clips. Don't rely on browser-alpha video here.

---

## CHARACTER / MOTION

### 8. Too handsome = AI tell
- **Mistake:** First creator was model-perfect (bright blue eyes, styled hair) → read as AI.
- **Fix (research-backed):** Cast an **ordinary, imperfect, relatable** face — average build, natural/receding hair, brown eyes, real skin. Ordinary out-converts polished. Locked "D."

### 9. Awkward gesture / standing still
- **Mistake:** "Walking + small gestures" produced an awkward hand-gesture-pause on the hook.
- **Fix:** **Tighter head-and-shoulders framing (hands out of frame)** removes gesture risk entirely; and **reword to kill pauses** ("…but I was wrong" instead of a pause then "I was wrong").

---

## CAPTIONS

### 10. Static caption block ≠ TikTok
- **Mistake:** Full-line static caption + colored "THE SCIENCE/TRY IT" badges. Didn't read like TikTok; user wanted none of the badges.
- **Fix:** **Karaoke captions** — 3 words at a time, yellow highlight, active word flips to black, **bottom third**. No badges. Needs word-level timing (see whisper below).

---

## LIP-SYNC (the corner matters too)

### 11. Full-screen sync isn't enough — the corner needs it too
- **Mistake:** Lip-synced only the two full-screen hero beats; used a generic (unsynced) talking clip for the corner cut-out. Viewers immediately clock the corner mouth being off.
- **Fix:** Lip-sync **every** talking appearance, including the tiny corner.

### 12. `sync_so` loop-mode causes a "reset" seam (avoid it)
- **Mistake:** To cover a 40s VO with one 7s clip, used `sync_so` `sync_mode: loop`. The 7s clip loops → his head **snaps back every ~7s** ("disappear/reappear"), and the sync is lower quality. It IS in the final render, not just the preview.
- **Fix:** **Per-beat corner sync.** Split the VO by word-timing → upload each beat's segment → `sync_so(base clip + that segment, cut_off)` → one clean take per beat, no loop seam, tight sync. The only corner "cut" then lands on a scene change (reads as an intentional edit).
- **Workflow:** upload segment → `sync_so` (cut_off) → `remove_background` (video) → `colorkey` black → overlay from t=0. One pass per corner beat.

### 13. Concurrency caps — batch by 3
- `sync_so` and `remove_background` cap at **3 concurrent** (pro plan) → 429 `rate_limit_reached`. Fire in groups of 3, wait, then the next 3.

---

## COMPOSITE / GRADE / TOOLING

### 14. Grade by footage type (don't grade everything the same)
- **Insight (user):** the creator filming himself (A-roll, incl. corner) = grainy front-cam; the deliberate footage (B-roll) = cleaner "higher-quality iPhone"; screenshots (C-roll) = crisp.
- **Fix:** heavy grade on A-roll/corner, **light grade on B-roll**, none on C-roll.

### 15. Remotion bundle-cache gotcha (silent stale renders)
- **Mistake:** Changed only `public/` assets (stage clips), not `src/`. `remotion render` reused the cached bundle and **silently rendered the OLD assets** — byte-identical output.
- **Fix:** verify the output changed (compare md5 to the previous render) or render with **`--bundle-cache=false`** after changing public assets.

### 16. Whisper word-timing (one transcription, two jobs)
- The `@remotion/install-whisper-cpp` transcribe wrapper hit a version/flag mismatch. **Call whisper.cpp `main` directly:** `-ml 1 -oj` → word-level JSON.
- **Merge sub-word tokens:** whisper splits some words ("dial"+"ed", "ment"+"hol"); a continuation token has NO leading space — merge it into the previous word (keep first start, last end) for clean karaoke.
- The same word-timing **splits the VO into beat segments AND drives the karaoke captions** — transcribe once.

### 17. zsh + ffmpeg filter_complex in a variable
- **Mistake:** Building `filter_complex` by interpolating multiple shell vars inside a function → zsh word-splits the commas/brackets → "No such filter: ''" and the ffmpeg **silently fails** (old file stays).
- **Fix:** put the WHOLE filter in ONE literal variable used as `"$FC"`, or inline it fully. And always check output mtime/duration to confirm it actually wrote.
- **Related zsh trap:** zsh does NOT word-split an unquoted `$VAR`. Passing `LOOP="-loop 1"` then `ffmpeg $LOOP` sends ffmpeg one bad arg `-loop 1` → "Unrecognized option". Use `${=LOOP}` (force split) or a real array. Half a batch built, half failed silently until we checked each output.

---

## AUDIO / VOICE — ROUND 2 (acoustics)

### 18. "Too perfect a mic with no mic" — dry close voice is an AI tell
- **Insight (user):** the VO sounded like a studio mic right at his lips, but he's filming a phone selfie at arm's length in a garage. That mismatch (present, dry, close voice ↔ real-room video) reads as AI.
- **Fix:** treat the VO to match the **recording scene** — pull it off the mic (proximity bass cut, slight HF air-loss, a touch quieter) and put the **room** around it. Formalized as the **Acoustic Profile** (playbook §13): Room + Mic-distance + Ambience → recipe.

### 19. Fake room with DIFFUSE reverb, never discrete echoes (metallic tell)
- **Mistake:** Simulated the garage with `aecho` delay taps (e.g. 23/37/53/71ms). Short discrete echoes **comb-filter** the voice into a tinny, ringy, **robotic/metallic** sound. The user immediately flagged "metallic/robotic."
- **Fix:** Use a **diffuse convolution reverb** — synthesize a room impulse (decaying band-limited noise) and `afir`-convolve, mixing a little wet under dry (playbook §13). Sounds like a real space, not a metal pipe. Also drop `acrusher` bit-crush (digital harshness = another robotic cue).
- **Bonus:** acoustic re-treatment does NOT require re-sync or re-transcription — reverb doesn't move dry word onsets, so lip-sync + karaoke stay valid. Re-mix freely.

---

## VISUAL / CORNER — ROUND 2

### 20. Fix face artifacts at the SOURCE, not with a heavier key
- **Mistake:** The corner cut-out had melty eyes / a "lost" gaze and looked AI. First instinct was to fix the matte (feather, re-key). That doesn't work — the artifact is baked into the **source talking clip**.
- **Fix:** Re-derive the corner from the SAME clean hero take you regenerated for the full-screen beat (per-beat `sync_so` on it) → `remove_background`. A good source is the real fix. Bonus: unifies the face across full + corner.

### 21. Soft dark halo backing — fixes "hollow eyes on white"
- **Insight (user):** the clean cut-out looked natural over dark b-roll but had **hollow/absent eyes over the white** evidence screenshots. It's a contrast illusion — shadowed eye sockets read as holes against bright white.
- **Fix:** composite a **dark silhouette backing** behind the cut-out. Grounds it like a real floating cam, keeps eyes readable on any background, hides edge fringe — invisible over dark backgrounds, so it only acts where needed. No hard box; keeps the floating look.
- **Keep it TIGHT (user feedback):** a wide soft halo overextends and reads as a murky cloud around him. Hug the silhouette — small dilation (~+10px), tight blur (gblur ~3), ~0.95 alpha, near-black → a clean dark rim, not a blob. (playbook §3)

### 22. Grade the selfie CLEAN, not old-phone
- **Mistake:** Put the heavy "hybrid old-phone" grade (70% downres + strong grain) on the A-roll/corner selfie. Too fuzzy — a modern front cam is fairly clean.
- **Fix:** **Grade A** for A-roll + corner (`eq=contrast=1.04:saturation=0.98, gblur=sigma=0.25, light grain`, no downres/vignette). Keep the old-phone grade only as an intentional stylistic dial. (playbook §9)

---

## CONTENT / STORY — ROUND 3

### 23. Regenerate the hero at the SOURCE for "lost eyes" / dead expression
- **Insight (user):** the hook hero "looked very AI generated… his eyes… he looks a bit lost." A glassy, unfocused, or blank gaze is a top AI tell on a talking head.
- **Fix:** regenerate the hero take with an explicitly **engaged, alert, direct-eye-contact** expression ("talking to a friend," NOT glassy/lost/staring). Prompt for it directly and negative-prompt the failure ("NOT glassy, NOT lost, NOT staring blankly"). It's a source fix — you can't grade "presence" back in. Then re-lip-sync the new take.

### 24. B-roll must look shot on DIFFERENT DAYS (vary shirt AND location)
- **Insight (user):** "everything feels like it was filmed the same day." Real creators accumulate b-roll over time.
- **Fix:** give b-roll clips **different wardrobe** (e.g. grey vs navy vs black tee) and, even stronger, **different locations** (home garage vs a public commercial gym) so the montage reads as footage collected across days. Keep the *hero + corner reaction cam* on ONE look ("today's recording session"); vary only the B-roll cutaways. The corner (today) over older-day b-roll actually reinforces the timeline.

### 25. Show the product being USED — and get the real-world mechanics right
- **Insight (user):** wanted an actual product-use shot (unscrew + use), and then caught that the model had him **inhale through his mouth** — but it's a **nasal** inhaler (tip goes to one nostril, mouth closed).
- **Fix:** generate a **product-use demo** b-roll (the money shot). Attach the product image as an `image_references` so it's on-brand. **Spell out the real mechanics** in the prompt (for a nasal inhaler: "tip at ONE nostril, mouth closed, inhale through the nose; NEVER at the mouth") and **regenerate if the model does the wrong action** — video models default to generic gestures. Always eyeball the action before compositing.

### 26. Two-shot within one beat (add a shot without adding a beat)
- **Problem:** wanted BOTH the public-gym clip (different day) AND the new sniff demo in the "how I use it" beat — but adding a beat would break the VO/caption timing.
- **Fix:** make a single beat's MAIN cut between two b-roll clips (gym → sniff) while the corner cam talks continuously over both. Concatenate the two trimmed mains to the beat length, then overlay the corner. Adds variety + the money shot with zero timing changes.

### 27. Voice: after adding room, you often need to add CLARITY back
- **Insight (user):** the roomy diffuse-reverb voice sounded a touch muffled; wanted it "more clear, iPhone-like."
- **Fix:** balance **room vs clarity** as two dials. Modern-phone clarity = **wider band** (lowpass up to ~8 kHz, not 5 kHz) + a small **presence/air lift** (highshelf ~+2.5 dB @ ~4 kHz) + **less reverb wet** (~0.14 vs 0.24). Still "in the garage," but crisp and intelligible. (playbook §13 — the shipped "garage clear" preset.)

### 28b. Voice is a USER-CHOICE gate — Claude can't judge "sounds real"
- **Insight (user, repeatedly):** every time Claude blind-picked a TTS voice, it sounded fake/off to the user. Realism of *tonality* is a human ear judgment; Claude has no reliable signal for it.
- **Fix:** at the Voice step, **showcase a WIDE set (~8–12) of voices as short samples of the actual line, across a couple of engines, and let the USER pick.** A stingy 3–4 isn't enough — give them real range (and offer to pull more, or clone a real voice). Shortlist by age/vibe/gender to match the creator; their ear locks it. Never auto-select and proceed. (SKILL §4)
- Corollary: the *engine* changes tonality as much as the voice — offer a couple (elevenlabs / minimax / seed_speech) in the shortlist. And the ultimate fix for "AI voice" is cloning a real human sample (`create_voice`).

### 28d. Evidence type forks on real-vs-fictional product (never fabricate)
- **Insight:** C-roll isn't science-only, BUT the *type* of proof is constrained by whether the product is real. **Ingredient/category studies** (niacinamide, menthol, caffeine+protein) are true regardless of brand → usable for a fictional/demo product. **Product-specific proof** (reviews, ratings, "sold out", results/income screenshots) is only real for a REAL product.
- **Rule:** fictional/demo product → real *ingredient/category* evidence only. Real product → its real reviews/ratings/before-after. **Never invent product reviews.** (Both shipped demos used ingredient studies precisely because the products were original/fictional.) (SKILL §7)

### 28c. Preset TTS has a realism CEILING — clone a real voice to cross it
- **Insight (user, both ads):** after fixing intonation (punctuation) and acoustics (room), the user still heard "something about the voice *itself* that sounds AI." That's the **inherent synthetic timbre** of a preset voice — punctuation, speed, EQ, and reverb cannot remove it. It is a ceiling.
- **Fix / expectation-setting:** be honest that preset TTS tops out at "slightly AI." To genuinely cross the line, **clone a real human voice** (`create_voice` from ~60s of real speech — the user, a friend, or a hired VO) — the timbre becomes an actual person's. Second-best: a different engine's synthesis of the same voice (minimax/seed_speech sometimes reads less "ElevenLabs-AI" and paces pauses better), or prosody-transfer/RVC from a real read (GPU).
- **Process:** raise cloning EARLY as the top realism path, so the user isn't chasing an unreachable target through preset auditions. Preset voices are the fast/no-recording path; cloning is the realistic-voice path.

### 28. Concurrency: sync + bg-removal share ONE pool
- `sync_so` and `remove_background` don't have separate 3-concurrent limits — they **share a single pool of 3**. 1 sync + 3 bg-removes = 429. Count both when batching.
- `media_id` for these accepts a **completed generation `job_id` directly** — no need to re-upload a clip you just generated.

---

---

## ROUND 4 — the VOICE BREAKTHROUGH + the winning approach (why this build shipped)

> Context: after two finished ads on the TTS→treat→lip-sync pipeline, the user still felt the voice was "a bit fake." We chased it through **four** voice approaches before one crossed the line. The winner changed the pipeline. This is the single most important section for anyone reproducing our result.

### 29. Seedance NATIVE AUDIO beat everything — generate the character speaking, don't TTS+lip-sync
- **The journey (the rationale the user asked us to capture):**
  1. **Preset TTS** (ElevenLabs C1 "garage-clear") — good, but a residual synthetic timbre (lesson #28c ceiling).
  2. **Preset TTS + pyroomacoustics room** — more realistic *placement*, same synthetic *timbre*.
  3. **The user's OWN recorded voice** (cloned-quality, real human) — real, but they didn't love their own delivery/accent on camera.
  4. **Seedance 2.0 native audio** — generate the talking clip with **`generate_audio: true`** and the **script line quoted in the prompt**, so the model renders the character *speaking it in the character's own generated voice*. User: **"wow wtf the sound and everything about this is so good… I love the realism… we nailed it."**
- **Why it wins:** the voice + video + lip-sync are generated *together* → the mouth matches perfectly, and the timbre reads as a real person filming on a phone (no TTS "AI voice" tell, no sync_so re-drive). It's a *better model for the job*, found by trying the tool's own audio instead of bolting external TTS on.
- **The mechanics:** prompt = scene + `He speaks out loud, clearly and casually, in his own natural voice: "<the beat's line>."` + the locked **face reference** (+ product ref only if he holds it). **Same face ref on every beat** keeps the voice consistent across beats.
- **This REPLACES, for talking beats:** the "cast a voice → one continuous TTS read → split → sync_so per beat" chain. No separate VO track, no lip-sync step. (The TTS+sync path stays valid when you need a *specific* chosen/cloned voice, or one guaranteed-identical voice across all beats.)
- **Rule:** for a talking-head UGC ad, **try Seedance native audio FIRST** — it's the highest realism-per-effort. Fall back to TTS+lip-sync only when the voice must be a specific pick.

### 30. Native audio needs a TRANSCRIBE + TRIM pass (it improvises)
- **Mistake:** trusted the native clips verbatim. Seedance **pads short lines with improvised gibberish** ("Do's and out you fawn arm…", "Connect to overthinking…") before/after the real line, and sometimes **repeats a clause** or adds a `*sigh*`.
- **Fix:** transcribe EVERY native clip (`whisper.cpp -ml 1 -oj`), read it, and **trim to the scripted line's word boundaries** — front-trim to drop lead-in garbage, tail-trim to drop repeats/sighs. Clips whose line filled most of the duration came out clean first try; short one-liners (CTA, "hit this before I train") needed trims. Always eyeball+listen before compositing.
- **Corollary — durations are driven by the trimmed native audio.** Natural native pace ran our 8 beats to ~55–58s (vs ~40s for sped-up TTS). That's fine; don't fight it.

### 31. Composition flips to PER-BEAT audio (not one continuous VO)
- With native audio, **each stage clip carries its own voice** — there is no single VO track. In Remotion: **drop the global `<Audio>` and the `muted` prop** on `OffthreadVideo`; each beat's `Sequence` plays its own clip audio. `loudnorm` each beat so levels match across cuts.
- **Captions must become BEAT-RELATIVE.** Store each word as `{text, beat, relStartMs, relEndMs}` (ms from that beat's clip start), and compute absolute time from the *current* beat durations. This keeps karaoke synced even when you later trim/re-cut a beat. (Absolute-ms captions desync the moment any beat length changes.)

### 32. Corner see-through → SOLID silhouette backing (upgrade to the soft halo)
- **Mistake:** the tight soft halo (lesson #21) still let the b-roll show **through his dark hair and dark shirt** — because both the subject key AND the halo were derived from the same `colorkey`, which removes near-black pixels (his hair/shirt), leaving holes.
- **Root-cause fix — a SOLID silhouette backing with a TIGHT key:** build the backing with `colorkey=0x000000:0.02:0.0` (tolerance 0.02, blend 0) so it **keeps the dark hair/shirt** (only true-black bg is removed), fill it near-black, full opacity, slight spread. Composite it BEHIND the normally-keyed (soft) subject. Now any semi-transparent part of the subject reveals solid dark, never the background. Locked recipe in playbook §3.
- **Never use a black-shirt talking clip as a corner source** — `colorkey` black eats the shirt → floating head. Put the creator in grey/olive/navy for corner beats.

### 33. Don't hold the product in the CORNER cut-out — show it on the MAIN screen
- **Insight (user):** in the corner, a hand holding the green product **went transparent at the frame edge** (matte is weakest at the cut-out boundary; a raised object there ghosts).
- **Fix:** keep corner talking clips **head-and-shoulders, hands out of frame**. The product belongs on the **main screen** (product-use b-roll, end-card), where it's full-size and clean. Regenerated beats 3 & 8 without the held product; product still reads because it's on the main.

### 34. Keep B-roll DEAD SIMPLE and one static phone angle — don't over-direct
- **Insight (user):** our b-roll had Seedance's auto slow **push-in/zoom** and an over-directed "looking intensely at camera *while* doing shoulder presses" — both read weird/AI.
- **Fix:** prompt b-roll as **one fixed, locked-off phone angle** ("static, no camera movement, no zoom, no push-in; filmed from one phone on a tripod") and **one simple literal action** (just do the shoulder presses; don't also stare down the lens). Simpler action + static frame = more real. A visible tripod/phone in frame even *helps* the "filmed himself" read.

### 35. Static screenshots — kill the Ken Burns zoom on evidence
- **Mistake:** gave the C-roll study screenshots a slow `zoompan` push-in. User: "for some reason it's weirdly zooming in slowly… just show the screenshot as is."
- **Fix:** show evidence **static, full-frame, no motion** (screenshots were already 1080×1920 → just hold the still for the beat). Evidence should read like he's showing you a page, not a documentary pan.

### 36. Give the user LIVE crop/cut controls in Remotion (schema-driven), or hand off to CapCut
- **Insight (user):** wanted to crop/cut in Remotion. Studio is not a drag-timeline NLE — but you can expose the same power as **props**.
- **Fix:** add a `zod` **schema** + `defaultProps` to the composition so the Studio right-panel shows editable controls per beat: **`durationSec`** + **`sourceStartSec`** (cut/trim) and **`zoom` + `offsetXpct/offsetYpct`** (crop/reframe, via a CSS transform on the `OffthreadVideo` inside an `overflow:hidden` wrapper). Wire `calculateMetadata` so total duration recomputes as beats change. Beat-relative captions (lesson #31) keep sync while trimming. The user tweaks live and hits Render, or you render with their values. (Many users will still do the *final* cut in CapCut — that's fine; give them a clean full-length master to import.)

### 37. Seedance 2.5 exists — the upgrade path
- `seedance_2_5` (Bytedance) adds: **native audio**, **duration up to 30s** (2.0 caps ~15s), **omni_reference** (image/video/audio refs), plus **`video_edit`** (edit one existing clip) and **`video_extension`** modes; up to **1080p**. For our use: 30s clips could voice more of the script in one consistent take (kills beat-to-beat voice drift), and `video_edit` can tweak an existing clip without a full regen. We shipped this build on 2.0 (all beats matched one 2.0 look/voice — don't swap engines mid-ad); earmark 2.5 for the next full build and A/B the realism. Params: `mode: 'omni_reference'` + `medias[].role: image_references` for reference-driven gen.

### 38. Higgsfield generate_video call shape (native-audio era)
- `generate_video` args nest under **`params`**: `{params: {model, prompt, generate_audio, medias:[{role, value}], ...}}`. Media entries use **`value`** (a media_id or a completed job_id), not `id`. Seedance coerces `role: "image"` → `image_references` automatically.
- `generate_video_batch` for many independent beats (≤12/batch); poll with `jobs_wait` using **`{index, job_id}`** objects. 429 `rate_limit_reached` under load → refire the failed item after a short wait (the retry succeeds).

---

## PROCESS META-LESSONS
- **Validate on ONE sample before batching** — one voice line, one lip-sync clip, one graded clip. Saved us from full-batch re-dos every time taste shifted. (Round 4: we tested the native voice on the HOOK ONLY before regenerating all 8 beats — one 4-min gen gated a 12-gen run.)
- **Actually look/listen** — view rendered frames, play the audio; don't assume a generation worked.
- **Diagnose by layer** when feedback is "this looks/sounds off": is it the voice, the treatment, the sync, the motion, or the framing? Fix the right one.
- **Dial, don't rebuild** — expose knobs (fuzz amount, grade %, speech speed) so tweaks are a param change, not a regeneration.
- **Try the tool's OWN capability before bolting on externals** — the whole voice problem dissolved when we used Seedance's native audio instead of external TTS. Search for a better-fit *model/mode* before engineering around a weaker one.
- **Reuse what doesn't change** — when the voice approach flipped, we kept the real evidence screenshots, product shots, and b-roll; only the talking layer was rebuilt. Know which layer a change actually touches.
