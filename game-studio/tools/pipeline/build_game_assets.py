#!/usr/bin/env python3
"""SimReady assets -> game-ready GLBs + a physics manifest for the engine.

For each asset: rebuild materials from OmniPBR (convert.py), simplify to a real-time triangle budget,
compute convex collision hulls (CoACD) or a primitive, and carry over NVIDIA's mass, friction,
restitution, density and Wikidata label.
"""
import sys, os, json, glob, math, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))      # convert.py lives beside this file
import numpy as np
from pxr import Usd, UsdGeom
import convert
import coacd, trimesh

# where the SimReady assets were downloaded to: one folder an asset, as the dataset lays them out (see tools/pipeline/README.md)
SRC = os.environ.get("ARCADIA_SIMREADY") or os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "data", "simready"))   # where fetch_simready.py puts them
OUT = sys.argv[1]
ONLY = set(sys.argv[2:])
os.makedirs(os.path.join(OUT, "assets"), exist_ok=True)
coacd.set_log_level("error")

#        id            source asset                           tris  tex(alb,nrm,orm) collider              hulls label
CFG = [
    ("forklift",  "vehicle_forklift_blue_a01",             60000, (1024, 1024, 512), ("hulls", 0.07, 14), "Pallet stacker"),
    ("bicycle",   "vehicle_bicycle_green_a01",             70000, (1024, 1024, 512), ("hulls", 0.10, 10), "Bicycle"),
    ("pallet",    "pallet_a01",                            None,  (1024, 512, 512),  ("hulls", 0.03, 12), "Pallet"),
    ("cake",      "food_prepared_cake_h01",                None,  (512, 512, 256),   ("hulls", 0.20, 1),  "Cake"),
    ("cone",      "construction_trafficCone_18inch_a01",   5000,  (512, 512, 256),   ("hulls", 0.06, 3),  "Traffic cone"),
    ("box_a",     "box_cardboard_a01",                     None,  (1024, 512, 256),  ("hulls", 0.30, 1),  "Cardboard box"),
    ("box_b",     "box_cardboard_b01",                     None,  (1024, 512, 256),  ("hulls", 0.30, 1),  "Cardboard box"),
    ("box_c",     "box_cardboard_c01",                     None,  (1024, 512, 256),  ("hulls", 0.30, 1),  "Cardboard box"),
    ("box_blue",  "box_blue_a01",                          4000,  (512, 512, 256),   ("hulls", 0.30, 1),  "Blue box"),
    ("box_cube",  "box_cube_a06",                          4000,  (1024, 512, 256),  ("hulls", 0.30, 1),  "Cube box"),
    ("crate",     "crate_blue_a01",                        9000,  (512, 512, 256),   ("hulls", 0.05, 8),  "Crate"),
    ("tire",      "wheelAssembly_tire_a01",                12000, (1024, 512, 256),  ("cylinder",),       "Tire"),
    ("wetsign",   "cleaning_wetFloorSign_folding_a01",     5000,  (512, 512, 256),   ("hulls", 0.06, 4),  "Wet floor sign"),
    ("trashcan",  "trashCan_office_black_a03",             5000,  (512, 512, 256),   ("hulls", 0.20, 1),  "Trash can"),
    ("drum",      "drum_plastic_blue_a01",                 8000,  (1024, 512, 256),  ("cylinder",),       "Plastic drum"),
    ("bucket",    "bucket_utility_red_a01",                5000,  (512, 512, 256),   ("hulls", 0.20, 1),  "Bucket"),
    ("can",       "food_beverage_can_n01",                 1500,  (512, 256, 256),   ("cylinder",),       "Drink can"),
    ("tin",       "food_processed_cannedFood_b01",         1500,  (512, 256, 256),   ("cylinder",),       "Tin can"),
    ("apple",     "food_produce_apple_b01",                2500,  (512, 256, 256),   ("hulls", 0.30, 1),  "Apple"),
    ("orange",    "food_produce_orange_a01",               2500,  (512, 256, 256),   ("ball",),           "Orange"),
    ("banana",    "food_produce_banana_a01",               2500,  (512, 256, 256),   ("hulls", 0.08, 3),  "Banana"),
    ("cereal",    "food_processed_boxedCereal_d01",        None,  (512, 256, 256),   ("hulls", 0.30, 1),  "Cereal box"),
    ("mug",       "kitchenware_mug_a01",                   3000,  (512, 256, 256),   ("hulls", 0.20, 2),  "Mug"),
    ("rubiks",    "toys_rubiksCube_a01",                   3000,  (512, 256, 256),   ("hulls", 0.30, 1),  "Rubik's cube"),
    # ---- the second batch (27 Dec 2026): furniture, barriers, ladders, racks, things that roll
    ("post",       "construction_delineatorPost_chainHook_a01", 4000,  (512, 256, 256),   ("hulls", 0.06, 3),  "Delineator post"),
    ("monitor",    "computer_monitor_office_a01",           6000,  (512, 512, 256),   ("hulls", 0.08, 4),  "Monitor"),
    ("fence",      "barrier_fence_metal_a02",               8000,  (1024, 512, 256),  ("hulls", 0.05, 6),  "Metal fence"),
    ("locker",     "storage_locker_double_bench_b01",       12000, (1024, 512, 256),  ("hulls", 0.06, 8),  "Locker with a bench"),
    ("marble",     "toy_marble_a01",                        1500,  (256, 256, 256),   ("ball",),           "Marble"),
    ("toaster",    "appliance_toaster_a01",                 6000,  (512, 512, 256),   ("hulls", 0.20, 1),  "Toaster"),
    ("stepladder", "ladder_step_aluminium_a06",             12000, (512, 512, 256),   ("hulls", 0.05, 10), "Step ladder"),
    ("padchair",   "warehouse_chair_office_amf_black_a01",  14000, (1024, 512, 256),  ("hulls", 0.07, 8),  "Padded chair"),
    ("rack",       "rack_large_empty_a01",                  16000, (1024, 512, 256),  ("hulls", 0.03, 16), "Warehouse rack"),
    ("rollladder", "ladder_rolling_yellow_a02",             20000, (1024, 512, 256),  ("hulls", 0.05, 12), "Rolling ladder"),
    ("stool",      "furniture_bench_woodenSmall_a01",       6000,  (1024, 512, 256),  ("hulls", 0.06, 5),  "Wooden stool"),
    ("barrier",    "barrier_wall_plastic_orange_a03",       8000,  (1024, 512, 256),  ("hulls", 0.10, 4),  "Barrier with a screen"),
    ("floorsign",  "sign_floor_movable_a01",                6000,  (512, 512, 256),   ("hulls", 0.06, 4),  "Floor sign"),
    ("sidetable",  "lighting_lamp_table_a01",               6000,  (512, 512, 256),   ("hulls", 0.05, 6),  "Side table"),          # (named for the lamp that stands on it in NVIDIA's scenes: it is the table)
    ("coffeetable", "furniture_coffeeTable_a01",            6000,  (1024, 512, 256),  ("hulls", 0.05, 6),  "Coffee table"),
    ("baseball",   "misc_ball_baseball_a01",                2000,  (512, 256, 256),   ("ball",),           "Baseball"),
    ("stove",      "appliance_gasTank_painted_a01",         6000,  (1024, 512, 256),  ("hulls", 0.30, 1),  "Gas stove"),           # (a two-ring table stove, whatever its name says)
    # ("table", "table_metal_a02", ...): left out. It is a 2.5 m workbench with a pegboard of a million triangles in loose pieces; the
    # simplifier could not bring it under 248,000 (a 13 MB model), which is too much for one prop on a phone.
    ("woodchair",  "furniture_chair_wooden_old_a01",        8000,  (1024, 512, 256),  ("hulls", 0.05, 8),  "Wooden chair"),
    ("barrel",     "warehouse_barrel_plastic_a01",          6000,  (1024, 512, 256),  ("cylinder",),       "Plastic barrel"),
    ("woodcrate",  "storage_crate_wooden_a01",              6000,  (1024, 512, 256),  ("hulls", 0.05, 8),  "Wooden crate"),
    ("tricycle",   "vehicle_tricycle_red_a01",              20000, (1024, 512, 512),  ("hulls", 0.08, 10), "Tricycle"),
]


