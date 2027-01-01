#!/usr/bin/env python3
"""Lift the reusable engine layer out of Kawabe's source into engine/ modules.

Kawabe's code is copied by exact line ranges and anchors, not retyped; the few edits (world constants
turned into options, the textured-model path added to the renderer) are applied as named replacements
that fail loudly if Kawabe's source ever changes underneath them.
"""
import sys, os, re, shutil
K, OUT = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(OUT, "engine", "figure"), exist_ok=True)
geo = open(os.path.join(K, "js", "geo.js"), encoding="utf-8").read().split("\n")
L = lambda a, b: "\n".join(geo[a - 1:b])            # 1-based, inclusive


def must(s, old, new, count=1):
    assert s.count(old) == count, f"anchor found {s.count(old)}x, expected {count}: {old[:70]!r}"
    return s.replace(old, new)


# ------------------------------------------------------------------ math.js  (geo.js 8-60)
assert geo[8].startswith("export const M = {") and geo[55].startswith("export function vnoise")
math_js = """// Math for the engine: column-major mat4, a seeded random source, value noise.
// Lifted from Kawabe (js/geo.js); the quaternion and inverse helpers at the end are the engine's additions.

""" + L(8, 60) + """

export { clamp, sstep, lerp };

// ---------- added for the engine ----------
// a rigid transform from a unit quaternion and a translation (what the physics hands back), with a uniform scale
M.fromQuat = (q, t, s = 1, out) => {
  const m = out || new Float32Array(16), x = q.x, y = q.y, z = q.z, w = q.w;
  m[0] = (1 - 2 * (y * y + z * z)) * s; m[1] = 2 * (x * y + w * z) * s; m[2] = 2 * (x * z - w * y) * s; m[3] = 0;
  m[4] = 2 * (x * y - w * z) * s; m[5] = (1 - 2 * (x * x + z * z)) * s; m[6] = 2 * (y * z + w * x) * s; m[7] = 0;
  m[8] = 2 * (x * z + w * y) * s; m[9] = 2 * (y * z - w * x) * s; m[10] = (1 - 2 * (x * x + y * y)) * s; m[11] = 0;
  m[12] = t.x; m[13] = t.y; m[14] = t.z; m[15] = 1; return m;
};
M.scaled = (m, sx, sy = sx, sz = sx) => { const o = new Float32Array(m); for (let i = 0; i < 3; i++) { o[i] *= sx; o[4 + i] *= sy; o[8 + i] *= sz; } return o; };
M.rotX = (a) => { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
M.invert = (a) => {
  const o = new Float32Array(16), b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  let d = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06; if (!d) return M.ident(); d = 1 / d;
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
  return o;
};
export const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
export const qmul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
export const qaxis = (ax, ay, az, ang) => { const s = Math.sin(ang / 2); return { x: ax * s, y: ay * s, z: az * s, w: Math.cos(ang / 2) }; };
// turning written as three angles in degrees, [pitch about x, yaw about y, roll about z]; yaw is applied last, so [0, 90, 0] is a quarter turn on the spot
export const eulerQuat = (r) => { const k = Math.PI / 360, qx = qaxis(1, 0, 0, (r[0] || 0) * 2 * k), qy = qaxis(0, 1, 0, (r[1] || 0) * 2 * k), qz = qaxis(0, 0, 1, (r[2] || 0) * 2 * k); return qmul(qy, qmul(qx, qz)); };
export const quatEuler = (q) => {
  const m11 = 1 - 2 * (q.y * q.y + q.z * q.z), m13 = 2 * (q.x * q.z + q.w * q.y), m21 = 2 * (q.x * q.y + q.w * q.z), m22 = 1 - 2 * (q.x * q.x + q.z * q.z), m23 = 2 * (q.y * q.z - q.w * q.x), m33 = 1 - 2 * (q.x * q.x + q.y * q.y), m31 = 2 * (q.x * q.z - q.w * q.y), d = 180 / Math.PI;
  const x = Math.asin(Math.max(-1, Math.min(1, -m23)));
  return Math.abs(m23) < 0.99999 ? [x * d, Math.atan2(m13, m33) * d, Math.atan2(m21, m22) * d] : [x * d, Math.atan2(-m31, m11) * d, 0];
};
// shortest-arc blend between two rotations, for drawing between physics steps
export const nlerp = (a, b, t) => {
  const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, s = d < 0 ? -1 : 1, x = a.x + (b.x * s - a.x) * t, y = a.y + (b.y * s - a.y) * t, z = a.z + (b.z * s - a.z) * t, w = a.w + (b.w * s - a.w) * t, l = Math.hypot(x, y, z, w) || 1;
  return { x: x / l, y: y / l, z: z / l, w: w / l };
};
"""
open(os.path.join(OUT, "engine", "math.js"), "w", encoding="utf-8").write(math_js)

