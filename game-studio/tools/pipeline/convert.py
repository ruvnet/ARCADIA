#!/usr/bin/env python3
"""SimReady (OpenUSD + MDL OmniPBR) -> AR-ready USDZ (UsdPreviewSurface, Y-up, metres) + GLB.

Reads the composed stage, follows NVIDIA's OmniPBR material maths (tint, roughness / metallic
influence, bump factor, DirectX-vs-OpenGL normal flag), splits UDIM tiles into plain materials,
welds the geometry, and writes a clean single-layer USD packaged as .usdz plus a matching .glb.
"""
import sys, os, json, math, struct, io, argparse, glob, re, shutil, hashlib
import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade, Sdf, Gf, Vt, UsdUtils, UsdPhysics, Kind

Image.MAX_IMAGE_PIXELS = None

OMNIPBR = dict(
    diffuse_color_constant=(0.2, 0.2, 0.2), diffuse_tint=(1.0, 1.0, 1.0), albedo_brightness=1.0, albedo_add=0.0,
    albedo_desaturation=0.0, reflection_roughness_constant=0.5, reflection_roughness_texture_influence=0.0,
    metallic_constant=0.0, metallic_texture_influence=0.0, enable_ORM_texture=False, ao_to_diffuse=0.0,
    enable_emission=False, emissive_color=(1.0, 0.1, 0.1), emissive_intensity=40.0, enable_opacity=False,
    opacity_constant=1.0, enable_opacity_texture=False, opacity_threshold=0.0, bump_factor=1.0,
    flip_tangent_u=False, flip_tangent_v=True, project_uvw=False, texture_scale=(1.0, 1.0), texture_rotate=0.0,
    texture_translate=(0.0, 0.0))
TEX_IN = ["diffuse_texture", "reflectionroughness_texture", "metallic_texture", "ORM_texture", "ao_texture",
          "emissive_color_texture", "emissive_mask_texture", "opacity_texture", "normalmap_texture"]


def log(*a):
    print(*a, file=sys.stderr)


def tup(v):
    if v is None:
        return None
    try:
        return tuple(round(float(x), 6) for x in v)
    except TypeError:
        return round(float(v), 6)


def asset_path(attr):
    """Absolute path for an asset-valued attribute (keeps a <UDIM> token)."""
    v = attr.Get()
    if not isinstance(v, Sdf.AssetPath) or not v.path:
        return None
    if v.resolvedPath:
        return os.path.normpath(v.resolvedPath)
    try:
        for spec in attr.GetPropertyStack(Usd.TimeCode.Default()):
            base = os.path.dirname(spec.layer.realPath)
            cand = os.path.normpath(os.path.join(base, v.path))
            if glob.glob(cand.replace("<UDIM>", "[0-9][0-9][0-9][0-9]")):
                return cand
    except Exception:
        pass
    return None


def shader_inputs(shader_prim):
    out = {}
    for i in UsdShade.Shader(shader_prim).GetInputs():
        v = i.Get()
        out[i.GetBaseName()] = asset_path(i.GetAttr()) if isinstance(v, Sdf.AssetPath) else v
    return out


def resolve_material(mat_prim):
    """-> canonical, hashable description of how the surface should look."""
    if not mat_prim or not mat_prim.IsValid():
        return dict(type="pbr", color=(0.5, 0.5, 0.5), rough_const=0.6, metal_const=0.0, name="default")
    mdl = None
    preview = None
    for ch in Usd.PrimRange(mat_prim, Usd.TraverseInstanceProxies(Usd.PrimAllPrimsPredicate)):
        if ch.GetTypeName() != "Shader":
            continue
        sid = UsdShade.Shader(ch).GetIdAttr().Get() or ""
        sub = ch.GetAttribute("info:mdl:sourceAsset:subIdentifier").Get() or ""
        if sid.startswith("mdl:") or sub:
            mdl = (sub or sid[4:], shader_inputs(ch))
        elif sid == "UsdPreviewSurface":
            preview = shader_inputs(ch)
    name = mat_prim.GetName()
    if mdl and mdl[0].startswith("OmniGlass"):
        i = mdl[1]
        return dict(type="glass", name=name, color=tup(i.get("glass_color", (1, 1, 1))),
                    ior=tup(i.get("glass_ior", 1.491)), rough_const=max(tup(i.get("frosting_roughness", 0.0)), 0.04))
    if mdl and mdl[0].startswith("OmniPBR"):
        i = dict(OMNIPBR)
        i.update({k: v for k, v in mdl[1].items() if v is not None})
        tex = {k: mdl[1].get(k) for k in TEX_IN}
        orm = bool(i["enable_ORM_texture"]) and tex["ORM_texture"]
        spec = dict(
            type="pbr", name=name,
            albedo_tex=tex["diffuse_texture"], color=tup(i["diffuse_color_constant"]), tint=tup(i["diffuse_tint"]),
            brightness=tup(i["albedo_brightness"]), add=tup(i["albedo_add"]), desat=tup(i["albedo_desaturation"]),
            orm_tex=tex["ORM_texture"] if orm else None,
            rough_tex=None if orm else tex["reflectionroughness_texture"],
            metal_tex=None if orm else tex["metallic_texture"], ao_tex=None if orm else tex["ao_texture"],
            rough_const=tup(i["reflection_roughness_constant"]), rough_infl=tup(i["reflection_roughness_texture_influence"]),
            metal_const=tup(i["metallic_constant"]), metal_infl=tup(i["metallic_texture_influence"]),
            ao_to_diffuse=tup(i["ao_to_diffuse"]),
            normal_tex=tex["normalmap_texture"], bump=tup(i["bump_factor"]),
            flip_u=bool(i["flip_tangent_u"]), flip_v=bool(i["flip_tangent_v"]),
            emissive=tup(i["emissive_color"]) if i["enable_emission"] else None,
            emissive_intensity=tup(i["emissive_intensity"]) if i["enable_emission"] else 0.0,
            opacity=tup(i["opacity_constant"]) if i["enable_opacity"] else 1.0,
            uv_scale=tup(i["texture_scale"]), uv_rot=tup(i["texture_rotate"]), uv_trans=tup(i["texture_translate"]),
            project_uvw=bool(i["project_uvw"]))
        return spec
    if preview:
        return dict(type="pbr", name=name, color=tup(preview.get("diffuseColor") or (0.5, 0.5, 0.5)),
                    rough_const=tup(preview.get("roughness") or 0.5), metal_const=tup(preview.get("metallic") or 0.0),
                    opacity=tup(preview.get("opacity") or 1.0))
    return dict(type="pbr", color=(0.5, 0.5, 0.5), rough_const=0.6, metal_const=0.0, name=name)