def collision_mesh(groups, max_tris, tmp):
    """all groups merged, welded by position only, optionally simplified hard."""
    P = np.concatenate([g["pos"][g["idx"].reshape(-1)] for g in groups if g.get("opaque", True)]).astype(np.float64)
    q = np.round(P * 2e4).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    V = P[first].astype(np.float32); F = np.asarray(inv).reshape(-1, 3).astype(np.uint32)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    if len(F) > max_tris:
        g = dict(pos=V, nrm=np.tile(np.array([[0, 1, 0]], np.float32), (len(V), 1)), uv=np.zeros((len(V), 2), np.float32), idx=F, double_sided=True)
        import subprocess
        blank = [dict(albedo=None, orm=None, normal=None, color=(1, 1, 1), rough=1.0, metal=0.0, opacity=1.0, emissive=None, has_ao=False, ior=1.5)]
        a, b = os.path.join(tmp, "_col_in.glb"), os.path.join(tmp, "_col_out.glb")
        convert.write_glb(a, "col", [g], blank, {}, dict(albedo=80, orm=80, normal=80), 64)
        subprocess.run([GLTFPACK, "-i", a, "-o", b, "-si", str(max_tris / len(F)), "-sa", "-noq", "-km", "-kn"], capture_output=True)
        with open(b, "rb") as f:
            import struct
            f.read(12); jl, _ = struct.unpack("<II", f.read(8)); doc = json.loads(f.read(jl)); bl, _ = struct.unpack("<II", f.read(8)); blob = f.read(bl)
        pr = doc["meshes"][0]["primitives"][0]
        def acc(i):
            a_ = doc["accessors"][i]; v = doc["bufferViews"][a_["bufferView"]]
            dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a_["componentType"]]; nc = {"SCALAR": 1, "VEC3": 3, "VEC2": 2}[a_["type"]]
            return np.frombuffer(blob, dt, a_["count"] * nc, v.get("byteOffset", 0) + a_.get("byteOffset", 0)).reshape(a_["count"], nc)
        V, F = acc(pr["attributes"]["POSITION"]).astype(np.float32), acc(pr["indices"]).reshape(-1, 3).astype(np.uint32)
        os.remove(a); os.remove(b)
    return V, F


