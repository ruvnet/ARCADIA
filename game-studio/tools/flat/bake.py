"""Blender as a build step, for a place whose pieces carry their own colours: its meshes from the arrays, a second UV set, the
light baked on it, a glTF. (tools/alley/bake.py is the same step for the alley; this one reads everything it needs to know about
the place from side.json, and has no ground strip.)

  python3 bake.py <build_dir> [--size 2048] [--samples 96] [--aux-samples 192] [--no-bake] [--blend]

Reads   <build_dir>/<name>.npz, side.json, sky.hdr
Writes  <build_dir>/<name>_raw.glb     one mesh, a primitive per material: POSITION, NORMAL, TEXCOORD_0 (tiling), TEXCOORD_1 (lightmap),
                                       COLOR_0 (masks: dirt, moss, shade, wet), COLOR_1 (tint at half strength, and roughness)
        <build_dir>/lm_sky.npy, lm_aux.npy, each with a _preview.png; probes.json; bake.json

What is baked, and what is left to the page to light as it draws (the same layers as the alley, so the page needs no new code):
  lm_sky  RGB   light from the sky and from lit windows across the street: direct and bounced. Per unit of sky intensity.
  lm_aux  R     the sun's bounce only (its direct light and shadows are drawn live), per unit of its intensity, for a white sun
          G     the lamps' bounce only, per candela, for white lamps
          B     nothing here (the alley keeps its far lanterns' direct light in it; every lamp in a flat is near)
Values are radiance leaving a surface of the piece's own average colour's worth of white (irradiance / pi), as Cycles bakes them.
"""
import sys, os, json, time, hashlib, argparse
import numpy as np
import bpy
import xatlas

ap = argparse.ArgumentParser()
ap.add_argument("build"); ap.add_argument("--size", type=int, default=2048); ap.add_argument("--samples", type=int, default=96)
ap.add_argument("--aux-samples", type=int, default=192); ap.add_argument("--no-bake", action="store_true"); ap.add_argument("--blend", action="store_true")
ap.add_argument("--threads", type=int, default=2)
args = ap.parse_args()
B = args.build; W = H = args.size
GUTTER = max(2, W // 512)
t0 = time.time(); log = lambda *a: print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)

side = json.load(open(os.path.join(B, "side.json"))); LIGHT = side["light"]; NAME = side["name"]
raw = np.load(os.path.join(B, NAME + ".npz")); MATS = sorted({k.split("/")[0] for k in raw.files}); KEYS = ("position", "normal", "uv", "color", "tint", "albedo", "index")
A = {m: {k: raw[f"{m}/{k}"] for k in KEYS} for m in MATS}
for m in MATS: A[m]["index"] = A[m]["index"].reshape(-1)
SEE_THROUGH = set(side.get("see_through", [])); GLOW = {m for m in MATS if side["materials"].get(m, {}).get("glow")}
NEAR = side["near"]; FLOORS = {"boards", "lino", "hex"}
WEIGHT = {"boards": 1.5, "lino": 1.5, "hex": 1.5, "plaster": 1.2, "wallpaper": 1.2, "glass": 0.3, "window_lit": 0.3, "shade_lit": 0.4, "slate": 1.0}


def kelvin(K):
    T = float(K)
    x = (-0.2661239e9 / T**3 - 0.2343589e6 / T**2 + 0.8776956e3 / T + 0.179910) if T < 4000 else (-3.0258469e9 / T**3 + 2.1070379e6 / T**2 + 0.2226347e3 / T + 0.240390)
    y = (-1.1063814 * x**3 - 1.34811020 * x**2 + 2.18555832 * x - 0.20219683) if T < 2222 else (-0.9549476 * x**3 - 1.37418593 * x**2 + 2.09137015 * x - 0.16748867) if T < 4000 else (3.0817580 * x**3 - 5.87338670 * x**2 + 3.75112997 * x - 0.37001483)
    X, Y, Z = x / y, 1.0, (1 - x - y) / y
    rgb = np.array([3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]).clip(0)
    return rgb / rgb.max()


to_blender = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)       # ours: y up, z towards the viewer. Blender's: z up, y away.


