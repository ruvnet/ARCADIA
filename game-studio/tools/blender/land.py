# A landscape from Arcadia's Landscapes, in Blender, with no window:
#
#   blender -b --factory-startup -P land.py -- --in <folder> --picture land.png --samples 64
#   python3 land.py --in <folder> --blend land.blend --glb land.glb --usd land.usdc        (where Blender is installed as a Python module: pip install bpy)
#
# The folder holds what the page or the MCP tools wrote (studio/land/away.js): scene.json, ground.f32 and water.f32 (heights, a net of n x n points), colour.png, and for each kind of tree its mesh, its leaves'
# picture and the places it stands at. Trees are instances on points (Geometry Nodes), so tens of thousands of them cost what a few do, and a .blend made here can be edited like any other.
# Made for Blender 4.2 and later; tried with 5.3. It runs on a processor (Cycles), and on a graphics card if it is told to (--device gpu). It reads and writes only the files that are named to it.
import argparse, array, json, math, os, sys, time
import bpy

def asked():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser(prog='land.py', description='A landscape from Arcadia, in Blender'); a = p.add_argument
    a('--in', dest='folder', required=True); a('--picture'); a('--blend'); a('--glb'); a('--usd'); a('--width', type=int, default=1280); a('--height', type=int, default=720); a('--samples', type=int, default=48)
    a('--engine', choices=['cycles', 'eevee'], default='cycles'); a('--device', choices=['cpu', 'gpu'], default='cpu'); a('--near', type=int, default=300, help='how many of the nearest trees go into a .glb')
    return p.parse_args(argv)
def say(**k): print('WATER ' + json.dumps(k), flush=True)      # (one line a step, as tools/mcp/blender.mjs reads them from all three scripts)
def try_set(o, name, *values):
    for v in values:
        try: setattr(o, name, v); return v
        except (TypeError, AttributeError, ValueError): pass
def floats(folder, name): a = array.array('f'); a.frombytes(open(os.path.join(folder, name), 'rb').read()); return a
def ints(folder, name): a = array.array('I'); a.frombytes(open(os.path.join(folder, name), 'rb').read()); return a
def linear(c): return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]

def material(name):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    m.node_tree.nodes.clear(); return m, m.node_tree
def node(t, kind, **k):
    n = t.nodes.new(kind)
    for key, v in k.items():
        if key in n.inputs:
            if isinstance(v, bpy.types.NodeSocket): t.links.new(v, n.inputs[key])
            else: n.inputs[key].default_value = v
        else: setattr(n, key, v)
    return n
def done(t, shader, disp=None): o = node(t, 'ShaderNodeOutputMaterial'); t.links.new(shader.outputs[0], o.inputs['Surface'])

