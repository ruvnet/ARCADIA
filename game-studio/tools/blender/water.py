# Water from Arcadia's Water Lab, in Blender, with no window:
#
#   blender -b --factory-startup -P water.py -- --in <folder> --picture still.png --frame 40 --samples 64
#   python3 water.py --in <folder> --film sea.mp4 --blend sea.blend --glb sea.glb --usd sea.usdc --abc sea.abc        (where Blender is installed as a Python module: pip install bpy)
#
# The folder holds what the lab wrote (studio/lab/blender.js): scene.json, surface.pc2 (how every point of the surface moves), foam/0001.png ..., and for a tank floor.f32. The surface is moved by
# Blender's own Mesh Cache modifier, so a .blend made here plays by itself, in any Blender, with no script and no add-on. Made for Blender 4.2 and later; tried with 5.3.
# It runs on a processor (Cycles), and on a graphics card if it is told to (--device gpu). It reads and writes only the files that are named to it.
import argparse, array, json, math, os, sys, time
import bpy

def asked():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser(prog='water.py', description='Water from the Water Lab, in Blender'); a = p.add_argument
    a('--in', dest='folder', required=True); a('--picture'); a('--film'); a('--frames', help='a folder for single pictures'); a('--blend'); a('--glb'); a('--usd'); a('--abc'); a('--frame', type=int, default=0, help='which picture (the default is the middle one)')
    a('--width', type=int, default=1280); a('--height', type=int, default=720); a('--samples', type=int, default=48); a('--engine', choices=['cycles', 'eevee'], default='cycles'); a('--device', choices=['cpu', 'gpu'], default='cpu'); a('--first', type=int, default=1); a('--last', type=int, default=0); a('--threads', type=int, default=0); a('--shapes', type=int, default=40, help='how many shapes a .glb moves through')
    return p.parse_args(argv)

def say(**k): print('WATER ' + json.dumps(k), flush=True)      # (one line a step: whoever started this reads them)
def try_set(o, name, *values):      # (names of settings change from one Blender to the next: the first that is known here is taken)
    for v in values:
        try: setattr(o, name, v); return v
        except (TypeError, AttributeError, ValueError): pass

class Tree:      # a material written down shortly
    def __init__(self, t): self.t = t; t.nodes.clear()
    def add(self, kind, **k):
        n = self.t.nodes.new(kind)
        for key, v in k.items():
            if key in n.inputs: self.put(n.inputs[key], v)
            else: setattr(n, key, v)
        return n
    def put(self, socket, v):
        if isinstance(v, bpy.types.NodeSocket): self.t.links.new(v, socket)
        elif isinstance(v, bpy.types.Node): self.t.links.new(v.outputs[0], socket)
        else: socket.default_value = v
    def to(self, a, b): self.t.links.new(a, b)
    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.add('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is not None: self.put(n.inputs[i], v)
        return n.outputs[0]

def material(name):
    m = bpy.data.materials.new(name)
    if not m.node_tree: m.use_nodes = True
    return m, Tree(m.node_tree)
def linear(c): return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]

