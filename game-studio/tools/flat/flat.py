"""The flat: the top floor of an old town block on the evening of a move, cut open like a model (an original design: nothing here
is copied from a picture).

  python3 flat.py <out_dir>      writes flat.npz (arrays per material) and side.json (colliders, lamps, light, materials, probes, shots)

Frame: Arcadia's. x to the right (east), y up, z towards the viewer (south); metres; the floor is y = 0.
The camera stands to the south-east and looks north-west, so the north and west walls are whole (2.7 m, with the windows the
evening sun comes through) and every other wall is cut at 1.1 m, the way a model of a building is cut to show its rooms.

North row, west to east: living room (it runs the depth of the flat's west side), kitchen, bedroom. A hall crosses the middle.
South row: study, bathroom, box room, lobby with the front door.
"""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from kit import S, COLLIDE, LAMPS, LEAVES, LABELS, rng
import furniture as F
import outside as O

ROOMS = {}

# ------------------------------------------------------------------------------------------------ the plan
X0, X1, Z0, Z1 = -5.2, 5.2, -4.0, 4.0        # the inner faces of the outer walls
OUT = 0.30                                   # an outer wall's thickness
IN = 0.12                                    # a partition's
CUT = 1.1                                    # where the model is cut
XA, XB = -1.2, 1.9                           # partitions running north-south in the north row: living | kitchen | bedroom
ZA, ZB = -0.2, 1.1                           # partitions running east-west: north row | hall | south row
XC, XD, XE = -2.0, 0.3, 2.4                  # partitions in the south row: study | bathroom | box room | lobby
SX0, SX1 = X1 + OUT, X1 + OUT + 2.6          # the common stair, east of the flat: between its walls' inner faces


def room(name, x0, x1, z0, z1): ROOMS[name] = (x0, x1, z0, z1)


room("living", X0, XA, Z0, ZB); room("kitchen", XA, XB, Z0, ZA); room("bedroom", XB, X1, Z0, ZA); room("hall", XA, X1, ZA, ZB)
room("study", X0, XC, ZB, Z1); room("bath", XC, XD, ZB, Z1); room("box", XD, XE, ZB, Z1); room("lobby", XE, X1, ZB, Z1)


# ------------------------------------------------------------------------------------------------ the shell
N_WIN = [(-3.9, -2.7, 0.75, 2.35), (-0.45, 0.95, 1.05, 2.25), (2.9, 4.2, 0.75, 2.35)]          # along x: living room, kitchen, bedroom
W_WIN = [(-3.3, -2.1, 0.75, 2.35), (-0.95, 0.25, 0.75, 2.35), (1.95, 3.15, 0.75, 2.35)]         # along z: living room (two), study
KD, BD = (-1.02, -0.14), (3.0, 3.88)                                                             # doors in the wall at ZA: kitchen, bedroom
SD, TD, XD_, LO = (-3.2, -2.32), (-0.62, 0.21), (0.95, 1.78), (3.05, 4.55)                      # in the wall at ZB: study, bathroom, box room, the lobby's opening
FD = (2.05, 2.97)                                                                                # the front door, along z in the east wall
RAISED = 2.35                                                                                    # the piece of the east wall left standing round the front door


