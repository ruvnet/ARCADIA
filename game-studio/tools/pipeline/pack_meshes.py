#!/usr/bin/env python3
"""Write Arcadia mesh packs ("arcadia.mesh/1") from the game set's .glb files.

  python3 -I pack_meshes.py <manifest.json>

For each asset in the manifest: <id>.json beside the .glb, holding the geometry as whole numbers in plain JSON, and its textures as
JPEG files under tex/, named by a hash of their content (a texture shared by two models is stored once). The manifest gains a
"mesh" entry and current triangle and byte counts.

Why a second form: a web host that reviews what it serves can read text and pictures but not an opaque binary, and text compresses
well in transit. The numbers: positions on a 16-bit grid across each part's bounds and uvs on a 14-bit grid, both stored as steps
from the previous vertex; normals folded onto an octahedron (two numbers in -127..127); indices as steps from the previous index.
An asset may ask for a coarser grid ("grid": [metres, share of the picture], which stays here): fewer digits, and so a shorter file.
The .glb stays the form to keep and exchange. Every pack is decoded again here and compared with its source before it is written.
"""
import sys, os, json, struct, hashlib
import numpy as np

path = sys.argv[1]; root = os.path.dirname(os.path.dirname(os.path.abspath(path))); adir = os.path.dirname(os.path.abspath(path))
man = json.load(open(path)); os.makedirs(os.path.join(adir, "tex"), exist_ok=True)
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

def read_glb(p):
    b = open(p, "rb").read(); jl = struct.unpack_from("<I", b, 12)[0]; j = json.loads(b[20:20 + jl]); bin0 = 20 + jl + 8
    def view(i): v = j["bufferViews"][i]; o = bin0 + v.get("byteOffset", 0); return b[o:o + v["byteLength"]]
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; T = np.dtype(CT[a["componentType"]]); nc = NC[a["type"]]
        off = bin0 + v.get("byteOffset", 0) + a.get("byteOffset", 0); es = T.itemsize * nc; stride = v.get("byteStride") or es
        if stride == es: return np.frombuffer(b, T, a["count"] * nc, off).reshape(a["count"], nc)
        raw = np.frombuffer(b, np.uint8, (a["count"] - 1) * stride + es, off)
        idx = (np.arange(a["count"])[:, None] * stride + np.arange(es)[None, :]).reshape(-1)
        return np.frombuffer(raw[idx].tobytes(), T).reshape(a["count"], nc)
    return j, view, acc

def oct_encode(n):
    n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); s = np.abs(n).sum(1, keepdims=True); p = n[:, :2] / np.maximum(s, 1e-12)
    neg = n[:, 2] < 0; q = (1 - np.abs(p[:, ::-1])) * np.where(p >= 0, 1.0, -1.0); p = np.where(neg[:, None], q, p)
    return np.clip(np.rint(p * 127), -127, 127).astype(np.int64)

def oct_decode(e):
    x = e[:, 0] / 127.0; y = e[:, 1] / 127.0; z = 1 - np.abs(x) - np.abs(y); t = np.maximum(-z, 0)
    x = x + np.where(x >= 0, -t, t); y = y + np.where(y >= 0, -t, t); v = np.stack([x, y, z], 1)
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)

def grid(a, bits, least=0.0):
    lo = a.min(0); hi = a.max(0); step = np.where(hi > lo, np.maximum(least, (hi - lo) / (2 ** bits - 1)), 1.0); q = np.rint((a - lo) / step).astype(np.int64)
    return lo, step, q

def r(x): return float(f"{float(x):.10g}")      # ten significant digits: short in the file, far finer than the grid

