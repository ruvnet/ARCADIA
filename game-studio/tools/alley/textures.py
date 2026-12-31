"""The surfaces of the alley, made here: eleven tiling texture sets, each three pictures.

  python textures.py <out_dir> [size=1024] [only ...]

  <set>_albedo.png   colour (sRGB)
  <set>_normal.png   which way the surface leans (+x right, +y up the picture, as glTF has it)
  <set>_orm.png      r: how much of the sky a point can see (its own pits and cracks)   g: roughness   b: metal

A set covers 2 m by 2 m at 1024 px: 512 px a metre, the brief's figure for the environment. Everything is worked out from a height
field (in metres) and a few masks, so colour, relief and roughness agree with one another; everything repeats without a seam
(noise is shaped in the frequency domain, where repeating is free; whatever is scattered is scattered on a torus).

These are original and procedural: nothing is scanned or downloaded. A scanned set of the same three pictures can take a set's
place file for file (assets/sets/<name>/tex/).
"""
import sys, os
import numpy as np
import cv2
from scipy.spatial import cKDTree

N = 1024; TILE = 2.0            # pixels across; metres across


def white(seed): return np.random.default_rng(seed).standard_normal((N, N)).astype(np.float32)


def freq():
    f = np.fft.fftfreq(N) * N; return np.meshgrid(f, f, indexing="xy")          # cycles across the tile: kx along columns, ky along rows


def noise(seed, beta=2.0, lo=1.0, hi=None, sx=1.0, sy=1.0, angle=0.0):
    """Fractal noise that repeats: power falls as 1/f^beta between lo and hi cycles across the tile; sx, sy stretch it (a feature is
    sx times as long along x); zero mean, unit deviation."""
    kx, ky = freq(); c, s = np.cos(angle), np.sin(angle); u = (kx * c + ky * s) * sx; v = (-kx * s + ky * c) * sy; k = np.hypot(u, v); k[0, 0] = 1
    amp = k ** (-beta / 2); amp[k < lo] = 0
    if hi is not None: amp *= np.exp(-(k / hi) ** 2)
    amp[0, 0] = 0
    out = np.fft.ifft2(np.fft.fft2(white(seed)) * amp).real.astype(np.float32)
    return (out - out.mean()) / (out.std() + 1e-9)


def blur(a, px):
    """Gaussian blur that wraps."""
    if px <= 0: return a
    kx, ky = freq(); return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * px / N) ** 2 * (kx ** 2 + ky ** 2))).real.astype(np.float32)