def build_shell():
    wo, ci, h2 = OUT, IN, IN / 2
    for name, mat, tile in (("living", "boards", 2.0), ("hall", "boards", 2.0), ("bedroom", "boards", 2.0), ("study", "boards", 2.0), ("lobby", "boards", 2.0), ("kitchen", "lino", 1.2), ("bath", "hex", 1.0), ("box", "boards_plain", 2.0)):
        x0, x1, z0, z1 = ROOMS[name]; floor(mat, x0, x1, z0, z1, tile=tile)
    box_collider((X0 - wo, X1 + wo, -0.5, 0.0, Z0 - wo, Z1 + wo))
    # ---- the building's outer walls: north and west whole, south and east cut. The stair is inside them too.
    wall("x", Z0 - wo / 2, X0 - wo, SX1 + wo, wo, FULL, "brick", [(X0, XA - h2, "wall_sage"), (XA + h2, XB - h2, "wall_cream"), (XB + h2, X1, "paper_rose"), (SX0, SX1, "wall_stair")], openings=N_WIN, reveal="plaster_reveal", ends=("brick", "brick"))
    wall("z", X0 - wo / 2, Z0, Z1 + wo, wo, FULL, "brick", [(Z0, ZB - h2, "wall_sage"), (ZB + h2, Z1, "wall_blue")], openings=W_WIN, reveal="plaster_reveal", ends=(None, "brick"))
    wall("x", Z1 + wo / 2, X0, SX1 + wo, wo, CUT, [(X0, XC - h2, "wall_blue"), (XC + h2, XD - h2, "tile_aqua"), (XD + h2, XE - h2, "wall_bare"), (XE + h2, X1, "wall_cream"), (SX0, SX1, "wall_stair")], "brick", ends=(None, "brick"))
    wall("z", SX1 + wo / 2, Z0, Z1, wo, CUT, "wall_stair", "brick", openings=[(-1.6, -0.1, 0.25, FULL)], reveal="plaster_reveal")
    # ---- the wall between the flat and the stair: cut, but for the piece left standing round the front door
    east = [(Z0, ZA - h2, "paper_rose"), (ZA + h2, ZB - h2, "wall_cream"), (ZB + h2, Z1, "wall_cream")]
    wall("z", X1 + wo / 2, Z0, FD[0] - 0.45, wo, CUT, east, "wall_stair")
    wall("z", X1 + wo / 2, FD[0] - 0.45, FD[1] + 0.45, wo, RAISED, east, "wall_stair", openings=[(FD[0], FD[1], 0, DOOR_H)], ends=("wall_cream", "wall_cream"))
    wall("z", X1 + wo / 2, FD[1] + 0.45, Z1, wo, CUT, east, "wall_stair")
    # ---- the partitions
    wall("x", ZA, XA - h2, X1, ci, CUT, [(XA + h2, XB - h2, "wall_cream"), (XB + h2, X1, "paper_rose")], "wall_cream", openings=[(KD[0], KD[1], 0, DOOR_H), (BD[0], BD[1], 0, DOOR_H)], ends=("wall_sage", None))
    wall("z", XA, Z0, ZA - h2, ci, CUT, "wall_sage", "wall_cream")                                  # living room | kitchen
    wall("z", XB, Z0, ZA - h2, ci, CUT, "wall_cream", "paper_rose")                                 # kitchen | bedroom
    south = [(X0, XC - h2, "wall_blue"), (XC + h2, XD - h2, "tile_aqua"), (XD + h2, XE - h2, "wall_bare"), (XE + h2, X1, "wall_cream")]
    wall("x", ZB, X0, X1, ci, CUT, [(X0, XA - h2, "wall_sage"), (XA + h2, X1, "wall_cream")], south, openings=[(SD[0], SD[1], 0, DOOR_H), (TD[0], TD[1], 0, DOOR_H), (XD_[0], XD_[1], 0, DOOR_H), (LO[0], LO[1], 0, DOOR_H)])
    wall("z", XA, ZB - 0.5, ZB - h2, ci, CUT, "wall_sage", "wall_cream", ends=("wall_sage", None))  # a nib: the south side of the opening between the living room and the hall
    wall("z", XC, ZB + h2, Z1, ci, CUT, "wall_blue", "tile_aqua")                                   # study | bathroom
    wall("z", XD, ZB + h2, Z1, ci, CUT, "tile_aqua", "wall_bare")                                   # bathroom | box room
    wall("z", XE, ZB + h2, Z1, ci, CUT, "wall_bare", "wall_cream")                                  # box room | lobby
    # ---- windows
    for i, (b0, b1, y0, y1) in enumerate(N_WIN): window("x", Z0 - wo / 2, b0, b1, y0, y1, wo, +1, bars=(2, 0) if i == 1 else (1, 0))
    for (b0, b1, y0, y1) in W_WIN: window("z", X0 - wo / 2, b0, b1, y0, y1, wo, +1)
    # ---- doors (all cut with their walls, except the front door)
    door("x", ZA, KD[0], KD[1], ci, CUT, hinge=0, swing=-1, open_deg=87)                             # kitchen: open, back against the wall
    door("x", ZA, BD[0], BD[1], ci, CUT, hinge=1, swing=-1, open_deg=64)                             # bedroom
    door("x", ZB, SD[0], SD[1], ci, CUT, hinge=1, swing=+1, open_deg=87)                             # study
    door("x", ZB, TD[0], TD[1], ci, CUT, hinge=1, swing=+1, open_deg=38)                             # bathroom, ajar
    door("x", ZB, XD_[0], XD_[1], ci, CUT, hinge=0, swing=+1, open_deg=84)                           # box room
    door("x", ZB, LO[0], LO[1], ci, CUT, leaf=None)                                                  # the lobby's opening is cased, with no door
    D = door("z", X1 + wo / 2, FD[0], FD[1], wo, RAISED, hinge=1, swing=-1, open_deg=74, leaf="door_green")
    # the front door's furniture: a letter plate through it, and its number on the stair's side
    for zz in (-1, 1): D.box("brass", (0.26, 0.06, 0.012), (D.lw / 2, 1.02, zz * (D.th / 2 + 0.004)), chamfer=0.004)
    D.box("brass", (0.09, 0.12, 0.008), (D.lw / 2, 1.55, D.th / 2 + 0.003), chamfer=0.003)
    label("front_door", X1 - 0.35, 0.0, (FD[0] + FD[1]) / 2)
    # the stair window in the east wall: what is left of it below the cut
    window("z", SX1 + wo / 2, -1.6, -0.1, 0.25, CUT - 0.001, wo, -1, bars=(2, 0), sill=False)


# ------------------------------------------------------------------------------------------------ what the page and the bake are told
def toward(azimuth, elevation):
    """A direction: azimuth in degrees round from west (-x) towards south (+z); elevation above the horizon."""
    a, e = np.radians(azimuth), np.radians(elevation)
    return [round(float(v), 4) for v in (-np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e))]


LIGHT = {
    "env": {"file": "sky.hdr", "intensity": 1.0},                                   # the evening sky, as light and as reflections
    # the key: the sun late in the day, low in the south-west. It comes through the west windows and over the cut walls, so the
    # west rooms lie in the shade of their own wall with pools of light on the floor, and the east rooms stand in the sun.
    "sun": {"toward": toward(35, 34), "kelvin": 3500, "intensity": 3.4, "angle": 1.6},
    "lamp": {"kelvin": 2550, "candela": 5.0, "range": 4.5},                           # a shaded lamp (each one scales this by its strength)
    "window": {"kelvin": 2600, "radiance": 2.4},                                      # a lit window across the street
    "fog": {"color": [0.42, 0.30, 0.24], "sun": [0.30, 0.17, 0.07]},
    "exposure": 1.0,
}

