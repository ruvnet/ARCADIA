# ADR-036: Getting about the studio

Date: 30 December 2026. State: built (alpha 21).

## What was wanted

"Better nav desktop and mobile, wizards and advanced features." The day before: "there is no obvious way to design game UI and controls",
about a tool that was there and could not be found. Tools had been added where they fitted: under a tab of a shelf, in a group of a panel,
in a dialog.

## What was decided

- **One list of tools** (`TOOLS` in `studio.js`), shown three ways: a rail on a wide screen, tabs on a phone, and Find.
- **Find is where everything is.** It opens on all the tools by what they are for, and as one types it finds settings, things in the
  scene, things to add, games and lessons as well. Other words for a tool lead to it: "inventory" finds Screen.
- **Play does not move.** It is at the top right in the editor and in the game, on every screen; it used to change ends on a phone.
- **A phone has six tabs**, each 65 points wide at 390. What is wanted while building stays; Publish and sound went into Find.
- **A wizard asks one thing at a time and writes what the panels would write**, through one undoable step. It ends with a world that is
  opened in the ordinary tools, never with something only the wizard can change.
- **The rail stays while a tool is open**, says which one it is, and going to another leaves the first properly.
