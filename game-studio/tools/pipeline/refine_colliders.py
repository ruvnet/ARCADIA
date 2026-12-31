#!/usr/bin/env python3
"""Make the colliders in a game manifest sit and stack well.

  python3 -I refine_colliders.py <manifest.json>

- A single hull that fills its bounding box (cartons, cereal boxes, cubes) becomes an exact box: flat faces stack without rocking.
- Hull points near the base are snapped onto the rest plane (y = 0), and those near the top onto the top plane: a thinned hull
  otherwise leaves a crate standing on three corners, and whatever is set on it rocking.
- A ball is lifted so that it rests on the plane the model rests on.
The glb beside the manifest gives the true bounds. Idempotent.
"""
import sys, os, json, struct
import numpy as np, trimesh

path = sys.argv[1]; root = os.path.dirname(os.path.dirname(os.path.abspath(path)))
man = json.load(open(path))

def glb_bounds(p):
    b = open(p, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + jl])
    lo = np.full(3, 1e9); hi = -lo
    put = {n["mesh"]: np.array(n["translation"], float) for n in j.get("nodes", []) if "mesh" in n and n.get("translation")}      # (parts that turn by themselves are kept about their own middle)
    for mi, me in enumerate(j["meshes"]):
        for pr in me["primitives"]:
            a = j["accessors"][pr["attributes"]["POSITION"]]; at = put.get(mi, 0.0); lo = np.minimum(lo, np.array(a["min"]) + at); hi = np.maximum(hi, np.array(a["max"]) + at)
    return lo, hi

for k, d in man["assets"].items():
    c = d["collider"]; lo, hi = glb_bounds(os.path.join(root, d["glb"])); size = hi - lo; note = ""
    if c["type"] == "hulls":
        hulls = [np.array(h, np.float64).reshape(-1, 3) for h in c["hulls"]]
        if len(hulls) == 1:
            fill = trimesh.convex.convex_hull(hulls[0]).volume / float(np.prod(size))
            if fill >= 0.86:
                d["collider"] = dict(type="box", half=[round(float(v) / 2, 4) for v in size], center=[round(float(v), 4) for v in (lo + hi) / 2])
                print(f"{k:9s} box (hull filled {fill:.0%} of its bounds)"); continue
            note = f" (fills {fill:.0%})"
        t = min(0.016, 0.035 * size[1]); snapped = 0
        for h in hulls:
            low = h[:, 1] < lo[1] + t; snapped += int(np.sum(low & (np.abs(h[:, 1] - lo[1]) > 1e-5))); h[low, 1] = lo[1]
            high = h[:, 1] > hi[1] - t; snapped += int(np.sum(high & (np.abs(h[:, 1] - hi[1]) > 1e-5))); h[high, 1] = hi[1]      # and the top, so that what is set on it sits level
        c["hulls"] = [[round(float(x), 4) for x in h.reshape(-1)] for h in hulls]
        print(f"{k:9s} {len(hulls)} hull(s){note}: {snapped} base and top points snapped flat (within {t * 1000:.1f} mm)")
    elif c["type"] == "ball":
        c["center"][1] = round(float(lo[1] + c["radius"]), 4); print(f"{k:9s} ball lifted to rest on the plane")
    elif c["type"] == "cylinder":
        ax = "xyz".index(c["axis"]); ext = c["halfHeight"] if ax == 1 else c["radius"]; low = c["center"][1] - ext
        if abs(low - lo[1]) > 5e-4: c["center"][1] = round(float(lo[1] + ext), 4); print(f"{k:9s} cylinder moved {1000 * (lo[1] - low):+.1f} mm to rest on the plane")
        else: print(f"{k:9s} cylinder ok")
    else: print(f"{k:9s} {c['type']} kept")
json.dump(man, open(path, "w"), separators=(",", ":"))
print("wrote", path, os.path.getsize(path), "bytes")
