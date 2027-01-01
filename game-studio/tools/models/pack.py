"""A thinned model (thin.py, or carve.py and bake.py) as the files a page fetches: its separate parts, its pictures at the sizes a page
takes, what it collides with, and its line in a manifest.

    python3 pack.py <models.json> <id> <thinned folder> <scratch folder>      (numpy, pillow, trimesh, coacd)

The scratch folder then goes through tools/pipeline/refine_colliders.py, pack_meshes.py and merge_batch.py like any other batch.
Parts: a wheel ([x of its inner side, y and z of its hub, radius]), whatever lies beyond a plane, in a box, or is brighter than so
much. A part with `at` turns about that point (the engine draws it as a piece of its own); one with `emissive` gives light off. A model
that carve.py cut brings its parts with it.

What it collides with: a box ("box"), as few convex pieces as hold its shape ("hulls": how closely, how many), or pieces set down by hand
("solid"), which is what a thing with an inside needs. Each of these is one of
    { "box": [x0, y0, z0, x1, y1, z1], "turn": ["x", degrees] }                 turned about its middle
    { "round": [x, y, z], "axis": "y", "r": 0.3 or [at from, at to], "from", "to", "sides": 10 }
    { "points": [[x, y, z], ...] }                                              the smallest piece without a hollow round these
    { "wrap": [x0, y0, z0, x1, y1, z1], "of": "part" }                          the smallest piece without a hollow round what of the model lies in there
    { "ring": [x, z], "inner": 0.3, "outer": 0.5, "from", "to", "sides": 8 }    a tub's wall, in so many sectors, open inside
    { "hulls": [how closely, how many], "in": [x0, y0, z0, x1, y1, z1] }        as few pieces as hold the shape of what lies in there
with "heavy": how much denser than the rest it is. "driven": { "solid": [...] } is the same for a car while it is driven: its body alone. What is worn lighter in the colours ("lift"), how finely each picture is kept ("quality")
and what else a world is told of the model (light, driven, water, turns, words, decks) stands in models.json too."""
import sys, os, json, struct, io, numpy as np, trimesh
from PIL import Image
CREDIT = 'Generated with Tripo H3.5 through Higgsfield, from a description written for this project'
spec, aid, src, out = json.load(open(sys.argv[1]))[sys.argv[2]], sys.argv[2], sys.argv[3], sys.argv[4]; adir = os.path.join(out, 'assets'); os.makedirs(adir, exist_ok=True); CREDIT = spec.get('credit', CREDIT)
d = np.load(src + '/mesh.npz'); P, N, L, U = d['P'].astype(np.float64), d['N'].astype(np.float64), d['L'].astype(int), d['U'].astype(np.float64); lo, hi = P.min(0), P.max(0); carved = 'own' in d
if carved: N, U, spec['parts'] = N[L.ravel()], U[L.ravel()], json.loads(str(d['parts']))
to = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); back = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); G = np.array([.2126, .7152, .0722])
color = np.asarray(Image.open(src + '/Color.jpg').convert('RGB')); h, w = color.shape[:2]
# ---- which triangle is which part
T = P[L]; mid = T.mean(1); uv = U.reshape(-1, 3, 2).mean(1); lum = to(color[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)] / 255.) @ G
own = np.full(len(L), -1); say = {}
for i, p in enumerate(spec.get('parts', [])):
    m = own < 0
    if carved: own[d['own'] == i] = i; say[p['name']] = int((own == i).sum()); continue
    if 'wheel' in p: x0, y0, z0, r = p['wheel']; s = np.sign(x0); m &= (T[:, :, 0].mean(1) * s > abs(x0)) & (np.hypot(mid[:, 1] - y0, mid[:, 2] - z0) < r)
    if 'beyond' in p: q = p['beyond']; m &= mid @ np.array(q[:3], float) > q[3]
    for a, (b0, b1) in p.get('box', {}).items(): v = mid[:, 'xyz'.index(a)]; m &= (v > b0) & (v < b1)
    if 'brighter' in p: m &= lum > p['brighter']
    own[m] = i; say[p['name']] = int(m.sum())