def hull_points(pts, maxv=28):
    h = trimesh.convex.convex_hull(np.asarray(pts, np.float64))
    v = np.asarray(h.vertices)
    if len(v) > maxv:                       # thin the hull: farthest-point sampling keeps the silhouette
        keep = [int(np.argmax(np.linalg.norm(v - v.mean(0), axis=1)))]
        d = np.linalg.norm(v - v[keep[0]], axis=1)
        while len(keep) < maxv:
            i = int(np.argmax(d)); keep.append(i); d = np.minimum(d, np.linalg.norm(v - v[i], axis=1))
        h = trimesh.convex.convex_hull(v[keep]); v = np.asarray(h.vertices)
    return v, float(h.volume)


# gltfpack (npm install -g gltfpack): found on the PATH, or named in ARCADIA_GLTFPACK
GLTFPACK = os.environ.get("ARCADIA_GLTFPACK") or shutil.which("gltfpack") or "gltfpack"
manifest = {"generator": "simready-to-game", "attribution": "NVIDIA SimReady Assets (nvidia/simready-assets on Hugging Face), (c) NVIDIA Corporation, CC BY 4.0. Converted and simplified; materials rebuilt from OmniPBR.", "assets": {}}
mpath = os.path.join(OUT, "assets", "manifest.json")
if os.path.exists(mpath) and ONLY:
    manifest = json.load(open(mpath))
