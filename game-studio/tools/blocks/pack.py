# The blocks a material can be made from, gathered into one file: the node definitions of Material Maker (MIT, (c) 2018-present Rodolphe Suescun and contributors), without what needs its own program (painting, meshes, exports).
#   python3 -I tools/blocks/pack.py <material-maker checkout> <out dir>
import json, re, glob, os, sys, hashlib
src, out = sys.argv[1], sys.argv[2]; D = os.path.join(src, 'addons/material_maker/nodes')
def load(f): return json.loads(re.sub(r',(\s*[\]}])', r'\1', open(f, encoding='utf8').read()))
SKIP = re.compile(r'^(brush|pixels|splines$|lattice|distort$|bricks_nontileable$|mwf_triplanar$|material_|mesh|raymarching_preview|denoiser|debug|preview)'); lib = {}
KEEP = ('code', 'global', 'inputs', 'instance', 'name', 'outputs', 'parameters', 'includes', 'shortdesc', 'longdesc')
def text(v): return '\n'.join(v) if isinstance(v, list) and all(isinstance(q, str) for q in v) else v
def model(m):
    o = {k: text(m[k]) for k in KEEP if m.get(k) not in (None, '', [], [''])}
    for p in o.get('parameters', []): p.pop('longdesc', None)
    for p in o.get('inputs', []) + o.get('outputs', []): p.pop('longdesc', None)
    if "includes" in m: o["includes"] = m["includes"] if isinstance(m["includes"], list) else [m["includes"]]
    if "longdesc" in o: o['longdesc'] = o['longdesc'].split('\n')[0][:220]
    return o
def node(n):
    o = {k: v for k, v in n.items() if k in ('type', 'name', 'parameters', 'seed_int', 'seed', 'seed_locked', 'ports', 'widgets', 'connections', 'label', 'shortdesc', 'generic_size', 'choices', 'inputs', 'outputs', 'seed_value', 'transmits_seed', 'version', 'size', 'expression', 'output', 'sdf_scene')}
    if 'shader_model' in n: o['shader_model'] = model(n['shader_model'])
    if 'nodes' in n: o['nodes'] = [node(q) for q in n['nodes'] if q.get('type') not in ('comment', 'comment_line')]
    if 'node_position' in n and 'nodes' not in n and False: o['node_position'] = n['node_position']
    return o
for f in sorted(glob.glob(D + '/*.mmg')):
    k = os.path.basename(f)[:-4]
    if SKIP.match(k): continue
    n = load(f)
    if n['type'] == 'material_export' and k != 'material': continue
    lib[k] = node(n)
types = [{k: t[k] for k in ('name', 'type', 'paramdefs', 'params', 'convert', 'color') if k in t} for t in load(D + '/io_types.mmt') if 'type' in t]
fn = open(os.path.join(src, 'addons/material_maker/shader_functions.tres'), encoding='utf8').read(); names = re.findall(r'"name": "([^"]+)"', fn)
doc = {'schema': 'arcadia.blocks/1', 'from': 'Material Maker, https://github.com/RodZill4/material-maker', 'licence': 'MIT, (c) 2018-present Rodolphe Suescun and contributors', 'defs': '', 'types': types, 'nodes': lib}
defs = re.search(r'text = "(.*)"\s*$', fn, re.S).group(1).replace('\\"', '"'); tm = open(D + '/glsl_defs.tmpl', encoding='utf8').read(); defs += ''.join('\n' + m for m in re.findall(r'float param_rndi?\(.*?\n\}', tm, re.S) if m.split('(')[0] not in defs); doc['defs'] = defs
for n in lib.values():
    m = n.get('shader_model') or {}
    if n.get('name') == 'bricks_nontileable' or 'bricks_rb(' in m.get('code', '') + str(m.get('parameters')): m['includes'] = [i if i != 'bricks' else 'bricks2' for i in m.get('includes', [])]
os.makedirs(out, exist_ok=True); s = json.dumps(doc, ensure_ascii=False, separators=(',', ':')); open(os.path.join(out, 'nodes.json'), 'w', encoding='utf8').write(s); open(os.path.join(out, 'LICENSE.txt'), 'w').write('The blocks in nodes.json are the node definitions of Material Maker, https://github.com/RodZill4/material-maker\n\n' + open(os.path.join(src, 'LICENSE.md'), encoding='utf8').read())
print(len(lib), 'blocks,', len(s) // 1024, 'KB; includes known in the functions file:', len(names), names[:12])
