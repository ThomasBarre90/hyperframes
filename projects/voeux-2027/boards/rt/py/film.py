"""Timing and framing of the film, shared by the renders and the compositing.
World pixels: the 1080x1920 frame at zoom 1. Metres: x across, y up, z away from the lens."""
import numpy as np

FPS = 30
F = 620.0          # focal length, pixels (82 degrees across)
EYE = 0.12         # lens height, metres
HORIZON = 1250.0   # row of the horizon
DIGIT_Z = 1.30     # depth of the middle of the digits
ROBO_Z = 2.9
ARM_Z = 6.1
BASE_Y = 1300
# canvas of the plates, in world pixels
CX0, CX1, CY0, CY1 = -24, 1104, -440, 1920

ROBO = dict(t0=3.1, t1=7.4, x0=-240.0, v=430.0, mouth=178.0, rear=150.0)
robo_x = lambda t: ROBO["x0"] + ROBO["v"] * (t - ROBO["t0"])
grown_at = lambda x: ROBO["t0"] + (x + ROBO["rear"] - ROBO["x0"]) / ROBO["v"]
# the mouth of the blower passes this long before the rear of the machine
MOUTH_LEAD = (ROBO["mouth"] + ROBO["rear"]) / ROBO["v"]

def px(x, z): return 540 + F * x / z
def py(y, z): return HORIZON + F * (EYE - y) / z
def wx(p, z): return (p - 540) * z / F
def wy(p, z): return EYE - (p - HORIZON) * z / F

def smooth(t, a, b):
    u = np.clip((np.asarray(t, float) - a) / (b - a), 0, 1)
    return u * u * u * (u * (u * 6 - 15) + 10)
def ss(a, b, x):
    u = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)

def path(K):
    K = [tuple(map(float, k)) for k in K]
    n = len(K); sl = []
    for i, (t, x) in enumerate(K):
        if i == 0: sl.append((K[1][1] - x) / (K[1][0] - t))
        elif i == n - 1: sl.append((x - K[i-1][1]) / (t - K[i-1][0]))
        else:
            h0 = t - K[i-1][0]; h1 = K[i+1][0] - t
            d0 = (x - K[i-1][1]) / h0; d1 = (K[i+1][1] - x) / h1
            sl.append(3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1))
    def f(t):
        if t <= K[0][0]: return K[0][1]
        if t >= K[-1][0]: return K[-1][1]
        i = next(j for j in range(n - 1) if t <= K[j+1][0])
        h = K[i+1][0] - K[i][0]; u = (t - K[i][0]) / h
        return ((2*u**3 - 3*u**2 + 1) * K[i][1] + (u**3 - 2*u**2 + u) * h * sl[i]
                + (3*u**2 - 2*u**3) * K[i+1][1] + (u**3 - u**2) * h * sl[i+1])
    return f
PASS = (14.3, 20.4)
machine_x = path([[14.3, -8.4], [15.4, -4.2], [16.3, -1.1], [18.75, 3.1], [20.4, 8.4]])
head_x = path([[14.3, -6.2], [15.4, -3.0], [16.3, -1.12], [18.75, 0.36], [19.5, 1.7], [20.4, 4.9]])
HEAD_Z = 1.72      # centre of the flail head; its near end is 0.77 m closer
HEAD_HALF = 0.36   # half its width along the travel, metres
_T = np.linspace(PASS[0], PASS[1], 4001)
_H = np.array([head_x(t) for t in _T])
def mown_at(X):
    """When the leading edge of the head swallows what stands at X metres."""
    return np.interp(np.asarray(X) - HEAD_HALF + 0.05, _H, _T)

def look(t):
    """Weights of the lights and the framing at time t."""
    dawn = 0.24 * smooth(t, 3.4, 7.2) + 0.76 * smooth(t, 7.0, 9.9)
    sun = smooth(t, 7.35, 9.3)
    tilt = smooth(t, 11.15, 13.6)
    zoom = 1 + 0.06 * smooth(t, 0, 11.15) - 0.1 * tilt
    return dict(dawn=float(dawn), sun=float(sun), rise=float(smooth(t, 6.8, 10.8)),
                zoom=float(zoom), pan=float(372 * tilt), tilt=float(tilt))