# ------------------------------------------------------------------------------------------------ the second UV set
def unwrap():
    """Every material's arrays, re-indexed where a chart's edge splits a vertex, with a 'uv1' added. What stands outside the
    place itself (the town) is given a small share: it is seen through haze, from far off."""
    key = hashlib.sha1(b"".join(A[m][k].tobytes() for m in MATS for k in ("position", "index")) + f"{W}/flat/2".encode()).hexdigest()[:16]
    cache = os.path.join(B, f"uv1_{key}.npz")
    if os.path.exists(cache):
        c = np.load(cache); log("second UV set: from cache"); np.save(os.path.join(B, "lm_charts.npy"), c["__charts"])
        return {m: {k: c[f"{m}/{k}"] for k in KEYS + ("uv1",)} for m in MATS}, json.loads(str(c["__stats"]))
    atlas = xatlas.Atlas(); jobs = []; lo, hi = np.array(NEAR["min"]), np.array(NEAR["max"])
    for m in MATS:
        P, T = A[m]["position"], A[m]["index"].reshape(-1, 3); c = P[T].mean(1); far = ((c < lo) | (c > hi)).any(1)
        for cls, sel in (("near", ~far), ("far", far)):
            if not sel.any(): continue
            tri = T[sel]; used, inv = np.unique(tri, return_inverse=True); w = WEIGHT.get(m, 1.0) * (0.11 if cls == "far" else 1.0)
            atlas.add_mesh((P[used] * w).astype(np.float32), inv.reshape(-1, 3).astype(np.uint32), A[m]["normal"][used].astype(np.float32)); jobs.append((m, used))
    co = xatlas.ChartOptions(); po = xatlas.PackOptions(); po.padding = GUTTER; po.bilinear = True; po.resolution = W; po.bruteForce = False; po.rotate_charts = True; po.create_image = True
    log(f"second UV set: cutting {sum(len(A[m]['index']) for m in MATS) // 3} triangles into charts...")
    atlas.generate(co, po)
    for _ in range(40):
        if atlas.width <= W and atlas.height <= W: break
        po.texels_per_unit = atlas.texels_per_unit * (W / max(atlas.width, atlas.height)) ** 1.6 * 0.99; po.resolution = 0
        log(f"  {atlas.width}x{atlas.height} is over {W}: again at {po.texels_per_unit:.1f} texels a metre"); atlas.generate(co, po)
    aw, ah = atlas.width, atlas.height; assert aw <= W and ah <= W, (aw, ah)
    stats = {"charts": int(atlas.chart_count), "atlas": [int(aw), int(ah)], "texels_per_metre": round(float(atlas.texels_per_unit), 2), "used": round(float(atlas.utilization), 3)}
    log(f"  {stats}")
    out = {m: {k: [] for k in KEYS + ("uv1",)} | {"n": 0} for m in MATS}
    for i, (m, used) in enumerate(jobs):
        vmap, idx, uv = atlas[i]; src = used[vmap]; o = out[m]
        for k in ("position", "normal", "uv", "color", "tint", "albedo"): o[k].append(A[m][k][src])
        o["uv1"].append(np.stack([uv[:, 0] * aw / W, uv[:, 1] * ah / H], 1)); o["index"].append(idx.reshape(-1).astype(np.int64) + o["n"]); o["n"] += len(src)
    res = {m: {k: np.concatenate(out[m][k]) for k in KEYS + ("uv1",)} for m in MATS}
    img = np.asarray(atlas.chart_image).astype(np.uint32); code = (img[..., 0] << 16) | (img[..., 1] << 8) | img[..., 2]; ids = np.zeros((H, W), np.uint32)
    rows = H - 1 - np.arange(min(ah, code.shape[0])); ids[rows, :min(aw, code.shape[1])] = code[:len(rows), :min(aw, code.shape[1])]
    np.save(os.path.join(B, "lm_charts.npy"), ids)
    np.savez(cache, __stats=json.dumps(stats), __charts=ids, **{f"{m}/{k}": v for m, d in res.items() for k, v in d.items()})
    return res, stats


