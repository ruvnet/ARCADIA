"""Blender as a build step: the alley's meshes from the arrays, a second UV set, the light baked on it, a glTF and a .blend.

  python3 bake.py <build_dir> [--size 2048] [--samples 96] [--aux-samples 192] [--no-bake] [--blend]

Reads   <build_dir>/alley.npz, side.json, sky.hdr          (alley.py, sky.py)
Writes  <build_dir>/alley_raw.glb                            one mesh, a primitive per material: POSITION, NORMAL, TEXCOORD_0 (tiling),
                                                             TEXCOORD_1 (lightmap), COLOR_0 (masks: dirt, moss, shade, wet)
        <build_dir>/lm_sky.npy, lm_aux.npy                   the baked light, linear half float, row 0 on top (see below), each with a _preview.png
        <build_dir>/bake.json                                sizes, what each layer means, and the numbers the page needs to use them
        <build_dir>/alley.blend                              (--blend) the scene as Blender sees it, for a person to open

What is baked, and what is left to the page to light as it draws:
  lm_sky  RGB   light from the sky and from lit windows: what arrives directly and after bouncing. Per unit of sky intensity.
  lm_aux  R     the key light's bounce only (its direct light and shadows are drawn live), per unit of key intensity, for a white key
          G     the lanterns' bounce only, per unit of lantern intensity, for white lanterns
          B     the direct light of the lanterns in the "gate" group (the far end), same units: used while those are too far to be live
Values are radiance leaving a white surface (irradiance / pi), the units Cycles bakes in; the page multiplies by pi.

The second UV set: the ground is laid out flat in a strip of its own (no seams where they would show most); everything else is cut
into charts and packed by xatlas. Lighting a box needs little room, so far things and things nobody looks at get less.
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
B = args.build; W = args.size; STRIP = W // 4; H = W + STRIP                      # the strip along the bottom is the ground's
GUTTER = max(2, W // 512)                                  # texels between charts; the bake spreads each chart half of that past its edge
t0 = time.time(); log = lambda *a: print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)

side = json.load(open(os.path.join(B, "side.json"))); LIGHT = side["light"]
raw = np.load(os.path.join(B, "alley.npz")); MATS = sorted({k.split("/")[0] for k in raw.files})
A = {m: {k: raw[f"{m}/{k}"] for k in ("position", "normal", "uv", "color", "index")} for m in MATS}
for m in MATS: A[m]["index"] = A[m]["index"].reshape(-1)          # flat: three to a triangle

# what each material looks like on average (linear albedo): only the colour of bounced light depends on it
ALBEDO = {"earth": (0.16, 0.13, 0.10), "wood_weathered": (0.20, 0.17, 0.14), "wood_dark": (0.075, 0.06, 0.05), "wood_black": (0.03, 0.03, 0.03), "wood_log": (0.26, 0.20, 0.14),
          "stone": (0.27, 0.27, 0.26), "roof_tile": (0.07, 0.075, 0.085), "plaster": (0.50, 0.47, 0.41), "plaster_white": (0.62, 0.61, 0.57), "tile_wall": (0.05, 0.055, 0.06),
          "paper_lit": (0.75, 0.62, 0.42), "paper": (0.7, 0.66, 0.56), "paper_dark": (0.03, 0.03, 0.03), "window_lit": (0.8, 0.6, 0.35), "bark": (0.10, 0.085, 0.07),
          "cloth_indigo": (0.03, 0.045, 0.09), "cloth_red": (0.35, 0.05, 0.04), "straw": (0.42, 0.34, 0.18), "iron": (0.06, 0.055, 0.05), "clay": (0.33, 0.20, 0.13), "clay_dark": (0.09, 0.07, 0.06), "bamboo": (0.38, 0.36, 0.2), "needle": (0.02, 0.035, 0.022)}
SEE_THROUGH = {"paper_lit", "wood_black", "cloth_red"}          # the lantern itself throws no shadow from the light inside it
WEIGHT = {"roof_tile": 0.6, "paper_lit": 0.35, "window_lit": 0.3, "wood_log": 0.6, "straw": 0.6, "cloth_red": 0.5, "iron": 0.6, "wood_black": 0.5, "paper_dark": 0.5,
          "needle": 0.2}          # (the cedars are shapes in the mist: a texel or two a bough is all their light needs, and their boughs are most of the set's area)


def kelvin(K):
    """The colour of a glowing body at K kelvin, linear sRGB, brightest channel 1 (Kim et al.'s fit to the Planckian locus)."""
    T = float(K)
    x = (-0.2661239e9 / T**3 - 0.2343589e6 / T**2 + 0.8776956e3 / T + 0.179910) if T < 4000 else (-3.0258469e9 / T**3 + 2.1070379e6 / T**2 + 0.2226347e3 / T + 0.240390)
    y = (-1.1063814 * x**3 - 1.34811020 * x**2 + 2.18555832 * x - 0.20219683) if T < 2222 else (-0.9549476 * x**3 - 1.37418593 * x**2 + 2.09137015 * x - 0.16748867) if T < 4000 else (3.0817580 * x**3 - 5.87338670 * x**2 + 3.75112997 * x - 0.37001483)
    X, Y, Z = x / y, 1.0, (1 - x - y) / y
    rgb = np.array([3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]).clip(0)
    return rgb / rgb.max()


to_blender = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)       # ours: y up, z towards the viewer. Blender's: z up, y away.

