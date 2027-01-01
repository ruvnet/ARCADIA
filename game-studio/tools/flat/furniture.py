"""The flat's furniture and the things left lying about, each built in a frame of its own (kit.At) from chamfered boxes, lathes and
sheets. Original designs, kept plain: what makes them read is proportion, bevels that catch the light, and how many there are.

Frames. A piece that stands against a wall has its origin at the middle of its back, on the floor, and its front towards +z.
A piece that stands free has its origin at its middle. `yaw` turns +z towards: 0 south, 90 east, 180 north, -90 west.
"""
import numpy as np
from kit import *
from kit import S, COLLIDE, LAMPS, LEAVES, LABELS, rng

BOOKS = ["book_a", "book_b", "book_c", "book_d", "book_e", "book_f"]
PI = np.pi


# ------------------------------------------------------------------------------------------------ small things
def lamp_light(A, at, strength=1.0, radius=0.1, reach=4.5, group="room"):
    c = A.p(at); LAMPS.append({"pos": [round(float(v), 3) for v in c], "kelvin": 2550, "range": reach, "strength": strength, "radius": radius, "group": group})


def vase(A, at, k=1.0, mat="ceramic_blue"):
    A.lathe(mat, [(0.035 * k, 0), (0.06 * k, 0.05 * k), (0.07 * k, 0.12 * k), (0.045 * k, 0.2 * k), (0.03 * k, 0.24 * k), (0.038 * k, 0.27 * k)], at, n=12, caps=(True, False))


def bowl(A, at, r=0.12, h=0.07, mat="ceramic_white"):
    A.lathe(mat, [(r * 0.4, 0), (r * 0.8, h * 0.45), (r, h), (r * 0.94, h), (r * 0.72, h * 0.5), (r * 0.3, h * 0.18), (0, h * 0.15)], at, n=14)


def plate(A, at, r=0.12, mat="ceramic_white"):
    A.lathe(mat, [(r * 0.5, 0), (r * 0.62, 0.006), (r, 0.018), (r, 0.022), (r * 0.6, 0.012), (0, 0.011)], at, n=16)


def mug(A, at, mat="ceramic_white", k=1.0):
    A.lathe(mat, [(0.034 * k, 0), (0.04 * k, 0.09 * k), (0.035 * k, 0.09 * k), (0.03 * k, 0.012 * k), (0, 0.01 * k)], at, n=10)
    A.box(mat, (0.012 * k, 0.05 * k, 0.03 * k), (at[0] + 0.052 * k, at[1] + 0.05 * k, at[2]), chamfer=0.005)


def bottle(A, at, k=1.0, mat="glass_green"):
    A.lathe(mat, [(0.036 * k, 0), (0.038 * k, 0.02 * k), (0.038 * k, 0.17 * k), (0.014 * k, 0.23 * k), (0.013 * k, 0.29 * k), (0.016 * k, 0.295 * k), (0.016 * k, 0.305 * k), (0, 0.305 * k)], at, n=10)


def jar(A, at, k=1.0, mat="glass_jar", lid="tin_red"):
    A.lathe(mat, [(0.045 * k, 0), (0.05 * k, 0.015 * k), (0.05 * k, 0.11 * k), (0.042 * k, 0.125 * k)], at, n=12, caps=(True, False))
    A.lathe(lid, [(0.046 * k, 0.122 * k), (0.046 * k, 0.142 * k)], at, n=12)


def tin(A, at, r=0.085, h=0.19, mat="tin_grey", lid="tin_grey"):
    A.lathe(mat, [(r, 0), (r, h)], at, n=14); A.lathe(lid, [(r + 0.004, h - 0.008), (r + 0.004, h + 0.006)], at, n=14)


def ornament(A, x, y, z, hmax):
    r = A.rng; k = r.integers(3)
    if k == 0: vase(A, (x, y, z), min(0.8, hmax / 0.3), "ceramic_blue" if r.random() < 0.5 else "ceramic_white")
    elif k == 1: A.box("brass", (0.07, min(0.11, hmax - 0.02), 0.05), (x, y + min(0.11, hmax - 0.02) / 2, z), chamfer=0.008)
    else: bowl(A, (x, y, z), 0.07, 0.05)


def row_of_books(A, x0, x1, y, gap, d, fill=0.85):
    """Books along a shelf from x0 to x1, standing on y, under a shelf `gap` above; d is how deep the shelf is."""
    r = A.rng; x = x0 + r.uniform(0, 0.02)
    while x < x1 - 0.03:
        if r.random() > fill:                                           # a gap, or something that is not a book
            g = r.uniform(0.07, 0.2)
            if r.random() < 0.4 and g > 0.12 and x + g < x1 and gap > 0.16: ornament(A, x + g / 2, y, d * 0.55, gap)
            x += g; continue
        if r.random() < 0.07 and x + 0.27 < x1:                         # a few lying flat, one on another
            yy = y
            for k in range(int(r.integers(2, 5))):
                th = r.uniform(0.02, 0.042)
                if yy + th > y + gap - 0.012: break
                A.box(BOOKS[int(r.integers(len(BOOKS)))], (r.uniform(0.2, 0.25), th, r.uniform(0.14, 0.18)), (x + 0.13, yy + th / 2, d - 0.12), r=rot_y(r.uniform(-0.1, 0.1)), chamfer=0.003, shade=float(r.random())); yy += th
            x += 0.27; continue
        th = r.uniform(0.018, 0.048); hh = min(gap - 0.014, r.uniform(0.17, 0.27)); dd = r.uniform(0.12, 0.19)
        if x + th > x1: break
        A.box(BOOKS[int(r.integers(len(BOOKS)))], (th, hh, dd), (x + th / 2, y + hh / 2, d - 0.028 - dd / 2), chamfer=0.003, shade=float(r.random()))
        x += th + r.uniform(0.0, 0.003)


def stack_of_books(A, at, n=4, yaw=0.0):
    r = A.rng; y = at[1]
    for k in range(n):
        th = r.uniform(0.02, 0.045); A.box(BOOKS[int(r.integers(len(BOOKS)))], (r.uniform(0.15, 0.19), th, r.uniform(0.21, 0.26)), (at[0], y + th / 2, at[2]), r=rot_y(np.radians(yaw) + r.uniform(-0.25, 0.25)), chamfer=0.003, shade=float(r.random())); y += th
    return y


def papers(A, at, n=5, spread=0.12, mat="paper_white"):
    r = A.rng
    for k in range(n): A.box(mat, (0.21, 0.0012, 0.297), (at[0] + r.uniform(-spread, spread), at[1] + 0.0008 + k * 0.0013, at[2] + r.uniform(-spread, spread)), r=rot_y(r.uniform(-0.6, 0.6)), chamfer=0.0004, shade=float(r.uniform(0.3, 0.7)))


def flap(B, w, d, h, side, a, t=0.004):
    """One flap of an open carton w by d by h: side 'x+', 'x-', 'z+', 'z-'; a: how far it has been turned back from shut (radians)."""
    if side[0] == "z":
        sz = 1 if side[1] == "+" else -1; fd = d / 2; c = (0, h + fd / 2 * np.sin(a), sz * (d / 2 - fd / 2 * np.cos(a)))
        B.box("card", (w - 0.008, t, fd), c, r=rot_x(sz * a), chamfer=0.0015, grain=0)
    else:
        sx = 1 if side[1] == "+" else -1; fw = w / 2; c = (sx * (w / 2 - fw / 2 * np.cos(a)), h + fw / 2 * np.sin(a), 0)
        B.box("card", (fw, t, d - 0.008), c, r=rot_z(-sx * a), chamfer=0.0015, grain=2)


def carton(A, x, z, size=(0.5, 0.38, 0.38), y=0.0, yaw=0.0, opened=False, solid=False, fill=None):
    """A cardboard box. Shut, it is taped; opened, its flaps stand out and something shows inside. Returns the height of its top."""
    B = A.at(x, z, yaw, y); w, h, d = size; r = B.rng
    B.box("card", (w, h, d), (0, h / 2, 0), chamfer=0.004, grain=0, shade=float(r.uniform(0.3, 0.7)))
    if opened:
        for side in ("z+", "z-", "x+", "x-"): flap(B, w, d, h, side, r.uniform(1.75, 2.6))
        B.box("card_in", (w - 0.012, 0.004, d - 0.012), (0, h - 0.05, 0), chamfer=0.001)       # the dark inside, a little down
        kind = fill or ("books", "paper", "cloth")[int(r.integers(3))]
        if kind == "books":
            for k in range(3): B.box(BOOKS[int(r.integers(len(BOOKS)))], (w * 0.26, 0.2, d * 0.6), (-w * 0.27 + k * w * 0.27, h - 0.1 + r.uniform(0, 0.04), r.uniform(-0.03, 0.03)), r=rot_z(r.uniform(-0.12, 0.12)), chamfer=0.004, shade=float(r.random()))
        elif kind == "paper":
            for k in range(4): B.rock("paper_white", (w * 0.42, 0.14, d * 0.42), (r.uniform(-1, 1) * w * 0.2, h - 0.03 + r.uniform(0, 0.03), r.uniform(-1, 1) * d * 0.2), level=1, rough=0.5)
        else:
            B.box("fab_cream", (w * 0.8, 0.07, d * 0.8), (0, h - 0.035, 0), chamfer=0.025); B.box("fab_teal", (w * 0.5, 0.05, d * 0.7), (r.uniform(-0.05, 0.05), h + 0.015, 0), r=rot_y(r.uniform(-0.3, 0.3)), chamfer=0.02)
    else:
        B.box("tape", (w + 0.003, 0.0016, 0.048), (0, h + 0.0002, 0), chamfer=0.0004)
        for sx in (-1, 1): B.box("tape", (0.0016, h * 0.3, 0.048), (sx * (w / 2 + 0.0002), h * 0.85, 0), chamfer=0.0004)
    if solid: B.solid(-w / 2, w / 2, 0, h, -d / 2, d / 2)
    return y + h


def cartons(A, x, z, sizes, yaw=0.0, top_open=False, solid=True, jitter=10.0):
    """A stack of them, each turned a little on the one below."""
    r = A.rng; y = 0.0; wmax = max(s[0] for s in sizes); dmax = max(s[2] for s in sizes)
    for i, s in enumerate(sizes): y = carton(A, x + (r.uniform(-0.02, 0.02) if i else 0), z + (r.uniform(-0.02, 0.02) if i else 0), s, y, yaw + (r.uniform(-jitter, jitter) if i else 0), opened=top_open and i == len(sizes) - 1)
    if solid: A.at(x, z, yaw).solid(-wmax / 2, wmax / 2, 0, y, -dmax / 2, dmax / 2)
    return y


# ------------------------------------------------------------------------------------------------ furniture
def legs4(A, mat, w, d, h, t=0.045, inset=0.03, y0=0.0):
    for sx in (-1, 1):
        for sz in (-1, 1): A.box(mat, (t, h, t), (sx * (w / 2 - inset - t / 2), y0 + h / 2, sz * (d / 2 - inset - t / 2)), chamfer=0.005, grain=1)


def table(A, w, d, h=0.74, top="oak", leg=None, t=0.032, leg_t=0.05, apron=0.08, solid=True, shelf=None):
    """Stands free: w along x, d along z."""
    leg = leg or top
    A.box(top, (w, t, d), (0, h - t / 2, 0), chamfer=0.007, grain=0)
    legs4(A, leg, w, d, h - t, t=leg_t, inset=0.04)
    for sz in (-1, 1): A.box(leg, (w - 0.08 - 2 * leg_t, apron, 0.02), (0, h - t - apron / 2, sz * (d / 2 - 0.04 - leg_t / 2)), chamfer=0.003, grain=0)
    for sx in (-1, 1): A.box(leg, (0.02, apron, d - 0.08 - 2 * leg_t), (sx * (w / 2 - 0.04 - leg_t / 2), h - t - apron / 2, 0), chamfer=0.003, grain=2)
    if shelf: A.box(top, (w - 0.14, 0.018, d - 0.14), (0, shelf, 0), chamfer=0.004, grain=0)
    if solid: A.solid(-w / 2, w / 2, 0, h, -d / 2, d / 2)
    return h


def round_table(A, r=0.5, h=0.74, wood="oak", solid=True):
    A.lathe(wood, [(r, 0), (r, 0.03)], (0, h - 0.03, 0), n=28)
    A.lathe(wood, [(0.28, 0), (0.26, 0.025), (0.06, 0.05), (0.045, 0.3), (0.06, h - 0.1), (0.2, h - 0.04), (0.2, h - 0.03)], (0, 0, 0), n=14, caps=(True, False))
    if solid: A.round(r * 0.9, 0, h)
    return h


