# eyepaint.py: an eye, painted by rule (the same rule js/kit.js follows in the game): the white, its veins and the shade the lids lay on it; the iris with its fibres, its ring and its pupil; a small catch of light.
import numpy as np, cv2
def eye(n=256, iris=(.30, .17, .09), wide=1.10, rad=.0162, r_iris=.0052, seed=3):
    yy, xx = np.mgrid[0:n, 0:n]; u = (xx + .5) / n - .5; v = (yy + .5) / n - .5; r = np.hypot(u, v) * 2; ang = np.arctan2(v, u); ri = np.arcsin(r_iris / rad) / wide; q = r / ri; rng = np.random.default_rng(seed)
    white = np.array([.93, .91, .88])[None, None] * (1 - .30 * np.clip((r - .25) / .75, 0, 1) ** 1.5)[..., None]; white = white * (1 - np.array([0, .05, .06])[None, None] * np.clip((r - .3) / .5, 0, 1)[..., None])
    for k in range(26):                                             # a few fine veins, from the corners inwards
        a = rng.uniform(0, 2 * np.pi); a0 = a; pts = []
        for s in np.linspace(1.0, rng.uniform(.38, .62), 24): a += rng.normal(0, .05); pts.append([(.5 + .5 * s * np.cos(a)) * n, (.5 + .5 * s * np.sin(a)) * n])
        layer = np.zeros((n, n), np.float32); cv2.polylines(layer, [np.array(pts, np.int32)], False, 1.0, 1, cv2.LINE_AA); layer = cv2.GaussianBlur(layer, (0, 0), .7); white = white * (1 - layer[..., None] * np.array([.05, .22, .20]) * rng.uniform(.4, 1))
    fib = np.zeros((n, n), np.float32)
    for k, amp in ((23, .5), (57, .3), (131, .2)): ph = rng.uniform(0, 6.28, 4); fib += amp * np.sin(ang * k + ph[0] + 2.0 * np.sin(q * 5 + ph[1])) * (.6 + .4 * np.sin(ang * 3 + ph[2]))
    c = np.array(iris, np.float32); inner = np.clip(1 - np.abs(q - .42) / .16, 0, 1); col = c[None, None] * (0.80 + .34 * fib[..., None] * .5 + .5 * inner[..., None] * np.array([1.0, .85, .5])) * (1 - .55 * np.clip((q - .72) / .28, 0, 1) ** 2)[..., None]
    pupil = q < .36; col = np.where(pupil[..., None], .015, col); edge = np.clip((q - .93) / .12, 0, 1)[..., None]; img = np.where((q < 1.05)[..., None], col * (1 - edge) + white * edge * .55 + col * edge * .0, white); soft = np.clip((1.05 - q) / .05, 0, 1)[..., None] * (q >= .93)[..., None]
    hl = np.exp(-(((u + .028) / .012) ** 2 + ((v + .034) / .010) ** 2)); img = img + hl[..., None] * .5; a = np.where(q < 1.0, .16, .30)       # (alpha: how smooth; the game's shader reads it as roughness)
    return np.clip(np.dstack([img, a[..., None] if a.ndim == 2 else a]), 0, 1).astype(np.float32)
