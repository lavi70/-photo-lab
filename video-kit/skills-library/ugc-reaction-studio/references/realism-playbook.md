# UGC Reaction Studio — Realism Playbook (working notes)

Running notes from this build. To be distilled into SKILL.md (project + work-with-CC master) once the visual approach is locked.

## 1. Casting — "average beats attractive" (research-backed)
AI-perfect faces read as fake and get scrolled. Data: "ugly"/ordinary founder & creator faces out-convert polished ones; audiences trust peers over influencers; TikTok favors unpolished/native.
**Rule:** cast an ordinary, imperfect, relatable person — NOT a model.
- Avoid AI tells: model symmetry, glam, styled/swirled hair, bright blue eyes, over-smoothed skin.
- Prefer: average build, natural un-styled hair (receding/thinning fine), brown eyes, real skin (pores, blemishes, lines), light/patchy stubble, direct eye contact, "already talking to camera."
- Locked creator this build: base-character-v2.png (candidate D — ~31, receding temples, mid-talking).

## 2. Static vs Dynamic prompt architecture
- **STATIC (config.csv)** — the "style once" layer injected into EVERY generation: creator identity/ref, framing (phone selfie, 9:16, 720p), setting (garage gym), wardrobe (grey crew tee), lighting (soft natural daylight), realism guardrails, AVOID, and the locked post rigs (grade + audio chain below).
- **DYNAMIC (beats.csv `Gen Prompt`)** — per-beat action/motion only (walking+talking hook; product in hand; green-screen corner walk; training b-roll…).
- Every clip seeds from the ONE locked base ref for consistency (Seedance `image_references` = base job/image).

