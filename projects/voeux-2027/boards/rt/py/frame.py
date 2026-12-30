"""Put one frame of the film together, in linear light, then grade it."""
import os, sys, math, numpy as np, cv2
import film, comp, heaven, plates
cv2.setNumThreads(2)
X0, X1, Y0, Y1 = film.CX0, film.CX1, film.CY0, film.CY1; W, H = X1 - X0, Y1 - Y0
PIV = (540., 1200.)
gx = np.arange(X0, X1, dtype=np.float32) + .5
rnd = np.random.default_rng

def crop(path):
    r = comp.read(path); al, no, a = plates.denoise_frame(r)
    # studio lamps mirrored in bare metal burn out: ease them, and the hottest glints, by their own light
    C = r["Combined"][..., :3].copy(); mk = np.clip(r["matte"][..., :1], 0, 1)
    for g, top in (("fill", .16), ("kick", .18)):
        c = r.get("Combined_" + g)
        if c is not None: p = c[..., :3].max(-1, keepdims=True); C -= mk * c[..., :3] * (1 - np.where(p > top * .5, (top * .5 + top * (1 - np.exp(-(p - top * .5) / top))) / np.maximum(p, 1e-6), 1))
    r["Combined"] = np.maximum(C, 0)
    # position: the render writes its own rectangle in the header
    return comp.denoise(r["Combined"], al, no), a, r["sway"][..., 0], np.clip(r["matte"][..., 0], 0, 1)

def place(G, A, S, M, path, x0, y0, feather=26):
    """Lay a machine render over the ground plates; keep the clean plate wherever nothing changed."""
    c, a, s, m = crop(path); h, w = a.shape[:2]; iy, ix = y0 - Y0, x0 - X0
    e = np.ones((h, w), np.float32)
    ramp = lambda n: np.clip((np.arange(n) + .5) / feather, 0, 1).astype(np.float32)
    if x0 > X0: e *= ramp(w)[None]
    if x0 + w < X1: e *= ramp(w)[::-1][None]
    if y0 + h < 1568: e *= ramp(h)[::-1][:, None]      # past that row the lens sees nothing
    bg, ba = G[iy:iy + h, ix:ix + w], A[iy:iy + h, ix:ix + w]
    d = np.abs(c - bg).max(-1) / (np.maximum(c, bg).max(-1) + .05) + np.abs(a - ba)[..., 0]
    d = cv2.GaussianBlur(d, (0, 0), 5); k = film.ss(.10, .30, d).astype(np.float32)
    k = np.maximum(k, cv2.GaussianBlur(m, (0, 0), 3) * 3).clip(0, 1) * e
    k = k[..., None]
    G[iy:iy + h, ix:ix + w] = bg * (1 - k) + c * k; A[iy:iy + h, ix:ix + w] = ba * (1 - k) + a * k
    k = k[..., 0]; S[iy:iy + h, ix:ix + w] = S[iy:iy + h, ix:ix + w] * (1 - k) + s * k
    M[iy:iy + h, ix:ix + w] = np.maximum(M[iy:iy + h, ix:ix + w], m * e)

