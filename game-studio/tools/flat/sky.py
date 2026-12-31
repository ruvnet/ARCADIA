"""The sky over the flat, as a picture of the whole sphere (an .hdr the page lights the place with, and the bake lights it with too).

  python sky.py <out.hdr> toward_x toward_y toward_z

A clear evening an hour or two before the sun goes: deep blue overhead, paling and warming towards the horizon, brightest and
goldest round where the sun stands (the sun itself is not in the picture: it is the key light, and is added by whoever uses this),
a band of thin high cloud catching the light, and the town's haze below the horizon. Made here, not photographed.

Layout: as tools/alley/sky.py (column u, row v from the top; three.js's equirectangular layout).
"""
import sys, os
import numpy as np
os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
import cv2

W, H = 1024, 512


def fbm(x, y, seed, octaves=5):
    r = np.random.default_rng(seed); out = np.zeros_like(x); amp = 1.0
    for k in range(octaves):
        for _ in range(3):
            a = r.uniform(0, 2 * np.pi); f = 2 ** k * r.uniform(0.8, 1.25); out += amp * np.sin((x * np.cos(a) + y * np.sin(a)) * f + r.uniform(0, 2 * np.pi))
        amp *= 0.55
    return out / (out.std() + 1e-9)


def make(toward):
    u = (np.arange(W) + 0.5) / W; v = (np.arange(H) + 0.5) / H
    ang, hgt = np.meshgrid((u - 0.5) * 2 * np.pi, (0.5 - v) * np.pi, indexing="xy")
    d = np.stack([np.cos(ang) * np.cos(hgt), np.sin(hgt), np.sin(ang) * np.cos(hgt)], -1)
    t = np.asarray(toward, np.float64); t /= np.linalg.norm(t); flat = t.copy(); flat[1] = 0; flat /= np.linalg.norm(flat)
    up = np.clip(d[..., 1], 0, 1); gamma = np.arccos(np.clip(d @ t, -1, 1))                       # the angle from the sun
    side = np.clip((d[..., 0] * flat[0] + d[..., 2] * flat[2]) / np.maximum(1e-6, np.hypot(d[..., 0], d[..., 2])), -1, 1)      # 1 towards the sun's side of the sky, -1 away from it
    # the clear sky: blue overhead, paler and brighter low down, warm on the sun's side, dusky mauve opposite
    zenith = np.array([0.20, 0.36, 0.78]) * 0.95; low_sun = np.array([1.00, 0.62, 0.34]) * 1.9; low_away = np.array([0.50, 0.44, 0.58]) * 0.75
    k = 0.5 + 0.5 * side; low = low_away + (low_sun - low_away) * (k ** 1.6)[..., None]
    fall = np.exp(-up * 3.4)[..., None]                                                           # how much of the horizon's colour is left at this height
    sky = zenith * (1 - fall) + low * fall
    # the glow round the sun: wide and gold, tighter and whiter near it
    sky += np.exp(-(gamma / np.radians(34)) ** 2)[..., None] * np.array([1.0, 0.66, 0.36]) * 1.7
    sky += np.exp(-(gamma / np.radians(11)) ** 2)[..., None] * np.array([1.0, 0.82, 0.60]) * 3.2
    # high thin cloud in streaks, lit warm from below on the sun's side
    px = d[..., 0] / (up + 0.22); pz = d[..., 2] / (up + 0.22); c1 = fbm(px * 0.7 + pz * 0.25, pz * 2.4 - px * 0.5, 31, 5); c2 = fbm(px * 2.2, pz * 5.0, 32, 4)
    cloud = np.clip((c1 * 0.8 + c2 * 0.35 - 0.55) * 0.9, 0, 1) * np.clip(up * 5, 0, 1) * np.clip(1.25 - up * 1.3, 0, 1)
    lit = np.array([1.0, 0.64, 0.42]) * (0.75 + 1.5 * k[..., None] ** 2) + np.array([0.30, 0.30, 0.40]) * 0.5
    sky = sky * (1 - 0.7 * cloud[..., None]) + lit * cloud[..., None] * 0.9
    # below the horizon: the town's haze, the colour of the sky just above it, darkening downwards
    haze = sky[H // 2 - 2][None, :, :] * 0.55; below = np.clip(-hgt / np.radians(28), 0, 1)[..., None]; ground = np.array([0.060, 0.045, 0.040])
    out = np.where(hgt[..., None] >= 0, sky, haze * (1 - below) ** 2 + ground * (1 - (1 - below) ** 2))
    return out.astype(np.float32)


if __name__ == "__main__":
    path = sys.argv[1]; toward = tuple(float(a) for a in sys.argv[2:5])
    img = make(toward)
    cv2.imwrite(path, img[..., ::-1])
    cv2.imwrite(os.path.splitext(path)[0] + "_preview.jpg", np.clip((img / (1 + img)) ** (1 / 2.2) * 255, 0, 255).astype(np.uint8)[..., ::-1])
    up = img[: H // 2]; w = np.cos(np.linspace(np.pi / 2, 0, H // 2, endpoint=False))[:, None, None]
    print(f"{path}: {W}x{H}, mean radiance of the sky {float((up * w).sum() / (w.sum() * W * 3)):.3f} (rgb {(up * w).sum((0, 1)) / (w.sum() * W)}), max {float(img.max()):.2f}")
