"""Cut the music to the film and build the two machine sounds (see SOURCES.md).

usage: python make_sound.py MUSIC.wav SFX_DIR OUT_DIR
"""
import subprocess, sys
import numpy as np

SR = 48000
music_src, sfx, out = sys.argv[1:4]


def load(path, ch=2, ss=0, t=None):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(ss)] + (["-t", str(t)] if t else [])
    cmd += ["-i", path, "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).copy()


def save(x, path, rate="192k", af="anull"):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-af", af, "-b:a", rate, path],
                   input=x.astype(np.float32).tobytes(), check=True)


# ---- music: the orchestra's first two bars are played twice, so the last chord falls at 23 s
x = load(music_src)
START, ENTRY, BAR = 39.15, 47.63, 2.0735


def best_offset(a, b, width=0.09, win=1.2):
    """Shift of b that lines its attacks up with a's (same tempo, same instruments)."""
    def env(t):
        s = x[int((t - win / 2) * SR) : int((t + win / 2) * SR)].mean(1)
        e = np.sqrt(np.convolve(s**2, np.ones(480) / 480, "same"))[::48]
        return np.maximum(np.diff(np.log(e + 1e-4)), 0)
    ea = env(a)
    shifts = np.arange(-width, width, 0.001)
    score = [np.dot(ea, env(b + d)) / np.linalg.norm(ea) / np.linalg.norm(env(b + d)) for d in shifts]
    return shifts[int(np.argmax(score))], max(score)


jump_from = ENTRY + 2 * BAR
d, sc = best_offset(ENTRY, jump_from)
jump_from += d
print(f"splice {jump_from:.3f} -> {ENTRY:.3f} (attack match {sc:.2f}, shift {d*1000:.0f} ms)")
pre, xf = 0.035, 0.03  # leave just before the attack
i1, i0, n = int((jump_from - pre) * SR), int((ENTRY - pre) * SR), int(xf * SR)
a = x[int(START * SR) : i1 + n].copy()
b = x[i0 : int((ENTRY + 5 * BAR + 1.6) * SR)].copy()
r = np.sin(np.linspace(0, np.pi / 2, n))[:, None]
a[-n:] = a[-n:] * r[::-1] + b[:n] * r
y = np.concatenate([a, b[n:]])[: int(24.2 * SR)]
y[: SR // 2] *= np.linspace(0, 1, SR // 2)[:, None]
k = int(0.95 * SR)
y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None]
print("music", len(y) / SR, "s; last chord at", round((i1 - START * SR) / SR + pre + 5 * BAR, 2))
save(y, f"{out}/musique.mp3", af="volume=2.5dB,alimiter=limit=0.84:level=false")


def panned(mono, points, gains):
    t = np.arange(len(mono)) / SR
    p = np.interp(t, *zip(*points)) * np.pi / 4 + np.pi / 4
    g = np.interp(t, *zip(*gains))
    return np.stack([mono * np.cos(p) * g, mono * np.sin(p) * g], 1)


def level(m, db):
    return m * 10 ** (db / 20) / np.sqrt((m**2).mean())


# ---- roboCOMPACT: a small tractor crosses from left to right (film 3.0 to 7.8 s)
e = load(f"{sfx}/162188.wav", 1, ss=0.8, t=4.8)[:, 0]
e = level(e, -20)
save(panned(e, [(0, -0.8), (4.6, 0.8)], [(0, 0), (0.9, 0.7), (2.2, 1), (3.6, 0.7), (4.8, 0)]), f"{out}/robot.mp3", "128k", "highpass=f=70")

# ---- Alphetta: engine from the right, then the flails going through the grass (14.2 to 20.6 s)
eng = level(load(f"{sfx}/156223.wav", 1, ss=6, t=6.4)[:, 0], -24)
mow = level(load(f"{sfx}/97596.wav", 1, ss=1.6, t=5.0)[:, 0], -18)
m = np.zeros(len(eng))
at = int(2.05 * SR)  # the head reaches the first digit at 16.3 s
m[at:] = mow[: len(m) - at]
bus = panned(eng, [(0, -0.9), (2.1, -0.1), (4.5, 0.4), (6.4, 0.9)], [(0, 0), (1.2, 0.8), (2.4, 1), (4.7, 0.8), (6.4, 0)])
bus += panned(m, [(0, -0.7), (2.1, -0.7), (4.6, 0.7)], [(0, 0), (2.05, 0), (2.25, 1), (4.5, 1), (5.1, 0.25), (5.6, 0), (6.4, 0)])
save(bus, f"{out}/bras.mp3", "128k", "highpass=f=70,lowpass=f=9000")
