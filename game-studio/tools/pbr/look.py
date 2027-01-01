"""Looks at what make.py made, without a browser: each surface laid three by three on a floor in low sunlight, and on a ball.

  python tools/pbr/look.py <folder of surfaces> <sheet.jpg> id [id ...]      one row a surface: lit flat (3 x 3), close, on a ball; then colour, lean, height, occlusion/roughness/metal
  python tools/pbr/look.py <folder of surfaces> <sheet.jpg> --slant [--angle 62] [--far 1.6] [--relief 3] id [id ...]      one row a surface: a wall of it seen at a slant,
                                   flat and with its true relief (cm, from the manifest unless given), followed into the surface as engine/material/parallax.js does

A plain stand-in for the engine's light (one sun, a sky, GGX), good enough to find seams, wrong scales and relief that is too much."""
import sys, os, numpy as np, cv2
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def norm(v): return v / np.maximum(1e-6, np.sqrt((v * v).sum(-1, keepdims=True)))
def light(alb, n, orm, V, sun=(-0.55, 0.45, 0.62), power=3.0, lit=1.0):
    L = norm(np.array(sun, np.float32)); ao, r, m = orm[..., 0:1], np.clip(orm[..., 1:2], 0.045, 1), orm[..., 2:3]; F0 = 0.04 * (1 - m) + alb * m; nl = np.clip((n * L).sum(-1, keepdims=True), 0, 1); nv = np.clip((n * V).sum(-1, keepdims=True), 0.02, 1); Hh = norm(L + V); nh = np.clip((n * Hh).sum(-1, keepdims=True), 0, 1); vh = np.clip((V * Hh).sum(-1, keepdims=True), 0, 1)
    a = r * r; D = a * a / (np.pi * ((nh * nh) * (a * a - 1) + 1) ** 2); k = (r + 1) ** 2 / 8; G = 1 / ((nl * (1 - k) + k) * (nv * (1 - k) + k) * 4); F = F0 + (1 - F0) * (1 - vh) ** 5
    R = 2 * (n * V).sum(-1, keepdims=True) * n - V; up = R[..., 1:2] * 0.35 + R[..., 2:3] * 0.65; sky = np.array([0.55, 0.68, 0.9], np.float32); gnd = np.array([0.24, 0.21, 0.17], np.float32); t = np.clip(up / (0.25 + r) * 0.9 + 0.55, 0, 1); env = gnd + (sky * 1.15 - gnd) * t; amb = (gnd + sky) * 0.5 + (sky - gnd) * 0.5 * n[..., 1:2] * 0.4 + 0.1
    Fe = F0 + (np.maximum(1 - r, F0) - F0) * (1 - nv) ** 5; return (alb * (1 - m) / np.pi + D * G * F) * nl * power * lit + (alb * (1 - m) * amb * 0.75 + env * Fe) * ao
def show(x): x = np.maximum(0, x * 0.92); x = x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14); return np.clip(np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055), 0, 1)
def load(d, end=''):
    r = lambda f: cv2.imread(os.path.join(d, f + end + '.jpg'))[..., ::-1].astype(np.float32) / 255; c, q, o = r('color'), r('normal'), r('orm'); xy = q[..., :2] * 2 - 1; return c, np.dstack([xy, np.sqrt(np.clip(1 - (xy ** 2).sum(-1), 0.02, 1))]), o, q[..., 2]
def sample(a, u, v): N = a.shape[0]; return cv2.remap(cv2.copyMakeBorder(a, 2, 2, 2, 2, cv2.BORDER_WRAP), ((u % 1) * N + 1.5).astype(np.float32), ((v % 1) * N + 1.5).astype(np.float32), cv2.INTER_LINEAR)
def ball(c, n, o, S=360, turns=1.6):
    y, x = np.mgrid[0:S, 0:S].astype(np.float32); x = (x + 0.5) / S * 2.1 - 1.05; y = 1.05 - (y + 0.5) / S * 2.1; r2 = x * x + y * y; z = np.sqrt(np.maximum(0, 1 - r2)); N = np.dstack([x, y, z]); lon, lat = np.arctan2(x, z), np.arcsin(np.clip(y, -1, 1)); u, v = lon / np.pi * turns, -lat / np.pi * turns
    f = 1 if c.shape[0] < 700 else 2; cs, ns, os_ = (cv2.resize(q, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA) for q in (c, n, o)); T = norm(np.dstack([np.cos(lon), 0 * lon, -np.sin(lon)])); B = np.cross(N, T); t = sample(ns, u, v); nn = norm(T * t[..., 0:1] + B * t[..., 1:2] + N * t[..., 2:3]); V = np.array([0, 0, 1], np.float32)
    img = light(lin(sample(cs, u, v)), nn, sample(os_, u, v), V, power=3.4); bg = np.array([0.16, 0.17, 0.18], np.float32); e = np.clip((1 - np.sqrt(r2)) * S / 2.1, 0, 1)[..., None]; return show(img * e + bg * (1 - e))
