"""An animal that came from a generator (one surface, three pictures, no skeleton) made ready for a skeleton:
welded, turned to face +z, stood on y = 0 at life size, relieved of what the recipe cuts away, and thinned to three versions.

    <python with bpy> thin.py <recipe.json> <maker's file.glb> <out folder>

Places in a recipe are in the maker's own measure (the animal one unit long), z forward, y up, x to the animal's own left."""
import sys, os, json, struct, numpy as np
rec, src, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
# ---- the file, read as it is
raw = open(src, 'rb').read(); n, = struct.unpack('<I', raw[12:16]); G = json.loads(raw[20:20 + n]); B = raw[28 + n:]
KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def take(i):
    a = G['accessors'][i]; v = G['bufferViews'][a['bufferView']]; c = WIDE[a['type']]; t = np.dtype(KIND[a['componentType']]); at = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', t.itemsize * c)
    r = np.frombuffer(B, np.uint8, s * (a['count'] - 1) + t.itemsize * c, at); return np.lib.stride_tricks.as_strided(r, (a['count'], t.itemsize * c), (s, 1)).copy().view(t).reshape(-1, c)
for im in G['images']:
    v = G['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); name = im['name'].split('_')[0]; open(f"{out}/{name}{'.png' if 'png' in im['mimeType'] else '.jpg'}", 'wb').write(B[o:o + v['byteLength']])
p = G['meshes'][0]['primitives'][0]; P, U, I = take(p['attributes']['POSITION']).astype(float), take(p['attributes']['TEXCOORD_0']).astype(float), take(p['indices']).ravel().astype(int)
P = np.stack([-P[:, 2], P[:, 1], P[:, 0]], 1) if rec.get('faces', '+x') == '+x' else P      # (made facing +x)
_, first, inv = np.unique(np.round(P * 20000).astype(int), axis=0, return_index=True, return_inverse=True); V = P[first]; V[:, 1] -= V[:, 1].min(); F = inv.ravel()[I].reshape(-1, 3); T = U[I].reshape(-1, 3, 2)
ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, T = F[ok], T[ok]; print('as made', len(F), 'triangles', len(V), 'corners')
# ---- what is cut away: every face that lies in a region seen from the side (a list of [z, y]), or in a box; the holes left are closed
def within(poly, z, y):
    k = np.zeros(len(z), bool); q = np.array(poly, float)
    for a, b in zip(q, np.roll(q, -1, 0)): c = (a[1] > y) != (b[1] > y); k ^= c & (z < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return k
def cap(V, F, T):      # each hole's rim is drawn together on its middle
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); uv = np.concatenate([T[:, 0], T[:, 1], T[:, 2]]); have = set(map(tuple, e.tolist())); nxt = {}; at = {}
    for (a, b), t in zip(e.tolist(), uv): 
        if (b, a) not in have: nxt.setdefault(b, []).append(a); at[b] = t
    done = set(); newV, newF, newT = [], [], []
    for s in list(nxt):
        if s in done: continue
        loop, c = [], s
        while c in nxt and c not in done: done.add(c); loop.append(c); c = nxt[c][0]
        if len(loop) < 3: continue
        m = len(V) + len(newV); newV.append(V[loop].mean(0)); t0 = at[loop[0]]
        for a, b in zip(loop, loop[1:] + loop[:1]): newF.append([a, b, m]); newT.append([t0, t0, t0])
    print('  holes closed', len(newV)); return (np.vstack([V, newV]), np.vstack([F, newF]), np.concatenate([T, np.array(newT)])) if newV else (V, F, T)
for c in rec.get('cut', []):
    x, y, z = V.T; k = within(c['side'], z, y) if 'side' in c else np.ones(len(V), bool)
    for a, (lo, hi) in c.get('box', {}).items(): v = {'x': x, 'y': y, 'z': z}[a]; k &= (v >= lo) & (v <= hi)
    gone = k[F].any(1); F, T = F[~gone], T[~gone]; print('cut', c['name'], int(gone.sum())); V, F, T = cap(V, F, T)
# (what is no longer joined to the animal goes too)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]]]); nc, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), directed=False); big = np.argmax(np.bincount(lab[F[:, 0]])); k = lab[F[:, 0]] == big; F, T = F[k], T[k]; used, inv = np.unique(F, return_inverse=True); V, F = V[used], inv.reshape(-1, 3); print('left', len(F), 'triangles')
s = rec['height'] / rec['withers']; V = (V + rec.get('shift', [0, 0, 0])) * s
# ---- three versions, on the maker's own picture sheet
import bpy
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; Z = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)      # (Blender's z is up)
me = bpy.data.meshes.new('m'); me.vertices.add(len(Z)); me.vertices.foreach_set('co', Z.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3); me.polygons.foreach_set('loop_total', np.full(len(F), 3, np.int32)); u = me.uv_layers.new(name='u'); u.data.foreach_set('uv', T.astype(np.float32).ravel()); me.update()
for name, tris in zip(('lod0', 'lod1', 'lod2'), rec.get('triangles', [60000, 28000, 10000])):
    o = bpy.data.objects.new(name, me.copy()); S.collection.objects.link(o)
    if tris < len(F): m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(F); m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    m = o.data; q = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', q); L = np.empty(len(m.loops), np.int32); m.loops.foreach_get('vertex_index', L); t = np.empty(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', t); q = q.reshape(-1, 3)
    np.savez(f'{out}/{name}.npz', P=np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1), F=L.reshape(-1, 3), U=t.reshape(-1, 3, 2)); print(name, len(L) // 3, 'triangles', len(q), 'corners')
