"""The second UV set of a built place: where each point of it keeps its stored light.

Big pieces (walls, floors, tables) are cut into charts and packed into one square by xatlas. A small piece (a book, a cup, a
chair's leg) would cost more in the gaps round its charts than in the charts themselves, and nobody could see the difference, so
it is given a handful of texels instead: one little block for each way its faces look, if it is made of flat faces, or one block
for the whole of it, if it is round. What stands outside the place itself (the town round the flat) is given a small share.

  from unwrap import load, unwrap
  side, A = load(build_dir);  M, stats, charts = unwrap(build_dir, side, A, size)

M: per material the arrays of A with 'uv1' added (0..1 each way; which way up is for whoever uses it to say, and to keep to).
charts: which chart each texel belongs to (0: none), in the same sense.
"""
import os, json, hashlib
import numpy as np

KEYS = ("position", "normal", "uv", "color", "tint", "albedo", "piece", "index")
WEIGHT = {"boards": 1.5, "lino": 1.5, "hex": 1.5, "plaster": 1.2, "wallpaper": 1.2, "glass": 0.3, "window_lit": 0.3, "shade_lit": 0.4}
SMALL = 0.16          # square metres of surface: a piece with less is small
CELL = 3              # a block is 2 by 2 texels and the gap after it


def load(B):
    side = json.load(open(os.path.join(B, "side.json"))); raw = np.load(os.path.join(B, side["name"] + ".npz")); mats = sorted({k.split("/")[0] for k in raw.files})
    A = {m: {k: raw[f"{m}/{k}"] for k in KEYS} for m in mats}
    for m in mats: A[m]["index"] = A[m]["index"].reshape(-1)
    return side, A


