"""The Alphetta frames: machine, arm, flail head against the lens, and the clippings."""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, film, stage, machine, field
from mathutils import Vector

def chaff(sc, n=15000):
    """Cut grass: thrown by the rotor, tumbling, then lying on the lawn."""
    r = np.random.default_rng(17); mat = field.leaf_material("chaff", **field.FRESH)
    te = r.uniform(film.mown_at(-1.10), film.mown_at(1.12), n); hx = np.interp(te, film._T, film._H); u = r.random(n)
    top, rear = u < .34, (u >= .34) & (u < .70); front = ~(top | rear); zc = r.uniform(1.0, 2.25, n)
    p = np.stack([np.where(top, hx + r.uniform(-.30, .30, n), np.where(rear, hx - .40 - .05 * r.random(n), hx + .40)), np.where(front, r.uniform(.98, 1.32, n), zc),
                  np.where(top, .53, np.where(rear, r.uniform(.03, .34, n), r.uniform(.05, .52, n)))], 1)
    v = np.stack([np.where(front, r.uniform(-.5, 1.1, n), r.uniform(-1.5, .35, n)), r.normal(-.12, .55, n), np.where(top, .7, .35) + 1.9 * r.random(n) ** 1.6], 1)
    near = np.arange(n) % 26 == 0; p[near, 1] = r.uniform(.45, .85, near.sum()); v[near, 1] = -.1
    L = .010 + .032 * r.random(n) ** 1.5; W = .0022 + .0016 * r.random(n); axis = field.unit(r.normal(0, 1, (n, 3))); w = r.normal(0, 13, n); ph = r.random(n) * 6.28
    A = np.linspace(0, 6, 361); g, k = 3.4, 1.1                       # a little slower than life, as the film is
    ez = p[:, 2:3] + v[:, 2:3] * (1 - np.exp(-k * A)) / k - .5 * g * A ** 2; rest = .026 + .016 * r.random(n)
    tl = A[np.argmax(ez < rest[:, None], 1)]
    lay = field.unit(np.stack([r.normal(0, 1, n), r.normal(0, 1, n), r.normal(0, .25, n)], 1))
    leaf = field.Leaves("chaff", sc.collection, mat, n, r.random(n) * .9, .55 + .45 * r.random(n))
    leaf.me.attributes.new("wake", "FLOAT", "POINT").data.foreach_set("value", np.ones(n * field.NV, np.float32))
    def at(t):
        a = t - te; live = a > 0; b = np.clip(a, 0, tl); e = (1 - np.exp(-k * b)) / k
        q = p + v * e[:, None]; q[:, 2] -= .5 * g * b ** 2
        th = ph + w * b; c, s = np.cos(th)[:, None], np.sin(th)[:, None]
        ref = field.unit(np.cross(axis, np.array([.3, .5, .81]))); o2 = np.cross(axis, ref); D = ref * c + o2 * s
        down = np.clip((b - tl + .10) / .10, 0, 1)[:, None]; D = field.unit(D * (1 - down) + lay * down)
        side = field.unit(np.cross(D, axis * (1 - down) + np.array([0, 0, 1.0]) * down + 1e-4))
        l = np.where(live, L, 0)
        V, U = field.blades(q - D * (l * .5)[:, None], D, l, np.where(live, W, 0), side, np.cross(D, side) * .25, np.ones(n), None, None)
        leaf.set(V, U, U * 0)
    return at

def bounds(sc, m, t):
    """Where the machine and its shadow fall in the picture."""
    P = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in sc.collection.objects:
        if o.type == "MESH" and o.name.startswith(("alphetta-", "d", "hose")) and o.name[:5] not in ("daisy", "digit"):
            M = np.array(o.evaluated_get(dg).matrix_world); c = np.array([list(b) + [1] for b in o.bound_box]) @ M.T; P.append(c[:, :3])
    P = np.concatenate(P); s = stage.SUN; d = np.array([math.sin(s["azim"]) * math.cos(s["elev"]), math.cos(s["azim"]) * math.cos(s["elev"]), math.sin(s["elev"])])
    Q = P - d * (P[:, 2:3] / d[2]); A = np.concatenate([P, Q]); A = A[A[:, 1] > .25]
    x, y = film.px(A[:, 0], A[:, 1]), film.py(A[:, 2], A[:, 1])
    return x.min() - 40, x.max() + 40, y.min() - 40, 1568

def main(frames, out, samples, left=False):
    """left: only what lies behind the machine, where the clippings are still falling."""
    sc = stage.reset(); stage.camera(sc); F = field.Field(sc); D = field.Daisies(sc, F)
    m = machine.load("alphetta", sc.collection); machine.detail_flail(m, sc.collection)
    L, mix = stage.rig(sc); K = machine.kicker(sc, [o for o in sc.collection.objects if o.name.startswith(("alphetta-", "hose", "d.", "d"))], "kick", 26, (1, .95, .90), (-1.0, -1.0, 1.5), (0, 3, .6), 2.2, "kick")
    # the exported motion ends at f1, with the tail still in the picture: keep driving until it has left
    v = (film.machine_x(film.PASS[1]) - film.machine_x(film.PASS[1] - .05)) / .05; top = m["top"]
    for f, x in ((m["f1"], 0.0), (m["f1"] + 60, 2.0 * v)):
        top.location.x = x; top.keyframe_insert("location", index=0, frame=f)
    act = top.animation_data.action; curves = act.fcurves if hasattr(act, "fcurves") else act.layers[0].strips[0].channelbags[0].fcurves
    for c in curves:
        for p in c.keyframe_points: p.interpolation = "LINEAR"
    fly = chaff(sc); stage.passes(sc); machine.matte()
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .30; sc.cycles.adaptive_threshold = .05
    for f in frames:
        path = f"{out}/{f:04d}{'L' if left else ''}.exr"
        if os.path.exists(path): continue
        if left:
            x0 = int(open(f"{out}/{f:04d}.xy").read().split()[0])
            if x0 <= film.CX0: continue
        t = f / 30; b = time.time()
        if m["f0"] <= f <= m["f1"]: sc.frame_set(f); m["hose"](f); q = bounds(sc, m, t)
        else: sc.frame_set(f); m["hose"](m["f1"]); q = (film.CX0, film.CX1, 900, 1568)
        F.grow(t=t, mown=True); D.set(t=t, mown=True); fly(t); mix(stage.weights(t))
        # clippings fly beyond the machine
        hx = film.px(film.head_x(t), film.DIGIT_Z); q = (min(q[0], hx - 620), max(q[1], hx + 480), min(q[2], 900), q[3])
        if left: q = (film.CX0, x0 + 60, 900, 1568)
        b4 = stage.region(sc, *q); open(path[:-4] + ".xy", "w").write(f"{b4[0]} {b4[1]}"); d = stage.render(sc, path + ".tmp.exr", samples); os.rename(path + ".tmp.exr", path)
        print(f"alpha {f} {time.time()-b:.1f}s", [round(v) for v in q], flush=True)

if __name__ == "__main__":
    a = sys.argv; main(range(int(a[1]), int(a[2]) + 1, int(a[3])), a[4], int(a[5]), len(a) > 6)
