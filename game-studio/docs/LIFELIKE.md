# Lifelike people

A character of a world can stand as a lifelike body in place of the one the designer sculpts. The body is the open character kit
of the Kawabe page, taken as its makers published it: an adult body on Meta's open body, with a face, skin, eyes, hair and
clothes made for it, shaped by sliders. Why, and what was weighed against it: `docs/adr/ADR-030-lifelike-people-from-the-kawabe-kit.md`.

## In the studio

- **Start one.** People, Start from, Somebody lifelike. Or open any character and, under Body, choose Lifelike as its kind.
- **Shape it.** The sections are those of the Kawabe builder.

  | Section | What is there |
  |---|---|
  | Body | 9 skins; 16 sliders: height, weight, figure, belly, shoulders, chest, waist, hips, torso, leg and arm length, neck, arms, legs, hands, feet |
  | Face | 2 faces, 7 eye colours, 4 lips; 30 sliders, from the whole face down to the ears |
  | Hair | 6 styles, 8 colours (the brows take the hair's colour), how full the brows are, a straw hat; 6 sliders: length, volume, wave, fringe, parting, tidy or tousled |
  | Clothes | a jacket or the under-shirt, wide trousers or the under-trousers, each in 12 dyes; the jacket's bands and the sash; socks; straw sandals |
  | Armour | helmet, cuirass, sleeves, shin guards and two swords at the hip: seven makes, six colours of lacing, a whole suit at once or each piece by itself |
  | Moves | 40 movements to look at on the bench. The first eight are the Kawabe page's own: Stand, Walk, Run, Strike, Guard, Roll, Ring, Receive |

  "Set these back" puts the sliders of a section in the middle. "Surprise me" (the die over the bench) draws somebody new.
- **The first time** a world has somebody lifelike the kit is fetched (1.4 MB). Until it is here the sculpted body stands in, and
  it stays if the kit cannot be had. Its movements come with it (another quarter of a megabyte).
- **Everything else is as for any character**: place them, play as them or let them play themselves, give them what they can do
  under Abilities.
- **They move as on the Kawabe page**: walking, running, leaping, striking and the rest are its 33 filmed movements, played by its
  own puppet. The ground passes under the feet as fast as the body goes, each foot finds the ground beneath it, and a second hand takes
  hold of a shaft. What that page has no movement for stays Arcadia's: the filmed fights, riding, driving, standing on a board, going limp.
- **Not on this body yet**: what was modelled in the studio and is worn or carried (Extras).

## In the world file

```json
"characters": { "aya": { "name": "Aya", "...": "the sculpted fields, kept",
  "lifelike": { "on": true, "s": { "height": 0.4, "weight": -0.3, "jaw": 0.5 }, "x": { },
                "tone": 5, "eye": 0, "lip": 0, "hair": 4, "hairCol": 0, "brows": 1,
                "top": 1, "topCol": 1, "trim": 2, "sash": 5, "bottom": 1, "botCol": 10, "socks": 0, "sandals": 1, "face": 0, "hat": 0, "under": 0 } } }
```

- `s`: the sliders, each from -1 to 1. Only those that were moved are kept.
- `x`: shape components that have no slider, from -2.5 to 2.5. "Surprise me" draws them; they are what makes two faces differ.
- The rest: which of a list, by number. A name is taken too (`"tone": "Tan"`).
- `on: false` shows the sculpted body and keeps the look.
- `armour`, where any is worn: `{ "head": { "set": 2, "hue": 1 }, "body": ..., "arms": ..., "legs": ..., "hip": ... }`. `"armour": "Lord"` puts on a whole suit. A helmet
  hides the hair; shin guards take the place of the wide trousers. This field is Arcadia's: on the Kawabe page armour is found, not chosen.

The form is the kit's own, and it is checked by the Kawabe page's rules (`engine/character/look.js`), so a look kept on the
Kawabe page can be set here and the other way round. Height runs from 1.54 m to 1.78 m.

Claude designs through the same door: the studio's chat and the MCP tool `arcadia_character_get` list every slider and choice
under `lifelike`, and `arcadia_character_put` takes a character with one.

## In a published game

A game with somebody lifelike carries the kit's three files and the movements, both licences, Meta's notice and the kit's page, and names the kit
and Meta's body in its credits (`engine/ship.js`). Nothing is kept in one browser: whoever opens the game sees the same person.

## How it is drawn

`engine/figure/lifelike.js` runs the kit (`engine/figure/kawabe/kit.js`, with two changes that its readme tells of) with a renderer that keeps what it is handed,
and reads the body into somebody of Arcadia's (`engine/figure/persons.js`):

- some 21,000 points and, dressed and with a head of hair, 24,000 triangles at the finest; 15,700, 12,200 and 9,300 on the lighter settings.
- **Hair** is a close shell and a few hundred cards over it, each with a painting of strands (`kawabe/hair.js`, the page's own; `render/hair.js` lights it as fibres, leaves out what lies between the strands, and lets the ends swing behind the head and in the wind). Skin lets a little light through past the line where it turns to shade.
- **Hair from a model** of a head: `docs/HAIR.md`.
- **Eyes** have a dome of water over an iris that lies behind it, hold, glance and blink, and come back to whoever stands before them; light comes through an ear; skin has pores from near (`render/eyes.js`, ADR-054; after ideas of charbaby, MIT, `vendor/charbaby/LICENSE.txt`).
- Under wide trousers the body from the waist to the knees is not drawn: it showed at the front in a stride.
- 33 bones: Arcadia's own, and one for each joint of the kit that had none: the upper chest, the toes, the collar bones, two lengths of fingers on each hand.
- Armour is one more surface on the same bones, each plate on one of them, cut to the body as it is now (`kawabe/suits.js`, the page's own file).
- Each point turns about its own centre of rotation (`render/materials.js centred`), as on the Kawabe page.
- One picture for each different paint: the skin beside the sheet of hair, eyes and cloth.

One kit serves everybody in a world. A body is named by its look, so two characters with the same look share everything.

## Licences, and what the kit asks

- The kit: MIT, Copyright (c) 2026 rUv (`assets/lifelike/LICENSE-kit.txt`).
- Its body, skeleton and the shapes named m0 to m40: derived from Meta's Momentum Human Rig, Apache License 2.0
  (`assets/lifelike/cast/kit-LICENSE.txt`; what was changed: `assets/lifelike/cast/kit-NOTICE.txt`).
- Nothing of Epic's.
- It is one adult body. Its makers ask that nobody real is made with it.

## Not seen yet

A real phone, Safari, a real graphics card. Everything above was run in headless Chrome, drawn in software.