def chair(A, wood="oak", pad=None, w=0.42, d=0.42, sh=0.45, bh=0.92, solid=True):
    """Stands free, its seat's middle at the origin, facing +z."""
    t = 0.036
    for sx in (-1, 1):
        A.box(wood, (t, sh, t), (sx * (w / 2 - t / 2), sh / 2, d / 2 - t / 2), chamfer=0.005, grain=1)
        A.beam(wood, (sx * (w / 2 - t / 2), 0, -d / 2 + t / 2), (sx * (w / 2 - t / 2), bh, -d / 2 + t / 2 - 0.06), t, t, chamfer=0.005)
        A.box(wood, (0.02, 0.028, d - 2 * t), (sx * (w / 2 - t / 2), sh * 0.4, 0), chamfer=0.003, grain=2)
    A.box(wood, (w, 0.025, d), (0, sh + 0.0125, 0), chamfer=0.007, grain=2)
    for y in (sh + 0.2, bh - 0.05): A.box(wood, (w - 2 * t, 0.065, 0.018), (0, y, -d / 2 + t / 2 - 0.06 * (y / bh)), chamfer=0.004, grain=0)
    if pad: A.box(pad, (w - 0.03, 0.035, d - 0.03), (0, sh + 0.04, 0.0), chamfer=0.014)
    if solid: A.solid(-w / 2, w / 2, 0, sh, -d / 2, d / 2)


def stool(A, wood="pine", h=0.46, r=0.16):
    A.lathe(wood, [(r, 0), (r, 0.03)], (0, h - 0.03, 0), n=14)
    for k in range(3):
        a = k * TAU / 3 + 0.4; A.beam(wood, (np.cos(a) * r * 1.05, 0, np.sin(a) * r * 1.05), (np.cos(a) * r * 0.6, h - 0.03, np.sin(a) * r * 0.6), 0.032, 0.032, chamfer=0.005)
    A.round(r, 0, h)


def sofa(A, w=1.95, d=0.9, fabric="fab_mustard", leg="walnut", seats=3, arm=0.17, solid=True, throw=None):
    """Against a wall: origin at the middle of its back."""
    bh, ah = 0.84, 0.62; r = A.rng
    A.ext(fabric, -w / 2, w / 2, 0.12, 0.30, 0.04, d, chamfer=0.02)
    A.ext(fabric, -w / 2, w / 2, 0.12, bh, 0.0, 0.20, chamfer=0.045)
    for sx in (-1, 1): A.ext(fabric, sx * w / 2 - (arm if sx > 0 else 0), sx * w / 2 + (0 if sx > 0 else arm), 0.12, ah, 0.02, d, chamfer=0.05)
    inner = w - 2 * arm; cw = inner / seats
    for i in range(seats):
        x = -inner / 2 + cw * (i + 0.5)
        A.box(fabric, (cw - 0.012, 0.15, d - 0.22), (x, 0.375, 0.20 + (d - 0.22) / 2 + 0.005), chamfer=0.04, shade=float(r.uniform(0.35, 0.65)))
        A.box(fabric, (cw - 0.02, 0.40, 0.15), (x, 0.66, 0.27), r=rot_x(-0.2), chamfer=0.05, shade=float(r.uniform(0.35, 0.65)))
    for sx in (-1, 1):
        for z in (0.07, d - 0.07): A.cyl(leg, 0.022, 0.12, (sx * (w / 2 - 0.08), 0, z), n=8, r_top=0.03)
    if throw: A.box(throw, (0.36, 0.36, 0.12), (-inner / 2 + 0.2, 0.62, 0.36), r=rot_x(-0.35) @ rot_z(0.5), chamfer=0.05)
    if solid: A.solid(-w / 2, w / 2, 0, 0.62, 0, d)


def bookcase(A, w=1.2, h=2.0, d=0.30, wood="walnut", shelves=5, fill=0.85, solid=True):
    """Against a wall. Books on every shelf."""
    t = 0.024
    for sx in (-1, 1): A.ext(wood, sx * w / 2 - (t if sx > 0 else 0), sx * w / 2 + (0 if sx > 0 else t), 0, h, 0, d, chamfer=0.004, grain=1)
    A.ext(wood, -w / 2 - 0.015, w / 2 + 0.015, h, h + 0.035, 0, d + 0.02, chamfer=0.008, grain=0)
    A.ext(wood, -w / 2 + t, w / 2 - t, 0.0, 0.08, 0.02, d - 0.02, chamfer=0.003, grain=0)
    A.ext(wood, -w / 2 + t, w / 2 - t, 0.08, h, 0.0, 0.01, chamfer=0.002, grain=1, shade=0.3)
    ys = np.linspace(0.08, h, shelves + 2)[:-1]
    for i, y in enumerate(ys):
        A.ext(wood, -w / 2 + t, w / 2 - t, y, y + 0.022, 0.01, d - 0.012, chamfer=0.003, grain=0)
        gap = (ys[i + 1] if i + 1 < len(ys) else h) - y - 0.022
        row_of_books(A, -w / 2 + t + 0.008, w / 2 - t - 0.008, y + 0.022, gap, d, fill)
    if solid: A.solid(-w / 2, w / 2, 0, h, 0, d)


def cabinet(A, w=1.3, h=0.8, d=0.42, wood="walnut", doors=3, legs=0.12, knob="brass", solid=True, drawers=0):
    """Against a wall: a sideboard, or with drawers a chest."""
    A.ext(wood, -w / 2, w / 2, legs, h - 0.03, 0, d, chamfer=0.006, grain=0)
    A.ext(wood, -w / 2 - 0.012, w / 2 + 0.012, h - 0.03, h, 0.0, d + 0.015, chamfer=0.008, grain=0)
    if drawers:
        dh = (h - legs - 0.05) / drawers
        for i in range(drawers):
            y = legs + 0.01 + dh * (i + 0.5); out = 0.0
            A.box(wood, (w - 0.03, dh - 0.014, 0.018), (0, y, d + 0.007 + out), chamfer=0.005, grain=0, shade=0.64)
            for sx in (-1, 1): A.lathe(knob, [(0.006, 0), (0.006, 0.012), (0.015, 0.02), (0.012, 0.03), (0, 0.032)], (sx * w * 0.27, y, d + 0.016 + out), r=rot_x(PI / 2), n=8)
    else:
        dw = (w - 0.03) / doors
        for i in range(doors):
            x = -w / 2 + 0.015 + dw * (i + 0.5); yc = legs + (h - legs - 0.03) / 2
            A.box(wood, (dw - 0.012, h - legs - 0.07, 0.016), (x, yc, d + 0.006), chamfer=0.005, grain=1, shade=0.62)
            A.box(wood, (dw - 0.10, h - legs - 0.17, 0.008), (x, yc, d + 0.016), chamfer=0.004, grain=1, shade=0.4)
            A.lathe(knob, [(0.006, 0), (0.006, 0.012), (0.014, 0.02), (0.012, 0.03), (0, 0.032)], (x + (dw / 2 - 0.05) * (1 if i % 2 == 0 else -1), legs + (h - legs) * 0.55, d + 0.014), r=rot_x(PI / 2), n=8)
    if legs > 0.02:
        for sx in (-1, 1):
            for z in (0.05, d - 0.05): A.box(wood, (0.04, legs, 0.04), (sx * (w / 2 - 0.05), legs / 2, z), chamfer=0.006, grain=1)
    if solid: A.solid(-w / 2, w / 2, 0, h, 0, d)
    return h


def floor_lamp(A, lit=True, h=1.55, metal="brass", strength=1.0):
    A.lathe(metal, [(0.13, 0), (0.13, 0.012), (0.03, 0.03), (0.014, 0.05), (0.012, h - 0.3)], (0, 0, 0), n=14)
    A.lathe("shade_lit" if lit else "shade", [(0.21, 0), (0.13, 0.26)], (0, h - 0.34, 0), n=20, caps=(False, False))
    if lit: lamp_light(A, (0, h - 0.2, 0), strength)
    A.round(0.1, 0, h)


def table_lamp(A, at, lit=True, base="ceramic_blue", strength=0.6, k=1.0):
    x, y, z = at
    A.lathe(base, [(0.055 * k, 0), (0.07 * k, 0.03 * k), (0.075 * k, 0.09 * k), (0.04 * k, 0.17 * k), (0.015 * k, 0.2 * k), (0.012 * k, 0.26 * k)], (x, y, z), n=14)
    A.lathe("shade_lit" if lit else "shade", [(0.14 * k, 0), (0.085 * k, 0.17 * k)], (x, y + 0.22 * k, z), n=18, caps=(False, False))
    if lit: lamp_light(A, (x, y + 0.3 * k, z), strength, radius=0.06, reach=3.6)


def rug(A, w, d, mat="rug", fringe=True, y=0.0):
    """Lies free: w along x, d along z. Its picture is laid once across it."""
    A.box("rug_edge", (w - 0.004, 0.010, d - 0.004), (0, y + 0.005, 0), chamfer=0.003)
    A.flat(mat, -w / 2, w / 2, -d / 2, d / 2, y + 0.0112)
    if fringe:
        for sz in (-1, 1): A.flat("fringe", -w / 2 + 0.01, w / 2 - 0.01, sz * d / 2 - (0.055 if sz < 0 else 0), sz * d / 2 + (0.055 if sz > 0 else 0), y + 0.004, uv01=False)


def curtains(A, w, head, mat="curtain", drop=0.05, gather=0.36, pole="brass"):
    """A pair, drawn back to the sides of a window w wide whose head is at `head`. Origin: under the window's middle, on the wall's face."""
    top = head + 0.16; r = A.rng; z = 0.085
    A.beam(pole, (-w / 2 - 0.3, top, z), (w / 2 + 0.3, top, z), 0.022, 0.022, chamfer=0.008)
    for sx in (-1, 1):
        A.lathe(pole, [(0.012, 0), (0.026, 0.02), (0.02, 0.045), (0, 0.05)], (sx * (w / 2 + 0.3), top, z), r=rot_z(-sx * PI / 2), n=8)
        x_out = sx * (w / 2 + 0.24); x_in = sx * (w / 2 + 0.24 - gather); ph = r.uniform(0, TAU)
        A.sheet(mat, (x_out, top - 0.012, z), (x_in - x_out, 0, 0), (0, -(top - drop), 0), 16, 6, offset=lambda s, t, ph=ph: 0.04 * np.sin(s * TAU * 3.5 + ph) * (0.7 + 0.3 * t) + 0.012 * np.sin(t * 4.0 + s * 7.0 + ph), two_sided=True)


def radiator(A, w=0.9, h=0.6, mat="enamel_cream"):
    """Against a wall: columns of cast iron, painted."""
    n = max(4, int(round(w / 0.075)))
    for i in range(n):
        x = -w / 2 + (i + 0.5) * (w / n)
        A.lathe(mat, [(0.012, 0.10), (0.027, 0.118), (0.027, h - 0.018), (0.012, h)], (x, 0, 0.095), n=8, squash=(1.0, 2.5))
    for sx in (-1, 1): A.box(mat, (0.03, 0.105, 0.1), (sx * (w / 2 - 0.04), 0.052, 0.095), chamfer=0.006)
    A.cyl("brass", 0.011, 0.14, (w / 2 + 0.05, 0, 0.095), n=6); A.box("brass", (0.05, 0.035, 0.035), (w / 2 + 0.035, 0.15, 0.095), chamfer=0.008)
    A.solid(-w / 2, w / 2, 0, h, 0.02, 0.17)


def picture(A, x, y, w, h, frame="walnut", art=("art_a", "art_b", "art_c")):
    """On a wall: origin on the wall's face; x along it, y the height of the picture's middle."""
    f = 0.035; r = A.rng
    A.box("paper_white", (w - 0.02, h - 0.02, 0.006), (x, y, 0.012), chamfer=0.001)
    for (cx, cy, sw, sh) in ((x, y + h / 2 - f / 2, w, f), (x, y - h / 2 + f / 2, w, f), (x - w / 2 + f / 2, y, f, h - 2 * f), (x + w / 2 - f / 2, y, f, h - 2 * f)):
        A.box(frame, (sw, sh, 0.028), (cx, cy, 0.018), chamfer=0.006, grain=0 if sw > sh else 1)
    iw, ih = w - 2 * f - 0.08, h - 2 * f - 0.08
    A.box(art[0], (iw, ih, 0.002), (x, y, 0.016), chamfer=0.0005)
    for k in range(3):
        bw, bh = r.uniform(0.25, 0.55) * iw, r.uniform(0.25, 0.55) * ih
        A.box(art[1 + k % 2], (bw, bh, 0.002), (x + r.uniform(-1, 1) * (iw - bw) / 2, y + r.uniform(-1, 1) * (ih - bh) / 2, 0.0175 + 0.0006 * k), chamfer=0.0005)


