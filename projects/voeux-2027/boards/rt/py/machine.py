"""Rebuild an exported Three.js machine in Blender with physical materials and its motion."""
import base64, json, math, io, os
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
f32 = lambda s: np.frombuffer(base64.b64decode(s), np.float32)
u32 = lambda s: np.frombuffer(base64.b64decode(s), np.uint32)

def lin(hexa):
    c = np.array([int(hexa[i:i+2], 16) for i in (1, 3, 5)]) / 255
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return (*map(float, c), 1.0)

class N:
    """Tiny helper to write node trees."""
    def __init__(self, name):
        self.m = bpy.data.materials.new(name); self.m.use_nodes = True
        self.t = self.m.node_tree; self.t.nodes.clear()
        self.out = self.t.nodes.new("ShaderNodeOutputMaterial")
    def n(self, kind, inputs=None, **props):
        x = self.t.nodes.new(kind)
        for k, v in props.items(): setattr(x, k, v)
        for k, v in (inputs or {}).items():
            s = x.inputs[k]
            if hasattr(v, "is_output"): self.t.links.new(v, s)
            else: s.default_value = v
        return x
    def math(self, op, a, b=0.5, c=None, clamp=False):
        x = self.n("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp)
        if c is not None:
            if hasattr(c, "is_output"): self.t.links.new(c, x.inputs[2])
            else: x.inputs[2].default_value = c
        return x.outputs[0]
    def ramp(self, v, a, b, lo=0.0, hi=1.0):
        return self.n("ShaderNodeMapRange", {0: v, 1: a, 2: b, 3: lo, 4: hi}, clamp=True).outputs[0]
    def noise(self, scale, detail=4, co=None, rough=0.55):
        co = co or self.n("ShaderNodeTexCoord").outputs["Object"]
        return self.n("ShaderNodeTexNoise", {"Vector": co, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]
    def mixc(self, f, a, b, blend="MIX"):
        x = self.n("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, "is_output"): self.t.links.new(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[2]
    def surface(self, shader):
        self.t.links.new(shader.outputs[0], self.out.inputs[0]); return self.m

def paint(name, color, rough=0.3, coat=0.7, metallic=0.0, dirt=0.25, flake=0.0):
    """Lacquered paint: fine orange peel, uneven sheen, dust low down and in patches."""
    k = N(name)
    geo = k.n("ShaderNodeNewGeometry").outputs["Position"]
    z = k.n("ShaderNodeSeparateXYZ", {0: geo}).outputs[2]
    big = k.noise(5.0, 6); fine = k.noise(60.0, 3)
    low = k.ramp(z, 0.75, 0.05)
    dust = k.math("MULTIPLY", k.math("ADD", k.ramp(big, 0.48, 0.78), k.math("MULTIPLY", low, 0.55)), dirt, clamp=True)
    dust = k.math("MULTIPLY", dust, k.ramp(fine, 0.3, 0.65, 0.5, 1.0))
    col = k.mixc(dust, color, (0.115, 0.082, 0.045, 1))
    r = k.math("ADD", k.math("MULTIPLY", dust, 0.5), k.ramp(big, 0.3, 0.75, rough - 0.05, rough + 0.07))
    peel = k.n("ShaderNodeBump", {"Strength": 0.02, "Distance": 0.002, "Height": k.noise(260.0, 1)}).outputs[0]
    b = k.n("ShaderNodeBsdfPrincipled", {"Base Color": col, "Roughness": r, "Metallic": metallic,
        "Coat Weight": k.math("MULTIPLY", k.math("SUBTRACT", 1.0, dust), coat), "Coat Roughness": 0.06, "Normal": peel})
    return k.surface(b)

def metal(name, base, rough, grain=0.25):
    k = N(name)
    a = k.noise(35.0, 5); b_ = k.noise(4.0, 3)
    col = k.mixc(k.ramp(a, 0.35, 0.7), tuple(c * 0.72 for c in base[:3]) + (1,), base)
    r = k.ramp(b_, 0.3, 0.7, rough - 0.08, rough + 0.14)
    bump = k.n("ShaderNodeBump", {"Strength": grain * 0.3, "Distance": 0.002, "Height": a}).outputs[0]
    return k.surface(k.n("ShaderNodeBsdfPrincipled", {"Base Color": col, "Metallic": 1.0, "Roughness": r, "Normal": bump}))

def rubber(name, base, dirt=0.5):
    k = N(name)
    geo = k.n("ShaderNodeNewGeometry").outputs["Position"]
    z = k.n("ShaderNodeSeparateXYZ", {0: geo}).outputs[2]
    a = k.noise(9.0, 6); f = k.noise(90.0, 4)
    d = k.math("MULTIPLY", k.math("MULTIPLY", k.ramp(a, 0.42, 0.7), k.ramp(z, 1.2, 0.0, 0.25, 1.0)), dirt)
    col = k.mixc(d, base, (0.075, 0.052, 0.030, 1))
    bump = k.n("ShaderNodeBump", {"Strength": 0.25, "Distance": 0.003, "Height": f}).outputs[0]
    return k.surface(k.n("ShaderNodeBsdfPrincipled", {"Base Color": col, "Roughness": k.math("ADD", k.math("MULTIPLY", d, 0.3), 0.55), "Specular IOR Level": 0.4, "Normal": bump}))

def lamp_glass(name, color, glow):
    k = N(name)
    b = k.n("ShaderNodeBsdfPrincipled", {"Base Color": color, "Roughness": 0.12, "Coat Weight": 1.0, "Coat Roughness": 0.02,
        "Emission Color": color, "Emission Strength": glow})
    return k.surface(b)

def window(name):
    """Tinted safety glass: see-through with a fresnel reflection, no refraction noise."""
    k = N(name)
    fr = k.n("ShaderNodeFresnel", {"IOR": 1.52}).outputs[0]
    tr = k.n("ShaderNodeBsdfTransparent", {0: (0.50, 0.62, 0.60, 1)})
    gl = k.n("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": 0.02})
    mx = k.n("ShaderNodeMixShader", {0: k.math("ADD", fr, 0.05, clamp=True)})
    k.t.links.new(tr.outputs[0], mx.inputs[1]); k.t.links.new(gl.outputs[0], mx.inputs[2])
    return k.surface(mx)

def decal(name, path, repeat, rough=0.32):
    k = N(name)
    img = bpy.data.images.load(path)
    co = k.n("ShaderNodeTexCoord").outputs["UV"]
    if repeat and repeat != [1, 1]:
        co = k.n("ShaderNodeMapping", {"Vector": co, "Scale": (repeat[0], repeat[1], 1)}).outputs[0]
    tex = k.n("ShaderNodeTexImage", {"Vector": co}, image=img, interpolation="Cubic")
    b = k.n("ShaderNodeBsdfPrincipled", {"Base Color": tex.outputs[0], "Roughness": rough, "Coat Weight": 0.4, "Coat Roughness": 0.08, "Alpha": tex.outputs[1]})
    return k.surface(b)

_lib = {}
def library():
    if _lib: return _lib
    _lib.update({
        "#ed7e0c": paint("orange", lin("#ED7E0C"), 0.30, 0.8, dirt=0.22),
        "#c4620a": paint("orangeDeep", lin("#C4620A"), 0.34, 0.6, dirt=0.22),
        "#2e3136": paint("charcoal", (0.030, 0.032, 0.036, 1), 0.36, 0.45, dirt=0.32),
        "#17181b": paint("black", (0.012, 0.0125, 0.014, 1), 0.38, 0.30, dirt=0.30),
        "#1c1d20": rubber("rubber", (0.013, 0.013, 0.014, 1)),
        "#a3a9b0": metal("steel", (0.58, 0.60, 0.62, 1), 0.34),
        "#6c737b": metal("steelDark", (0.26, 0.275, 0.29, 1), 0.42),
        "#d8262c": lamp_glass("red", lin("#D8262C"), 0.05),
        "#f4c430": paint("yellow", lin("#F4C430"), 0.35, 0.5),
        "#f4f4f2": lamp_glass("white", (0.75, 0.75, 0.72, 1), 0.25),
        "#3f7391": paint("kubota", lin("#3F7391"), 0.4, 0.3),
    })
    return _lib

def finish_mesh(me, name, bevel, smooth=32):
    """Weld, dissolve the export's triangles and round every hard edge."""
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if bevel:
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1.2), verts=bm.verts, edges=bm.edges)
        bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
        ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(30)]
        if ed:
            bmesh.ops.bevel(bm, geom=ed, offset=bevel, offset_type="OFFSET", segments=2, profile=0.6, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    me.set_sharp_from_angle(angle=math.radians(smooth))
    me.update()

def key(obj, path, frames, values, act):
    """values: (n, k) samples, linear between them."""
    for i in range(values.shape[1]):
        fc = act.fcurve_ensure_for_datablock(obj, path, index=i)
        fc.keyframe_points.add(len(frames))
        co = np.empty((len(frames), 2), np.float32); co[:, 0] = frames; co[:, 1] = values[:, i]
        fc.keyframe_points.foreach_set("co", co.ravel())
        for p in fc.keyframe_points: p.interpolation = "LINEAR"
        fc.update()

def continuous(q):
    q = q.copy()
    for i in range(1, len(q)):
        if np.dot(q[i], q[i-1]) < 0: q[i] = -q[i]
    return q

def load(which, collection, edge=0.006):
    d = json.load(open(f"{HERE}/../model/{which}.json"))
    lib = library(); mats = []
    os.makedirs(f"{HERE}/../model/tex", exist_ok=True)
    for i, m in enumerate(d["mats"]):
        if m["map"] and m["type"] == "MeshBasicMaterial":
            p = f"{HERE}/../model/tex/{which}{i}.png"
            open(p, "wb").write(base64.b64decode(m["map"].split(",")[1]))
            mats.append(decal(f"{which}-decal{i}", p, m["repeat"]))
        elif m["map"]: mats.append(window("glass"))
        else: mats.append(lib[m["hex"]])
    n = d["f1"] - d["f0"] + 1
    frames = np.array([f + s for f in range(d["f0"], d["f1"] + 1) for s in (-0.25, 0, 0.25)], np.float32)
    meshes = {}
    def mesh(gi, mi):
        if (gi, mi) in meshes: return meshes[gi, mi]
        g = d["geos"][gi]; pos = f32(g["pos"]).reshape(-1, 3)
        idx = u32(g["idx"]).astype(np.int32) if g["idx"] else np.arange(len(pos), dtype=np.int32)
        me = bpy.data.meshes.new(f"{which}{gi}")
        nt = len(idx) // 3
        me.vertices.add(len(pos)); me.vertices.foreach_set("co", pos.ravel())
        me.loops.add(nt * 3); me.loops.foreach_set("vertex_index", idx)
        me.polygons.add(nt); me.polygons.foreach_set("loop_start", np.arange(0, nt * 3, 3, dtype=np.int32))
        if g["uv"]:
            uv = f32(g["uv"]).reshape(-1, 2)[idx]
            me.uv_layers.new(name="UV").data.foreach_set("uv", uv.ravel())
        me.update(calc_edges=True); me.validate()
        dec = d["mats"][mi]["map"] is not None
        ext = pos.max(0) - pos.min(0); thin = float(np.sort(ext)[0])
        many = len(idx) > 6000   # tubes and springs are already round
        if not dec: finish_mesh(me, which, 0 if many else min(edge, max(0.0008, thin * 0.18)))
        me.materials.append(mats[mi]); meshes[gi, mi] = me
        return me
    top = bpy.data.objects.new(which, None); collection.objects.link(top)
    top.rotation_euler = (math.pi / 2, 0, 0)       # y up -> z up, away from the lens = +y
    objs = []
    for i, nd in enumerate(d["nodes"]):
        par = top if nd["parent"] < 0 else objs[nd["parent"]]
        o = bpy.data.objects.new(f"{which}-{i}", mesh(nd["geo"], nd["mat"]) if nd["geo"] is not None and not nd["inst"] else None)
        collection.objects.link(o); o.parent = par; o.rotation_mode = "QUATERNION"; objs.append(o)
        if nd["trs"]:
            v = nd["trs"]; o.location = v[:3]; o.rotation_quaternion = (v[6], v[3], v[4], v[5]); o.scale = v[7:]
        else:
            T = f32(nd["track"]).reshape(-1, 10)
            act = bpy.data.actions.new(o.name); o.animation_data_create().action = act
            key(o, "location", frames, T[:, :3], act)
            key(o, "rotation_quaternion", frames, continuous(T[:, [6, 3, 4, 5]]), act)
            if np.ptp(T[:, 7:], axis=0).max() > 1e-6: key(o, "scale", frames, T[:, 7:], act)
            else: o.scale = T[0, 7:]
        if nd["inst"]:
            # one matrix per instance and whole frame
            M = f32(nd["inst"]).reshape(-1, nd["count"], 4, 4).transpose(0, 1, 3, 2)
            still = np.ptp(M, axis=0).max() < 1e-6
            fr = np.arange(d["f0"], d["f1"] + 1, dtype=np.float32)
            for j in range(nd["count"]):
                c = bpy.data.objects.new(f"{which}-{i}-{j}", mesh(nd["geo"], nd["mat"]))
                collection.objects.link(c); c.parent = o; c.rotation_mode = "QUATERNION"
                loc, rot, sc = Matrix(M[0, j].tolist()).decompose()
                c.location, c.rotation_quaternion, c.scale = loc, rot, sc
                if not still:
                    P = M[:, j, :3, 3]
                    Q = continuous(np.array([list(Matrix(m.tolist()).to_quaternion()) for m in M[:, j]]))
                    act = bpy.data.actions.new(c.name); c.animation_data_create().action = act
                    key(c, "location", fr, P, act); key(c, "rotation_quaternion", fr, Q, act)
    hose = None
    if d["hose"] >= 0:
        o = objs[d["hose"]]; P = [f32(h).reshape(-1, 3) for h in d["hoses"]]
        g = d["geos"][d["nodes"][d["hose"]]["geo"]]
        me = bpy.data.meshes.new("hose"); me.from_pydata(P[0].tolist(), [], u32(g["idx"]).reshape(-1, 3).tolist())
        me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.materials.append(lib["#17181b"])
        o.data = me
        def hose(f):
            me.vertices.foreach_set("co", P[int(np.clip(f - d["f0"], 0, n - 1))].ravel()); me.update()
    return dict(top=top, objs=objs, nodes=d["nodes"], f0=d["f0"], f1=d["f1"], hose=hose)


# ---------- details the toon model never had, after the client's photos ----------
def _obj(name, me, parent, coll, mat):
    me.materials.append(mat); o = bpy.data.objects.new(name, me); coll.objects.link(o); o.parent = parent; return o

def disc(r, h, seg=40, sides=None, chamfer=.0015):
    """Solid turned part standing on the plane x = 0, axis towards -x (towards the lens)."""
    bm = bmesh.new(); n = sides or seg
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=h)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(-h / 2, 0, 0))
    ed = [e for e in bm.edges if e.calc_face_angle(0) > .5]
    bmesh.ops.bevel(bm, geom=ed, offset=min(chamfer, h * .3), segments=2, profile=.6, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new("disc"); bm.to_mesh(me); bm.free()
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(32)); return me

