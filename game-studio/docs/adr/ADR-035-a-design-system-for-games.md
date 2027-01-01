# ADR-035: A design system for the games, not only for the studio

Date: 30 December 2026. State: built (alpha 21).

## What was wanted

"Implement full ui design system", with pictures, inventories and menus; the parts of Console and Hairline that could not be moved; and
the sideways screen laid out on a phone held upright.

## What was decided

- **A design is a few choices that everything follows**: four colours, lettering, corners, edges, buttons, what is behind the words. They
  are laid over the looks by the same custom properties that the looks are built from, so nine looks times the choices stay one style
  sheet (`gameui.css`), and a game with none of them is drawn exactly as before.
- **Ready-made designs and pieces are data** (`engine/play/kits.js`): the tool, the wizards and tests use one list, and what they make is
  the same text that a person could have written.
- **A page is a layer of the screen, not another screen.** What stands on it is placed in the same hundredths, by the same words. A title,
  a pause menu, a shop front and an end card are one thing with different moments to open.
- **The bag is a rule of the game, drawn by the screen.** Keep is a property of the Pickup, so a game without a bag on its screen still
  carries things, and a saved game keeps them.
- **Conditions compare one readout with one number**, or ask for one thing. More is a program, and Triggers, Counters and Timers are that.
- **Pictures of one's own are drawn anew** and kept as a small PNG or WebP. What a file holds besides its dots (code in an SVG, where a
  photograph was taken) does not travel. The world file refuses anything else.
- **A part of a board is lent out**: the node itself is moved to a small board of its own and back again. Nothing is drawn twice.
- **The other way up is drawn at its true size and made smaller.** The picture is rendered in that shape as well, so what is seen is what
  will be there; the rules of the style sheets that ask how wide the window is are answered for the frame.