# ------------------------------------------------------------------------------------------------ the second UV set
G = side["ground"]; PAD = 8


def ramp(v, knots):
    """Piecewise linear: knots [(value, texel), ...] in rising order."""
    xs = np.array([k[0] for k in knots], np.float64); ys = np.array([k[1] for k in knots], np.float64); return np.interp(v, xs, ys)


def ground_knots():
    """The ground, flat: along the strip by z, across it by x, with more texels where the lane is. [(metres, texel), ...] each way."""
    z0, z1 = G["z"]; x0, x1 = G["x"]; lane = G["lane"]; s_top, s_foot = G["steps"]            # z of the top and the foot of the steps
    w_far = int(W * 0.31); w_back = int(W * 0.09); w_lane = W - w_far - w_back - 4 * PAD
    along = [(z0, PAD), (s_top, PAD + w_far), (s_top + 1e-4, 2 * PAD + w_far), (s_foot, 2 * PAD + w_far), (5.0, 2 * PAD + w_far + w_lane), (5.0 + 1e-4, 3 * PAD + w_far + w_lane), (z1, 3 * PAD + w_far + w_lane + w_back)]
    h_lane = STRIP // 2; h_yard = (STRIP - h_lane - 2 * PAD) // 2
    across = [(x0, PAD), (-lane, PAD + h_yard), (lane, PAD + h_yard + h_lane), (x1, PAD + 2 * h_yard + h_lane)]
    return along, across


def ground_uv(P):
    along, across = ground_knots(); return np.stack([ramp(P[:, 2], along) / W, ramp(P[:, 0], across) / H], 1)


