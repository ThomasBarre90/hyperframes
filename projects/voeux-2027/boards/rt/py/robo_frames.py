"""The roboCOMPACT frames: the machine, its lights and the snow it throws, in the true field."""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, film, stage, machine, field
from machine import N
G = 620 / film.ROBO_Z            # pixels per metre at the robot

def grains(sc, n=42000):
    """Snow leaving the chute, and churned at the mouth: small clods, stretched by their speed."""
    r = np.random.default_rng(63)
    ico = np.array([(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)], float); F = np.array([(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)])
    k = N("flake"); d = k.n("ShaderNodeBsdfDiffuse", {0: (.9, .93, .97, 1)}); t = k.n("ShaderNodeBsdfTranslucent", {0: (.9, .93, .97, 1)}); mx = k.n("ShaderNodeMixShader", {0: .4})
    k.t.links.new(d.outputs[0], mx.inputs[1]); k.t.links.new(t.outputs[0], mx.inputs[2]); mat = k.surface(mx)
    te = r.uniform(film.ROBO["t0"] - .2, film.ROBO["t1"] + .1, n); mouth = np.arange(n) % 3 == 0
    out = .35 + .65 * r.random(n); X0 = film.wx(film.robo_x(te), film.ROBO_Z)
    p = np.where(mouth[:, None], np.stack([X0 + .84 + .10 * r.random(n), film.ROBO_Z + r.uniform(-.5, .5, n), .03 + .16 * r.random(n)], 1),
                 np.stack([X0 + .40 + r.normal(0, .03, n), film.ROBO_Z - .10 + r.normal(0, .04, n), .885 + r.normal(0, .03, n)], 1))
    v = np.where(mouth[:, None], np.stack([2.0 * (.6 + .7 * r.random(n)), r.normal(0, .5, n), .2 + 1.1 * r.random(n)], 1),
                 np.stack([1.1 - 3.1 * out + r.normal(0, .22, n), .25 + r.normal(0, .30, n), 2.95 * out * (.72 + .4 * r.random(n))], 1))
    sz = .0018 + .0065 * r.random(n) ** 4; rot = r.normal(0, 1, (n, 3)); me = bpy.data.meshes.new("grains")
    faces = (np.arange(n)[:, None, None] * 6 + F[None]).reshape(-1, 3); me.from_pydata(np.zeros((n * 6, 3)).tolist(), [], faces.tolist()); me.materials.append(mat)
    ob = bpy.data.objects.new("grains", me); sc.collection.objects.link(ob); jag = 1 + .5 * (r.random((n, 6, 1)) - .5)
    def at(t):
        a = np.maximum(t - te, 0)[:, None]; e = (1 - np.exp(-1.3 * a)) / 1.3; q = p + v * e; q[:, 2] -= 2.1 * a[:, 0] ** 2
        V = v * np.exp(-1.3 * a); V[:, 2] -= 4.2 * a[:, 0]
        live = (t > te) & (q[:, 2] > .02) & (a[:, 0] < 1.9); s = (np.where(live, sz, 0) * (1 - film.ss(.75, 1.35, a[:, 0])))[:, None, None]
        verts = q[:, None] + ico[None] * jag * s; along = np.sign((verts - q[:, None]) @ V[:, :, None]); verts = verts + along * V[:, None] * (.3 / 30 * .5) * live[:, None, None]
        me.vertices.foreach_set("co", verts.astype(np.float32).ravel()); me.update(); me.update_tag()
    return at

FL = EM = None
def main(frames, out, samples, rect=None):
    global FL, EM
    sc = stage.reset(); stage.camera(sc); F = field.Field(sc); S = field.Snow(sc); D = field.Daisies(sc, F)
    m = machine.load("robo", sc.collection); m["top"].location = (0, film.ROBO_Z, 0); machine.headlights(m, sc.collection)
    L, mix = stage.rig(sc); K = machine.kicker(sc, [o for o in sc.collection.objects if o.name.startswith(("robo-", "case"))], "kick", 1, (.80, .88, 1), (-1.5, -.6, 1.6), (0, 2.9, .4), 1.6, "kick"); blow = grains(sc); stage.passes(sc); machine.matte()
    nt = bpy.data.materials['flake'].node_tree; EM = nt.nodes.new('ShaderNodeEmission'); FL = EM.inputs[1]; ad = nt.nodes.new('ShaderNodeAddShader'); o_ = next(q for q in nt.nodes if q.type == 'OUTPUT_MATERIAL'); src = o_.inputs[0].links[0].from_socket
    nt.links.new(src, ad.inputs[0]); nt.links.new(EM.outputs[0], ad.inputs[1]); nt.links.new(ad.outputs[0], o_.inputs[0])
    sc.render.use_motion_blur = True; sc.render.motion_blur_shutter = .28
    sc.cycles.adaptive_threshold = .04
    for f in frames:
        path = f"{out}/{f:04d}.done"
        if os.path.exists(path): continue
        t = f / 30; b = time.time(); sc.frame_set(f)
        F.grow(t=t); S.set(t=t); D.set(t=t); blow(t); w = stage.weights(t); mix(w)
        K.location.x = film.wx(film.robo_x(t), film.ROBO_Z) - 1.4; K.data.energy = 9 + 40 * max(w['sky']); FL.default_value = 1.0; EM.inputs[0].default_value = (*[.75 * c + .45 * float(np.mean(w['sky'])) for c in w['sky']], 1)
        x = film.robo_x(t); d = 0
        # the machine and the ground around it, then the plume that trails above the horizon
        for tag, q in (("a", (x - 330, x + 520, 830, 1500)), ("b", (x - 780, x - 326, 830, 1296))):
            if q[1] < film.CX0 + 8 or q[0] > film.CX1 - 8: continue
            p = f"{out}/{f:04d}{tag}.exr"
            stage.region(sc, *q); d += stage.render(sc, p + ".tmp.exr", samples); os.rename(p + ".tmp.exr", p)
        open(path, "w").close()
        print(f"robo {f} {time.time()-b:.1f}s", flush=True)

if __name__ == "__main__":
    a = sys.argv; main(range(int(a[1]), int(a[2]) + 1, int(a[3])), a[4], int(a[5]))