def slant(maps, tile, tall, relief, level, angle=62.0, far=1.6, up=-8.0, sun=(-0.75, 0.62, 0.42), W=760, H=470, fov=42.0, steps=48):
    """A wall seen from `far` metres off, the eye turned `angle` degrees from straight on. relief: cm from the lowest to the highest (0: flat)."""
    c, n, o, h = maps; S = 2; w, hh = W * S, H * S; px = 2 * far * np.tan(np.radians(fov / 2)) / hh; N = c.shape[0]; f = max(1, min(8, int(px * N / tile / np.sqrt(np.cos(np.radians(angle))) + 0.5)))
    if f > 1: c, n, o, h = (cv2.resize(q, None, fx=1 / f, fy=1 / f, interpolation=cv2.INTER_AREA) for q in (c, n, o, h))
    a, b = np.radians(angle), np.radians(up); eye = np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)], np.float32) * far; fw = -eye / far; rt = np.cross(fw, [0, 1, 0]); rt /= np.linalg.norm(rt); uw = np.cross(rt, fw); t = np.tan(np.radians(fov / 2))
    y, x = np.mgrid[0:hh, 0:w].astype(np.float32); x = ((x + 0.5) / w * 2 - 1) * t * w / hh; y = (1 - (y + 0.5) / hh * 2) * t; r = norm(x[..., None] * rt.astype(np.float32) + y[..., None] * uw.astype(np.float32) + fw.astype(np.float32)); nv = np.maximum(-r[..., 2], 0.05); k = eye[2] / nv; p = eye[:2] + r[..., :2] * k[..., None]
    tallness = lambda q: sample(h, q[..., 0] / tile, -q[..., 1] / (tile * tall)); D = relief / 100; lit = 1.0; V = -r
    if D > 0:
        way = r[..., :2] / nv[..., None] * D; p0 = p - way * (1 - level); t0 = np.zeros(nv.shape, np.float32); t1 = np.ones_like(t0); d0 = 1 - tallness(p0); d1 = -tallness(p0 + way); found = d0 <= 0
        for i in range(1, steps + 1):
            q = i / steps; d = 1 - q - tallness(p0 + way * q); hit = (~found) & (d <= 0); on = (~found) & (d > 0); t1 = np.where(hit, q, t1); d1 = np.where(hit, d, d1); t0 = np.where(on, q, t0); d0 = np.where(on, d, d0); found |= hit
        for _ in range(3): q = (t0 + t1) / 2; d = 1 - q - tallness(p0 + way * q[..., None]); a1 = d > 0; t0 = np.where(a1, q, t0); d0 = np.where(a1, d, d0); t1 = np.where(a1, t1, q); d1 = np.where(a1, d1, d)
        q = t0 + (t1 - t0) * d0 / np.maximum(d0 - d1, 1e-5); p = p0 + way * q[..., None]; h0 = 1 - q; L = norm(np.array(sun, np.float32)); dark = np.zeros_like(h0); to = L[:2] / max(L[2], 0.2) * D
        for i in range(1, 17): e = (i - 0.5) / 16; dark = np.maximum(dark, (tallness(p + to * (e * (1 - h0))[..., None]) - (h0 + (1 - h0) * e)) * (1.6 - e))
        z = np.clip((dark - 0.02) / 0.28, 0, 1); lit = (1 - z * z * (3 - 2 * z) * 0.92)[..., None]
    u, v = p[..., 0] / tile, -p[..., 1] / (tile * tall); img = light(lin(sample(c, u, v)), norm(sample(n, u, v)), sample(o, u, v), V, sun, 3.4, lit); return show(cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA))
def option(args, name, d): return (float(args.pop(args.index(name) + 1)), args.remove(name))[0] if name in args else d
if __name__ == '__main__' and '--slant' in sys.argv:
    import json; args = sys.argv[1:]; args.remove('--slant'); angle, far, own = option(args, '--angle', 62.0), option(args, '--far', 1.6), option(args, '--relief', None); base, out, ids = args[0], args[1], args[2:]; told = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'manifest.json')))['materials']; rows = []
    for id in ids:
        M = told[id]; maps = load(os.path.join(base, id)); level = float(np.quantile(maps[3], 0.75)); rel = M['relief'] if own is None else own; pair = [slant(maps, M['tile'], M['tall'], r, level, angle, far) for r in (0, rel)]; rows.append(np.hstack(pair))
        img = rows[-1]; print(f'{id}: relief {rel} cm on {M["tile"]} m, level {level:.2f}')
    cv2.imwrite(out, (np.vstack(rows)[..., ::-1] * 255).astype(np.uint8), [1, 88]); sys.exit()
if __name__ == '__main__':
    base, out, ids = sys.argv[1], sys.argv[2], sys.argv[3:]; rows = []; S = 360
    for id in ids:
        c, n, o, h = load(os.path.join(base, id)); V = np.array([0, 0, 1], np.float32); three = lambda a: np.tile(cv2.resize(a, (S // 3, S // 3), interpolation=cv2.INTER_AREA), (3, 3, 1)); N0 = c.shape[0]; w = S; near = lambda a: np.roll(a, (N0 // 2, N0 // 2), (0, 1))[N0 // 2 - w // 2:N0 // 2 + w // 2, N0 // 2 - w // 2:N0 // 2 + w // 2]      # (the close view is taken at the corner where four repeats meet)
        a = show(light(lin(three(c)), norm(three(n)), three(o), V)); b = show(light(lin(near(c)), near(n), near(o), V)); small = lambda q: cv2.resize(q, (S // 2, S // 2), interpolation=cv2.INTER_AREA); g = np.vstack([np.hstack([small(c), small(n * 0.5 + 0.5)]), np.hstack([small(np.dstack([h] * 3)), small(o)])]); row = np.hstack([a, b, ball(c, n, o, S), g]); row = (row * 255).astype(np.uint8)[..., ::-1].copy(); cv2.putText(row, id, (8, 22), 0, 0.65, (0, 0, 0), 4); cv2.putText(row, id, (8, 22), 0, 0.65, (90, 255, 255), 1); rows.append(row)
    cv2.imwrite(out, np.vstack(rows), [1, 88])