def plant(A, at=(0, 0, 0), pot_r=0.15, pot_h=0.26, spread=(0.3, 0.4, 0.3), each=110, size=0.15, pot="terracotta", tone=0.95, stem=0.25, solid=True):
    x, y, z = at
    A.lathe(pot, [(pot_r * 0.72, 0), (pot_r, pot_h * 0.86), (pot_r * 1.08, pot_h * 0.88), (pot_r * 1.08, pot_h), (pot_r * 0.92, pot_h), (pot_r * 0.9, pot_h * 0.88)], (x, y, z), n=14, caps=(True, False))
    A.lathe("soil", [(pot_r * 0.9, pot_h * 0.88), (0.0, pot_h * 0.9)], (x, y, z), n=14, caps=(False, False))
    if stem > 0: A.cyl("stem", 0.012, stem + spread[1] * 0.4, (x, y + pot_h * 0.88, z), n=6, r_top=0.006)
    c = A.p((x, y + pot_h + stem + spread[1] * 0.55, z))
    LEAVES.append({"center": [round(float(v), 3) for v in c], "radii": [round(float(v), 3) for v in spread], "seed": int(A.rng.integers(1, 9999)), "each": each, "size": size, "tone": tone})
    if solid and y < 0.01: A.round(pot_r, 0, pot_h + 0.3, (x, 0, z))


def longcase(A, wood="mahogany"):
    """A tall clock, against a wall. Its key is somewhere else."""
    A.ext(wood, -0.23, 0.23, 0.05, 0.46, 0.0, 0.27, chamfer=0.01, grain=1)
    A.ext(wood, -0.25, 0.25, 0, 0.07, 0.0, 0.29, chamfer=0.008, grain=0)
    A.ext(wood, -0.17, 0.17, 0.46, 1.50, 0.02, 0.24, chamfer=0.008, grain=1)
    A.ext(wood, -0.125, 0.125, 0.58, 1.40, 0.236, 0.25, chamfer=0.006, grain=1, shade=0.3)
    A.ext(wood, -0.24, 0.24, 1.50, 1.98, 0.0, 0.27, chamfer=0.01, grain=1)
    A.ext(wood, -0.27, 0.27, 1.98, 2.04, 0.0, 0.30, chamfer=0.012, grain=0)
    A.lathe("dial", [(0.165, 0), (0.165, 0.006)], (0, 1.74, 0.268), r=rot_x(PI / 2), n=24)
    A.lathe("brass", [(0.165, 0.0), (0.188, 0.0), (0.188, 0.014), (0.165, 0.014)], (0, 1.74, 0.268), r=rot_x(PI / 2), n=24, caps=(False, False))
    A.box("iron_black", (0.012, 0.10, 0.003), (0.018, 1.74 + 0.042, 0.277), r=rot_z(-0.38), chamfer=0.001)
    A.box("iron_black", (0.01, 0.14, 0.003), (-0.05, 1.74 + 0.03, 0.2775), r=rot_z(1.0), chamfer=0.001)
    A.lathe("brass", [(0.012, 0), (0.012, 0.006)], (0, 1.74, 0.277), r=rot_x(PI / 2), n=8)
    A.lathe("brass", [(0.008, 0), (0.008, 0.004)], (0.0, 1.15, 0.25), r=rot_x(PI / 2), n=8)     # the keyhole's plate
    A.solid(-0.25, 0.25, 0, 2.0, 0, 0.29)


def radio(A, at, wood="walnut"):
    x, y, z = at
    A.box(wood, (0.36, 0.22, 0.16), (x, y + 0.11, z), chamfer=0.02, grain=0)
    A.box("fab_cream", (0.15, 0.14, 0.004), (x - 0.08, y + 0.11, z + 0.081), chamfer=0.001)
    A.box("dial_glow", (0.12, 0.05, 0.004), (x + 0.09, y + 0.15, z + 0.081), chamfer=0.001)
    for k in (-1, 1): A.lathe("brass", [(0.014, 0), (0.014, 0.012), (0, 0.014)], (x + 0.09 + k * 0.035, y + 0.07, z + 0.08), r=rot_x(PI / 2), n=8)


def dust_sheet(A, w, d, h, mat="sheet_white"):
    """Something covered over: a sheet thrown across a shape w by d by h, hanging in folds to near the floor."""
    r = A.rng; ph = r.uniform(0, TAU, 4)
    A.box(mat, (w, 0.03, d), (0, h + 0.012, 0), chamfer=0.02)
    # (each side is laid out so that its face looks outwards, and its folds stand further out towards the floor)
    for i, (o, u, n_) in enumerate((((w / 2, h + 0.02, d / 2), (-w, 0, 0), 14), ((w / 2, h + 0.02, -d / 2), (0, 0, d), 10), ((-w / 2, h + 0.02, -d / 2), (w, 0, 0), 14), ((-w / 2, h + 0.02, d / 2), (0, 0, -d), 10))):
        A.sheet(mat, o, u, (0, -(h - 0.03), 0), n_, 5, offset=lambda s, t, p=ph[i]: (0.02 + 0.045 * t) * np.sin(s * TAU * 2.5 + p) + 0.05 * t, two_sided=True)


# ------------------------------------------------------------------------------------------------ the living room
def living_room(R, win_n, win_w):
    """R: the room's (x0, x1, z0, z1). win_n, win_w: its windows in the north and the west walls, as (from, to, sill, head)."""
    x0, x1, z0, z1 = R
    # along the north wall, from the west: the place of the tall clock, a radiator under the window, the bookcase. (The clock itself, the
    # lamp by the armchair and the wardrobe in the bedroom are not part of the building: they are somebody, and stand here as people do.)
    label("clock", x0 + 0.62, 0.0, z0 + 0.42)
    wn = win_n[0]; radiator(At((wn[0] + wn[1]) / 2, z0, 0), w=1.0); curtains(At((wn[0] + wn[1]) / 2, z0, 0), wn[1] - wn[0], wn[3], "curtain")
    bookcase(At(x1 - 0.68, z0, 0, seed=31), w=1.2, h=2.05, wood="walnut", shelves=5)
    picture(At(x0 + 0.62, z0, 0, seed=32), 0.0, 2.3, 0.3, 0.26)
    # along the west wall: curtains at both windows, a radiator under the first, the sofa, a small cabinet with the wireless on it
    for (a, b, sill, head) in win_w: curtains(At(x0, (a + b) / 2, 90), b - a, head, "curtain")
    w1 = win_w[0]; radiator(At(x0, (w1[0] + w1[1]) / 2, 90), w=0.9)
    sofa(At(x0, -1.15, 90, seed=33), w=1.9, fabric="fab_mustard", throw="fab_teal")
    C = At(x0, z1 - 0.52, 90, seed=34); h = cabinet(C, w=0.66, h=0.72, d=0.36, wood="oak", doors=2); radio(C, (0.05, h, 0.19)); vase(C, (-0.22, h, 0.2), 0.7, "ceramic_white")
    picture(At(x0, -1.5, 90, seed=35), 0.0, 1.62, 0.62, 0.46, art=("art_c", "art_a", "art_b"))
    # the middle of the room: a rug, a low table, an armchair turned towards the sofa, a lamp beside it
    rug(At(x0 + 2.05, -1.25, 0), 2.0, 2.9, "rug")
    T = At(x0 + 2.0, -1.2, 90, seed=36); h = table(T, 1.05, 0.55, h=0.42, top="walnut", t=0.028, leg_t=0.04, apron=0.05, shelf=0.14)
    stack_of_books(T, (-0.3, h, 0.05), 3, 20); bowl(T, (0.22, h, -0.05), 0.12, 0.06, "ceramic_blue"); mug(T, (0.02, h, 0.16)); papers(T, (0.0, 0.158, 0.0), 4, 0.06)
    sofa(At(x1 - 1.05, z0 + 1.55, -48, seed=37), w=0.94, d=0.86, fabric="fab_rust", seats=1, arm=0.16)
    label("lamp", x1 - 0.42, 0.0, z0 + 1.0)
    plant(At(x0 + 0.42, z0 + 1.02, 0, seed=38), pot_r=0.17, pot_h=0.3, spread=(0.36, 0.5, 0.36), each=150, size=0.17, stem=0.32)
    # the south end, half packed: cartons, a chair under a dust sheet, a rolled rug
    cartons(At(0, 0, 0, seed=39), x0 + 1.05, z1 - 0.42, [(0.6, 0.42, 0.42), (0.5, 0.36, 0.38), (0.4, 0.3, 0.32)], yaw=8)
    carton(At(0, 0, 0, seed=40), x0 + 1.66, z1 - 0.4, (0.52, 0.36, 0.4), yaw=-8, opened=True, solid=True, fill="books")
    # (the way from the hall to the study's door is kept clear: the chair under its sheet stands by the kitchen's wall)
    D = At(x1 - 0.56, z0 + 2.95, -14, seed=41); dust_sheet(D, 0.8, 0.8, 0.86); D.solid(-0.42, 0.42, 0, 0.86, -0.42, 0.42)
    Rr = At(x0 + 0.5, z1 - 1.45, 100, seed=42); Rr.lathe("rug_roll", [(0.11, 0), (0.11, 1.5)], (0, 0.115, -0.75), r=rot_x(PI / 2), n=12); Rr.solid(-0.12, 0.12, 0, 0.23, -0.75, 0.75)


# ------------------------------------------------------------------------------------------------ the kitchen
def handle(A, x, y, z, upright=True, mat="steel", L=0.11):
    """A bar handle standing a little off a front that faces +z."""
    if upright: A.beam(mat, (x, y - L / 2, z + 0.028), (x, y + L / 2, z + 0.028), 0.012, 0.012, chamfer=0.004)
    else: A.beam(mat, (x - L / 2, y, z + 0.028), (x + L / 2, y, z + 0.028), 0.012, 0.012, chamfer=0.004)
    for k in (-1, 1):
        c = (x, y + k * (L / 2 - 0.012), z + 0.014) if upright else (x + k * (L / 2 - 0.012), y, z + 0.014); A.box(mat, (0.01, 0.01, 0.028), c, chamfer=0.003)


def base_units(A, x0, x1, fronts, h=0.86, d=0.58, mat="cab_blue", top="worktop", sink=None):
    """Against a wall: floor cupboards from x0 to x1, one bay to each of `fronts` ('door', 'drawers', 'open'), under a worktop.
    sink: (from, to) along the run where a deep sink sits in place of the worktop."""
    w = x1 - x0; n = len(fronts); bw = w / n
    A.ext("plinth", x0, x1, 0, 0.1, 0.0, d - 0.06, chamfer=0.003)
    A.ext(mat, x0, x1, 0.1, h, 0, d, chamfer=0.004, grain=1)
    for i, kind in enumerate(fronts):
        x = x0 + bw * (i + 0.5)
        if kind == "door":
            A.box(mat, (bw - 0.008, h - 0.115, 0.02), (x, 0.1 + (h - 0.1) / 2, d + 0.01), chamfer=0.005, grain=1, shade=0.62)
            A.box(mat, (bw - 0.11, h - 0.22, 0.006), (x, 0.1 + (h - 0.1) / 2, d + 0.022), chamfer=0.003, grain=1, shade=0.42)
            handle(A, x + (bw / 2 - 0.045) * (1 if i % 2 == 0 else -1), h - 0.2, d + 0.02)
        elif kind == "drawers":
            for k, (ya, yb) in enumerate(((0.105, 0.36), (0.365, 0.62), (0.625, h - 0.005))):
                A.box(mat, (bw - 0.008, yb - ya - 0.006, 0.02), (x, (ya + yb) / 2, d + 0.01), chamfer=0.005, grain=0, shade=0.62); handle(A, x, (ya + yb) / 2 + 0.02, d + 0.02, upright=False)
    if top:
        runs = [(x0 - 0.01, x1 + 0.01)] if sink is None else [(x0 - 0.01, sink[0]), (sink[1], x1 + 0.01)]
        for (a, b) in runs:
            if b - a > 0.02: A.ext(top, a, b, h, h + 0.04, 0.0, d + 0.03, chamfer=0.008, grain=0)
    if sink is not None:                                              # a deep white sink, its rim a little above the worktop
        a, b = sink; t = 0.032; y0, y1 = h - 0.17, h + 0.055; z0, z1 = 0.06, d + 0.035
        A.ext("ceramic_white", a, b, y0, y0 + t, z0, z1, chamfer=0.008)
        A.ext("ceramic_white", a, a + t, y0, y1, z0, z1, chamfer=0.012); A.ext("ceramic_white", b - t, b, y0, y1, z0, z1, chamfer=0.012)
        A.ext("ceramic_white", a + t, b - t, y0, y1, z0, z0 + t, chamfer=0.012); A.ext("ceramic_white", a + t, b - t, y0, y1, z1 - t, z1, chamfer=0.012)
        A.ext(top, a, b, h, h + 0.04, 0.0, z0 - 0.002, chamfer=0.006, grain=0)
        xm = (a + b) / 2                                               # a tap with a high neck
        A.cyl("brass", 0.014, 0.2, (xm, h + 0.04, 0.035), n=8); A.beam("brass", (xm, h + 0.235, 0.03), (xm, h + 0.235, 0.17), 0.018, 0.018, chamfer=0.006); A.cyl("brass", 0.01, 0.05, (xm, h + 0.18, 0.165), n=6)
        for k in (-1, 1): A.lathe("brass", [(0.012, 0), (0.012, 0.03), (0.022, 0.04), (0.022, 0.055), (0, 0.058)], (xm + k * 0.09, h + 0.04, 0.035), n=8)
    A.solid(x0, x1, 0, h + 0.04, 0, d + 0.03)
    return h + 0.04


