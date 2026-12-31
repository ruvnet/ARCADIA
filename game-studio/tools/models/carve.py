"""A generated model made ready for the page where thinning alone (thin.py) is not enough: turned to face +z, at its real size, on y = 0;
what moves cut free of what does not; what the maker modelled by mistake taken away; every piece closed where it was cut; all of it thinned
together (thin.mjs) and laid out afresh for its pictures, which bake.py then takes from the full surface.

    <Blender's python> carve.py <models.json> <id> <src.glb> <out folder>          then bake.py, then pack.py

A generator gives one closed skin round everything: a wheel is a bulge of its car. So a piece is cut out with a solid (Blender's own
"manifold" solver), which leaves both sides closed. models.json says for each id, besides what thin.py and pack.py read (metres, as the
model stands in a world: x to the side, y up, z ahead):

  cut    a list, done in order; each takes what lies within its solids out of all that is left
           { "name", "in": [solids], "less": [solids], "at": [x, y, z] }     a piece of its own, which turns about `at`
           { "drop": "why", "in": [solids], "less": [solids] }              thrown away
         "close" says how what is laid open looks: the name of a paint ("dark" if it does not say); a place [x, y, z] on the model, to have its
         colour; or "beyond": like the skin that was outside of it, which a cut has moved inwards.   "wears": the same for the piece's own side
         of the cut, where it is to look different (the back of a tyre is a tyre, the hole behind it is dark).   "move": [x, y, z], how far the
         piece is set from where the maker had it (a wheel that did not reach the ground); `at` is where it turns after that   "paint": the piece is that all over.   "clear": [solids], what is
         taken from the rest in place of "in", where the piece needs room about it (a tyre in its arch)
  add    plain solids put to the model: { "name", "in": [solids], "paint" }; with the name "body" they become part of the body
  paint  colours of its own: { name: [r, g, b, roughness] }, in linear light.   { name: "fire", ... } is not one colour: see bake.py
  feet   [[x, z, r, h], ...]: a foot that ends short of the ground is drawn down to it: what lies within r of there and lower than h
  crumbs loose bits smaller than this are left out (0.04 m)
  break  degrees: where the surface bends by more than that it is an edge, and is lit as one (60)
  fine   [[times, solid, ...], ...]: where the surface is kept so many times closer to the full one; "fine" on a cut: that piece

A solid is  { "drum": [x, y, z], "axis": "x" or [x, y, z], "rings": [[radius, from, to], ...] }      round an axis, so far along it from the point
            { "box": [x0, y0, z0, x1, y1, z1], "turn": ["x", degrees] }                              turned about its middle
            { "lathe": [x, y, z], "axis": "x", "along": [[how far, radius], ...] }                   round an axis, as thick at each place as it says
            { "line": [[x, y, z, radius], ...] }                                                    round a line, from point to point
            { "hull": [[x, y, z], ...] }                                                            the smallest solid without a hollow round them"""
import bpy, bmesh, sys, os, json, struct, subprocess, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
spec, aid, src, out = json.load(open(sys.argv[-4]))[sys.argv[-3]], sys.argv[-3], sys.argv[-2], sys.argv[-1]; os.makedirs(out, exist_ok=True); HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from charts import lay, smooth
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src, merge_vertices=True); S = bpy.context.scene
ms = [o for o in S.objects if o.type == 'MESH']; hi = ms[0]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = hi
if len(ms) > 1: bpy.ops.object.join()
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = hi.data; me.materials.clear(); me.materials.append(bpy.data.materials.new('skin'))
def nums(seq, key, n, kind=np.float32): a = np.empty(len(seq) * n, kind); seq.foreach_get(key, a); return a.reshape(-1, n) if n > 1 else a
# Blender: z up. The game's +z (front) is Blender's -y.
turn = {'+x': -90, '-x': 90, '+y': 180, '-y': 0}[spec.get('front', '+x')]; me.transform(Matrix.Rotation(np.radians(turn + spec.get('swing', 0)), 4, 'Z')); c = nums(me.vertices, 'co', 3); lo, up = c.min(0), c.max(0); size = up - lo
s = spec['height'] / size[2] if 'height' in spec else spec['length'] / size[1] if 'length' in spec else spec['width'] / size[0]
me.transform(Matrix.Translation((-(lo[0] + up[0]) / 2, -(lo[1] + up[1]) / 2, -lo[2]))); me.transform(Matrix.Scale(float(s), 4)); me.update()
B = lambda p: Vector((p[0], -p[2], p[1])); G = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)      # a place in the game, in Blender; and back
for x, z, r, h in spec.get('feet', []):      # a foot that ends short of the ground is drawn down to it: what lies within r of there and lower than h, its lowest point all the way, at h nothing
    V = nums(me.vertices, 'co', 3); f = (np.hypot(V[:, 0] - x, V[:, 1] + z) < r) & (V[:, 2] < h); y = V[f, 2]; V[f, 2] = y - y.min() * (h - y) / (h - y.min()); me.vertices.foreach_set('co', V.ravel()); me.update()