def spec_key(spec):
    return json.dumps({k: v for k, v in spec.items() if k != "name"}, sort_keys=True)


def uses_udim(spec):
    return any(isinstance(v, str) and "<UDIM>" in v for v in spec.values())


def has_textures(spec):
    return any(spec.get(k) for k in ("albedo_tex", "orm_tex", "rough_tex", "metal_tex", "ao_tex", "normal_tex"))


# ----------------------------------------------------------------------------- geometry
def triangulate(counts):
    """fan-triangulate; returns (corner index triples, face index per triangle)."""
    counts = np.asarray(counts, np.int64)
    start = np.concatenate([[0], np.cumsum(counts)[:-1]])
    tris, faces = [], []
    for k in range(1, int(counts.max()) - 1 if len(counts) else 0):
        m = counts > k + 1
        s = start[m]
        tris.append(np.stack([s, s + k, s + k + 1], 1))
        faces.append(np.nonzero(m)[0])
    if not tris:
        return np.zeros((0, 3), np.int64), np.zeros((0,), np.int64)
    return np.concatenate(tris), np.concatenate(faces)


def extract(stage):
    """-> list of chunks: dict(P (T,3,3), N (T,3,3), UV (T,3,2), spec, double_sided), in stage space."""
    chunks, mat_cache = [], {}

    def mat_spec(prim):
        mat = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]
        p = mat.GetPrim() if mat else None
        k = str(p.GetPath()) if p else None
        if k not in mat_cache:
            mat_cache[k] = resolve_material(p)
        return mat_cache[k]

    for prim in Usd.PrimRange(stage.GetPseudoRoot(), Usd.TraverseInstanceProxies(Usd.PrimDefaultPredicate)):
        if prim.GetTypeName() != "Mesh":
            continue
        img = UsdGeom.Imageable(prim)
        if img.ComputePurpose() not in ("default", "render") or img.ComputeVisibility() == "invisible":
            continue
        mesh = UsdGeom.Mesh(prim)
        pts = np.array(mesh.GetPointsAttr().Get(), np.float64)
        counts = np.array(mesh.GetFaceVertexCountsAttr().Get(), np.int64)
        idx = np.array(mesh.GetFaceVertexIndicesAttr().Get(), np.int64)
        if len(pts) == 0 or len(counts) == 0:
            continue
        M = np.array(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(Usd.TimeCode.Default()))
        A = M[:3, :3]
        pw = pts @ A + M[3, :3]
        tri, tface = triangulate(counts)                     # corner indices
        flip = (mesh.GetOrientationAttr().Get() == "leftHanded") != (np.linalg.det(A) < 0)
        if flip:
            tri = tri[:, [0, 2, 1]]
        P = pw[idx[tri]]
        # normals
        pvapi = UsdGeom.PrimvarsAPI(prim)
        nrm, ninterp = None, None
        if pvapi.HasPrimvar("normals"):
            pv = pvapi.GetPrimvar("normals")
            nrm, ninterp = np.array(pv.ComputeFlattened(), np.float64), pv.GetInterpolation()
        elif mesh.GetNormalsAttr().Get() is not None:
            nrm, ninterp = np.array(mesh.GetNormalsAttr().Get(), np.float64), mesh.GetNormalsInterpolation()
        if nrm is not None and len(nrm):
            if ninterp == "faceVarying" and len(nrm) == len(idx):
                N = nrm[tri]
            elif ninterp in ("vertex", "varying") and len(nrm) == len(pts):
                N = nrm[idx[tri]]
            elif ninterp == "uniform" and len(nrm) == len(counts):
                N = np.repeat(nrm[tface][:, None, :], 3, 1)
            else:
                nrm = None
        if nrm is None or not len(nrm):
            fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
            acc = np.zeros_like(pw)
            for c in range(3):
                np.add.at(acc, idx[tri[:, c]], fn)
            acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-20)
            N = acc[idx[tri]]
        else:
            N = N @ np.linalg.inv(A).T
            N = N / np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-20)
        # uvs
        UV = np.zeros((len(tri), 3, 2))
        if pvapi.HasPrimvar("st"):
            pv = pvapi.GetPrimvar("st")
            st, sinterp = np.array(pv.ComputeFlattened(), np.float64), pv.GetInterpolation()
            if sinterp == "faceVarying" and len(st) == len(idx):
                UV = st[tri]
            elif sinterp in ("vertex", "varying") and len(st) == len(pts):
                UV = st[idx[tri]]
        # materials per face
        default = mat_spec(prim)
        fspec = np.zeros(len(counts), np.int64)
        specs = [default]
        for sub in UsdShade.MaterialBindingAPI(prim).GetMaterialBindSubsets():
            ids = np.array(sub.GetIndicesAttr().Get() or [], np.int64)
            if len(ids):
                specs.append(mat_spec(sub.GetPrim()))
                fspec[ids] = len(specs) - 1
        ds = bool(mesh.GetDoubleSidedAttr().Get())
        tspec = fspec[tface]
        for si, sp in enumerate(specs):
            m = tspec == si
            if m.any():
                chunks.append(dict(P=P[m], N=N[m], UV=UV[m], spec=sp, double_sided=ds, prim=str(prim.GetPath())))
    return chunks