def block(x0, x1, y0, y1, z0, z1, bev=.003):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = ((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=2, profile=.6, affect="EDGES", clamp_overlap=True)
    me = bpy.data.meshes.new("block"); bm.to_mesh(me); bm.free()
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(32)); return me

def detail_flail(m, coll):
    """End plate that passes against the lens: bolted bearing, wear skid, seams, rubber apron."""
    L = library(); fl = next(o for o, n in zip(m["objs"], m["nodes"]) if n["name"] == "flail")
    plate = paint("endplate", (.026, .028, .031, 1), .34, .55, dirt=.16)
    for o in m["objs"]:          # cleaner, darker lacquer than the rest of the machine
        if o.parent == fl and o.type == "MESH" and o.data.materials[0].name == "black":
            o.data = o.data.copy(); o.data.materials[0] = plate
    X = -.7905; steel, dark, black, rub = L["#a3a9b0"], L["#6c737b"], L["#17181b"], L["#1c1d20"]
    zinc = metal("zinc", (.50, .51, .52, 1), .27)
    def put(me, x, y, z, mat, rx=0):
        o = _obj("d", me, fl, coll, mat); o.location = (x, y, z); o.rotation_euler = (rx, 0, 0); return o
    cy = -.80
    put(disc(.128, .010, sides=6, chamfer=.004), X, cy, 0, L["#2e3136"], .52)       # reinforcing plate
    put(disc(.104, .020), X - .008, cy, 0, zinc); put(disc(.062, .034), X - .010, cy, 0, zinc)
    put(disc(.040, .044), X - .010, cy, 0, dark); put(disc(.019, .056, sides=6), X - .010, cy, 0, zinc, .3)
    bolt, washer = disc(.0082, .008, sides=6, chamfer=.001), disc(.0118, .0022)
    for i in range(8):
        a = i / 8 * 2 * math.pi + .2; y, z = cy + .083 * math.sin(a), .083 * math.cos(a)
        put(washer, X - .028, y, z, zinc); put(bolt, X - .031, y, z, zinc, a * 1.7)
    # bolts round the edge of the plate, and the two slots that set the cutting height
    for y, z in ((-.640, -.235), (-.590, -.10), (-.585, .06), (-.655, .225), (-.755, .300), (-.880, .300), (-.755, -.305), (-.880, -.300)):
        put(washer, X, y, z, dark); put(bolt, X - .003, y, z, zinc, z * 9)
    for z in (-.24, .24):
        put(block(-.004, .002, -.052, .052, -.013, .013, .0125 * .3), X, -.80, z, black); put(washer, X - .003, -.775, z, zinc); put(bolt, X - .006, -.775, z, zinc, .4)
    # wear skid: bright scuffed steel along the ground
    put(block(-.030, .012, -.012, .006, -.31, .28, .004), X + .012, -1.008, 0, steel)
    put(block(-.006, .002, 0, .055, -.30, .27, .002), X, -1.0, 0, dark)
    # shell: stiffening ribs, a bolted seam, and rubber flaps hanging at the front
    for x in (-.45, -.12, .22, .56):
        put(block(-.006, .006, -.012, .012, -.10, .10, .003), x, -.574, .165, L["#2e3136"], .415)
    for i in range(14): put(disc(.0085, .008, sides=6), -.70 + i * .107, -.700, .322, zinc, .3).rotation_euler = (0, math.radians(90), 0)
    r = np.random.default_rng(4)
    for i in range(24):
        o = put(block(-.028, .028, -.135, .02, -.004, .004, .002), -.70 + i * .0609, -.862, .372, rub, -.10 + r.normal(0, .05))
    return fl

