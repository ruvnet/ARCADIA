"""The flat's stored light, worked out by Arcadia's own path tracer (tools/trace, written in Rust), and the place written out as
a glTF. No Blender is needed. (bake.py does the same job with Blender's Cycles: it is kept to check this against.)

  python3 light.py <build_dir> [--size 2048] [--samples 96] [--bounces 4] [--threads 2] [--no-light]

Reads   <build_dir>/<name>.npz, side.json, sky.hdr
Writes  <build_dir>/<name>_raw.glb   one mesh, a primitive per material: POSITION, NORMAL, TEXCOORD_0 (tiling), TEXCOORD_1 (lightmap),
                                     COLOR_0 (masks: dirt, moss, shade, wet), COLOR_1 (tint at half strength, and roughness)
        <build_dir>/lm_sky.npy, lm_aux.npy (row 0 on top, where TEXCOORD_1's v is 0), each with a _preview.png; probes.json; bake.json

The layers are the alley's, so the page needs no new code for them:
  lm_sky  RGB   light from the sky and from lit windows across the street, straight and bounced, per unit of the sky's strength
  lm_aux  R     the sun's light after its first bounce (the page draws its direct light and shadows live), per unit of the sun
          G     the lamps' light after its first bounce, per candela
          B     nothing
"""
import sys, os, json, time, struct, argparse, subprocess
import numpy as np
os.environ.setdefault("OPENCV_IO_ENABLE_OPENEXR", "1")
import cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from unwrap import load, unwrap, KEYS

ap = argparse.ArgumentParser()
ap.add_argument("build"); ap.add_argument("--size", type=int, default=2048); ap.add_argument("--samples", type=int, default=96); ap.add_argument("--bounces", type=int, default=4)
ap.add_argument("--threads", type=int, default=2); ap.add_argument("--no-light", action="store_true"); ap.add_argument("--tracer", default=os.path.join(HERE, "..", "trace", "target", "release", "arcadia-bake"))
args = ap.parse_args(); B = args.build; W = args.size
t0 = time.time(); log = lambda *a: print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)
NOT_THERE, PASSES_SHADOWS, SHINES = 4, 1, 2


def kelvin(K):
    T = float(K)
    x = (-0.2661239e9 / T**3 - 0.2343589e6 / T**2 + 0.8776956e3 / T + 0.179910) if T < 4000 else (-3.0258469e9 / T**3 + 2.1070379e6 / T**2 + 0.2226347e3 / T + 0.240390)
    y = (-1.1063814 * x**3 - 1.34811020 * x**2 + 2.18555832 * x - 0.20219683) if T < 2222 else (-0.9549476 * x**3 - 1.37418593 * x**2 + 2.09137015 * x - 0.16748867) if T < 4000 else (3.0817580 * x**3 - 5.87338670 * x**2 + 3.75112997 * x - 0.37001483)
    X, Y, Z = x / y, 1.0, (1 - x - y) / y
    rgb = np.array([3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z]).clip(0)
    return rgb / rgb.max()


def write_glb(path, M, names, name):
    """A glTF binary by hand: a mesh of one primitive to each material, with the two UV sets and the two colours."""
    blob = bytearray(); views, accs, prims = [], [], []
    def put(arr, target, comp, kind, minmax=False):
        while len(blob) % 4: blob.append(0)
        a = np.ascontiguousarray(arr); views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": a.nbytes, "target": target}); blob.extend(a.tobytes())
        acc = {"bufferView": len(views) - 1, "componentType": comp, "count": int(len(a)), "type": kind}
        if minmax: acc["min"] = [float(v) for v in a.min(0)]; acc["max"] = [float(v) for v in a.max(0)]
        accs.append(acc); return len(accs) - 1
    for i, m in enumerate(names):
        d = M[m]; f = lambda k: d[k].astype("<f4")
        prims.append({"attributes": {"POSITION": put(f("position"), 34962, 5126, "VEC3", True), "NORMAL": put(f("normal"), 34962, 5126, "VEC3"), "TEXCOORD_0": put(f("uv"), 34962, 5126, "VEC2"), "TEXCOORD_1": put(f("uv1"), 34962, 5126, "VEC2"),
                                     "COLOR_0": put(f("color"), 34962, 5126, "VEC4"), "COLOR_1": put(f("tint"), 34962, 5126, "VEC4")},
                      "indices": put(d["index"].astype("<u4"), 34963, 5125, "SCALAR"), "material": i, "mode": 4})
    while len(blob) % 4: blob.append(0)
    doc = {"asset": {"version": "2.0", "generator": "Arcadia tools/flat/light.py"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": name}], "meshes": [{"name": name, "primitives": prims}],
           "materials": [{"name": m} for m in names], "buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": accs}
    js = json.dumps(doc, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))); f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)


def preview(path, img):
    top = float(np.percentile(img, 99.7)) or 1.0; cv2.imwrite(path, (np.sqrt(np.clip(img / top, 0, 1)) * 255).astype(np.uint8)[..., ::-1] if img.ndim == 3 else (np.sqrt(np.clip(img / top, 0, 1)) * 255).astype(np.uint8))


