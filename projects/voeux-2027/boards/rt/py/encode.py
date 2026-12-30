"""Encode the sequence as the composition's muted plate. Missing frames repeat the last one (drafts only)."""
import os, subprocess, sys
out, crf, strict = sys.argv[1], sys.argv[2], sys.argv[3] == "strict"; last = None; miss = 0
with open("../o/list.txt", "w") as L:
    for f in range(726):
        p = os.path.abspath(f"../o/seq/{f:04d}.png")
        if not os.path.exists(p): miss += 1; p = last
        last = p; L.write(f"file '{p}'\nduration {1/30:.8f}\n")
if strict and miss: sys.exit(f"{miss} frames missing")
os.makedirs(os.path.dirname(out), exist_ok=True)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-r", "30", "-f", "concat", "-safe", "0", "-i", "../o/list.txt", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-r", "30", "-frames:v", "726",
    "-c:v", "libx264", "-preset", "medium" if strict else "veryfast", "-crf", crf, "-g", "30", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-movflags", "+faststart", "-an", out], check=True)
print("missing", miss, os.path.getsize(out) // 1000, "KB")
