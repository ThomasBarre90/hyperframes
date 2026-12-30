"""The meadow, the digits and the snow, as real geometry that depends on a phase or on a time.

Everything that grows is described by `start` (seconds after the machine has left its column)
and `length` (seconds to full size). grow(phase) gives every element the same phase, which is
how the growth plates are rendered; grow(None, t) gives each its true phase at time t."""
import math, sys
import bpy
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import film
from machine import N, lin

def mask():
    im = Image.new("L", (1080, 1920)); d = ImageDraw.Draw(im)
    ft = ImageFont.truetype("../m900.ttf", 350)
    w = [ft.getlength(c) - 6 for c in "2027"]; x = 537 - sum(w) / 2
    for c, k in zip("2027", w):
        d.text((x, film.BASE_Y + 6), c, 255, font=ft, anchor="ls"); x += k
    return np.asarray(im, np.float32) / 255
MASK = mask()
_z = np.where(MASK.max(0) > .5)[0]
ZERO_X = 412.0

def vnoise(x, y, seed=0):
    """Smooth value noise, vectorised."""
    r = np.random.default_rng(seed).random((256, 256))
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi
    fx, fy = fx*fx*(3-2*fx), fy*fy*(3-2*fy)
    g = lambda a, b: r[a & 255, b & 255]
    return (g(xi, yi)*(1-fx) + g(xi+1, yi)*fx)*(1-fy) + (g(xi, yi+1)*(1-fx) + g(xi+1, yi+1)*fx)*fy
def fbm(x, y, seed=0, o=4):
    s = 0; a = .5
    for i in range(o): s = s + a * vnoise(x, y, seed + i); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= .5
    return s / (1 - .5 ** o)

SEG = 5
def blades(P, D, L, W, side, droop, g, uvk, sway):
    """Curved, folded leaves. P roots, D unit directions, side: unit widths; g growth 0..1."""
    n = len(P); u = np.linspace(0, 1, SEG + 1)
    g = np.clip(g, 0, 1); lg = L * (1 - (1 - g) ** 3); wg = W * (.45 + .55 * g)
    prof = np.array([.62, 1, 1.0, .82, .5, 0.0])
    V = np.empty((n, SEG * 2 + 1, 3), np.float32); U = np.empty((n, SEG * 2 + 1), np.float32)
    bend = droop * (g[:, None] ** 1.5)
    for i, a in enumerate(u):
        c = P + D * (lg * a)[:, None] + bend * (lg * a * a)[:, None]
        if i == SEG: V[:, 2 * SEG] = c; U[:, 2 * SEG] = 1
        else:
            o = side * (wg * prof[i] * .5)[:, None]
            V[:, 2*i] = c - o; V[:, 2*i+1] = c + o; U[:, 2*i] = U[:, 2*i+1] = a
    return V, U
_q = []
for i in range(SEG - 1): _q.append((2*i, 2*i+1, 2*i+3, 2*i+2))
QUADS = np.array(_q, np.int32); TIP = np.array([2*SEG-2, 2*SEG-1, 2*SEG], np.int32)
NV = 2 * SEG + 1

class Leaves:
    """One mesh object holding many leaves; .set(...) refreshes positions only."""
    def __init__(self, name, coll, mat, n, rnd, tone, gloss=None):
        self.n = n; me = self.me = bpy.data.meshes.new(name)
        off = (np.arange(n, dtype=np.int32) * NV)
        nq = len(QUADS)
        loops = np.concatenate([(off[:, None, None] + QUADS[None]).reshape(n, -1), off[:, None] + TIP[None]], 1).ravel()
        per = np.concatenate([np.full(nq, 4), [3]]).astype(np.int32); tot = np.tile(per, n)
        start = np.concatenate([[0], np.cumsum(tot)[:-1]]).astype(np.int32)
        me.vertices.add(n * NV); me.loops.add(len(loops)); me.loops.foreach_set("vertex_index", loops)
        me.polygons.add(len(tot)); me.polygons.foreach_set("loop_start", start)
        me.polygons.foreach_set("use_smooth", np.ones(len(tot), bool))
        for k, v in (("rnd", rnd), ("tone", tone)):
            a = me.attributes.new(k, "FLOAT", "POINT"); a.data.foreach_set("value", np.repeat(v.astype(np.float32), NV))
        self.u = me.attributes.new("u", "FLOAT", "POINT"); self.s = me.attributes.new("sway", "FLOAT", "POINT")
        me.materials.append(mat)
        self.ob = bpy.data.objects.new(name, me); coll.objects.link(self.ob); self.first = True
    def set(self, V, U, sway):
        self.me.vertices.foreach_set("co", V.ravel()); self.s.data.foreach_set("value", sway.astype(np.float32).ravel())
        self.u.data.foreach_set("value", U.ravel())
        self.me.update(calc_edges=self.first); self.first = False; self.me.update_tag()