# How each named material is drawn (engine/render/surfaces.js reads this from set.json), and what colour it is on average, which is
# all the bake needs of it. tex: a texture set of this place (textures.py); lay: 'uv' | 'tri' | 'top'; tile: metres to a repeat.
MATERIALS = {
    "boards":        {"tex": "boards", "lay": "top", "tile": 2.0, "flat": [0.30, 0.19, 0.10], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.8},
    "boards_plain":  {"tex": "boards", "lay": "top", "tile": 2.0, "tint": [0.80, 0.82, 0.86], "flat": [0.24, 0.16, 0.09], "dirt": 0.9, "moss": 0, "wet": 0},
    "lino":          {"tex": "lino", "lay": "top", "tile": 1.2, "flat": [0.30, 0.27, 0.22], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.7},
    "hex":           {"tex": "hex", "lay": "top", "tile": 1.0, "flat": [0.48, 0.50, 0.48], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.55},
    "wall_sage":     {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.56, 0.66, 0.52], "flat": [0.36, 0.43, 0.33], "dirt": 0.45, "moss": 0, "wet": 0},
    "wall_cream":    {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.96, 0.88, 0.72], "flat": [0.62, 0.56, 0.45], "dirt": 0.45, "moss": 0, "wet": 0},
    "wall_blue":     {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.30, 0.44, 0.52], "flat": [0.19, 0.28, 0.33], "dirt": 0.45, "moss": 0, "wet": 0},
    "wall_bare":     {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.74, 0.72, 0.68], "flat": [0.47, 0.46, 0.43], "dirt": 0.8, "moss": 0, "wet": 0},
    "plaster_reveal": {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.98, 0.95, 0.88], "flat": [0.63, 0.61, 0.56], "dirt": 0.3, "moss": 0, "wet": 0},
    "paper_rose":    {"tex": "wallpaper", "lay": "tri", "tile": 0.6, "flat": [0.55, 0.40, 0.34], "dirt": 0.35, "moss": 0, "wet": 0},
    "tile_aqua":     {"tex": "ceramic", "lay": "tri", "tile": 1.0, "tint": [0.62, 0.86, 0.80], "flat": [0.42, 0.60, 0.55], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.5},
    "tile_white":    {"tex": "ceramic", "lay": "tri", "tile": 1.0, "flat": [0.72, 0.72, 0.68], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.5},
    "cut":           {"tex": None, "lay": "uv", "flat": [0.035, 0.033, 0.034], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.9},
    "brick":         {"tex": "brick", "lay": "tri", "tile": 1.8, "flat": [0.28, 0.13, 0.085], "dirt": 0.6, "moss": 0.5, "wet": 0},
    "stone":         {"tex": "plaster", "lay": "tri", "tile": 1.0, "tint": [0.72, 0.70, 0.66], "flat": [0.46, 0.45, 0.42], "dirt": 0.8, "moss": 0.6, "wet": 0},
    "trim":          {"tex": "paint", "lay": "uv", "tint": [0.93, 0.90, 0.82], "flat": [0.66, 0.63, 0.56], "dirt": 0.35, "moss": 0, "wet": 0, "rough": 0.75, "shade": 0.06},
    "door_paint":    {"tex": "paint", "lay": "uv", "tint": [0.82, 0.80, 0.70], "flat": [0.56, 0.54, 0.46], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.7, "shade": 0.06},
    "door_green":    {"tex": "paint", "lay": "uv", "tint": [0.10, 0.24, 0.20], "flat": [0.07, 0.16, 0.13], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.55, "shade": 0.06},
    "brass":         {"tex": "metal", "lay": "tri", "tile": 0.4, "tint": [1.0, 0.72, 0.32], "flat": [0.70, 0.50, 0.22], "dirt": 0.1, "moss": 0, "wet": 0, "metal": 1, "rough": 0.55},
    "glass":         {"tex": None, "lay": "uv", "flat": [0.02, 0.025, 0.03], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.06, "glass": 0.16, "two": False},
    # furniture woods, by their grain
    "oak":           {"tex": "woodfine", "lay": "uv", "tint": [1.0, 0.78, 0.50], "flat": [0.36, 0.22, 0.11], "dirt": 0.25, "moss": 0, "wet": 0, "rough": 0.62, "shade": 0.14},
    "walnut":        {"tex": "woodfine", "lay": "uv", "tint": [0.52, 0.33, 0.20], "flat": [0.16, 0.085, 0.045], "dirt": 0.25, "moss": 0, "wet": 0, "rough": 0.5, "shade": 0.14},
    "mahogany":      {"tex": "woodfine", "lay": "uv", "tint": [0.60, 0.25, 0.15], "flat": [0.19, 0.065, 0.035], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.42, "shade": 0.12},
    "pine":          {"tex": "woodfine", "lay": "uv", "tint": [1.25, 1.05, 0.72], "flat": [0.50, 0.36, 0.19], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.7, "shade": 0.14},
    # cloth
    "fab_mustard":   {"tex": "fabric", "lay": "uv", "tint": [0.86, 0.60, 0.16], "flat": [0.52, 0.34, 0.08], "dirt": 0.2, "moss": 0, "wet": 0, "shade": 0.16},
    "fab_teal":      {"tex": "fabric", "lay": "uv", "tint": [0.13, 0.40, 0.42], "flat": [0.07, 0.22, 0.23], "dirt": 0.2, "moss": 0, "wet": 0, "shade": 0.16},
    "fab_rust":      {"tex": "fabric", "lay": "uv", "tint": [0.66, 0.24, 0.13], "flat": [0.38, 0.12, 0.06], "dirt": 0.2, "moss": 0, "wet": 0, "shade": 0.16},
    "fab_cream":     {"tex": "fabric", "lay": "uv", "tint": [0.95, 0.90, 0.78], "flat": [0.60, 0.56, 0.47], "dirt": 0.2, "moss": 0, "wet": 0, "shade": 0.12},
    "fab_grey":      {"tex": "fabric", "lay": "uv", "tint": [0.45, 0.46, 0.48], "flat": [0.25, 0.26, 0.27], "dirt": 0.2, "moss": 0, "wet": 0, "shade": 0.14},
    "linen":         {"tex": "fabric", "lay": "uv", "tint": [1.05, 1.03, 0.98], "flat": [0.70, 0.69, 0.65], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.08},
    "curtain":       {"tex": "fabric", "lay": "uv", "tint": [1.0, 0.92, 0.76], "flat": [0.64, 0.58, 0.46], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.08},
    "sheet_white":   {"tex": "fabric", "lay": "uv", "tint": [1.08, 1.06, 1.02], "flat": [0.72, 0.71, 0.68], "dirt": 0.25, "moss": 0, "wet": 0, "shade": 0.06},
    "rug":           {"tex": "rug", "lay": "uv", "flat": [0.30, 0.10, 0.07], "dirt": 0.15, "moss": 0, "wet": 0, "shade": 0.0},
    "rug_edge":      {"tex": None, "lay": "uv", "flat": [0.10, 0.035, 0.03], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.95},
    "fringe":        {"tex": "fabric", "lay": "uv", "tint": [0.95, 0.88, 0.70], "flat": [0.60, 0.54, 0.42], "dirt": 0.4, "moss": 0, "wet": 0},
    "rug_roll":      {"tex": "fabric", "lay": "uv", "tint": [0.42, 0.16, 0.12], "flat": [0.24, 0.08, 0.06], "dirt": 0.3, "moss": 0, "wet": 0},
    # paint and enamel
    "enamel_cream":  {"tex": "paint", "lay": "uv", "tint": [0.92, 0.86, 0.70], "flat": [0.64, 0.58, 0.45], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.5, "shade": 0.04},
    "enamel_white":  {"tex": "paint", "lay": "uv", "tint": [1.0, 1.0, 0.98], "flat": [0.74, 0.74, 0.71], "dirt": 0.25, "moss": 0, "wet": 0, "rough": 0.32, "shade": 0.03},
    "paper_white":   {"tex": None, "lay": "uv", "flat": [0.72, 0.70, 0.64], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.9, "shade": 0.1},
    "art_a":         {"tex": None, "lay": "uv", "flat": [0.62, 0.52, 0.34], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.85},
    "art_b":         {"tex": None, "lay": "uv", "flat": [0.10, 0.25, 0.30], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.85},
    "art_c":         {"tex": None, "lay": "uv", "flat": [0.48, 0.13, 0.08], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.85},
    "terracotta":    {"tex": None, "lay": "uv", "flat": [0.42, 0.17, 0.09], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.85, "shade": 0.2},
    "soil":          {"tex": None, "lay": "uv", "flat": [0.035, 0.026, 0.02], "dirt": 0, "moss": 0, "wet": 0, "rough": 1.0},
    "stem":          {"tex": None, "lay": "uv", "flat": [0.10, 0.12, 0.04], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.8},
    "dial":          {"tex": None, "lay": "uv", "flat": [0.74, 0.70, 0.58], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.5},
    "iron_black":    {"tex": "metal", "lay": "tri", "tile": 0.4, "tint": [0.10, 0.10, 0.11], "flat": [0.03, 0.03, 0.033], "dirt": 0.2, "moss": 0, "wet": 0, "metal": 0.6, "rough": 0.7},
    "steel":         {"tex": "metal", "lay": "tri", "tile": 0.4, "tint": [0.84, 0.86, 0.88], "flat": [0.58, 0.60, 0.62], "dirt": 0.15, "moss": 0, "wet": 0, "metal": 1, "rough": 0.42},
    "dial_glow":     {"tex": None, "lay": "uv", "flat": [0.75, 0.55, 0.25], "dirt": 0, "moss": 0, "wet": 0, "glow": 0.5},
    "shade_lit":     {"tex": "fabric", "lay": "uv", "tint": [1.0, 0.86, 0.62], "flat": [0.75, 0.62, 0.42], "dirt": 0, "moss": 0, "wet": 0, "glow": 0.9, "two": True},
    "shade":         {"tex": "fabric", "lay": "uv", "tint": [0.92, 0.84, 0.66], "flat": [0.60, 0.54, 0.42], "dirt": 0.1, "moss": 0, "wet": 0, "two": True},
    "ceramic_blue":  {"tex": None, "lay": "uv", "flat": [0.07, 0.17, 0.33], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.22},
    "ceramic_white": {"tex": None, "lay": "uv", "flat": [0.72, 0.71, 0.66], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.25},
    "glass_green":   {"tex": None, "lay": "uv", "flat": [0.02, 0.07, 0.035], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.12},
    "glass_jar":     {"tex": None, "lay": "uv", "flat": [0.30, 0.22, 0.10], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.15},
    "tin_red":       {"tex": "paint", "lay": "uv", "tint": [0.62, 0.10, 0.07], "flat": [0.42, 0.07, 0.05], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.45},
    "tin_grey":      {"tex": "metal", "lay": "tri", "tile": 0.4, "tint": [0.62, 0.64, 0.66], "flat": [0.40, 0.42, 0.43], "dirt": 0.4, "moss": 0, "wet": 0, "metal": 0.8, "rough": 0.5},
    "card":          {"tex": "card", "lay": "uv", "flat": [0.42, 0.29, 0.16], "dirt": 0.35, "moss": 0, "wet": 0, "shade": 0.14},
    "card_in":       {"tex": None, "lay": "uv", "flat": [0.13, 0.09, 0.05], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.95},
    "tape":          {"tex": None, "lay": "uv", "flat": [0.30, 0.19, 0.09], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.3},
    "cab_blue":      {"tex": "paint", "lay": "uv", "tint": [0.22, 0.34, 0.42], "flat": [0.15, 0.23, 0.29], "dirt": 0.35, "moss": 0, "wet": 0, "rough": 0.6, "shade": 0.08},
    "plinth":        {"tex": None, "lay": "uv", "flat": [0.03, 0.03, 0.032], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.8},
    "worktop":       {"tex": "woodfine", "lay": "uv", "tint": [1.1, 0.88, 0.60], "flat": [0.42, 0.28, 0.15], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.5, "shade": 0.1},
    "glass_dark":    {"tex": None, "lay": "uv", "flat": [0.012, 0.012, 0.014], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.08},
    "towel_check":   {"tex": "fabric", "lay": "uv", "tint": [0.85, 0.30, 0.22], "flat": [0.50, 0.17, 0.12], "dirt": 0.1, "moss": 0, "wet": 0, "two": True},
    "fruit_a":       {"tex": None, "lay": "uv", "flat": [0.80, 0.30, 0.03], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.5},
    "fruit_b":       {"tex": None, "lay": "uv", "flat": [0.45, 0.06, 0.03], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.35},
    "bread":         {"tex": None, "lay": "uv", "flat": [0.45, 0.25, 0.09], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.9},
    "newsprint":     {"tex": None, "lay": "uv", "flat": [0.55, 0.53, 0.47], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.95},
    "bristle":       {"tex": None, "lay": "uv", "flat": [0.40, 0.30, 0.13], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 1.0},
    "blanket_red":   {"tex": "fabric", "lay": "uv", "tint": [0.62, 0.12, 0.10], "flat": [0.36, 0.06, 0.05], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.1},
    "coat_navy":     {"tex": "fabric", "lay": "uv", "tint": [0.10, 0.13, 0.22], "flat": [0.05, 0.07, 0.12], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.2},
    "coat_tan":      {"tex": "fabric", "lay": "uv", "tint": [0.66, 0.50, 0.32], "flat": [0.38, 0.28, 0.17], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.2},
    "curtain_rose":  {"tex": "fabric", "lay": "uv", "tint": [0.86, 0.60, 0.55], "flat": [0.52, 0.34, 0.30], "dirt": 0.1, "moss": 0, "wet": 0, "shade": 0.08},
    "rug_small":     {"tex": "rug", "lay": "uv", "tint": [0.75, 0.95, 1.25], "flat": [0.20, 0.10, 0.10], "dirt": 0.15, "moss": 0, "wet": 0, "shade": 0.0},
    "case_brown":    {"tex": "card", "lay": "uv", "tint": [0.62, 0.38, 0.24], "flat": [0.25, 0.11, 0.05], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.6, "shade": 0.12},
    "strap":         {"tex": None, "lay": "uv", "flat": [0.09, 0.05, 0.03], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.6},
    "mirror":        {"tex": None, "lay": "uv", "flat": [0.82, 0.84, 0.86], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.04, "metal": 1, "mirror": True},
    "lamp_green":    {"tex": "paint", "lay": "uv", "tint": [0.08, 0.26, 0.18], "flat": [0.055, 0.18, 0.12], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.35},
    "globe":         {"tex": None, "lay": "uv", "flat": [0.10, 0.27, 0.36], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.4},
    "steel_grey":    {"tex": "paint", "lay": "uv", "tint": [0.42, 0.45, 0.44], "flat": [0.29, 0.31, 0.30], "dirt": 0.35, "moss": 0, "wet": 0, "rough": 0.5, "shade": 0.05},
    "file_a":        {"tex": None, "lay": "uv", "flat": [0.09, 0.14, 0.11], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.8, "shade": 0.4},
    "file_b":        {"tex": None, "lay": "uv", "flat": [0.30, 0.09, 0.06], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.8, "shade": 0.4},
    "cork":          {"tex": None, "lay": "uv", "flat": [0.42, 0.27, 0.14], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.95},
    "wicker":        {"tex": "fabric", "lay": "uv", "tint": [0.80, 0.60, 0.34], "flat": [0.46, 0.33, 0.17], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.8},
    "bath_panel":    {"tex": "paint", "lay": "uv", "tint": [0.88, 0.92, 0.88], "flat": [0.62, 0.66, 0.62], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.6, "shade": 0.04},
    "wc_seat":       {"tex": "woodfine", "lay": "uv", "tint": [0.50, 0.30, 0.18], "flat": [0.15, 0.08, 0.04], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.4},
    "soap":          {"tex": None, "lay": "uv", "flat": [0.75, 0.66, 0.40], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.5},
    "towel_white":   {"tex": "fabric", "lay": "uv", "tint": [1.05, 1.04, 1.0], "flat": [0.70, 0.69, 0.66], "dirt": 0.05, "moss": 0, "wet": 0, "two": True},
    "towel_blue":    {"tex": "fabric", "lay": "uv", "tint": [0.30, 0.48, 0.62], "flat": [0.17, 0.28, 0.37], "dirt": 0.05, "moss": 0, "wet": 0, "two": True},
    "tin_cream":     {"tex": "paint", "lay": "uv", "tint": [0.90, 0.84, 0.66], "flat": [0.62, 0.57, 0.43], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.45},
    "mop":           {"tex": "fabric", "lay": "uv", "tint": [0.70, 0.68, 0.60], "flat": [0.42, 0.40, 0.34], "dirt": 0.6, "moss": 0, "wet": 0},
    "scarf":         {"tex": "fabric", "lay": "uv", "tint": [0.70, 0.16, 0.10], "flat": [0.42, 0.08, 0.05], "dirt": 0, "moss": 0, "wet": 0},
    "umbrella_black": {"tex": "fabric", "lay": "uv", "tint": [0.06, 0.06, 0.07], "flat": [0.03, 0.03, 0.035], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.6},
    "umbrella_red":  {"tex": "fabric", "lay": "uv", "tint": [0.55, 0.08, 0.08], "flat": [0.32, 0.04, 0.04], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.6},
    "shoe_brown":    {"tex": None, "lay": "uv", "flat": [0.16, 0.07, 0.03], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.45},
    "shoe_black":    {"tex": None, "lay": "uv", "flat": [0.022, 0.02, 0.02], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.4},
    "shoe_tan":      {"tex": None, "lay": "uv", "flat": [0.42, 0.28, 0.14], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.6},
    "plastic_black": {"tex": None, "lay": "uv", "flat": [0.018, 0.018, 0.02], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.3},
    "coir":          {"tex": "fabric", "lay": "uv", "tint": [0.55, 0.38, 0.18], "flat": [0.30, 0.20, 0.09], "dirt": 0.8, "moss": 0, "wet": 0, "rough": 1.0},
    "truck_red":     {"tex": "paint", "lay": "uv", "tint": [0.60, 0.11, 0.07], "flat": [0.40, 0.07, 0.045], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.5},
    "rubber":        {"tex": None, "lay": "uv", "flat": [0.02, 0.02, 0.02], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.85},
    "bike_green":    {"tex": "paint", "lay": "uv", "tint": [0.12, 0.34, 0.22], "flat": [0.08, 0.23, 0.15], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.35},
    "runner":        {"tex": "fabric", "lay": "uv", "tint": [0.50, 0.13, 0.10], "flat": [0.29, 0.07, 0.05], "dirt": 0.3, "moss": 0, "wet": 0},
    "brick_far":     {"tex": "brick", "lay": "tri", "tile": 1.8, "tint": [0.85, 0.80, 0.78], "flat": [0.24, 0.105, 0.066], "dirt": 0.6, "moss": 0.5, "wet": 0},
    "slate":         {"tex": "slate", "lay": "tri", "tile": 1.2, "flat": [0.085, 0.09, 0.10], "dirt": 0.4, "moss": 0.9, "wet": 0, "rough": 0.7},
    "roof_felt":     {"tex": None, "lay": "uv", "flat": [0.05, 0.05, 0.052], "dirt": 0.6, "moss": 0.5, "wet": 0, "rough": 0.95},
    "lead":          {"tex": None, "lay": "uv", "flat": [0.20, 0.21, 0.22], "dirt": 0.3, "moss": 0.3, "wet": 0, "rough": 0.6},
    "trim_far":      {"tex": None, "lay": "uv", "flat": [0.60, 0.58, 0.52], "dirt": 0.4, "moss": 0, "wet": 0, "rough": 0.8},
    "iron_far":      {"tex": None, "lay": "uv", "flat": [0.03, 0.032, 0.034], "dirt": 0.3, "moss": 0, "wet": 0, "rough": 0.7},
    "tank":          {"tex": None, "lay": "uv", "flat": [0.16, 0.20, 0.19], "dirt": 0.5, "moss": 0.4, "wet": 0, "rough": 0.7},
    "street":        {"tex": None, "lay": "uv", "flat": [0.04, 0.04, 0.042], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.9},
    "window_dark":   {"tex": None, "lay": "uv", "flat": [0.012, 0.015, 0.02], "dirt": 0, "moss": 0, "wet": 0, "rough": 0.1},
    "window_lit":    {"tex": None, "lay": "uv", "flat": [0.80, 0.60, 0.35], "dirt": 0, "moss": 0, "wet": 0, "glow": 0.7},
    "wall_stair":    {"tex": "plaster", "lay": "tri", "tile": 2.0, "tint": [0.78, 0.70, 0.50], "flat": [0.50, 0.44, 0.30], "dirt": 0.9, "moss": 0, "wet": 0},
    "landing":       {"tex": "lino", "lay": "top", "tile": 1.2, "tint": [0.85, 0.62, 0.50], "flat": [0.26, 0.17, 0.12], "dirt": 0.8, "moss": 0, "wet": 0, "rough": 0.75},
    "stair_soffit":  {"tex": None, "lay": "uv", "flat": [0.30, 0.28, 0.22], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.9},
    "stair_riser":   {"tex": None, "lay": "uv", "flat": [0.20, 0.15, 0.10], "dirt": 0.6, "moss": 0, "wet": 0, "rough": 0.8},
    "stair_string":  {"tex": "paint", "lay": "uv", "tint": [0.30, 0.22, 0.15], "flat": [0.20, 0.14, 0.09], "dirt": 0.5, "moss": 0, "wet": 0, "rough": 0.6},
    "baluster":      {"tex": None, "lay": "uv", "flat": [0.035, 0.03, 0.03], "dirt": 0.2, "moss": 0, "wet": 0, "rough": 0.5},
    "book_a":        {"tex": None, "lay": "uv", "flat": [0.36, 0.07, 0.05], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.7, "shade": 0.5},
    "book_b":        {"tex": None, "lay": "uv", "flat": [0.07, 0.17, 0.12], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.7, "shade": 0.5},
    "book_c":        {"tex": None, "lay": "uv", "flat": [0.08, 0.12, 0.26], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.7, "shade": 0.5},
    "book_d":        {"tex": None, "lay": "uv", "flat": [0.50, 0.38, 0.20], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.75, "shade": 0.5},
    "book_e":        {"tex": None, "lay": "uv", "flat": [0.06, 0.055, 0.05], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.6, "shade": 0.5},
    "book_f":        {"tex": None, "lay": "uv", "flat": [0.55, 0.50, 0.40], "dirt": 0.1, "moss": 0, "wet": 0, "rough": 0.8, "shade": 0.5},
}
# The table above is the palette the place is built with. What is drawn is fewer: one material to each texture set, with each
# vertex carrying its own tint and roughness (and, for the bake, its average colour), so that a hundred colours of book, cloth
# and paint cost the page sixteen materials and not a hundred. Only what shines by itself, glass and looking-glass stay apart.
FAMILIES = {
    "solid":     {"tex": None, "lay": "uv", "flat": [0.3, 0.3, 0.3]},
    "cloth":     {"tex": "fabric", "lay": "uv", "flat": [0.5, 0.5, 0.48]},
    "cloth2":    {"tex": "fabric", "lay": "uv", "flat": [0.5, 0.5, 0.48], "two": True},
    "wood":      {"tex": "woodfine", "lay": "uv", "flat": [0.3, 0.2, 0.12]},
    "paint":     {"tex": "paint", "lay": "uv", "flat": [0.6, 0.6, 0.56]},
    "plaster":   {"tex": "plaster", "lay": "tri", "tile": 2.0, "flat": [0.6, 0.58, 0.52]},
    "metal":     {"tex": "metal", "lay": "tri", "tile": 0.4, "flat": [0.5, 0.5, 0.5], "metal": 1},
    "boards":    {"tex": "boards", "lay": "top", "tile": 2.0, "flat": [0.30, 0.19, 0.10]},
    "lino":      {"tex": "lino", "lay": "top", "tile": 1.2, "flat": [0.30, 0.27, 0.22]},
    "hex":       {"tex": "hex", "lay": "top", "tile": 1.0, "flat": [0.48, 0.50, 0.48]},
    "ceramic":   {"tex": "ceramic", "lay": "tri", "tile": 1.0, "flat": [0.7, 0.7, 0.66]},
    "brick":     {"tex": "brick", "lay": "tri", "tile": 1.8, "flat": [0.28, 0.13, 0.085]},
    "slate":     {"tex": "slate", "lay": "tri", "tile": 1.2, "flat": [0.085, 0.09, 0.10]},
    "wallpaper": {"tex": "wallpaper", "lay": "tri", "tile": 0.6, "flat": [0.55, 0.40, 0.34]},
    "rug":       {"tex": "rug", "lay": "uv", "flat": [0.30, 0.10, 0.07]},
    "card":      {"tex": "card", "lay": "uv", "flat": [0.42, 0.29, 0.16]},
}
for _f in FAMILIES.values(): _f.update({"tinted": True, "dirt": 1, "moss": 1, "wet": 0, "shade": 0.18})
BY_TEX = {"fabric": "cloth", "woodfine": "wood", "paint": "paint", "plaster": "plaster", "metal": "metal", "boards": "boards", "lino": "lino", "hex": "hex", "ceramic": "ceramic", "brick": "brick", "slate": "slate", "wallpaper": "wallpaper", "rug": "rug", "card": "card"}


