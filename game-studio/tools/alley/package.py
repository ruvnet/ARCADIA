"""Puts a built set where the page finds it: assets/sets/<name>/, with set.json saying what is there.

  python package.py <build_dir> <repo_dir> [--name alley] [--label "Misty alley"]

Every file is written in two forms where the two differ (see engine/render/set.js):
  to keep and to serve from one's own site      alley.glb (Meshopt)   *.ktx2 (Basis)   sky.hdr
  for hosts that serve only web-page files      alley.glb.txt (the same bytes in base64)   *.jpg   sky.jpg (square-rooted)
The baked light is stored square-rooted over a stated range in 8 bits a channel: the dark end is where steps would show.
KTX2 files are made by ktx.py (it needs gltfpack); this script only lists the ones it finds.
"""
import sys, os, json, base64, shutil, argparse
import numpy as np
import cv2

ap = argparse.ArgumentParser(); ap.add_argument("build"); ap.add_argument("repo"); ap.add_argument("--name", default="alley"); ap.add_argument("--label", default="Misty alley")
a = ap.parse_args(); B = a.build; OUT = os.path.join(a.repo, "assets", "sets", a.name); os.makedirs(os.path.join(OUT, "tex"), exist_ok=True)
side = json.load(open(os.path.join(B, "side.json"))); bake = json.load(open(os.path.join(B, "bake.json"))) if os.path.exists(os.path.join(B, "bake.json")) else {}
size = lambda f: os.path.getsize(os.path.join(OUT, f)) if os.path.exists(os.path.join(OUT, f)) else 0
both = lambda stem, d="": {k: v for k, v in (("ktx2", d + stem + ".ktx2"), ("jpg", d + stem + ".jpg")) if os.path.exists(os.path.join(OUT, v))}


def jpg(path, img, quality=92, colour=True):
    """8-bit JPEG without chroma subsampling: these hold data as often as colour."""
    cv2.imwrite(path, img[..., ::-1] if colour else img, [cv2.IMWRITE_JPEG_QUALITY, quality, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])


def rooted(img, top, rng):
    """Square-rooted into 0..255 over [0, top], with half a step of noise so that slow gradients do not band."""
    v = np.sqrt(np.clip(img / top, 0, 1)) * 255 + rng.uniform(-0.5, 0.5, img.shape)
    return np.clip(np.rint(v), 0, 255).astype(np.uint8)


# ---- geometry
shutil.copyfile(os.path.join(B, "alley.glb"), os.path.join(OUT, "alley.glb"))
open(os.path.join(OUT, "alley.glb.txt"), "w").write(base64.b64encode(open(os.path.join(B, "alley.glb"), "rb").read()).decode())

# ---- the sky
shutil.copyfile(os.path.join(B, "sky.hdr"), os.path.join(OUT, "sky.hdr"))
sky = cv2.imread(os.path.join(B, "sky.hdr"), cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float32); sky_top = float(np.ceil(sky.max() * 10) / 10)
rng = np.random.default_rng(7); jpg(os.path.join(OUT, "sky.jpg"), rooted(sky, sky_top, rng), 94)

# ---- the baked light
lightmap = None
if os.path.exists(os.path.join(B, "lm_sky.npy")):
    L = np.load(os.path.join(B, "lm_sky.npy")).astype(np.float32); A = np.load(os.path.join(B, "lm_aux.npy")).astype(np.float32)
    lit = L.max(-1) > 0
    sky_range = float(np.round(max(0.25, np.percentile(L[lit], 99.8) * 1.15), 3)); aux_range = [float(np.round(max(1e-3, np.percentile(A[..., i][A[..., i] > 0], 99.7) * 1.2), 4)) if (A[..., i] > 0).any() else 1.0 for i in range(3)]
    sky8 = rooted(L, sky_range, rng); aux8 = np.stack([rooted(A[..., i], aux_range[i], rng) for i in range(3)], -1)
    cv2.imwrite(os.path.join(B, "lm_sky.png"), sky8[..., ::-1]); cv2.imwrite(os.path.join(B, "lm_aux.png"), aux8[..., ::-1])      # what ktx.py encodes
    jpg(os.path.join(OUT, "lm_sky.jpg"), sky8, 90); jpg(os.path.join(OUT, "lm_aux.jpg"), aux8, 88)
    # how bright the sky layer is where the whole sky can be seen: open ground, well away from walls (the strip at the bottom is the ground)
    strip = L[-bake["strip"]:]; lum = strip @ np.array([0.2126, 0.7152, 0.0722], np.float32); open_sky = float(np.round(np.percentile(lum[lum > 0], 97), 4))
    lightmap = {"sky": {**both("lm_sky"), "range": sky_range, "size": [L.shape[1], L.shape[0]]}, "aux": {**both("lm_aux"), "range": aux_range, "size": [A.shape[1], A.shape[0]]}, "open": open_sky, "strip": bake["strip"], "baked": bake.get("baked")}