def wall_cupboard(A, x0, x1, y0=1.42, h=0.62, d=0.3, mat="cab_blue", doors=2):
    A.ext(mat, x0, x1, y0, y0 + h, 0, d, chamfer=0.004, grain=1); bw = (x1 - x0) / doors
    for i in range(doors):
        x = x0 + bw * (i + 0.5)
        A.box(mat, (bw - 0.008, h - 0.012, 0.02), (x, y0 + h / 2, d + 0.01), chamfer=0.005, grain=1, shade=0.62); A.box(mat, (bw - 0.1, h - 0.12, 0.006), (x, y0 + h / 2, d + 0.022), chamfer=0.003, grain=1, shade=0.42)
        handle(A, x + (bw / 2 - 0.045) * (1 if i % 2 == 0 else -1), y0 + 0.12, d + 0.02)


def wall_shelf(A, x0, x1, y, d=0.2, mat="pine"):
    A.ext(mat, x0, x1, y, y + 0.024, 0, d, chamfer=0.005, grain=0)
    for x in (x0 + 0.1, x1 - 0.1): A.beam("iron_black", (x, y, d - 0.02), (x, y - 0.16, 0.012), 0.02, 0.008, chamfer=0.002); A.box("iron_black", (0.02, 0.17, 0.008), (x, y - 0.085, 0.004), chamfer=0.002)


def kettle(A, at, mat="steel"):
    x, y, z = at
    A.lathe(mat, [(0.085, 0), (0.095, 0.02), (0.09, 0.1), (0.06, 0.15), (0.03, 0.165), (0.03, 0.175), (0.012, 0.19), (0, 0.19)], at, n=14)
    A.beam(mat, (x + 0.08, y + 0.07, z), (x + 0.15, y + 0.14, z), 0.022, 0.022, chamfer=0.008)
    for (a, b) in (((-0.075, 0.13, 0), (-0.06, 0.23, 0)), ((-0.06, 0.23, 0), (0.05, 0.23, 0)), ((0.05, 0.23, 0), (0.06, 0.15, 0))): A.beam("iron_black", (x + a[0], y + a[1], z + a[2]), (x + b[0], y + b[1], z + b[2]), 0.016, 0.012, chamfer=0.004)


def pan(A, at, r=0.11, h=0.075, mat="steel", yaw=0.0):
    x, y, z = at
    A.lathe(mat, [(r * 0.92, 0), (r, h), (r * 0.96, h), (r * 0.88, 0.008), (0, 0.008)], at, n=14)
    A.beam("iron_black", (x + np.cos(yaw) * r, y + h * 0.85, z + np.sin(yaw) * r), (x + np.cos(yaw) * (r + 0.17), y + h * 1.05, z + np.sin(yaw) * (r + 0.17)), 0.024, 0.012, chamfer=0.004)


def teapot(A, at, mat="ceramic_blue"):
    x, y, z = at
    A.lathe(mat, [(0.05, 0), (0.085, 0.045), (0.085, 0.085), (0.05, 0.12), (0.03, 0.125), (0.03, 0.135), (0.012, 0.15), (0.014, 0.16), (0, 0.165)], at, n=14)
    A.beam(mat, (x + 0.07, y + 0.05, z), (x + 0.15, y + 0.12, z), 0.022, 0.02, chamfer=0.007)
    for (a, b) in (((-0.07, 0.11, 0), (-0.125, 0.1, 0)), ((-0.125, 0.1, 0), (-0.125, 0.05, 0)), ((-0.125, 0.05, 0), (-0.075, 0.04, 0))): A.beam(mat, (x + a[0], y + a[1], z), (x + b[0], y + b[1], z), 0.016, 0.014, chamfer=0.005)


def fruit_bowl(A, at, r=0.13):
    x, y, z = at; bowl(A, at, r, 0.07, "ceramic_white"); q = A.rng
    for k in range(5): a = k * TAU / 5 + q.uniform(0, 1); A.rock("fruit_a" if k % 2 else "fruit_b", (0.075, 0.07, 0.075), (x + np.cos(a) * r * 0.42, y + 0.06 + (0.03 if k == 4 else 0), z + np.sin(a) * r * 0.42), level=1, rough=0.06, flat_base=0.6)


def cooker(A, w=0.56, d=0.6, h=0.9):
    """Against a wall: an enamelled stove with four rings, a kettle on one of them."""
    A.ext("enamel_white", -w / 2, w / 2, 0.06, h, 0.0, d, chamfer=0.012)
    A.ext("plinth", -w / 2 + 0.02, w / 2 - 0.02, 0, 0.06, 0.03, d - 0.04, chamfer=0.003)
    A.ext("iron_black", -w / 2 + 0.015, w / 2 - 0.015, h, h + 0.012, 0.06, d - 0.015, chamfer=0.004)
    A.ext("enamel_white", -w / 2, w / 2, h, h + 0.13, 0.0, 0.05, chamfer=0.01)                   # the upstand at the back
    for (cx, cz, r) in ((-0.13, 0.2, 0.075), (0.13, 0.2, 0.06), (-0.13, 0.44, 0.06), (0.13, 0.44, 0.075)):
        A.lathe("iron_black", [(r, 0), (r, 0.01), (r * 0.5, 0.012)], (cx, h + 0.012, cz), n=14); A.lathe("steel", [(r + 0.012, 0), (r + 0.012, 0.004)], (cx, h + 0.0115, cz), n=14)
    A.box("enamel_white", (w - 0.05, 0.5, 0.03), (0, 0.38, d + 0.012), chamfer=0.01, shade=0.62)   # the oven's door
    A.box("glass_dark", (w - 0.2, 0.24, 0.006), (0, 0.42, d + 0.028), chamfer=0.002)
    A.beam("steel", (-w / 2 + 0.07, 0.6, d + 0.06), (w / 2 - 0.07, 0.6, d + 0.06), 0.018, 0.018, chamfer=0.006)
    for sx in (-1, 1): A.box("steel", (0.014, 0.014, 0.05), (sx * (w / 2 - 0.08), 0.6, d + 0.035), chamfer=0.004)
    for k in range(5): A.lathe("iron_black", [(0.017, 0), (0.017, 0.016), (0.012, 0.022), (0, 0.022)], (-0.2 + k * 0.1, 0.76, d + 0.002), r=rot_x(PI / 2), n=8)
    kettle(A, (-0.13, h + 0.022, 0.2)); pan(A, (0.13, h + 0.022, 0.44), 0.085, 0.07, "iron_black", yaw=0.7)
    A.sheet("towel_check", (-0.14, 0.6, d + 0.072), (0.28, 0, 0), (0, -0.3, 0), 6, 3, offset=lambda s, t: 0.006 * np.sin(s * 9.0), two_sided=True)
    A.solid(-w / 2, w / 2, 0, h, 0, d)


def fridge(A, w=0.6, d=0.62, h=1.46):
    A.ext("enamel_white", -w / 2, w / 2, 0.03, h, 0.0, d - 0.05, chamfer=0.03)
    A.box("enamel_white", (w, h - 0.05, 0.055), (0, 0.03 + (h - 0.05) / 2 + 0.01, d - 0.02), chamfer=0.022, shade=0.62)
    A.beam("steel", (-w / 2 + 0.07, h - 0.62, d + 0.04), (-w / 2 + 0.07, h - 0.3, d + 0.04), 0.022, 0.016, chamfer=0.005)
    for (px, py, m) in ((0.08, h - 0.4, "paper_white"), (0.16, h - 0.62, "art_c"), (-0.02, h - 0.72, "paper_white")): A.box(m, (0.09, 0.11, 0.002), (px, py, d + 0.009), r=rot_z(A.rng.uniform(-0.12, 0.12)), chamfer=0.0005)
    jar(A, (-0.12, h, d * 0.4), 1.1); A.box("card", (0.26, 0.11, 0.2), (0.12, h + 0.055, d * 0.4), r=rot_y(0.2), chamfer=0.004)
    A.solid(-w / 2, w / 2, 0, h, 0, d)


def bin_(A, r=0.15, h=0.36):
    A.lathe("tin_grey", [(r * 0.85, 0), (r, h), (r * 0.96, h), (r * 0.82, 0.01), (0, 0.01)], (0, 0, 0), n=14); A.round(r, 0, h)


def broom(A, lean=0.16):
    """Leaning on a wall behind it (origin at the wall's foot)."""
    A.beam("pine", (0, 0.04, 0.3), (0, 1.32, 0.3 - 1.28 * lean), 0.026, 0.026, chamfer=0.01)
    A.box("pine", (0.3, 0.045, 0.06), (0, 0.075, 0.3), chamfer=0.008); A.box("bristle", (0.29, 0.07, 0.05), (0, 0.035, 0.3), chamfer=0.006)


def kitchen(R, win):
    x0, x1, z0, z1 = R; A = At(0, z0, 0, seed=51)
    # along the north wall: cupboards, the sink under the window, the stove, more cupboards
    top = base_units(A, x0 + 0.06, x0 + 0.62, ["drawers"]); base_units(A, x0 + 0.62, x0 + 1.84, ["door", "door"], sink=(x0 + 0.86, x0 + 1.6))
    C = At(x0 + 2.14, z0, 0, seed=52); cooker(C)
    base_units(A, x0 + 2.44, x1 - 0.06, ["door"])
    # tiles behind the worktop, to either side of the window and under it
    for (a, b, ya, yb) in ((x0 + 0.06, win[0], 0.9, 1.5), (win[0], win[1], 0.9, win[2] - 0.02), (win[1], x1 - 0.06, 0.9, 1.5)):
        if b - a > 0.05 and yb - ya > 0.05: A.ext("tile_white", a, b, ya, yb, 0.0, 0.012, chamfer=0.002)
    wall_cupboard(A, x0 + 0.06, win[0] - 0.12, doors=1); wall_cupboard(A, x1 - 0.72, x1 - 0.06, doors=1)
    wall_shelf(A, win[1] + 0.1, x1 - 0.8, 1.62)
    for k, x in enumerate(np.linspace(win[1] + 0.2, x1 - 0.9, 3)): jar(A, (x, 1.644, 0.1), 1.0, "glass_jar", ("tin_red", "tin_grey", "tin_red")[k])
    # on the worktop
    plate(A, (x0 + 0.34, top + 0.0, 0.3), 0.13); plate(A, (x0 + 0.34, top + 0.02, 0.3), 0.13); plate(A, (x0 + 0.34, top + 0.04, 0.3), 0.13); mug(A, (x0 + 0.76, top, 0.18)); bottle(A, (x0 + 0.72, top, 0.42)); bottle(A, (x1 - 0.3, top, 0.2), 0.9)
    A.box("oak", (0.34, 0.022, 0.24), (x1 - 0.42, top + 0.011, 0.36), r=rot_y(0.3), chamfer=0.006); A.rock("bread", (0.2, 0.09, 0.11), (x1 - 0.42, top + 0.06, 0.36), level=1, rough=0.1, flat_base=0.3)
    # along the west wall: the refrigerator, and a dresser with the crockery not yet packed
    fridge(At(x0 + 0.06, z0 + 1.02, 90, seed=53))
    D = At(x0 + 0.06, z0 + 2.2, 90, seed=54); h = cabinet(D, w=1.0, h=0.86, d=0.4, wood="pine", doors=2, legs=0.06)
    for k in range(4): plate(D, (-0.3, h + k * 0.014, 0.2), 0.12)
    bowl(D, (0.0, h, 0.2), 0.11, 0.07, "ceramic_blue"); mug(D, (0.26, h, 0.14)); mug(D, (0.33, h, 0.27), "ceramic_blue"); carton(D, 0.72, 0.26, (0.4, 0.3, 0.34), yaw=-12, opened=True, solid=True, fill="paper")
    # the table, with tea left on it
    T = At(x0 + 1.95, z0 + 2.3, 0, seed=55); h = table(T, 1.1, 0.74, h=0.74, top="pine", leg="pine")
    teapot(T, (0.1, h, -0.05)); mug(T, (-0.18, h, 0.12)); mug(T, (0.3, h, 0.16), "ceramic_blue"); fruit_bowl(T, (-0.3, h, -0.14)); T.box("newsprint", (0.3, 0.012, 0.42), (0.28, h + 0.006, -0.12), r=rot_y(0.35), chamfer=0.004)
    chair(T.at(-0.1, 0.62, 180 + 12), "pine"); chair(T.at(0.86, 0.02, -90 - 20), "pine"); chair(T.at(-0.2, -0.6, 8), "pine")
    bin_(At(x1 - 0.3, z1 - 0.3, 0)); broom(At(x1 - 0.06, z1 - 1.1, -90))
    label("kitchen_talk", x0 + 1.25, 0.0, z0 + 1.05)


