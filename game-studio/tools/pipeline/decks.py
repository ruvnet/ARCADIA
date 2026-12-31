#!/usr/bin/env python3
"""Give a model's shelves and table tops flat tops to set things on.

  python3 -I decks.py <manifest.json> <id> [<id> ...]

Convex decomposition wraps a shelf together with the beams and frame ends beside it, so the hull's top is a few centimetres above
the real deck and not level: a carton set on it floats and leans. A table top with a rounded outline has another fault: its hull
has twenty points in one plane, and the physics engine's own hull of those can come out dented. For each model named, this finds the decks in the mesh itself
(a height at which a good part of the model's footprint faces up: a shelf, a table top, a bench), takes away the hulls that were standing in for each deck, and puts an
exact slab there instead. Posts and braces are left as they were. The manifest gains `decks`: [{ y, x: [lo, hi], z: [lo, hi] }],
so that a world can stock a shelf at the right height. The hulls as they were are kept beside them (`hulls_before_decks`), and a
second run starts from those, so running it again changes nothing. Run it after refine_colliders.py and before pack_meshes.py.
"""
import sys, os, json
import numpy as np, trimesh

SHARE = 0.35          # of the footprint (the bounding rectangle seen from above) facing up at one height makes a deck
path = sys.argv[1]; adir = os.path.dirname(os.path.abspath(path)); man = json.load(open(path))

def hull_volume(pts):
    try: return float(trimesh.convex.convex_hull(np.asarray(pts, np.float64)).volume)
    except Exception: return 0.0

for aid in sys.argv[2:]:
    a = man["assets"][aid]; col = a["collider"]
    if col["type"] != "hulls": print(f"{aid}: not a model of hulls, left alone"); continue
    m = trimesh.util.concatenate(list(trimesh.load(os.path.join(adir, aid + ".glb"), force="scene").dump()))
    up = m.face_normals[:, 1] > 0.95; cy = m.triangles_center[:, 1]; area = m.area_faces
    foot = float((m.bounds[1][0] - m.bounds[0][0]) * (m.bounds[1][2] - m.bounds[0][2])); levels = {}
    for y, ar in zip(np.round(cy[up], 2), area[up]): levels[y] = levels.get(y, 0.0) + float(ar)
    decks = []
    for y0, ar in sorted(levels.items()):
        if ar < SHARE * foot or y0 < 0.05: continue
        pts = m.triangles[up & (np.abs(cy - y0) < 0.011)].reshape(-1, 3)
        decks.append(dict(y=round(float(pts[:, 1].max()), 4), x=[round(float(pts[:, 0].min()), 4), round(float(pts[:, 0].max()), 4)], z=[round(float(pts[:, 2].min()), 4), round(float(pts[:, 2].max()), 4)]))
    # two levels a few centimetres apart are one top with a rim or an inset: the higher is what things stand on
    merged = []
    for d in decks:
        if merged and d["y"] - merged[-1]["y"] < 0.05: m0 = merged[-1]; merged[-1] = dict(y=d["y"], x=[min(m0["x"][0], d["x"][0]), max(m0["x"][1], d["x"][1])], z=[min(m0["z"][0], d["z"][0]), max(m0["z"][1], d["z"][1])])
        else: merged.append(d)
    decks = merged
    if not decks: print(f"{aid}: no deck found"); continue
    col.setdefault("hulls_before_decks", col["hulls"])
    hulls = [np.asarray(h, np.float64).reshape(-1, 3) for h in col["hulls_before_decks"]]; keep = []; gone = 0
    for h in hulls:
        lo, hi = h.min(0), h.max(0); stands_in = False
        for d in decks:
            # a stand-in for the deck: slab-like (a tall piece that happens to span a deck, the body of a cabinet, stays), lying
            # within the deck as seen from above, with its top at the deck or the few centimetres above it that the wrapping added
            ox = max(0.0, min(hi[0], d["x"][1]) - max(lo[0], d["x"][0])); oz = max(0.0, min(hi[2], d["z"][1]) - max(lo[2], d["z"][0])); foot_h = max(1e-9, (hi[0] - lo[0]) * (hi[2] - lo[2]))
            big = ox * oz > 0.25 * (d["x"][1] - d["x"][0]) * (d["z"][1] - d["z"][0])
            if big and ox * oz > 0.8 * foot_h and (hi[1] - lo[1]) <= 0.45 and d["y"] - 0.02 <= hi[1] <= d["y"] + 0.12: stands_in = True
        if stands_in: gone += 1
        else: keep.append(h)
    for i, d in enumerate(decks):
        below = decks[i - 1]["y"] if i else 0.0; t = min(0.12, (d["y"] - below) * 0.5)        # a slab under the deck, never reaching the one below
        x0, x1 = d["x"]; z0, z1 = d["z"]; y1 = d["y"]; y0 = y1 - t
        keep.append(np.array([[x, y, z] for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]))
    col["hulls"] = [[round(float(v), 4) for v in h.reshape(-1)] for h in keep]
    col["volumes"] = [round(hull_volume(h), 6) for h in keep]
    a["decks"] = decks
    print(f"{aid}: {len(decks)} deck(s) at " + ", ".join(f"{d['y']:.3f} m" for d in decks) + f"; {gone} hull(s) replaced; {len(keep)} hulls now")
json.dump(man, open(path, "w"), separators=(",", ":"))
