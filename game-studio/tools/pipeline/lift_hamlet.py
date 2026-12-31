#!/usr/bin/env python3
"""Lift Kawabe's building kit, landmarks and props into engine/hamlet/.

  python3 -I tools/pipeline/lift_hamlet.py <Kawabe's source folder> <this repository>

Kawabe's code is copied by anchors, not retyped: the building kit out of js/geo.js (from its colour table to the road-side
marker), and js/sitekit.js and js/props.js whole. Only their import lines change. Each anchor fails loudly if Kawabe's source
changes underneath it. Edit this script, never its outputs.
"""
import sys, os
K, OUT = sys.argv[1], sys.argv[2]
D = os.path.join(OUT, "engine", "hamlet"); os.makedirs(D, exist_ok=True)
read = lambda f: open(os.path.join(K, "js", f), encoding="utf-8").read()

def must(s, old, new, count=1):
    assert s.count(old) == count, f"anchor found {s.count(old)}x, expected {count}: {old[:70]!r}"
    return s.replace(old, new)

HEAD = "// Lifted from Kawabe (js/%s) by tools/pipeline/lift_hamlet.py: Kawabe's own code, unchanged but for its imports. Do not edit here.\n"
IMPORTS = "import { M, rng } from '../math.js';\nimport { MB } from '../mesh.js';\n"

# ---- the building kit: geo.js from the note above its colour table to the end of buildMarker
geo = read("geo.js").split("\n")
def at(prefix):
    hits = [i for i, l in enumerate(geo) if l.startswith(prefix)]
    assert len(hits) == 1, f"{prefix!r} found {len(hits)}x in geo.js"
    return hits[0]
a, b = at("// Every structure is authored in a stable local frame"), at("export function buildMarker")
assert geo[a + 4].startswith("const C = {"), "the kit's colour table has moved"
end = next(i for i in range(b, len(geo)) if geo[i] == "}")
kit = "\n".join(geo[a:end + 1])
for name in ("heightAt", "riverX", "LAND", "WATER_Y", "TREES"):
    assert name not in kit, f"the kit now reaches for {name}: it is no longer self-contained"
open(os.path.join(D, "kit.js"), "w", encoding="utf-8").write(
    "// Kawabe's building kit: house, storehouse, watchtower, bridge, rice field, workshop, market, school, mill, and the road-side lantern.\n"
    "// Each is built in stages (mb.part(stage, key)), which is how a building can be shown half built.\n" + HEAD % "geo.js" + IMPORTS + "\n" + kit + "\n")

# ---- landmarks and wildlife
s = read("sitekit.js"); s = must(s, "import { MB, M, rng } from './geo.js';\n", IMPORTS)
open(os.path.join(D, "sitekit.js"), "w", encoding="utf-8").write(HEAD % "sitekit.js" + s)

# ---- shrines, props and effects
s = read("props.js"); s = must(s, "import { MB, M, rng } from './geo.js';\n", IMPORTS)
s = must(s, "export { buildHero, buildKeeper, buildStillOne } from './people.js';", "export { buildHero, buildKeeper, buildStillOne } from '../figure/people.js';")
open(os.path.join(D, "props.js"), "w", encoding="utf-8").write(HEAD % "props.js" + s)
print("wrote", ", ".join(sorted(os.listdir(D))))