# ------------------------------------------------------------------------------------------------ the bedroom
def bed(A, w=1.4, l=2.0, wood="oak", cover="linen", blanket="blanket_red"):
    """Its head against a wall: origin at the middle of the headboard's back; it runs out towards +z."""
    hb, fb, t = 1.05, 0.58, 0.04; r = A.rng
    A.ext(wood, -w / 2, w / 2, 0.2, hb, 0.0, t, chamfer=0.008, grain=0); A.ext(wood, -w / 2 - 0.04, w / 2 + 0.04, hb, hb + 0.05, -0.0, t + 0.02, chamfer=0.012, grain=0)
    A.ext(wood, -w / 2, w / 2, 0.2, fb, l - t, l, chamfer=0.008, grain=0); A.ext(wood, -w / 2 - 0.04, w / 2 + 0.04, fb, fb + 0.045, l - t - 0.01, l + 0.01, chamfer=0.012, grain=0)
    for sx in (-1, 1):
        A.box(wood, (0.06, hb, 0.06), (sx * (w / 2 + 0.01), hb / 2, 0.03), chamfer=0.008, grain=1); A.box(wood, (0.06, fb, 0.06), (sx * (w / 2 + 0.01), fb / 2, l - 0.03), chamfer=0.008, grain=1)
        A.ext(wood, sx * (w / 2) - 0.015, sx * (w / 2) + 0.015, 0.2, 0.34, t, l - t, chamfer=0.006, grain=2)
    A.ext("linen", -w / 2 + 0.02, w / 2 - 0.02, 0.3, 0.5, t + 0.01, l - t - 0.01, chamfer=0.05)                          # the mattress
    A.ext(cover, -w / 2 - 0.035, w / 2 + 0.035, 0.42, 0.585, 0.62, l - t - 0.005, chamfer=0.045, shade=0.55)              # the covers, a little wider than the bed
    A.ext(cover, -w / 2 - 0.03, w / 2 + 0.03, 0.57, 0.60, 0.56, 0.84, chamfer=0.014, shade=0.7)                           # the sheet turned back over them
    A.box(blanket, (w + 0.09, 0.045, 0.52), (0, 0.606, l - 0.36), r=rot_y(r.uniform(-0.03, 0.03)), chamfer=0.02)
    for sx in (-1, 1): A.rock(cover, (0.62, 0.17, 0.4), (sx * 0.34, 0.585, 0.33), r=rot_y(r.uniform(-0.12, 0.12)), level=2, rough=0.1, flat_base=0.3)
    A.solid(-w / 2 - 0.04, w / 2 + 0.04, 0, 0.6, 0, l)
    return 0.63


def wardrobe(A, w=0.86, h=1.95, d=0.58, wood="walnut", ajar=30.0):
    """Against a wall: two doors, one of them standing open on what still hangs inside."""
    t = 0.022
    for sx in (-1, 1): A.ext(wood, sx * w / 2 - (t if sx > 0 else 0), sx * w / 2 + (0 if sx > 0 else t), 0.07, h, 0, d, chamfer=0.004, grain=1)
    A.ext(wood, -w / 2, w / 2, 0.07, 0.07 + t, 0, d, chamfer=0.003, grain=0); A.ext(wood, -w / 2, w / 2, h - t, h, 0, d, chamfer=0.003, grain=0)
    A.ext(wood, -w / 2 + t, w / 2 - t, 0.07, h, 0.0, 0.012, chamfer=0.002, grain=1, shade=0.25)
    A.ext(wood, -w / 2 + 0.02, w / 2 - 0.02, 0, 0.07, 0.03, d - 0.03, chamfer=0.004, grain=0)
    A.ext(wood, -w / 2 - 0.03, w / 2 + 0.03, h, h + 0.06, -0.0, d + 0.035, chamfer=0.016, grain=0)
    A.beam("brass", (-w / 2 + t, h - 0.14, d * 0.5), (w / 2 - t, h - 0.14, d * 0.5), 0.02, 0.02, chamfer=0.007)
    for k, (m, x) in enumerate((("coat_navy", 0.12), ("fab_rust", 0.2), ("fab_cream", 0.29), ("fab_grey", 0.36))): A.box(m, (0.045, 0.95 - 0.1 * (k % 2), 0.44), (x, h - 0.17 - (0.95 - 0.1 * (k % 2)) / 2, d * 0.5), chamfer=0.02, shade=float(A.rng.random()))
    dw = w / 2 - 0.004
    def leaf(D):
        D.box(wood, (dw, h - 0.09, 0.02), (dw / 2, 0.075 + (h - 0.09) / 2, 0), chamfer=0.005, grain=1, shade=0.6); D.box(wood, (dw - 0.11, h - 0.3, 0.006), (dw / 2, 0.075 + (h - 0.09) / 2, 0.012), chamfer=0.004, grain=1, shade=0.4)
        D.lathe("brass", [(0.006, 0), (0.006, 0.012), (0.014, 0.02), (0.012, 0.03), (0, 0.032)], (dw - 0.04, 1.0, 0.01), r=rot_x(PI / 2), n=8)
    leaf(A.at(-w / 2 + 0.002, d + 0.01, 0)); R2 = A.at(w / 2 - 0.002, d + 0.01, 180 + ajar); R2.R = R2.R @ np.diag([1.0, 1.0, -1.0]) if False else R2.R; leaf_mirror(A, R2, wood, dw, h)
    A.solid(-w / 2, w / 2, 0, h, 0, d)


def leaf_mirror(A, D, wood, dw, h):
    """The wardrobe's other door, hung at the right: the same door seen from its hinge, its face turned outwards."""
    D.box(wood, (dw, h - 0.09, 0.02), (dw / 2, 0.075 + (h - 0.09) / 2, 0), chamfer=0.005, grain=1, shade=0.6); D.box(wood, (dw - 0.11, h - 0.3, 0.006), (dw / 2, 0.075 + (h - 0.09) / 2, -0.012), chamfer=0.004, grain=1, shade=0.4)
    D.lathe("brass", [(0.006, 0), (0.006, 0.012), (0.014, 0.02), (0.012, 0.03), (0, 0.032)], (dw - 0.04, 1.0, -0.01), r=rot_x(-PI / 2), n=8)