def family(name):
    m = MATERIALS[name]
    if m.get("glass") or m.get("mirror") or m.get("glow"): return None
    if m.get("tex") is None: return "solid"
    f = BY_TEX[m["tex"]]; return "cloth2" if f == "cloth" and m.get("two") else f


def merged(A):
    """The pieces as they are drawn: per material that is really drawn, the arrays, with a tint (RGB at half strength, so that a
    tint can brighten; A the roughness) and the average colour of each vertex."""
    out = {}
    for name, m in A.items():
        info = MATERIALS[name]; fam = family(name); n = len(m["position"]); C = m["color"].copy()
        tint = np.ones((n, 4)); tint[:, :3] = 0.5; albedo = np.tile(np.array(info["flat"], np.float64), (n, 1))
        if fam:
            C[:, 0] *= info.get("dirt", 0.5); C[:, 1] *= info.get("moss", 0.5); C[:, 2] = np.clip(0.5 + (C[:, 2] - 0.5) * info.get("shade", 0.18) / 0.18, 0, 1)
            t = np.array(info.get("tint", [1, 1, 1]) if info.get("tex") else info["flat"], np.float64)
            tint[:, :3] = np.clip(t / 2, 0, 1); tint[:, 3] = np.clip(info.get("rough", 1.0) * (1.0 if info.get("tex") else 0.85), 0.03, 1)
            assert FAMILIES[fam]["lay"] == info["lay"], (name, fam)
        o = out.setdefault(fam or name, {k: [] for k in ("position", "normal", "uv", "color", "tint", "albedo", "piece", "index")} | {"n": 0})
        for k, v in (("position", m["position"]), ("normal", m["normal"]), ("uv", m["uv"]), ("color", C), ("tint", tint), ("albedo", albedo), ("piece", m["piece"])): o[k].append(v)
        o["index"].append(m["index"].reshape(-1, 3) + o["n"]); o["n"] += n
    return {k: {a: np.concatenate(v[a]) for a in v if a != "n"} for k, v in out.items()}


