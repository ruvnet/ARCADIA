# The models in Arcadia

Written by `node tools/assets_doc.mjs` from `assets/manifest.json`. Do not edit by hand.

76 models. 31 of them were generated and made ready here: they have [a part of their own](#the-generated-models). The other 45,
392,100 triangles in all, are from **NVIDIA SimReady Assets**
(`nvidia/simready-assets` on Hugging Face), © NVIDIA Corporation, licensed CC BY 4.0. Each was converted for a web page: materials
rebuilt from the originals, meshes simplified to a triangle budget, textures made smaller, and collision shapes computed. Size, mass,
friction, bounce and the name of what a thing is are NVIDIA's own, carried over unchanged.

The attribution the studio shows, and that goes with any game made from these models:

> NVIDIA SimReady Assets (nvidia/simready-assets on Hugging Face), (c) NVIDIA Corporation, CC BY 4.0. Converted and simplified; materials rebuilt from OmniPBR.

| Model | Id | In the dataset | Size (m): wide × tall × deep | Mass (kg) | Triangles, of the original | Collision | NVIDIA says it is | Pack (KB) |
|---|---|---|---|---|---|---|---|---|
| Pallet stacker | `forklift` | `vehicle_forklift_blue_a01` | 0.82 × 1.96 × 1.89 | 275 | 60,828 of 329,976 | 14 hulls | forklift | 2192 |
| Bicycle | `bicycle` | `vehicle_bicycle_green_a01` | 1.67 × 0.94 × 0.61 | 51 | 38,428 of 480,183 | 10 hulls | bicycle | 1379 |
| Pallet | `pallet` | `pallet_a01` | 1.20 × 0.21 × 0.80 | 51 | 2,052 of 2,052 | 12 hulls | pallet | 89 |
| Cake | `cake` | `food_prepared_cake_h01` | 0.09 × 0.11 × 0.09 | 0.35 | 5,776 of 5,776 | 1 hull | cake | 194 |
| Traffic cone | `cone` | `construction_trafficCone_18inch_a01` | 0.26 × 0.46 × 0.26 | 1.59 | 4,998 of 16,788 | 3 hulls | traffic cone | 155 |
| Cardboard box | `box_a` | `box_cardboard_a01` | 0.70 × 0.51 × 0.52 | 1.00 | 554 of 554 | box | cardboard box | 21 |
| Cardboard box | `box_b` | `box_cardboard_b01` | 0.51 × 0.52 × 0.51 | 0.80 | 560 of 560 | box | cardboard box | 23 |
| Cardboard box | `box_c` | `box_cardboard_c01` | 0.51 × 0.26 × 0.51 | 0.54 | 300 of 300 | box | cardboard box | 13 |
| Blue box | `box_blue` | `box_blue_a01` | 0.60 × 0.33 × 0.40 | 5.58 | 3,998 of 14,992 | box | box | 165 |
| Cube box | `box_cube` | `box_cube_a06` | 0.41 × 0.42 × 0.41 | 1.52 | 3,998 of 7,240 | box | cardboard box | 113 |
| Crate | `crate` | `crate_blue_a01` | 0.61 × 0.25 × 0.41 | 2.84 | 15,140 of 60,744 | 8 hulls | crate | 488 |
| Tire | `tire` | `wheelAssembly_tire_a01` | 0.69 × 0.69 × 0.25 | 17 | 12,682 of 499,844 | cylinder | car tire | 431 |
| Wet floor sign | `wetsign` | `cleaning_wetFloorSign_folding_a01` | 0.24 × 0.64 × 0.28 | 1.46 | 4,998 of 65,500 | 4 hulls | wet floor sign | 184 |
| Trash can | `trashcan` | `trashCan_office_black_a03` | 0.40 × 0.50 × 0.30 | 0.35 | 4,998 of 15,424 | 1 hull | waste container | 131 |
| Plastic drum | `drum` | `drum_plastic_blue_a01` | 0.28 × 0.39 × 0.28 | 0.18 | 7,998 of 27,858 | cylinder | jug | 227 |
| Bucket | `bucket` | `bucket_utility_red_a01` | 0.34 × 0.26 × 0.33 | 1.52 | 4,998 of 14,990 | 1 hull | bucket | 154 |
| Drink can | `can` | `food_beverage_can_n01` | 0.07 × 0.12 × 0.07 | 0.04 | 1,500 of 4,476 | cylinder | beverage can | 57 |
| Tin can | `tin` | `food_processed_cannedFood_b01` | 0.08 × 0.11 × 0.08 | 0.05 | 1,500 of 8,128 | cylinder | canned food | 53 |
| Apple | `apple` | `food_produce_apple_b01` | 0.07 × 0.07 × 0.07 | 0.16 | 1,996 of 1,996 | 1 hull | apple | 87 |
| Orange | `orange` | `food_produce_orange_a01` | 0.10 × 0.08 × 0.10 | 0.28 | 2,500 of 5,330 | ball | orange | 76 |
| Banana | `banana` | `food_produce_banana_a01` | 0.12 × 0.03 × 0.16 | 0.24 | 2,500 of 7,996 | 3 hulls | banana | 81 |
| Cereal box | `cereal` | `food_processed_boxedCereal_d01` | 0.07 × 0.32 × 0.18 | 0.12 | 1,992 of 1,992 | box | carton | 65 |
| Mug | `mug` | `kitchenware_mug_a01` | 0.12 × 0.06 × 0.13 | 1.33 | 3,000 of 16,192 | 2 hulls | mug | 105 |
| Rubik's cube | `rubiks` | `toys_rubiksCube_a01` | 0.07 × 0.07 × 0.07 | 0.20 | 4,976 of 9,396 | box | Rubik's Cube | 241 |
| Delineator post | `post` | `construction_delineatorPost_chainHook_a01` | 0.39 × 1.08 × 0.45 | 3.40 | 4,000 of 13,198 | 2 hulls | delineator | 126 |
| Monitor | `monitor` | `computer_monitor_office_a01` | 0.54 × 0.39 × 0.17 | 1.09 | 6,009 of 10,867 | 3 hulls | computer monitor | 210 |
| Metal fence | `fence` | `barrier_fence_metal_a02` | 1.23 × 1.07 × 0.23 | 45 | 3,388 of 3,388 | 6 hulls | safety barrier | 124 |
| Locker with a bench | `locker` | `storage_locker_double_bench_b01` | 0.64 × 2.09 × 0.83 | 481 | 11,996 of 34,080 | 8 hulls, 3 flat tops | storage cabinets & locker | 370 |
| Marble | `marble` | `toy_marble_a01` | 0.04 × 0.04 × 0.04 | 0.05 | 1,500 of 2,000 | ball | marble | 52 |
| Toaster | `toaster` | `appliance_toaster_a01` | 0.31 × 0.18 × 0.15 | 1.49 | 7,840 of 38,594 | 1 hull | toaster | 324 |
| Step ladder | `stepladder` | `ladder_step_aluminium_a06` | 0.60 × 1.75 × 1.07 | 4.31 | 13,767 of 143,283 | 10 hulls | ladder | 521 |
| Warehouse rack | `rack` | `rack_large_empty_a01` | 4.00 × 3.01 × 2.07 | 1170 | 16,166 of 44,104 | 16 hulls, 2 flat tops | rack with shelves | 658 |
| Rolling ladder | `rollladder` | `ladder_rolling_yellow_a02` | 0.70 × 1.54 × 0.78 | 74 | 26,792 of 268,956 | 12 hulls | ladder | 1013 |
| Barrier with a screen | `barrier` | `barrier_wall_plastic_orange_a03` | 1.83 × 2.04 × 0.47 | 6.80 | 10,376 of 287,330 | 3 hulls | water barrier | 416 |
| Floor sign | `floorsign` | `sign_floor_movable_a01` | 0.38 × 1.30 × 0.41 | 3.51 | 16,018 of 174,236 | 4 hulls | wet floor sign | 640 |
| Coffee table | `coffeetable` | `furniture_coffeeTable_a01` | 1.32 × 0.48 × 0.73 | 26 | 5,998 of 50,720 | 6 hulls, 1 flat top | coffee table | 193 |
| Baseball | `baseball` | `misc_ball_baseball_a01` | 0.08 × 0.08 × 0.08 | 0.02 | 4,000 of 11,892 | ball | baseball | 132 |
| Padded chair | `padchair` | `warehouse_chair_office_amf_black_a01` | 0.57 × 0.81 × 0.54 | 1.67 | 13,999 of 25,597 | 8 hulls | office chair | 371 |
| Wooden stool | `stool` | `furniture_bench_woodenSmall_a01` | 0.30 × 0.28 × 0.50 | 7.00 | 5,998 of 49,870 | 5 hulls, 1 flat top | stool | 162 |
| Side table | `sidetable` | `lighting_lamp_table_a01` | 0.53 × 0.60 × 0.53 | 18 | 5,998 of 35,186 | 7 hulls, 1 flat top | table | 212 |
| Gas stove | `stove` | `appliance_gasTank_painted_a01` | 0.49 × 0.16 × 0.75 | 106 | 5,998 of 77,098 | box | gas stove | 235 |
| Wooden chair | `woodchair` | `furniture_chair_wooden_old_a01` | 0.55 × 0.91 × 0.45 | 9.54 | 8,000 of 36,786 | 8 hulls | chair | 264 |
| Plastic barrel | `barrel` | `warehouse_barrel_plastic_a01` | 0.50 × 0.96 × 0.51 | 6.42 | 5,996 of 21,800 | cylinder | barrel | 209 |
| Wooden crate | `woodcrate` | `storage_crate_wooden_a01` | 0.28 × 0.19 × 0.37 | 7.13 | 6,000 of 12,348 | 8 hulls | crate | 174 |
| Tricycle | `tricycle` | `vehicle_tricycle_red_a01` | 0.75 × 0.68 × 0.55 | 28 | 19,991 of 165,493 | 10 hulls | bicycle | 749 |

## How a model gets here

```
python3 -I tools/pipeline/build_game_assets.py <out> <id> ...     # USD -> .glb, colliders, the manifest entry (CFG in that file)
python3 -I tools/pipeline/refine_colliders.py <out>/assets/manifest.json     # flat bases and tops, exact boxes, balls on the plane
python3 -I tools/pipeline/decks.py <out>/assets/manifest.json <id> ...       # exact flat shelves and table tops, where a model has them
python3 -I tools/pipeline/pack_meshes.py <out>/assets/manifest.json          # the text form the page reads, and its textures
```

The conversions decode textures of up to 8K and want memory to themselves: do not run them beside a browser test.

## The generated models

31 models, 309,534 triangles in all, made by a generator from a description. They are no part of NVIDIA's dataset: each says in its
entry (`credit`), and in the inspector, how it was made. Their weight, friction and size were set here, by what such a thing weighs and measures.

| Model | Id | Shelf | Size (m): wide × tall × deep | Mass (kg) | Triangles, of the original | Collision pieces | What it does | Size (kB) |
|---|---|---|---|---|---|---|---|---|
| Sailing dinghy | `gen_dinghy` | Vehicles | 1.41 × 2.20 × 4.20 | 180 | 14,000 of 58,106 | 10 |  | 616 |
| Lighthouse | `gen_lighthouse` | Village | 6.32 × 16.00 × 6.47 | 400,000 | 16,000 of 57,658 | 4 | gives light (`light`) | 650 |
| Mossy boulder | `gen_boulder` | Village | 3.01 × 1.91 × 2.66 | 14,000 | 7,000 of 39,568 | 1 |  | 381 |
| Arched oak doors | `gen_oakdoor` | Village | 2.07 × 2.90 × 0.51 | 900 | 9,000 of 34,956 | 1 |  | 478 |
| Shuttered window | `gen_window` | Village | 1.85 × 1.70 × 0.39 | 90 | 10,000 of 36,816 | 1 |  | 489 |
| Seaplane | `gen_seaplane` | Vehicles | 9.00 × 3.52 × 8.32 | 900 | 18,000 of 58,344 | 12 | propeller turns; flies (`fly`) | 888 |
| Cast-iron street lamp | `gen_streetlamp` | Village | 1.10 × 3.60 × 0.73 | 260 | 9,000 of 38,486 | 5 | gives light (`light`) | 426 |
| Market cart | `gen_cart` | Village | 1.56 × 2.44 × 2.70 | 85 | 15,000 of 45,204 | 11 |  | 830 |
| Village well | `gen_well` | Village | 2.58 × 2.50 × 2.41 | 5,200 | 14,000 of 38,844 | 14 |  | 845 |
| Old racing car | `gen_racer` | Vehicles | 1.60 × 1.37 × 3.90 | 620 | 20,000 of 58,814 | 10 | four wheels that roll, the front two steer; drives (`drive`) | 1059 |
| Camper van | `gen_van` | Vehicles | 2.19 × 2.68 × 3.89 | 980 | 11,940 of 36,338 | 9 | four wheels that roll, the front two steer; drives (`drive`) | 449 |
| Farm tractor | `gen_tractor` | Vehicles | 1.84 × 2.22 × 3.00 | 1,450 | 10,106 of 38,694 | 16 | four wheels that roll, the front two steer; steering wheel follows; drives (`drive`) | 379 |
| Water wheel | `gen_waterwheel` | Village | 3.27 × 3.40 × 1.40 | 1,900 | 11,134 of 39,564 | 8 | wheel turns | 437 |
| Market stall | `gen_stall` | Village | 2.64 × 2.60 × 2.02 | 420 | 10,414 of 35,950 | 21 |  | 406 |
| River boat | `gen_riverboat` | Vehicles | 1.24 × 1.35 × 6.20 | 380 | 10,000 of 39,416 | 15 | floats and goes by its pole (`sail`) | 357 |
| Bell in its frame | `gen_bell` | Village | 3.11 × 3.10 × 1.56 | 2,400 | 11,156 of 38,690 | 16 | clapper swings, striker swings, bell swings | 468 |
| Stone guardian | `gen_guardian` | Village | 1.20 × 1.70 × 1.54 | 3,100 | 9,312 of 38,224 | 7 |  | 321 |
| Armchair | `gen_armchair` | Home | 0.77 × 0.95 × 0.82 | 26 | 5,912 of 37,730 | 8 |  | 186 |
| Treasure chest | `gen_chest` | Home | 0.75 × 0.53 × 0.48 | 34 | 5,092 of 28,306 | 3 |  | 199 |
| Harbour tug | `gen_tug` | Vehicles | 3.96 × 6.52 × 11.01 | 32,000 | 9,550 of 43,834 | 20 | floats and goes by its engine (`sail`) | 358 |
| Stone water basin | `gen_basin` | Village | 1.19 × 0.80 × 1.09 | 620 | 7,448 of 34,962 | 14 | says where water runs (`water`) | 305 |
| Gramophone | `gen_gramophone` | Home | 0.66 × 1.05 × 0.52 | 19 | 5,872 of 32,036 | 8 | record turns | 195 |
| Iron stove | `gen_stove` | Home | 0.53 × 1.10 × 0.66 | 95 | 5,812 of 31,950 | 11 | gives light (`light`) | 204 |
| Letterbox | `gen_letterbox` | Village | 0.47 × 1.35 × 0.39 | 38 | 5,372 of 23,282 | 8 |  | 193 |
| Sandbag barricade | `gen_barricade` | Village | 1.80 × 0.80 × 0.63 | 640 | 8,480 of 29,552 | 5 |  | 322 |
| Stone lantern | `gen_lantern` | Village | 0.99 × 1.90 × 0.85 | 780 | 6,454 of 19,244 | 7 | gives light (`light`) | 207 |
| Barrels and buckets | `gen_barrels` | Village | 2.05 × 1.00 × 1.80 | 190 | 8,906 of 19,684 | 22 |  | 345 |
| Woodshed | `gen_woodshed` | Village | 2.33 × 2.53 × 2.10 | 900 | 10,766 of 19,740 | 7 |  | 415 |
| Small shrine | `gen_shrine` | Village | 1.39 × 1.60 × 1.42 | 700 | 10,926 of 18,530 | 12 | gives light (`light`) | 431 |
| Jar with a ladle | `gen_jar` | Home | 0.65 × 0.60 × 0.51 | 46 | 5,526 of 19,848 | 6 |  | 190 |
| Scarecrow | `gen_scarecrow` | Village | 1.78 × 1.90 × 0.81 | 24 | 7,356 of 19,716 | 10 |  | 266 |

A generator gives one closed skin round everything, about 40,000 triangles, with three pictures of 2,048: a wheel is a bulge of its car, a
bell has grown into its frame, water is a frozen thread. `tools/models/models.json` holds one line for each model that says what to do about it, and
three steps do it:

```
<Blender's python> tools/models/carve.py tools/models/models.json <id> <src.glb> <folder>      # to size and facing +z; what moves cut free and closed; mistakes cut away; thinned; laid out afresh
python3 tools/models/bake.py tools/models/models.json <id> <folder>                            # its pictures, taken from the full surface: what thinning lost in shape comes back as relief
python3 tools/models/pack.py tools/models/models.json <id> <folder> <out>                      # its parts, what it collides with, its line in a manifest
python3 -I tools/pipeline/refine_colliders.py <out>/assets/manifest.json && python3 -I tools/pipeline/pack_meshes.py <out>/assets/manifest.json
python3 -I tools/pipeline/merge_batch.py <out>/assets . <id> ...                               # into this tree
```

(The first ten, from the dinghy to the racing car, were only thinned: `thin.py` in place of the first two steps.) `node tests/models.test.mjs` holds
them to what they should be: light, true to size, standing, without a hole, turning about their own axles, solid where they look solid and open
where they look open, and at rest when left alone.

What a model tells a world, besides what every model does:

- `turns`: which of its pieces move and how. With the behaviour **Works** (`c.works`) they go round, or swing, as often in a minute as the world says: the
  water wheel at 4, the bell at 25, the record at 33. `waits` holds them until something "sets going" the thing. A tractor's steering wheel goes with its front wheels.
- `driven`: where its four wheels are and how it rides, for **Drives** (`c.drive`). The van is soft and tall and leans in a bend; the tractor is slow and climbs.
- `inside`: how far the water is to be kept out of an open boat; for **Sails** (`c.sail`), whose `by` says what moves the boat: a sail, an engine, or a pole.
- `water`: for the basin, where water leaves its spout (`from`), how high the bowl fills (`fills`), about which point (`middle`) and how wide (`radius`), in metres
  from the middle of its foot. Nothing is drawn there yet.
- `words`: what else it is found by. The chat, the MCP server and the shelf all ask `engine/find.js`: "something to sit on" finds the armchair.