# ---- the full surface and its pictures, for bake.py. A corner has one normal, whatever the pictures' borders
for i in bpy.data.images: i.filepath_raw = os.path.join(out, 'full.' + i.name.split('_')[0] + ('.png' if i.file_format == 'PNG' else '.jpg')); i.save()
me.calc_loop_triangles(); V = nums(me.vertices, 'co', 3); LT = nums(me.loop_triangles, 'vertices', 3, np.int32); LL = nums(me.loop_triangles, 'loops', 3, np.int32); VN = np.zeros_like(V); np.add.at(VN, nums(me.loops, 'vertex_index', 1, np.int32), nums(me.corner_normals, 'vector', 3)); VN /= np.maximum(1e-9, np.linalg.norm(VN, axis=1, keepdims=True)); full = len(LT)
np.savez(os.path.join(out, 'full.npz'), P=G(V), N=G(VN), T=LT, U=nums(me.uv_layers.active.data, 'uv', 2)[LL]); tree = BVHTree.FromPolygons(V.tolist(), LT.tolist())
def normal(p):
    q, _, t, _ = tree.find_nearest(p); a, b, c = (Vector(V[i]) for i in LT[t]); u, v, w = b - a, c - a, q - a; d00, d01, d11, d20, d21 = u.dot(u), u.dot(v), v.dot(v), w.dot(u), w.dot(v); k = d00 * d11 - d01 * d01 or 1; y = (d11 * d20 - d01 * d21) / k; z = (d00 * d21 - d01 * d20) / k; n = np.array([1 - y - z, y, z]) @ VN[LT[t]]; return n / max(1e-9, np.linalg.norm(n))
# ---- what surfaces can be made of: 0 the maker's skin, 1 what a cut laid open and is to look like the skin beyond it, 2 and more paints
kinds = [None, 'beyond', 'dark']; paints = {'dark': [0.012, 0.011, 0.010, 0.95], **spec.get('paint', {})}
def kind(c='dark'): c = c if isinstance(c, str) and not isinstance(paints.get(c), str) else json.dumps(c) if not isinstance(c, str) else c; kinds.append(c) if c not in kinds else None; return kinds.index(c)
def stuff(k): return bpy.data.materials.get(f'kind {k}') or bpy.data.materials.new(f'kind {k}')
# ---- solids
def mesh_of(bm, k, name): m = bpy.data.meshes.new(name); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free(); m.materials.append(stuff(k)); o = bpy.data.objects.new(name, m); S.collection.objects.link(o); return o
AX = {'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}
def rod(k, a, b, r0, r1, n=48): v = b - a; bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=v.length, matrix=Matrix.Translation((a + b) / 2) @ v.to_track_quat('Z', 'Y').to_matrix().to_4x4()); return mesh_of(bm, k, 'rod')
def solid(q, k=0):
    if 'drum' in q: a = q.get('axis', 'x'); a = B(AX[a] if isinstance(a, str) else a).normalized(); p = B(q['drum']); return both([rod(k, p + a * f, p + a * t, *(r if isinstance(r, list) else (r, r)), q.get('sides', 48)) for r, f, t in q['rings']])
    if 'lathe' in q:
        a = q.get('axis', 'x'); a = B(AX[a] if isinstance(a, str) else a).normalized(); p = B(q['lathe']); n = q.get('sides', 56); u = a.orthogonal().normalized(); v = a.cross(u); bm = bmesh.new(); r = [[bm.verts.new(p + a * t + (u * np.cos(2 * np.pi * i / n) + v * np.sin(2 * np.pi * i / n)) * float(w)) for i in range(n)] for t, w in sorted(q['along'])]
        for x, y in zip(r, r[1:]): [bm.faces.new((x[i], x[(i + 1) % n], y[(i + 1) % n], y[i])) for i in range(n)]
        bm.faces.new(r[0][::-1]); bm.faces.new(r[-1]); return mesh_of(bm, k, 'lathe')
    if 'box' in q:
        b = q['box']; bm = bmesh.new(); mid = B([(b[i] + b[i + 3]) / 2 for i in range(3)]); m = Matrix.Diagonal((b[3] - b[0], b[5] - b[2], b[4] - b[1], 1)); t = q.get('turn'); r = Matrix.Rotation(np.radians(t[1]), 4, B(AX[t[0]])) if t else Matrix(); bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(mid) @ r @ m); return mesh_of(bm, k, 'box')
    if 'line' in q:
        l = q['line']; parts = [rod(k, B(a), B(b), a[3], b[3], 16) for a, b in zip(l, l[1:])]
        for p in l[1:-1]: bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=p[3] * 1.03, matrix=Matrix.Translation(B(p))); parts.append(mesh_of(bm, k, 'joint'))
        return both(parts)
    bm = bmesh.new(); [bm.verts.new(B(p)) for p in q['hull']]; bmesh.ops.convex_hull(bm, input=bm.verts); return mesh_of(bm, k, 'hull')