## 3. Creator motion + corner cut-out method
- Creator should be **walking/moving** (vlog energy), not standing — more real.
- **Full-screen beats** (Head=full: hook, verdict): him walking+talking in the real garage.
- **Corner beats** (Head=corner): float him as a **cut-out** bottom-corner over the main screen (b-roll / product / screenshots) — the TikTok reaction look.
- **DO NOT green-screen.** Seedance renders low-saturation green (#3E8A28 / #4FA12C) that will NOT chroma-key cleanly — the subject goes translucent/ghosted. Instead:
  1. Generate the creator clip normally (garage, no green).
  2. Run Higgsfield **`remove_background` (media_type: video)** → returns subject on **pure black** (h264, no alpha).
  3. In ffmpeg, key the black: `colorkey=0x000000:0.12:0.06` → clean alpha cut-out.
  4. Composite bottom-corner (Remotion for rounded corners/shadow/position).
- Alternative if a cut-out isn't wanted: **borderless corner-cam** (him in-garage in a rounded box, no chroma key) — also clean.
- **Corner cut-out from the CLEAN hero take (important).** Don't source the corner from an old/worse talking clip — re-derive it from the SAME clean hero take you fixed for the full-screen beat (per-beat `sync_so` on that take), then `remove_background`. AI face artifacts (melty eyes, "lost" gaze) live in the source clip; a good source is the real fix, not a heavier key.
- **Dark silhouette halo backing (fixes "hollow eyes on white").** A clean cut-out that looks natural over dark b-roll can read as flat/pasted with hollow-looking eyes over a BRIGHT beat (e.g. a white study screenshot) — pure contrast illusion. Fix: composite a **dark silhouette backing** behind the cut-out. Grounds it like a real floating cam, hides edge fringe, keeps eyes readable on any background, and is invisible over dark backgrounds (only acts on bright ones). No hard box.
  - **Keep it TIGHT — hug the silhouette, don't overextend.** A wide soft cloud (big dilation + heavy blur) spills past the person and reads as a murky blob. Overlay the backing ~5px up/left of the cut-out so it reads as a tight rim/drop-shadow. Order: main → backing → cut-out on top.
  - **⭐ SOLID silhouette backing (LOCKED — Round 4 upgrade, use THIS).** The old soft halo (`aa=0.95`, derived from the same 0.14 key) still let bright b-roll show **through his dark hair / dark shirt** — because that key removes near-black pixels, so the *backing itself has holes* exactly where the subject is dark. Fix: build the backing with a **TIGHT key that keeps the dark pixels** and make it opaque:
    ```
    # subject (soft key, the visible cut-out)
    CFG=colorkey=0x000000:0.14:0.10,format=yuva420p,gblur=sigma=1.2,scale=380:-1,eq=contrast=1.03:saturation=0.99,noise=alls=5:allf=t+u
    # SOLID backing (tight key 0.02 keeps hair/shirt → no holes), near-black, full opacity, slight spread
    HSOLID=colorkey=0x000000:0.02:0.0,format=yuva420p,scale=398:-1,lutrgb=r=8:g=8:b=10,gblur=sigma=3.5
    # order: bg → backing (up/left a touch) → subject
    [0:v]<BG>[bg];[1:v]split[a][b];[a]${HSOLID}[sil];[b]${CFG}[fg];[bg][sil]overlay=W-w-46:H-h-32[t];[t][fg]overlay=W-w-40:H-h-40:eof_action=repeat[o]
    ```
    Tolerance **0.02, blend 0** is the key: pure-black bg (0,0,0) is removed, but dark hair (~15,15,18) is *kept* → the backing covers his whole silhouette incl. wispy hair. Verify by cropping the corner region of a frame over a BRIGHT b-roll and confirming no background bleeds through the hair.
- **Never source a corner from a BLACK-shirt clip** — `colorkey` black eats the shirt → floating head. Put the creator in grey/olive/navy for corner beats.
- **No product held in the corner.** A raised hand/product at the cut-out edge **ghosts/goes transparent** (matte weakest at the boundary). Keep corner talking clips head-and-shoulders, **hands out of frame**; show the product on the MAIN screen instead (product-use b-roll, end-card).
- **Uniform corner size** across all corner beats (this build: 380px wide) reads more deliberate than per-beat sizes.

## 3b. B-roll variety + product-use demo
- **Different days:** vary b-roll wardrobe (grey/navy/black tee) and **location** (home garage vs a public commercial gym) so the montage reads as footage shot over time, not all in one session. Keep the hero + corner cam on ONE "today" look; vary only the cutaways.
- **Product-use demo (the money shot):** generate a clip of the creator actually USING the product. Attach `product.png` as an `image_references` so it's on-brand, and **spell out the real mechanics** (e.g. nasal inhaler → tip at ONE nostril, mouth closed, inhale through the nose). Video models default to generic gestures — eyeball the action and regenerate if it's wrong.
- **Two-shot within a beat:** to add a shot without adding a beat (which would break VO/caption timing), cut one beat's MAIN between two b-roll clips (e.g. gym → sniff) while the corner cam talks continuously over both. Concat the trimmed mains to the beat length, then overlay the corner.
- **B-roll = ONE static, locked-off phone angle + ONE simple action (Round 4).** Seedance adds slow push-ins/zooms and will over-act a compound instruction ("stare at camera *while* shoulder pressing") — both read AI. Prompt: `static, locked-off phone camera, no camera movement, no zoom, no push-in; filmed from one phone on a tripod` + a single literal action. A visible tripod/phone in frame even helps the "he filmed himself" read.

## 4. Visual realism grade (LOCKED — "hybrid / new-gen") — applied to all character/product clips; screenshots stay crisp
ffmpeg -vf chain:
```
scale=iw*0.7:ih*0.7, scale=720:1280:flags=bilinear,   # 70% downres (old-sensor softness)
eq=contrast=1.05:saturation=0.90:gamma=1.01,
gblur=sigma=0.85,                                       # lens softness
noise=alls=21:allf=t+u,                                 # sensor grain
vignette=PI/5,
format=yuv420p
```
Dials: downres %, gblur sigma, noise alls, saturation, vignette. (strong = no downres/sigma0.7; oldphone = 50%/sigma1.0.)

## 5. Audio realism pipeline
- **Voice:** Higgsfield `text2speech_v2`, variant `elevenlabs`. Cast the voice TO the creator's apparent age/vibe (a naturally deeper young voice, not a pitched-down old one). ElevenLabs engine chosen for least-AI prosody.
- **Script phrasing drives prosody** — write spoken-not-written: contractions, "…", em-dashes, fragments, casual fillers ("honestly", "turns out", "kinda", "yeah"). This is the main de-AI lever.
- **Mic character is NOT a fixed fuzz — it's derived from the ACOUSTIC PROFILE (§13).** The single biggest audio de-AI lever after casting: the voice must sound like it was recorded in the creator's actual room, at the actual phone distance. A dry, close, "perfect" mic on a person filming in a garage is an instant AI tell.
- **Pace:** speed up with pitch-preserving `atempo=1.13` (kills the theatrical "actor" drawl without changing the voice).
- **Intonation / prosody levers (make it sound less AI):**
  - **Script punctuation is the #1 free lever on ANY engine** — `…` (trailing/pauses), `—` (asides), `?` (upward inflection), commas (micro-pauses), short fragments, casual openers ("okay so", "honestly"). Write spoken-not-written; this is what makes the delivery move.
  - **Higgsfield-ElevenLabs exposes NO fine params** (only voice+engine). For dial-level prosody control use **`seed_audio`** (`expression_intensity`, `mood`, `pitch_rate`, `speech_rate`) or **`qwen_audio_tts`** (`instruction` = plain-language delivery direction — strongest lever, own voice bank).
  - **Direct ElevenLabs API** (outside Higgsfield): stability **0.40–0.48** (low = human micro-variation; 100% = robotic), similarity ~0.75, style **0–0.2**, model multilingual_v2 / v3.
  - **Highest realism = prosody transfer / cloning:** record a real human read (natural intonation), convert timbre with **RVC/OpenVoice** (GPU), or clone via `create_voice`. Open expressive TTS if going off-Higgsfield: **StyleTTS2, F5-TTS, Chatterbox** (has an expressiveness dial), Kokoro.
  - **The pipeline is voice-source-agnostic — you are NOT locked to Higgsfield for VO.** It only needs a final continuous WAV; generate it anywhere and drop it in `inputs/vo/`, then acoustic + lip-sync + captions run as normal. Better-than-Higgsfield-preset sources: a **real VO artist** (Fiverr/Voices.com/Voice123 — most realistic), **ElevenLabs *direct*** (v3 + full stability/style + instant clone), **Fish Audio** (conversational, cheap), **Cartesia Sonic** (talks-to-you feel), **Hume Octave** (emotion), **PlayHT** (long-form).
  - **Avoid Siri-like openers.** A "Okay, so…" preamble at the very start reads robotic — start direct on the content (better hook anyway).
- One continuous locked voice for the whole ad; render per-beat segments (same voice = zero drift), sync each beat to its real VO length.
- **DO NOT fake room with discrete echoes** (`aecho` taps) — short discrete delays comb-filter into a **metallic/robotic ring**. Use a **diffuse convolution reverb** instead (§13). Also skip heavy `acrusher` bit-crush — it adds a digital harshness that reads robotic.

## 6. Evidence layer
- Screenshots are REAL, user/agent-captured from credible sources (journals/PMC), framed vertical (portrait viewport, title + key finding). Never fabricated. Kept CRISP (no grade) so proof reads genuine.
- **Show them STATIC — no Ken Burns zoom (Round 4).** A slow `zoompan` push-in on a screenshot reads "weird/documentary." Capture at 1080×1920 and just hold the still for the beat (`-loop 1 -i shot.png -t <dur>`, no zoompan). Evidence should look like he's showing you a page, not a slow pan.

## 7. Pipeline order (as executed)
Setup → Script/Beats → Config → Creator (lock ONE base) → Voice (match creator, ONE continuous read) → Footage A-roll+B-roll (seed from base) → **Lip-sync** → Screenshots (real, crisp) → Post (matte cut-out + layered grade) → **Karaoke captions** → Composite/Render (Remotion) → 9:16 1080p. **No music** (reaction video).

## 8. Lip-sync (LOCKED — `sync_so` = Sync Lipsync 3)
General video models (Seedance/Wan `audio_references`) do NOT sync tightly — use the dedicated `sync_so`.
- **Full-screen hero beats:** `sync_so(input_video = talking clip job, input_audio = that beat's clean VO segment, sync_mode: cut_off)`.
- **Corner beats:** sync PER BEAT (never loop-mode — loop causes a ~7s head "reset"). Per beat: upload the beat's clean VO segment → `sync_so(base talking clip + segment, cut_off)` → `remove_background(video)` → `colorkey=0x000000` → overlay bottom-right from t=0.
- Sync to the CLEAN VO (muffled fuzz hurts sync); the composite still rides the ONE continuous fuzzed VO track (same timeline).
- **Concurrency:** `sync_so` and `remove_background` **share ONE pool of 3** concurrent jobs (not 3 each) → 1 sync + 3 bg-removes = 429. Count both when batching. Their `media_id` accepts a completed generation `job_id` directly — no re-upload needed.

## 9. Layered grade (LOCKED — grade by footage type)
- **A-roll (talking selfie) + corner cut-out:** CLEAN iPhone **grade A** (front-cam of a modern phone, not an old phone):
  `eq=contrast=1.04:saturation=0.98, gblur=sigma=0.25, noise=alls=5:allf=t+u` (no downres, no vignette).
  (The heavy "hybrid old-phone" grade in §4 was too fuzzy for the selfie/hero — a real selfie cam is fairly clean. Kept in §4 only as a dial for an intentionally old-phone look.)
- **B-roll (footage: workout, product):** LIGHT grade — cleaner "higher-quality iPhone":
  `eq=contrast=1.03:saturation=0.99, gblur=sigma=0.25, noise=alls=5:allf=t+u` (no downres, no vignette).
- **C-roll (screenshots):** crisp, no grade.

## 10. Karaoke captions (LOCKED)
- Transcribe the continuous VO for word timing (§11). Group words into **3-word chunks**; show the chunk whose start ≤ current time.
- Style: bold, uppercase, **bottom third**; inactive words = white with black stroke; **active word = black text on yellow (#ffe000) highlight**. No badges/labels.

## 11. Word-timing via whisper.cpp
- `@remotion/install-whisper-cpp` installs whisper.cpp + model but its transcribe wrapper may hit a flag mismatch → call the `main` binary directly:
  `whisper/main -m whisper/ggml-base.en.bin -f vo-16k.wav -ml 1 -oj -of out` (16 kHz mono in; `-ml 1` = word-level; JSON out).
- **Merge sub-word tokens:** a continuation token has no leading space — append it to the previous word (keep first `startMs`, last `endMs`).
- One transcription serves BOTH the per-beat VO split (for lip-sync) AND the karaoke captions.

## 12. Compositing gotchas
- **No browser-alpha in this ffmpeg** (VP8/VP9 alpha webm drops alpha) → bake the corner cut-out into the main via ffmpeg `colorkey` overlay; Remotion just sequences the "stage" clips + one continuous VO + karaoke.
- **Remotion bundle cache:** changing only `public/` assets (not `src/`) can render STALE content silently. Verify md5 changed vs the prior render, or use `--bundle-cache=false`.
- **zsh + ffmpeg:** keep `filter_complex` as ONE literal `"$FC"` variable (or fully inline) — interpolating vars inside a function breaks with "No such filter: ''" and fails silently. Same trap with flag strings: zsh does NOT word-split an unquoted `$VAR` (so `$LOOP="-loop 1"` reaches ffmpeg as one bad arg) — use `${=LOOP}` or a real array.

## 13. Acoustic Profile — scene-derived VO treatment (the big audio lever)
The VO treatment is **derived from the scene the narration is recorded in**, not a fixed fuzz. Two facts drive it, plus an optional bed:

| Input | Options | What it drives |
|---|---|---|
| **Room** | garage · bedroom · outdoor-open · commercial gym · car · small room | reverb size + reflectivity (IR length/damping) |
| **Mic distance** | on-mic ~10cm · arm's-length ~50cm (selfie) · across-room ~2m | dry/wet ratio, proximity bass (highpass), HF air-loss (lowpass) |
| **Ambience bed** | none · light room tone · gym murmur+clanks · outdoor wind/traffic · car engine hum | a low-level background layer mixed under the VO |

**Key rule:** the VO carries the profile of **where the narration was recorded**, NOT what's on screen. Silent B-roll cutaways (gym, evidence) do NOT change the voice — the creator recorded the whole narration in one place (e.g. his garage), so the whole VO stays on that one profile. Per-scene profiles only apply if the creator actually talks to camera in more than one environment.

**Reverb = DIFFUSE convolution, never discrete echoes.** Convolve the dry VO with a room impulse response (IR). Two ways to get the IR:

**(A) PREFERRED — physically-modelled IR via `pyroomacoustics`** (`scripts/room_ir.py`, shipped with the skill). Models the actual room geometry + wall absorption + real mouth→phone distance, so the acoustics are literally correct. Optional dependency — CPU-only, cross-platform:
```
pip install pyroomacoustics numpy scipy soundfile
python3 scripts/room_ir.py --room 6.0 3.5 2.6 --rt60 0.45 --distance 0.5 --out garage-ir.wav
```
Then the FULL-simulation chain (physically correct — the IR already carries room + distance, so no separate wet/dry needed):
```
# dry mouth -> room IR (captures room+distance) -> phone-mic EQ
[0:a][1:a]afir=gtype=peak[wet];[wet] <phone EQ> [o]
# optional: blend ~25% direct back for extra intelligibility (P2):
[0:a]asplit=2[d][c];[c][1:a]afir=gtype=peak[wet];[d][wet]amix=weights=0.28 1:normalize=0[m];[m] <phone EQ> [o]
```
Room→rt60 presets are in `scripts/room_ir.py` (garage 0.45 / bedroom 0.30 / gym 0.80 / car 0.12 / outdoor ≈ skip).

**(B) FALLBACK — synthetic IR (no dependency), if pyroomacoustics isn't available.** Decaying band-limited noise as a fake IR, mixed a little wet under the dry:
```
ffmpeg -f lavfi -i "anoisesrc=d=0.42:c=pink:a=0.8:r=44100" \
  -af "highpass=f=200,lowpass=f=3600,afade=t=out:st=0:d=0.42:curve=exp,volume=0.9" garage-ir.wav
[0:a]asplit=2[d][c];[c][1:a]afir=gtype=peak[w];[d][w]amix=inputs=2:weights=1 0.14:normalize=0
```
**Phone-mic EQ (both paths):** `highpass=120, lowpass=8000, acompressor 2.5:1, highshelf f=4200 g=+2.5, light asoftclip, loudnorm I=-16` (the C1 "clear" chain). Dials: rt60/room size + distance (roominess), wet weight, lowpass (clarity).

**Room vs clarity are TWO dials — balance them.** Adding room can make the voice muffled; a real modern phone is clear even in a room. Clarity = **wider band** (voice `lowpass` ~8 kHz, not 5 kHz) + a small **presence/air lift** (`highshelf=f=4200:g=+2.5`) + **less reverb wet**. Roominess = higher wet + darker/longer IR. Tune both until it's "clearly recorded, but in that space."

**Profile presets (starting points):**
- **Garage, arm's-length — CLEAR (SHIPPED build):** voice `highpass=120, lowpass=8000, acompressor 2.5:1, highshelf f=4200 g=+2.5, light asoftclip, loudnorm I=-16`; IR ~0.4s band-limited; **wet ≈0.14**. Crisp/iPhone-like with the garage still audible underneath. (An earlier wetter, narrower take — LP 5200, wet ≈0.24 — sounded muffled; the user asked for clearer.)
- **Outdoor, on-mic:** almost no reverb (wet ≈0.05); full highs (LP 9–10 kHz); optional faint wind bed very low.
- **Commercial gym, arm's-length:** longer/brighter IR (~0.7s), wet ≈0.3; add low murmur + occasional distant clank bed.
- **Car, on-mic:** very short tight IR (enclosed), boomy low-mids (less highpass), faint engine-hum bed.
- **Small room/bedroom, on-mic:** minimal short reverb (wet ≈0.1), otherwise fairly dry.

Lip-sync + captions are unaffected by the profile — they key off dry word onsets, which convolution reverb doesn't move. So you can re-treat/re-mix the VO acoustically WITHOUT re-syncing or re-transcribing.

## 14. ⭐ Seedance NATIVE AUDIO — the recommended voice path (Round 4, the breakthrough)
After shipping two ads on TTS→treat→lip-sync, the voice still read "a bit AI." We tried preset TTS, room-treated TTS, and the user's own real recording — and the winner was **Seedance generating the character speaking the script itself**. It's the highest realism-per-effort and it **replaces the whole VO+lip-sync chain for talking beats**.

- **How:** generate each talking beat with **`generate_audio: true`** and the beat's line **quoted in the prompt**:
  ```
  The same man from the reference image, close head-and-shoulders phone selfie in his garage,
  grey tee, talking to camera. He speaks out loud, clearly and casually, in his own natural voice:
  "<the beat's exact line>." Natural lip-sync to his speech, soft daylight, handheld selfie. 9:16.
  ```
  Refs: the locked **face** (+ product only if he holds it — but see §3, prefer hands-out-of-frame for corners). **Same face ref on every beat = consistent voice** across beats.
- **Why it beats TTS+sync:** voice + video + lip-sync are generated *together* — perfect mouth match, and the timbre is a real-sounding person on a phone (no synthetic-TTS tell, no `sync_so` re-drive step). It's a better *model for the job*, not more processing.
- **MANDATORY transcribe+trim pass:** the model **improvises filler on short lines** (gibberish before/after), sometimes **repeats a clause** or adds a `*sigh*`. So for every native clip: `whisper.cpp -ml 1 -oj` → read it → **trim to the scripted line's word boundaries** (front-trim lead-in garbage, tail-trim repeats/sighs). Long-enough lines come clean; one-liners need trims. Eyeball the action + listen before compositing.
- **Durations follow the native pace** (~55–58s for our 8 beats vs ~40s sped-up TTS). Don't fight it; set each beat's length to its trimmed clip.
- **Gate it cheaply:** generate the HOOK only first, get the user's ear on the native voice, THEN batch the rest. (One 4-min gen gated a 12-gen run for us.)
- **When to still use TTS+lip-sync (§5/§8):** you need a *specific chosen or cloned* voice, or one guaranteed-identical voice across every beat. Otherwise, native first.
- **Call shape:** `generate_video({params:{model:'seedance_2_0', generate_audio:true, prompt, medias:[{role:'image', value:<faceJobId>}]}})` — `value` (media_id/job_id), not `id`; role `image`→`image_references` auto-coerced. Batch beats with `generate_video_batch` (≤12), poll `jobs_wait([{index, job_id}])`. 429 under load → refire the failed item.
- **Seedance 2.5 (`seedance_2_5`) upgrade path:** native audio, **30s** clips (vs ~15s), omni_reference, plus `video_edit`/`video_extension`, up to 1080p. 30s clips can hold more of the script in ONE take (kills beat-to-beat drift); `video_edit` tweaks a clip without full regen. Don't swap engines mid-ad (keep one look/voice); earmark 2.5 for a fresh build and A/B it.

## 15. Composition with native audio + live crop/cut controls (Round 4)
- **Per-beat audio, not one continuous VO.** With native audio each **stage clip carries its own voice**. In Remotion: **remove the global `<Audio>` and the `muted` prop** on `OffthreadVideo`; each beat's `Sequence` plays its own clip audio. `loudnorm=I=-16:TP=-1.5` each beat so levels match across cuts.
- **Beat-relative captions (so trims don't desync).** Store each word as `{text, beat, relStartMs, relEndMs}` (ms from that beat's clip start). The `Karaoke` component sums the *current* beat durations to get each beat's absolute start, then `abs = beatStart + (relStart − sourceStartMs)` (subtract any per-beat source trim). Absolute-ms captions break the instant a beat length changes. Whisper mis-hears trimmed/accented audio → **hand-correct the caption text** to the real line, keeping the timings (same as the accented-VO lesson).
- **Live crop + cut in Remotion Studio (schema-driven).** Studio isn't a drag NLE, but a `zod` **schema** + `defaultProps` turns each beat into editable controls in the right panel:
  - **Cut:** `durationSec` (play length) + `sourceStartSec` (trim the clip's in-point, `OffthreadVideo startFrom`).
  - **Crop/reframe:** `zoom` (1 = full frame) + `offsetXpct/offsetYpct`, applied as `transform: scale(zoom) translate(x%, y%)` on the video inside an `overflow:hidden` `AbsoluteFill`.
  - `calculateMetadata: ({props}) => ({durationInFrames: sum(beats.durationSec)*fps})` so total length recomputes live.
  - `npm install zod@3` (Remotion 4.x). The user tweaks live + hits Render, or you render with their values via `--props`. Many users still do the *final* cut in **CapCut** — that's fine; hand them a clean full-length master to import.
