"""Camera, sky light, lamps and render settings."""
import math, os, sys, time
try:
    import bpy
except ImportError: bpy = None
import numpy as np
from mathutils import Vector
import film
from machine import N

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
W, H = film.CX1 - film.CX0, film.CY1 - film.CY0

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"; c = sc.cycles
    c.device = "CPU"; c.samples = 64; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; c.adaptive_min_samples = 16
    c.use_denoising = False
    c.max_bounces = 6; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transmission_bounces = 3; c.transparent_max_bounces = 12
    c.caustics_reflective = False; c.caustics_refractive = False
    c.sample_clamp_indirect = 4; c.sample_clamp_direct = 0; c.blur_glossy = 0.5
    c.use_light_tree = True
    sc.render.use_persistent_data = True
    sc.render.film_transparent = True
    sc.render.threads_mode = "AUTO"
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
    sc.render.use_border = True; sc.render.use_crop_to_border = True
    c.pixel_filter_type = "BLACKMAN_HARRIS"; c.filter_width = 1.5
    sc.render.fps = 30
    sc.view_settings.view_transform = "Raw" if "Raw" in [v.name for v in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"
    return sc

def camera(sc, aperture=0.004):
    cam = bpy.data.cameras.new("lens"); o = bpy.data.objects.new("lens", cam); sc.collection.objects.link(o); sc.camera = o
    o.location = (0, 0, film.EYE); o.rotation_euler = (math.pi / 2, 0, 0)
    cam.sensor_fit = "HORIZONTAL"; cam.sensor_width = 36; cam.lens = film.F / W * 36
    cam.shift_x = ((film.CX0 + film.CX1) / 2 - 540) / W
    cam.shift_y = (film.HORIZON - (film.CY0 + film.CY1) / 2) / W
    cam.clip_start = 0.01; cam.clip_end = 200
    if aperture:
        cam.dof.use_dof = True; cam.dof.focus_distance = film.DIGIT_Z
        cam.dof.aperture_fstop = (cam.lens / 1000) / aperture
        cam.dof.aperture_blades = 0
    return o

def region(sc, x0, x1, y0, y1):
    """World-pixel rectangle to render (aligned to whole pixels); returns the rectangle."""
    x0, y0 = max(film.CX0, math.floor(x0)), max(film.CY0, math.floor(y0))
    x1, y1 = min(film.CX1, math.ceil(x1)), min(film.CY1, math.ceil(y1))
    r = sc.render
    e = 1e-4
    r.border_min_x = (x0 - film.CX0) / W + e / W; r.border_max_x = (x1 - film.CX0) / W + e / W
    r.border_min_y = 1 - (y1 - film.CY0) / H + e / H; r.border_max_y = 1 - (y0 - film.CY0) / H + e / H
    return x0, y0, x1, y1

def world(sc, image, sun_u, strength=1.0, turn=0.0):
    """Sky picture as light: `sun_u` is where the sun stands in it (0..1); it is turned to stand ahead."""
    w = bpy.data.worlds.new("sky"); sc.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
    co = t.nodes.new("ShaderNodeTexCoord"); mp = t.nodes.new("ShaderNodeMapping"); env = t.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(image); bg = t.nodes.new("ShaderNodeBackground"); out = t.nodes.new("ShaderNodeOutputWorld")
    # direction (0,1,0) sits at u = 0.25 of an equirectangular picture in Blender
    mp.inputs["Rotation"].default_value = (0, 0, turn - (sun_u - 0.25) * 2 * math.pi)
    mul = t.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs[0].default_value = 1
    t.links.new(co.outputs["Generated"], mp.inputs[0]); t.links.new(mp.outputs[0], env.inputs[0])
    t.links.new(env.outputs[0], mul.inputs[6]); mul.inputs[7].default_value = (1, 1, 1, 1)
    t.links.new(mul.outputs[2], bg.inputs[0]); bg.inputs[1].default_value = strength; t.links.new(bg.outputs[0], out.inputs[0])
    w.cycles.sampling_method = "MANUAL"; w.cycles.sample_map_resolution = 512
    return bg, mul

def lamp(sc, kind, name, energy, color, pos=None, to=None, elev=None, azim=None, size=0.02, group=None):
    L = bpy.data.lights.new(name, kind); L.energy = energy; L.color = color
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o)
    if kind == "SUN":
        L.angle = size
        d = Vector((math.sin(azim) * math.cos(elev), math.cos(azim) * math.cos(elev), math.sin(elev)))
        o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    else:
        o.location = pos; o.rotation_euler = (Vector(pos) - Vector(to)).to_track_quat("Z", "Y").to_euler()
        if kind == "AREA": L.size = size
    if group:
        if group not in [g.name for g in sc.view_layers[0].lightgroups]: sc.view_layers[0].lightgroups.add(name=group)
        o.lightgroup = group
    return o

def passes(sc, sway=True):
    vl = sc.view_layers[0]
    vl.use_pass_combined = True; vl.use_pass_z = False
    vl.cycles.denoising_store_passes = True
    if sway:
        a = vl.aovs.add(); a.name = "sway"; a.type = "VALUE"
    im = sc.render.image_settings
    if hasattr(im, "media_type"): im.media_type = "MULTI_LAYER_IMAGE"
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "16"; im.exr_codec = "ZIP"

def render(sc, path, samples=None):
    if samples: sc.cycles.samples = samples
    sc.render.filepath = path; t = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - t

SUN = dict(energy=11.0, color=(1, .60, .27), elev=math.radians(26), azim=math.atan((412 - 540) / film.F), size=math.radians(1.2), group="sun")
MOON = dict(energy=3.2, color=(.62, .78, 1.0), elev=math.radians(13), azim=math.radians(-98), size=math.radians(3), group="moon")
FILL = dict(energy=70, color=(1, .87, .72), pos=(-1.6, -1.2, 1.9), to=(0, 1.3, .2), size=1.6, group="fill")
def rig(sc):
    """The film's lights, each in its own group so that night, dawn and day mix afterwards."""
    bg, tint = world(sc, ROOT + "/sky/light.hdr", .61, 1.0)
    vl = sc.view_layers[0]; vl.lightgroups.add(name="sky"); sc.world.lightgroup = "sky"
    L = {"sun": lamp(sc, "SUN", "sun", **SUN), "moon": lamp(sc, "SUN", "moon", **MOON), "fill": lamp(sc, "AREA", "fill", **FILL)}
    base = {k: (v.data.energy, tuple(v.data.color)) for k, v in L.items()}
    def mix(w):
        """Apply weights {sky:(r,g,b), sun:(..), ...} at render time."""
        tint.inputs[7].default_value = (*w["sky"], 1)
        for k, o in L.items():
            e, c = base[k]; v = [a * b for a, b in zip(c, w[k])]; m = max(max(v), 1e-6)
            o.data.energy = e * m; o.data.color = [q / m for q in v]; o.hide_render = bool(m < 1e-4)
    return L, mix

def weights(t):
    """How much of each light at time t (linear colours)."""
    k = film.look(t); d, s = k["dawn"], k["sun"]
    night, blue, day = np.array([.013, .028, .060]), np.array([.13, .20, .36]), np.array([1., 1., 1.])
    sky = night + (blue - night) * min(d / .24, 1) if d < .24 else blue + (day - blue) * (d - .24) / .76
    return dict(sky=tuple(sky), sun=(s,) * 3, fill=tuple(np.array([1., 1., 1.]) * (s * .9 + .1 * max(d - .24, 0) / .76)), moon=(float(max(0, 1 - d / .55)) * .62,) * 3)