def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def cells(count, seed, jitter=1.0):
    """Scattered points on the torus: for every pixel, the distance to the nearest (pixels), to the second nearest, and which point."""
    r = np.random.default_rng(seed); pts = r.uniform(0, N, (count, 2)).astype(np.float32)
    tiled = np.concatenate([pts + np.array([dx, dy], np.float32) * N for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    yy, xx = np.mgrid[0:N, 0:N]; d, i = cKDTree(tiled).query(np.stack([xx.ravel(), yy.ravel()], 1).astype(np.float32), k=2)
    return d[:, 0].reshape(N, N).astype(np.float32), d[:, 1].reshape(N, N).astype(np.float32), (i[:, 0] % count).reshape(N, N), r


def strokes(count, seed, length, width, angle=0.0, spread=0.2, value=(0.5, 1.0), curl=0.0):
    """Thin lines scattered on the torus (fibres, scratches, cracks): a picture of how strongly each pixel is under one."""
    r = np.random.default_rng(seed); img = np.zeros((N, N), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, N, 2); a = angle + r.normal(0, spread); L = r.uniform(*length) if isinstance(length, tuple) else length; v = r.uniform(*value); w = max(1, int(round(r.uniform(*width) if isinstance(width, tuple) else width)))
        n = max(2, int(L / 12)); pts = [(x, y)]
        for k in range(n): a += r.normal(0, curl); pts.append((pts[-1][0] + np.cos(a) * L / n, pts[-1][1] + np.sin(a) * L / n))
        P = np.array(pts, np.float32)
        for dx in (-N, 0, N):
            for dy in (-N, 0, N):
                Q = P + (dx, dy)
                if Q[:, 0].max() < -8 or Q[:, 0].min() > N + 8 or Q[:, 1].max() < -8 or Q[:, 1].min() > N + 8: continue
                cv2.polylines(img, [np.round(Q * 16).astype(np.int32)], False, float(v), w, cv2.LINE_AA, 4)
    return img


def normal_of(h):
    """Height in metres -> a normal map."""
    px = TILE / N; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)      # dy: per metre down the picture
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return n


def cavity(h, px=6, depth=0.004):
    """How shut in a point is by its own surroundings: 1 open, towards 0 in pits and cracks."""
    return np.clip(1 - np.clip(blur(h, px) - h, 0, None) / depth, 0.25, 1) * np.clip(1 - np.clip(blur(h, px * 5) - h, 0, None) / (depth * 6), 0.5, 1)


def to_srgb(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def lerp(a, b, t): return a + (b - a) * (t[..., None] if np.ndim(a) == 1 or (hasattr(a, "ndim") and a.ndim == 3) else t)


def colour(*stops):
    """Mix colours by a mask: colour(base, (mask, colour), (mask, colour), ...)."""
    out = np.broadcast_to(np.asarray(stops[0], np.float32), (N, N, 3)).copy()
    for m, c in stops[1:]: out = out * (1 - m[..., None]) + np.asarray(c, np.float32) * m[..., None]
    return out


def save(out, name, albedo, h, rough, metal=None, ao=None):
    r = np.random.default_rng(abs(hash(name)) % 2 ** 31)
    q = lambda a: np.clip(np.rint(a * 255 + r.uniform(-0.5, 0.5, a.shape)), 0, 255).astype(np.uint8)
    n = normal_of(h); orm = np.stack([ao if ao is not None else cavity(h), np.clip(rough, 0.03, 1), metal if metal is not None else np.zeros_like(h)], -1)
    cv2.imwrite(os.path.join(out, name + "_albedo.png"), q(to_srgb(albedo))[..., ::-1]); cv2.imwrite(os.path.join(out, name + "_normal.png"), q(n * 0.5 + 0.5)[..., ::-1]); cv2.imwrite(os.path.join(out, name + "_orm.png"), q(orm)[..., ::-1])
    slope = np.degrees(np.arccos(np.clip(n[..., 2], 0, 1)))
    print(f"  {name:8s} albedo {albedo.mean(axis=(0, 1)).round(3)}  relief {1000 * (h.max() - h.min()):5.1f} mm  slope mean {slope.mean():4.1f} deg  rough {rough.mean():.2f}")


# ------------------------------------------------------------------------------------------------ the sets
def earth(out):
    """Trodden earth: packed, gritty, with small stones pressed into it."""
    big = noise(1, 2.6, 1, 12); mid = noise(2, 2.0, 6, 60); grit = noise(3, 1.2, 40, 420)
    d, d2, who, r = cells(340, 4); size = r.uniform(2.5, 9.5, 340).astype(np.float32)[who] * (0.45 + 0.55 * (noise(5, 2, 2, 8) > -0.2)); d = d + grit * 0.9 + mid * 1.2      # (their outlines are not circles)
    sunk = (0.35 + 0.65 * r.uniform(0, 1, 340).astype(np.float32)[who])                                     # most are half trodden in
    stone = smooth(1.0, 0.6, d / size); dome = np.sqrt(np.clip(1 - (d / size) ** 2, 0, 1)) * stone * sunk
    cracks = strokes(90, 6, (60, 240), (1, 2), 0, 3.2, (0.5, 1), 0.35); cracks = np.clip(blur(cracks, 0.8) * 1.6, 0, 1) * smooth(-0.2, 0.8, big)
    h = 0.006 * big + 0.0028 * mid + 0.0007 * grit + size * (TILE / N) * 0.30 * dome - 0.0035 * cracks
    tone = 0.5 + 0.5 * np.tanh(big * 0.9 + mid * 0.35)
    soil = colour((0.105, 0.082, 0.060), (tone, (0.190, 0.150, 0.112)), (smooth(0.3, 1.6, grit) * 0.5, (0.26, 0.22, 0.17)), (cracks * 0.7, (0.045, 0.036, 0.028)))
    pebble = np.asarray([0.21, 0.20, 0.185], np.float32) * (0.5 + 0.7 * r.uniform(0, 1, 340).astype(np.float32)[who])[..., None]
    alb = soil * (1 - stone[..., None]) + pebble * stone[..., None]; alb *= (0.9 + 0.1 * grit.clip(-2, 2) / 2)[..., None]
    save(out, "earth", alb, h, 0.93 - 0.22 * stone + 0.04 * grit.clip(-1, 1))


def wood(out):
    """Weathered timber, grain running up the picture: silvered ridges, dark furrows, a few knots and checks."""
    # the grain: long along v (rows), fine across; warped a little so that it wanders
    warp = noise(11, 2.4, 1, 6, sy=4) * 14; base = noise(12, 1.6, 8, 400, sx=0.5, sy=26); fine = noise(13, 1.0, 60, 500, sx=0.6, sy=14)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    rings = np.sin((xx + warp) / N * 2 * np.pi * 150 + base * 2.2)                        # the yearly bands, about one every 13 mm across the grain
    # knots: the grain parts round them
    d, _, who, r = cells(7, 14); rad = r.uniform(14, 34, 7).astype(np.float32)[who]; knot = smooth(1.0, 0.25, d / rad); halo = smooth(3.2, 1.0, d / rad)
    rings = rings * (1 - halo) + np.sin(d / rad * 9 + base) * halo
    checks = strokes(70, 15, (90, 520), (1, 3), np.pi / 2, 0.035, (0.5, 1), 0.01); checks = np.clip(blur(checks, 0.7) * 1.7, 0, 1)        # cracks along the grain
    furrow = smooth(-0.15, 0.85, rings * 0.6 + base * 0.7 + fine * 0.35)                 # 1 on a ridge
    h = 0.0011 * furrow + 0.0004 * fine - 0.0026 * checks - 0.0012 * knot + 0.0012 * noise(16, 2.4, 1, 10, sy=5)
    weather = 0.5 + 0.5 * np.tanh(noise(17, 2.2, 1, 9, sy=6) * 1.1)
    alb = colour((0.100, 0.086, 0.074), (furrow, (0.235, 0.218, 0.198)), (weather * 0.6, (0.31, 0.31, 0.30)), (knot * 0.8, (0.070, 0.052, 0.040)), (checks * 0.85, (0.030, 0.026, 0.022)))      # silvered, not brown: it has stood in the weather for years
    alb *= (0.93 + 0.07 * fine.clip(-2, 2) / 2)[..., None]
    save(out, "wood", alb, h, 0.80 + 0.1 * (1 - furrow) + 0.05 * weather - 0.1 * knot)


def stone(out):
    """Cut field stone: mottled grey, pitted, with lichen."""
    big = noise(21, 2.4, 1, 10); mid = noise(22, 1.9, 8, 90); fine = noise(23, 1.0, 60, 480)
    d, d2, who, r = cells(900, 24); pit = smooth(1.0, 0.3, d / r.uniform(1.5, 5.5, 900).astype(np.float32)[who]) * (noise(25, 2, 2, 12) > 0.1)
    veins = strokes(26, 26, (300, 900), (1, 2), 0.6, 0.9, (0.4, 1), 0.12); veins = np.clip(blur(veins, 0.8) * 1.5, 0, 1)
    lichen = smooth(0.9, 1.6, noise(27, 2.0, 3, 30) + 0.25 * mid) * 0.85
    h = 0.0045 * big + 0.0016 * mid + 0.0005 * fine - 0.0022 * pit - 0.0016 * veins + 0.0006 * lichen
    grain = 0.5 + 0.5 * np.tanh(mid * 0.8 + fine * 0.6)
    alb = colour((0.185, 0.185, 0.180), (0.5 + 0.5 * np.tanh(big), (0.300, 0.295, 0.280)), (grain * 0.5, (0.40, 0.39, 0.37)), (veins * 0.6, (0.09, 0.09, 0.09)), (pit * 0.7, (0.07, 0.07, 0.07)), (lichen, (0.33, 0.35, 0.27)))
    save(out, "stone", alb, h, 0.86 + 0.06 * fine.clip(-1, 1) - 0.05 * (1 - grain))


def tile(out):
    """Smoked roof tile: near black, with a dull silvery bloom, streaked the way rain runs."""
    big = noise(31, 2.5, 1, 8); streak = noise(32, 2.0, 2, 200, sx=0.35, sy=14); fine = noise(33, 1.0, 80, 500)
    d, _, who, r = cells(260, 34); chip = smooth(1.0, 0.5, d / r.uniform(2, 7, 260).astype(np.float32)[who]) * (noise(35, 2, 2, 10) > 0.6)
    bloom = 0.5 + 0.5 * np.tanh(big * 0.8 + streak * 0.7)
    h = 0.0009 * big + 0.00025 * fine - 0.0011 * chip + 0.0003 * streak
    alb = colour((0.040, 0.043, 0.048), (bloom, (0.105, 0.110, 0.120)), (smooth(0.8, 2.0, streak) * 0.5, (0.17, 0.17, 0.17)), (chip, (0.21, 0.16, 0.12)))
    save(out, "tile", alb, h, 0.46 + 0.22 * bloom + 0.25 * chip + 0.03 * fine.clip(-1, 1))


def plaster(out):
    """Lime plaster: trowelled, hairline-cracked, a little grubby."""
    big = noise(41, 2.6, 1, 7); trowel = noise(42, 2.0, 3, 70, sx=5, sy=1, angle=0.5); fine = noise(43, 1.0, 70, 500)
    cracks = strokes(34, 44, (200, 700), (1, 2), 1.2, 1.4, (0.5, 1), 0.2) + strokes(60, 45, (40, 160), 1, 0, 3.2, (0.3, 0.8), 0.3); cracks = np.clip(blur(cracks, 0.6) * 1.8, 0, 1)
    flake = smooth(1.35, 1.75, noise(46, 2.2, 2, 14) + 0.2 * fine)                       # where the skin has come away
    h = 0.0018 * big + 0.0007 * trowel + 0.0003 * fine - 0.0014 * cracks - 0.0022 * flake
    alb = colour((0.56, 0.54, 0.49), (0.5 + 0.5 * np.tanh(big * 0.9), (0.70, 0.68, 0.63)), (smooth(0.2, 1.8, trowel) * 0.25, (0.47, 0.45, 0.41)), (cracks * 0.6, (0.20, 0.18, 0.15)), (flake, (0.36, 0.31, 0.24)))
    save(out, "plaster", alb * (0.96 + 0.04 * fine.clip(-2, 2) / 2)[..., None], h, 0.90 + 0.04 * fine.clip(-1, 1) + 0.04 * flake)


def paper(out):
    """Handmade paper: long fibres laid every way, thick and thin."""
    cloud = noise(51, 2.2, 1, 20); fine = noise(52, 1.0, 50, 500)
    fib = strokes(1500, 53, (60, 220), 1, 0, 3.2, (0.25, 0.9), 0.07); fib = blur(fib, 0.7); fib /= fib.max()
    thick = 0.5 + 0.5 * np.tanh(cloud * 0.9)
    h = 0.00012 * cloud + 0.00022 * fib + 0.00006 * fine
    alb = colour((0.60, 0.57, 0.49), (thick, (0.76, 0.73, 0.65)), (fib * 0.6, (0.88, 0.86, 0.80)))
    save(out, "paper", alb * (0.97 + 0.03 * fine.clip(-2, 2) / 2)[..., None], h, 0.86 + 0.05 * fine.clip(-1, 1), ao=np.ones((N, N), np.float32))


def bark(out):
    """Old bark, ridges running up the picture with deep furrows between."""
    warp = noise(61, 2.2, 1, 8, sy=3) * 22; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    ridge = noise(62, 1.7, 6, 120, sx=0.55, sy=7); ridge2 = noise(63, 1.4, 14, 300, sx=0.6, sy=5); fine = noise(64, 1.0, 60, 500, sy=2)
    plates = 1 - np.abs(np.tanh((ridge + 0.5 * ridge2 + 0.25 * np.sin((xx + warp) / N * 2 * np.pi * 9)) * 1.3))      # 1 along a furrow
    furrow = smooth(0.55, 0.95, plates); top = 1 - smooth(0.1, 0.7, plates)
    h = 0.010 * (1 - smooth(0.2, 1.0, plates)) + 0.0016 * ridge2 * top + 0.0005 * fine
    moss = smooth(1.0, 1.7, noise(65, 2.1, 2, 16)) * top * 0.7
    alb = colour((0.050, 0.041, 0.034), (top, (0.150, 0.125, 0.100)), (smooth(0.4, 1.6, ridge2) * top * 0.6, (0.24, 0.22, 0.19)), (furrow * 0.8, (0.022, 0.018, 0.015)), (moss, (0.10, 0.14, 0.05)))
    save(out, "bark", alb * (0.92 + 0.08 * fine.clip(-2, 2) / 2)[..., None], h, 0.92 + 0.04 * fine.clip(-1, 1), ao=np.clip(cavity(h, 5, 0.006) * (1 - 0.45 * furrow), 0.15, 1))


def cloth(out):
    """Plain-woven cloth, undyed: the dye is the material's tint. 4 threads a centimetre."""
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); per = N / (TILE * 100 * 4) * 2                # pixels for a pair of threads
    wob = noise(71, 2.0, 2, 60) * 0.7; wx = xx + wob * 1.2; wy = yy + noise(72, 2.0, 2, 60) * 0.8
    a = np.sin(wx / per * 2 * np.pi); b = np.sin(wy / per * 2 * np.pi)
    over = np.sign(a * b)                                                                 # which thread is on top in each cell
    warp_t = np.abs(np.cos(wx / per * np.pi)) ** 0.6; weft_t = np.abs(np.cos(wy / per * np.pi)) ** 0.6
    thread = np.where(over > 0, warp_t, weft_t)                                           # the crown of the thread that shows
    slub = noise(73, 1.8, 3, 200, sx=9, sy=0.5) + noise(74, 1.8, 3, 200, sx=0.5, sy=9); fade = 0.5 + 0.5 * np.tanh(noise(75, 2.4, 1, 8))
    h = 0.00035 * thread + 0.0001 * slub + 0.0012 * noise(76, 2.6, 1, 6)
    alb = colour((0.48, 0.47, 0.45), (thread, (0.80, 0.79, 0.76)), (fade * 0.3, (0.95, 0.94, 0.90)))
    save(out, "cloth", alb * (0.94 + 0.06 * slub.clip(-2, 2) / 2)[..., None], h, 0.93 - 0.05 * thread, ao=np.clip(0.55 + 0.45 * thread, 0, 1))


def straw(out):
    """Rice straw laid side by side, running up the picture: for rope, thatch and hoops."""
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); wob = noise(81, 2.2, 1, 10, sy=6) * 9
    d, d2, who, r = cells(2600, 82)
    # stalks: columns of varying width, each its own shade; made by stretching a cell pattern hard along v
    col = noise(83, 0.8, 30, 260, sx=0.35, sy=60); stalk = 1 - np.abs(np.tanh(col * 1.4)); edge = smooth(0.55, 0.95, stalk)      # 1 in the gap between stalks
    shade = noise(84, 1.2, 10, 200, sx=0.4, sy=40); fine = noise(85, 1.0, 60, 500, sy=6); node = smooth(1.5, 2.2, noise(86, 1.5, 8, 80, sx=3, sy=0.6))
    h = 0.0016 * (1 - smooth(0.15, 0.95, stalk)) + 0.0002 * fine + 0.0004 * node
    alb = colour((0.36, 0.28, 0.13), (0.5 + 0.5 * np.tanh(shade), (0.62, 0.52, 0.28)), (edge * 0.85, (0.10, 0.075, 0.035)), (node * 0.5, (0.25, 0.18, 0.08)))
    save(out, "straw", alb * (0.93 + 0.07 * fine.clip(-2, 2) / 2)[..., None], h, 0.72 + 0.14 * edge + 0.04 * fine.clip(-1, 1), ao=np.clip(1 - 0.6 * edge, 0, 1))