def group_chunks(chunks):
    """merge chunks by look (+ UDIM tile); bake MDL uv transform into the uvs."""
    groups = {}
    for c in chunks:
        sp = c["spec"]
        UV = c["UV"]
        if sp.get("uv_scale") not in (None, (1.0, 1.0)) or sp.get("uv_rot") not in (None, 0.0) or sp.get("uv_trans") not in (None, (0.0, 0.0)):
            s, r, t = sp.get("uv_scale") or (1, 1), math.radians(sp.get("uv_rot") or 0.0), sp.get("uv_trans") or (0, 0)
            u, v = UV[..., 0] * s[0], UV[..., 1] * s[1]
            UV = np.stack([u * math.cos(r) - v * math.sin(r) + t[0], u * math.sin(r) + v * math.cos(r) + t[1]], -1)
            log("  note: baked a material uv transform", s, sp.get("uv_rot"), t)
        if sp.get("project_uvw"):
            log("  WARNING: material uses projected uvs (not reproduced):", sp.get("name"))
        key = spec_key(sp)
        if uses_udim(sp):
            cen = UV.mean(1)
            tu, tv = np.floor(cen[:, 0] + 1e-9).astype(int), np.floor(cen[:, 1] + 1e-9).astype(int)
            tile = 1001 + tu + 10 * tv
            for t in np.unique(tile):
                m = tile == t
                off = np.array([tu[m][0], tv[m][0]], np.float64)
                g = groups.setdefault((key, int(t)), dict(P=[], N=[], UV=[], spec=sp, tile=int(t), double_sided=False))
                g["P"].append(c["P"][m]); g["N"].append(c["N"][m]); g["UV"].append(UV[m] - off)
                g["double_sided"] |= c["double_sided"]
        else:
            g = groups.setdefault((key, None), dict(P=[], N=[], UV=[], spec=sp, tile=None, double_sided=False))
            g["P"].append(c["P"]); g["N"].append(c["N"]); g["UV"].append(UV)
            g["double_sided"] |= c["double_sided"]
    out = []
    for g in groups.values():
        g["P"], g["N"], g["UV"] = np.concatenate(g["P"]), np.concatenate(g["N"]), np.concatenate(g["UV"])
        out.append(g)
    out.sort(key=lambda g: -len(g["P"]))
    return out


def weld(g):
    T = len(g["P"])
    P, N, UV = g["P"].reshape(T * 3, 3), g["N"].reshape(T * 3, 3), g["UV"].reshape(T * 3, 2)
    q = np.concatenate([np.round(P * 1e5), np.round(N * 512), np.round(UV * 16384)], 1).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    g["pos"], g["nrm"], g["uv"] = P[first].astype(np.float32), N[first].astype(np.float32), UV[first].astype(np.float32)
    g["idx"] = np.asarray(inv).reshape(-1).reshape(T, 3).astype(np.uint32)
    # drop degenerate triangles
    i = g["idx"]
    ok = (i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])
    g["idx"] = i[ok]
    del g["P"], g["N"], g["UV"]


# ----------------------------------------------------------------------------- textures
def srgb_to_lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def load_rgb(path, tile, maxsize):
    p = path.replace("<UDIM>", str(tile)) if tile else path
    if not os.path.exists(p):
        log("  WARNING: missing texture", p)
        return None
    im = Image.open(p)
    if im.mode not in ("RGB", "RGBA", "L"):
        im = im.convert("RGB") if "I" not in im.mode else im.point(lambda x: x / 256).convert("RGB")
    im = im.convert("RGB")
    if max(im.size) > maxsize:
        s = maxsize / max(im.size)
        im = im.resize((max(1, round(im.size[0] * s)), max(1, round(im.size[1] * s))), Image.LANCZOS)
    return im