# ---- the pictures. A generator paints shadows into its colours: the dark parts are raised a little, white stays white
lift = spec.get('lift', 1.35); size = spec['pictures']; TO = to(np.arange(256) / 255.)
def shrink(im, s): return np.asarray(Image.fromarray(im).resize((s, s), Image.LANCZOS)) if im.shape[0] != s else im
c = TO[shrink(color, size[0])]; y = np.maximum(1e-5, c @ G); c = np.clip(c * (lift / (1 + (lift - 1) * y))[:, :, None], 0, 1); c = np.clip(np.round(back(c) * 255), 0, 255).astype(np.uint8)
def jpg(a, q, full=False): b = io.BytesIO(); Image.fromarray(a).save(b, 'JPEG', quality=q, subsampling=0 if full or q >= 86 else 2, optimize=True, progressive=carved); return b.getvalue()
q = spec.get('quality', [85, 82, 86])
orm = shrink(np.asarray(Image.open(src + '/ORM.jpg').convert('RGB')), size[2]); nn = shrink(np.asarray(Image.open(src + '/NormalGL.png').convert('RGB')), size[1]).astype(np.float64) / 127.5 - 1; nn /= np.maximum(1e-6, np.linalg.norm(nn, axis=2, keepdims=True))
pics = [jpg(c, q[0]), jpg(orm, q[1]), jpg(np.clip(np.round((nn + 1) * 127.5), 0, 255).astype(np.uint8), q[2], True)]
# ---- one .glb: a primitive for the body and one for each part, all wearing the same pictures
buf = b''; views = []; accs = []; prims = []; mats = []
def view(b, target=None):
    global buf
    buf += b'\0' * (-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b), **(dict(target=target) if target else {}))); buf += b; return len(views) - 1
def material(p): return dict(name=(p or {}).get('name', 'body'), pbrMetallicRoughness=dict(baseColorTexture=dict(index=0), metallicRoughnessTexture=dict(index=1), metallicFactor=1, roughnessFactor=1), normalTexture=dict(index=2), occlusionTexture=dict(index=1), **(dict(emissiveFactor=p['emissive'], **(dict(emissiveTexture=dict(index=0)) if p.get('lit') == 'picture' else {})) if p and p.get('emissive') else {}), **(dict(extras=dict(up=1)) if carved else {}))
for i in range(-1, len(spec.get('parts', []))):
    f = np.where(own == i)[0]; p = spec['parts'][i] if i >= 0 else None
    if not len(f): continue
    loops = (f[:, None] * 3 + [0, 1, 2]).ravel(); vi = L[f].ravel(); key = np.concatenate([vi[:, None], np.round(U[loops] * 8192).astype(int), np.round(N[loops] * 60).astype(int)], 1); u_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    order = np.argsort(first); rank = np.empty(len(order), int); rank[order] = np.arange(len(order)); first = first[order]; idx = rank[inv].astype(np.uint32)
    at = np.array(p['at'], float) if p and 'at' in p else np.zeros(3); V = (P[vi[first]] - at).astype(np.float32); n = N[loops][first]; n = (n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))).astype(np.float32); t = np.stack([U[loops][first][:, 0], 1 - U[loops][first][:, 1]], 1).astype(np.float32)
    a0 = len(accs); accs += [dict(bufferView=view(V.tobytes(), 34962), componentType=5126, count=len(V), type='VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()), dict(bufferView=view(n.tobytes(), 34962), componentType=5126, count=len(V), type='VEC3'), dict(bufferView=view(t.tobytes(), 34962), componentType=5126, count=len(V), type='VEC2'), dict(bufferView=view(idx.tobytes(), 34963), componentType=5125, count=len(idx), type='SCALAR')]
    if p and p.get('emissive') or not mats: mats.append(material(p)); mi = len(mats) - 1
    else: mi = 0
    prims.append((dict(attributes=dict(POSITION=a0, NORMAL=a0 + 1, TEXCOORD_0=a0 + 2), indices=a0 + 3, material=mi), p, at))
images = [dict(bufferView=view(b), mimeType='image/jpeg', name=k) for b, k in zip(pics, ('albedo', 'orm', 'normal'))]; buf += b'\0' * (-len(buf) % 4)
nodes = [dict(mesh=i, name=(p or {}).get('name', aid), translation=at.tolist()) for i, (_, p, at) in enumerate(prims)]
j = dict(asset=dict(version='2.0', generator='Arcadia tools/models', extras=dict(credit=CREDIT)), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=[dict(primitives=[q]) for q, _, _ in prims], materials=mats, textures=[dict(source=i, sampler=0) for i in range(3)], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497)], images=images, accessors=accs, bufferViews=views, buffers=[dict(byteLength=len(buf))])
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); glb = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf; open(f'{adir}/{aid}.glb', 'wb').write(glb)
# ---- what it collides with: a box, or as few convex pieces as hold its shape
near = max(.006, float((hi - lo).max()) / 250)      # (how much of a piece's corners may be left off, in metres)
def piece(q): v = np.unique(np.round(np.asarray(trimesh.convex.convex_hull(q).vertices), 5), axis=0); h = trimesh.convex.convex_hull(few(v)); return np.asarray(h.vertices), float(h.volume)
def few(v, most=36):      # the corners that say most about a shape: from six far ones on, always the one that sticks out furthest of the piece as it is so far, until none does by much
    if len(v) <= most: return v
    pick = list(dict.fromkeys(int(i) for w in np.eye(3) for i in ((v @ w).argmin(), (v @ w).argmax())))
    while len(pick) < most:
        try: h = trimesh.convex.convex_hull(v[pick]); out_ = (v @ h.face_normals.T - (h.face_normals * h.triangles[:, 0]).sum(1)).max(1)
        except Exception: out_ = np.linalg.norm(v[:, None] - v[pick][None], axis=2).min(1)
        i = int(out_.argmax())
        if out_[i] < near or i in pick: break
        pick.append(i)
    return v[pick]