# ------------------------------------------------------------------------------------------------ the scene, as Blender holds it
def build_scene(M):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.render.threads_mode = "FIXED"; sc.render.threads = args.threads
    sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 0; sc.cycles.transmission_bounces = 0; sc.cycles.transparent_max_bounces = 6
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False; sc.cycles.sample_clamp_indirect = 8.0; sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = False
    names = list(M.keys()); n_v = sum(len(M[m]["position"]) for m in names); n_t = sum(len(M[m]["index"]) for m in names) // 3
    P = np.concatenate([M[m]["position"] for m in names]); N = np.concatenate([M[m]["normal"] for m in names])
    off = np.cumsum([0] + [len(M[m]["position"]) for m in names])[:-1]
    T = np.concatenate([M[m]["index"] + o for m, o in zip(names, off)]).astype(np.int32)
    mat_of = np.concatenate([np.full(len(M[m]["index"]) // 3, i, np.int32) for i, m in enumerate(names)])
    me = bpy.data.meshes.new("Flat"); me.vertices.add(n_v); me.loops.add(n_t * 3); me.polygons.add(n_t)
    me.vertices.foreach_set("co", to_blender(P).astype(np.float32).ravel())
    me.loops.foreach_set("vertex_index", T); me.polygons.foreach_set("loop_start", np.arange(0, n_t * 3, 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(n_t, 3, np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(n_t, bool)); me.polygons.foreach_set("material_index", mat_of)
    for name, key in (("UVMap", "uv"), ("Lightmap", "uv1")):
        layer = me.uv_layers.new(name=name); layer.data.foreach_set("uv", np.concatenate([M[m][key] for m in names])[T].astype(np.float32).ravel())
    me.uv_layers["UVMap"].active_render = True
    for name, key, width in (("Masks", "color", 4), ("Tint", "tint", 4), ("Albedo", "albedo", 3)):
        v = np.concatenate([M[m][key] for m in names])[T].astype(np.float32)
        if width == 3: v = np.concatenate([v, np.ones((len(v), 1), np.float32)], 1)
        col = me.color_attributes.new(name=name, type="FLOAT_COLOR", domain="CORNER"); col.data.foreach_set("color", v.ravel())
    me.color_attributes.active_color = me.color_attributes["Masks"]; me.color_attributes.render_color_index = 0
    me.update(); me.normals_split_custom_set_from_vertices(to_blender(N).astype(np.float32).tolist())
    ob = bpy.data.objects.new("Flat", me); sc.collection.objects.link(ob)
    for m in names:
        mat = bpy.data.materials.new(m); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Roughness"].default_value = 1.0
        at = nt.nodes.new("ShaderNodeAttribute"); at.attribute_name = "Albedo"; at.attribute_type = "GEOMETRY"; nt.links.new(at.outputs["Color"], bsdf.inputs["Base Color"])      # each piece bounces its own colour
        for socket in ("Specular IOR Level", "Specular"):
            if socket in bsdf.inputs: bsdf.inputs[socket].default_value = 0.0
        if m in SEE_THROUGH:
            out = nt.nodes["Material Output"]; mix = nt.nodes.new("ShaderNodeMixShader"); tr = nt.nodes.new("ShaderNodeBsdfTransparent")
            if m == "glass": nt.links.new(tr.outputs[0], out.inputs["Surface"])                      # a pane stops nothing
            else:                                                                                  # a shade is seen by everything but shadow rays: the lamp inside lights the room
                lp = nt.nodes.new("ShaderNodeLightPath"); nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs[0]); nt.links.new(bsdf.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs["Surface"])
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.name = "BakeTarget"; nt.nodes.active = tex
        me.materials.append(mat)
    world = bpy.data.worlds.new("Sky"); sc.world = world; world.use_nodes = True; nt = world.node_tree; bg = nt.nodes["Background"]
    env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(os.path.join(B, LIGHT["env"]["file"])); nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    sun = bpy.data.lights.new("Key", "SUN"); sun.angle = np.radians(LIGHT["sun"]["angle"]); so = bpy.data.objects.new("Key", sun); sc.collection.objects.link(so)
    d = to_blender(np.array([LIGHT["sun"]["toward"]], np.float64))[0]; d /= np.linalg.norm(d)
    import mathutils
    so.rotation_euler = mathutils.Vector(d).to_track_quat("Z", "Y").to_euler()
    lamps = []
    for i, L in enumerate(side["lamps"]):
        pl = bpy.data.lights.new(f"Lamp{i}", "POINT"); pl.shadow_soft_size = L["radius"]; po = bpy.data.objects.new(f"Lamp{i}", pl); sc.collection.objects.link(po)
        po.location = to_blender(np.array([L["pos"]], np.float64))[0]; lamps.append((po, L))
    return sc, ob, world, so, lamps, build_probes(sc)


# ---- probes: what light there is in mid-air, for whoever walks through. A small cube at each point; each face gathers the light
# arriving from its side. Laid out as the alley's are (rows along s = -z), so the page reads them with the same code.
PROBE = {"x": side["probes"]["x"], "y": side["probes"]["y"], "s": side["probes"]["s"], "cell": 2}


def build_probes(sc):
    xs, ys = PROBE["x"], PROBE["y"]; ss = np.arange(PROBE["s"][0], PROBE["s"][1] + 1e-6, PROBE["s"][2]); c = PROBE["cell"]
    wide, tall = 6 * len(xs) * len(ys) * c, len(ss) * c; e = 0.01
    faces = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (0, 0, 1), (1, 0, 0)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]
    V, F, UV = [], [], []
    for k, s in enumerate(ss):
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                centre = np.array([x, y, -s])
                for f, (n, a, b) in enumerate(faces):
                    n, a, b = (np.array(v, np.float64) for v in (n, a, b)); o = centre + n * e; base = len(V)
                    V += [o - a * e - b * e, o + a * e - b * e, o + a * e + b * e, o - a * e + b * e]; F.append((base, base + 1, base + 2, base + 3))
                    col = (f + 6 * (j + len(ys) * i)) * c; row = k * c
                    UV += [((col + 0.1) / wide, (row + 0.1) / tall), ((col + c - 0.1) / wide, (row + 0.1) / tall), ((col + c - 0.1) / wide, (row + c - 0.1) / tall), ((col + 0.1) / wide, (row + c - 0.1) / tall)]
    me = bpy.data.meshes.new("Probes"); me.from_pydata([tuple(to_blender(np.array([v]))[0]) for v in V], [], F); uv = me.uv_layers.new(name="Lightmap")
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices): uv.data[li].uv = UV[vi]
    ob = bpy.data.objects.new("Probes", me); sc.collection.objects.link(ob); mat = bpy.data.materials.new("_probe"); mat.use_nodes = True
    b = mat.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = 1.0
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.name = "BakeTarget"; mat.node_tree.nodes.active = tex; me.materials.append(mat)
    img = bpy.data.images.new("Probe", wide, tall, alpha=False, float_buffer=True); img.colorspace_settings.name = "Non-Color"; tex.image = img
    ob.hide_render = True; ob.visible_shadow = False; ob.visible_diffuse = False
    return {"ob": ob, "img": img, "shape": (len(ss), len(xs), len(ys)), "s": [float(ss[0]), float(PROBE["s"][2])], "layers": {}}


def calibrate():
    """Two facts about Blender that the bake depends on, measured rather than assumed: what a point light's watts mean, and
    which way round the sky sits (as tools/alley/bake.py)."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 16; sc.cycles.use_denoising = False
    def plane(name, verts):
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(name="UVMap")
        for l, c in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = c
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
        mat = bpy.data.materials.new(name); mat.use_nodes = True; b = mat.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = 1
        img = bpy.data.images.new(name, 8, 8, float_buffer=True); t = mat.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img; mat.node_tree.nodes.active = t; me.materials.append(mat)
        return ob, img
    def bake(ob):
        for o in sc.collection.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"}, margin=0, use_clear=True)
    floor, img = plane("floor", [(-0.05, -0.05, 0), (0.05, -0.05, 0), (0.05, 0.05, 0), (-0.05, 0.05, 0)])
    pl = bpy.data.lights.new("p", "POINT"); pl.energy = 100; pl.shadow_soft_size = 0; po = bpy.data.objects.new("p", pl); sc.collection.objects.link(po); po.location = (0, 0, 1)
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0
    bake(floor); point = float(np.array(img.pixels[:]).reshape(8, 8, 4)[..., :3].mean())
    po.hide_render = True; world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1
    pano = np.zeros((64, 128, 4), np.float32); pano[..., 3] = 1; u = int(0.75 * 128); pano[24:40, u - 8:u + 8, :3] = 50
    im = bpy.data.images.new("pano", 128, 64, float_buffer=True); im.pixels.foreach_set(pano.ravel())
    nt = world.node_tree; env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = im; nt.links.new(env.outputs["Color"], nt.nodes["Background"].inputs["Color"])
    floor.hide_render = True
    towards, i1 = plane("towards", [(-0.05, 0, -0.05), (0.05, 0, -0.05), (0.05, 0, 0.05), (-0.05, 0, 0.05)])
    bake(towards); a = float(np.array(i1.pixels[:]).reshape(8, 8, 4)[..., :3].mean()); towards.hide_render = True
    away, i2 = plane("away", [(-0.05, 0, -0.05), (-0.05, 0, 0.05), (0.05, 0, 0.05), (0.05, 0, -0.05)])
    bake(away); b = float(np.array(i2.pixels[:]).reshape(8, 8, 4)[..., :3].mean())
    return point / 100.0, a, b


def bake_layers(sc, ob, world, sun, lamps, M, probes):
    bg = world.node_tree.nodes["Background"]; mats = {m.name: m for m in ob.data.materials}
    def target(img):
        for m in ob.data.materials: m.node_tree.nodes["BakeTarget"].image = img
    def run(name, img, passes, samples):
        sc.cycles.samples = samples; target(img); t = time.time()
        for o in sc.collection.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob; ob.data.uv_layers.active = ob.data.uv_layers["Lightmap"]
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=max(1, GUTTER * img.size[0] // W // 2), margin_type="EXTEND", use_clear=True, uv_layer="Lightmap", target="IMAGE_TEXTURES")
        px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(img.size[1], img.size[0], 4)[::-1, :, :3]
        log(f"baked {name}: {img.size[0]}x{img.size[1]} at {samples} samples in {time.time() - t:.0f}s, mean {px.mean():.4f}, max {px.max():.2f}")
        po = probes["ob"]; po.hide_render = False; ob.select_set(False); po.select_set(True); bpy.context.view_layer.objects.active = po; sc.cycles.samples = max(256, samples)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0, use_clear=True, uv_layer="Lightmap", target="IMAGE_TEXTURES"); po.hide_render = True; po.select_set(False)
        pi = probes["img"]; q = np.empty(pi.size[0] * pi.size[1] * 4, np.float32); pi.pixels.foreach_get(q); n_s, n_x, n_y = probes["shape"]; c = PROBE["cell"]
        q = q.reshape(n_s, c, n_x, n_y, 6, c, 4)[..., :3].mean(axis=(1, 5)); probes["layers"][name] = q
        return px.copy()
    def window(strength):
        for m in GLOW:
            if m != "window_lit": continue
            b = mats[m].node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value = (*kelvin(LIGHT["window"]["kelvin"]), 1); b.inputs["Emission Strength"].default_value = strength
    full = bpy.data.images.new("LM", W, H, alpha=False, float_buffer=True); half = bpy.data.images.new("LMh", W // 2, H // 2, alpha=False, float_buffer=True)
    for im in (full, half): im.colorspace_settings.name = "Non-Color"
    k_point = CAL[0]; watts = lambda candela: candela / (np.pi * k_point)
    lum = lambda px: px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # 1. the sky and the lit windows
    bg.inputs["Strength"].default_value = 1.0; sun.hide_render = True; window(LIGHT["window"]["radiance"] / LIGHT["env"]["intensity"])
    for po, L in lamps: po.hide_render = True
    sky = run("sky", full, {"DIRECT", "INDIRECT"}, args.samples)
    # 2. the sun's bounce, for a white sun of strength 1
    bg.inputs["Strength"].default_value = 0.0; window(0.0); sun.hide_render = False; sun.data.energy = 1.0; sun.data.color = (1, 1, 1)
    key = lum(run("key bounce", half, {"INDIRECT"}, args.aux_samples))
    # 3. the lamps' bounce, for white lamps of 1 cd times each one's own strength
    sun.hide_render = True
    for po, L in lamps: po.hide_render = False; po.data.energy = watts(L["strength"]); po.data.color = (1, 1, 1)
    lamp = lum(run("lamp bounce", half, {"INDIRECT"}, args.aux_samples)) if lamps else np.zeros_like(key)
    probes["layers"]["far"] = np.zeros_like(probes["layers"]["key bounce"])
    return sky, np.stack([key, lamp, np.zeros_like(key)], -1)


def save_layer(path, img):
    import cv2
    np.save(path + ".npy", img.astype(np.float16)); top = float(np.percentile(img, 99.7)) or 1.0
    cv2.imwrite(path + "_preview.png", (np.sqrt(np.clip(img / top, 0, 1)) * 255).astype(np.uint8)[..., ::-1])


def export(ob, path):
    for m in ob.data.materials:
        n = m.node_tree.nodes.get("BakeTarget")
        if n: m.node_tree.nodes.remove(n)
    me = ob.data; me.color_attributes.remove(me.color_attributes["Albedo"])           # (the bake's own: the page tints by Tint)
    me.color_attributes.active_color = me.color_attributes["Masks"]; me.color_attributes.render_color_index = 0
    me.uv_layers.active = me.uv_layers["UVMap"]
    for o in bpy.context.scene.collection.objects: o.select_set(o == ob)
    bpy.context.view_layer.objects.active = ob
    want = dict(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_tangents=False,
                export_materials="EXPORT", export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True,
                export_animations=False, export_cameras=False, export_lights=False, export_extras=False, export_image_format="NONE", export_skins=False, export_morph=False)
    known = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
    skipped = [k for k in want if k not in known]
    if skipped: log("exporter does not know:", skipped)
    bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in known})


if __name__ == "__main__":
    log(f"Blender {bpy.app.version_string}, lightmap {W}x{H}")
    CAL = calibrate(); log(f"measured: 1 W of point light at 1 m gives radiance {CAL[0]:.6f}; sky test towards/away {CAL[1]:.3f}/{CAL[2]:.3f}")
    assert CAL[1] > 5 * max(CAL[2], 1e-6), "the sky sits the other way round in Blender than expected: turn it before baking"
    M, stats = unwrap()
    sc, ob, world, sun, lamps, probes = build_scene(M)
    info = {"size": [W, H], "strip": 0, "uv": stats, "triangles": int(sum(len(M[m]["index"]) for m in M) // 3), "vertices": int(sum(len(M[m]["position"]) for m in M)),
            "point_light_radiance_per_watt": CAL[0], "layers": {"sky": "rgb, per unit of sky intensity", "aux": ["key bounce per unit of key", "lamp bounce per candela", "unused"]}}
    if not args.no_bake:
        sky, aux = bake_layers(sc, ob, world, sun, lamps, M, probes)
        save_layer(os.path.join(B, "lm_sky"), sky); save_layer(os.path.join(B, "lm_aux"), aux)
        lum_ = lambda a: a @ np.array([0.2126, 0.7152, 0.0722]); P_ = probes["layers"]
        lampP = lum_(P_["lamp bounce"]) if "lamp bounce" in P_ else np.zeros_like(lum_(P_["key bounce"]))
        json.dump({"x": PROBE["x"], "y": PROBE["y"], "s": probes["s"], "count": list(probes["shape"]), "faces": ["+x", "-x", "+y", "-y", "+z", "-z"],
                   "sky": np.round(P_["sky"], 4).tolist(), "aux": np.round(np.stack([lum_(P_["key bounce"]), lampP, np.zeros_like(lampP)], -1), 4).tolist()},
                  open(os.path.join(B, "probes.json"), "w"), separators=(",", ":"))
        info["baked"] = {"samples": args.samples, "aux_samples": args.aux_samples, "sky_max": float(sky.max()), "aux_max": [float(aux[..., i].max()) for i in range(3)], "seconds": round(time.time() - t0)}
    if args.blend:
        try: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(B, NAME + ".blend"), copy=True); log("saved the scene as Blender has it")
        except Exception as e: log("could not save the .blend:", e)
    export(ob, os.path.join(B, NAME + "_raw.glb")); log(f"exported {NAME}_raw.glb ({os.path.getsize(os.path.join(B, NAME + '_raw.glb')) / 1e6:.1f} MB)")
    json.dump(info, open(os.path.join(B, "bake.json"), "w"), indent=1); log("done")