def leaf_material(name, root, tip, back, dry, gloss=.50):
    """Thin leaf: reflects green, lets yellow-green light through, waxy sheen."""
    k = N(name)
    at = lambda n: k.n("ShaderNodeAttribute", attribute_name=n).outputs["Fac"]
    u, r, tone = at("u"), at("rnd"), at("tone")
    base = k.mixc(k.math("POWER", u, .8), root, tip)
    hue = k.n("ShaderNodeHueSaturation", {"Hue": k.ramp(r, 0, 1, .478, .515), "Saturation": k.ramp(tone, 0, 1, .82, 1.12), "Value": k.ramp(tone, 0, 1, .68, 1.28), "Color": base}).outputs[0]
    dryf = k.math("MULTIPLY", k.ramp(r, .955, .965), .85)
    dryf = k.math("MAXIMUM", dryf, k.math("MULTIPLY", k.ramp(r, .70, .95), k.ramp(u, .72, 1.0, 0, .55)))
    col = k.mixc(dryf, hue, dry)
    wk = k.n("ShaderNodeAttribute", attribute_name="wake").outputs["Fac"]
    col = k.mixc(k.math("MULTIPLY", k.math("SUBTRACT", 1.0, wk), .75), col, (.105, .110, .040, 1))
    trc = k.mixc(k.math("MULTIPLY", wk, .55), col, back)
    df = k.n("ShaderNodeBsdfDiffuse", {0: col}); tl = k.n("ShaderNodeBsdfTranslucent", {0: trc})
    m1 = k.n("ShaderNodeMixShader", {0: .48}); k.t.links.new(df.outputs[0], m1.inputs[1]); k.t.links.new(tl.outputs[0], m1.inputs[2])
    gl = k.n("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": gloss})
    fr = k.n("ShaderNodeFresnel", {"IOR": 1.42}).outputs[0]
    m2 = k.n("ShaderNodeMixShader", {0: k.math("MULTIPLY", fr, .27)}); k.t.links.new(m1.outputs[0], m2.inputs[1]); k.t.links.new(gl.outputs[0], m2.inputs[2])
    aov = k.t.nodes.new("ShaderNodeOutputAOV"); aov.aov_name = "sway"; k.t.links.new(at("sway"), aov.inputs["Value"])
    return k.surface(m2)