def clip(t, at, way):      # triangles (as places) cut off behind a plane
    d = (t - at) @ way; all_ = (d >= 0).all(1); out_ = [t[all_]]
    for q, e in zip(t[~all_ & (d > 0).any(1)], d[~all_ & (d > 0).any(1)]):
        r = []
        for i in range(3):
            j = (i + 1) % 3
            if e[i] >= 0: r.append(q[i])
            if (e[i] >= 0) != (e[j] >= 0): r.append(q[i] + (q[j] - q[i]) * e[i] / (e[i] - e[j]))
        out_.append(np.array([[r[0], r[i], r[i + 1]] for i in range(1, len(r) - 1)]).reshape(-1, 3, 3))
    return np.concatenate(out_)
def within(b, of=None):      # what of the model lies in a box, cut off at its sides
    keep = np.ones(len(L), bool) if of is None else own == ([p['name'] for p in spec['parts']].index(of) if of != 'body' else -1); t = P[L[keep]]
    for i in range(3): t = clip(clip(t, np.eye(3)[i] * b[i], np.eye(3)[i]), np.eye(3)[i] * b[i + 3], -np.eye(3)[i])
    if not len(t): sys.exit(f'{aid}: nothing of the model lies in {b}')
    return t
def solid(k):
    if 'box' in k:
        b = np.array(k['box'], float); v = np.array([[b[i + 3 * j] for i, j in enumerate(c)] for c in np.ndindex(2, 2, 2)]); t = k.get('turn')
        if t: a = np.radians(t[1]); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[t[0]]; m = (b[:3] + b[3:]) / 2; w = v - m; v = v.copy(); v[:, i] = m[i] + w[:, i] * np.cos(a) - w[:, j] * np.sin(a); v[:, j] = m[j] + w[:, i] * np.sin(a) + w[:, j] * np.cos(a)
        return [v]
    if 'points' in k: return [np.array(k['points'], float)]
    if 'round' in k:
        a = 'xyz'.index(k.get('axis', 'y')); i, j = (a + 1) % 3, (a + 2) % 3; r = k['r'] if isinstance(k['r'], list) else [k['r']] * 2; n = k.get('sides', 10); g = (np.arange(n) + 0.5) / n * 2 * np.pi; v = np.zeros((2 * n, 3)); v[:, a] = np.repeat([k['from'], k['to']], n); v[:, i] = np.repeat(r, n) * np.tile(np.cos(g), 2); v[:, j] = np.repeat(r, n) * np.tile(np.sin(g), 2); return [v / np.cos(np.pi / n) ** np.array([0.5 if q != a else 0 for q in range(3)]) + k['round']]
    if 'ring' in k:      # a tub's wall: the sectors of a round, each wrapped by itself, so that what is inside stays open
        x, z = k['ring']; n = k.get('sides', 8); out_ = []; m = within([-99, k['from'], -99, 99, k['to'], 99], k.get('of')); h = np.pi / n
        for i in range(n):
            g = 2 * h * i; q = m
            for a, r in ((g + h - np.pi / 2, 0), (g - h + np.pi / 2, 0), (g, k['inner'] * np.cos(h))): d = np.array([np.sin(a), 0, np.cos(a)]); q = clip(q, np.array([x, 0, z]) + d * r, d)
            v = q.reshape(-1, 3); out_.append(v[np.hypot(v[:, 0] - x, v[:, 2] - z) < k.get('outer', 99)])
        return out_
    if 'wrap' in k: return [within(k['wrap'], k.get('of')).reshape(-1, 3)]
    import coacd; coacd.set_log_level('error'); u, g = np.unique(np.round(within(k['in'], k.get('of')).reshape(-1, 3), 6), axis=0, return_inverse=True); thr, most = k['hulls']; return [np.asarray(q[0]) for q in coacd.run_coacd(coacd.Mesh(u, g.reshape(-1, 3).astype(np.int32)), threshold=thr, max_convex_hull=most, preprocess_mode='on', preprocess_resolution=40, resolution=1500, mcts_iterations=80, mcts_nodes=16, max_ch_vertex=32, seed=1)]
