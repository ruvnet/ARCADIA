# The alley: the brief, verbatim (26 Dec 2026). Its two reference pictures are not kept in the repository.

(alley_first_final.jpg: "First prompt" above, "Final prompt" below. alley_wireframe.jpg: the same pair, the lower one cut into
clay / wireframe / final strips. The LOWER picture is the target for quality and mood. All designs must be original.)

Build a real-time third-person scene: a lone wanderer seen from behind in
a misty, abandoned Japanese village alley at dawn. Match the attached
reference for quality and mood. All designs must be original.

STACK
- TypeScript, Vite, three@0.187 pinned
- Import from 'three/webgpu' and 'three/tsl'; await renderer.init()
- WebGPURenderer with its WebGL2 fallback. Fallback runs the Low preset
- Custom shading in TSL only. No GLSL, ShaderMaterial or
  onBeforeCompile
- Use RenderPipeline (not PostProcessing), Timer (not Clock),
  HDRLoader (not RGBELoader), PCFShadowMap (not PCFSoftShadowMap)
- Check signatures in node_modules/three before using an addon

SCALE AND CAMERA
- 1 unit = 1 m. Alley 20 m long, 3.5 m wide, walls 3 to 4 m
- Character 1.8 m. Vertical FOV 40, near 0.1, far 120
- Spring-arm camera: 3.2 m behind, 1.5 m high, 0.4 m right, with
  collision and critically damped follow

LIGHTING
- Overcast HDRI through PMREM, intensity 0.3 to 0.5
- Directional key: about 7000 K, low angle, 2048 shadow map, frustum
  fitted to the alley, bias tuned to remove acne and peter-panning
- Lanterns: about 2000 K, emissive mesh plus point light, range 5 m,
  physical decay. Max 6 active; only the nearest 2 cast shadows
- Bake static indirect light to a lightmap in Blender on UV2
- Fog: exponential distance plus height falloff in TSL, with animated 3D
  noise. High preset adds half-res raymarched volumetrics, 12 to 24
  steps, blue-noise jitter

MATERIALS
- MeshStandardNodeMaterial; MeshPhysicalNodeMaterial only for cloth sheen
- Albedo in sRGB; normal, roughness and AO linear, packed as ORM
- Texel density: 1024 px/m hero, 512 px/m environment
- Hide tiling with macro variation, triplanar blending and vertex-colour
  masks for moss and dirt
- Wetness mask: darken albedo, drop roughness to 0.1 to 0.3 in puddles

GEOMETRY
- Hero: 60k to 100k triangles, 2K to 4K textures, 3 LODs
- Modular walls, 1 m and 2 m pieces with bevelled edges
- InstancedMesh for repeats, BatchedMesh for varied props
- glTF with Meshopt geometry and KTX2 textures (UASTC normals, ETC1S
  or UASTC albedo)

GRASS
- 60k to 120k instanced blades, 5 to 7 vertices each, in 4 m chunks with
  frustum culling and distance thinning
- Per-blade random height, bend, yaw and hue. Darken the roots
- Wind: two scrolling noise octaves, weighted by blade height squared
- Fake translucency when backlit; bend away from the player

CHARACTER
- Load /assets/hero.glb; if missing, use a stand-in and tell me
- AnimationMixer: idle and walk, 0.2 s crossfade, speed matched to stride
- Cloak: spring bones or verlet with capsule colliders, fixed 60 Hz step
- Foot IK on steps

POST, IN ORDER
1. Scene pass with MRT: colour, normal, velocity, plus depth
2. GTAO at half res, multiplied into indirect light where possible
3. Fog and volumetrics
4. TRAA
5. Depth of field, very light
6. Bloom, threshold about 1.0 in HDR, strength 0.15 to 0.3
7. AgX tone mapping, then colour grade, vignette and fine grain
Ultra only: SSGI in place of GTAO, SSR on puddles

HUD
DOM and SVG overlay, thin strokes, 70 to 90% opacity, not in the canvas

BUDGET (High, 1080p, mid-range desktop GPU)
- 16.6 ms frame: shadows 2, scene 6, AO 1.5, fog 2, post 2, rest spare
- Under 300 draw calls, 2M triangles, 512 MB of textures, 60 MB download
- Dynamic resolution, 0.7 to 1.0

DEBUG
- Keys: 1 final, 2 clay, 3 wireframe, 4 normals, 5 AO, 6 overdraw
- GUI for light, fog and grade; overlay for frame ms, draws, triangles
- Fixed camera via ?shot=1 with frozen time and seeded randomness

PROCESS
Blockout > lighting in clay > materials > foliage > character > post >
HUD > optimise. After each stage:
- Capture ?shot=1 with Playwright and check for console errors
- Compare to the reference on value structure, colour temperature,
  detail density, silhouette and depth
- Fix the top three gaps and recapture
- Report frame time. Do not advance if over budget

## What I told the user I would do differently
- Built as a world INSIDE Arcadia (engine upgrades + a template), plain JS modules, not TS + Vite.
  (Written before ADR-001 arrived: the engine has since moved to three 0.187.0, as the ADR decides, and Blender is a build step.)
  ("Say 'standalone' if you also want a separate TS + Vite repo.")
- hero.glb missing -> a stand-in wanderer built in code (original: straw hat, layered cloak on verlet cloth).
- Blender: bpy 5.3.1 is on PyPI; TRY the UV2 lightmap bake; if it will not run, bake sky occlusion per vertex at load and SAY SO.
- HDRI: generated from Arcadia's own overcast sky, not downloaded.
- Frame time: no GPU here, so the 16.6 ms budget cannot be checked; hold the countable budgets (draws < 300, triangles < 2M, textures
  < 512 MB, download < 60 MB) and put the frame-ms / draws / triangles overlay in the page for the user's own device.
- Captures: Puppeteer on Chrome, same fixed ?shot=1 camera.
- Next promised: the blockout in clay. Research on models runs alongside (how to replace the stand-in hero).