def wind(G, A, S, M, t):
    """Blades lean by their own length: a steady breath, and gusts that cross the field."""
    s = cv2.GaussianBlur(cv2.dilate(S * (1 - np.clip(M * 2, 0, 1)), np.ones((3, 5))), (0, 0), 2.2)
    Y = np.arange(1000, Y1, dtype=np.float32)[:, None]
    g = np.sin(t * 1.15 - gx[None] * .0052 + Y * .0016); br = .5 * np.sin(t * 2.1 + gx[None] * .031 + Y * .021) + .5 * np.sin(t * 2.9 - gx[None] * .017 + Y * .043)
    d = s * (.060 * br + .16 * g ** 3 + .02).astype(np.float32); d = np.clip(d, -7, 7)
    n = Y1 - 1000; i = 1000 - Y0
    mx = (np.arange(W, dtype=np.float32)[None] - d).astype(np.float32); my = np.repeat(np.arange(n, dtype=np.float32)[:, None], W, 1) - np.abs(d) * .12
    q = np.concatenate([np.log1p(G[i:] * 6), A[i:]], -1); q = cv2.remap(q, mx, my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    G[i:] = np.expm1(np.maximum(q[..., :3], 0)) / 6; A[i:] = np.clip(q[..., 3:4], 0, 1)

def dots(buf, x, y, r, a, scale=1.0):
    """Soft round grains drawn additively in a coverage buffer; r in pixels."""
    h, w = buf.shape
    ok = (a > .002) & (x > -r) & (x < w + r) & (y > -r) & (y < h + r)
    for X, Y, R, al in zip(x[ok], y[ok], r[ok], a[ok]):
        R = max(R, .6); n = int(math.ceil(R + 1)); ix, iy = int(X), int(Y); xa, xb, ya, yb = max(ix - n, 0), min(ix + n + 1, w), max(iy - n, 0), min(iy + n + 1, h)
        if xa >= xb or ya >= yb: continue
        d = np.hypot(np.arange(xa, xb)[None] + .5 - X, np.arange(ya, yb)[:, None] + .5 - Y)
        k = np.clip((R + .7 - d) / max(1.4, R * .55), 0, 1); buf[ya:yb, xa:xb] += k * k * (3 - 2 * k) * al

_tb = None
def _turb():
    """Tileable wisps, from fine to broad."""
    global _tb
    if _tb is None:
        w = rnd(77).normal(0, 1, (1024, 1024)).astype(np.float32); F = np.fft.rfft2(w); fy = np.fft.fftfreq(1024)[:, None]; fx = np.fft.rfftfreq(1024)[None]; r = np.hypot(fx, fy); r[0, 0] = 1
        n = np.fft.irfft2(F * np.where(r > 1 / 260, r ** -1.45, 0)).astype(np.float32); n /= n.std(); _tb = np.clip(.72 + .62 * n, .04, 2.4).astype(np.float32)
    return _tb
def puffs(t):
    """Fine powder hanging in the plume: soft clouds that grow and fade."""
    r = rnd(8); n = 1500; te = r.uniform(film.ROBO["t0"] - .1, film.ROBO["t1"], n); mouth = np.arange(n) % 4 == 0; a = t - te; g = 620 / film.ROBO_Z
    out = .35 + .65 * r.random(n); X = film.robo_x(te)
    x0 = np.where(mouth, X + (.86 + .1 * r.random(n)) * g, X + (.40 + r.normal(0, .03, n)) * g); y0 = np.where(mouth, film.py(.10 + .14 * r.random(n), film.ROBO_Z), film.py(.885, film.ROBO_Z))
    vx = np.where(mouth, 2.1 * (.15 + 1.1 * r.random(n)), 1.1 - 3.1 * out + r.normal(0, .25, n)) * g; vy = np.where(mouth, .15 + .5 * r.random(n), 2.95 * out * (.72 + .4 * r.random(n))) * g
    b = np.maximum(a, 0); e = (1 - np.exp(-1.6 * b)) / 1.6; x = x0 + vx * e; y = y0 - vy * e + .5 * 1.5 * g * b * b
    life = np.where(mouth, .55 + .3 * r.random(n), 1.0 + .7 * r.random(n)); k = b / life
    al = np.where((a > 0) & (k < 1), np.clip(k / .06, 0, 1) * np.clip(1 - k, 0, 1) ** 1.5, 0) * np.where(mouth, .060, .085) * (.5 + r.random(n))
    R = np.where(mouth, 8 + 30 * r.random(n), 9 + 24 * r.random(n)) * (1 + 1.9 * k)
    q = 4; buf = np.zeros((H // q, W // q), np.float32); dots(buf, (x - X0) / q, (y - Y0) / q, R / q, al)
    buf = cv2.resize(cv2.GaussianBlur(buf, (0, 0), 1.6), (W, H), interpolation=cv2.INTER_CUBIC)
    y0_, y1_ = 860 - Y0, 1330 - Y0; Yg, Xg = np.mgrid[y0_:y1_, 0:W].astype(np.float32); rx = film.robo_x(t)
    tx = cv2.remap(_turb(), (Xg - .55 * rx + 9 * np.sin(Yg / 37 + t * 3)) % 1024, (Yg + 70 * t) % 1024, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    buf[y0_:y1_] *= tx
    # broken up, so that it reads as powder rather than as fog
    return 1 - np.exp(-np.maximum(buf, 0) * 1.15)

def flakes(t, amount):
    """Falling snow at three depths, in screen pixels: the near ones are out of focus."""
    r = rnd(21); n = 520; dep = r.random(n) ** 2.2; R = 1.1 + 2.0 * r.random(n) * (.4 + dep) + 13 * np.clip(dep - .72, 0, 1) ** 1.2 * 3
    sp = 60 + 230 * dep + 40 * r.random(n); ph = r.random(n) * 6.283
    y = (r.random(n) * 2040 + t * sp) % 2040 - 60; x = (r.random(n) * 1180 + t * (12 + 46 * dep) + np.sin(t * (.6 + .5 * r.random(n)) + ph) * (6 + 22 * dep)) % 1180 - 50
    on = np.clip((amount - r.random(n) * .85) / .15, 0, 1); al = np.where(R > 6, .20, .80) * (.55 + .45 * r.random(n)) * on
    buf = np.zeros((1920, 1080), np.float32); dots(buf, x, y, R, al); return np.clip(buf, 0, 1)

def motes(t, amount, pan):
    """Pollen floating in the low sun."""
    r = rnd(33); n = 230; dep = r.random(n); R = 1.0 + 1.5 * r.random(n) + np.where(dep > .90, 5 + 8 * r.random(n), 0)
    sp = 9 + 26 * r.random(n); ph = r.random(n) * 6.283
    y = 1830 - (r.random(n) * 1100 + t * sp) % 1100 + pan * .7; x = (r.random(n) * 1180 + t * (4 + 14 * dep) + 20 * np.sin(t * .5 + ph)) % 1180 - 50
    tw = .55 + .45 * np.sin(t * (1.2 + r.random(n)) + ph * 5); al = np.where(R > 4, .10, .75) * tw * np.clip((amount - r.random(n) * .8) / .2, 0, 1)
    fade = np.clip(np.minimum(y - pan * .7 - 730, 1830 + pan * .7 - y) / 160, 0, 1)
    buf = np.zeros((1920, 1080), np.float32); dots(buf, x, y, R, al * fade); return buf

def rays(vis, sx, sy, n=36, reach=.78):
    """Light shafts: what is left of the sun's light, smeared away from it past the grass."""
    q = 4; v = cv2.resize(vis, (W // q, H // q), interpolation=cv2.INTER_AREA); cx, cy = (sx - X0) / q, (sy - Y0) / q; acc = v.copy(); tot = 1.0
    for i in range(1, n):
        s = 1 + reach * i / n * 2.6; w = (1 - i / n) ** 1.6; Mx = np.float32([[s, 0, cx * (1 - s)], [0, s, cy * (1 - s)]])
        acc += w * cv2.warpAffine(v, Mx, (v.shape[1], v.shape[0]), flags=cv2.INTER_LINEAR); tot += w
    return cv2.resize(cv2.GaussianBlur(acc / tot, (0, 0), 1.2), (W, H), interpolation=cv2.INTER_CUBIC)

B0, B1, F0 = 540, 1568, 1318                      # rows the pass touches; first row of the near grass
def placed(f):
    """The Alphetta over the meadow, before wind and light effects. Kept on disk: its neighbours need it too."""
    p = f"../o/place/{f:04d}.npy"
    if not os.path.exists(p):
        t = f / 30; i = 1000 - Y0; G = np.zeros((H, W, 3), np.float32); A = np.zeros((H, W, 1), np.float32); S = np.zeros((H, W), np.float32); M = np.zeros((H, W), np.float32)
        G[i:], A[i:], S[i:] = plates.ground(t); load_static(G, A, S, film.ss(.10, .30, t - film.mown_at(film.wx(gx, film.DIGIT_Z))))
        for tag in ("L", ""):
            q = f"../o/alpha/{f:04d}{tag}.exr"
            if os.path.exists(q): x0, y0 = origin(q); place(G, A, S, M, q, x0, y0)
        os.makedirs("../o/place", exist_ok=True); np.save(p[:-4] + ".tmp.npy", np.concatenate([G, A, S[..., None], M[..., None]], -1)[B0 - Y0:B1 - Y0].astype(np.float16)); os.replace(p[:-4] + ".tmp.npy", p)
    return np.load(p, mmap_mode="r")

def pass_by(f, G, A, S, M, sigma=5.0):
    """In low sun a shadow has soft edges, and it sweeps the grass at our feet in a single frame:
    spread that light over a few frames, more and more towards the lens."""
    a, b = B0 - Y0, B1 - Y0; q = placed(f).astype(np.float32); G[a:b], A[a:b], S[a:b], M[a:b] = q[..., :3], q[..., 3:4], q[..., 4], q[..., 5]
    n = int(3 * sigma); acc = 0; tot = 0
    for d in range(-n, n + 1):
        w = math.exp(-.5 * (d / sigma) ** 2); acc = acc + w * placed(min(max(f + d, 429), 639))[F0 - B0:, :, :3].astype(np.float32); tot += w
    y = np.arange(F0, B1) + .5; k = film.ss(1326, 1410, y).astype(np.float32)[:, None, None]; k = k * (1 - np.clip(M[F0 - Y0:b] * 2, 0, 1))[..., None]
    G[F0 - Y0:b] = G[F0 - Y0:b] * (1 - k) + acc / tot * k

def linear(f):
    """The world canvas at frame f, before the camera move."""
    t = f / 30; k = film.look(t); G = np.zeros((H, W, 3), np.float32); A = np.zeros((H, W, 1), np.float32); S = np.zeros((H, W), np.float32); M = np.zeros((H, W), np.float32)
    i = 1000 - Y0
    if f >= 640: load_static(G, A, S)
    else: G[i:], A[i:], S[i:] = plates.ground(t)
    if 93 <= f <= 222:
        x = film.robo_x(t)
        for tag, (a, b, c, d) in (("b", (x - 780, x - 326, 830, 1296)), ("a", (x - 330, x + 520, 830, 1500))):
            p = f"../o/robo/{f:04d}{tag}.exr"
            if os.path.exists(p): place(G, A, S, M, p, max(X0, math.floor(a)), math.floor(c))
    if 429 <= f <= 639: pass_by(f, G, A, S, M)
    if f > 480:                                   # light reaches the stubble once the digits are down
        X = film.wx(gx, film.DIGIT_Z); up = film.ss(.1, .9, t - film.mown_at(X)); Yr = np.arange(1270, 1340) + .5; band = np.exp(-((Yr - 1304) / 9.) ** 2)[:, None] * up[None] * ((X > film.wx(20, 1.3)) & (X < film.wx(1010, 1.3)))[None]
        j = 1270 - Y0; G[j:j + 70] *= (1 + .55 * band * (1 - np.clip(M[j:j + 70] * 2, 0, 1)))[..., None].astype(np.float32)
    wind(G[:], A, S[i:], M[i:], t)
    sky, disc = heaven.at(t, shift=1.6 * (t - 9)); ny = heaven.Y1 - Y0
    out = G; out[:ny] += (1 - A[:ny]) * sky
    # powder
    if 92 < f < 285:
        p = puffs(t)[..., None]; sl = snow_light(t); warm = min(k["dawn"] / .24, 1) * .6; lit = (sl * (1 - warm) + sl.mean() * np.array([1.12, .98, 1.02], np.float32) * warm) * 1.25 + np.array([.50, .44, .36], np.float32) * k["sun"] * .4
        out = out * (1 - p) + p * lit
    # the sun: glow and shafts, only from the part of the disc that shows
    if k["rise"] > .02:
        sx, sy = heaven.sun_pos(t); vis = np.zeros((H, W), np.float32); vis[:ny] = disc * (1 - A[:ny, :, 0]); seen = float(vis.sum() / (math.pi * heaven.SUN_R ** 2))
        col = np.array([1.0, .62, .26], np.float32); v4 = cv2.resize(vis, (W // 4, H // 4), interpolation=cv2.INTER_AREA); g = sum(cv2.GaussianBlur(v4, (0, 0), s) * w for s, w in ((4, 1.6), (14, 3.2), (42, 7.0)))
        out += cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)[..., None] * col * .95
        glowmap = np.zeros((H, W), np.float32); rr = np.hypot(gx[None] - sx, np.arange(Y0, Y1)[:, None] + .5 - sy); glowmap = np.exp(-(rr / 62) ** 2).astype(np.float32); glowmap[:ny] *= (1 - A[:ny, :, 0]) * (1 - heaven.load()["a"] * .9); glowmap[ny:] = 0
        out += rays(glowmap, sx, sy)[..., None] * col * 1.5 * k["sun"] * k["rise"]
        # veil: air lit by the sun in front of everything
        out += (np.exp(-rr / 330) * .055 * k["sun"])[..., None] * col
    return out, k
def origin(p): return tuple(map(int, open(p[:-4] + ".xy").read().split()))
_s = None
def load_static(G, A, S, on=None):
    """The mown meadow; `on` (one weight per column) says where the flail has already been."""
    global _s
    if _s is None:
        c, a, s, m = crop("../o/alpha/0640.exr"); x0, y0 = origin("../o/alpha/0640.exr"); g, ga, gs = (q.copy() for q in plates.ground(19.5)); h = a.shape[0]; j = 1000 - y0
        e = np.clip((np.arange(h)[::-1] + .5) / 26, 0, 1)[:, None, None].astype(np.float32); e, c, a, s = e[j:], c[j:], a[j:], s[j:]; n = len(e)
        g[:n] = g[:n] * (1 - e) + c * e; ga[:n] = ga[:n] * (1 - e) + a * e; gs[:n] = gs[:n] * (1 - e[..., 0]) + s * e[..., 0]; _s = (g, ga, gs)
    g, ga, gs = _s; i = 1000 - Y0; k = np.ones(W, np.float32) if on is None else on.astype(np.float32); K = k[None, :, None]
    G[i:] = G[i:] * (1 - K) + g * K; A[i:] = A[i:] * (1 - K) + ga * K; S[i:] = S[i:] * (1 - k[None]) + gs * k[None]
_sn = None
def snow_light(t):
    """The light the snow cover really returns at time t: flakes and powder are lit the same way."""
    global _sn
    if _sn is None:
        plates.ground(0); P = plates._A[100:1000:9, 0, 330:800:7].astype(np.float32).reshape(-1, 14); _sn = [P[:, 3 * j: 3 * j + 3].mean(0) for j in range(4)]
    w = plates_w(t); return sum(a * np.array(w[g], np.float32) for a, g in zip(_sn, ("sky", "sun", "moon", "fill"))).astype(np.float32)
def plates_w(t):
    import stage_w; return stage_w.weights(t)

vy, vx = np.mgrid[0:1920, 0:1080].astype(np.float32); VIG = 1 - .30 * np.clip(np.hypot((vx - 540) / 900, (vy - 1000) / 1350), 0, 1.3) ** 2.4
def exposure(k): d = k["dawn"]; return float(np.interp(d, [0, .24, .6, 1], [2.1, 1.7, 1.12, 1.0]))
def finish(L, k, t, f):
    """Camera move, what floats before the lens, grade and grain. Returns 8-bit sRGB."""
    z, p = k["zoom"], k["pan"]
    M = np.float32([[z, 0, PIV[0] - z * PIV[0] + z * X0], [0, z, PIV[1] - z * PIV[1] + p + z * Y0]])
    # pixel centres
    M[0, 2] += .5 * z - .5; M[1, 2] += .5 * z - .5
    s = cv2.warpAffine(np.log1p(np.maximum(L, 0) * 6), M, (1080, 1920), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); s = np.expm1(np.maximum(s, 0)) / 6
    snow = 1 - float(film.smooth(t, 3.4, 7.6))
    if snow > .01: a = flakes(t, snow)[..., None]; s = s * (1 - a) + a * snow_light(t) * 1.9
    m = float(film.smooth(t, 8.2, 10.8))
    if m > .01: s += motes(t, m, p)[..., None] * np.array([1.0, .70, .30], np.float32) * .85
    s *= VIG[..., None]
    y = comp.tone(s, exposure(k)).astype(np.float32)
    # a gentle S-curve and a little more colour
    y = y + .055 * np.sin((y - .5) * 2 * np.pi) * np.where(y < .5, .8, .6) * 1.0; g = y @ np.array([.2126, .7152, .0722], np.float32); y = g[..., None] + (y - g[..., None]) * 1.07
    n = rnd(1000 + f).normal(0, 1, (1920, 1080)).astype(np.float32); y += (cv2.GaussianBlur(n, (0, 0), .55) * .0125 * (1 - .6 * g))[..., None]
    return (np.clip(y, 0, 1) * 255 + .5).astype(np.uint8)
def make(f):
    L, k = linear(f); return finish(L, k, f / 30, f)
if __name__ == "__main__":
    from PIL import Image
    for f in map(int, sys.argv[2:]): Image.fromarray(make(f)).save(f"{sys.argv[1]}/{f:04d}.png"); print("frame", f, flush=True)
