"""The sky over the alley, as a picture of the whole sphere (an .hdr the page lights the scene with, and the bake lights it with too).

  python sky.py <out.hdr> [toward_x toward_y toward_z]

An overcast dawn: a cool, even ceiling of cloud, darker towards the horizon, with a pale warm brightening low in the sky where the sun
is behind the cloud. Made here, not photographed: no file is downloaded.

Layout: the usual one for a panorama. Column u, row v from the top; the direction a pixel looks is
  angle = (u - 0.5) * 2 pi, height = (0.5 - v) * pi, d = (cos(angle) cos(height), sin(height), sin(angle) cos(height))
which is how three.js reads an equirectangular map (and Blender, once its axes are turned: see bake.py).
"""
import sys, os
import numpy as np
os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
import cv2

W, H = 1024, 512


def fbm(x, y, seed, octaves=5):
    """Value noise summed over octaves, period-free: sines of rotated coordinates are enough for cloud."""
    r = np.random.default_rng(seed); out = np.zeros_like(x); amp = 1.0; tot = 0.0
    for k in range(octaves):
        for _ in range(3):
            a = r.uniform(0, 2 * np.pi); f = 2 ** k * r.uniform(0.8, 1.25)
            out += amp * np.sin((x * np.cos(a) + y * np.sin(a)) * f + r.uniform(0, 2 * np.pi))
        tot += amp * 3; amp *= 0.55
    return out / (out.std() + 1e-9)                     # unit variance, whatever the octaves were


def make(toward=(-0.38, 0.41, -0.83)):
    u = (np.arange(W) + 0.5) / W; v = (np.arange(H) + 0.5) / H
    ang, hgt = np.meshgrid((u - 0.5) * 2 * np.pi, (0.5 - v) * np.pi, indexing="xy")
    d = np.stack([np.cos(ang) * np.cos(hgt), np.sin(hgt), np.sin(ang) * np.cos(hgt)], -1)
    t = np.asarray(toward, np.float64); t /= np.linalg.norm(t)
    up = np.clip(d[..., 1], 0, 1)
    # the cloud ceiling: brightest overhead, a third of that at the horizon (the standard overcast sky), cool
    zen = np.array([0.66, 0.78, 0.95]); hor = np.array([0.78, 0.84, 0.92])
    lum = (1 + 2 * up) / 3
    sky = (hor + (zen - hor) * up[..., None] ** 0.6) * lum[..., None] * 1.05
    # cloud: seen as on a ceiling, so stretched towards the horizon
    px = d[..., 0] / (up + 0.18); pz = d[..., 2] / (up + 0.18)
    cl = fbm(px * 0.9, pz * 0.9, 11); cl2 = fbm(px * 2.6 + 3, pz * 2.6 - 1, 12, 4)
    sky *= (1 + 0.20 * cl + 0.09 * cl2)[..., None].clip(0.5, 1.7)
    # where the sun is, behind the cloud: a broad pale glow, warmer and tighter near the horizon
    flat = t.copy(); flat[1] = 0; flat /= np.linalg.norm(flat)
    cosd = np.clip(d @ t, -1, 1); cosf = np.clip((d[..., 0] * flat[0] + d[..., 2] * flat[2]) / np.maximum(1e-6, np.hypot(d[..., 0], d[..., 2])), -1, 1)
    broad = np.exp(-(np.arccos(cosd) / np.radians(38)) ** 2)
    band = np.exp(-(np.arccos(cosf) / np.radians(55)) ** 2) * np.exp(-(np.clip(hgt, 0, None) / np.radians(16)) ** 2)
    sky += broad[..., None] * np.array([1.0, 0.93, 0.82]) * 1.25 * (1 + 0.18 * cl).clip(0.6, 1.5)[..., None]
    sky += band[..., None] * np.array([1.0, 0.80, 0.62]) * 0.75
    # below the horizon: the dark land, taken up into the sky's haze just under the line
    ground = np.array([0.085, 0.085, 0.08]); below = np.clip(-hgt / np.radians(6), 0, 1)[..., None]
    haze = sky[H // 2 - 1][None, :, :] * 0.8
    out = np.where(hgt[..., None] >= 0, sky, haze * (1 - below) + ground * below)
    return out.astype(np.float32)


if __name__ == "__main__":
    path = sys.argv[1]; toward = tuple(float(a) for a in sys.argv[2:5]) if len(sys.argv) >= 5 else (-0.38, 0.41, -0.83)
    img = make(toward)
    cv2.imwrite(path, img[..., ::-1])                           # Radiance .hdr, RGBE
    preview = np.clip((img / (1 + img)) ** (1 / 2.2) * 255, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.splitext(path)[0] + "_preview.jpg", preview[..., ::-1])
    up = img[: H // 2]; w = np.cos(np.linspace(np.pi / 2, 0, H // 2, endpoint=False))[:, None, None]
    print(f"{path}: {W}x{H}, mean radiance of the sky {float((up * w).sum() / (w.sum() * W * 3)):.3f}, max {float(img.max()):.2f}")