def bake(spec, tile, sizes, cache):
    """-> dict with PIL images / constants for one material instance."""
    key = (spec_key(spec), tile)
    if key in cache:
        return cache[key]
    out = dict(albedo=None, orm=None, normal=None, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, opacity=1.0,
               emissive=None, has_ao=False, ior=1.5)
    if spec["type"] == "glass":
        out.update(color=spec["color"], rough=spec["rough_const"], metal=0.0, opacity=sizes["glass_opacity"], ior=spec.get("ior", 1.5))
        cache[key] = out
        return out
    out["opacity"] = spec.get("opacity", 1.0)
    out["rough"], out["metal"] = spec.get("rough_const", 0.5), spec.get("metal_const", 0.0)
    tint = np.array(spec.get("tint") or (1, 1, 1), np.float32)
    # albedo
    im = load_rgb(spec["albedo_tex"], tile, sizes["albedo"]) if spec.get("albedo_tex") else None
    if im is not None:
        plain = (spec.get("tint") in (None, (1.0, 1.0, 1.0)) and spec.get("brightness", 1.0) == 1.0 and spec.get("add", 0.0) == 0.0
                 and spec.get("desat", 0.0) == 0.0 and spec.get("ao_to_diffuse", 0.0) == 0.0)
        if not plain:
            a = srgb_to_lin(np.asarray(im, np.float32) / 255.0) * spec.get("brightness", 1.0) + spec.get("add", 0.0)
            if spec.get("desat", 0.0):
                mono = (a * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
                a = a + (mono - a) * spec["desat"]
            a = a * tint
            if spec.get("ao_to_diffuse", 0.0) and spec.get("orm_tex"):
                ao = load_rgb(spec["orm_tex"], tile, max(im.size))
                if ao is not None:
                    aoa = np.asarray(ao.resize(im.size, Image.BILINEAR), np.float32)[..., :1] / 255.0
                    a = a * (1 + (aoa - 1) * spec["ao_to_diffuse"])
            im = Image.fromarray((lin_to_srgb(a) * 255 + 0.5).astype(np.uint8))
        out["albedo"], out["color"] = im, (1.0, 1.0, 1.0)
    else:
        out["color"] = tuple(float(x) for x in np.array(spec.get("color") or (0.5, 0.5, 0.5), np.float32) * tint)
    # occlusion / roughness / metallic
    if spec.get("orm_tex"):
        o = load_rgb(spec["orm_tex"], tile, sizes["orm"])
        if o is not None:
            a = np.asarray(o, np.float32) / 255.0
            r = a[..., 0]
            g = spec["rough_const"] + (a[..., 1] - spec["rough_const"]) * spec["rough_infl"]
            b = spec["metal_const"] + (a[..., 2] - spec["metal_const"]) * spec["metal_infl"]
            out["has_ao"] = float(r.mean()) > 0.08 and float(r.std()) > 0.004
            if not out["has_ao"]:
                r = np.ones_like(r)
            if float(g.std()) < 1e-4 and float(b.std()) < 1e-4 and not out["has_ao"]:
                out["rough"], out["metal"] = float(g.mean()), float(b.mean())
            else:
                out["orm"] = Image.fromarray((np.clip(np.stack([r, g, b], -1), 0, 1) * 255 + 0.5).astype(np.uint8))
                out["rough"], out["metal"] = 1.0, 1.0
    elif spec.get("rough_tex") or spec.get("metal_tex") or spec.get("ao_tex"):
        ref = None
        chans = []
        for tex, const, infl in ((spec.get("ao_tex"), 1.0, 1.0), (spec.get("rough_tex"), spec["rough_const"], spec["rough_infl"]),
                                 (spec.get("metal_tex"), spec["metal_const"], spec["metal_infl"])):
            t = load_rgb(tex, tile, sizes["orm"]) if tex else None
            if t is not None:
                ref = ref or t.size
                c = np.asarray(t.resize(ref, Image.BILINEAR), np.float32)[..., 0] / 255.0
                chans.append(const + (c - const) * infl)
            else:
                chans.append(const)
        if ref:
            full = [c if isinstance(c, np.ndarray) else np.full((ref[1], ref[0]), c, np.float32) for c in chans]
            out["orm"] = Image.fromarray((np.clip(np.stack(full, -1), 0, 1) * 255 + 0.5).astype(np.uint8))
            out["has_ao"], out["rough"], out["metal"] = bool(spec.get("ao_tex")), 1.0, 1.0
    # normal
    if spec.get("normal_tex") and spec.get("bump", 1.0) > 0.0:
        n = load_rgb(spec["normal_tex"], tile, sizes["normal"])
        if n is not None:
            a = np.asarray(n, np.float32) / 127.5 - 1.0
            if spec.get("flip_u"):
                a[..., 0] = -a[..., 0]
            if spec.get("flip_v"):                      # NVIDIA: "true for dx, false for opengl"
                a[..., 1] = -a[..., 1]
            a[..., :2] *= spec.get("bump", 1.0)
            a[..., 2] = np.maximum(a[..., 2], 0.05)
            a /= np.linalg.norm(a, axis=-1, keepdims=True)
            if float(np.abs(a[..., :2]).max()) > 0.012:
                out["normal"] = Image.fromarray(np.clip(a * 127.5 + 127.5 + 0.5, 0, 255).astype(np.uint8))
    if spec.get("emissive"):
        out["emissive"] = spec["emissive"]
    cache[key] = out
    return out


def jpeg_bytes(im, q, maxsize=None, sub=None):
    if maxsize and max(im.size) > maxsize:
        s = maxsize / max(im.size)
        im = im.resize((max(1, round(im.size[0] * s)), max(1, round(im.size[1] * s))), Image.LANCZOS)
    b = io.BytesIO()
    kw = dict(quality=q, optimize=False)
    if sub is not None:
        kw["subsampling"] = sub
    im.save(b, "JPEG", **kw)
    return b.getvalue()


# ----------------------------------------------------------------------------- writers
def write_usdz(path, name, groups, baked, meta, q):
    build = path + ".build"
    shutil.rmtree(build, ignore_errors=True)
    os.makedirs(os.path.join(build, "textures"))
    usdc = os.path.join(build, name + ".usdc")
    stage = Usd.Stage.CreateNew(usdc)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/" + name)
    stage.SetDefaultPrim(root.GetPrim())
    Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
    stage.GetRootLayer().customLayerData = dict(creator="simready-to-ar converter", source=meta)
    stage.GetRootLayer().comment = meta.get("attribution", "")
    UsdGeom.Scope.Define(stage, f"/{name}/Materials")
    texfiles = {}

    def tex_file(im, tag, q_, sub=None):
        k = hashlib.sha1(im.tobytes()).hexdigest() + tag
        if k not in texfiles:
            fn = f"textures/{tag}_{len(texfiles)}.jpg"
            with open(os.path.join(build, fn), "wb") as f:
                f.write(jpeg_bytes(im, q_, sub=sub))
            texfiles[k] = fn
        return texfiles[k]

    for gi, g in enumerate(groups):
        b = baked[gi]
        mp = f"/{name}/Materials/M{gi}"
        mat = UsdShade.Material.Define(stage, mp)
        pbr = UsdShade.Shader.Define(stage, mp + "/PBR")
        pbr.CreateIdAttr("UsdPreviewSurface")
        pbr.CreateInput("useSpecularWorkflow", Sdf.ValueTypeNames.Int).Set(0)
        pbr.CreateInput("ior", Sdf.ValueTypeNames.Float).Set(float(b["ior"]))
        mat.CreateSurfaceOutput().ConnectToSource(pbr.ConnectableAPI(), "surface")
        need_uv = b["albedo"] is not None or b["orm"] is not None or b["normal"] is not None
        if need_uv:
            rd = UsdShade.Shader.Define(stage, mp + "/st")
            rd.CreateIdAttr("UsdPrimvarReader_float2")
            rd.CreateInput("varname", Sdf.ValueTypeNames.String).Set("st")
            rd.CreateOutput("result", Sdf.ValueTypeNames.Float2)

        def tex(node, fn, cs, scale=None, bias=None):
            t = UsdShade.Shader.Define(stage, mp + "/" + node)
            t.CreateIdAttr("UsdUVTexture")
            t.CreateInput("file", Sdf.ValueTypeNames.Asset).Set(Sdf.AssetPath(fn))
            t.CreateInput("st", Sdf.ValueTypeNames.Float2).ConnectToSource(rd.ConnectableAPI(), "result")
            t.CreateInput("wrapS", Sdf.ValueTypeNames.Token).Set("repeat")
            t.CreateInput("wrapT", Sdf.ValueTypeNames.Token).Set("repeat")
            t.CreateInput("sourceColorSpace", Sdf.ValueTypeNames.Token).Set(cs)
            if scale:
                t.CreateInput("scale", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(*scale))
                t.CreateInput("bias", Sdf.ValueTypeNames.Float4).Set(Gf.Vec4f(*bias))
            return t

        if b["albedo"] is not None:
            t = tex("Albedo", tex_file(b["albedo"], "albedo", q["albedo"]), "sRGB")
            t.CreateOutput("rgb", Sdf.ValueTypeNames.Float3)
            pbr.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).ConnectToSource(t.ConnectableAPI(), "rgb")
        else:
            pbr.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*[float(x) for x in b["color"]]))
        if b["orm"] is not None:
            t = tex("ORM", tex_file(b["orm"], "orm", q["orm"]), "raw")
            for ch in "rgb":
                t.CreateOutput(ch, Sdf.ValueTypeNames.Float)
            pbr.CreateInput("roughness", Sdf.ValueTypeNames.Float).ConnectToSource(t.ConnectableAPI(), "g")
            pbr.CreateInput("metallic", Sdf.ValueTypeNames.Float).ConnectToSource(t.ConnectableAPI(), "b")
            if b["has_ao"]:
                pbr.CreateInput("occlusion", Sdf.ValueTypeNames.Float).ConnectToSource(t.ConnectableAPI(), "r")
        else:
            pbr.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(float(b["rough"]))
            pbr.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(float(b["metal"]))
        if b["normal"] is not None:
            t = tex("Normal", tex_file(b["normal"], "normal", q["normal"], sub=0), "raw", (2, 2, 2, 2), (-1, -1, -1, -1))
            t.CreateOutput("rgb", Sdf.ValueTypeNames.Float3)
            pbr.CreateInput("normal", Sdf.ValueTypeNames.Normal3f).ConnectToSource(t.ConnectableAPI(), "rgb")
        if b["opacity"] < 1.0:
            pbr.CreateInput("opacity", Sdf.ValueTypeNames.Float).Set(float(b["opacity"]))
        if b["emissive"]:
            pbr.CreateInput("emissiveColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*b["emissive"]))
        pbr.CreateOutput("surface", Sdf.ValueTypeNames.Token)

        mesh = UsdGeom.Mesh.Define(stage, f"/{name}/Mesh_{gi}")
        mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(g["pos"])))
        mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(g["idx"]), 3, np.int32)))
        mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.ascontiguousarray(g["idx"].reshape(-1).astype(np.int32))))
        mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(g["nrm"])))
        mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        mesh.CreateDoubleSidedAttr(bool(g["double_sided"]))
        mn, mx = g["pos"].min(0), g["pos"].max(0)
        mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*[float(x) for x in mn]), Gf.Vec3f(*[float(x) for x in mx])]))
        if need_uv:
            pv = UsdGeom.PrimvarsAPI(mesh.GetPrim()).CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
            pv.Set(Vt.Vec2fArray.FromNumpy(np.ascontiguousarray(g["uv"])))
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    stage.GetRootLayer().Save()
    if os.path.exists(path):
        os.remove(path)
    ok = UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(usdc), path)
    if not ok or not os.path.exists(path):
        ok = UsdUtils.CreateNewUsdzPackage(Sdf.AssetPath(usdc), path)
    return ok, build