def metal(out):
    """Wrought iron left out of doors: dark scale, rust breaking through."""
    big = noise(91, 2.3, 1, 10); mid = noise(92, 1.8, 8, 100); fine = noise(93, 1.0, 60, 500)
    rust = smooth(0.25, 1.25, big + 0.5 * mid); deep = smooth(1.2, 2.0, big + 0.6 * mid)
    d, _, who, r = cells(700, 94); pit = smooth(1.0, 0.3, d / r.uniform(1.5, 4.5, 700).astype(np.float32)[who]) * rust
    hammer = noise(95, 2.4, 3, 26)
    h = 0.0006 * hammer + 0.0005 * rust * (mid.clip(-2, 2) / 2 + 1) + 0.0002 * fine - 0.0008 * pit
    alb = colour((0.058, 0.056, 0.055), (rust, (0.105, 0.056, 0.032)), (deep, (0.17, 0.085, 0.04)), (pit * 0.7, (0.04, 0.025, 0.018)))
    save(out, "metal", alb * (0.93 + 0.07 * fine.clip(-2, 2) / 2)[..., None], h, 0.42 + 0.45 * rust + 0.05 * fine.clip(-1, 1), metal=np.clip(1 - rust * 1.15, 0, 1))


def clay(out):
    """Fired clay with a thin glaze: speckled with iron, the glaze run and pooled."""
    big = noise(101, 2.5, 1, 7); run = noise(102, 2.0, 2, 80, sx=0.5, sy=6); fine = noise(103, 1.0, 70, 500)
    d, _, who, r = cells(1400, 104); speck = smooth(1.0, 0.4, d / r.uniform(0.8, 2.6, 1400).astype(np.float32)[who])
    glaze = 0.5 + 0.5 * np.tanh(big * 0.7 + run * 0.9); craze = strokes(160, 105, (30, 120), 1, 0, 3.2, (0.2, 0.6), 0.5); craze = blur(craze, 0.6)
    throw = np.sin(np.mgrid[0:N, 0:N][0] / N * 2 * np.pi * 34 + big * 1.5) * 0.5 + 0.5              # the potter's rings, across the picture
    h = 0.0009 * big + 0.00025 * throw + 0.00012 * fine - 0.0002 * speck
    alb = colour((0.300, 0.165, 0.100), (glaze, (0.46, 0.30, 0.20)), (throw * 0.15, (0.23, 0.12, 0.07)), (speck * 0.8, (0.060, 0.035, 0.025)), (craze * 0.25, (0.14, 0.08, 0.05)))
    save(out, "clay", alb * (0.96 + 0.04 * fine.clip(-2, 2) / 2)[..., None], h, 0.62 - 0.30 * glaze + 0.06 * fine.clip(-1, 1) + 0.2 * speck)


SETS = {"earth": earth, "wood": wood, "stone": stone, "tile": tile, "plaster": plaster, "paper": paper, "bark": bark, "cloth": cloth, "straw": straw, "metal": metal, "clay": clay}

if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[2].isdigit(): N = int(sys.argv[2]); only = sys.argv[3:]
    else: only = sys.argv[2:]
    print(f"texture sets at {N} px ({N / TILE:.0f} px a metre):")
    for name, make in SETS.items():
        if not only or name in only: make(out)
