# The hero file

ADR-001 says the hero is "a rigged GLB made or cleaned up by an artist, not generated in code", and the alley's brief says
"Load /assets/hero.glb; if missing, use a stand-in and tell me". This is how Arcadia does both.

## Where it goes

Put the artist's file at `assets/hero.glb` (and, if it needs describing, `assets/hero.json` beside it), then run

    python tools/alley/package_hero.py <build folder> <repo>

That copies it to `assets/heroes/wanderer/` in both forms the page takes (`hero.glb`, and the same bytes as text for hosts that
serve only web-page files), writes its `hero.json`, and sets `standin: false` in the manifest. With no `assets/hero.glb` the same
command packages the stand-in that `tools/alley/hero.py` builds, and the manifest says `standin: true`.

The world uses it as the kind `figure:wanderer`. Any world can; a second hero is a second entry under `heroes` in the manifest.

## What the GLB must hold

| | |
|---|---|
| Scale and facing | Metres. Standing on y = 0, facing +z (glTF's own forward). About 1.8 m tall. |
| One skin | Every mesh on the same skeleton. Four influences a vertex at most. |
| Clips | `Idle` and `Walk`, both looping, played on the spot (no root motion). Other names work if `hero.json` gives them. |
| Materials | Named. A name the set knows (`straw`, `cloth_indigo`, ...: `engine/render/surfaces.js`) takes that surface and is lit by the set's probes. An artist's own textures in the GLB are not read yet: see "Not done". |
| Vertex colour | Optional. Red: mud. Alpha: damp. Blue: a shade for the piece. |

## What hero.json says (`arcadia.hero/1`)

    {
      "format": "arcadia.hero/1", "name": "Wanderer", "height": 1.8, "standin": false,
      "clips": { "idle": "Idle", "walk": "Walk" },
      "stride": 1.26,                      metres covered in one cycle of the walk clip: the page plays the clip at the rate that matches the ground covered
      "hips": "hips",
      "legs": [ { "thigh": "thigh_L", "shin": "shin_L", "foot": "foot_L" }, { ...R } ],      for foot placement (two-bone IK)
      "cloak": { "mesh": "Cloak", "cols": 25, "rows": 15 },      optional: a sheet to simulate
      "colliders": [ { "a": "hips", "b": "chest", "r": 0.2 }, ... ]      capsules between two bones that the cloak is kept out of
    }

The same object may ride inside the GLB as the armature node's `extras.arcadia` (the stand-in carries it both ways).

### The cloak

A mesh whose second UV set says where each vertex is in the sheet (u across 0..1, v down 0..1 from the pinned edge) and whose
vertex colour's green says how firmly it is pinned (1 at the shoulders, 0 where it hangs free). It must also be skinned: where its
skin would put a vertex is where the cloth is drawn back to, and on the Low tier, where nothing is simulated, the skin is all there
is. The page steps it as verlet cloth at a fixed 60 Hz.

## What the page does with it (`engine/figure/rigged.js`)

1. Plays Idle and Walk, blended over 0.2 s by how fast the figure is really moving.
2. Sets each foot on the ground under it and lowers the hips so the lower foot can reach.
3. Steps the cloak, pinned at the shoulders, kept off the body by the capsules.
4. Lights it with the set's probe nearest to where it stands (an ambient cube), plus the key light and the lanterns.
5. Throws its shadow from one merged mesh, so a hero of many materials costs one draw a shadow map and not ten.

## The stand-in

`tools/alley/hero.py`: a traveller in a sedge hat, a three-tier straw rain cape, a bedroll, a long cloak, wrapped shins and straw
sandals. 8.6 thousand triangles, 22 bones, two clips whose feet were placed by IK so they do not slide. It is there so that
everything above could be built and checked; it is not the hero the brief asks for (60 to 100 thousand triangles, 2 to 4K
textures, three levels of detail).

## Not done

- Textures inside the GLB (an artist's own base colour, normal and ORM maps) are not read: materials are matched by name.
- Levels of detail for the hero.
- Clips beyond idle and walk (run, turn in place, stairs).