def write_glb(path, name, groups, baked, meta, q, maxtex):
    binbuf = bytearray()
    views, accessors, images, textures, materials, prims = [], [], [], [], [], []
    texcache = {}

    def add_view(data, target=None):
        while len(binbuf) % 4:
            binbuf.append(0)
        v = dict(buffer=0, byteOffset=len(binbuf), byteLength=len(data))
        if target:
            v["target"] = target
        binbuf.extend(data)
        views.append(v)
        return len(views) - 1

    def add_tex(im, q_, sub=None):
        k = hashlib.sha1(im.tobytes()).hexdigest()
        if k not in texcache:
            images.append(dict(bufferView=add_view(jpeg_bytes(im, q_, maxtex, sub)), mimeType="image/jpeg"))
            textures.append(dict(source=len(images) - 1, sampler=0))
            texcache[k] = len(textures) - 1
        return texcache[k]

    for gi, g in enumerate(groups):
        b = baked[gi]
        pm = dict(baseColorFactor=[float(b["color"][0]), float(b["color"][1]), float(b["color"][2]), float(b["opacity"])],
                  metallicFactor=float(b["metal"]), roughnessFactor=float(b["rough"]))
        m = dict(name=f"M{gi}", pbrMetallicRoughness=pm, doubleSided=bool(g["double_sided"]))
        if b["albedo"] is not None:
            pm["baseColorTexture"] = dict(index=add_tex(b["albedo"], q["albedo"]))
        if b["orm"] is not None:
            t = add_tex(b["orm"], q["orm"])
            pm["metallicRoughnessTexture"] = dict(index=t)
            if b["has_ao"]:
                m["occlusionTexture"] = dict(index=t)
        if b["normal"] is not None:
            m["normalTexture"] = dict(index=add_tex(b["normal"], q["normal"], 0))
        if b["opacity"] < 1.0:
            m["alphaMode"] = "BLEND"
        if b["emissive"]:
            m["emissiveFactor"] = [float(x) for x in b["emissive"]]
        materials.append(m)
        pos, nrm = g["pos"], g["nrm"]
        uv = g["uv"].copy()
        uv[:, 1] = 1.0 - uv[:, 1]
        attrs = {}
        for nm, arr, typ in (("POSITION", pos, "VEC3"), ("NORMAL", nrm, "VEC3"), ("TEXCOORD_0", uv, "VEC2")):
            acc = dict(bufferView=add_view(np.ascontiguousarray(arr, np.float32).tobytes(), 34962), componentType=5126, count=len(arr), type=typ)
            if nm == "POSITION":
                acc["min"], acc["max"] = [float(x) for x in arr.min(0)], [float(x) for x in arr.max(0)]
            accessors.append(acc)
            attrs[nm] = len(accessors) - 1
        idx = g["idx"].reshape(-1)
        small = len(pos) < 65536
        accessors.append(dict(bufferView=add_view(idx.astype(np.uint16 if small else np.uint32).tobytes(), 34963),
                              componentType=5123 if small else 5125, count=len(idx), type="SCALAR"))
        prims.append(dict(attributes=attrs, indices=len(accessors) - 1, material=gi))
    while len(binbuf) % 4:
        binbuf.append(0)
    doc = dict(asset=dict(version="2.0", generator="simready-to-ar converter", copyright=meta.get("attribution", "")),
               scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name=name, extras=meta)],
               meshes=[dict(name=name, primitives=prims)], materials=materials, accessors=accessors, bufferViews=views,
               buffers=[dict(byteLength=len(binbuf))])
    if textures:
        doc.update(textures=textures, images=images, samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)])
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binbuf)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binbuf), 0x004E4942)); f.write(binbuf)


