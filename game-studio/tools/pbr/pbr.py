"""From a picture of a surface to a material: the steps, each a function of its own.

    even     takes the slow light out of the picture (a lamp to one side, darker corners)
    join     makes it repeat: heals the border of a picture that nearly meets itself, or lays its ends over one another and cuts along
             the line where the two differ least
    lift     takes out what is only shade in cracks and corners, so that light is not painted into the colour
    height   how high each point lies, read from the picture at several scales
    lean     which way it leans (a normal map), from the height
    shut     how much of the sky each point can see (occlusion), from the height

engine/material/frompicture.js does the same steps in the page, with the same numbers in and (within a few parts in a hundred) the same
out: change one and change the other, then run tools/pbr/same.mjs. What only the library's recipes ask for (joints told by their colour,
courses that overlap, pebbles) is further down and has no twin.

Pictures are float32, height x width x 3, 0..1 as shown on a screen (not linear light). Lengths called "px" are pixels of a picture
512 wide and grow with the picture, so one recipe serves any size."""
import numpy as np
import cv2

cv2.setNumThreads(1)
LUMA = np.array([0.299, 0.587, 0.114], np.float32)


def luma(p): return p @ LUMA


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def blur(a, s, wrap=True):
    """A soft blur of deviation s pixels (a real number of them, not scaled): three passes of a running mean, or for the finest a few of
    1-2-1. wrap: the picture repeats; else its edges are mirrored."""
    if s < 0.35: return a
    edge = cv2.BORDER_WRAP if wrap else cv2.BORDER_REFLECT
    if s < 1.4: n, r, k = max(1, round(s * s / 0.5)), 1, None
    else: n, r, k = 3, max(1, int((np.sqrt(1 + 4 * s * s) - 1) / 2 + 0.5)), 1
    pad = n * r; H, W = a.shape[:2]; big = a
    if pad >= min(H, W): r = min(H, W) // (n + 1); pad = n * r
    big = cv2.copyMakeBorder(a, pad, pad, pad, pad, edge)
    for _ in range(n):
        if k is None: big = cv2.sepFilter2D(big, -1, np.array([0.25, 0.5, 0.25], np.float32), np.array([0.25, 0.5, 0.25], np.float32))
        else: big = cv2.blur(big, (2 * r + 1, 2 * r + 1))
    return big[pad:pad + H, pad:pad + W]


# ---------------------------------------------------------------------------------------------- the steps both forms take
def along(a, s):
    """A blur of deviation s pixels across only (each line by itself), on a picture that repeats."""
    r = max(1, int((np.sqrt(1 + 4 * s * s) - 1) / 2 + 0.5)); pad = 3 * r; big = cv2.copyMakeBorder(a, 0, 0, pad, pad, cv2.BORDER_WRAP)
    for _ in range(3): big = cv2.blur(big, (2 * r + 1, 1))
    return big[:, pad:pad + a.shape[1]]


def even(p, amount=0.8, at=0.2):
    """Slow changes of light and hue, wider than `at` of the picture, are divided out (amount 1: altogether)."""
    if amount <= 0: return p
    slow = np.maximum(blur(p, at * p.shape[1], wrap=False), 0.02); return np.clip(p * (slow.mean(axis=(0, 1)) / slow) ** amount, 0, 1).astype(np.float32)


def meets(p):
    """How far the left edge is from meeting the right one: the step across the border over the usual step between neighbours (1: it repeats already)."""
    d = np.abs(np.diff(p, axis=1)).mean(axis=(0, 2)); return float(np.abs(p[:, 0] - p[:, -1]).mean() / max(1e-4, np.median(d)))