def boolean(a, b, op):      # what is left of a, or common to both, or either: a new object. Both stay as they are
    p = bpy.data.objects.new('p', a.data.copy()); S.collection.objects.link(p); m = p.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.solver = 'MANIFOLD'; m.material_mode = 'TRANSFER'; m.object = b; bpy.context.view_layer.update(); p.data = bpy.data.meshes.new_from_object(p.evaluated_get(bpy.context.evaluated_depsgraph_get())); p.modifiers.clear(); return p
def both(parts):
    a = parts[0]
    for b in parts[1:]: a = boolean(a, b, 'UNION')
    return a
def region(q, look='close'):
    k = kind(q.get(look, q.get('close', 'dark'))); a = both([solid(x, k) for x in q['in']])
    for x in q.get('less', []): a = boolean(a, solid(x, k), 'DIFFERENCE')
    return a
def shut(o, what):
    bad = int((np.bincount(nums(o.data.loops, 'edge_index', 1, np.int32), minlength=len(o.data.edges)) != 2).sum()) if len(o.data.edges) else 0
    if bad: sys.exit(f'{aid}: {what} is not closed: {bad} edges')
# ---- cutting
rest = hi; pieces = []
for q in spec.get('cut', []):
    r = region(q); name = q.get('name') or '- ' + q['drop']; part = boolean(rest, region(q, 'wears') if 'wears' in q else r, 'INTERSECT'); n = len(part.data.polygons)
    if not n: sys.exit(f'{aid}: nothing lies within the cut "{name}"')
    rest = boolean(rest, region({**q, 'in': q['clear']}) if 'clear' in q else r, 'DIFFERENCE'); shut(part, name); shut(rest, 'the rest after ' + name); print(f'{aid}: {name}', n, 'triangles')
    if 'paint' in q: part.data.materials.append(stuff(kind(q['paint']))); part.data.polygons.foreach_set('material_index', np.full(n, len(part.data.materials) - 1, np.int32))
    if 'move' in q: part.data.transform(Matrix.Translation(B(q['move'])))
    if 'name' in q: pieces.append((name, q, part))
pieces.insert(0, ('body', {}, rest)); extra = [(q['name'], q, both([solid(x, kind(q['paint'])) for x in q['in']])) for q in spec.get('add', [])]
# ---- each piece as numbers: corners that are one in place, normal and stuff are one. Crumbs left by a cut go
fines = [(f[0], [solid(x) for x in f[1:]]) for f in spec.get('fine', [])]; crumb = spec.get('crumbs', 0.04)
def inside(o, p):      # which of the places lie in a solid without a hollow
    bm = bmesh.new(); bm.from_mesh(o.data); f = [(np.array(x.normal), np.array(x.verts[0].co)) for x in bm.faces]; bm.free(); ok = np.ones(len(p), bool)
    for n, c in f: ok &= (p - c) @ n < 1e-6
    return ok
