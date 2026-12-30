"""Assemble a range of frames; existing ones are kept. usage: sequence.py first last step offset"""
import sys, os
from PIL import Image
import frame
a, b, st, of = map(int, sys.argv[1:5]); out = "../o/seq"
for f in range(a + of, b + 1, st):
    p = f"{out}/{f:04d}.png"
    if os.path.exists(p): continue
    Image.fromarray(frame.make(f)).save(p + ".tmp.png", compress_level=2); os.rename(p + ".tmp.png", p)
    if f % 30 == of: print("seq", f, flush=True)
