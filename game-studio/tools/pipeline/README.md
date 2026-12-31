# From a SimReady asset to a model in the studio

Every model on the studio's Models shelf came through these steps. They run offline, on a machine with Python; the page only
ever loads what they write into `assets/`.

## What it needs

Python 3 with `usd-core` (Pixar's USD, for reading the assets), `numpy`, `pillow`, `trimesh` and `coacd` (convex collision
hulls). `gltfpack` (meshoptimizer's command-line tool: `npm install -g gltfpack`) for simplifying a mesh to its triangle
budget; it is taken from the PATH, or from wherever `ARCADIA_GLTFPACK` says. Node, with `puppeteer-core` and a Chrome that
can draw WebGPU, for the pictures. It was written and run with Python 3.13 and Node 22; nothing older has been tried.

The assets are NVIDIA's (`nvidia/simready-assets` on Hugging Face), licensed CC BY 4.0. Each asset's `LICENSE.txt` comes down
with it. Anything built from them must carry the attribution in `assets/manifest.json`; the studio shows it on every title card.

## The steps

```
# 1. fetch: by the asset's name in the dataset. --list says what would come down, and how much.
python3 tools/pipeline/fetch_simready.py --list rack_large_empty_a01
python3 tools/pipeline/fetch_simready.py rack_large_empty_a01            # -> $ARCADIA_SIMREADY, default ../data/simready

# 2. say what to make of it: one line in the CFG table at the top of build_game_assets.py
#      id, the asset's name, triangle budget, texture sizes (albedo, normal, ORM), collider, label
#    ("rack", "rack_large_empty_a01", 16000, (1024, 512, 256), ("hulls", 0.03, 16), "Warehouse rack"),

# 3. convert into a scratch folder: materials rebuilt, mesh simplified to the budget, collision hulls, NVIDIA's own
#    size, mass, friction, bounce and class carried over
python3 tools/pipeline/build_game_assets.py /tmp/batch rack
python3 tools/pipeline/refine_colliders.py /tmp/batch/assets/manifest.json      # so that things sit flat and stack
python3 tools/pipeline/decks.py /tmp/batch/assets/manifest.json rack            # shelves and table tops: exact flat decks (only for models that have them)
python3 tools/pipeline/pack_meshes.py /tmp/batch/assets/manifest.json           # the .json mesh packs the page reads

# 4. bring it into the repository's assets/ (packs, textures, the manifest entry), dropping textures nothing names any more
python3 tools/pipeline/merge_batch.py /tmp/batch/assets . rack

# 5. its picture for the shelf, taken by the engine itself, then shrunk to 256 px
ROOT=$PWD ONLY=rack node tests/browser/thumbs.mjs /tmp/thumbs
python3 -c "from PIL import Image; Image.open('/tmp/thumbs/rack.png').convert('RGB').resize((256, 256), Image.LANCZOS).save('assets/thumb/rack.jpg', quality=86)"

# 6. check and document
node tools/pack_check.mjs            # every pack decodes to the mesh it was made from
node tests/depot.test.mjs            # every model stands by itself; decks are flat; things set on shelves stay
node tools/assets_doc.mjs            # docs/ASSETS.md
node tools/world_doc.mjs             # docs/WORLD.md
```

## What was found on the way

- A dataset name does not always say what the object is. `lighting_lamp_table_a01` is a side table, `appliance_gasTank_painted_a01`
  a stove, `furniture_bench_woodenSmall_a01` a stool. Look at the picture before naming a model.
- Some assets are far heavier than they look: `table_metal_a02` is a million triangles, and was still 248,000 after simplifying.
  It was left out.
- A convex hull fitted to a thin shelf stands a few centimetres proud of it, and a hull of many coplanar points can come out
  dented. `decks.py` replaces such stand-ins with exact slabs, which is why a carton set on a rack stays where it is put.
- Converting several assets takes gigabytes. Do not run it beside anything else that does.

## Generated models

What a generator makes comes through `tools/models` first (`models.json`, `carve.py`, `bake.py`, `pack.py`: their heading comments, and the last part of
`docs/ASSETS.md`), then through `refine_colliders.py`, `pack_meshes.py` and `merge_batch.py` like the rest.

## The other scripts here

`convert.py` rebuilds materials and writes GLB (used by `build_game_assets.py`). `lift_kawabe.py` and `lift_hamlet.py` are how
the people, plants and buildings of Kawabe were brought over; they are kept as a record and need the Kawabe sources to run.