def grid(name, nx, nz, w, d, z=None, rim=0):
    me = bpy.data.meshes.new(name); xs = [(i / (nx - 1) - 0.5) * w for i in range(nx)]; ys = [-(j / (nz - 1) - 0.5) * d for j in range(nz)]; co = array.array('f', bytes(12 * nx * nz)); k = 0
    for j in range(nz):
        for i in range(nx): co[k] = xs[i]; co[k + 1] = ys[j]; co[k + 2] = z[j * nx + i] if z else 0; k += 3
    faces = [(j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1) for j in range(nz - 1) for i in range(nx - 1)]; n = nx * nz; faces += [(n + e * 2 + 1, n + e * 2 + 3, n + e * 2 + 2, n + e * 2) for e in range(rim - 1)]; co.extend([0.0] * (rim * 6)); me.from_pydata([], [], []); me.vertices.add(n + rim * 2); me.vertices.foreach_set('co', co); loops = array.array('i', [v for f in faces for v in f]); me.loops.add(len(loops)); me.loops.foreach_set('vertex_index', loops); me.polygons.add(len(faces)); me.polygons.foreach_set('loop_start', array.array('i', range(0, len(loops), 4)))
    try: me.polygons.foreach_set('loop_total', array.array('i', [4] * len(faces)))
    except (AttributeError, RuntimeError, TypeError): pass
    uv = me.uv_layers.new(name='UVMap'); uv.data.foreach_set('uv', array.array('f', [c for v in loops for c in (((v % nx + 0.5) / nx, 1 - (v // nx + 0.5) / nz) if v < n else (0.5 / nx, 0.5 / nz))])); me.update(calc_edges=True); me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def world(S, scene):
    w = bpy.data.worlds.new('Sky'); scene.world = w
    if not w.node_tree: w.use_nodes = True
    t = Tree(w.node_tree); sky = t.add('ShaderNodeTexSky'); try_set(sky, 'sky_type', 'MULTIPLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'); up, round_ = math.radians(S['sun']['up']), math.radians(S['sun']['round'])
    for k, v in (('sun_elevation', up), ('sun_rotation', round_), ('sun_disc', True), ('sun_intensity', 0.35), ('air_density', 1.0), ('dust_density', 1.1), ('aerosol_density', 1.1)):
        if hasattr(sky, k): try_set(sky, k, v)
    bg = t.add('ShaderNodeBackground', Color=sky, Strength=0.10 if S['kind'] == 'tank' else 0.13); out = t.add('ShaderNodeOutputWorld'); t.to(bg.outputs[0], out.inputs['Surface'])
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = (2.4 if S['kind'] == 'tank' else 1.2) + 1.9 * min(1, S['sun']['up'] / 40); sun.angle = math.radians(1.2); warm = min(1, S['sun']['up'] / 35); sun.color = (1, 0.70 + 0.27 * warm, 0.44 + 0.50 * warm); o = bpy.data.objects.new('Sun', sun); o.rotation_euler = (math.pi / 2 - up, 0, -round_ + math.pi); scene.collection.objects.link(o)

def foam_of(t, S, folder, scale):
    first = os.path.join(folder, 'foam', '0001.png')
    if not os.path.exists(first): return None
    im = bpy.data.images.load(first); im.source = 'SEQUENCE'; try_set(im.colorspace_settings, 'name', 'Non-Color'); n = t.add('ShaderNodeTexImage', image=im, interpolation='Cubic', extension='EXTEND'); u = n.image_user; u.frame_duration = S['frames']; u.frame_start = 1; u.frame_offset = 0; u.use_auto_refresh = True
    where = t.add('ShaderNodeNewGeometry'); noise = t.add('ShaderNodeTexNoise', Vector=where.outputs['Position'], Scale=scale, Detail=9.0, Roughness=0.68); grain = t.math('MULTIPLY', t.math('SUBTRACT', noise.outputs[0], 0.5), 1.7); return t.math('MULTIPLY', t.math('SUBTRACT', t.math('ADD', n.outputs['Color'], t.math('MULTIPLY', grain, t.math('MINIMUM', t.math('MULTIPLY', n.outputs['Color'], 4.0), 1.0))), 0.30), 1.5, clamp=True)

def surface(S, folder):
    nx, nz = S['points']; w, d = S['size']; o = grid('Water', nx, nz, w, d, None, S.get('rim', 0)); c = o.modifiers.new('Waves', 'MESH_CACHE'); c.cache_format = 'PC2'; c.filepath = os.path.join(folder, 'surface.pc2'); c.frame_start = 1; c.frame_scale = 1; c.interpolation = 'LINEAR'; c.deform_mode = 'OVERWRITE'; c.time_mode = 'FRAME'; c.play_mode = 'SCENE'
    m, t = material('Water'); tank = S['kind'] == 'tank'; col = linear(S['colour']); out = t.add('ShaderNodeOutputMaterial'); foam = foam_of(t, S, folder, 9.0 if tank else 1.6); p = t.add('ShaderNodeBsdfPrincipled', Roughness=0.03 if tank else 0.07, IOR=1.333)
    if tank: t.put(p.inputs['Base Color'], (0.90, 0.97, 0.98, 1)); t.put(p.inputs['Transmission Weight'], 1.0); v = t.add('ShaderNodeVolumeAbsorption', Color=(0.30, 0.78, 0.82, 1), Density=0.2); t.to(v.outputs[0], out.inputs['Volume'])
    else:      # the sea: dark, with light in the thin tops of its waves, and the small ripples that a net so coarse cannot hold
        where = t.add('ShaderNodeNewGeometry'); sep = t.add('ShaderNodeSeparateXYZ', Vector=where.outputs['Position']); high = t.math('MULTIPLY', t.math('SUBTRACT', sep.outputs['Z'], 0.15), 0.5, clamp=True); mix = t.add('ShaderNodeMix', data_type='RGBA'); t.put(mix.inputs['Factor'], high); rgba = [s for s in mix.inputs if s.type == 'RGBA']; t.put(rgba[0], (*[v * 0.55 for v in col], 1)); t.put(rgba[1], (col[0] * 1.6 + 0.004, col[1] * 2.0 + 0.02, col[2] * 1.7 + 0.02, 1)); t.put(p.inputs['Base Color'], [s for s in mix.outputs if s.type == 'RGBA'][0]); time_ = t.add('ShaderNodeValue'); time_.outputs[0].driver_add('default_value').driver.expression = 'frame / %g' % S['rate']; a = t.add('ShaderNodeTexNoise', noise_dimensions='4D', Vector=where.outputs['Position'], W=time_, Scale=1.1, Detail=7.0, Roughness=0.62); b = t.add('ShaderNodeBump', Strength=0.32, Distance=0.16, Height=a.outputs[0]); t.put(p.inputs['Normal'], b)
    last = p
    if foam is not None: f = t.add('ShaderNodeBsdfDiffuse', Color=(0.80, 0.85, 0.86, 1), Roughness=0.9); last = t.add('ShaderNodeMixShader'); t.put(last.inputs[0], foam); t.to(p.outputs[0], last.inputs[1]); t.to(f.outputs[0], last.inputs[2])
    t.to(last.outputs[0], out.inputs['Surface']); o.data.materials.append(m); return o

def box(name, size, at, mat):
    x, y, z = (v / 2 for v in size); me = bpy.data.meshes.new(name); me.from_pydata([(sx * x, sy * y, sz * z) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o = bpy.data.objects.new(name, me); o.location = at; me.materials.append(mat); bpy.context.scene.collection.objects.link(o); return o

def tank(S, folder):
    nx, nz = S['points']; w, d = S['size']; top = S['tank']['top']; z = array.array('f'); z.frombytes(open(os.path.join(folder, 'floor.f32'), 'rb').read()); bed = grid('Floor', nx, nz, w, d, z); m, t = material('Tiles'); where = t.add('ShaderNodeNewGeometry'); sep = t.add('ShaderNodeSeparateXYZ', Vector=where.outputs['Position'])
    def lines(every, thick):
        near = [t.math('SUBTRACT', 0.5, t.math('ABSOLUTE', t.math('SUBTRACT', t.math('FRACT', t.math('DIVIDE', t.math('ADD', sep.outputs[a], 100.0), every)), 0.5))) for a in ('X', 'Y')]; return t.math('LESS_THAN', t.math('MINIMUM', *near), thick / every)
    line = t.math('MAXIMUM', t.math('MULTIPLY', lines(0.5, 0.009), 0.55), t.math('MULTIPLY', lines(2.0, 0.02), 0.85)); ramp = t.add('ShaderNodeMix', data_type='RGBA'); t.put(ramp.inputs['Factor'], t.math('MULTIPLY', sep.outputs['Z'], 2.2, clamp=True)); c = [s for s in ramp.inputs if s.type == 'RGBA']; t.put(c[0], (0.52, 0.66, 0.68, 1)); t.put(c[1], (0.55, 0.47, 0.34, 1)); mix = t.add('ShaderNodeMix', data_type='RGBA'); t.put(mix.inputs['Factor'], line); c = [s for s in mix.inputs if s.type == 'RGBA']; t.put(c[0], [s for s in ramp.outputs if s.type == 'RGBA'][0]); t.put(c[1], (0.03, 0.09, 0.11, 1)); p = t.add('ShaderNodeBsdfPrincipled', Roughness=0.45); t.put(p.inputs['Base Color'], [s for s in mix.outputs if s.type == 'RGBA'][0]); out = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], out.inputs['Surface']); bed.data.materials.append(m)
    def plain(name, colour, rough, metal=0.0): m, t = material(name); p = t.add('ShaderNodeBsdfPrincipled', Roughness=rough, Metallic=metal); t.put(p.inputs['Base Color'], (*colour, 1)); o = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], o.inputs['Surface']); return m
    steel, stone, ground = plain('Steel', (0.05, 0.06, 0.065), 0.35, 1.0), plain('Plinth', (0.32, 0.32, 0.31), 0.8), plain('Hall floor', (0.115, 0.118, 0.12), 0.6); e = 0.07; g, t = material('Glass'); a = t.add('ShaderNodeBsdfTransparent', Color=(0.93, 0.98, 0.97, 1)); b = t.add('ShaderNodeBsdfGlossy', Roughness=0.02); f = t.add('ShaderNodeLayerWeight', Blend=0.5); q = t.add('ShaderNodeMixShader'); t.put(q.inputs[0], t.math('ADD', t.math('MULTIPLY', t.math('POWER', f.outputs['Facing'], 5.0), 0.85), 0.035)); t.to(a.outputs[0], q.inputs[1]); t.to(b.outputs[0], q.inputs[2]); o = t.add('ShaderNodeOutputMaterial'); t.to(q.outputs[0], o.inputs['Surface'])
    for s in (-1, 1):
        for at in ([(-w / 2, s * (d / 2 + 0.012), 0), (w / 2, s * (d / 2 + 0.012), 0), (w / 2, s * (d / 2 + 0.012), top), (-w / 2, s * (d / 2 + 0.012), top)], [(s * (w / 2 + 0.012), -d / 2, 0), (s * (w / 2 + 0.012), d / 2, 0), (s * (w / 2 + 0.012), d / 2, top), (s * (w / 2 + 0.012), -d / 2, top)]): me = bpy.data.meshes.new('Glass'); me.from_pydata(at, [], [(0, 1, 2, 3)]); me.materials.append(g); bpy.context.scene.collection.objects.link(bpy.data.objects.new('Glass', me))
        box('Rim', (w + 3 * e, e, e), (0, s * (d / 2 + e / 2), top), steel); box('Rim', (e, d + e, e), (s * (w / 2 + e / 2), 0, top), steel)
        for k in (-1, -0.5, 0, 0.5, 1): box('Post', (e, e, top), (k * (w / 2 + (e / 2 if abs(k) == 1 else 0)), s * (d / 2 + e / 2), top / 2), steel)
    box('Plinth', (w + 0.9, d + 0.9, 0.55), (0, 0, -0.335), stone); box('Hall', (160, 160, 0.1), (0, 0, -0.66), ground)
    # (light that is gathered by the waves and thrown on the floor: Cycles looks for it if it is told who throws, who catches, and which light)
    for o, k in ((bpy.data.objects['Water'], 'is_caustics_caster'), (bed, 'is_caustics_receiver')): try_set(o.cycles, k, True) if hasattr(o, 'cycles') else None
    sun = bpy.data.lights.get('Sun'); try_set(sun.cycles, 'is_caustics_light', True) if sun and hasattr(sun, 'cycles') else None

def camera(S, scene, width, height):
    from mathutils import Vector
    c, up = S['camera'], lambda p: Vector((p[0], -p[2], p[1])); cam = bpy.data.cameras.new('Camera'); o = bpy.data.objects.new('Camera', cam); eye, to = up(c['eye']), up(c['target']); o.location = eye; o.rotation_euler = (to - eye).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(c['fov']); cam.clip_end = 4000; cam.clip_start = 0.05; scene.collection.objects.link(o); scene.camera = o

def far_sea(S, water):      # the sea goes on to the horizon, without waves one could tell from there
    h = S['size'][0] / 2 - 0.02; F = 4000; me = bpy.data.meshes.new('Sea, far off'); me.from_pydata([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0), (-F, -F, 0), (F, -F, 0), (F, F, 0), (-F, F, 0)], [], [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (7, 4, 0, 3)]); o = bpy.data.objects.new('Sea, far off', me); bpy.context.scene.collection.objects.link(o); m, t = material('Sea, far off'); col = linear(S['colour']); where = t.add('ShaderNodeNewGeometry'); a = t.add('ShaderNodeTexNoise', Vector=where.outputs['Position'], Scale=0.12, Detail=12.0, Roughness=0.7); b = t.add('ShaderNodeBump', Strength=0.55, Distance=1.2, Height=a.outputs[0]); p = t.add('ShaderNodeBsdfPrincipled', Roughness=0.16, IOR=1.333, Normal=b); t.put(p.inputs['Base Color'], (*[v * 0.7 for v in col], 1)); out = t.add('ShaderNodeOutputMaterial'); t.to(p.outputs[0], out.inputs['Surface']); o.data.materials.append(m)

def quality(scene, a, S):
    r = scene.render; r.resolution_x, r.resolution_y, r.resolution_percentage = a.width, a.height, 100; r.fps = int(round(S['rate'])); scene.frame_start, scene.frame_end = 1, S['frames']
    if a.threads: r.threads_mode = 'FIXED'; r.threads = a.threads
    if a.engine == 'eevee': try_set(r, 'engine', 'BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT')
    else:
        r.engine = 'CYCLES'; c = scene.cycles; c.samples = a.samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; try_set(c, 'use_denoising', True); try_set(c, 'denoiser', 'OPENIMAGEDENOISE'); c.max_bounces = 10; c.transmission_bounces = 8; c.transparent_max_bounces = 16; c.caustics_reflective = False; c.caustics_refractive = True; try_set(c, 'sample_clamp_indirect', 4.0); r.use_persistent_data = True
        if a.device == 'gpu':
            prefs = bpy.context.preferences.addons['cycles'].preferences
            for kind in ('OPTIX', 'CUDA', 'METAL', 'HIP', 'ONEAPI'):
                try: prefs.compute_device_type = kind; prefs.get_devices()
                except TypeError: continue
                if any(d.type == kind for d in prefs.devices):
                    for d in prefs.devices: d.use = d.type == kind
                    c.device = 'GPU'; say(device=kind); break
            else: say(device='CPU', note='no graphics card was found')
    try_set(scene.view_settings, 'view_transform', 'AgX', 'Filmic'); try_set(scene.view_settings, 'look', 'AgX - Medium High Contrast', 'Medium High Contrast', 'None'); scene.view_settings.exposure = -0.15 if S['kind'] == 'tank' else -0.35

def films(scene, path):
    s = scene.render.image_settings; try_set(s, 'media_type', 'VIDEO'); s.file_format = 'FFMPEG'; f = scene.render.ffmpeg; f.format = 'MPEG4'; f.codec = 'H264'; f.constant_rate_factor = 'HIGH'; f.gopsize = 24; try_set(f, 'audio_codec', 'NONE'); scene.render.filepath = path; scene.render.use_file_extension = False
def stills(scene, path): s = scene.render.image_settings; try_set(s, 'media_type', 'IMAGE'); s.file_format = 'JPEG' if path.lower().endswith(('.jpg', '.jpeg')) else 'PNG'; s.color_mode = 'RGB'; scene.render.filepath = path; scene.render.use_file_extension = False

def shapes(S, folder, water, many):      # a .glb has no point cache: the surface is given as so many shapes that follow one another
    nx, nz = S['points']; n = nx * nz + 2 * S.get('rim', 0); total = S['frames']; f = open(os.path.join(folder, 'surface.pc2'), 'rb'); o = water.copy(); o.data = water.data.copy(); o.name = 'Water'; water.name = 'Water, cached'; o.modifiers.clear(); bpy.context.scene.collection.objects.link(o); picks = sorted({round(i * (total - 1) / max(1, many - 1)) for i in range(min(many, total))})
    def at(i): f.seek(32 + i * n * 12); a = array.array('f'); a.frombytes(f.read(n * 12)); return a
    o.data.vertices.foreach_set('co', at(picks[0])); o.shape_key_add(name='Basis')
    for q, i in enumerate(picks):
        k = o.shape_key_add(name='%04d' % (i + 1)); k.data.foreach_set('co', at(i))
        for p, v in ((picks[q - 1] if q else None, 0.0), (i, 1.0), (picks[q + 1] if q + 1 < len(picks) else None, 0.0)):
            if p is not None: k.value = v; k.keyframe_insert('value', frame=p + 1)
    o.data.update(); return o

def main():
    a = asked(); folder = os.path.abspath(a.folder); S = json.load(open(os.path.join(folder, 'scene.json')))
    if S.get('schema') != 'arcadia.water/1': raise SystemExit('this is not a folder of water: scene.json says ' + str(S.get('schema')))
    need = 32 + (S['points'][0] * S['points'][1] + 2 * S.get('rim', 0)) * 12 * S['frames']
    if os.path.getsize(os.path.join(folder, 'surface.pc2')) != need: raise SystemExit('surface.pc2 is not whole: %d bytes, and it should be %d' % (os.path.getsize(os.path.join(folder, 'surface.pc2')), need))
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.context.preferences.filepaths.save_version = 0; scene = bpy.context.scene; scene.name = S['name']; t0 = time.time(); scene.unit_settings.system = 'METRIC'; quality(scene, a, S); world(S, scene); water = surface(S, folder); tank(S, folder) if S['kind'] == 'tank' else far_sea(S, water); camera(S, scene, a.width, a.height); say(built=True, blender=bpy.app.version_string, points=len(water.data.vertices), frames=S['frames'], engine=scene.render.engine)
    here = min(S['frames'], a.frame or (S['frames'] + 1) // 2); scene.frame_set(here); made = {}
    if a.blend:
        p = os.path.abspath(a.blend); bpy.ops.wm.save_as_mainfile(filepath=p, compress=True)
        try: bpy.ops.file.make_paths_relative()
        except RuntimeError: pass
        bpy.ops.wm.save_as_mainfile(filepath=p, compress=True, relative_remap=False); made['blend'] = p; say(made='blend', path=p)
    if a.abc: p = os.path.abspath(a.abc); bpy.ops.object.select_all(action='DESELECT'); water.select_set(True); bpy.ops.wm.alembic_export(filepath=p, start=1, end=S['frames'], selected=True); made['abc'] = p; say(made='abc', path=p)
    if a.usd: p = os.path.abspath(a.usd); bpy.ops.wm.usd_export(filepath=p, export_animation=True); made['usd'] = p; say(made='usd', path=p)
    if a.glb:
        p = os.path.abspath(a.glb); o = shapes(S, folder, water, a.shapes); water.hide_render = True; bpy.ops.object.select_all(action='DESELECT'); plain = bpy.data.materials.new('Water, plain'); plain.node_tree or setattr(plain, 'use_nodes', True); b = plain.node_tree.nodes.get('Principled BSDF'); b.inputs['Base Color'].default_value = (*linear(S['colour']), 1); b.inputs['Roughness'].default_value = 0.08; o.data.materials.clear(); o.data.materials.append(plain); o.select_set(True); bpy.context.view_layer.objects.active = o
        for q in list(scene.objects):
            if q.name.startswith(('Floor', 'Rim', 'Post', 'Plinth')): q.select_set(True)
        bpy.ops.export_scene.gltf(filepath=p, export_format='GLB', use_selection=True, export_animations=True, export_morph=True, export_morph_normal=False, export_morph_animation=True, export_force_sampling=False, export_yup=True); made['glb'] = p; say(made='glb', path=p); bpy.data.objects.remove(o); water.hide_render = False
    if a.picture: p = os.path.abspath(a.picture); stills(scene, p); scene.frame_set(here); bpy.ops.render.render(write_still=True); made['picture'] = p; say(made='picture', path=p, frame=here)
    first, last = max(1, a.first), min(S['frames'], a.last or S['frames'])
    if a.film or a.frames:
        scene.frame_start, scene.frame_end = first, last; n = last - first + 1; began = time.time()
        def told(*_): d = scene.frame_current - first + 1; say(done=d, of=n, left=round((time.time() - began) / d * (n - d)))
        bpy.app.handlers.render_post.append(told)
        if a.film: p = os.path.abspath(a.film); films(scene, p); bpy.ops.render.render(animation=True); made['film'] = p; say(made='film', path=p)
        else: p = os.path.abspath(a.frames); os.makedirs(p, exist_ok=True); stills(scene, os.path.join(p, '####.png')); scene.render.use_file_extension = True; bpy.ops.render.render(animation=True); made['frames'] = p; say(made='frames', path=p)
    say(finished=True, seconds=round(time.time() - t0, 1), files=made)

if __name__ == '__main__': main()
