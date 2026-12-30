import numpy as np, film
def weights(t):
    """How much of each light at time t (linear colours)."""
    k = film.look(t); d, s = k["dawn"], k["sun"]
    night, blue, day = np.array([.013, .028, .060]), np.array([.13, .20, .36]), np.array([1., 1., 1.])
    sky = night + (blue - night) * min(d / .24, 1) if d < .24 else blue + (day - blue) * (d - .24) / .76
    return dict(sky=tuple(sky), sun=(s,) * 3, fill=tuple(np.array([1., 1., 1.]) * (s * .9 + .1 * max(d - .24, 0) / .76)), moon=(float(max(0, 1 - d / .55)) * .62,) * 3)
