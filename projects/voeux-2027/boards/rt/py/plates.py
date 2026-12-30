"""Denoise the growth plates once and pack them by column, so a frame only reads what it needs.
File order: column, stage, row, channel. Channels: sky rgb, sun rgb, moon rgb, fill rgb, alpha, sway."""
import os, sys, numpy as np, film, comp
from phases import FR
OUT = "../o/plates.f16"; Y0, Y1 = 1000, 1920
SHAPE = (film.CX1 - film.CX0, len(FR), Y1 - Y0, 14)

def denoise_frame(r):
    al, no = r["Denoising Albedo"], r["Denoising Normal"]
    a = np.clip(comp.denoise(np.repeat(r["Combined"][..., 3:4], 3, -1), al, no, hdr=False)[..., :1], 0, 1)
    return al, no, a
def build():
    A = np.lib.format.open_memmap(OUT + ".tmp", "w+", np.float16, SHAPE) if not os.path.exists(OUT + ".tmp") else np.lib.format.open_memmap(OUT + ".tmp", "r+")
    for i, f in enumerate(FR):
        mark = f"../o/phase/{f:+04d}.ok"; p = f"../o/phase/{f:+04d}.exr"
        if os.path.exists(mark) or not os.path.exists(p): continue
        r = comp.read(p); al, no, a = denoise_frame(r); ch = []
        for g in ("sky", "sun", "moon", "fill"):
            c = r.get(f"Combined_{g}")
            ch.append(np.zeros(a.shape[:2] + (3,), np.float32) if c is None or c.max() == 0 else comp.denoise(c, al, no))
        S = np.concatenate(ch + [a, r["sway"][..., :1]], -1)
        A[:, i] = S.transpose(1, 0, 2).astype(np.float16); open(mark, "w").close()
        print("plate", f, S.shape, flush=True)
    A.flush()
    if all(os.path.exists(f"../o/phase/{f:+04d}.ok") for f in FR): os.rename(OUT + ".tmp", OUT); print("complete")
_A = None
def ground(t):
    """Lit colour (premultiplied), alpha and sway of rows 1000..1920 at time t."""
    global _A
    if _A is None: _A = np.load(OUT if os.path.exists(OUT) else OUT + ".tmp", mmap_mode="r")
    import stage_w
    x = np.arange(film.CX0, film.CX1) + .5; a = np.clip((t - film.grown_at(x)) * 30, FR[0], FR[-1])
    i = np.clip(np.searchsorted(FR, a, "right") - 1, 0, len(FR) - 2); fr = np.array(FR, float); k = (a - fr[i]) / (fr[i + 1] - fr[i])
    if FR[0] < 0: k = np.where(i == 0, 0, k)            # untouched snow until the blower arrives
    c = np.arange(len(x)); P = _A[c, i].astype(np.float32); m = k > 0
    if m.any(): P[m] += (_A[c[m], i[m] + 1].astype(np.float32) - P[m]) * k[m, None, None].astype(np.float32)
    P = P.transpose(1, 0, 2); w = stage_w.weights(t)
    C = sum(P[..., 3 * j: 3 * j + 3] * np.array(w[g], np.float32) for j, g in enumerate(("sky", "sun", "moon", "fill")))
    return C, P[..., 12:13], P[..., 13]
if __name__ == "__main__": build()