def unwrap():
    """Every material's arrays, re-indexed where a chart's edge splits a vertex, with a 'uv1' added."""
    key = hashlib.sha1(b"".join(A[m][k].tobytes() for m in MATS for k in ("position", "index")) + f"{W}/4".encode()).hexdigest()[:16]
    cache = os.path.join(B, f"uv1_{key}.npz")
    if os.path.exists(cache):
        c = np.load(cache); log("second UV set: from cache"); np.save(os.path.join(B, "lm_charts.npy"), c["__charts"])
        return {m: {k: c[f"{m}/{k}"] for k in ("position", "normal", "uv", "color", "index", "uv1")} for m in MATS}, json.loads(str(c["__stats"]))
    atlas = xatlas.Atlas(); jobs = []
    for m in MATS:
        if m == "earth": continue
        P, T = A[m]["position"], A[m]["index"].reshape(-1, 3); c = P[T].mean(1); s = -c[:, 2]
        far = (s > 24.0) | (s < -7.0) | (np.abs(c[:, 0]) > 6.0)
        for cls, sel in (("near", ~far), ("far", far)):
            if not sel.any(): continue
            tri = T[sel]; used, inv = np.unique(tri, return_inverse=True); w = WEIGHT.get(m, 1.0) * (0.3 if cls == "far" else 1.0)
            atlas.add_mesh((P[used] * w).astype(np.float32), inv.reshape(-1, 3).astype(np.uint32), A[m]["normal"][used].astype(np.float32))
            jobs.append((m, used))
    co = xatlas.ChartOptions(); po = xatlas.PackOptions(); po.padding = GUTTER; po.bilinear = True; po.resolution = W; po.bruteForce = False; po.rotate_charts = True; po.create_image = True
    log(f"second UV set: cutting {sum(len(A[m]['index']) for m in MATS if m != 'earth') // 3} triangles into charts...")
    atlas.generate(co, po)
    for _ in range(40):                                           # the estimate runs over (the gaps between charts do not shrink with them): pack again a little smaller until it fits
        if atlas.width <= W and atlas.height <= W: break
        po.texels_per_unit = atlas.texels_per_unit * (W / max(atlas.width, atlas.height)) ** 1.6 * 0.99; po.resolution = 0
        log(f"  {atlas.width}x{atlas.height} is over {W}: again at {po.texels_per_unit:.1f} texels a metre"); atlas.generate(co, po)
    aw, ah = atlas.width, atlas.height; assert aw <= W and ah <= W, (aw, ah)
    stats = {"charts": int(atlas.chart_count), "atlas": [int(aw), int(ah)], "texels_per_metre": round(float(atlas.texels_per_unit), 2), "used": round(float(atlas.utilization), 3)}
    log(f"  {stats}")
    out = {m: {k: [] for k in ("position", "normal", "uv", "color", "uv1", "index")} | {"n": 0} for m in MATS}
    for i, (m, used) in enumerate(jobs):
        vmap, idx, uv = atlas[i]; src = used[vmap]; o = out[m]
        for k in ("position", "normal", "uv", "color"): o[k].append(A[m][k][src])
        o["uv1"].append(np.stack([uv[:, 0] * aw / W, (uv[:, 1] * ah + STRIP) / H], 1)); o["index"].append(idx.reshape(-1).astype(np.int64) + o["n"]); o["n"] += len(src)
    e = A["earth"]; o = out["earth"]
    for k in ("position", "normal", "uv", "color"): o[k].append(e[k])
    o["uv1"].append(ground_uv(e["position"])); o["index"].append(e["index"].astype(np.int64))
    res = {m: {k: np.concatenate(out[m][k]) for k in ("position", "normal", "uv", "color", "uv1", "index")} for m in MATS}
    # which chart each texel of the finished picture belongs to (0: none), row 0 on top: what a later smoothing must not mix across
    img = np.asarray(atlas.chart_image).astype(np.uint32); code = (img[..., 0] << 16) | (img[..., 1] << 8) | img[..., 2]; ids = np.zeros((H, W), np.uint32)
    rows = H - 1 - (STRIP + np.arange(min(ah, code.shape[0]))); ids[rows, :min(aw, code.shape[1])] = code[:len(rows), :min(aw, code.shape[1])]; ids[H - STRIP:, :] = 0xFFFFFF
    np.save(os.path.join(B, "lm_charts.npy"), ids)
    np.savez(cache, __stats=json.dumps(stats), __charts=ids, **{f"{m}/{k}": v for m, d in res.items() for k, v in d.items()})
    return res, stats


