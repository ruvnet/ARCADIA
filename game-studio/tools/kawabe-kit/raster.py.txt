# raster.py: a small z-buffer in numpy. raster() says, for every pixel, which triangle is seen there and where on it; the rest is built on that:
# a shaded picture of a mesh from any side (to look at shapes and to give a painter something to paint over), and the same thing done in the texture's own plane (to carry paint from a picture onto the body).
import numpy as np
def raster(XY, Z, F, W, H, cull=True):
    """XY: points in pixels (n,2); Z: depth, larger is nearer; F: triangles. Returns tri (H,W) int32 (-1: none), bary (H,W,3), depth (H,W)."""
    tri = np.full((H, W), -1, np.int32); bary = np.zeros((H, W, 3), np.float32); zb = np.full((H, W), -1e30, np.float32)
    a, b, c = XY[F[:, 0]], XY[F[:, 1]], XY[F[:, 2]]; area = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    lo = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); hi = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
    ok = (np.abs(area) > 1e-9) & (hi[:, 0] >= 0) & (hi[:, 1] >= 0) & (lo[:, 0] < W) & (lo[:, 1] < H)
    if cull: ok &= area < 0                                        # (y runs down the picture, so a triangle that faces us is clockwise here)
    for t in np.where(ok)[0]:
        x0, y0 = max(lo[t, 0], 0), max(lo[t, 1], 0); x1, y1 = min(hi[t, 0], W - 1), min(hi[t, 1], H - 1)
        if x1 < x0 or y1 < y0: continue
        xs = np.arange(x0, x1 + 1) + .5; ys = np.arange(y0, y1 + 1) + .5; px, py = np.meshgrid(xs, ys); A, Bq, C = a[t], b[t], c[t]
        w0 = ((Bq[0] - px) * (C[1] - py) - (C[0] - px) * (Bq[1] - py)) / area[t]; w1 = ((C[0] - px) * (A[1] - py) - (A[0] - px) * (C[1] - py)) / area[t]; w2 = 1 - w0 - w1
        z = w0 * Z[F[t, 0]] + w1 * Z[F[t, 1]] + w2 * Z[F[t, 2]]; sub = zb[y0:y1 + 1, x0:x1 + 1]; m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6) & (z > sub)
        if not m.any(): continue
        sub[m] = z[m]; tri[y0:y1 + 1, x0:x1 + 1][m] = t; bb = bary[y0:y1 + 1, x0:x1 + 1]; bb[m, 0] = w0[m]; bb[m, 1] = w1[m]; bb[m, 2] = w2[m]
    return tri, bary, zb
class View:                                                        # an orthographic camera: turned by yaw about the body's upright, then pitch; box = (centre, half height in metres)
    def __init__(s, yaw, pitch, centre, half, W, H):
        cy, sy, cp, sp = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch); s.R = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]]); s.c = np.asarray(centre, float); s.k = H / 2 / half; s.W = W; s.H = H
    def to(s, V):
        P = (V - s.c) @ s.R.T; return np.stack([P[:, 0] * s.k + s.W / 2, s.H / 2 - P[:, 1] * s.k], 1), P[:, 2]
    def dirs(s, N): return N @ s.R.T
def interp(tri, bary, F, A):                                       # a per-point quantity, at every pixel
    t = np.maximum(tri, 0); return (A[F[t]] * bary[..., None]).sum(2)
def clay(V, N, F, view, col=(0.72, 0.70, 0.68), ss=2, bg=(0.5, 0.5, 0.5), tint=None):
    """A soft grey picture of the mesh, lit from in front and a little above, with no hard shadow."""
    W, H = view.W * ss, view.H * ss; v2 = View.__new__(View); v2.__dict__.update(view.__dict__); v2.W, v2.H, v2.k = W, H, view.k * ss; XY, Z = v2.to(V); tri, bary, zb = raster(XY, Z, F, W, H)
    n = interp(tri, bary, F, v2.dirs(N)); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); base = np.broadcast_to(np.array(col), (H, W, 3)) if tint is None else interp(tri, bary, F, tint)
    key = np.clip(n @ np.array([0.25, 0.45, 0.86]), 0, 1); fill = np.clip(n @ np.array([-0.5, 0.1, 0.86]), 0, 1); sky = n[..., 1] * .5 + .5; face = np.clip(n[..., 2], 0, 1)
    sh = 0.34 + 0.40 * key + 0.16 * fill + 0.12 * sky; sh *= 0.80 + 0.20 * face ** .5; img = base * sh[..., None]; img = np.where((tri >= 0)[..., None], img, np.array(bg))
    img = img.reshape(view.H, ss, view.W, ss, 3).mean((1, 3)); mask = (tri >= 0).reshape(view.H, ss, view.W, ss).mean((1, 3)); return img, mask
def sample(img, x, y):                                             # the picture's colour at (x, y) in pixels, between its four neighbours
    H, W = img.shape[:2]; x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy
def painted(V, N, F, UVc, tex, view, ss=2, bg=(0.42, 0.44, 0.47), light=1.0, parts=None):
    """The mesh with its paint on (UVc: uv of each corner, (triangles, 3, 2); tex: float picture, v down), softly lit. parts: more meshes as (V, N, F, UVc, tex)."""
    W, H = view.W * ss, view.H * ss; v2 = View.__new__(View); v2.__dict__.update(view.__dict__); v2.W, v2.H, v2.k = W, H, view.k * ss; img = np.tile(np.array(bg, float), (H, W, 1)); zall = np.full((H, W), -1e30, np.float32)
    for (V_, N_, F_, U_, T_) in [(V, N, F, UVc, tex)] + list(parts or []):
        XY, Z = v2.to(V_); tri, bary, zb = raster(XY, Z, F_, W, H); t = np.maximum(tri, 0); uv = (U_[t] * bary[..., None]).sum(2); col = sample(T_, uv[..., 0] * T_.shape[1] - .5, uv[..., 1] * T_.shape[0] - .5)[..., :3]
        n = interp(tri, bary, F_, v2.dirs(N_)); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); key = np.clip((n @ np.array([0.30, 0.45, 0.84]) + .25) / 1.25, 0, 1); sky = n[..., 1] * .5 + .5; sh = (0.42 + 0.55 * key + 0.10 * sky) * light
        m = (tri >= 0) & (zb > zall); img[m] = (col * sh[..., None])[m]; zall[m] = zb[m]
    return np.clip(img.reshape(view.H, ss, view.W, ss, 3).mean((1, 3)), 0, 1)
def spread(img, mask, rounds=12):                                  # paint flows out over the texels that have none (pull and push), so that no seam shows a border
    H, W = img.shape[:2]; lv = [(img * mask[..., None], mask.astype(float))]
    while min(lv[-1][0].shape[:2]) > 2:
        c, w = lv[-1]; h2, w2 = c.shape[0] // 2, c.shape[1] // 2; c2 = c[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2, -1).sum((1, 3)); ww = w[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2).sum((1, 3)); lv.append((c2, ww))
    import cv2
    c, w = lv[-1]; cur = c / np.maximum(w, 1e-9)[..., None]
    for c, w in lv[-2::-1]:
        up = cv2.resize(cur, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR); own = c / np.maximum(w, 1e-9)[..., None]; a = np.clip(w, 0, 1)[..., None]; cur = own * a + up * (1 - a)
    return cur
