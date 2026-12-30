"""Place the Alphetta over the meadow for every frame of its pass. usage: place_all.py step offset"""
import sys, frame
for f in range(429 + int(sys.argv[2]), 640, int(sys.argv[1])): frame.placed(f)