# ------------------------------------------------------------------------------------------------ the scene, as Blender holds it
def build_scene(M):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.render.threads_mode = "FIXED"; sc.render.threads = args.threads
    sc.cycles.max_bounces = 4; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 0; sc.cycles.transmission_bounces = 0; sc.cycles.transparent_max_bounces = 4
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False; sc.cycles.sample_clamp_indirect = 6.0; sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = False
    names = list(M.keys()); n_v = sum(len(M[m]["position"]) for m in names); n_t = sum(len(M[m]["index"]) for m in names) // 3
    P = np.concatenate([M[m]["position"] for m in names]); N = np.concatenate([M[m]["normal"] for m in names])
    off = np.cumsum([0] + [len(M[m]["position"]) for m in names])[:-1]
    T = np.concatenate([M[m]["index"] + o for m, o in zip(names, off)]).astype(np.int32)
    mat_of = np.concatenate([np.full(len(M[m]["index"]) // 3, i, np.int32) for i, m in enumerate(names)])
    me = bpy.data.meshes.new("Alley"); me.vertices.add(n_v); me.loops.add(n_t * 3); me.polygons.add(n_t)
    me.vertices.foreach_set("co", to_blender(P).astype(np.float32).ravel())
    me.loops.foreach_set("vertex_index", T); me.polygons.foreach_set("loop_start", np.arange(0, n_t * 3, 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(n_t, 3, np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(n_t, bool)); me.polygons.foreach_set("material_index", mat_of)
    for name, key in (("UVMap", "uv"), ("Lightmap", "uv1")):
        layer = me.uv_layers.new(name=name); layer.data.foreach_set("uv", np.concatenate([M[m][key] for m in names])[T].astype(np.float32).ravel())
    me.uv_layers["UVMap"].active_render = True
    col = me.color_attributes.new(name="Masks", type="FLOAT_COLOR", domain="CORNER"); col.data.foreach_set("color", np.concatenate([M[m]["color"] for m in names])[T].astype(np.float32).ravel())
    me.update(); me.normals_split_custom_set_from_vertices(to_blender(N).astype(np.float32).tolist())
    ob = bpy.data.objects.new("Alley", me); sc.collection.objects.link(ob)
    for m in names:
        mat = bpy.data.materials.new(m); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (*ALBEDO.get(m, (0.3, 0.3, 0.3)), 1); bsdf.inputs["Roughness"].default_value = 1.0
        for socket in ("Specular IOR Level", "Specular"):
            if socket in bsdf.inputs: bsdf.inputs[socket].default_value = 0.0
        if m in SEE_THROUGH:                                      # seen by everything but shadow rays
            out = nt.nodes["Material Output"]; mix = nt.nodes.new("ShaderNodeMixShader"); lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent")
            nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs[0]); nt.links.new(bsdf.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs["Surface"])
        tex = nt.nodes.new("ShaderNodeTexImage"); tex.name = "BakeTarget"; nt.nodes.active = tex
        me.materials.append(mat)
    # the sky
    world = bpy.data.worlds.new("Sky"); sc.world = world; world.use_nodes = True; nt = world.node_tree; bg = nt.nodes["Background"]
    env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = bpy.data.images.load(os.path.join(B, LIGHT["env"]["file"])); nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    # the key
    sun = bpy.data.lights.new("Key", "SUN"); sun.angle = np.radians(LIGHT["sun"]["angle"]); so = bpy.data.objects.new("Key", sun); sc.collection.objects.link(so)
    d = to_blender(np.array([LIGHT["sun"]["toward"]], np.float64))[0]; d /= np.linalg.norm(d)
    import mathutils
    so.rotation_euler = mathutils.Vector(d).to_track_quat("Z", "Y").to_euler()      # a sun shines along its own -Z: point +Z at where it comes from
    # the crowns of the trees: here they only shade (half of the light gets through, in patches); the page hangs its own leaves there
    crowns = None
    if side.get("canopy"):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.0); crowns = bpy.context.active_object; crowns.name = "Crowns"; base = crowns.data; first = True
        mat = bpy.data.materials.new("_crown"); mat.use_nodes = True; nt = mat.node_tree; bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Base Color"].default_value = (0.035, 0.06, 0.02, 1); bsdf.inputs["Roughness"].default_value = 1.0
        out = nt.nodes["Material Output"]; mix = nt.nodes.new("ShaderNodeMixShader"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); noise = nt.nodes.new("ShaderNodeTexNoise"); ramp_ = nt.nodes.new("ShaderNodeValToRGB"); geo = nt.nodes.new("ShaderNodeNewGeometry")
        noise.inputs["Scale"].default_value = 1.6; noise.inputs["Detail"].default_value = 3.0; ramp_.color_ramp.elements[0].position = 0.42; ramp_.color_ramp.elements[1].position = 0.58
        nt.links.new(geo.outputs["Position"], noise.inputs["Vector"]); nt.links.new(noise.outputs["Fac"], ramp_.inputs["Fac"]); nt.links.new(ramp_.outputs["Color"], mix.inputs[0]); nt.links.new(bsdf.outputs[0], mix.inputs[1]); nt.links.new(tr.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], out.inputs["Surface"])
        base.materials.append(mat); objs = []
        for c in side["canopy"]:
            o = crowns if first else bpy.data.objects.new("Crown", base); first = False
            if o is not crowns: sc.collection.objects.link(o)
            o.location = to_blender(np.array([c["center"]], np.float64))[0]; o.scale = (c["radii"][0], c["radii"][2], c["radii"][1]); objs.append(o)
        crowns = objs
    lamps = []
    for i, L in enumerate(side["lamps"]):
        pl = bpy.data.lights.new(f"Lamp{i}", "POINT"); pl.shadow_soft_size = L["radius"]; po = bpy.data.objects.new(f"Lamp{i}", pl); sc.collection.objects.link(po)
        po.location = to_blender(np.array([L["pos"]], np.float64))[0]; lamps.append((po, L))
    return sc, ob, world, so, lamps, build_probes(sc)


# ---- probes: what light there is in mid-air, for whoever walks through. A small cube at each point; each face gathers the light
# arriving from its side (the same bakes as the walls: sky, key bounce, lantern bounce, far lanterns).
PROBE = {"x": [-1.2, 0.0, 1.2], "y": [0.35, 1.3], "s": [-6.0, 46.0, 1.0], "cell": 2}


def floor_at(s):
    st = side["steps"]; foot = -st["foot"]; top = st["n"] * st["rise"]; return float(np.clip((s - foot) / (st["n"] * st["run"]), 0, 1) * top)


def build_probes(sc):
    xs, ys = PROBE["x"], PROBE["y"]; ss = np.arange(PROBE["s"][0], PROBE["s"][1] + 1e-6, PROBE["s"][2]); c = PROBE["cell"]
    wide, tall = 6 * len(xs) * len(ys) * c, len(ss) * c; e = 0.01
    faces = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (0, 0, 1), (1, 0, 0)), ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]      # +x -x +y -y +z -z, in the page's axes: normal, and two edges that turn counter-clockwise about it
    V, F, UV = [], [], []
    for k, s in enumerate(ss):
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                centre = np.array([x, floor_at(s) + y, -s])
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
    """Two facts about Blender that the bake depends on, measured rather than assumed:
    what a point light's watts mean (the radiance a white floor 1 m under a 100 W lamp sends back), and which way round the sky sits."""
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 16; sc.cycles.use_denoising = False
    def plane(name, verts):
        me = bpy.data.meshes.new(name); me.from_pydata(verts, [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(name="UVMap")
        for l, c in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = c
        ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
        mat = bpy.data.materials.new(name); mat.use_nodes = True; b = mat.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (1, 1, 1, 1); b.inputs["Roughness"].default_value = 1
        img = bpy.data.images.new(name, 8, 8, float_buffer=True); t = mat.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img; mat.node_tree.nodes.active = t; me.materials.append(mat)
        return ob, img
    def bake(ob, direct=True):
        for o in sc.collection.objects: o.select_set(False)
        ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"} if direct else {"DIRECT", "INDIRECT"}, margin=0, use_clear=True)
    floor, img = plane("floor", [(-0.05, -0.05, 0), (0.05, -0.05, 0), (0.05, 0.05, 0), (-0.05, 0.05, 0)])
    pl = bpy.data.lights.new("p", "POINT"); pl.energy = 100; pl.shadow_soft_size = 0; po = bpy.data.objects.new("p", pl); sc.collection.objects.link(po); po.location = (0, 0, 1)
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0
    bake(floor); point = float(np.array(img.pixels[:]).reshape(8, 8, 4)[..., :3].mean())
    # the sky: a panorama dark everywhere but one patch, at the direction that is our +z (towards the viewer), which is Blender's -y
    po.hide_render = True; world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1
    pano = np.zeros((64, 128, 4), np.float32); pano[..., 3] = 1; u = int(0.75 * 128); pano[24:40, u - 8:u + 8, :3] = 50       # row 0 of a Blender image is the bottom: the patch is on the horizon either way
    im = bpy.data.images.new("pano", 128, 64, float_buffer=True); im.pixels.foreach_set(pano.ravel())
    nt = world.node_tree; env = nt.nodes.new("ShaderNodeTexEnvironment"); env.image = im; nt.links.new(env.outputs["Color"], nt.nodes["Background"].inputs["Color"])
    floor.hide_render = True
    towards, i1 = plane("towards", [(-0.05, 0, -0.05), (0.05, 0, -0.05), (0.05, 0, 0.05), (-0.05, 0, 0.05)])        # counter-clockwise seen from -y in Blender: it faces our +z
    bake(towards); a = float(np.array(i1.pixels[:]).reshape(8, 8, 4)[..., :3].mean()); towards.hide_render = True
    away, i2 = plane("away", [(-0.05, 0, -0.05), (-0.05, 0, 0.05), (0.05, 0, 0.05), (0.05, 0, -0.05)])             # faces +y: our -z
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
        px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(img.size[1], img.size[0], 4)[::-1, :, :3]      # row 0 on top
        log(f"baked {name}: {img.size[0]}x{img.size[1]} at {samples} samples in {time.time() - t:.0f}s, mean {px.mean():.4f}, max {px.max():.2f}")
        # the same light, as it arrives in mid-air
        po = probes["ob"]; po.hide_render = False; ob.select_set(False); po.select_set(True); bpy.context.view_layer.objects.active = po; sc.cycles.samples = max(256, samples)
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, margin=0, use_clear=True, uv_layer="Lightmap", target="IMAGE_TEXTURES"); po.hide_render = True; po.select_set(False)
        pi = probes["img"]; q = np.empty(pi.size[0] * pi.size[1] * 4, np.float32); pi.pixels.foreach_get(q); n_s, n_x, n_y = probes["shape"]; c = PROBE["cell"]
        q = q.reshape(n_s, c, n_x, n_y, 6, c, 4)[..., :3].mean(axis=(1, 5)); probes["layers"][name] = q          # [along, across, height, face, rgb]
        return px.copy()
    def window(strength):
        b = mats["window_lit"].node_tree.nodes["Principled BSDF"]; b.inputs["Emission Color"].default_value = (*kelvin(LIGHT["window"]["kelvin"]), 1); b.inputs["Emission Strength"].default_value = strength
    full = bpy.data.images.new("LM", W, H, alpha=False, float_buffer=True); half = bpy.data.images.new("LMh", W // 2, H // 2, alpha=False, float_buffer=True)
    for im in (full, half): im.colorspace_settings.name = "Non-Color"
    k_point = CAL[0]; watts = lambda candela: candela / (np.pi * k_point)      # radiance under 1 cd at 1 m is 1/pi: what watts give that
    lum = lambda px: px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # 1. the sky and the windows
    bg.inputs["Strength"].default_value = 1.0; sun.hide_render = True; window(LIGHT["window"]["radiance"] / LIGHT["env"]["intensity"])      # (the page scales this layer by the sky's intensity; the windows ride along)
    for po, L in lamps: po.hide_render = True
    sky = run("sky", full, {"DIRECT", "INDIRECT"}, args.samples)
    # 2. the key's bounce, for a white key of strength 1
    bg.inputs["Strength"].default_value = 0.0; window(0.0); sun.hide_render = False; sun.data.energy = 1.0; sun.data.color = (1, 1, 1)
    key = lum(run("key bounce", half, {"INDIRECT"}, args.aux_samples))
    # 3. the lanterns' bounce, for white lanterns of 1 cd times each one's own strength
    sun.hide_render = True
    for po, L in lamps: po.hide_render = False; po.data.energy = watts(L["strength"]); po.data.color = (1, 1, 1)
    lamp = lum(run("lantern bounce", half, {"INDIRECT"}, args.aux_samples))
    # 4. the far lanterns' direct light
    for po, L in lamps: po.hide_render = L.get("group") != "gate"
    gate = lum(run("far lanterns", half, {"DIRECT"}, 24))
    return sky, np.stack([key, lamp, gate], -1)


def save_layer(path, img):
    """The light as baked: half floats, row 0 on top, and a picture of it to look at (square-rooted, so the dark end can be seen)."""
    import cv2
    np.save(path + ".npy", img.astype(np.float16))
    top = float(np.percentile(img, 99.7)) or 1.0
    cv2.imwrite(path + "_preview.png", (np.sqrt(np.clip(img / top, 0, 1)) * 255).astype(np.uint8)[..., ::-1])


def export(ob, path):
    for m in ob.data.materials:                                    # the bake's own nodes are not part of what is shipped
        n = m.node_tree.nodes.get("BakeTarget")
        if n: m.node_tree.nodes.remove(n)
    ob.data.uv_layers.active = ob.data.uv_layers["UVMap"]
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
    along, across = ground_knots()
    info = {"size": [W, H], "strip": STRIP, "uv": stats, "ground_uv": {"along_z": [[round(float(a), 4), int(b)] for a, b in along], "across_x": [[round(float(a), 4), int(b)] for a, b in across]}, "triangles": int(sum(len(M[m]["index"]) for m in M) // 3), "vertices": int(sum(len(M[m]["position"]) for m in M)),
            "point_light_radiance_per_watt": CAL[0], "layers": {"sky": "rgb, per unit of sky intensity", "aux": ["key bounce per unit of key", "lantern bounce per candela", "gate lanterns direct per candela"]}}
    if not args.no_bake:
        sky, aux = bake_layers(sc, ob, world, sun, lamps, M, probes)
        save_layer(os.path.join(B, "lm_sky"), sky); save_layer(os.path.join(B, "lm_aux"), aux)
        lum_ = lambda a: a @ np.array([0.2126, 0.7152, 0.0722]); P_ = probes["layers"]
        json.dump({"x": PROBE["x"], "y": PROBE["y"], "s": probes["s"], "count": list(probes["shape"]), "faces": ["+x", "-x", "+y", "-y", "+z", "-z"],
                   "sky": np.round(P_["sky"], 4).tolist(), "aux": np.round(np.stack([lum_(P_["key bounce"]), lum_(P_["lantern bounce"]), lum_(P_["far lanterns"])], -1), 4).tolist()},
                  open(os.path.join(B, "probes.json"), "w"), separators=(",", ":"))
        info["baked"] = {"samples": args.samples, "aux_samples": args.aux_samples, "sky_max": float(sky.max()), "aux_max": [float(aux[..., i].max()) for i in range(3)], "seconds": round(time.time() - t0)}
    export(ob, os.path.join(B, "alley_raw.glb")); log(f"exported alley_raw.glb ({os.path.getsize(os.path.join(B, 'alley_raw.glb')) / 1e6:.1f} MB)")
    if args.blend:                                                # the scene as Blender has it, with the light as the page will have it: for a person to open
        try:
            for po, L in lamps: po.hide_render = False; po.data.color = tuple(kelvin(L["kelvin"])); po.data.energy = LIGHT["lamp"]["candela"] * L["strength"] / (np.pi * CAL[0])
            sun.hide_render = False; sun.data.energy = LIGHT["sun"]["intensity"]; sun.data.color = tuple(kelvin(LIGHT["sun"]["kelvin"])); world.node_tree.nodes["Background"].inputs["Strength"].default_value = LIGHT["env"]["intensity"]
            for img in list(bpy.data.images):
                if img.source == "GENERATED" or not img.filepath: bpy.data.images.remove(img)      # the bake's own targets are kept as files beside this one
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(B, "alley.blend")); log(f"saved alley.blend ({os.path.getsize(os.path.join(B, 'alley.blend')) / 1e6:.1f} MB)")
        except Exception as e: log("could not save alley.blend:", e)
    json.dump(info, open(os.path.join(B, "bake.json"), "w"), indent=1); log("done")