# ------------------------------------------------------------------ mesh.js  (geo.js: FBuf and MB, then buildTuft)
# found by what the lines say, not where they are: Kawabe keeps growing above and between them
def at(prefix):
    hits = [i + 1 for i, l in enumerate(geo) if l.startswith(prefix)]
    assert len(hits) == 1, f"{prefix!r} found {len(hits)}x in geo.js"
    return hits[0]
FBUF, MBC, TERR, TUFT, GRASS = at("class FBuf"), at("export class MB"), at("export function buildTerrain"), at("export function buildTuft"), at("export function buildGrass")
MB_END = max(i for i in range(MBC, TERR) if geo[i - 1] == "}")
assert MBC == FBUF + 5 and geo[FBUF - 6].startswith("// ---------- mesh builder"), "the mesh builder's opening has changed"
mesh_js = """// The mesh builder: flat, vertex-coloured triangle lists built in code. Lifted from Kawabe (js/geo.js).
import { M, rng, clamp } from './math.js';

export const VERT = 10;         // floats per vertex: pos3 normal3 color3 sway1
let LEAF = 1;                                              // leaf density; lowered on phones
export function setDetail(f) { LEAF = f; }

""" + L(FBUF - 5, MB_END) + "\n\n" + L(TUFT - 2, GRASS - 2) + "\n"
open(os.path.join(OUT, "engine", "mesh.js"), "w", encoding="utf-8").write(mesh_js)

# ------------------------------------------------------------------ figure/  (verbatim)
for f in ("actions.js", "anim.js", "people.js", "people-data.js"):
    shutil.copyfile(os.path.join(K, "js", f), os.path.join(OUT, "engine", "figure", f))

# ------------------------------------------------------------------ gfx.js
g = open(os.path.join(K, "js", "gfx.js"), encoding="utf-8").read()
head_end = g.index("const COMMON = /* wgsl */`")
g = """// The engine's renderer: raw WebGPU, lifted from Kawabe (js/gfx.js).
// Passes: shadow map -> scene (4x MSAA, HDR) with lit meshes, textured models, instanced grass, water, blended
//         -> bright downsample -> blur H/V -> final composite (tilt-shift blur, bloom, grade).
// What changed from Kawabe: the world's constants (rig, contact-shade bounds, water level, shadow bias) are options,
// and a second kind of mesh was added beside the vertex-coloured one: textured models (albedo, normal,
// occlusion/roughness/metal), indexed, lit by the same sun, sky, shadow map and fog.
import { VERT } from './mesh.js';

const fmt = (v) => v.toFixed(3);
// the figure's joints, as Blender's rig has them (Kawabe's rig is the default; opts.rig replaces it)
let J = { knee: 0.42, hip: 0.78, elbow: 0.96, shoulder: 1.22, neck: 1.3, hand: 0.7, legX: 0.085, shoulderX: 0.17, handX: 0.215, eyeY: 1.475, fig: 1.12 };
export const AO_SIZE = 384;
let AO_MIN = -12, AO_SPAN = 144, WATER_Y = -1000;      // where the contact-shade map lies, and the water level (opts.ao, opts.waterY)
let SH_BIAS = 0.0022, SH_NOFF = 0.08;                   // shadow depth bias and normal offset (opts.shadow): Kawabe's valley is drawn from far off, small props need tighter ones

function shaders() {
""" + g[head_end:]

g = must(g, "return textureSampleCompareLevel(shadowTex, shadowSmp, uv, lp.z - 0.0022);\n}", "return textureSampleCompareLevel(shadowTex, shadowSmp, uv, lp.z - ${SH_BIAS});\n}")
g = must(g, "let lp = g.lightVP * vec4f(wpos + n * 0.08, 1.0);", "let lp = g.lightVP * vec4f(wpos + n * ${SH_NOFF}, 1.0);")
g = must(g, "var s = textureSampleCompareLevel(shadowTex, shadowSmp, uv, lp.z - 0.0022);", "var s = textureSampleCompareLevel(shadowTex, shadowSmp, uv, lp.z - ${SH_BIAS});")
g = must(g, "s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + rot * vec2f(cos(t), sin(t)) * r, lp.z - 0.0022);", "s += textureSampleCompareLevel(shadowTex, shadowSmp, uv + rot * vec2f(cos(t), sin(t)) * r, lp.z - ${SH_BIAS});")