SEE_THROUGH = ["glass", "shade_lit"]          # lets light through in the bake, and throws no shadow in the page


def paint(A):
    """The masks, from where each vertex is and which way it faces: R dust and grime, G moss (only out of doors), A wetness (none).
    (B is each piece's own shade.)"""
    def waves(x, z, seed, n=4, scale=1.0):
        r = np.random.default_rng(seed); out = 0
        for k in range(n):
            a = r.uniform(0, TAU); f = scale * (0.6 + 0.9 * k) * r.uniform(0.8, 1.2); out = out + np.sin((x * np.cos(a) + z * np.sin(a)) * f + r.uniform(0, TAU)) / (k + 1)
        return out / 2.0
    for mat, m in A.items():
        P, N, C = m["position"], m["normal"], m["color"]; y = P[:, 1]
        low = waves(P[:, 0] * 0.9 + y, P[:, 2] * 0.9, 21, 3) * 0.5 + 0.5; fine = waves(P[:, 0] * 5, P[:, 2] * 5 + y * 5, 22, 3) * 0.5 + 0.5
        inside = (P[:, 0] > X0 - 0.05) & (P[:, 0] < X1 + 0.05) & (P[:, 2] > Z0 - 0.05) & (P[:, 2] < Z1 + 0.05) & (y > -0.05)
        dirt = np.clip(1 - y / 0.5, 0, 1) ** 2 * (0.35 + 0.4 * fine) + 0.10 * low
        if mat in ("boards", "boards_plain", "lino", "hex"):          # floors: dust gathers along the walls and in corners
            d = np.full(len(P), 9.0)
            for (x0, x1, z0, z1) in ROOMS.values():
                within = (P[:, 0] >= x0 - 1e-6) & (P[:, 0] <= x1 + 1e-6) & (P[:, 2] >= z0 - 1e-6) & (P[:, 2] <= z1 + 1e-6)
                edge = np.minimum(np.minimum(P[:, 0] - x0, x1 - P[:, 0]), np.minimum(P[:, 2] - z0, z1 - P[:, 2])); d = np.where(within, np.minimum(d, edge), d)
            dirt = np.clip(1 - d / 0.55, 0, 1) ** 1.6 * 0.55 + 0.22 * low + 0.1 * fine
        moss = np.where(inside, 0.0, np.clip(N[:, 1], 0, 1) ** 0.7 * np.clip(low * 1.5 - 0.5, 0, 1))
        if not inside.all(): dirt = np.where(inside, dirt, 0.25 + 0.35 * fine)
        C[:, 0] = np.clip(dirt, 0, 1); C[:, 1] = np.clip(moss, 0, 1); C[:, 3] = 0.0


