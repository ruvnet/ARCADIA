# A world that learns its own light

Open **Learned light** among a world's settings (Land and water) and press **Teach this world its light**. In about half a minute the world knows:

- how much of the sky each place sees, so that it is darker under eaves, between houses, behind a wall and in a room;
- the colour that comes back from what stands around, for every place of the sun and the moon;
- what every lamp that stands still gives, with the shadows of whatever stands in its way, and by way of the walls.

What it knew is 14 KB of the world. It is used the same with WebGPU and with WebGL 2, on a computer and on a phone, and by everybody who walks there.

Teach it again after building more. One step of Undo takes it back; *Forget it* takes it out. `settings.look.learned` (0 to 1) is how much of it is used.

## How it works

1. **Taken down** (`engine/light/capture.js`). Everything that stands still becomes triangles with the colour each throws back: ground, houses, things, and trees as a trunk and a crown with gaps.
2. **Followed** (`engine/light/trace.js`). From some thirty thousand places, rays go out and ask what they meet. For each of seventeen places of the sun and the moon a second ray asks whether what was met is lit. The lamps are asked for with a ray each. This is a small path tracer, on the processor.
3. **Taught** (`engine/light/net.js`, `learn.js`). A network of three layers of sines, sixteen wide, and a map of the ground with 48 by 48 spots of four numbers each, learn to answer: *here, facing this way, with the sun there: how much?* Afterwards it is asked about 500 places it has not seen, and says how much of the differences between them it explains.
4. **Asked** (`engine/render/learned.js`). The card asks it for every point drawn, or at every corner for grass, leaves and people. One picture of 48 by 48, and some four hundred multiplications.

Lamps that are in it need no light of their own any more: a phone had two lights and six rough ones, and has all of them now. Lamps that move, that are carried, that beat with the music or come on in the course of a game are lit as before.

## Limits

- It knows what stood there when it was taught. A door that opens later lets no light in.
- It reaches 14 to 48 metres round the middle of what is built, and fades out beyond.
- It is soft. Shadows with an edge are still drawn by the sun's own shadow map.
- Trees are taken down roughly, and glossy reflections are not in it.

## Who thought of what

Light kept in a small network: *Real-time Rendering with a Neural Irradiance Volume* (Coomans and others, Eurographics 2026), which keeps a scene's light and asks it for each pixel of a picture already laid out. Sines as layers: SIREN (Sitzmann and others, 2020). A map beside a small network: *Instant NGP* (Mueller and others, 2022). Here it is taught in the page itself, for a world somebody has just built, for every hour and its lamps at once, and asked while a surface is being drawn, so that it needs neither WebGPU nor a second pass. The code is our own.