def net(name, S, z, keep=None):
    n, w = S['n'], S['wide']; me = bpy.data.meshes.new(name); s = w / (n - 1); used = None
    if keep is None:
        co = array.array('f', bytes(12 * n * n)); k = 0
        for j in range(n):
            y = w / 2 - j * s
            for i in range(n): co[k] = i * s - w / 2; co[k + 1] = y; co[k + 2] = z[j * n + i]; k += 3
        quads = ((j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(n - 1) for i in range(n - 1)); loops = array.array('i', [v for q in quads for v in q]); where = range(n * n)
    else:      # water: only the squares that hold some, and where a corner is dry its height is that of the water beside it
        wide = array.array('f', z)      # (one step further than it reaches, so that the ground cuts its edge and not the net)
        for j in range(1, n - 1):
            for i in range(1, n - 1):
                k = j * n + i
                if z[k] != z[k]:
                    for q in (k - 1, k + 1, k - n, k + n, k - n - 1, k - n + 1, k + n - 1, k + n + 1):
                        if z[q] == z[q]: wide[k] = z[q]; break
        z = wide; at, co, loops, where = {}, array.array('f'), array.array('i'), []
        def corner(i, j, y):
            k = (j * n + i, round(y, 2)); v = at.get(k)
            if v is None: v = at[k] = len(where); where.append(j * n + i); co.extend((i * s - w / 2, w / 2 - j * s, y))
            return v
        for j in range(n - 1):
            for i in range(n - 1):
                c = [z[j * n + i], z[(j + 1) * n + i], z[(j + 1) * n + i + 1], z[j * n + i + 1]]; wet = [v for v in c if v == v]
                if not wet: continue
                m = sum(wet) / len(wet); c = [v if v == v else m for v in c]
                loops.extend((corner(i, j, c[0]), corner(i, j + 1, c[1]), corner(i + 1, j + 1, c[2]), corner(i + 1, j, c[3])))
    f = len(loops) // 4; me.vertices.add(len(co) // 3); me.vertices.foreach_set('co', co); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops); me.polygons.add(f); me.polygons.foreach_set('loop_start', array.array('i', range(0, 4 * f, 4)))
    try: me.polygons.foreach_set('loop_total', array.array('i', [4] * f))
    except (AttributeError, RuntimeError, TypeError): pass
    uv = me.uv_layers.new(name='UVMap'); flat = array.array('f', bytes(8 * len(loops)))
    for k, v in enumerate(loops): q = where[v]; flat[2 * k] = (q % n + 0.5) / n; flat[2 * k + 1] = 1 - (q // n + 0.5) / n
    uv.data.foreach_set('uv', flat); me.polygons.foreach_set('use_smooth', [True] * f); me.update(calc_edges=True); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def ground(S, folder):
    o = net('Ground', S, floats(folder, 'ground.f32')); m, t = material('Ground'); im = bpy.data.images.load(os.path.join(folder, 'colour.png')); im.pack(); c = node(t, 'ShaderNodeTexImage', image=im, interpolation='Cubic'); pos = node(t, 'ShaderNodeNewGeometry')
    fine = node(t, 'ShaderNodeTexNoise', Vector=pos.outputs['Position'], Scale=0.9, Detail=10.0, Roughness=0.72); hsv = node(t, 'ShaderNodeHueSaturation', Color=c.outputs['Color'], Saturation=1.05); ramp = node(t, 'ShaderNodeMapRange'); t.links.new(fine.outputs[0], ramp.inputs[0]); ramp.inputs[1].default_value = 0.25; ramp.inputs[2].default_value = 0.75; ramp.inputs[3].default_value = 0.55; ramp.inputs[4].default_value = 1.15; t.links.new(ramp.outputs[0], hsv.inputs['Value'])
    bump = node(t, 'ShaderNodeBump', Height=fine.outputs[0], Strength=0.55, Distance=0.35); p = node(t, 'ShaderNodeBsdfPrincipled', Roughness=0.92); t.links.new(hsv.outputs[0], p.inputs['Base Color']); t.links.new(bump.outputs[0], p.inputs['Normal']); done(t, p); o.data.materials.append(m); return o

def water(S, folder):
    if not S.get('water'): return None
    o = net('Water', S, floats(folder, 'water.f32'), keep=True); m, t = material('Water'); pos = node(t, 'ShaderNodeNewGeometry'); n = node(t, 'ShaderNodeTexNoise', Vector=pos.outputs['Position'], Scale=0.8, Detail=7.0, Roughness=0.6); b = node(t, 'ShaderNodeBump', Height=n.outputs[0], Strength=0.12, Distance=0.3)
    clear = node(t, 'ShaderNodeBsdfTransparent', Color=(0.42, 0.66, 0.64, 1)); body = node(t, 'ShaderNodeBsdfDiffuse', Color=(0.012, 0.055, 0.06, 1)); gloss = node(t, 'ShaderNodeBsdfGlossy', Roughness=0.06); t.links.new(b.outputs[0], gloss.inputs['Normal']); in_ = node(t, 'ShaderNodeMixShader'); in_.inputs[0].default_value = 0.55; t.links.new(clear.outputs[0], in_.inputs[1]); t.links.new(body.outputs[0], in_.inputs[2])
    f = node(t, 'ShaderNodeFresnel', IOR=1.333); t.links.new(b.outputs[0], f.inputs['Normal']); mix = node(t, 'ShaderNodeMixShader'); t.links.new(f.outputs[0], mix.inputs[0]); t.links.new(in_.outputs[0], mix.inputs[1]); t.links.new(gloss.outputs[0], mix.inputs[2]); done(t, mix); o.data.materials.append(m)
    if S.get('sea'):
        h, F = S['wide'] / 2 - 0.5, 9000; me = bpy.data.meshes.new('Sea, far off'); me.from_pydata([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0), (-F, -F, 0), (F, -F, 0), (F, F, 0), (-F, F, 0)], [], [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]); me.materials.append(m); bpy.context.scene.collection.objects.link(bpy.data.objects.new('Sea, far off', me))
    return o

def part(folder, K, what, mat):
    p, q, uv = floats(folder, '%s-%s.pos' % (K['file'], what)), ints(folder, '%s-%s.idx' % (K['file'], what)), floats(folder, '%s-%s.uv' % (K['file'], what)); n = len(p) // 3; co = array.array('f', bytes(12 * n))
    for i in range(n): co[3 * i] = p[3 * i]; co[3 * i + 1] = -p[3 * i + 2]; co[3 * i + 2] = p[3 * i + 1]
    return co, q, uv, mat
def tree(folder, K, leaves):
    bark, t = material(K['name'] + ' bark'); pr = node(t, 'ShaderNodeBsdfPrincipled', Roughness=0.9); pr.inputs['Base Color'].default_value = (*linear(K['bark']), 1); done(t, pr); parts = [part(folder, K, 'wood', bark)] if K.get('wood') else []
    if K.get('leaves'):
        key = K['sheet']
        if key not in leaves:
            m, t = material(K['name'] + ' leaves'); im = bpy.data.images.load(os.path.join(folder, key)); im.pack(); i = node(t, 'ShaderNodeTexImage', image=im); d = node(t, 'ShaderNodeBsdfDiffuse'); tr = node(t, 'ShaderNodeBsdfTranslucent'); gain = node(t, 'ShaderNodeHueSaturation', Color=i.outputs['Color'], Value=1.25); t.links.new(gain.outputs[0], d.inputs['Color']); t.links.new(gain.outputs[0], tr.inputs['Color']); a = node(t, 'ShaderNodeMixShader'); a.inputs[0].default_value = 0.38; t.links.new(d.outputs[0], a.inputs[1]); t.links.new(tr.outputs[0], a.inputs[2])
            cut = node(t, 'ShaderNodeMath', operation='GREATER_THAN'); t.links.new(i.outputs['Alpha'], cut.inputs[0]); cut.inputs[1].default_value = K['cut']; no = node(t, 'ShaderNodeBsdfTransparent'); mx = node(t, 'ShaderNodeMixShader'); t.links.new(cut.outputs[0], mx.inputs[0]); t.links.new(no.outputs[0], mx.inputs[1]); t.links.new(a.outputs[0], mx.inputs[2]); done(t, mx); try_set(m, 'surface_render_method', 'DITHERED'); leaves[key] = m
        parts.append(part(folder, K, 'leaves', leaves[key]))
    me = bpy.data.meshes.new(K['name']); nv = sum(len(p[0]) // 3 for p in parts); nf = sum(len(p[1]) // 3 for p in parts); co, ix, uvs, mi, base = array.array('f'), array.array('i'), array.array('f'), array.array('i'), 0
    for s, (c, q, uv, m) in enumerate(parts):
        me.materials.append(m); co.extend(c); ix.extend(v + base for v in q); mi.extend([s] * (len(q) // 3)); base += len(c) // 3
        for v in q: uvs.append(uv[2 * v]); uvs.append(1 - uv[2 * v + 1])
    me.vertices.add(nv); me.vertices.foreach_set('co', co); me.loops.add(3 * nf); me.loops.foreach_set('vertex_index', ix); me.polygons.add(nf); me.polygons.foreach_set('loop_start', array.array('i', range(0, 3 * nf, 3)))
    try: me.polygons.foreach_set('loop_total', array.array('i', [3] * nf))
    except (AttributeError, RuntimeError, TypeError): pass
    me.polygons.foreach_set('material_index', mi); me.uv_layers.new(name='UVMap').data.foreach_set('uv', uvs); me.polygons.foreach_set('use_smooth', [True] * nf); me.update(calc_edges=True); return bpy.data.objects.new(K['name'], me)

def planted(K, o, at, home):      # one tree, and a cloud of points that says where it stands, which way it is turned and how large it is
    n = len(at) // 5; me = bpy.data.meshes.new(K['name'] + ' places'); me.vertices.add(n); co, yaw, size = array.array('f', bytes(12 * n)), array.array('f', bytes(4 * n)), array.array('f', bytes(4 * n))
    for i in range(n): x, y, z, a, s = at[5 * i:5 * i + 5]; co[3 * i], co[3 * i + 1], co[3 * i + 2] = x, -z, y; yaw[i] = a; size[i] = s
    me.vertices.foreach_set('co', co); me.attributes.new('yaw', 'FLOAT', 'POINT').data.foreach_set('value', yaw); me.attributes.new('size', 'FLOAT', 'POINT').data.foreach_set('value', size); p = bpy.data.objects.new(K['name'] + ' places', me); bpy.context.scene.collection.objects.link(p)
    g = bpy.data.node_groups.new('Plant ' + K['name'], 'GeometryNodeTree'); g.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry'); i_, o_ = g.nodes.new('NodeGroupInput'), g.nodes.new('NodeGroupOutput'); put = g.nodes.new('GeometryNodeInstanceOnPoints'); info = g.nodes.new('GeometryNodeObjectInfo'); info.inputs['Object'].default_value = o
    def value(name): a = g.nodes.new('GeometryNodeInputNamedAttribute'); a.data_type = 'FLOAT'; a.inputs['Name'].default_value = name; return next(s for s in a.outputs if s.enabled and s.name == 'Attribute')
    xyz = g.nodes.new('ShaderNodeCombineXYZ'); g.links.new(value('yaw'), xyz.inputs['Z']); turn = g.nodes.new('FunctionNodeEulerToRotation'); g.links.new(xyz.outputs[0], turn.inputs[0]); big = g.nodes.new('ShaderNodeCombineXYZ'); s = value('size')
    for k in range(3): g.links.new(s, big.inputs[k])
    g.links.new(i_.outputs[0], put.inputs['Points']); g.links.new(info.outputs['Geometry'], put.inputs['Instance']); g.links.new(turn.outputs[0], put.inputs['Rotation']); g.links.new(big.outputs[0], put.inputs['Scale']); g.links.new(put.outputs[0], o_.inputs[0]); p.modifiers.new('Plant', 'NODES').node_group = g; home.objects.link(o); return n

def light(S, scene):
    h = S['hour']; up = max(4.0, 62 * math.sin(math.pi * max(0.0, min(1.0, (h - 5.6) / 13.2)))); round_ = math.radians((h - 12) * 15); w = bpy.data.worlds.new('Sky'); scene.world = w
    if not w.node_tree: w.use_nodes = True
    t = w.node_tree; t.nodes.clear(); sky = node(t, 'ShaderNodeTexSky'); try_set(sky, 'sky_type', 'MULTIPLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE')
    for k, v in (('sun_elevation', math.radians(up)), ('sun_rotation', round_), ('sun_disc', False), ('air_density', 1.0), ('dust_density', 1.0), ('aerosol_density', 1.0)):
        if hasattr(sky, k): try_set(sky, k, v)
    bg = node(t, 'ShaderNodeBackground', Strength=0.14); t.links.new(sky.outputs[0], bg.inputs['Color']); o = node(t, 'ShaderNodeOutputWorld'); t.links.new(bg.outputs[0], o.inputs['Surface'])
    sun = bpy.data.lights.new('Sun', 'SUN'); warm = min(1, up / 35); sun.energy = 1.6 + 2.6 * min(1, up / 40); sun.angle = math.radians(0.8); sun.color = (1, 0.72 + 0.24 * warm, 0.48 + 0.44 * warm); l = bpy.data.objects.new('Sun', sun); l.rotation_euler = (math.pi / 2 - math.radians(up), 0, math.pi - round_); scene.collection.objects.link(l)
def camera(S, scene, a):
    from mathutils import Vector
    top = S['high']; c = S.get('camera') or {'eye': [0, top + 60, S['wide'] * 0.30], 'target': [0, S['low'] * 0.5 + top * 0.3, 0], 'fov': 45}; up = lambda p: Vector((p[0], -p[2], p[1])); cam = bpy.data.cameras.new('Camera'); o = bpy.data.objects.new('Camera', cam); eye, to = up(c['eye']), up(c['target']); o.location = eye; o.rotation_euler = (to - eye).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(c['fov']); cam.clip_start = 0.1; cam.clip_end = 20000; scene.collection.objects.link(o); scene.camera = o
def quality(scene, a, S):
    r = scene.render; r.resolution_x, r.resolution_y, r.resolution_percentage = a.width, a.height, 100; try_set(scene.view_settings, 'view_transform', 'AgX', 'Filmic'); try_set(scene.view_settings, 'look', 'AgX - Medium High Contrast', 'None'); scene.view_settings.exposure = 0.35
    if a.engine == 'eevee': try_set(r, 'engine', 'BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'); return
    r.engine = 'CYCLES'; c = scene.cycles; c.samples = a.samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; try_set(c, 'use_denoising', True); c.max_bounces = 6; c.transparent_max_bounces = 24; c.diffuse_bounces = 2; c.caustics_reflective = c.caustics_refractive = False
    if a.device == 'gpu':
        p = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'METAL', 'HIP', 'ONEAPI'):
            if try_set(p, 'compute_device_type', kind):
                p.get_devices()
                if any(d.type == kind for d in p.devices): c.device = 'GPU'; [setattr(d, 'use', True) for d in p.devices]; break

def main():
    a = asked(); folder = os.path.abspath(a.folder); S = json.load(open(os.path.join(folder, 'scene.json'))); t0 = time.time()
    if S.get('format') != 'arcadia.land-for-blender/1': raise SystemExit('this is not a landscape: scene.json says ' + str(S.get('format')))
    if os.path.getsize(os.path.join(folder, 'ground.f32')) != 4 * S['n'] ** 2: raise SystemExit('ground.f32 is not whole')
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.filepaths.save_version = 0; scene = bpy.context.scene; scene.name = S['name'][:60]; scene.unit_settings.system = 'METRIC'; quality(scene, a, S); light(S, scene); camera(S, scene, a); g = ground(S, folder); w = water(S, folder); say(made='ground', seconds=round(time.time() - t0, 1))
    home = bpy.data.collections.new('Trees to copy'); scene.collection.children.link(home); leaves, many, kinds = {}, 0, []
    for K in S['kinds']: o = tree(folder, K, leaves); at = floats(folder, K['file'] + '.at'); many += planted(K, o, at, home); kinds.append((o, at))
    bpy.context.view_layer.layer_collection.children[home.name].exclude = False; home.hide_render = home.hide_viewport = True; say(made='trees', kinds=len(kinds), standing=many, seconds=round(time.time() - t0, 1)); out = {}
    if a.blend: p = os.path.abspath(a.blend); bpy.ops.wm.save_as_mainfile(filepath=p, compress=True); out['blend'] = p; say(made='blend', path=p)
    if a.usd: p = os.path.abspath(a.usd); bpy.ops.wm.usd_export(filepath=p); out['usd'] = p; say(made='usd', path=p)
    if a.picture:
        p = os.path.abspath(a.picture); scene.render.filepath = p; scene.render.image_settings.file_format = 'JPEG' if p.lower().endswith(('.jpg', '.jpeg')) else 'PNG'; bpy.ops.render.render(write_still=True); out['picture'] = p; say(made='picture', path=p, seconds=round(time.time() - t0, 1))
    if a.glb:      # (a .glb knows no clouds of points: the nearest trees go along as things of their own that share their meshes)
        near = sorted(((at[5 * i] ** 2 + at[5 * i + 2] ** 2, o, at[5 * i:5 * i + 5]) for o, at in kinds for i in range(len(at) // 5)), key=lambda q: q[0])[:a.near]; bpy.ops.object.select_all(action='DESELECT')
        for o in scene.objects:
            if o.name.endswith(' places'): o.hide_render = True
        for _, o, (x, y, z, yaw, s) in near: c = bpy.data.objects.new(o.name, o.data); c.location = (x, -z, y); c.rotation_euler = (0, 0, yaw); c.scale = (s, s, s); scene.collection.objects.link(c); c.select_set(True)
        g.select_set(True); w and w.select_set(True); p = os.path.abspath(a.glb); bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_apply=False); out['glb'] = p; say(made='glb', path=p, trees=len(near))
    say(finished=True, seconds=round(time.time() - t0, 1), files=list(out.values()), made=out)
main()
