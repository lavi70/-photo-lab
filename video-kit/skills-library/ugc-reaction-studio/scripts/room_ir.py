#!/usr/bin/env python3
"""
room_ir.py — generate a PHYSICALLY-MODELLED room impulse response for the
Acoustic Profile step (UGC Reaction Studio). Convolve a dry VO with the result
to place the voice in a real room at a real mic distance.

Requires: pip install pyroomacoustics numpy scipy soundfile   (CPU-only, cross-platform)

Example (garage, phone at arm's length ~0.5 m):
  python3 room_ir.py --room 6.0 3.5 2.6 --rt60 0.45 --distance 0.5 --out garage-ir.wav

Presets (rt60 / typical dims), tune to taste:
  garage        rt60 0.45   room 6.0 3.5 2.6
  bedroom       rt60 0.30   room 4.0 3.5 2.6
  small room    rt60 0.35   room 3.5 3.0 2.6
  commercial gym rt60 0.80  room 20 15 5.0
  car (tight)   rt60 0.12   room 2.4 1.5 1.2
  outdoor       (skip reverb entirely; use wet≈0)
"""
import argparse, numpy as np, soundfile as sf, pyroomacoustics as pra

def make_ir(room_dim, rt60, distance, fs, out):
    e_abs, max_order = pra.inverse_sabine(rt60, room_dim)      # materials from target RT60
    room = pra.ShoeBox(room_dim, fs=fs,
                       materials=pra.Material(e_abs),
                       max_order=min(int(max_order), 17))       # cap reflections for speed
    src = [room_dim[0]*0.5, room_dim[1]*0.4, 1.60]              # mouth ~head height
    mic = [src[0]+distance, src[1], 1.55]                       # phone `distance` metres away
    room.add_source(src)
    room.add_microphone(np.array(mic).reshape(3, 1))
    room.compute_rir()
    ir = room.rir[0][0].astype(np.float32)
    ir = ir / (np.max(np.abs(ir)) + 1e-9)                       # peak-normalise
    sf.write(out, ir, fs)
    print(f"wrote {out}  ({len(ir)/fs:.2f}s, rt60~{rt60}, dist {distance}m)")

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--room", nargs=3, type=float, default=[6.0, 3.5, 2.6], help="LxWxH metres")
    ap.add_argument("--rt60", type=float, default=0.45, help="reverberation time (s)")
    ap.add_argument("--distance", type=float, default=0.5, help="mouth->phone metres")
    ap.add_argument("--fs", type=int, default=44100)
    ap.add_argument("--out", default="room-ir.wav")
    a = ap.parse_args()
    make_ir(a.room, a.rt60, a.distance, a.fs, a.out)
