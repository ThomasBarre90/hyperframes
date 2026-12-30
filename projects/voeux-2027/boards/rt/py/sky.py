"""Straight-lined view of a sky panorama, in the plates' canvas."""
import numpy as np, cv2, film

def lin(x): return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)

def view(path, u_at, x_at, f=1000.0, horizon=film.HORIZON, y0=film.CY0, y1=1420, flip=False, scale=1.0):
    """u_at of the panorama stands on column x_at of the frame. Returns linear light."""
    a = cv2.imread(path)[..., ::-1]
    if flip: a = a[:, ::-1]; u_at = 1 - u_at
    h, w = a.shape[:2]
    X, Y = np.meshgrid(np.arange(film.CX0, film.CX1, 1 / scale) + .5, np.arange(y0, y1, 1 / scale) + .5)
    dx, dy = (X - 540) / f, (horizon - Y) / f
    az = np.arctan(dx) - np.arctan((x_at - 540) / f)
    el = np.arctan2(dy, np.sqrt(1 + dx * dx))
    mx = ((u_at + az / (2 * np.pi)) % 1) * w - .5
    my = (0.5 - el / np.pi) * h - .5
    p = cv2.copyMakeBorder(a, 0, 0, 8, 8, cv2.BORDER_WRAP)
    o = cv2.remap(p, (mx + 8).astype(np.float32), my.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return lin(o.astype(np.float32) / 255)
