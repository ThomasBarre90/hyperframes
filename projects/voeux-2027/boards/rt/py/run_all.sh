#!/bin/bash
# Rebuild assets/video/prairie.mp4: about two and a half hours on 4 cores. Every step keeps what is already done.
# Needs ../bv (Python 3.13: bpy pyoidn OpenEXR opencv-python-headless scipy pillow), ../sky (three Poly Haven
# panoramas, see SOURCES.md) and ../m900.ttf (Montserrat 900).
set -e
cd "$(dirname "$0")"; P=../bv/bin/python; mkdir -p ../o/robo ../o/alpha ../o/place ../o/seq
[ -f ../model/robo.json ] || node ../web/export.cjs           # machines and their motion, from the three.js models
[ -f ../sky/light.hdr ] || $P prep_sky.py                     # the sky as a light
$P phases.py                                                  # the ground, at each stage of the thaw and growth
$P robo_frames.py 93 222 1 ../o/robo 24                       # the roboCOMPACT
$P alpha_frames.py 640 640 1 ../o/alpha 128                   # the mown meadow
$P alpha_frames.py 429 639 1 ../o/alpha 16                    # the Alphetta
$P alpha_frames.py 555 612 1 ../o/alpha 16 left               # clippings falling behind it
[ -f ../o/plates.f16 ] || $P plates.py
for o in 0 1 2; do $P place_all.py 3 $o & done; wait         # the Alphetta laid over the meadow
for o in 0 1 2; do $P sequence.py 0 725 3 $o & done; wait     # sky, light, powder, grade
$P encode.py ../../../assets/video/prairie.mp4 14 strict
