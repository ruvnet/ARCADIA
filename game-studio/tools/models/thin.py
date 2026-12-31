"""A generated model thinned for the page: turned to face +z, at its real size, on y = 0, with the maker's own UVs and the look of its
full surface (each corner keeps the direction of the full mesh, so the maker's normal picture still fits).

    <Blender's python> thin.py <models.json> <id> <src.glb> <out folder>

models.json says for each id: front (which way the maker left its front: +x, -x, +y, -y), one of height / length / width in metres,
and how many triangles it may have. Parts that are to be separate (wheels, glass, a propeller) are told apart in pack.py."""
import bpy, sys, os, json, numpy as np
from mathutils import Matrix
spec, aid, src, out = json.load(open(sys.argv[-4]))[sys.argv[-3]], sys.argv[-3], sys.argv[-2], sys.argv[-1]; os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src, merge_vertices=True); S = bpy.context.scene
ms = [o for o in S.objects if o.type == 'MESH']; hi = ms[0]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in ms]; bpy.context.view_layer.objects.active = hi
if len(ms) > 1: bpy.ops.object.join()
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); me = hi.data
# Blender: z up. The game's +z (front) is Blender's -y.
turn = {'+x': -90, '-x': 90, '+y': 180, '-y': 0}[spec.get('front', '+x')]; me.transform(Matrix.Rotation(np.radians(turn), 4, 'Z'))
def box(m): c = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', c); c = c.reshape(-1, 3); return c.min(0), c.max(0)
lo, up = box(me); size = up - lo; s = spec['height'] / size[2] if 'height' in spec else spec['length'] / size[1] if 'length' in spec else spec['width'] / size[0]
me.transform(Matrix.Translation((-(lo[0] + up[0]) / 2, -(lo[1] + up[1]) / 2, -lo[2]))); me.transform(Matrix.Scale(float(s), 4)); me.update()
for i in bpy.data.images: i.filepath_raw = os.path.join(out, i.name.split('_')[0] + ('.png' if i.file_format == 'PNG' else '.jpg')); i.save()
full = len(me.polygons); o = hi
if spec['triangles'] < full:
    o = hi.copy(); o.data = hi.data.copy(); S.collection.objects.link(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = spec['triangles'] / full; m.use_collapse_triangulate = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth()
    t = o.modifiers.new('n', 'DATA_TRANSFER'); t.object = hi; t.use_loop_data = True; t.data_types_loops = {'CUSTOM_NORMAL'}; t.loop_mapping = 'NEAREST_POLYNOR'; bpy.ops.object.modifier_apply(modifier='n')
else:
    m = o.modifiers.new('t', 'TRIANGULATE'); m.keep_custom_normals = True; bpy.ops.object.modifier_apply(modifier='t')
m = o.data; nv, nl = len(m.vertices), len(m.loops); P = np.empty(nv * 3, np.float32); m.vertices.foreach_get('co', P); L = np.empty(nl, np.int32); m.loops.foreach_get('vertex_index', L); U = np.empty(nl * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', U)
N = np.empty(nl * 3, np.float32); m.corner_normals.foreach_get('vector', N); P = P.reshape(-1, 3); N = N.reshape(-1, 3)
np.savez_compressed(os.path.join(out, 'mesh.npz'), P=np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1), N=np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1), L=L.reshape(-1, 3), U=U.reshape(-1, 2), full=full)
print(aid, 'triangles', full, '->', len(L) // 3, 'size', (size * s).round(3)[[0, 2, 1]], 'm')