def unwrap(B, side, A, W, log=print, far_share=0.07):
    import xatlas
    mats = sorted(A); gutter = max(2, W // 1024 + 1)
    key = hashlib.sha1(b"".join(A[m][k].tobytes() for m in mats for k in ("position", "index")) + f"{W}/{far_share}/{SMALL}/{gutter}/7".encode()).hexdigest()[:16]
    cache = os.path.join(B, f"uv2_{key}.npz")
    if os.path.exists(cache):
        c = np.load(cache); log("second UV set: from cache")
        return {m: {k: c[f"{m}/{k}"] for k in KEYS + ("uv1",)} for m in mats}, json.loads(str(c["__stats"])), c["__charts"]
    # ---- which pieces are small, and whether each is faceted (at most six ways its corners' normals point) or round
    n_piece = 1 + max(int(A[m]["piece"].max()) for m in mats); area = np.zeros(n_piece); owner = {}
    for m in mats:
        P, T, K = A[m]["position"], A[m]["index"].reshape(-1, 3), A[m]["piece"]
        np.add.at(area, K[T[:, 0]], 0.5 * np.linalg.norm(np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), axis=1))
    small = area < SMALL; small[area <= 0] = False
    lo, hi = np.array(side["near"]["min"]), np.array(side["near"]["max"])
    # ---- the big pieces: charts
    atlas = xatlas.Atlas(); jobs = []
    for m in mats:
        P, T, K = A[m]["position"], A[m]["index"].reshape(-1, 3), A[m]["piece"]; big = ~small[K[T[:, 0]]]; c = P[T].mean(1); far = ((c < lo) | (c > hi)).any(1)
        for cls, sel in (("near", big & ~far), ("far", big & far)):
            if not sel.any(): continue
            tri = T[sel]; used, inv = np.unique(tri, return_inverse=True); w = WEIGHT.get(m, 1.0) * (far_share if cls == "far" else 1.0)
            atlas.add_mesh((P[used] * w).astype(np.float32), inv.reshape(-1, 3).astype(np.uint32), A[m]["normal"][used].astype(np.float32)); jobs.append((m, used, np.nonzero(sel)[0]))
    # ---- the small ones: blocks, in rows along the foot of the picture. A piece of flat faces has a block for each way its faces
    # look (of the six ways along the axes); a round piece, or one far off, has one block for the whole of it.
    blocks = {}                                                       # piece -> { which way (0..5, or -1 for all): its place among the piece's blocks }
    for m in mats:
        P, N, K = A[m]["position"], A[m]["normal"], A[m]["piece"]
        for k in np.unique(K[small[K]]):
            sel = K == k; n = N[sel]; c = P[sel].mean(0); far = bool(((c < lo) | (c > hi)).any()); distinct = len(np.unique(np.round(n, 2), axis=0))
            if far or distinct > 8: blocks[int(k)] = {-1: 0}
            else:
                axis = np.argmax(np.abs(n), 1); face = axis * 2 + (n[np.arange(len(n)), axis] < 0); blocks[int(k)] = {int(f): i for i, f in enumerate(np.unique(face))}
    per_row = W // CELL; total = sum(len(b) for b in blocks.values()); rows = -(-total // per_row); reserve = rows * CELL + gutter
    co = xatlas.ChartOptions(); po = xatlas.PackOptions(); po.padding = gutter; po.bilinear = True; po.resolution = W; po.bruteForce = False; po.rotate_charts = True; po.create_image = True
    log(f"second UV set: {int((~small).sum())} big pieces cut into charts, {len(blocks)} small ones given {total} blocks ({reserve} rows of {W})...")
    atlas.generate(co, po)
    for _ in range(60):                                               # the estimate runs over: pack again a little smaller until it fits above the blocks
        if atlas.width <= W and atlas.height <= W - reserve: break
        po.texels_per_unit = atlas.texels_per_unit * min(W / atlas.width, (W - reserve) / atlas.height) ** 1.6 * 0.99; po.resolution = 0
        atlas.generate(co, po)
    aw, ah = atlas.width, atlas.height; assert aw <= W and ah <= W - reserve, (aw, ah, reserve)
    stats = {"charts": int(atlas.chart_count), "atlas": [int(aw), int(ah)], "texels_per_metre": round(float(atlas.texels_per_unit), 2), "used": round(float(atlas.utilization), 3), "gutter": gutter,
             "small_pieces": len(blocks), "blocks": int(total), "block_rows": int(reserve)}
    log(f"  {stats}")
    out = {m: {k: [] for k in KEYS + ("uv1",)} | {"n": 0} for m in mats}
    for i, (m, used, _) in enumerate(jobs):
        vmap, idx, uv = atlas[i]; src = used[vmap]; o = out[m]
        for k in ("position", "normal", "uv", "color", "tint", "albedo", "piece"): o[k].append(A[m][k][src])
        o["uv1"].append(np.stack([uv[:, 0] * aw / W, uv[:, 1] * ah / W], 1)); o["index"].append(idx.reshape(-1).astype(np.int64) + o["n"]); o["n"] += len(src)
    # each small piece's blocks: where they are, and which of them each corner looks up (by the way its normal points most)
    first = {}; at = 0
    for k in sorted(blocks): first[k] = at; at += len(blocks[k])
    y0 = W - rows * CELL
    for m in mats:
        P, N, T, K = A[m]["position"], A[m]["normal"], A[m]["index"].reshape(-1, 3), A[m]["piece"]; sel = small[K[T[:, 0]]]
        if not sel.any(): continue
        tri = T[sel]; used, inv = np.unique(tri, return_inverse=True); k = K[used]; n = N[used]
        axis = np.argmax(np.abs(n), 1); face = axis * 2 + (n[np.arange(len(n)), axis] < 0)                # +x -x +y -y +z -z
        b = np.array([first[int(v)] + blocks[int(v)].get(int(f), blocks[int(v)].get(-1, 0)) for v, f in zip(k, face)])
        uv1 = np.stack([((b % per_row) * CELL + 1.0) / W, (y0 + (b // per_row) * CELL + 1.0) / W], 1)      # the middle of the block: the corner its four texels share
        o = out[m]
        for kk in ("position", "normal", "uv", "color", "tint", "albedo", "piece"): o[kk].append(A[m][kk][used])
        o["uv1"].append(uv1); o["index"].append(inv.reshape(-1).astype(np.int64) + o["n"]); o["n"] += len(used)
    res = {m: {k: np.concatenate(out[m][k]) for k in KEYS + ("uv1",)} for m in mats}
    img = np.asarray(atlas.chart_image).astype(np.uint32); code = (img[..., 0] << 16) | (img[..., 1] << 8) | img[..., 2]; ids = np.zeros((W, W), np.uint32)
    ids[:min(ah, code.shape[0]), :min(aw, code.shape[1])] = code[:min(ah, code.shape[0]), :min(aw, code.shape[1])]
    np.savez(cache, __stats=json.dumps(stats), __charts=ids, **{f"{m}/{k}": v for m, d in res.items() for k, v in d.items()})
    return res, stats, ids
