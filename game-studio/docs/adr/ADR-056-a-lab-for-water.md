# ADR-056: A lab for water, with films, and a way to Blender

Status: accepted, 1 January 2027

## Asked for

"Create a dedicated water lab and simulator with video export", and then "Include detailed mcp tools and resources and headless blender capabilities".

## Decided

1. **A page of its own on the same engine** (`water.html`, `studio/lab/`). Its worlds are worlds, so a sea found there opens in the studio. Nothing in the engine knows of the lab.
2. **The tank is a new solver on the processor**, not the particles of `render/tank.js`: those need WebGPU and a strong card, and cannot be checked against the book. Shallow water on a net runs everywhere, in Node too, and every claim it makes is tested. It costs about 4 ms a step on a slow machine, a fourth of that on the coarser net of a phone.
3. **Films are drawn and not recorded.** `MediaRecorder` takes what a slow device manages; here the world waits for every picture (`E.shoot`), the browser's own coder takes it, and a writer of 60 lines makes the `.mp4`, with the list of pictures in front. Recording as it happens uses the same path, with the time each picture was shown. No library was added.
4. **A moving surface goes to Blender as a point cache** (`.pc2`), which its Mesh Cache modifier plays. Baked shapes would have made a `.blend` many times larger; a script in the `.blend` would have asked each person who opens it for trust. `.glb` gets shapes, as it has no point cache.
5. **The MCP server runs Blender, and only its own two scripts in it.** No tool takes a script, an expression or a `.blend`: an agent that reads a page with bad advice in it cannot run code this way. Blender gets a small, named part of the environment, a folder made for it, and a time after which it is stopped.

## Found on the way

- **Floating things and their wakes fed each other.** A raft pressed the water down, its own wave came back and lifted it, and in a rough sea the two reached 1.7 m (in alpha 34 too). A thing now stops pressing where its own waves stand high (`engine/play/float.js`); it is 0.14 m in the same sea.
- **An island's sea was six metres deep whatever `ground.deep` said**, so that waves over four metres were held down. More than 14 is now added below (`engine/terrain.js`); worlds that asked for 14 or less are as they were.
- **High waves between two gaps do not make the picture of the schoolbook**: in a metre of water they lean forward within four metres and split. The tanks for looking at patterns leave that out, and say so.

## Not done

Sound in films; the breaking wave in Blender; a film of a game from the studio (the filmer is ready for it).