GREEN = dict(root=(.030, .075, .010, 1), tip=(.150, .310, .030, 1), back=(.36, .60, .045, 1), dry=(.36, .27, .10, 1))
FRESH = dict(root=(.040, .100, .012, 1), tip=(.190, .370, .035, 1), back=(.42, .66, .050, 1), dry=(.36, .30, .10, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

class Field:
    def __init__(self, sc, density=1.0, near_only=False):
        self.sc = sc; coll = sc.collection
        self.mat = leaf_material("grass", **GREEN); self.fresh = leaf_material("fresh", **FRESH)
        r = np.random.default_rng(41); L = []
        # ---- lawn: by rings of depth, thinner and longer blades close to the lens
        half = math.tan(math.radians(43))
        for z0, z1, per, h, w in ((.075, .35, 42000, .036, .0022), (.35, .8, 24000, .038, .0024), (.8, 1.7, 15000, .042, .0027),
                                  (1.7, 3.4, 6500, .046, .0036), (3.4, 7, 1300, .055, .0075), (7, 20, 190, .07, .020)):
            area = half * (z1**2 - z0**2) + .2 * (z1 - z0); n = int(area * per * density)
            z = np.sqrt(r.random(n) * (z1**2 - z0**2) + z0**2); x = (r.random(n) * 2 - 1) * (half * z + .1)
            # tufts: pull half the blades towards the middle of a clump
            q = .028 * (1 + z * .35); cx, cz = np.floor(x / q), np.floor(z / q)
            jx = vnoise(cx * 1.7 + .5, cz * 1.3 + .5, 3); jz = vnoise(cx * 1.1 + .5, cz * 1.9 + .5, 5); k = r.random(n) * .55
            x = x * (1 - k) + (cx + .2 + .6 * jx) * q * k; z = z * (1 - k) + (cz + .2 + .6 * jz) * q * k
            tall = .62 + .75 * fbm(x * 3.2 + 40, z * 3.2, 11, 3) + (r.random(n) - .5) * .7
            L.append(np.stack([x, z, h * np.clip(tall, .3, 1.7), w * (.7 + .6 * r.random(n)), np.full(n, z0)], 1))
        A = np.concatenate(L); n = len(A); x, z, h, w = A[:, 0], A[:, 1], A[:, 2], A[:, 3]
        # nothing may poke into the lens
        ok = ~((z < .10) & (np.abs(x) < .02)); A = A[ok]; n = len(A); x, z, h, w = A[:, 0], A[:, 1], A[:, 2], A[:, 3]
        az = r.random(n) * 2 * np.pi; tilt = np.abs(r.normal(0, .20, n)) + .03
        D = unit(np.stack([np.cos(az) * tilt, np.sin(az) * tilt, np.ones(n)], 1))
        fa = az + np.pi / 2 + r.normal(0, .5, n); side = np.stack([np.cos(fa), np.sin(fa), np.zeros(n)], 1)
        dr = np.stack([np.cos(az), np.sin(az), -.35 - .3 * r.random(n)], 1) * (.06 + .42 * r.random(n) ** 2)[:, None]
        self.P = np.stack([x, z, self.ground(x, z)], 1); self.D, self.L, self.W, self.side, self.dr = D, h, w, side, dr
        self.rnd = r.random(n); tone = np.clip(fbm(x * 1.6, z * 1.6 + 7, 23, 3) * 1.1 - .05 + (r.random(n) - .5) * .35, 0, 1)
        self.col = film.px(x, z); depth = np.clip((film.py(0, z) - film.BASE_Y) / 640, 0, 1.2)
        # the thaw rolls from the horizon towards the lens
        self.start = -.10 + depth * 1.0 + .5 * fbm(x * 4, z * 4, 31, 2) + r.random(n) * .4; self.dur = np.full(n, 1.4)
        self.lawn = Leaves("lawn", coll, self.mat, n, self.rnd, tone); self.px = film.F / z
        self.wk = self.lawn.me.attributes.new("wake", "FLOAT", "POINT")
        # ---- digits: blades rooted all through solid figures
        r = np.random.default_rng(5); Z = film.DIGIT_Z; pts = []
        ys, xs = np.where(MASK > .5); keep = r.random(len(ys)) < .50 * density; xs, ys = xs[keep], ys[keep]
        m = len(xs); X = film.wx(xs + r.random(m), Z); Y = film.wy(ys + r.random(m), Z)
        Y = Y - film.wy(film.BASE_Y + 6, Z)
        dep = (r.random(m) ** .75) * np.where(r.random(m) < .72, -1, 1) * .055
        import cv2
        soft = cv2.GaussianBlur(MASK, (0, 0), 9); gy, gx = np.gradient(soft)
        nx, ny = -gx[ys, xs], gy[ys, xs]; e = np.clip(np.hypot(nx, ny) * 26, 0, 1); q = unit(np.stack([nx, ny], 1))
        out = np.stack([q[:, 0] * e * .95, dep / .055 * .62, .80 + q[:, 1] * e * .75], 1)
        self.dD = unit(out + r.normal(0, .26, (m, 3)))
        self.dP = np.stack([X, Z + dep, np.maximum(Y, .0)], 1)
        self.dL = .026 + .030 * r.random(m) + .012 * (1 - e) * r.random(m); self.dW = .0024 + .0018 * r.random(m)
        self.dside = unit(np.cross(self.dD, unit(np.stack([r.normal(0, .5, m), -np.ones(m), r.normal(0, .5, m)], 1))))
        self.ddr = np.stack([self.dD[:, 0] * .5, self.dD[:, 1] * .6, -.42 - .3 * r.random(m)], 1) * (.25 + .7 * r.random(m))[:, None]
        self.drnd = r.random(m) * .985; dt = np.clip(.40 + .30 * (Y / .53) + (r.random(m) - .5) * .5 - .25 * (dep > 0), 0, 1)
        self.dcol = film.px(X, Z); self.dstart = .08 + Y / .55 * .8 + r.random(m) * .14; self.ddur = np.full(m, .75)
        self.dmown = film.mown_at(X) + Y / .55 * .10 + r.random(m) * .05
        self.digits = Leaves("digits", coll, self.fresh, m, self.drnd, dt); self.dpx = film.F / Z
        w = self.digits.me.attributes.new("wake", "FLOAT", "POINT"); w.data.foreach_set("value", np.ones(m * NV, np.float32))
        # ---- soil
        self.soil(coll)
        print("lawn", n, "digits", m)

    @staticmethod
    def ground(x, z):
        return .010 * (fbm(x * 1.3 + 5, z * 1.3, 51, 3) - .5) * np.clip(z * 1.2, 0, 1) - .002
    def soil(self, coll):
        k = N("soil"); co = k.n("ShaderNodeNewGeometry").outputs["Position"]
        a = k.noise(14, 6, co); b = k.noise(120, 4, co)
        col = k.mixc(k.ramp(a, .35, .7), (.020, .015, .009, 1), (.055, .040, .022, 1))
        bump = k.n("ShaderNodeBump", {"Strength": .8, "Distance": .006, "Height": b}).outputs[0]
        m = k.surface(k.n("ShaderNodeBsdfPrincipled", {"Base Color": col, "Roughness": .9, "Normal": bump}))
        zs = np.geomspace(.03, 60, 90); th = np.linspace(-1.15, 1.15, 90)
        Zg, Tg = np.meshgrid(zs, th, indexing="ij"); Xg = Zg * Tg
        V = np.stack([Xg, Zg, self.ground(Xg, Zg)], -1).reshape(-1, 3); i = np.arange(89 * 90).reshape(89, 90)[:, :89].ravel()
        me = bpy.data.meshes.new("soil"); me.from_pydata(V.tolist(), [], np.stack([i, i + 1, i + 91, i + 90], 1).tolist())
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.materials.append(m)
        coll.objects.link(bpy.data.objects.new("soil", me))

    def cut(self, t):
        """Lawn mown short where the flail head has passed."""
        x, z = self.P[:, 0], self.P[:, 1]; band = (z > film.HEAD_Z - .76) & (z < film.HEAD_Z + .76)
        return np.where(band & (t > film.mown_at(x)), .55, 1.0)
    def grow(self, phase=None, t=None, mown=False):
        """phase: the same for all columns; or t: the film's time. mown: apply the flail."""
        a = np.full(len(self.P), phase, float) if phase is not None else t - film.grown_at(self.col)
        g = np.clip((a - self.start) / self.dur, 0, 1); wake = 1 - (1 - g) ** 2.2
        cut = self.cut(t) if mown and t is not None else 1.0
        lay = (1 - wake)[:, None]; D = unit(self.D + lay * np.stack([self.dr[:, 0] * 2.2, self.dr[:, 1] * 2.2, -.35 * np.ones(len(g))], 1))
        V, U = blades(self.P, D, self.L * (.42 + .58 * wake) * cut, self.W, self.side, self.dr * (1 + 1.6 * lay), np.ones(len(g)), None, None)
        self.wk.data.foreach_set("value", np.repeat(wake.astype(np.float32), NV))
        self.lawn.set(V, U, (U ** 2) * (self.L * self.px)[:, None])
        a = np.full(len(self.dP), phase, float) if phase is not None else t - film.grown_at(self.dcol)
        g = (a - self.dstart) / self.ddur; P = self.dP
        if mown and t is not None:
            gone = t > self.dmown; stub = self.dP[:, 2] < .03
            g = np.where(gone & ~stub, 0, g); 
        g = np.where(g <= 0, 0, g)
        V, U = blades(P, self.dD, np.where(g > 0, self.dL, 0), np.where(g > 0, self.dW, 0), self.dside, self.ddr, g, None, None)
        self.digits.set(V, U, (.4 + .6 * U) * (self.dL * self.dpx)[:, None] * (.3 + self.dP[:, 2:3] / .5))


ROAD = (2.30, 3.50)      # the lane the snow blower clears, metres from the lens
class Snow:
    """Snow cover: drifts at the horizon, lumps close by; cut by the blower, then thawing."""
    NZ, NT = 430, 560
    def __init__(self, sc):
        k = N("snow"); co = k.n("ShaderNodeNewGeometry").outputs["Position"]
        fine = k.noise(210, 3, co); mid = k.noise(20, 6, co)
        h = k.math("ADD", k.math("MULTIPLY", mid, .8), k.math("MULTIPLY", fine, .35))
        bump = k.n("ShaderNodeBump", {"Strength": .75, "Distance": .0055, "Height": h}).outputs[0]
        df = k.n("ShaderNodeBsdfDiffuse", {0: (.86, .90, .96, 1), "Normal": bump})
        # single crystals catching the light
        vo = k.n("ShaderNodeTexVoronoi", {"Vector": co, "Scale": 900.0}); nrm = k.n("ShaderNodeVectorMath", {0: vo.outputs["Color"], 1: (.5, .5, .5)}, operation="SUBTRACT")
        g0 = k.n("ShaderNodeNewGeometry").outputs["Normal"]
        nn = k.n("ShaderNodeVectorMath", {0: g0, 1: nrm.outputs[0]}, operation="ADD"); nn = k.n("ShaderNodeVectorMath", {0: nn.outputs[0]}, operation="NORMALIZE")
        gl = k.n("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": .18, "Normal": nn.outputs[0]})
        mx = k.n("ShaderNodeMixShader", {0: .035}); k.t.links.new(df.outputs[0], mx.inputs[1]); k.t.links.new(gl.outputs[0], mx.inputs[2])
        mat = k.surface(mx)
        z = np.concatenate([np.geomspace(.035, 2.2, 380, endpoint=False), np.linspace(2.2, 3.6, 80, endpoint=False), np.geomspace(3.6, 24, 50)])
        th = np.linspace(-1.02, 1.02, self.NT)
        Zg, Tg = np.meshgrid(z, th, indexing="ij"); self.z = Zg.ravel(); self.x = (Zg * Tg).ravel(); nz, nt = len(z), self.NT
        x, z = self.x, self.z
        wind = np.abs(fbm(x * 5 + 2.2 * fbm(x * 2, z * 2, 91, 2), z * 11, 73, 3) - .5)      # ridges blown by the wind
        lumps = .046 * (fbm(x * 3.1 + 3, z * 3.1, 71, 4) - .5) + .012 * (fbm(x * 9 + 1.5 * fbm(x * 3, z * 3, 95, 2), z * 15, 75, 3) - .5) - .052 * wind
        drift = film.ss(1.9, 2.75, z) * (.105 + .085 * (fbm(x * 1.4, z * .9 + 4, 79, 4) - .35))
        far = film.ss(3.4, 6, z)
        self.S = (.050 + lumps * np.clip(z / .42, .42, 1) + drift * (1 - .35 * far)) * np.clip(.70 + z * .5, 0, 1)
        self.g = Field.ground(x, z); self.col = film.px(x, z)
        depth = np.clip((film.py(0, z) - film.BASE_Y) / 640, 0, 1.2)
        self.a0 = np.where(z > ROAD[0], -film.MOUTH_LEAD, -.55 + depth * 1.0 + .8 * (fbm(x * 5, z * 5, 31, 3) - .5) + .75 * (fbm(x * 26, z * 26, 83, 4) - .5))
        self.dur = np.where(z > ROAD[0], .03, .55)
        i = (np.arange(nz - 1)[:, None] * nt + np.arange(nt - 1)[None]).ravel()
        me = self.me = bpy.data.meshes.new("snow"); me.from_pydata(np.stack([x, z, self.S], 1).tolist(), [], np.stack([i, i + 1, i + nt + 1, i + nt], 1).tolist())
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.materials.append(mat)
        self.ob = bpy.data.objects.new("snow", me); sc.collection.objects.link(self.ob)
    def height(self, a):
        u = np.clip((a - self.a0) / self.dur, 0, 1)
        return self.g + self.S * (1 - u) - .022 * u
    def set(self, phase=None, t=None):
        a = np.full(len(self.x), phase, float) if phase is not None else t - film.grown_at(self.col)
        y = self.height(a); gone = y.max() < self.g.max() - .012
        self.ob.hide_render = bool(((a - self.a0) / self.dur).min() >= 1)
        self.me.vertices.foreach_set("co", np.stack([self.x, self.z, y], 1).astype(np.float32).ravel()); self.me.update(); self.me.update_tag()


class Daisies:
    """A few daisies: they open last."""
    def __init__(self, sc, field):
        r = np.random.default_rng(12); self.items = []
        pet = N("petal"); pd = pet.n("ShaderNodeBsdfDiffuse", {0: (.80, .80, .78, 1)}); pt = pet.n("ShaderNodeBsdfTranslucent", {0: (.85, .84, .78, 1)})
        mx = pet.n("ShaderNodeMixShader", {0: .4}); pet.t.links.new(pd.outputs[0], mx.inputs[1]); pet.t.links.new(pt.outputs[0], mx.inputs[2]); mp = pet.surface(mx)
        hk = N("heart"); mh = hk.surface(hk.n("ShaderNodeBsdfPrincipled", {"Base Color": (.80, .42, .02, 1), "Roughness": .8}))
        V, F, M = [], [], []
        for ring, (cnt, l, w, up) in enumerate(((17, 1.0, .20, .10), (15, .86, .18, .26))):
            for i in range(cnt):
                a = (i + .5 * ring) / cnt * 2 * np.pi + r.normal(0, .05); ca, sa = np.cos(a), np.sin(a); lk = l * (1 + r.normal(0, .06)); b = len(V)
                for u, ww in ((.18, .45), (.5, 1), (.85, .85), (1.0, .3)):
                    for s in (-1, 1):
                        rr = lk * u; o = s * w * ww * .5; V.append((ca * rr - sa * o, sa * rr + ca * o, up * u - .18 * u * u + .03 * ring))
                for j in range(3): F.append((b + 2*j, b + 2*j + 1, b + 2*j + 3, b + 2*j + 2)); M.append(0)
        b = len(V)
        for j in range(5):
            for i in range(12): V.append((.24 * np.cos(j/5*np.pi/2) * np.cos(i/12*2*np.pi), .24 * np.cos(j/5*np.pi/2) * np.sin(i/12*2*np.pi), .06 + .17 * np.sin(j/5*np.pi/2)))
        V.append((0, 0, .235))
        for j in range(4):
            for i in range(12): F.append((b+j*12+i, b+j*12+(i+1)%12, b+(j+1)*12+(i+1)%12, b+(j+1)*12+i)); M.append(1)
        for i in range(12): F.append((b+48+i, b+48+(i+1)%12, b+60)); M.append(1)
        me = bpy.data.meshes.new("daisy"); me.from_pydata([tuple(map(float, v)) for v in V], [], F); me.materials.append(mp); me.materials.append(mh)
        me.polygons.foreach_set("material_index", np.array(M, np.int32)); me.polygons.foreach_set("use_smooth", np.ones(len(F), bool)); me.update()
        def add(p, d, size, start, kind, mown=1e6, col=0):
            o = bpy.data.objects.new("daisy", me); sc.collection.objects.link(o); o.location = p
            from mathutils import Vector
            o.rotation_mode = "QUATERNION"; o.rotation_quaternion = Vector(d).to_track_quat("Z", "Y"); self.items.append((o, size, start, kind, mown, col))
        for _ in range(46):
            z = np.sqrt(r.random() * (2.1**2 - .5**2) + .5**2); x = (r.random() * 2 - 1) * .86 * z
            c = film.px(x, z); dp = (film.py(0, z) - film.BASE_Y) / 640
            add((x, z, .044 + .014 * r.random()), (r.normal(0, .3), -.55 + r.normal(0, .25), 1), .0085 + .0035 * r.random(), dp + 1.5 + r.random() * .6, "lawn", col=c)
        idx = np.where(field.dP[:, 1] < film.DIGIT_Z - .045)[0]
        for i in r.choice(idx, 15, replace=False):
            p = field.dP[i] + field.dD[i] * field.dL[i] * .92; p[1] -= .012
            add(tuple(p), (field.dD[i][0] * .4 + r.normal(0, .2), -1, .55 + r.normal(0, .2)), (.0080 + .003 * r.random()), field.dstart[i] + 1.0 + r.random() * .4, "digit", field.dmown[i], field.dcol[i])
    def set(self, phase=None, t=None, mown=False, digits=True):
        for o, size, start, kind, m, c in self.items:
            a = phase if phase is not None else t - film.grown_at(c)
            g = float(np.clip((a - start) / .7, 0, 1)); g = 1 - (1 - g) ** 3
            hide = bool(g < .02 or (kind == "digit" and (not digits or (mown and t is not None and t > m))))
            o.hide_render = hide; o.scale = [max(size * g, 1e-5)] * 3