if __name__ == "__main__":
    side, A = load(B); NAME = side["name"]; LIGHT = side["light"]
    M, stats, charts = unwrap(B, side, A, W, log); names = sorted(M)
    info = {"size": [W, W], "strip": 0, "uv": stats, "triangles": int(sum(len(M[m]["index"]) for m in M) // 3), "vertices": int(sum(len(M[m]["position"]) for m in M)), "by": "arcadia-trace",
            "layers": {"sky": "rgb, per unit of sky intensity", "aux": ["sun's bounce per unit of sun", "lamps' bounce per candela", "unused"]}}
    write_glb(os.path.join(B, NAME + "_raw.glb"), M, names, NAME); log(f"wrote {NAME}_raw.glb ({os.path.getsize(os.path.join(B, NAME + '_raw.glb')) / 1e6:.1f} MB): {info['triangles']} triangles, {info['vertices']} vertices, {len(names)} materials")
    if not args.no_light:
        # ---- what the tracer is told
        D = os.path.join(B, "trace"); os.makedirs(D, exist_ok=True); see = set(side.get("see_through", [])); flags = []
        for k, out in (("position", "pos"), ("normal", "nrm"), ("albedo", "alb"), ("uv1", "uv1")):
            np.concatenate([M[m][k][M[m]["index"].reshape(-1, 3)].reshape(len(M[m]["index"]) // 3, -1) for m in names]).astype("<f4").tofile(os.path.join(D, out + ".f32"))
        for m in names: flags.append(np.full(len(M[m]["index"]) // 3, NOT_THERE if m == "glass" else PASSES_SHADOWS if m in see else SHINES if m == "window_lit" else 0, np.uint8))
        np.concatenate(flags).tofile(os.path.join(D, "flags.u8"))
        sky = cv2.imread(os.path.join(B, LIGHT["env"]["file"]), cv2.IMREAD_UNCHANGED)[..., ::-1].astype("<f4"); sky.tofile(os.path.join(D, "sky.f32"))
        P = side["probes"]; xs, ys = P["x"], P["y"]; ss = np.arange(P["s"][0], P["s"][1] + 1e-6, P["s"][2])
        lines = [f"lightmap {W} {W}", f"samples {args.samples}", f"bounces {args.bounces}", "reach 0.75", f"margin {max(2, stats['gutter'])}", "probe_samples 400", f"sky sky.f32 {sky.shape[1]} {sky.shape[0]} 1.0",
                 "shine " + " ".join(f"{v:.5f}" for v in kelvin(LIGHT["window"]["kelvin"]) * LIGHT["window"]["radiance"] / LIGHT["env"]["intensity"]),
                 "sun " + " ".join(f"{v:.6f}" for v in LIGHT["sun"]["toward"]) + f" {LIGHT['sun']['angle']}"]
        lines += [f"lamp {L['pos'][0]} {L['pos'][1]} {L['pos'][2]} {L['radius']} {L['strength']}" for L in side["lamps"]]
        lines += [f"probe {x} {y} {-s:.4f}" for s in ss for x in xs for y in ys]
        open(os.path.join(D, "trace.txt"), "w").write("\n".join(lines) + "\n")
        log(f"tracing: {W}x{W} texels, {args.samples} samples, {args.bounces} bounces, {len(side['lamps'])} lamps, {len(ss) * len(xs) * len(ys)} probes")
        run = subprocess.run([args.tracer, D, "--threads", str(args.threads)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        for line in run.stdout.splitlines(): print("   ", line, flush=True)
        if run.returncode: sys.exit("the tracer stopped: " + str(run.returncode))
        said = dict(l.split(None, 1) for l in open(os.path.join(D, "trace_out.txt")).read().splitlines())
        skyL = np.fromfile(os.path.join(D, "lm_sky.f32"), "<f4").reshape(W, W, 3); sun = np.fromfile(os.path.join(D, "lm_sun.f32"), "<f4").reshape(W, W); lamps = np.fromfile(os.path.join(D, "lm_lamps.f32"), "<f4").reshape(W, W)
        cover = np.fromfile(os.path.join(D, "lm_cover.u8"), np.uint8).reshape(W, W) > 0
        # the bounce layers at half size: each texel the mean of what is covered among the four it stands for
        def half(a):
            m = cover.astype(np.float32); s = (a * m).reshape(W // 2, 2, W // 2, 2).sum((1, 3)); n = m.reshape(W // 2, 2, W // 2, 2).sum((1, 3)); return np.where(n > 0, s / np.maximum(n, 1), 0).astype(np.float32)
        aux = np.stack([half(sun), half(lamps), np.zeros((W // 2, W // 2), np.float32)], -1)
        np.save(os.path.join(B, "lm_sky.npy"), skyL.astype(np.float16)); np.save(os.path.join(B, "lm_aux.npy"), aux.astype(np.float16)); np.save(os.path.join(B, "lm_cover.npy"), cover)
        preview(os.path.join(B, "lm_sky_preview.png"), skyL); preview(os.path.join(B, "lm_aux_preview.png"), aux)
        pr = np.fromfile(os.path.join(D, "probes.f32"), "<f4").reshape(len(ss), len(xs), len(ys), 6, 5)
        json.dump({"x": xs, "y": ys, "s": [float(ss[0]), float(P["s"][2])], "count": [len(ss), len(xs), len(ys)], "faces": ["+x", "-x", "+y", "-y", "+z", "-z"],
                   "sky": np.round(pr[..., :3], 4).tolist(), "aux": np.round(np.concatenate([pr[..., 3:5], np.zeros_like(pr[..., :1])], -1), 4).tolist()}, open(os.path.join(B, "probes.json"), "w"), separators=(",", ":"))
        info["open"] = float(said["open"]); info["baked"] = {"samples": args.samples, "bounces": args.bounces, "sky_max": float(skyL.max()), "aux_max": [float(aux[..., i].max()) for i in range(3)], "seconds": round(time.time() - t0), "tracer_seconds": float(said["seconds"]),
                                                            "covered": int(said["covered"]), "mean": [float(said["mean_sky"]), float(said["mean_sun"]), float(said["mean_lamps"])]}
    json.dump(info, open(os.path.join(B, "bake.json"), "w"), indent=1); log("done")