def pieces(ks):      # a list of such pieces as a collider
    hulls, vols = [], []
    for k in ks:
        for q in solid(k): v, vol = piece(q); hulls.append([round(float(x), 3) for x in v.reshape(-1)]); vols.append(round(vol * k.get('heavy', 1), 6))
    return dict(type='hulls', hulls=hulls, volumes=vols)
if spec.get('solid'): col = pieces(spec['solid'])
elif spec.get('box'): col = dict(type='box', half=[round(float(v) / 2, 4) for v in hi - lo], center=[round(float(v), 4) for v in (lo + hi) / 2])
else:
    import coacd; coacd.set_log_level('error'); thr, most = spec['hulls']; keep = own < 0 if any('wheel' in p for p in spec.get('parts', [])) and spec.get('hulls_without_parts') else np.ones(len(L), bool); used, g = np.unique(L[keep], return_inverse=True)
    parts = [P[used]] if most == 1 else [np.asarray(q[0]) for q in coacd.run_coacd(coacd.Mesh(P[used], g.reshape(-1, 3).astype(np.int32)), threshold=thr, max_convex_hull=most, preprocess_mode='auto', preprocess_resolution=40, resolution=1500, mcts_iterations=80, mcts_nodes=16, max_ch_vertex=32, seed=1)]
    hulls, vols = [], []
    for q in parts:
        v = np.asarray(trimesh.convex.convex_hull(q).vertices)
        if len(v) > 28:
            pick = [int(np.argmax(np.linalg.norm(v - v.mean(0), axis=1)))]; e = np.linalg.norm(v - v[pick[0]], axis=1)
            while len(pick) < 28: i = int(np.argmax(e)); pick.append(i); e = np.minimum(e, np.linalg.norm(v - v[i], axis=1))
            v = v[pick]
        hv = trimesh.convex.convex_hull(v); vol = float(hv.volume)
        if vol > 1e-6: hulls.append([round(float(x), 4) for x in np.asarray(hv.vertices).reshape(-1)]); vols.append(round(vol, 6))
    for h, c in spec.get('legs', []):      # what a thing would stand on and the maker left out (the prop of a two-wheeled cart): felt, not seen. [half sizes, middle]
        hulls.append([round(c[i] + s[i] * h[i], 4) for s in [(a, b, e) for a in (-1, 1) for b in (-1, 1) for e in (-1, 1)] for i in range(3)]); vols.append(round(8 * h[0] * h[1] * h[2], 6))
    col = dict(type='hulls', hulls=hulls, volumes=vols)
mp = f'{adir}/manifest.json'; man = json.load(open(mp)) if os.path.exists(mp) else dict(assets={})
A = dict(label=spec['label'], source=aid, credit=CREDIT, glb=f'assets/{aid}.glb', bytes=len(glb), mass=spec['mass'], friction=spec['friction'], static_friction=spec['friction'], restitution=0.1, size=[round(float(v), 4) for v in hi - lo], triangles=len(L), triangles_source=int(d['full']), rigid_bodies=1, collider=col)
if carved: A['grid'] = [round(max(0.0003, float((hi - lo).max()) / 6000), 6), 0.5 / min(1024, size[0])]
for k in ('light', 'driven', 'group', 'comps', 'stands', 'water', 'turns', 'words', 'decks', 'inside'):
    if k in spec: A[k] = spec[k]
if A.get('driven', {}).get('solid'): dr = dict(A['driven']); dr['def'] = {**dr.get('def', {}), 'collider': pieces(dr.pop('solid'))}; A['driven'] = dr      # (what it collides with while it is driven: its body, without the wheels it stands on)
moving = {p['name']: [round(float(v), 4) for v in p['at']] for _, p, _ in prims if p and 'at' in p}
if moving: A['moving'] = moving
man['assets'][aid] = A; json.dump(man, open(mp, 'w'), separators=(',', ':'))
print(aid, len(L), 'triangles', {'body': int((own < 0).sum()), **say}, col['type'], len(col.get('hulls', [1])), '| glb', round(len(glb) / 1e6, 2), 'MB, pictures', [round(len(b) / 1e3) for b in pics], 'KB')