# the water level is the world's to set, frame by frame, not the renderer's to fix at start: it rides in the lamp colour's spare fourth number
g = must(g, "step(${(WATER_Y + 0.05).toFixed(2)}, i.wpos.y));", "step(g.lampCol.w + 0.05, i.wpos.y));")
g = must(g, "if (i.wpos.y < ${(WATER_Y + 0.05).toFixed(2)}) {", "if (i.wpos.y < g.lampCol.w + 0.05) {")

# what hangs between the camera and the hero is stippled away; right in front of the lens it goes entirely (Kawabe leaves 8% of it everywhere)
g = must(g, "if (hash(floor(i.pos.xy)) < (1.0 - smoothstep(g.hero.w * 0.45, g.hero.w, d)) * 0.92) { discard; }",
         "if (hash(floor(i.pos.xy)) < (1.0 - smoothstep(g.hero.w * 0.45, g.hero.w, d)) * mix(1.01, 0.92, smoothstep(0.3, 0.65, t))) { discard; }")
TEX = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "gfx_tex.wgsl.js"), encoding="utf-8").read()
g = must(g, "export async function createRenderer(canvas, opts = {}) {\n", TEX + """
  return { COMMON, SHARED, LIT, GRASS, POST, TEX };
}

export async function createRenderer(canvas, opts = {}) {
  if (opts.rig) J = { ...J, ...opts.rig };
  if (opts.ao) { AO_MIN = opts.ao.min; AO_SPAN = opts.ao.span; }
  if (opts.waterY != null) WATER_Y = opts.waterY;
  if (opts.shadow) { SH_BIAS = opts.shadow.bias ?? SH_BIAS; SH_NOFF = opts.shadow.normalOffset ?? SH_NOFF; }
  const { COMMON, SHARED, LIT, GRASS, POST, TEX } = shaders();
""")
g = must(g, "  const SHADOW = 2048, SAMPLES = 4, HDR = 'rgba16float', dprCap = opts.dprCap || 2;", "  const SHADOW = opts.shadowSize || 2048, SAMPLES = 4, HDR = 'rgba16float';\n  let dprCap = opts.dprCap || 2;                 // how many device pixels per CSS pixel are drawn at most; setDprCap() changes it while running")

PIPE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "gfx_tex.pipeline.js"), encoding="utf-8").read()
g = must(g, "  // post\n  const bglP = device.createBindGroupLayout(", PIPE + "\n  // post\n  const bglP = device.createBindGroupLayout(")
g = must(g, "    sp.setPipeline(pShadow); sp.setBindGroup(0, gBind); draw(sp, opaque, true); sp.end();",
         "    sp.setPipeline(pShadow); sp.setBindGroup(0, gBind); draw(sp, opaque, true);\n    if (globals.tex?.length) { sp.setPipeline(pTexShadow); drawT(sp, globals.tex, true); }\n    sp.end();")
g = must(g, "    const draw = (pass, list, shadowPass) => {", "    const drawT = (pass, list, shadowPass) => { for (const d of list) { if (shadowPass && d.noShadow) continue; pass.setBindGroup(1, d.obj.bind); if (!shadowPass) pass.setBindGroup(3, d.mat.bind); pass.setVertexBuffer(0, d.mesh.vb); pass.setIndexBuffer(d.mesh.ib, d.mesh.format); pass.drawIndexed(d.mesh.count); } };\n    const draw = (pass, list, shadowPass) => {")
g = must(g, "    mp.setPipeline(pOpaque); draw(mp, opaque);\n", "    mp.setPipeline(pOpaque); draw(mp, opaque);\n    if (globals.tex?.length) { mp.setPipeline(pTex); drawT(mp, globals.tex); }\n")
g = must(g, "    mp.setPipeline(pBlend); draw(mp, blended);\n", "    mp.setPipeline(pBlend); draw(mp, blended);\n    if (globals.texBlend?.length) { mp.setPipeline(pTexBlend); drawT(mp, globals.texBlend); }\n")
g = must(g, "for (const [name, mod] of [['scene', lit], ['shadow', sh], ['grass', grassMod], ['post', postMod]])", "for (const [name, mod] of [['scene', lit], ['shadow', sh], ['grass', grassMod], ['post', postMod], ['textured', texMod]])")
g = must(g, "  return { device, mesh, object, frame, resize, grass, setAO, info: adapter.info || {}, get size() { return [cw, ch]; } };",
         "  return { device, mesh, object, frame, resize, grass, setAO, texMesh, material, texture, info: adapter.info || {}, get size() { return [cw, ch]; }, get dprCap() { return dprCap; }, setDprCap(v) { dprCap = v; } };")
open(os.path.join(OUT, "engine", "gfx.js"), "w", encoding="utf-8").write(g)
print("lifted: math.js", len(math_js), "| mesh.js", len(mesh_js), "| gfx.js", len(g), "| figure/ 4 files")