def pools(T, n):      # which loose bit each corner belongs to
    lab = np.arange(n)
    while True:
        new = lab.copy(); a = lab[T].min(1); np.minimum.at(new, T.ravel(), np.repeat(a, 3)); new = new[new]
        if (new == lab).all(): return lab
        lab = new
def numbers(name, q, o, whole=False):
    m = o.data; m.calc_loop_triangles(); T = nums(m.loop_triangles, 'vertices', 3, np.int32); names = [x.name if x else 'skin' for x in m.materials] or ['skin']; K = np.array([0 if x == 'skin' else int(x.split()[1]) for x in names])[nums(m.polygons, 'material_index', 1, np.int32)[nums(m.loop_triangles, 'polygon_index', 1, np.int32)]]; P = nums(m.vertices, 'co', 3)
    F = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); F /= np.maximum(1e-12, np.linalg.norm(F, axis=1, keepdims=True)); N = np.repeat(F[:, None], 3, 1); own = np.zeros((len(P), 3), np.float32)
    for v in np.unique(T[K == 0]): own[v] = normal(Vector(P[v]))
    N[K == 0] = own[T[K == 0]]; keep = np.ones(len(T), bool)
    if not whole:
        lab = pools(T, len(P))[T[:, 0]]
        for x in np.unique(lab):
            t = lab == x; p = P[T[t].ravel()]
            if (p.max(0) - p.min(0)).max() < crumb and t.sum() < len(T) * 0.5: keep[t] = False
        if (~keep).any(): print(f'{aid}: {name}: {int((~keep).sum())} triangles of loose crumbs gone')
    T, N, K = T[keep], N[keep], K[keep]; fine = np.full(len(P), float(q.get('fine', 1)), np.float32)
    for f, solids in fines:
        for x in solids: ok = inside(x, P); fine[ok] = np.maximum(fine[ok], f)
    X = np.concatenate([G(P)[T], np.stack([G(N[:, i]) for i in range(3)], 1), np.repeat(K[:, None, None], 3, 1), fine[T][:, :, None]], 2).reshape(-1, 8).astype(np.float32)
    key = np.concatenate([np.round(X[:, :3] * 1e6), np.round(X[:, 3:6] * 400), X[:, 6:7]], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return X[first], inv.ravel().astype(np.uint32)
def through(meshes, *args):      # to thin.mjs and back
    f = os.path.join(out, 'pieces.bin'); open(f, 'wb').write(struct.pack('<I', len(meshes)) + b''.join(struct.pack('<II', len(X), len(I)) + X.astype(np.float32).tobytes() + I.astype(np.uint32).tobytes() for X, I in meshes)); subprocess.run(['node', os.path.join(HERE, 'thin.mjs'), *([args[0], f] if args[0] == '--order' else [f, args[0]])], check=True)
    b = open(f, 'rb').read(); os.remove(f); o, r = 4, []
    for _ in meshes: nv, ni = struct.unpack_from('<II', b, o); r.append((np.frombuffer(b, np.float32, nv * 8, o + 8).reshape(-1, 8).copy(), np.frombuffer(b, np.uint32, ni, o + 8 + nv * 32).astype(np.int64))); o += 8 + nv * 32 + ni * 4
    return r
plain = [numbers(n, q, o, True) for n, q, o in extra]; thin = through([numbers(*p) for p in pieces], str(spec['triangles'] - sum(len(I) // 3 for _, I in plain))) + plain; named = pieces + extra; low = min(X[np.unique(I), 1].min() for X, I in thin)
# ---- laid out afresh (charts.py). The faces round a corner share a normal where the surface bends, and not where it breaks; what is painted has one spot of the picture for all of it
SIDE = max(spec['pictures']); EDGE = 12; laid = []; Pa, Ta, Wa, base = [], [], [], 0
for (X, I), (name, q, _) in zip(thin, named):
    P = X[:, :3] - [0, low, 0]; T = I.reshape(-1, 3); _, first, inv = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); W = inv.ravel()[T]; ok = (W[:, 0] != W[:, 1]) & (W[:, 1] != W[:, 2]) & (W[:, 0] != W[:, 2]); T, W = T[ok], W[ok]; P = P[first]; K = np.round(X[T[:, 0], 6]).astype(int)
    N = smooth(P, W, K, spec.get('break', 60))
    skin = (K < 2) | np.isin(K, [i for i, x in enumerate(kinds) if x and isinstance(paints.get(x), str)]); laid.append(dict(P=P, W=W, N=N, K=K, skin=skin)); Pa.append(P); Ta.append(W[skin] + base); Wa.append(np.full(int(skin.sum()), float(q.get('sharp', 1)))); base += len(P)
uvs, charts, tpu, used, tight = lay(np.concatenate(Pa), np.concatenate(Ta), np.concatenate(Wa), SIDE - EDGE, one_way=spec.get('one_way', 0.74)); uvs = uvs * (SIDE - EDGE) / SIDE; k = 0
for l in laid: n = int(l['skin'].sum()); l['uv'] = uvs[k:k + n]; k += n
# ---- one list for all: whose each triangle is (own), what it is made of (kind)
order = ['body'] + [n for n in dict.fromkeys(n for n, _, _ in named) if n != 'body']; Ps, Ns, Us, Ls, Os, Ks, base = [], [], [], [], [], [], 0; spot = lambda k: ((SIDE - 4 - 8 * ((k - 2) % (SIDE // 8))) / SIDE, (SIDE - 4) / SIDE)
for n in order:
    X, I, kk, b = [], [], [], 0
    for l, (name, _, _) in zip(laid, named):
        if name != n: continue
        uv = np.zeros((len(l['W']), 3, 2))
        uv[l['skin']] = l['uv']
        for k in np.unique(l['K'][~l['skin']]): uv[l['K'] == k] = spot(k)
        x = np.concatenate([l['P'][l['W']], l['N'], uv, np.repeat(l['K'][:, None, None], 3, 1) * 0.0], 2).reshape(-1, 9)[:, :8]; key = np.concatenate([np.round(x[:, :3] * 1e5), np.round(x[:, 3:6] * 60), np.round(x[:, 6:] * SIDE * 8)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); X.append(x[first]); I.append(inv.ravel().astype(np.int64) + b); kk.append(l['K']); b += len(first)
    X, I = np.concatenate(X), np.concatenate(I); kk = np.concatenate(kk); (X, J), = through([(X, I)], '--order')      # (the order changes: a triangle is known again by where it is and which way it looks)
    Ps.append(X[:, :3]); Ns.append(X[:, 3:6]); Us.append(X[:, 6:]); T = J.reshape(-1, 3); Ls.append(T + base); Os.append(np.full(len(T), order.index(n) - 1))
    from scipy.spatial import cKDTree; q = np.concatenate([np.concatenate([l['P'][l['W']].mean(1), l['N'].mean(1) * 0.01], 1) for l, (name, _, _) in zip(laid, named) if name == n]); kd = kk[cKDTree(q).query(np.concatenate([X[:, :3][T].mean(1), X[:, 3:6][T].mean(1) * 0.01], 1))[1]]
    Ks.append(kd); base += len(X)
L = np.concatenate(Ls); P = np.concatenate(Ps); U = np.concatenate(Us); U[:, 1] = 1 - U[:, 1]; meta = [dict(name=n, **{k: v for k, v in next(q for m, q, _ in named if m == n).items() if k in ('at', 'emissive', 'lit')}) for n in order[1:]]
np.savez_compressed(os.path.join(out, 'mesh.npz'), P=P, N=np.concatenate(Ns), U=U, L=L, own=np.concatenate(Os), kind=np.concatenate(Ks), kinds=json.dumps(kinds), paints=json.dumps(paints), parts=json.dumps(meta), full=full, side=SIDE)
print(aid, 'triangles', full, '->', len(L), 'corners', len(P), f'({len(P) / len(L):.2f} a triangle)', 'patches', charts, f'picture {100 * used:.0f}% used, {1000 / tpu:.2f} mm a point, {100 * tight:.1f}% pressed together', 'size', (P.max(0) - P.min(0)).round(3), 'm; scale', round(float(s), 4))
