"""Read the renders, denoise them, and small image helpers."""
import numpy as np
import OpenEXR

def read(path):
    """{pass name: float32 array (h, w, channels)}"""
    out = {}
    with OpenEXR.File(path) as f:
        for p in f.parts:
            name = p.header.get("name", "").split(".", 1)[-1]
            c = [v.pixels for v in p.channels.values()]
            a = c[0] if len(c) == 1 else np.stack(c, -1)
            out[name] = (a[..., None] if a.ndim == 2 else a).astype(np.float32)
    return out

_dev = None
def denoise(color, albedo=None, normal=None, hdr=True):
    global _dev
    import pyoidn as o
    if _dev is None: _dev = o.Device(); _dev.commit()
    c = np.ascontiguousarray(color[..., :3], np.float32); out = np.zeros_like(c)
    f = o.Filter(_dev, "RT")
    f.set_image("color", c, o.OIDN_FORMAT_FLOAT3, c.shape[1], c.shape[0])
    if albedo is not None:
        a = np.ascontiguousarray(np.clip(albedo[..., :3], 0, 1), np.float32); f.set_image("albedo", a, o.OIDN_FORMAT_FLOAT3, a.shape[1], a.shape[0])
    if normal is not None:
        n = np.ascontiguousarray(normal[..., :3], np.float32); f.set_image("normal", n, o.OIDN_FORMAT_FLOAT3, n.shape[1], n.shape[0])
    f.set_image("output", out, o.OIDN_FORMAT_FLOAT3, c.shape[1], c.shape[0])
    f.set_bool("hdr", hdr) if hasattr(f, "set_bool") else f.set_1b("hdr", hdr)
    f.commit(); f.execute()
    return out

def tone(x, exposure=1.0, white=5.0):
    """Filmic shoulder on the brightest channel, with highlights easing to white; then sRGB."""
    x = np.maximum(x * exposure, 0)
    p = x.max(-1, keepdims=True) + 1e-8
    s = 0.72; d = 1 - s
    q = np.where(p < s, p, 1 - d * d / (p + d - s))
    y = x * (q / p)
    g = 1 - 1 / (0.13 * np.maximum(p - q, 0) + 1)
    y = y * (1 - g) + q * g
    return np.where(y <= 0.0031308, y * 12.92, 1.055 * np.maximum(y, 1e-8) ** (1 / 2.4) - 0.055)

def save(path, srgb):
    from PIL import Image
    Image.fromarray((np.clip(srgb, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path, quality=93)
