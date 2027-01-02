# A model or a world of Arcadia's in Blender, with no window:
#
#   blender -b --factory-startup -P scene.py -- --in <folder> --picture still.png --blend scene.blend --glb scene.glb --usd scene.usdc --obj scene.obj --stl scene.stl --fbx scene.fbx --turn turntable.mp4
#
# The folder holds scene.json (things: which shape, where, turned how) and mesh.bin (points, colours, triangles), as tools/mcp/blender.mjs writes them. It reads and writes only what is named to it.
import array, json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from water import Tree, box, films, linear, material, quality, say, stills, try_set, world
import argparse

def asked():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]; p = argparse.ArgumentParser(prog='scene.py', description='A model or a world from Arcadia, in Blender'); a = p.add_argument; a('--in', dest='folder', required=True)
    for k in ('picture', 'turn', 'blend', 'glb', 'usd', 'obj', 'stl', 'fbx'): a('--' + k)
    a('--width', type=int, default=1280); a('--height', type=int, default=720); a('--samples', type=int, default=48); a('--engine', choices=['cycles', 'eevee'], default='cycles'); a('--device', choices=['cpu', 'gpu'], default='cpu'); a('--threads', type=int, default=0); a('--seconds', type=float, default=4)
    return p.parse_args(argv)

def pictured(g):      # a model that came with pictures: its colours, how rough and how metal it is, and its small relief
    pics = g['pics']; m, t = material(g['coat'][0]); p = t.add('ShaderNodeBsdfPrincipled', Roughness=g['coat'][1], Metallic=g['coat'][2]); o = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], o.inputs['Surface'])
    def picture(k, data): im = bpy.data.images.load(pics[k], check_existing=True); data and try_set(im.colorspace_settings, 'name', 'Non-Color'); return t.add('ShaderNodeTexImage', image=im)
    have = {k for k, f in pics.items() if f and os.path.exists(f)}
    if 'base' in have: t.put(p.inputs['Base Color'], picture('base', False).outputs['Color'])
    if 'orm' in have: s = t.add('ShaderNodeSeparateColor', Color=picture('orm', True).outputs['Color']); t.put(p.inputs['Roughness'], s.outputs[1]); t.put(p.inputs['Metallic'], s.outputs[2])
    if 'normal' in have: n = t.add('ShaderNodeNormalMap', Color=picture('normal', True).outputs['Color']); t.put(p.inputs['Normal'], n.outputs[0])
    return m

def coats(kind):      # what a thing is painted with: its own colours, point by point, and how it shines
    name, rough, metal, glow = kind; m, t = material(name); c = t.add('ShaderNodeVertexColor'); c.layer_name = 'Colour'; p = t.add('ShaderNodeBsdfPrincipled', Roughness=rough, Metallic=metal); t.put(p.inputs['Base Color'], c.outputs[0]); o = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], o.inputs['Surface'])
    if glow: t.put(p.inputs['Emission Color'], c.outputs[0]); t.put(p.inputs['Emission Strength'], glow)
    return m