def read_glb_geometry(path):
    """-> {material name: (pos, nrm, uv[v up], idx)} from a float (unquantized) GLB."""
    with open(path, "rb") as f:
        magic, ver, total = struct.unpack("<III", f.read(12))
        jl, jt = struct.unpack("<II", f.read(8)); doc = json.loads(f.read(jl))
        bl, bt = struct.unpack("<II", f.read(8)); blob = f.read(bl)
    CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def acc(i):
        a = doc["accessors"][i]; v = doc["bufferViews"][a["bufferView"]]
        dt, nc = np.dtype(CT[a["componentType"]]), NC[a["type"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0); stride = v.get("byteStride") or dt.itemsize * nc
        if stride == dt.itemsize * nc:
            arr = np.frombuffer(blob, dt, a["count"] * nc, off).reshape(a["count"], nc)
        else:
            raw = np.frombuffer(blob, np.uint8, stride * a["count"], off).reshape(a["count"], stride)
            arr = raw[:, :dt.itemsize * nc].copy().view(dt).reshape(a["count"], nc)
        assert not a.get("normalized") and a["componentType"] in (5126, 5123, 5125, 5121), "quantized output not expected"
        return arr
    for n in doc.get("nodes", []):
        assert not any(k in n for k in ("matrix", "translation", "rotation", "scale")), "unexpected node transform"
    out = {}
    for m in doc["meshes"]:
        for pr in m["primitives"]:
            name = doc["materials"][pr["material"]]["name"]
            pos, nrm, uv = acc(pr["attributes"]["POSITION"]), acc(pr["attributes"]["NORMAL"]), acc(pr["attributes"]["TEXCOORD_0"])
            idx = acc(pr["indices"]).reshape(-1, 3).astype(np.uint32)
            uv = uv.astype(np.float32).copy(); uv[:, 1] = 1.0 - uv[:, 1]
            if name in out:
                p0, n0, u0, i0 = out[name]
                out[name] = (np.concatenate([p0, pos]), np.concatenate([n0, nrm]), np.concatenate([u0, uv]), np.concatenate([i0, idx + len(p0)]))
            else:
                out[name] = (pos.astype(np.float32), nrm.astype(np.float32), uv, idx)
    return out


def simplify(groups, ratio, tmpdir, gltfpack):
    import subprocess
    dummy = Image.new("RGB", (4, 4), (128, 128, 128))        # a texture reference keeps gltfpack from dropping the uvs
    blank = [dict(albedo=dummy, orm=None, normal=None, color=(1, 1, 1), rough=1.0, metal=0.0, opacity=1.0, emissive=None, has_ao=False, ior=1.5) for _ in groups]
    a, b = os.path.join(tmpdir, "_geo_in.glb"), os.path.join(tmpdir, "_geo_out.glb")
    write_glb(a, "geo", groups, blank, {}, dict(albedo=80, orm=80, normal=80), 64)
    r = subprocess.run([gltfpack, "-i", a, "-o", b, "-si", str(ratio), "-slb", "-noq", "-km", "-kn", "-ke"], capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(b):
        log("  simplify failed:", r.stderr[-300:]); return False
    geo = read_glb_geometry(b)
    before = sum(len(g["idx"]) for g in groups)
    for gi, g in enumerate(groups):
        if f"M{gi}" in geo:
            g["pos"], g["nrm"], g["uv"], g["idx"] = geo[f"M{gi}"]
            n = np.linalg.norm(g["nrm"], axis=1, keepdims=True); g["nrm"] = (g["nrm"] / np.maximum(n, 1e-12)).astype(np.float32)
        else:
            log("  note: group", gi, "vanished in simplification"); g["idx"] = g["idx"][:0]
    log(f"  simplified {before} -> {sum(len(g['idx']) for g in groups)} triangles")
    os.remove(a); os.remove(b)
    return True


# ----------------------------------------------------------------------------- physics / semantics report
def describe(stage):
    root = stage.GetDefaultPrim()
    md = stage.GetRootLayer().customLayerData.get("SimReady_Metadata", {})
    info = dict(mass_kg=md.get("mass"), rigid_bodies=md.get("rigid_body_count"), wikidata_qcode=md.get("qcode"))
    for a in root.GetAttributes():
        if a.GetName() == "semantics:labels:wikidata_class":
            v = a.Get()
            info["wikidata_class"] = list(v)[0] if v else None
    bodies, joints, pmats = [], {}, []
    for p in Usd.PrimRange(stage.GetPseudoRoot(), Usd.TraverseInstanceProxies(Usd.PrimDefaultPredicate)):
        t = p.GetTypeName()
        if t.startswith("Physics") and "Joint" in t:
            joints[t.replace("Physics", "")] = joints.get(t.replace("Physics", ""), 0) + 1
        if p.HasAPI(UsdPhysics.RigidBodyAPI):
            bodies.append(p.GetName())
        if p.HasAPI(UsdPhysics.MaterialAPI):
            m = UsdPhysics.MaterialAPI(p)
            pmats.append(dict(name=p.GetName(), static_friction=m.GetStaticFrictionAttr().Get(), dynamic_friction=m.GetDynamicFrictionAttr().Get(),
                              restitution=m.GetRestitutionAttr().Get(), density=m.GetDensityAttr().Get()))
        if p.HasAPI(UsdPhysics.MeshCollisionAPI):
            info.setdefault("collision_approximations", set()).add(UsdPhysics.MeshCollisionAPI(p).GetApproximationAttr().Get())
    info["collision_approximations"] = sorted(x for x in info.get("collision_approximations", []) if x)
    info["rigid_body_prims"], info["joints"], info["physics_materials"] = len(bodies), joints, pmats
    return info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root_usd"); ap.add_argument("out_dir"); ap.add_argument("name")
    ap.add_argument("--albedo", type=int, default=2048); ap.add_argument("--normal", type=int, default=1024)
    ap.add_argument("--orm", type=int, default=1024); ap.add_argument("--web", type=int, default=1024)
    ap.add_argument("--glass-opacity", type=float, default=0.25)
    ap.add_argument("--asset-id", default="")
    ap.add_argument("--simplify", type=float, default=1.0); ap.add_argument("--gltfpack", default=os.environ.get("ARCADIA_GLTFPACK") or shutil.which("gltfpack") or "gltfpack")
    a = ap.parse_args()
    os.makedirs(a.out_dir, exist_ok=True)
    stage = Usd.Stage.Open(a.root_usd)
    mpu, up = UsdGeom.GetStageMetersPerUnit(stage), UsdGeom.GetStageUpAxis(stage)
    chunks = extract(stage)
    groups = group_chunks(chunks)
    # stage space -> metres, Y up, resting on the ground, centred
    R = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], np.float64) if up == "Z" else np.eye(3)   # row-vector: (x,y,z)->(x,z,-y)
    for g in groups:
        g["P"] = (g["P"] * mpu) @ R
        g["N"] = g["N"] @ R
    allp = np.concatenate([g["P"].reshape(-1, 3) for g in groups])
    mn, mx = allp.min(0), allp.max(0)
    off = np.array([-(mn[0] + mx[0]) / 2, -mn[1], -(mn[2] + mx[2]) / 2])
    for g in groups:
        g["P"] = g["P"] + off
        weld(g)
    dims = (mx - mn)
    sizes = dict(albedo=a.albedo, normal=a.normal, orm=a.orm, glass_opacity=a.glass_opacity)
    cache, baked = {}, []
    for g in groups:
        baked.append(bake(g["spec"], g["tile"], sizes, cache))
    tris_source = int(sum(len(g["idx"]) for g in groups))
    if a.simplify < 0.999:
        simplify(groups, a.simplify, a.out_dir, a.gltfpack)
        keep = [i for i, g in enumerate(groups) if len(g["idx"])]
        groups, baked = [groups[i] for i in keep], [baked[i] for i in keep]
    phys = describe(stage)
    meta = dict(asset=a.asset_id, dataset="nvidia/simready-assets",
                attribution="NVIDIA SimReady Assets (nvidia/simready-assets on Hugging Face), (c) NVIDIA Corporation, CC BY 4.0. Converted for AR; materials rebuilt from OmniPBR.",
                mass_kg=phys.get("mass_kg"), wikidata_class=phys.get("wikidata_class"), wikidata_qcode=phys.get("wikidata_qcode"))
    meta = {k: v for k, v in meta.items() if v is not None}
    q = dict(albedo=90, orm=88, normal=92)
    usdz = os.path.join(a.out_dir, a.name + ".usdz")
    ok, build = write_usdz(usdz, a.name, groups, baked, meta, q)
    glb = os.path.join(a.out_dir, a.name + ".glb")
    write_glb(glb, a.name, groups, baked, meta, dict(albedo=84, orm=82, normal=88), a.web)
    rep = dict(name=a.name, asset=a.asset_id, usdz_ok=bool(ok), usdz_bytes=os.path.getsize(usdz) if os.path.exists(usdz) else 0,
               glb_bytes=os.path.getsize(glb), dims_m=dict(width_x=float(dims[0]), height_y=float(dims[1]), depth_z=float(dims[2])),
               triangles=int(sum(len(g["idx"]) for g in groups)), triangles_source=tris_source, vertices=int(sum(len(g["pos"]) for g in groups)),
               stage=dict(metersPerUnit=mpu, upAxis=str(up)), physics=phys,
               materials=[dict(source=g["spec"].get("name"), tile=g["tile"], triangles=int(len(g["idx"])),
                               albedo=bool(baked[i]["albedo"]), orm=bool(baked[i]["orm"]), normal=bool(baked[i]["normal"]), ao=baked[i]["has_ao"],
                               color=[round(float(x), 4) for x in baked[i]["color"]], rough=baked[i]["rough"], metal=baked[i]["metal"],
                               opacity=baked[i]["opacity"], flip_v=g["spec"].get("flip_v"), bump=g["spec"].get("bump"),
                               tint=g["spec"].get("tint"), rough_infl=g["spec"].get("rough_infl"), metal_infl=g["spec"].get("metal_infl"))
                          for i, g in enumerate(groups)])
    with open(os.path.join(a.out_dir, a.name + ".json"), "w") as f:
        json.dump(rep, f, indent=1, default=str)
    print(json.dumps(rep, default=str))


if __name__ == "__main__":
    main()