def period(p, least=0.7):
    """The width at which a picture best repeats itself across, in pixels: where it, laid over itself, differs least for its size. (Looked for on
    a small copy, then settled on the picture itself.)"""
    H, W = p.shape[:2]; k = max(1, W // 256); g = cv2.resize(luma(p), (W // k, H // k), interpolation=cv2.INTER_AREA); g = g - blur(g, g.shape[1] * 0.06, wrap=False); w = g.shape[1]
    def cost(a, P): d = a[:, :a.shape[1] - P] - a[:, P:]; return float((d * d).mean())
    hi = int(w * 0.94); cs = [(cost(g, P) * (1 + 0.25 * (1 - P / w)), P) for P in range(int(w * least), hi + 1)]; best = min(cs)[1] * k
    if k == 1: return best
    G = luma(p); G = G - blur(G, W * 0.06, wrap=False); return min((cost(G, P), P) for P in range(best - k, min(W - W // 32, best + k) + 1))[1]


def path(e, ring=False):
    """The cheapest way down through a strip of costs, one step to the side at most from line to line. ring: it must end where it began."""
    H, W = e.shape
    def run(e, start=None):
        c = e.copy()
        if start is not None: c[0] = 1e9; c[0, start] = e[0, start]
        for y in range(1, H):
            q = c[y - 1]; m = q.copy(); m[1:] = np.minimum(m[1:], q[:-1]); m[:-1] = np.minimum(m[:-1], q[1:]); c[y] += m
        x = int(np.argmin(c[-1])) if start is None else max(0, start - 1) + int(np.argmin(c[-1][max(0, start - 1):start + 2])); out = np.zeros(H, np.int32); out[-1] = x
        for y in range(H - 2, -1, -1): a = max(0, x - 1); x = a + int(np.argmin(c[y][a:x + 2])); out[y] = x
        return out
    first = run(e); return first if not ring else run(e, int(first[0]))


def lay_over(p, P, ring):
    """The picture made P wide, its right end carried on under its left: the two are cut along the line where they differ least. The slow
    part of the colour goes over from one to the other across the whole overlap, the fine part within a few pixels of the cut."""
    H, W = p.shape[:2]; w = W - P; out = p[:, :P].copy(); A, B = p[:, P:], p[:, :w]
    d = A - B; e = (d * d).sum(2); e = blur(e.astype(np.float32), 1.0 * W / 512, wrap=False) + 1e-5; c = path(e.astype(np.float64), ring).astype(np.float32)[:, None]
    x = np.arange(w, dtype=np.float32)[None, :]; f = max(1.0, 3 * W / 512); narrow = smooth(-f, f, x - c); wide = smooth(0, 1, (x + 0.5) / w)
    s = 6 * W / 512; la, lb = blur(A, s, wrap=False), blur(B, s, wrap=False)
    out[:, :w] = la * (1 - wide)[..., None] + lb * wide[..., None] + (A - la) * (1 - narrow)[..., None] + (B - lb) * narrow[..., None]; return np.clip(out, 0, 1)


def heal(p, reach=0.06):
    """A picture that nearly meets itself: the slow part of the step across its border is shared out on either side."""
    W = p.shape[1]; w = max(4, int(reach * W)); n = max(1, W // 170); d = p[:, :n].mean(1) - p[:, -n:].mean(1); s = 10 * W / 512
    d = blur(d[:, None, :].repeat(3, 1), s, wrap=True)[:, 1]; f = (1 - np.arange(w, dtype=np.float32) / w) ** 2 * 0.5; out = p.copy()
    out[:, :w] -= d[:, None, :] * f[None, :, None]; out[:, W - w:] += d[:, None, :] * f[None, ::-1, None]; return np.clip(out, 0, 1)


def join(p, how='auto', least=0.7):
    """The picture made to repeat, across and then down. how: 'heal', 'cut', or 'auto' (heal what nearly meets, cut what does not)."""
    turn = lambda a: a.transpose(1, 0, 2)
    did = []
    for axis in (0, 1):
        q = p if axis == 0 else turn(p); r = meets(q); cut = how == 'cut' or (how == 'auto' and r > 2.2); did.append(('cut' if cut else 'heal', round(r, 2)))
        q = lay_over(q, period(q, least), ring=axis == 1) if cut else heal(q); p = np.ascontiguousarray(q if axis == 0 else turn(q))
    return p, did


def most(a, r, fn, round=False):
    """The largest (cv2.dilate) or smallest (cv2.erode) value within r pixels either way (a square; or a disc), on a picture that repeats."""
    if r < 1: return a
    H, W = a.shape; b = cv2.copyMakeBorder(a, r, r, r, r, cv2.BORDER_WRAP); return fn(b, cv2.getStructuringElement(cv2.MORPH_ELLIPSE if round else cv2.MORPH_RECT, (2 * r + 1, 2 * r + 1)))[r:r + H, r:r + W]


def lift(p, amount=0.5, px=3.0):
    """Dark lines and corners narrower than `px` are brought up towards what lies round them: that dark is shade, and the light in the
    game will make its own. Glints as narrow are brought down in the same way, half as far."""
    if amount <= 0: return p
    k = p.shape[1] / 512; r = max(1, int(px * k + 0.5)); L = np.maximum(luma(p), 0.004); up = blur(most(most(L, r, cv2.dilate), r, cv2.erode), 0.7 * k); down = blur(most(most(L, r, cv2.erode), r, cv2.dilate), 0.7 * k)
    g = (np.maximum(up, L) / L) ** amount * (np.minimum(down, L) / L) ** (amount * 0.5); return np.clip(p * np.minimum(g, 4)[..., None], 0, 1)


BANDS = (0.6, 1.5, 3.75, 9.4, 23.5, 59.0)      # where one scale ends and the next begins, in px


def bands(v, weights, level=0.0):
    """A sum of what the value v holds at five scales (grain, small, middling, broad, widest), each by its own weight. level: each scale is
    first brought to the same strength everywhere, so that dark places keep as much relief as light ones."""
    k = v.shape[1] / 512; out = np.zeros_like(v); prev = blur(v, BANDS[0] * k)
    for i, w in enumerate(weights):
        nxt = blur(v, BANDS[i + 1] * k); b = prev - nxt; prev = nxt
        if w == 0: continue
        if level > 0: s = np.sqrt(blur(b * b, BANDS[i + 1] * 2.5 * k)); b = b * ((b.std() + 1e-6) / (s + 0.35 * b.std() + 1e-6)) ** level
        out += w * b
    return out


def climb(v, px=20.0, wide=5.0):
    """Shade read as slope: where the light comes from the top of the picture, what faces it is bright, and that is a slope rising as one goes
    down. The slopes are evened across (over `wide` px: a crest runs that far at least), then summed down each column, forgetting slowly so that
    errors do not pile up."""
    H, W = v.shape; k = W / 512; s = along(v - blur(v, 40 * k), wide * k); keep = np.exp(-1 / (px * 4 * k)); h = np.zeros_like(v); run = np.zeros(W, np.float32)
    for y in range(2 * H):      # (twice round: by the second time the start is forgotten)
        run = run * keep + s[y % H]
        if y >= H: h[y - H] = run
    up = np.zeros_like(v); run = np.zeros(W, np.float32)
    for y in range(2 * H - 1, -1, -1):
        run = run * keep - s[y % H]
        if y < H: up[y] = run
    h = (h + up) * 0.5; return blur(h - blur(h, px * 3 * k), 1.0 * k)


def settle(h, low=0.004, high=0.996):
    """The height put on 0..1: its lowest and highest few parts in a thousand are the ends, met softly."""
    a, b = np.quantile(h[::2, ::2], [low, high]); m, r = (a + b) / 2, max(1e-6, (b - a) / 2); x = (h - m) / r; x = np.where(np.abs(x) < 0.7, x, np.sign(x) * (0.7 + 0.3 * np.tanh((np.abs(x) - 0.7) / 0.3))); return (x * 0.5 + 0.5).astype(np.float32)


def lean(h, relief, tile, tall=1.0):
    """The height (0..1, worth `relief` metres) on a tile that size, as leans: x to the right and y up the picture, z out of it."""
    H, W = h.shape; q = cv2.copyMakeBorder(h, 1, 1, 1, 1, cv2.BORDER_WRAP); f = q[:, 2:] - q[:, :-2]; g = q[2:] - q[:-2]
    dx = (f[:-2] * 0.25 + f[1:-1] * 0.5 + f[2:] * 0.25) * relief / (2 * tile / W); dy = (g[:, :-2] * 0.25 + g[:, 1:-1] * 0.5 + g[:, 2:] * 0.25) * relief / (2 * tile * tall / H)
    n = np.stack([-dx, dy, np.ones_like(h)], -1); return n / np.sqrt((n * n).sum(-1, keepdims=True))


def shut(h, relief, tile, strength=1.0):
    """How open each point is to the sky, 1 to 0: at four widths, how far it lies below the ground round it, against that width."""
    k = h.shape[1] / 512; px = tile / h.shape[1]; out = np.ones_like(h)
    for r in (1.6, 4.0, 10.0, 25.0): deep = np.maximum(0, blur(h, r * k) - h) * relief / (r * k * px); out *= 1 / (1 + strength * 1.6 * deep)
    return out


# ---------------------------------------------------------------------------------------------- what the library's recipes add by hand
def told(p, by, below, soft, local=0.0, px=0.0, grow=0.0):
    """A mask of what is told by its colour: where by . rgb falls below a value (local: measured against its own surroundings, that many px wide)."""
    k = p.shape[1] / 512; v = p @ np.asarray(by, np.float32); v = blur(v, px * k)
    if local: v = v - blur(v, local * k)
    m = 1 - smooth(below - soft, below + soft, v)
    if grow: r = max(1, int(abs(grow) * k + 0.5)); m = blur(most(m, r, cv2.dilate if grow > 0 else cv2.erode, True), 0.5 * k)
    return m


def far(m, px):
    """For every point outside the mask, how far off the mask is, up to px (0 at its edge, 1 from there on)."""
    k = m.shape[1] / 512; H, W = m.shape; w = int(px * k) + 2; q = cv2.copyMakeBorder((m < 0.5).astype(np.uint8), w, w, w, w, cv2.BORDER_WRAP)
    return np.minimum(cv2.distanceTransform(q, cv2.DIST_L2, 5)[w:w + H, w:w + W] / (px * k), 1).astype(np.float32)


def dome(d): return np.sqrt(np.maximum(0, 1 - (1 - d) ** 2))
