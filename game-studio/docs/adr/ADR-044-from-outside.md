# ADR-044: Surfaces, things and skies from outside

**Status:** accepted, alpha 26 (1 January 2027)

## What was asked

A link to Poly Haven's add-on for Blender, with no other word. Read as: its library should be at hand in the studio.

## Decisions

1. **The library, not the add-on.** The add-on's code is GPL and written for Blender; nothing of it is used. The assets are CC0 and the API is public.
2. **Straight from the page.** The API and the files may be asked for from any page, so no server of ours stands between. Where a page may not ask at all (claude.ai), the same shelf takes files.
3. **Any set of pictures.** Files are known by the words in their names, so what other libraries give away opens too.
4. **Only what is needed.** Four pictures at 1K for a surface: what is rough, metal and hollow comes in one. They are brought to 512 points and three JPEGs, as every material of a world.
5. **A sky is a picture and a sun.** With the sun left in, a picture of eight bits cannot hold it, and light from a picture throws no shadow. It is cut out and measured instead.
6. **One brightness.** Skies are measured in different ways, or not at all. What falls on level ground is brought to what our own noon gives; nights stay darker.
7. **One sky to a world.** It is large, and one can only look at one.
8. **A model is kept in the world.** Not in the browser and not as a file beside it: then undo, publishing, sending a world and the MCP server need to know nothing new. The price is size, so it is thinned (meshoptimizer's simplifier, which was here already) and its pictures are small.
9. **Any glTF, not only Poly Haven's.** The reader is our own, for what stands still.

## Found on the way

- An EXR's rows come from the bottom up in three's reader, an HDR's from the top.
- The sun's own place in the picture turned dull once its light was gone. The disc is painted back as bright as the sheet allows, which adds next to no light.
- `rusty_metal_02_metal_1k`: the word for what it is has to be looked for from the end.

- Hulls cut from a chair of eight-cornered legs reached from one leg to the next: there were no points where the cut was. Points along long edges mend it.

## What is not done

Bones and movements of a model (people come in another way: Bring somebody). No asset of Poly Haven's was downloaded to test this: lists and file headers were asked for, and the pictures in the tests are made up. Nothing here has run on a real phone or graphics card yet.