def main():
    a = asked(); folder = os.path.abspath(a.folder); S = json.load(open(os.path.join(folder, 'scene.json')))
    if S.get('schema') != 'arcadia.scene/1': raise SystemExit('this is not a scene of Arcadia\'s: scene.json says ' + str(S.get('schema')))
    from mathutils import Euler, Quaternion, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.filepaths.save_version = 0; scene = bpy.context.scene; scene.name = S['name'][:60]; t0 = time.time(); S.setdefault('rate', 24); S['frames'] = max(2, int(a.seconds * 24)); quality(scene, a, S); scene.view_settings.exposure = -0.55; world(S, scene); raw = open(os.path.join(folder, 'mesh.bin'), 'rb').read(); coat = {}
    def read(kind, at, n): v = array.array(kind); v.frombytes(raw[at:at + n * v.itemsize]); return v
    shapes, lo, hi = {}, [1e9] * 3, [-1e9] * 3
    for g in S['shapes']:
        me = bpy.data.meshes.new(g['name'][:60]); n, k = g['points'], g['corners']; me.vertices.add(n); me.vertices.foreach_set('co', read('f', g['at'], n * 3)); tri = read('I', g['tri'], k); me.loops.add(k); me.loops.foreach_set('vertex_index', array.array('i', tri)); me.polygons.add(k // 3); me.polygons.foreach_set('loop_start', array.array('i', range(0, k, 3)))
        try: me.polygons.foreach_set('loop_total', array.array('i', [3] * (k // 3)))
        except (AttributeError, RuntimeError, TypeError): pass
        col = me.color_attributes.new('Colour', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', read('f', g['col'], n * 4)); me.update(calc_edges=True); me.validate(); coat_ = tuple(g['coat']); uv = read('f', g['uv'], n * 2) if g.get('uv') is not None else None; me.materials.append(pictured(g) if uv else coat.get(coat_) or coat.setdefault(coat_, coats(coat_)))
        if uv: u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', array.array('f', [c for l in me.loops for c in (uv[l.vertex_index * 2], uv[l.vertex_index * 2 + 1])]))
        if g.get('smooth'):
            try: me.shade_smooth_by_angle(angle=math.radians(38)) if hasattr(me, 'shade_smooth_by_angle') else me.shade_smooth()
            except (AttributeError, RuntimeError, TypeError): me.shade_smooth()
        shapes[g['id']] = me
    made_of = []
    for th in S['things']:
        o = bpy.data.objects.new(th['name'][:60], shapes[th['shape']]); x, y, z = th['pos']; o.location = (x, -z, y); q = th['quat']; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Quaternion((q[3], q[0], -q[2], q[1])); o.scale = [th.get('scale', 1)] * 3; scene.collection.objects.link(o); made_of.append(o)
    bpy.context.view_layer.update()
    for o in made_of:
        if o.name.startswith('Ground'): continue
        for c in o.bound_box:
            p = o.matrix_world @ Vector(c)
            for i in range(3): lo[i] = min(lo[i], p[i]); hi[i] = max(hi[i], p[i])
    if hi[0] < lo[0]: lo, hi = [-3, -3, 0], [3, 3, 2]
    mid, size = Vector([(lo[i] + hi[i]) / 2 for i in range(3)]), max(0.2, max(hi[i] - lo[i] for i in range(3)))
    if S.get('stand'): m, t = material('Studio floor'); p = t.add('ShaderNodeBsdfPrincipled', Roughness=0.6); t.put(p.inputs['Base Color'], (0.30, 0.30, 0.29, 1)); o = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], o.inputs['Surface']); floor = box('Studio floor', (size * 60, size * 60, size * 0.02), (mid.x, mid.y, lo[2] - size * 0.0101), m)
    else: floor = None
    c = S.get('camera'); cam = bpy.data.cameras.new('Camera'); eye = bpy.data.objects.new('Camera', cam); scene.collection.objects.link(eye); scene.camera = eye; cam.sensor_fit = 'VERTICAL'; cam.clip_end = 5000; cam.clip_start = size * 0.002
    if c: at, to = Vector((c['eye'][0], -c['eye'][2], c['eye'][1])), Vector((c['target'][0], -c['target'][2], c['target'][1])); cam.angle_y = math.radians(c['fov'])
    else: cam.angle_y = math.radians(30); aspect = a.width / a.height; to = mid; at = mid + Vector((0.62, -1, 0.5)).normalized() * size * 0.60 / math.tan(cam.angle_y / 2) / min(1, aspect)
    def stand(p): eye.location = p; eye.rotation_euler = (to - p).to_track_quat('-Z', 'Y').to_euler()
    stand(at); scene.frame_set(1); say(built=True, blender=bpy.app.version_string, things=len(made_of), shapes=len(shapes), size=round(size, 3)); made = {}
    def sel():
        bpy.ops.object.select_all(action='DESELECT')
        for o in made_of: o.select_set(True)
        bpy.context.view_layer.objects.active = made_of[0] if made_of else None
    out = lambda k: os.path.abspath(getattr(a, k))
    if a.blend or a.fbx:
        try: bpy.ops.file.pack_all()
        except RuntimeError: pass
    if a.blend: bpy.ops.wm.save_as_mainfile(filepath=out('blend'), compress=True); made['blend'] = out('blend'); say(made='blend')
    if a.glb: sel(); bpy.ops.export_scene.gltf(filepath=out('glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, **({'export_vertex_color': 'ACTIVE'} if bpy.app.version >= (4, 2, 0) else {})); made['glb'] = out('glb'); say(made='glb')
    if a.usd: sel(); bpy.ops.wm.usd_export(filepath=out('usd'), selected_objects_only=True); made['usd'] = out('usd'); say(made='usd')
    if a.obj: sel(); bpy.ops.wm.obj_export(filepath=out('obj'), export_selected_objects=True, export_colors=True); made['obj'] = out('obj'); say(made='obj')
    if a.stl: sel(); bpy.ops.wm.stl_export(filepath=out('stl'), export_selected_objects=True); made['stl'] = out('stl'); say(made='stl')
    if a.fbx: sel(); bpy.ops.export_scene.fbx(filepath=out('fbx'), use_selection=True, colors_type='LINEAR'); made['fbx'] = out('fbx'); say(made='fbx')
    if a.picture: stills(scene, out('picture')); bpy.ops.render.render(write_still=True); made['picture'] = out('picture'); say(made='picture')
    if a.turn:
        n = S['frames']; d = at - to; began = time.time(); scene.frame_start, scene.frame_end = 1, n; eye.rotation_mode = 'QUATERNION'
        for i in range(1, n + 1): w = (i - 1) / n * math.tau; p = to + Vector((d.x * math.cos(w) - d.y * math.sin(w), d.x * math.sin(w) + d.y * math.cos(w), d.z)); eye.location = p; eye.rotation_quaternion = (to - p).to_track_quat('-Z', 'Y'); eye.keyframe_insert('location', frame=i); eye.keyframe_insert('rotation_quaternion', frame=i)
        bpy.app.handlers.render_post.append(lambda *_: say(done=scene.frame_current, of=n, left=round((time.time() - began) / max(1, scene.frame_current) * (n - scene.frame_current)))); films(scene, out('turn')); bpy.ops.render.render(animation=True); made['turn'] = out('turn'); say(made='turn')
    say(finished=True, seconds=round(time.time() - t0, 1), files=made)

if __name__ == '__main__': main()