for aid, src, target, tex, col, label in CFG:
    if ONLY and aid not in ONLY:
        continue
    root = sorted(glob.glob(f"{SRC}/{src}/simready_usd/*.usd*"))[0]
    stage = Usd.Stage.Open(root)
    mpu, up = UsdGeom.GetStageMetersPerUnit(stage), UsdGeom.GetStageUpAxis(stage)
    groups = convert.group_chunks(convert.extract(stage))
    R = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], np.float64) if up == "Z" else np.eye(3)
    for g in groups:
        g["P"] = (g["P"] * mpu) @ R; g["N"] = g["N"] @ R
    allp = np.concatenate([g["P"].reshape(-1, 3) for g in groups]); mn, mx = allp.min(0), allp.max(0)
    off = np.array([-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2])
    for g in groups:
        g["P"] = g["P"] + off; convert.weld(g)
    size = (mx - mn)
    cache = {}
    sizes = dict(albedo=tex[0], normal=tex[1], orm=tex[2], glass_opacity=0.18)
    baked = [convert.bake(g["spec"], g["tile"], sizes, cache) for g in groups]
    src_tris = int(sum(len(g["idx"]) for g in groups))
    if target and src_tris > target * 1.15:
        convert.simplify(groups, target / src_tris, OUT, GLTFPACK)
        keep = [i for i, g in enumerate(groups) if len(g["idx"])]
        groups, baked = [groups[i] for i in keep], [baked[i] for i in keep]
    for g, b in zip(groups, baked):
        g["opaque"] = b["opacity"] >= 1.0
    phys = convert.describe(stage)
    # dominant physics material = the one whose visual material covers most triangles
    tri_by = {}
    for g in groups:
        tri_by[g["spec"].get("name")] = tri_by.get(g["spec"].get("name"), 0) + len(g["idx"])
    pm = None
    for name, _ in sorted(tri_by.items(), key=lambda kv: -kv[1]):
        pm = next((m for m in phys["physics_materials"] if m["name"] == "physics_mat_" + str(name)), None)
        if pm: break
    pm = pm or (phys["physics_materials"][0] if phys["physics_materials"] else dict(static_friction=0.5, dynamic_friction=0.5, restitution=0.2, density=500))
    # collider
    V, F = collision_mesh(groups, 6000, OUT)
    lo, hi = V.min(0), V.max(0); c = (lo + hi) / 2; ext = hi - lo
    if col[0] == "cylinder":
        ax = int(np.argmin([abs(ext[(k + 1) % 3] - ext[(k + 2) % 3]) for k in range(3)]))      # the axis whose other two extents match
        r = float((ext[(ax + 1) % 3] + ext[(ax + 2) % 3]) / 4)
        collider = dict(type="cylinder", axis="xyz"[ax], halfHeight=round(float(ext[ax] / 2), 4), radius=round(r, 4), center=[round(float(x), 4) for x in c])
        nh = 1
    elif col[0] == "ball":
        collider = dict(type="ball", radius=round(float(ext.mean() / 2), 4), center=[round(float(x), 4) for x in c]); nh = 1
    else:
        _, thr, maxh = col
        if maxh == 1:
            parts = [V]
        else:
            res = coacd.run_coacd(coacd.Mesh(V.astype(np.float64), F.astype(np.int32)), threshold=thr, max_convex_hull=maxh, preprocess_mode="auto",
                                  preprocess_resolution=40, resolution=1500, mcts_iterations=80, mcts_nodes=16, max_ch_vertex=32, seed=1)
            parts = [np.asarray(p[0]) for p in res]
        hulls, vols = [], []
        for p in parts:
            try:
                hv, vol = hull_points(p)
            except Exception:
                continue
            if vol <= 1e-9: continue
            hulls.append([round(float(x), 4) for x in hv.reshape(-1)]); vols.append(vol)
        collider = dict(type="hulls", hulls=hulls, volumes=[round(v, 6) for v in vols]); nh = len(hulls)
    glb = os.path.join(OUT, "assets", aid + ".glb")
    meta = dict(asset=src, dataset="nvidia/simready-assets", attribution=manifest["attribution"])
    convert.write_glb(glb, aid, groups, baked, meta, dict(albedo=84, orm=80, normal=86), max(tex))
    mass = phys.get("mass_kg")
    manifest["assets"][aid] = dict(
        label=label, source=src, glb=f"assets/{aid}.glb", bytes=os.path.getsize(glb),
        wikidata_class=phys.get("wikidata_class"), wikidata_qcode=phys.get("wikidata_qcode"),
        mass=round(float(mass), 4) if mass else None, friction=round(float(pm["dynamic_friction"]), 3), static_friction=round(float(pm["static_friction"]), 3),
        restitution=round(float(pm["restitution"]), 3), density=round(float(pm["density"]), 1) if pm.get("density") else None,
        size=[round(float(x), 4) for x in size], triangles=int(sum(len(g["idx"]) for g in groups)), triangles_source=src_tris,
        rigid_bodies=phys.get("rigid_bodies"), joints=phys.get("joints"), nvidia_collision=phys.get("collision_approximations"), collider=collider)
    print(f"{aid:9s} {size[0]:.2f}x{size[1]:.2f}x{size[2]:.2f} m  {mass if mass is None else round(mass, 2)} kg  mu {pm['dynamic_friction']:.2f} e {pm['restitution']:.2f}  tris {src_tris}->{manifest['assets'][aid]['triangles']}  "
          f"{collider['type']} x{nh}  glb {os.path.getsize(glb) / 1e6:.2f} MB  class {phys.get('wikidata_class')}", flush=True)
json.dump(manifest, open(mpath, "w"), separators=(",", ":"))
print("manifest", os.path.getsize(mpath) // 1024, "KB;", len(manifest["assets"]), "assets; GLB total", round(sum(a["bytes"] for a in manifest["assets"].values()) / 1e6, 1), "MB")
