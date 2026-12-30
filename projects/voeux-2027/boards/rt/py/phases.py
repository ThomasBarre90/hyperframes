"""Growth plates: the whole ground at successive moments after the machine has gone by."""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.path.dirname(os.path.abspath(__file__)))
# phase in frames: every other frame while things move fast, wider steps afterwards
FR = [-40] + list(range(-26, 50, 2)) + list(range(50, 82, 4)) + [88, 98, 120]
if __name__ == "__main__":
    import film, stage, field
    out = "../o/phase"; os.makedirs(out, exist_ok=True)
    sc = stage.reset(); stage.camera(sc); F = field.Field(sc); S = field.Snow(sc); D = field.Daisies(sc, F); L, mix = stage.rig(sc); stage.passes(sc)
    one = (1., 1., 1.); no = (0., 0., 0.)
    for f in FR:
        p = f"{out}/{f:+04d}.exr"
        if os.path.exists(p): continue
        b = time.time(); a = f / 30; F.grow(phase=a); S.set(phase=a); D.set(phase=a)
        day = f >= 20                       # the sun only counts for later phases
        mix(dict(sky=one, moon=one if f < 100 else no, sun=one if day else no, fill=one if day else no))
        stage.region(sc, film.CX0, film.CX1, 1000, 1920)
        sc.cycles.adaptive_threshold = .015 if f in (-40, 120) else .04
        stage.render(sc, p + ".tmp.exr", 128 if f in (-40, 120) else 24); os.rename(p + ".tmp.exr", p)
        print(f"phase {f} {time.time()-b:.1f}s", flush=True)