total_json = total_tex = 0; worst = dict(pos=0.0, uv=0.0, nrm=0.0)
for aid, d in man["assets"].items():
    j, view, acc = read_glb(os.path.join(root, d["glb"])); files = []; coarse = d.pop("grid", None) or [0.0, 0.0]
    for im in j.get("images", []):
        data = view(im["bufferView"]); ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[im["mimeType"]]
        name = f"tex/{hashlib.sha1(data).hexdigest()[:14]}.{ext}"; fp = os.path.join(adir, name)
        if not os.path.exists(fp): open(fp, "wb").write(data)
        files.append(os.path.relpath(fp, root))
    tex = lambda t: None if t is None else j["textures"][t["index"]]["source"]
    mats = []
    for m in j.get("materials", [{}]):
        p = m.get("pbrMetallicRoughness", {})
        mm = dict(base=[r(v) for v in p.get("baseColorFactor", [1, 1, 1, 1])], rough=r(p.get("roughnessFactor", 1)), metal=r(p.get("metallicFactor", 1)), bump=r(m.get("normalTexture", {}).get("scale", 1)),
                  ao=1 if "occlusionTexture" in m else 0, blend=m.get("alphaMode") == "BLEND", albedo=tex(p.get("baseColorTexture")), orm=tex(p.get("metallicRoughnessTexture")), normal=tex(m.get("normalTexture")))
        if m.get("emissiveFactor"): mm["emissive"] = [r(v) for v in m["emissiveFactor"]]
        if m.get("emissiveTexture"): mm["lit"] = 1                  # (it glows in the colours of its own picture)
        if m.get("extras", {}).get("up"): mm["up"] = 1              # (green points up its normal picture, as glTF has it)
        mats.append(mm)
    parts = []; tris = 0; put = {n["mesh"]: n for n in j.get("nodes", []) if "mesh" in n and any(n.get("translation") or [])}      # (a part that turns by itself: a wheel, a propeller)
    for mi, me in enumerate(j["meshes"]):
        for pr in me["primitives"]:
            P = acc(pr["attributes"]["POSITION"]).astype(np.float64); N = acc(pr["attributes"]["NORMAL"]).astype(np.float64)
            U = acc(pr["attributes"]["TEXCOORD_0"]).astype(np.float64) if "TEXCOORD_0" in pr["attributes"] else None; I = acc(pr["indices"]).astype(np.int64).reshape(-1)
            lo, step, q = grid(P, 16, coarse[0]); e = oct_encode(N); part = dict(material=mats[pr.get("material", 0)], count=int(len(P)),
                pos=dict(min=[r(v) for v in lo], step=[r(v) for v in step], d=np.diff(q, axis=0, prepend=0).reshape(-1).tolist()), nrm=e.reshape(-1).tolist())
            # decode with the rounded header values, as the game will, and compare with the source
            lo_r = np.array(part["pos"]["min"]); st_r = np.array(part["pos"]["step"]); Pd = lo_r + np.cumsum(np.array(part["pos"]["d"]).reshape(-1, 3), 0) * st_r
            worst["pos"] = max(worst["pos"], float(np.abs(Pd - P).max())); assert np.abs(Pd - P).max() <= step.max() * 0.51 + 1e-7, (aid, np.abs(Pd - P).max(), step)
            Nn = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); ang = np.degrees(np.arccos(np.clip((oct_decode(e) * Nn).sum(1), -1, 1)))
            worst["nrm"] = max(worst["nrm"], float(ang.max())); assert ang.max() < 2.0, (aid, ang.max())
            if U is not None:
                ulo, ust, uq = grid(U, 14, coarse[1]); part["uv"] = dict(min=[r(v) for v in ulo], step=[r(v) for v in ust], d=np.diff(uq, axis=0, prepend=0).reshape(-1).tolist())
                Ud = np.array(part["uv"]["min"]) + np.cumsum(np.array(part["uv"]["d"]).reshape(-1, 2), 0) * np.array(part["uv"]["step"])
                worst["uv"] = max(worst["uv"], float(np.abs(Ud - U).max())); assert np.abs(Ud - U).max() <= ust.max() * 0.51 + 1e-7
            part["idx"] = np.diff(I, prepend=0).tolist(); assert (np.cumsum(part["idx"]) == I).all()
            if mi in put: part["name"] = put[mi]["name"]; part["at"] = [r(v) for v in put[mi]["translation"]]
            parts.append(part); tris += len(I) // 3
    out = os.path.join(adir, aid + ".json"); text = json.dumps(dict(format="arcadia.mesh/1", id=aid, images=files, parts=parts), separators=(",", ":"))
    open(out, "w").write(text)
    tb = sum(os.path.getsize(os.path.join(root, f)) for f in set(files))
    d["mesh"] = os.path.relpath(out, root); d["triangles"] = tris; d["bytes"] = len(text) + tb; d["bytes_glb"] = os.path.getsize(os.path.join(root, d["glb"]))
    total_json += len(text); total_tex += tb
    print(f"{aid:9s} {tris:7d} tris  json {len(text) / 1e6:6.2f} MB  textures {len(set(files))} files {tb / 1e6:5.2f} MB  (glb {d['bytes_glb'] / 1e6:5.2f} MB)")
man["mesh_format"] = "arcadia.mesh/1"
json.dump(man, open(path, "w"), separators=(",", ":"))
ntex = len(os.listdir(os.path.join(adir, "tex")))
print(f"packs {total_json / 1e6:.2f} MB of JSON; {ntex} texture files, {sum(os.path.getsize(os.path.join(adir, 'tex', f)) for f in os.listdir(os.path.join(adir, 'tex'))) / 1e6:.2f} MB")
print(f"largest errors against the source: position {worst['pos'] * 1000:.4f} mm, uv {worst['uv']:.6f}, normal {worst['nrm']:.2f} degrees")
