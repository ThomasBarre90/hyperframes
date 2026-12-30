#!/bin/bash
cd "$(dirname "$0")"; mkdir -p ../o/robo ../o/alpha; P=../bv/bin/python; flt() { grep -E --line-buffered "^phase|^robo|^alpha|Error|error|Traceback|line "; }
$P phases.py 2>&1 | flt
$P robo_frames.py 93 222 1 ../o/robo 24 2>&1 | flt
$P alpha_frames.py 640 640 1 ../o/alpha 128 2>&1 | flt
$P alpha_frames.py 429 639 1 ../o/alpha 16 2>&1 | flt
echo "ALL DONE"
