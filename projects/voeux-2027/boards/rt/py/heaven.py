"""Everything above the ground: night, blue hour, sunrise, the tree line and the sun itself."""
import os
import cv2, numpy as np
import film, sky
Y0, Y1 = film.CY0, 1500
C = "../o/sky.npz"
X, Y = np.meshgrid(np.arange(film.CX0, film.CX1) + .5, np.arange(Y0, Y1) + .5)
lum = lambda a: a @ np.array([.2126, .7152, .0722])

def build():
    n = sky.view("../sky/qwantani_moonrise_puresky.png", .15, 412, 1000, y0=Y0, y1=Y1)
    d = sky.view("../sky/kloppenheim_06_puresky.png", .61, 412, 1000, y0=Y0, y1=Y1)
    # tree line: conifers against a clear sky, keyed on the sky's brightness
    f, base = 560., 38
    t = sky.view("../sky/stierberg_sunrise.png", .345, 540, f, horizon=film.HORIZON + base, y0=Y0, y1=Y1)
    a = 1 - film.ss(.085, .20, cv2.GaussianBlur((t[..., 2] * .8 + t[..., 1] * .2).astype(np.float32), (0, 0), .5))
    a[Y < film.HORIZON - 130] = 0; a[Y > film.HORIZON + 6] = 1
    # keep only what is rooted: fill downwards
    a = np.maximum.accumulate(cv2.GaussianBlur(a.astype(np.float32), (0, 0), .6), axis=0) * .25 + a * .75
    np.savez(C, night=n.astype(np.float16), day=d.astype(np.float16), trees=(t * a[..., None]).astype(np.float16), a=a.astype(np.float16))
_c = None
def load():
    global _c
    if _c is None:
        if not os.path.exists(C): build()
        z = np.load(C); _c = {k: z[k].astype(np.float32) for k in z.files}
        L = _c["night"]; s = cv2.GaussianBlur(L, (0, 0), 7); _c["stars"] = np.maximum(L - s - .012, 0); _c["nbase"] = cv2.GaussianBlur(s, (0, 0), 12)
    return _c

mixv = lambda a, b, k: np.array(a) * (1 - k) + np.array(b) * k
def grad(stops):
    """Vertical colour ramp: [(row, (r, g, b)), ...]"""
    r = Y[:, 0]; ys = [s[0] for s in stops]
    return np.stack([np.interp(r, ys, [s[1][c] for s in stops]) for c in range(3)], -1)[:, None].astype(np.float32)

SUN_R = 34.0
def sun_row(t): return 1330 - 178 * float(film.smooth(t, 6.8, 10.8))
def sun_pos(t): return 412.0, sun_row(t)

def at(t, shift=0.0):
    """Linear picture of the sky at time t, rows Y0..Y1, and the light of the sun's disc."""
    c = load(); k = film.look(t); d = k["dawn"]; h = film.HORIZON
    b = min(d / .24, 1.0); j = max(0.0, (d - .24) / .76)
    # night: deep blue, a breath of light at the horizon
    N = c["nbase"] * grad([(-440, (.020, .030, .050)), (500, (.040, .070, .120)), (1000, (.075, .150, .230)), (1250, (.16, .26, .33))])
    N = N + c["stars"] * (1.0 - .9 * b) * .55 * grad([(-440, (1, 1, 1)), (900, (.9, .9, .9)), (1240, (.1, .1, .1))])
    # blue hour: the horizon warms first, under the sun
    glow = np.exp(-((X - 412) / 620) ** 2) * np.exp(-np.clip(h - Y, 0, None) / 150)
    B = grad([(-440, (.008, .016, .042)), (400, (.016, .036, .090)), (900, (.050, .085, .170)), (1250, (.150, .150, .200))]) + (glow * .55)[..., None] * np.array([1.0, .40, .16], np.float32)
    # sunrise: the photographed clouds, rich and warm low down, deep above
    D = c["day"]
    if shift: D = cv2.warpAffine(D, np.float32([[1, 0, shift], [0, 1, 0]]), (D.shape[1], D.shape[0]), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    g = lum(D)[..., None]; D = np.maximum(g + (D - g) * 1.45, 0)
    D = D ** 1.25 * grad([(-440, (.10, .155, .30)), (200, (.17, .23, .40)), (650, (.36, .37, .50)), (950, (.92, .68, .58)), (1150, (1.45, .92, .55)), (1250, (1.6, .95, .48))])
    warm = np.exp(-np.hypot((X - 412) / 520, (Y - 1180) / 300) ** 1.3)[..., None] * np.array([1.0, .50, .14], np.float32)
    D = D + warm * .55 * k["sun"]
    S = N * (1 - b) + B * b if j == 0 else B * (1 - j) + D * j
    if 0 < b < 1 or j > 0: pass
    hz = S[int(h - Y0) - 60: int(h - Y0) - 30].mean((0, 1))
    # the disc, before the trees and the digits hide it
    sx, sy = sun_pos(t); r = np.hypot(X - sx, Y - sy)
    disc = (film.ss(SUN_R + 1.5, SUN_R - 1.5, r) * k["rise"] ** .5)[..., None] * np.array([1.0, .78, .42], np.float32)
    S = S + disc * 14.0
    # trees, softened by the morning haze
    a = c["a"][..., None]
    lit = c["trees"] * (np.array(mixv((.05, .085, .15), (.42, .36, .25), d), np.float32) * (.5 + .5 * d)) + a * hz.astype(np.float32) * mixv(.16, .13, d)
    mist = np.exp(-np.abs(Y - h) / 26)[..., None] * a
    lit = lit * (1 - .5 * mist) + a * hz.astype(np.float32) * mist * float(mixv(.42, .30, d))
    return (S * (1 - a) + lit).astype(np.float32), disc[..., 0] * (1 - c["a"])