def build():
    build_shell()
    F.living_room(ROOMS["living"], [N_WIN[0]], W_WIN[:2])
    F.kitchen(ROOMS["kitchen"], N_WIN[1])
    F.bedroom(ROOMS["bedroom"], N_WIN[2])
    F.study(ROOMS["study"], W_WIN[2]); F.bathroom(ROOMS["bath"]); F.box_room(ROOMS["box"]); F.lobby(ROOMS["lobby"], FD); F.hall(ROOMS["hall"])
    st = O.stair_hall(SX0, SX1, Z0, Z1, CUT); label("stair_head", *st["head"])
    O.town(X0, SX1, Z0, Z1, OUT)


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "build"; os.makedirs(out, exist_ok=True)
    build(); A = S.arrays(); paint(A)
    missing = sorted(set(A) - set(MATERIALS))
    if missing: sys.exit("no entry in MATERIALS for: " + ", ".join(missing))
    M = merged(A); drawn = {k: (FAMILIES[k] if k in FAMILIES else MATERIALS[k]) for k in M}; cx = round((X0 + SX1) / 2, 2)
    np.savez_compressed(os.path.join(out, "flat.npz"), **{f"{mat}/{k}": v for mat, m in M.items() for k, v in m.items()})
    side = {"name": "flat", "colliders": COLLIDE, "lamps": LAMPS, "leaves": LEAVES, "light": LIGHT, "materials": drawn, "see_through": SEE_THROUGH, "labels": LABELS,
            "rooms": {k: [round(v, 3) for v in r] for k, r in ROOMS.items()},
            "hero": {"pos": [4.2, 0.0, 2.5], "yaw": -90},
            "near": {"min": [X0 - 0.8, -1.0, Z0 - 0.8], "max": [SX1 + 0.8, FULL + 0.5, Z1 + 0.8]},          # outside this, things are far off: they are given little room in the baked light
            "center": [round((X0 + SX1) / 2, 2), 0.0, 0.0], "reach": 9.5,
            "probes": {"x": [round(float(v), 3) for v in np.arange(X0 + 0.5, SX1 - 0.2, 1.3)], "y": [0.35, 1.3], "s": [Z0 + 0.5, Z1 - 0.5, 1.0]},
            # where it is looked at from, for pictures: from the south-east and above, as the game's camera stands
            "shots": {"1": {"eye": [cx + 21.5, 26.5, 21.5], "target": [cx, 0.4, 0.0], "fov": 22}, "2": {"eye": [-3.2 + 9.2, 12.0, -1.3 + 9.2], "target": [-3.2, 0.7, -1.3], "fov": 22},
                      "3": {"eye": [1.9 + 9.2, 12.0, -2.0 + 9.2], "target": [1.9, 0.7, -2.0], "fov": 22}, "4": {"eye": [4.6 + 8.5, 11.2, 2.0 + 8.5], "target": [4.6, 0.5, 2.0], "fov": 22}},
            "bounds": {"min": [X0 - 0.4, -0.5, Z0 - 0.4], "max": [SX1 + 0.4, FULL + 0.1, Z1 + 0.4]}}
    json.dump(side, open(os.path.join(out, "side.json"), "w"), indent=1)
    tris = {mat: len(m["index"]) for mat, m in M.items()}
    print(f"{sum(tris.values())} triangles, {sum(len(m['position']) for m in M.values())} vertices in {len(M)} materials drawn (from a palette of {len(A)}); {len(COLLIDE)} colliders, {len(LAMPS)} lamps, {len(LEAVES)} plants")
    try: print("  " + ", ".join(f"{k} {v}" for k, v in sorted(tris.items(), key=lambda kv: -kv[1])))
    except BrokenPipeError: pass
