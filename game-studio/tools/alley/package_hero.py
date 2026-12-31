"""Put a hero where the page looks for it: assets/heroes/<id>/ with its GLB in both forms (render/set.js says why there are two)
and a hero.json that says what is in it; and tell the manifest.

    python package_hero.py <build folder> <repo> [id]

The build folder holds hero.glb (packed: pack_hero.mjs) and hero.json (what hero.py knew about it). If the repo has assets/hero.glb,
that file is the hero instead - an artist's, as ADR-001 asks - and the stand-in is left out: its hero.json is read from beside it
(assets/hero.json) when there is one, and otherwise the names docs/HERO.md gives are assumed.
"""
import sys, os, json, base64, shutil

B, REPO = sys.argv[1], sys.argv[2]; ID = sys.argv[3] if len(sys.argv) > 3 else "wanderer"
out = os.path.join(REPO, "assets", "heroes", ID); os.makedirs(out, exist_ok=True)
own = os.path.join(REPO, "assets", "hero.glb")
if os.path.exists(own):
    src = own; info = json.load(open(os.path.join(REPO, "assets", "hero.json"))) if os.path.exists(os.path.join(REPO, "assets", "hero.json")) else {
        "format": "arcadia.hero/1", "name": "Hero", "height": 1.8, "faces": "+z", "clips": {"idle": "Idle", "walk": "Walk"}, "stride": 1.3, "hips": "hips",
        "legs": [{"thigh": f"thigh_{s}", "shin": f"shin_{s}", "foot": f"foot_{s}"} for s in "LR"], "colliders": []}
    info["standin"] = False
else:
    src = os.path.join(B, "hero.glb"); info = json.load(open(os.path.join(B, "hero.json")))
shutil.copyfile(src, os.path.join(out, "hero.glb"))
open(os.path.join(out, "hero.glb.txt"), "w").write(base64.b64encode(open(src, "rb").read()).decode())
info["files"] = {"glb": "hero.glb", "text": "hero.glb.txt"}
json.dump(info, open(os.path.join(out, "hero.json"), "w"), indent=1)
mp = os.path.join(REPO, "assets", "manifest.json"); m = json.load(open(mp))
m.setdefault("heroes", {})[ID] = {"label": info.get("name", ID), "file": f"assets/heroes/{ID}/hero.json", "height": info.get("height", 1.8), "standin": bool(info.get("standin")), "pace": 1.4,
                                 "bytes": os.path.getsize(os.path.join(out, "hero.glb")), "thumb": f"assets/thumb/figure_{ID}.jpg"}
json.dump(m, open(mp, "w"), indent=1)
print(f"{out}: {'the stand-in' if info.get('standin') else 'assets/hero.glb'}; hero.glb {os.path.getsize(os.path.join(out, 'hero.glb')) / 1e3:.0f} KB, as text {os.path.getsize(os.path.join(out, 'hero.glb.txt')) / 1e3:.0f} KB")