def headlights(m, coll, energy=14):
    """Two LED bars on the front of the robot: lit lenses and real spots on the snow."""
    root = next(o for o, n in zip(m["objs"], m["nodes"]) if n["name"] == "robo"); L = library()
    k = N("led"); em = k.surface(k.n("ShaderNodeEmission", {"Color": (1, .93, .80, 1), "Strength": 26.0})); out = []
    from mathutils import Vector
    for z in (-.27, .27):
        _obj("case", block(.345, .385, .655, .715, z - .055, z + .055, .006), root, coll, L["#17181b"])
        _obj("lens", block(.384, .388, .664, .706, z - .047, z + .047, .001), root, coll, em)
        S = bpy.data.lights.new("spot", "SPOT"); S.energy = energy; S.color = (1, .90, .74); S.spot_size = math.radians(105); S.spot_blend = .8; S.shadow_soft_size = .03
        o = bpy.data.objects.new("spot", S); coll.objects.link(o); o.parent = root; o.location = (1.02, .50, z * 1.2); o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((1, -.34, 0)).to_track_quat("-Z", "Y"); out.append(o)
    return out

def matte(name="matte"):
    """Every machine material also writes a clean silhouette."""
    for mt in bpy.data.materials:
        t = mt.node_tree
        if t and mt.name not in ("grass", "fresh", "soil", "snow", "petal", "heart", "chaff", "flake"):
            a = t.nodes.new("ShaderNodeOutputAOV"); a.aov_name = name; a.inputs["Value"].default_value = 1.0
    v = bpy.context.scene.view_layers[0].aovs.add(); v.name = name; v.type = "VALUE"


def kicker(sc, parts, name, energy, color, pos, to, size, group):
    """A soft reflector that only the machine receives, as on a car shoot."""
    from stage import lamp
    o = lamp(sc, "AREA", name, energy, color, pos=pos, to=to, size=size, group=group)
    c = bpy.data.collections.new(name + "-on")
    for p in parts:
        if p.type == "MESH": c.objects.link(p)
    o.light_linking.receiver_collection = c
    return o
