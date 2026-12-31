"""Puts the built flat where the page finds it: assets/sets/<name>/, with set.json saying what is there (as tools/alley/package.py
does for the alley; this one reads the place's name, materials and light from side.json).

  python package.py <build_dir> <repo_dir> [--label "The flat"]

Every file is written in two forms where the two differ (see engine/render/set.js):
  to keep and to serve from one's own site      <name>.glb (Meshopt)   *.ktx2 (Basis)   sky.hdr
  for hosts that serve only web-page files      <name>.glb.txt (the same bytes in base64)   *.jpg   sky.jpg (square-rooted)
"""
import sys, os, json, base64, shutil, argparse
import numpy as np
os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
import cv2

ap = argparse.ArgumentParser(); ap.add_argument("build"); ap.add_argument("repo"); ap.add_argument("--label", default="The flat")
a = ap.parse_args(); B = a.build
side = json.load(open(os.path.join(B, "side.json"))); bake = json.load(open(os.path.join(B, "bake.json"))) if os.path.exists(os.path.join(B, "bake.json")) else {}
NAME = side["name"]; OUT = os.path.join(a.repo, "assets", "sets", NAME); os.makedirs(os.path.join(OUT, "tex"), exist_ok=True)
size = lambda f: os.path.getsize(os.path.join(OUT, f)) if os.path.exists(os.path.join(OUT, f)) else 0
both = lambda stem, d="": {k: v for k, v in (("ktx2", d + stem + ".ktx2"), ("jpg", d + stem + ".jpg")) if os.path.exists(os.path.join(OUT, v))}


def jpg(path, img, quality=92, colour=True):
    cv2.imwrite(path, img[..., ::-1] if colour else img, [cv2.IMWRITE_JPEG_QUALITY, quality, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])


def rooted(img, top, rng):
    """Square-rooted into 0..255 over [0, top], with half a step of noise so that slow gradients do not band."""
    return np.clip(np.rint(np.sqrt(np.clip(img / top, 0, 1)) * 255 + rng.uniform(-0.5, 0.5, img.shape)), 0, 255).astype(np.uint8)


shutil.copyfile(os.path.join(B, NAME + ".glb"), os.path.join(OUT, NAME + ".glb"))
open(os.path.join(OUT, NAME + ".glb.txt"), "w").write(base64.b64encode(open(os.path.join(B, NAME + ".glb"), "rb").read()).decode())
shutil.copyfile(os.path.join(B, "sky.hdr"), os.path.join(OUT, "sky.hdr"))
sky = cv2.imread(os.path.join(B, "sky.hdr"), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32); sky_top = float(np.ceil(sky.max() * 10) / 10)
rng = np.random.default_rng(7); jpg(os.path.join(OUT, "sky.jpg"), rooted(sky, sky_top, rng), 94)

lightmap = None
if os.path.exists(os.path.join(B, "lm_sky.npy")):
    L = np.load(os.path.join(B, "lm_sky.npy")).astype(np.float32); A = np.load(os.path.join(B, "lm_aux.npy")).astype(np.float32); lit = L.max(-1) > 0
    sky_range = float(np.round(max(0.25, np.percentile(L[lit], 99.8) * 1.15), 3)); aux_range = [float(np.round(max(1e-3, np.percentile(A[..., i][A[..., i] > 0], 99.7) * 1.2), 4)) if (A[..., i] > 0).any() else 1.0 for i in range(3)]
    sky8 = rooted(L, sky_range, rng); aux8 = np.stack([rooted(A[..., i], aux_range[i], rng) for i in range(3)], -1)
    cv2.imwrite(os.path.join(B, "lm_sky.png"), sky8[..., ::-1]); cv2.imwrite(os.path.join(B, "lm_aux.png"), aux8[..., ::-1])
    # (small pieces keep their light in blocks of two texels by two with a texel between: a JPEG's eight-by-eight squares must not smear one into the next, so the quality is high)
    jpg(os.path.join(OUT, "lm_sky.jpg"), sky8, 95); jpg(os.path.join(OUT, "lm_aux.jpg"), aux8, 93)
    lightmap = {"sky": {**both("lm_sky"), "range": sky_range, "size": [L.shape[1], L.shape[0]]}, "aux": {**both("lm_aux"), "range": aux_range, "size": [A.shape[1], A.shape[0]]}, "open": round(float(bake.get("open", 0.6)), 4), "strip": 0, "baked": bake.get("baked"), "by": bake.get("by")}

textures = {}; texdir = os.path.join(B, "tex")
if os.path.isdir(texdir):
    for f in sorted(os.listdir(texdir)):
        if not f.endswith(".png"): continue
        stem = f[:-4]; name, kind = stem.rsplit("_", 1); img = cv2.imread(os.path.join(texdir, f), cv2.IMREAD_COLOR)
        cv2.imwrite(os.path.join(OUT, "tex", stem + ".jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, {"albedo": 84, "normal": 88}.get(kind, 82), cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_420 if kind == "albedo" else cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
        textures.setdefault(name, {})[kind] = both(stem, "tex/")
    textures = {k: v for k, v in textures.items() if len(v) == 3}

b = side["bounds"]
info = {"format": "arcadia.set/1", "name": NAME, "label": a.label, "made_by": "tools/flat (flat.py, sky.py, textures.py, unwrap.py, light.py with tools/trace, pack.mjs, package.py)",
        "geometry": {"glb": NAME + ".glb", "text": NAME + ".glb.txt", "triangles": bake.get("triangles"), "vertices": bake.get("vertices")},
        "env": {"hdr": "sky.hdr", "jpg": "sky.jpg", "range": sky_top}, "lightmap": lightmap, "textures": textures, "materials": side["materials"], "silent": side.get("see_through", []),
        "light": side["light"], "lane": {"center": side["center"], "reach": side["reach"]}, "lamps": side["lamps"], "colliders": side["colliders"], "hero": side["hero"], "shots": side.get("shots", {}),
        "bounds": b, "plants": side.get("leaves", []), "labels": side.get("labels", {}), "rooms": side.get("rooms", {}), "lightmap_size": bake.get("size")}
if os.path.exists(os.path.join(B, "probes.json")) and lightmap is not None:
    shutil.copyfile(os.path.join(B, "probes.json"), os.path.join(OUT, "probes.json")); info["probes"] = "probes.json"
if lightmap is None: del info["lightmap"]
json.dump(info, open(os.path.join(OUT, "set.json"), "w"), separators=(",", ":"))

mpath = os.path.join(a.repo, "assets", "manifest.json"); man = json.load(open(mpath))
files = sorted(f for f in os.listdir(OUT) if os.path.isfile(os.path.join(OUT, f))) + ["tex/" + f for f in sorted(os.listdir(os.path.join(OUT, "tex")))]
weigh = lambda keep: sum(size(f) for f in files if keep(f))
binary = weigh(lambda f: f.endswith((".glb", ".ktx2", ".hdr", ".json"))); text = weigh(lambda f: f.endswith((".txt", ".jpg", ".json")))
man.setdefault("sets", {})[NAME] = {"label": a.label, "file": f"assets/sets/{NAME}/set.json", "size": [round(b["max"][i] - b["min"][i], 2) for i in range(3)], "triangles": bake.get("triangles"), "bytes": {"binary": binary, "text": text},
                                  "colliders": side["colliders"], "bounds": b}
json.dump(man, open(mpath, "w"), separators=(",", ":"))
print(f"{OUT}: {len(files)} files; to download {binary / 1e6:.2f} MB (binary forms) or {text / 1e6:.2f} MB (text forms); lightmap {'yes' if lightmap else 'no'}; texture sets {list(textures)}")
