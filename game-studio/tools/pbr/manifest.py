"""Tells assets/manifest.json of the surfaces in the library, one line each, and touches nothing else in it."""
import json


def tell(path, told, order):
    s = open(path, encoding='utf8').read(); have = json.loads(s).get('materials', {}); have.update(told)
    rows = [f'  {json.dumps(id)}: {json.dumps(have[id], ensure_ascii=False)}' for id in [*[i for i in order if i in have], *[i for i in have if i not in order]]]; block = ' "materials": {\n' + ',\n'.join(rows) + '\n },\n'
    a = s.find('\n "materials": {\n')
    if a >= 0: b = s.index('\n },\n', a) + 5; s = s[:a + 1] + block + s[b:]
    else: a = s.index('\n "sets": {'); s = s[:a + 1] + block + s[a + 1:]
    assert json.loads(s)['materials'].keys() == have.keys(); open(path, 'w', encoding='utf8').write(s); print(f'{path}: {len(rows)} surfaces')
