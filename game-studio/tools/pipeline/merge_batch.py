"""Bring models built in a scratch folder into a tree's assets: python3 -I merge_batch.py <built assets dir> <tree> <id> ...
Copies <id>.json and <id>.glb, the textures the packs name, and the manifest entry (with the picture's path). Then removes from
the tree's assets/tex whatever no pack or set names any more. Pictures (assets/thumb/<id>.jpg) are made separately."""
import sys, os, json, re, shutil
src, tree, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
dst = os.path.join(tree, 'assets'); new = json.load(open(os.path.join(src, 'manifest.json'))); mp = os.path.join(dst, 'manifest.json'); was = open(mp).read(); man = json.loads(was); ind = re.search(r'\n( +)"', was)
for aid in ids:
    a = dict(new['assets'][aid]); assert a.get('mesh') == f'assets/{aid}.json', (aid, a.get('mesh'))
    for ext in ('.json', '.glb'): shutil.copyfile(os.path.join(src, aid + ext), os.path.join(dst, aid + ext))
    for t in set(re.findall(r'tex/[0-9a-f]+\.jpg', open(os.path.join(src, aid + '.json')).read())):
        if not os.path.exists(os.path.join(dst, t)): shutil.copyfile(os.path.join(src, t), os.path.join(dst, t))
    a['collider'] = {k: v for k, v in a['collider'].items() if k != 'hulls_before_decks'}      # (the pipeline's own note, not for the page)
    a['thumb'] = f'assets/thumb/{aid}.jpg'; man['assets'][aid] = a
open(mp, 'w').write(json.dumps(man, ensure_ascii=False, **(dict(indent=len(ind.group(1))) if ind else dict(separators=(',', ':')))) + '\n')
named = set()
for root, _, files in os.walk(dst):
    for f in files:
        if f.endswith('.json') and f != 'manifest.json': named |= set(re.findall(r'tex/[0-9a-f]+\.jpg', open(os.path.join(root, f)).read()))
gone = [f for f in os.listdir(os.path.join(dst, 'tex')) if 'tex/' + f not in named]
for f in gone: os.remove(os.path.join(dst, 'tex', f))
print(f"{len(ids)} merged; {len(man['assets'])} models in the tree; {len(gone)} textures no pack names were removed; {len(os.listdir(os.path.join(dst, 'tex')))} textures kept")