def suitcase(A, at, w=0.68, d=0.44, h=0.2, opened=True, mat="case_brown", yaw=0.0):
    B = A.at(at[0], at[2], yaw, at[1]); t = 0.012; r = B.rng
    def tray(T, hh):
        T.box(mat, (w, t, d), (0, t / 2, 0), chamfer=0.004)
        for sz in (-1, 1): T.box(mat, (w, hh, t), (0, hh / 2, sz * (d / 2 - t / 2)), chamfer=0.004)
        for sx in (-1, 1): T.box(mat, (t, hh, d - 2 * t), (sx * (w / 2 - t / 2), hh / 2, 0), chamfer=0.004)
        for sx in (-1, 1):
            for sz in (-1, 1): T.box("brass", (0.035, 0.035, 0.035), (sx * (w / 2 - 0.012), 0.012, sz * (d / 2 - 0.012)), chamfer=0.01)
    if not opened:
        B.box(mat, (w, h, d), (0, h / 2, 0), chamfer=0.02); B.box("brass", (0.16, 0.02, 0.03), (0, h / 2, d / 2 + 0.012), chamfer=0.006)
        for x in (-w * 0.3, w * 0.3): B.box("strap", (0.04, h + 0.004, d + 0.004), (x, h / 2, 0), chamfer=0.003)
        return
    tray(B, h * 0.6)
    L = B.at(0, -d / 2, 0, h * 0.6); L.R = L.R @ rot_x(-1.9); tray_lid = At(0, 0, 0); tray_lid.o = L.o; tray_lid.R = L.R; tray_lid.rng = r
    tray_lid.box(mat, (w, t, d), (0, t / 2, d / 2), chamfer=0.004)
    for sx in (-1, 1): tray_lid.box(mat, (t, h * 0.4, d), (sx * (w / 2 - t / 2), -h * 0.2 + t, d / 2), chamfer=0.004)
    tray_lid.box(mat, (w, h * 0.4, t), (0, -h * 0.2 + t, d - t / 2), chamfer=0.004)
    for k, (m, sx) in enumerate((("fab_cream", -1), ("fab_teal", 1), ("fab_rust", -1), ("linen", 1))): B.box(m, (w * 0.42, 0.045, d * 0.74), (sx * w * 0.22, 0.03 + 0.04 * (k // 2) + 0.022, r.uniform(-0.01, 0.01)), r=rot_y(r.uniform(-0.08, 0.08)), chamfer=0.016)


def cheval(A, h=1.62, w=0.5):
    """A tall glass on a stand, standing free, its face towards +z."""
    for sx in (-1, 1):
        A.box("walnut", (0.04, h * 0.78, 0.04), (sx * (w / 2 + 0.04), h * 0.39, 0), chamfer=0.006, grain=1); A.box("walnut", (0.05, 0.04, 0.46), (sx * (w / 2 + 0.04), 0.02, 0), chamfer=0.01, grain=2)
    A.box("walnut", (w + 0.04, 0.04, 0.03), (0, 0.16, 0), chamfer=0.006, grain=0)
    T = A.at(0, 0, 0, h * 0.5); T.R = T.R @ rot_x(-0.14)
    T.box("walnut", (w, h * 0.86, 0.03), (0, 0.1, 0), chamfer=0.008, grain=1); T.box("mirror", (w - 0.08, h * 0.86 - 0.08, 0.004), (0, 0.1, 0.0155), chamfer=0.001)
    A.solid(-w / 2 - 0.06, w / 2 + 0.06, 0, h, -0.2, 0.2)


def bedroom(R, win):
    x0, x1, z0, z1 = R
    # the bed, its head to the west wall; a small cupboard on each side of it
    B = At(x0 + 0.06, z0 + 1.85, 90, seed=61); top = bed(B, w=1.4, l=2.0, wood="oak")
    suitcase(B, (0.1, top - 0.02, 1.28), yaw=-14)
    for k, dz in enumerate((-0.98, 0.98)):
        C = At(x0 + 0.06, z0 + 1.85 + dz, 90, seed=62 + k); h = cabinet(C, w=0.42, h=0.56, d=0.36, wood="oak", drawers=2, legs=0.1)
        if k == 0: table_lamp(C, (0.0, h, 0.2), lit=True, base="ceramic_white", strength=0.55)
        else: stack_of_books(C, (0.02, h, 0.19), 3, 10); mug(C, (-0.12, h, 0.25))
    label("photograph", x0 + 0.5, 0.6, z0 + 1.85 + 0.98)
    # along the north wall: the wardrobe, a radiator under the window, a chest of drawers with a glass on it
    label("wardrobe", x0 + 0.62, 0.0, z0 + 0.42)
    radiator(At((win[0] + win[1]) / 2, z0, 0), w=1.0); curtains(At((win[0] + win[1]) / 2, z0, 0), win[1] - win[0], win[3], "curtain_rose")
    D = At(x1 - 0.5, z0, 0, seed=65); h = cabinet(D, w=0.84, h=0.84, d=0.44, wood="walnut", drawers=4, legs=0.08)
    M = D.at(0, 0.1, 0, h); M.R = M.R @ rot_x(-0.1); M.box("walnut", (0.62, 0.72, 0.03), (0, 0.37, 0), chamfer=0.01, grain=1); M.box("mirror", (0.52, 0.62, 0.004), (0, 0.37, 0.0155), chamfer=0.001)
    vase(D, (-0.3, h, 0.3), 0.6, "ceramic_white"); D.box("brass", (0.12, 0.05, 0.08), (0.28, h + 0.025, 0.32), r=rot_y(0.3), chamfer=0.008)
    # a rug by the bed, a tall glass in the corner, cartons at the bed's foot
    rug(At(x0 + 1.25, z1 - 0.62, 0), 1.5, 0.8, "rug_small", fringe=True)
    cheval(At(x1 - 0.42, z0 + 1.55, -68))
    cartons(At(0, 0, 0, seed=66), x0 + 2.55, z0 + 2.2, [(0.55, 0.4, 0.4), (0.46, 0.32, 0.36)], yaw=-6, top_open=True)
    carton(At(0, 0, 0, seed=67), x0 + 2.6, z0 + 1.55, (0.5, 0.34, 0.4), yaw=22, solid=True)


# ------------------------------------------------------------------------------------------------ the study
def desk(A, w=1.3, d=0.66, h=0.76, wood="walnut"):
    """Against a wall: a kneehole desk, three drawers to each side."""
    A.ext(wood, -w / 2, w / 2, h - 0.035, h, 0, d, chamfer=0.008, grain=0)
    for sx in (-1, 1):
        a = -w / 2 if sx < 0 else w / 2 - 0.36; b = a + 0.36
        A.ext(wood, a + 0.01, b - 0.01, 0.08, h - 0.035, 0.03, d - 0.02, chamfer=0.005, grain=1); A.ext(wood, a + 0.03, b - 0.03, 0, 0.08, 0.06, d - 0.06, chamfer=0.004, grain=0)
        for k, (ya, yb) in enumerate(((0.1, 0.3), (0.31, 0.5), (0.51, h - 0.045))):
            A.box(wood, (0.31, yb - ya - 0.008, 0.016), ((a + b) / 2, (ya + yb) / 2, d - 0.012), chamfer=0.004, grain=0, shade=0.64)
            A.lathe("brass", [(0.006, 0), (0.006, 0.01), (0.013, 0.018), (0.011, 0.026), (0, 0.028)], ((a + b) / 2, (ya + yb) / 2, d - 0.004), r=rot_x(PI / 2), n=8)
    A.ext(wood, -w / 2 + 0.36, w / 2 - 0.36, 0.3, h - 0.035, 0.04, 0.06, chamfer=0.004, grain=0, shade=0.4)
    A.solid(-w / 2, w / 2, 0, h, 0, d)
    return h


def desk_lamp(A, at, lit=True, mat="lamp_green"):
    x, y, z = at
    A.lathe(mat, [(0.075, 0), (0.075, 0.012), (0.02, 0.028), (0.012, 0.04)], at, n=14)
    j1 = (x - 0.07, y + 0.27, z); j2 = (x + 0.09, y + 0.44, z + 0.02)
    A.beam("brass", (x, y + 0.03, z), j1, 0.014, 0.014, chamfer=0.005); A.beam("brass", j1, j2, 0.014, 0.014, chamfer=0.005)
    T = A.at(j2[0], j2[2], 0, j2[1]); T.R = T.R @ rot_z(-2.2)
    T.lathe(mat, [(0.028, 0), (0.04, 0.03), (0.085, 0.11)], (0, 0, 0), n=14, caps=(True, False)); T.lathe("shade_lit" if lit else "shade", [(0.08, 0.108), (0.03, 0.04)], (0, 0, 0), n=14, caps=(False, False))
    if lit: lamp_light(A, (j2[0] + 0.08, j2[1] - 0.08, j2[2]), 0.45, radius=0.04, reach=2.6)


def globe(A, at, r=0.13):
    x, y, z = at
    A.lathe("brass", [(0.085, 0), (0.09, 0.012), (0.02, 0.03), (0.012, 0.055)], at, n=14)
    T = A.at(x, z, 0, y + 0.055 + r + 0.02); T.R = T.R @ rot_z(0.41)
    prof = [(r * np.sin(a), -r * np.cos(a)) for a in np.linspace(0, PI, 13)]; T.lathe("globe", prof, (0, 0, 0), n=20)
    for k in range(10):                                                # the half ring it turns in
        a0, a1 = PI * k / 10, PI * (k + 1) / 10; T.beam("brass", (-(r + 0.014) * np.sin(a0), -(r + 0.014) * np.cos(a0), 0), (-(r + 0.014) * np.sin(a1), -(r + 0.014) * np.cos(a1), 0), 0.012, 0.006, chamfer=0.002)
    A.beam("brass", (x, y + 0.05, z), (x - 0.01, y + 0.08, z), 0.014, 0.014, chamfer=0.004)


def typewriter(A, at, yaw=0.0):
    T = A.at(at[0], at[2], yaw, at[1])
    T.box("iron_black", (0.31, 0.07, 0.3), (0, 0.035, 0), chamfer=0.018); T.box("iron_black", (0.31, 0.07, 0.11), (0, 0.09, -0.095), chamfer=0.018)
    T.lathe("plinth", [(0.02, 0), (0.02, 0.36)], (-0.18, 0.135, -0.1), r=rot_z(-PI / 2), n=10); T.box("paper_white", (0.21, 0.2, 0.0015), (0, 0.235, -0.115), r=rot_x(-0.25), chamfer=0.0004)
    for row in range(3):
        for k in range(9): T.lathe("ceramic_white", [(0.009, 0), (0.009, 0.006)], (-0.112 + k * 0.028 + row * 0.007, 0.072 - row * 0.004, 0.02 + row * 0.035), n=6)
    T.box("ceramic_white", (0.15, 0.006, 0.014), (0, 0.062, 0.128), chamfer=0.003)


def filing_cabinet(A, w=0.46, d=0.6, h=1.02, drawers=3):
    A.ext("steel_grey", -w / 2, w / 2, 0, h, 0, d, chamfer=0.008); dh = (h - 0.04) / drawers
    for k in range(drawers):
        y = 0.02 + dh * (k + 0.5); A.box("steel_grey", (w - 0.03, dh - 0.02, 0.014), (0, y, d + 0.004), chamfer=0.005, shade=0.62); handle(A, 0, y + dh * 0.22, d + 0.006, upright=False, L=0.12); A.box("paper_white", (0.08, 0.035, 0.003), (0, y + dh * 0.05, d + 0.0115), chamfer=0.001)
    A.solid(-w / 2, w / 2, 0, h, 0, d)
    return h


def box_files(A, x0, x1, y, d):
    r = A.rng; x = x0
    while x + 0.08 < x1:
        if r.random() < 0.15: x += r.uniform(0.04, 0.1); continue
        m = ("file_a", "file_b", "card")[int(r.integers(3))]; A.box(m, (0.075, 0.31, 0.25), (x + 0.0375, y + 0.155, d - 0.03 - 0.125), chamfer=0.006, shade=float(r.random())); A.box("paper_white", (0.045, 0.07, 0.002), (x + 0.0375, y + 0.2, d - 0.029), chamfer=0.0005); x += 0.079


def cork_board(A, x, y, w=0.7, h=0.5):
    """On a wall: origin on its face."""
    r = A.rng; A.box("cork", (w, h, 0.012), (x, y, 0.008), chamfer=0.002)
    for (cx, cy, sw, sh) in ((x, y + h / 2, w + 0.04, 0.03), (x, y - h / 2, w + 0.04, 0.03), (x - w / 2, y, 0.03, h), (x + w / 2, y, 0.03, h)): A.box("pine", (sw, sh, 0.022), (cx, cy, 0.011), chamfer=0.005, grain=0 if sw > sh else 1)
    for k in range(7): m = ("paper_white", "paper_white", "art_a", "art_b", "art_c")[int(r.integers(5))]; A.box(m, (r.uniform(0.07, 0.14), r.uniform(0.07, 0.14), 0.0015), (x + r.uniform(-1, 1) * (w / 2 - 0.09), y + r.uniform(-1, 1) * (h / 2 - 0.09), 0.0155 + k * 0.0004), r=rot_z(r.uniform(-0.2, 0.2)), chamfer=0.0004)


def study(R, win):
    x0, x1, z0, z1 = R
    # the desk under the west window, where the light falls across it
    zc = (win[0] + win[1]) / 2; D = At(x0, zc, 90, seed=71); h = desk(D, w=1.36)
    desk_lamp(D, (-0.5, h, 0.2)); typewriter(D, (0.05, h, 0.36), yaw=4); papers(D, (0.42, h, 0.38), 6, 0.05); stack_of_books(D, (0.5, h, 0.14), 3, 80); globe(D, (-0.14, h, 0.15)); mug(D, (0.3, h, 0.16))
    label("clock_key", x0 + 0.42, h, zc + 0.46)
    chair(At(x0 + 1.1, zc + 0.04, -90 - 18, seed=72), "walnut", pad="fab_teal")
    curtains(At(x0, zc, 90), win[1] - win[0], win[3], "curtain")
    cork_board(At(x0, z0 + 0.5, 90, seed=73), 0.0, 1.55, 0.62, 0.46)
    # along the north wall (cut): low shelves of files and books
    B = At(x0 + 1.02, z0, 0, seed=74); t = 0.024; w, hh, d = 1.7, 1.0, 0.3
    for sx in (-1, 1): B.ext("oak", sx * w / 2 - (t if sx > 0 else 0), sx * w / 2 + (0 if sx > 0 else t), 0, hh, 0, d, chamfer=0.004, grain=1)
    B.ext("oak", -w / 2 - 0.012, w / 2 + 0.012, hh, hh + 0.03, 0, d + 0.015, chamfer=0.008, grain=0); B.ext("oak", -w / 2 + t, w / 2 - t, 0.06, hh, 0, 0.01, chamfer=0.002, grain=1, shade=0.3)
    for y in (0.06, 0.52): B.ext("oak", -w / 2 + t, w / 2 - t, y, y + 0.022, 0.01, d - 0.01, chamfer=0.003, grain=0)
    box_files(B, -w / 2 + t + 0.01, 0.1, 0.082, d); row_of_books(B, 0.14, w / 2 - t - 0.01, 0.082, 0.42, d, 0.9); row_of_books(B, -w / 2 + t + 0.01, 0.0, 0.542, 0.44, d, 0.8); box_files(B, 0.05, w / 2 - t - 0.01, 0.542, d)
    stack_of_books(B, (-0.5, hh + 0.03, 0.16), 4, 30); plant(B, (0.45, hh + 0.03, 0.16), pot_r=0.09, pot_h=0.15, spread=(0.2, 0.22, 0.2), each=70, size=0.11, stem=0.06, solid=False)
    B.solid(-w / 2, w / 2, 0, hh, 0, d)
    # a cabinet of papers in the corner, a basket, and what has been packed so far
    filing_cabinet(At(x0, z1 - 0.34, 90, seed=75))
    K = At(x0 + 0.9, z1 - 0.4, 0, seed=76); K.lathe("wicker", [(0.11, 0), (0.15, 0.3), (0.14, 0.3), (0.1, 0.012), (0, 0.012)], (0, 0, 0), n=12); K.round(0.15, 0, 0.3)
    for k in range(3): K.rock("paper_white", (0.09, 0.08, 0.09), (K.rng.uniform(-0.05, 0.05), 0.24 + 0.03 * k, K.rng.uniform(-0.05, 0.05)), level=1, rough=0.5)
    cartons(At(0, 0, 0, seed=77), x0 + 1.75, z1 - 0.45, [(0.5, 0.36, 0.4), (0.5, 0.36, 0.4)], yaw=4, top_open=True)
    carton(At(0, 0, 0, seed=78), x0 + 2.4, z1 - 0.5, (0.44, 0.3, 0.34), yaw=-20, solid=True)
    T = At(x0 + 2.75, z0 + 1.6, 30, seed=79); T.lathe("card", [(0.045, 0), (0.045, 1.1)], (0, 0, 0), r=rot_x(0.24), n=10)        # a tube of rolled maps, leaning in the corner by the door
    rug(At(x0 + 1.75, (z0 + z1) / 2 + 0.2, 0), 1.3, 1.7, "rug_small", fringe=False)


# ------------------------------------------------------------------------------------------------ the bathroom
def inner(A, mat, pts, shade=0.5):
    """A four-cornered face given in this frame, turned to look upwards (the inside of a bath, a tray)."""
    P = [A.p(q) for q in pts]; n = np.cross(P[1] - P[0], P[3] - P[0]); n = n / np.linalg.norm(n)
    if n[1] < 0: n = -n
    quad(mat, P, n, 1.0, shade)


def bath(A, l=1.62, w=0.72, h=0.56):
    """Along the wall at its back, boxed in with painted boards."""
    rim = 0.07; x0, x1 = -l / 2, l / 2
    for (a, b, c, d_) in ((x0, x1, 0.0, rim), (x0, x1, w - rim, w), (x0, x0 + rim, rim, w - rim), (x1 - rim, x1, rim, w - rim)): A.ext("enamel_white", a, b, h - 0.05, h, c, d_, chamfer=0.016)
    A.ext("bath_panel", x0 + 0.01, x1 - 0.01, 0.0, h - 0.05, w - 0.03, w - 0.01, chamfer=0.004); A.ext("bath_panel", x1 - 0.03, x1 - 0.01, 0.0, h - 0.05, 0.0, w - 0.03, chamfer=0.004); A.ext("bath_panel", x0 + 0.01, x0 + 0.03, 0.0, h - 0.05, 0.0, w - 0.03, chamfer=0.004)
    ya, yb = h - 0.04, 0.13; i0, i1, j0, j1 = x0 + rim, x1 - rim, rim, w - rim; k0, k1, m0, m1 = x0 + rim + 0.22, x1 - rim - 0.1, rim + 0.07, w - rim - 0.07
    inner(A, "enamel_white", [(k0, yb, m0), (k1, yb, m0), (k1, yb, m1), (k0, yb, m1)])
    inner(A, "enamel_white", [(i0, ya, j0), (i1, ya, j0), (k1, yb, m0), (k0, yb, m0)]); inner(A, "enamel_white", [(i0, ya, j1), (i1, ya, j1), (k1, yb, m1), (k0, yb, m1)])
    inner(A, "enamel_white", [(i0, ya, j0), (i0, ya, j1), (k0, yb, m1), (k0, yb, m0)]); inner(A, "enamel_white", [(i1, ya, j0), (i1, ya, j1), (k1, yb, m1), (k1, yb, m0)])
    for k in (-1, 1): A.lathe("brass", [(0.014, 0), (0.014, 0.07), (0.026, 0.08), (0.026, 0.1), (0, 0.104)], (x1 - 0.035, h, w / 2 + k * 0.1), n=8)
    A.beam("brass", (x1 - 0.035, h + 0.06, w / 2), (x1 - 0.16, h + 0.05, w / 2), 0.022, 0.022, chamfer=0.008)
    A.solid(x0, x1, 0, h, 0, w)
    return h


def basin(A):
    """Against a wall: a basin on a pedestal."""
    A.lathe("ceramic_white", [(0.1, 0), (0.075, 0.08), (0.06, 0.6), (0.11, 0.7)], (0, 0, 0.2), n=12, caps=(True, False))
    A.lathe("ceramic_white", [(0.11, 0), (0.24, 0.06), (0.27, 0.15), (0.25, 0.15), (0.2, 0.07), (0.05, 0.04), (0, 0.04)], (0, 0.69, 0.22), n=16, squash=(1.1, 0.82))
    for k in (-1, 1): A.lathe("brass", [(0.011, 0), (0.011, 0.04), (0.02, 0.05), (0.02, 0.065), (0, 0.068)], (k * 0.11, 0.84, 0.05), n=8)
    A.box("soap", (0.07, 0.025, 0.045), (0.17, 0.853, 0.07), chamfer=0.01)
    A.solid(-0.28, 0.28, 0, 0.84, 0, 0.44)


def wc(A):
    """Against a wall: the pan, its seat, and a low cistern."""
    A.lathe("ceramic_white", [(0.12, 0), (0.11, 0.05), (0.1, 0.24), (0.19, 0.37), (0.2, 0.395), (0.17, 0.395), (0.12, 0.3), (0.04, 0.2), (0, 0.2)], (0, 0, 0.42), n=14, squash=(0.86, 1.22))
    A.lathe("wc_seat", [(0.125, 0.395), (0.212, 0.395), (0.212, 0.418), (0.125, 0.418)], (0, 0, 0.42), n=14, squash=(0.86, 1.22), caps=(False, False))
    A.ext("ceramic_white", -0.24, 0.24, 0.48, 0.84, 0.0, 0.18, chamfer=0.02); A.ext("ceramic_white", -0.25, 0.25, 0.84, 0.87, 0.0, 0.19, chamfer=0.01)
    A.box("brass", (0.07, 0.014, 0.014), (0.18, 0.78, 0.19), chamfer=0.004); A.cyl("ceramic_white", 0.03, 0.1, (0, 0.38, 0.19), n=8)
    A.solid(-0.25, 0.25, 0, 0.87, 0, 0.66)


def towel_rail(A, w=0.62, h=0.86):
    """Stands free: a wooden rail with two towels over it."""
    for sx in (-1, 1):
        A.beam("pine", (sx * w / 2, 0, -0.14), (sx * w / 2, h, -0.03), 0.026, 0.026, chamfer=0.008); A.beam("pine", (sx * w / 2, 0, 0.14), (sx * w / 2, h, 0.03), 0.026, 0.026, chamfer=0.008)
    A.beam("pine", (-w / 2, h, 0), (w / 2, h, 0), 0.03, 0.03, chamfer=0.01); A.beam("pine", (-w / 2, h * 0.45, 0.09), (w / 2, h * 0.45, 0.09), 0.024, 0.024, chamfer=0.008)
    for (m, xa, xb, drop) in (("towel_white", -w / 2 + 0.04, -0.02, 0.5), ("towel_blue", 0.02, w / 2 - 0.04, 0.38)):
        for sz in (-1, 1): A.sheet(m, (xa if sz > 0 else xb, h + 0.016, sz * 0.02), ((xb - xa) * sz, 0, 0), (0, -drop * (1.0 if sz > 0 else 0.7), sz * 0.05), 5, 4, offset=lambda s, t: 0.006 * np.sin(s * 7.0 + t * 3.0), two_sided=True)
        A.box(m, (xb - xa, 0.012, 0.05), ((xa + xb) / 2, h + 0.018, 0), chamfer=0.005)
    A.solid(-w / 2, w / 2, 0, h, -0.14, 0.14)


def bathroom(R):
    x0, x1, z0, z1 = R
    bath(At(x0 + 0.06, z0 + 1.82, 90, seed=81))
    basin(At(x0 + 0.42, z0 + 0.06, 0, seed=82)); wc(At(x0 + 1.08, z0 + 0.06, 0, seed=83))
    towel_rail(At(x1 - 0.42, z1 - 0.95, 70, seed=84))
    M = At(x0 + 1.25, z0 + 1.75, 0); M.box("towel_blue", (0.5, 0.014, 0.75), (0, 0.007, 0), chamfer=0.005)
    L = At(x1 - 0.34, z1 - 0.32, 0, seed=85); L.lathe("wicker", [(0.17, 0), (0.22, 0.52), (0.2, 0.52), (0.16, 0.02), (0, 0.02)], (0, 0, 0), n=14); L.rock("linen", (0.3, 0.16, 0.3), (0.02, 0.5, 0), level=2, rough=0.25); L.round(0.22, 0, 0.55)
    St = At(x0 + 1.02, z1 - 0.38, 0, seed=86); stool(St, "pine", h=0.44, r=0.15); bottle(St, (0.03, 0.44, 0.02), 0.7, "glass_jar"); St.box("soap", (0.07, 0.025, 0.045), (-0.05, 0.4525, -0.03), chamfer=0.01)


# ------------------------------------------------------------------------------------------------ the box room
def racking(A, w=1.8, h=1.8, d=0.42, shelves=4, wood="pine"):
    """Against a wall: open shelves on four posts. Returns the height of each shelf's top."""
    for sx in (-1, 1):
        for z in (0.02, d - 0.02): A.box(wood, (0.04, h, 0.04), (sx * (w / 2 - 0.02), h / 2, z), chamfer=0.005, grain=1)
        A.beam(wood, (sx * (w / 2 - 0.02), 0.1, 0.02), (sx * (w / 2 - 0.02), h - 0.1, d - 0.02), 0.03, 0.012, chamfer=0.003)
    ys = [0.1 + (h - 0.16) * k / (shelves - 1) for k in range(shelves)]
    for y in ys: A.ext(wood, -w / 2, w / 2, y - 0.022, y, 0, d, chamfer=0.005, grain=0)
    A.solid(-w / 2, w / 2, 0, h, 0, d)
    return ys


def toolbox(A, at, yaw=0.0):
    T = A.at(at[0], at[2], yaw, at[1]); T.box("tin_red", (0.42, 0.16, 0.2), (0, 0.08, 0), chamfer=0.01); T.box("tin_red", (0.42, 0.03, 0.2), (0, 0.175, 0), chamfer=0.012, shade=0.6)
    T.beam("iron_black", (-0.12, 0.23, 0), (0.12, 0.23, 0), 0.018, 0.018, chamfer=0.006)
    for sx in (-1, 1): T.beam("iron_black", (sx * 0.12, 0.19, 0), (sx * 0.12, 0.23, 0), 0.012, 0.012, chamfer=0.004); T.box("steel", (0.03, 0.04, 0.01), (sx * 0.12, 0.14, 0.102), chamfer=0.003)


def stepladder(A, h=1.3):
    """Stands free and open."""
    for sx in (-1, 1):
        A.beam("pine", (sx * 0.23, 0, 0.32), (sx * 0.17, h, 0.02), 0.07, 0.022, chamfer=0.005); A.beam("pine", (sx * 0.23, 0, -0.36), (sx * 0.17, h, -0.02), 0.045, 0.022, chamfer=0.005)
    for k in range(4):
        t = (k + 1) / 5; A.box("pine", (0.46 - 0.12 * t + 0.02, 0.022, 0.11), (0, h * t, 0.32 - 0.3 * t), chamfer=0.005, grain=0)
    A.box("pine", (0.38, 0.025, 0.2), (0, h + 0.012, 0), chamfer=0.006, grain=0); A.beam("iron_black", (0.2, h * 0.5, 0.17), (0.2, h * 0.5, -0.19), 0.012, 0.004, chamfer=0.001)
    A.solid(-0.25, 0.25, 0, h, -0.36, 0.32)


def bucket_and_mop(A):
    A.lathe("tin_grey", [(0.11, 0), (0.15, 0.27), (0.142, 0.27), (0.105, 0.01), (0, 0.01)], (0, 0, 0), n=14)
    for k in range(8): a0, a1 = PI * k / 8, PI * (k + 1) / 8; A.beam("steel", (0.15 * np.cos(a0), 0.26 + 0.1 * np.sin(a0) * 0.3, 0.02), (0.15 * np.cos(a1), 0.26 + 0.1 * np.sin(a1) * 0.3, 0.02), 0.006, 0.006, chamfer=0.002)
    A.beam("pine", (0.03, 0.05, -0.02), (0.2, 1.28, -0.3), 0.026, 0.026, chamfer=0.01); A.rock("mop", (0.2, 0.14, 0.2), (0.03, 0.08, -0.02), level=1, rough=0.4)
    A.round(0.15, 0, 0.3)


def box_room(R):
    x0, x1, z0, z1 = R
    Rk = At(x0 + 0.06, z0 + 1.95, 90, seed=91); ys = racking(Rk, w=1.76, h=1.78, d=0.42); r = Rk.rng
    for k in range(4): tin(Rk, (-0.72 + k * 0.2, ys[0], 0.2), 0.085, 0.19, "tin_grey", ("tin_red", "tin_grey", "tin_cream", "tin_red")[k])
    carton(Rk, 0.25, 0.21, (0.44, 0.3, 0.36), y=ys[0], yaw=4); carton(Rk, 0.68, 0.21, (0.3, 0.24, 0.32), y=ys[0], yaw=-6)
    toolbox(Rk, (-0.5, ys[1], 0.21), yaw=6); Rk.box("linen", (0.42, 0.1, 0.34), (0.0, ys[1] + 0.05, 0.2), chamfer=0.03); Rk.box("sheet_white", (0.4, 0.07, 0.32), (0.0, ys[1] + 0.135, 0.2), r=rot_y(0.1), chamfer=0.025); carton(Rk, 0.56, 0.21, (0.5, 0.26, 0.36), y=ys[1], yaw=-3)
    for k in range(3): jar(Rk, (-0.74 + k * 0.13, ys[2], 0.16), 1.1, "glass_jar", "tin_grey")
    carton(Rk, -0.1, 0.21, (0.5, 0.3, 0.36), y=ys[2], yaw=5); suitcase(Rk, (0.52, ys[2], 0.21), w=0.6, d=0.36, h=0.19, opened=False, yaw=0)
    suitcase(Rk, (-0.4, ys[3], 0.21), w=0.7, d=0.38, h=0.2, opened=False); carton(Rk, 0.4, 0.21, (0.56, 0.26, 0.36), y=ys[3], yaw=-4)
    label("tin_of_letters", x0 + 0.62, 1.05, z0 + 1.2)
    stepladder(At(x1 - 0.55, z1 - 0.75, -25, seed=92)); bucket_and_mop(At(x1 - 0.32, z0 + 0.4, 0, seed=93))
    # the fuse board, on the wall by the door
    Fb = At(x1 - 0.32, z0 + 0.06, 0, seed=94); Fb.box("steel_grey", (0.3, 0.26, 0.09), (0, 0.9, 0.045), chamfer=0.006); Fb.box("steel_grey", (0.26, 0.22, 0.008), (0, 0.9, 0.094), chamfer=0.003, shade=0.62); Fb.box("iron_black", (0.022, 0.06, 0.02), (0.09, 0.9, 0.105), chamfer=0.004); Fb.cyl("steel_grey", 0.012, 0.07, (0, 1.03, 0.045), n=6)
    cartons(At(0, 0, 0, seed=95), x1 - 0.45, z0 + 1.35, [(0.5, 0.38, 0.4), (0.44, 0.3, 0.36)], yaw=10)


# ------------------------------------------------------------------------------------------------ the lobby and the hall
def coat_stand(A):
    A.lathe("walnut", [(0.2, 0), (0.2, 0.02), (0.05, 0.05), (0.022, 0.09), (0.02, 1.72), (0.03, 1.75), (0, 1.77)], (0, 0, 0), n=14)
    for k in range(5): a = k * TAU / 5 + 0.3; A.beam("walnut", (np.cos(a) * 0.02, 1.52, np.sin(a) * 0.02), (np.cos(a) * 0.16, 1.66, np.sin(a) * 0.16), 0.018, 0.018, chamfer=0.006)
    C = A.at(0.13, 0.08, 20, 0); C.box("coat_tan", (0.4, 0.95, 0.09), (0, 1.08, 0), chamfer=0.035); C.box("coat_tan", (0.09, 0.7, 0.08), (-0.23, 1.16, 0.0), r=rot_z(-0.1), chamfer=0.03); C.box("coat_tan", (0.09, 0.7, 0.08), (0.23, 1.16, 0.0), r=rot_z(0.1), chamfer=0.03)
    D = A.at(-0.13, -0.08, 200, 0); D.box("coat_navy", (0.38, 0.8, 0.08), (0, 1.14, 0), chamfer=0.03); D.box("scarf", (0.09, 0.6, 0.03), (0.08, 1.25, 0.05), r=rot_z(0.06), chamfer=0.012)
    A.lathe("fab_grey", [(0.16, 0), (0.165, 0.01), (0.09, 0.018), (0.088, 0.1), (0.06, 0.115), (0, 0.118)], (0, 1.77, 0), n=14)
    A.round(0.22, 0, 1.8)


def umbrella_stand(A):
    A.lathe("brass", [(0.1, 0), (0.115, 0.5), (0.105, 0.5), (0.09, 0.02), (0, 0.02)], (0, 0, 0), n=14)
    for k, (m, a) in enumerate((("umbrella_black", 0.4), ("umbrella_red", 2.6))):
        T = A.at(np.cos(a) * 0.03, np.sin(a) * 0.03, 0, 0.03); T.R = T.R @ rot_y(a) @ rot_z(0.09)
        T.lathe(m, [(0.008, 0), (0.03, 0.12), (0.022, 0.7)], (0, 0, 0), n=8); T.cyl("pine", 0.009, 0.12, (0, 0.7, 0), n=6); T.beam("pine", (0, 0.82, 0), (0.05, 0.86, 0), 0.016, 0.016, chamfer=0.006); T.beam("pine", (0.05, 0.86, 0), (0.07, 0.8, 0), 0.016, 0.016, chamfer=0.006)
    A.round(0.12, 0, 0.9)


def shoe(A, at, yaw, mat, boot=False):
    T = A.at(at[0], at[2], yaw, at[1]); T.box(mat, (0.09, 0.06, 0.26), (0, 0.03, 0), chamfer=0.026); T.box(mat, (0.085, 0.1 if not boot else 0.26, 0.11), (0, 0.05 if not boot else 0.13, -0.07), chamfer=0.03)


def shoe_rack(A, w=0.62, d=0.3):
    for sx in (-1, 1): A.box("pine", (0.022, 0.42, d), (sx * w / 2, 0.21, d / 2), chamfer=0.005, grain=1)
    for y in (0.1, 0.36):
        for k in range(4): A.box("pine", (w, 0.016, 0.04), (0, y, 0.04 + k * (d - 0.08) / 3), chamfer=0.004, grain=0)
    for (x, y, m, b) in ((-0.17, 0.108, "shoe_brown", False), (0.15, 0.108, "shoe_black", True), (-0.14, 0.368, "shoe_black", False), (0.17, 0.368, "shoe_tan", False)):
        for k in (-1, 1): shoe(A, (x + k * 0.055, y, d / 2 + 0.01), 180 + k * 4, m, b)
    A.solid(-w / 2, w / 2, 0, 0.42, 0, d)


def telephone(A, at, yaw=0.0):
    T = A.at(at[0], at[2], yaw, at[1]); T.box("plastic_black", (0.2, 0.06, 0.2), (0, 0.03, 0), chamfer=0.022); T.box("plastic_black", (0.16, 0.05, 0.1), (0, 0.075, -0.04), chamfer=0.02)
    T.lathe("dial", [(0.05, 0), (0.05, 0.006)], (0, 0.062, 0.045), r=rot_x(0.5), n=14)
    T.beam("plastic_black", (-0.1, 0.115, -0.04), (0.1, 0.115, -0.04), 0.03, 0.024, chamfer=0.01)
    for sx in (-1, 1): T.lathe("plastic_black", [(0.03, 0), (0.032, 0.03), (0.02, 0.04)], (sx * 0.1, 0.085, -0.04), n=10)


def hand_truck(A, load=True):
    """Stands free, tipped back on its wheels a little, cartons on its toe plate."""
    lean = 0.18
    for sx in (-1, 1):
        A.beam("truck_red", (sx * 0.2, 0.06, 0.0), (sx * 0.2, 1.2, -1.14 * lean), 0.03, 0.03, chamfer=0.01)
        A.lathe("rubber", [(0.04, -0.02), (0.1, -0.026), (0.118, -0.012), (0.118, 0.012), (0.1, 0.026), (0.04, 0.02)], (sx * 0.25, 0.118, -0.04), r=rot_z(PI / 2), n=14, caps=(True, True))
    for y in (0.3, 0.7, 1.1): A.beam("truck_red", (-0.2, y, -y * lean), (0.2, y, -y * lean), 0.03, 0.02, chamfer=0.006)
    A.beam("truck_red", (-0.2, 1.2, -1.14 * lean), (0.2, 1.2, -1.14 * lean), 0.03, 0.03, chamfer=0.01); A.box("truck_red", (0.44, 0.008, 0.24), (0, 0.045, 0.12), chamfer=0.003)
    A.beam("steel", (-0.25, 0.118, -0.04), (0.25, 0.118, -0.04), 0.018, 0.018, chamfer=0.006)
    if load:
        y = 0.05
        for (w, h, d, yw) in ((0.42, 0.36, 0.34, 3), (0.4, 0.3, 0.32, -5), (0.34, 0.26, 0.3, 7)): carton(A, 0.0, 0.18 - y * lean * 0.5, (w, h, d), y=y, yaw=yw); y += h
    A.solid(-0.26, 0.26, 0, 1.2, -0.25, 0.36)


def bicycle(A, lean=0.2):
    """Leaning on the wall behind it (origin at the wall's foot, under its middle); it points along +x."""
    T = A.at(0, 0.13, 0, 0); T.R = T.R @ rot_x(-lean); R0, tyre = 0.33, 0.02
    ring = [(R0 + tyre * np.cos(a), tyre * np.sin(a)) for a in np.linspace(0, TAU, 9)]
    for x in (-0.52, 0.52):
        T.lathe("rubber", ring, (x, R0 + tyre, 0), r=rot_x(PI / 2), n=22, caps=(False, False)); T.lathe("steel", [(R0 - 0.03, -0.012), (R0 - 0.008, -0.012), (R0 - 0.008, 0.012), (R0 - 0.03, 0.012)], (x, R0 + tyre, 0), r=rot_x(PI / 2), n=22, caps=(False, False))
        T.lathe("steel", [(0.03, -0.03), (0.03, 0.03)], (x, R0 + tyre, 0), r=rot_x(PI / 2), n=8)
        for k in range(6): a = k * PI / 6; T.beam("steel", (x - np.cos(a) * (R0 - 0.02), R0 + tyre - np.sin(a) * (R0 - 0.02), 0), (x + np.cos(a) * (R0 - 0.02), R0 + tyre + np.sin(a) * (R0 - 0.02), 0), 0.004, 0.004, chamfer=0.001)
    hub = R0 + tyre; bb = (-0.06, 0.29, 0); seat = (-0.2, 0.86, 0); head = (0.38, 0.84, 0); head2 = (0.42, 0.72, 0)
    for (a, b) in ((bb, seat), (seat, head), (bb, head2), ((-0.52, hub, 0), bb), ((-0.52, hub, 0), seat), (head2, (0.52, hub, 0)), (head2, (0.36, 0.95, 0))): T.beam("bike_green", a, b, 0.026, 0.026, chamfer=0.009)
    T.beam("bike_green", seat, (-0.23, 0.96, 0), 0.02, 0.02, chamfer=0.007); T.box("plastic_black", (0.24, 0.045, 0.13), (-0.25, 0.975, 0), chamfer=0.02)
    T.beam("steel", (0.36, 0.95, -0.24), (0.36, 0.95, 0.24), 0.018, 0.018, chamfer=0.006)
    for sz in (-1, 1): T.beam("plastic_black", (0.36, 0.95, sz * 0.16), (0.36, 0.95, sz * 0.25), 0.026, 0.026, chamfer=0.009)
    T.lathe("steel", [(0.085, -0.004), (0.085, 0.004)], (bb[0], bb[1], 0.04), r=rot_x(PI / 2), n=14); T.beam("steel", (bb[0], bb[1], 0.05), (bb[0] + 0.1, bb[1] - 0.13, 0.05), 0.02, 0.008, chamfer=0.002); T.box("plastic_black", (0.07, 0.02, 0.09), (bb[0] + 0.1, bb[1] - 0.13, 0.1), chamfer=0.006)
    A.solid(-0.86, 0.86, 0, 1.0, 0, 0.34)


def lobby(R, fd):
    x0, x1, z0, z1 = R
    # along the west wall: a narrow table with the telephone, and the coats
    C = At(x0 + 0.06, z0 + 1.42, 90, seed=101); h = table(C.at(0, 0.16, 0), 0.84, 0.3, h=0.78, top="walnut", leg_t=0.035, apron=0.09)
    telephone(C, (-0.2, h, 0.16), yaw=10); bowl(C, (0.14, h, 0.16), 0.08, 0.04, "ceramic_blue"); table_lamp(C, (0.31, h, 0.15), lit=True, base="brass", strength=0.5, k=0.85)
    label("hall_lamp", x0 + 0.3, h, z0 + 1.42)
    coat_stand(At(x0 + 0.38, z1 - 0.5, 0, seed=102))
    # by the opening from the hall: the umbrellas; by the front door: shoes, and a mat
    umbrella_stand(At(x0 + 0.2, z0 + 0.66, 0, seed=103))
    shoe_rack(At(x0 + 0.36, z0 + 0.06, 0, seed=104), w=0.54)
    M = At(x1 - 0.5, (fd[0] + fd[1]) / 2, 0); M.box("coir", (0.5, 0.016, 0.82), (0, 0.008, 0), chamfer=0.006)
    # what goes down in the first load
    hand_truck(At(x0 + 1.55, z1 - 0.62, 200, seed=105)); cartons(At(0, 0, 0, seed=106), x1 - 0.5, z1 - 0.45, [(0.56, 0.4, 0.42), (0.5, 0.34, 0.4), (0.4, 0.3, 0.3)], yaw=-8)
    carton(At(0, 0, 0, seed=107), x0 + 2.2, z1 - 0.42, (0.5, 0.36, 0.38), yaw=14, solid=True)


def hall(R):
    x0, x1, z0, z1 = R
    # a runner down its length
    A = At((x0 + x1) / 2 + 0.25, (z0 + z1) / 2 + 0.06, 0); L = 4.6; A.box("rug_edge", (L, 0.009, 0.74), (0, 0.0045, 0), chamfer=0.003); A.box("runner", (L - 0.006, 0.002, 0.734), (0, 0.0098, 0), chamfer=0.0005)
    for sz in (-1, 1): A.box("fringe", (L - 0.1, 0.0015, 0.035), (0, 0.0112, sz * 0.3), chamfer=0.0003)
    # against its north wall: a radiator, the bicycle, cartons at the far end
    radiator(At(x0 + 1.55, z0 + 0.06, 0), w=0.8, h=0.56)
    bicycle(At(x0 + 3.2, z0 + 0.06, 0, seed=111))
    cartons(At(0, 0, 0, seed=112), x1 - 0.42, z0 + 0.36, [(0.52, 0.38, 0.4), (0.46, 0.34, 0.38), (0.4, 0.28, 0.34)], yaw=6, top_open=True)