# ---- texture sets: whatever textures.py left in <build>/tex as <set>_<albedo|normal|orm>.png
textures = {}
texdir = os.path.join(B, "tex")
if os.path.isdir(texdir):
    for f in sorted(os.listdir(texdir)):
        if not f.endswith(".png"): continue
        stem = f[:-4]; name, kind = stem.rsplit("_", 1)
        img = cv2.imread(os.path.join(texdir, f), cv2.IMREAD_COLOR); # (the text forms are what a phone downloads: colour can lose half its chroma and nobody sees; a normal map and the packed
        #  roughness cannot, because their channels are three different things, so those keep every sample and a higher quality)
        cv2.imwrite(os.path.join(OUT, "tex", stem + ".jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, {"albedo": 84, "normal": 88}.get(kind, 82), cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_420 if kind == "albedo" else cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
        textures.setdefault(name, {})[kind] = both(stem, "tex/")
    textures = {k: v for k, v in textures.items() if len(v) == 3}

b = side["bounds"]
info = {"format": "arcadia.set/1", "name": a.name, "label": a.label, "made_by": "tools/alley (alley.py, sky.py, bake.py, textures.py, pack.mjs, package.py)",
        "geometry": {"glb": "alley.glb", "text": "alley.glb.txt", "triangles": bake.get("triangles"), "vertices": bake.get("vertices")},
        "env": {"hdr": "sky.hdr", "jpg": "sky.jpg", "range": sky_top}, "lightmap": lightmap, "textures": textures,
        "light": side["light"], "lane": {"center": [0, 2, -13], "reach": 21}, "lamps": side["lamps"], "colliders": side["colliders"], "hero": side["hero"], "shots": side["shots"],
        "bounds": b, "ground": side["ground"], "grass": side["grass"], "puddles": side["puddles"], "canopy": side.get("canopy", []), "ivy": side.get("ivy", []), "steps": side.get("steps"), "heights": side.get("heights"),
        "ground_uv": bake.get("ground_uv"), "lightmap_size": bake.get("size")}
if os.path.exists(os.path.join(B, "probes.json")) and lightmap is not None:
    shutil.copyfile(os.path.join(B, "probes.json"), os.path.join(OUT, "probes.json")); info["probes"] = "probes.json"
if lightmap is None: del info["lightmap"]
json.dump(info, open(os.path.join(OUT, "set.json"), "w"), separators=(",", ":"))

# ---- tell the catalog
mpath = os.path.join(a.repo, "assets", "manifest.json"); man = json.load(open(mpath))
files = sorted(os.listdir(OUT)) + ["tex/" + f for f in sorted(os.listdir(os.path.join(OUT, "tex")))]
weigh = lambda keep: sum(size(f) for f in files if keep(f))
binary = weigh(lambda f: f.endswith((".glb", ".ktx2", ".hdr", ".json"))); text = weigh(lambda f: f.endswith((".txt", ".jpg", ".json")))
man.setdefault("sets", {})[a.name] = {"label": a.label, "file": f"assets/sets/{a.name}/set.json", "size": [round(b["max"][i] - b["min"][i], 2) for i in range(3)], "triangles": bake.get("triangles"), "bytes": {"binary": binary, "text": text},
                                    "colliders": side["colliders"], "bounds": b}          # (what a world played with no screen stands on: engine/sim.js)
json.dump(man, open(mpath, "w"), separators=(",", ":"))
print(f"{OUT}: {len(files)} files; to download {binary / 1e6:.2f} MB (binary forms) or {text / 1e6:.2f} MB (text forms); lightmap {'yes' if lightmap else 'no'}; texture sets {list(textures)}")
