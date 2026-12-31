"""A generated figure made light enough for a page: its seams closed, stood on y = 0 facing +z at its real height, and its surface in three
finenesses on the maker's own picture coordinates.

    python thin.py <figure.glb> <out folder> <height, metres> [triangles, 60000,24000,10000] [faces: x, -x, z or -z in the file, usually x]

Wants Blender as a module (pip install bpy). Writes lod0.npz, lod1.npz, lod2.npz (P corners, L triangles; U, N and C, the colour there, for
each corner of a triangle) and the maker's pictures beside them, which is what find.mjs, rig.py and pictures.py read. One core is plenty."""
import bpy, sys, os, numpy as np; from mathutils import Matrix
src, out, tall = sys.argv[1], sys.argv[2], float(sys.argv[3]); want = [int(v) for v in (sys.argv[4] if len(sys.argv) > 4 else '60000,24000,10000').split(',')]; face = sys.argv[5] if len(sys.argv) > 5 else 'x'; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src, merge_vertices=True)
S = bpy.context.scene; ms = [o for o in S.objects if o.type == 'MESH']
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active = hi = ms[0]
if len(ms) > 1: bpy.ops.object.join()
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = hi.data; xyz = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', xyz); xyz = xyz.reshape(-1, 3)
# (Blender has z up: what faces +z in a glTF file faces -y here)
R = {'x': ((0, 1, 0), (-1, 0, 0), (0, 0, 1)), '-x': ((0, -1, 0), (1, 0, 0), (0, 0, 1)), 'z': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), '-z': ((-1, 0, 0), (0, -1, 0), (0, 0, 1))}[face]; lo, hi_ = xyz[:, 2].min(), xyz[:, 2].max()
me.transform(Matrix.Scale(tall / float(hi_ - lo), 4) @ Matrix.Translation((0, 0, -float(lo))) @ Matrix(R).to_4x4()); me.update()
for i in bpy.data.images:
    if i.size[0]: i.filepath_raw = os.path.join(out, i.name.replace('/', '_') + ('.png' if i.file_format == 'PNG' else '.jpg')); i.save(); print('picture', i.name, i.size[:], i.file_format)
# what the figure is coloured, corner by corner: enough to tell cloth from skin without opening a picture again
base = next((i for i in bpy.data.images if i.size[0] and i.name.startswith('Color')), None) or next((l.from_node.image for m in bpy.data.materials if m.use_nodes for l in m.node_tree.links if l.to_socket.name == 'Base Color' and l.from_node.type == 'TEX_IMAGE'), None)
if base: w, h = base.size; px = np.empty(w * h * base.channels, np.float32); base.pixels.foreach_get(px); px = px.reshape(h, w, -1)[:, :, :3]      # (rows from the bottom up, as v runs)
full = len(me.polygons)
for k, tris in enumerate(want):
    o = hi.copy(); o.data = hi.data.copy(); S.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    if tris < full: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / full; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_smooth()
    m = o.data; nv, nl = len(m.vertices), len(m.loops); P, L, U, N = np.empty(nv * 3, np.float32), np.empty(nl, np.int32), np.empty(nl * 2, np.float32), np.empty(nl * 3, np.float32)
    m.vertices.foreach_get('co', P); m.loops.foreach_get('vertex_index', L); m.uv_layers.active.data.foreach_get('uv', U); m.corner_normals.foreach_get('vector', N); P, N = P.reshape(-1, 3), N.reshape(-1, 3); up = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    U = U.reshape(-1, 2); C = np.round(px[np.clip((U[:, 1] * h).astype(int), 0, h - 1), np.clip((U[:, 0] * w).astype(int), 0, w - 1)] * 255).astype(np.uint8) if base else np.full((nl, 3), 160, np.uint8)
    np.savez_compressed(os.path.join(out, f'lod{k}.npz'), P=up(P), N=up(N), L=L.reshape(-1, 3), U=U, C=C); print(f'lod{k}', len(m.polygons), 'triangles', nv, 'corners')
