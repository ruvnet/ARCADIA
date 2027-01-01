"""The alley: an abandoned village lane at dawn, built piece by piece (an original design; nothing here is copied from a picture).

  python3 alley.py <out_dir>      writes alley.npz (arrays per material), side.json (colliders, lamps, shots, grass, hero start)

Layout. s is the distance down the lane; the world's z is -s. The lane is 3.5 m wide (walls at x = -1.75 and +1.75) and 20 m long,
then nine stone steps climb 1.53 m to a gate. Left (x < 0): a timber house, a plank fence with a tree behind it, a plaster
storehouse. Right: a broken plank fence, a house side wall with firewood under its eave, a roofed fence. Paper lanterns hang
along it; a handcart, barrels, crates and jars were left where they stood.
"""
import sys, os, json
import numpy as np
from geo import Soup, cbox, lathe, cyl, beam, grid, rock, sheet, euler, rot_y, rot_x, rot_z, TAU

HALF = 1.75                      # half the lane's width
LEN = 20.0                       # where the steps begin
STEP_N, STEP_RISE, STEP_RUN = 9, 0.17, 0.34
TOP = STEP_N * STEP_RISE         # the height of the ground beyond the steps
S = Soup(); COLLIDE = []; LAMPS = []; GRASS = []; PUDDLES = []; CANOPY = []; IVY = []
rng = np.random.default_rng(20261226)
Z = lambda s: -s


def box_collider(x0, x1, y0, y1, s0, s1):
    COLLIDE.append({"type": "box", "center": [round((x0 + x1) / 2, 3), round((y0 + y1) / 2, 3), round(Z((s0 + s1) / 2), 3)], "half": [round(abs(x1 - x0) / 2, 3), round(abs(y1 - y0) / 2, 3), round(abs(s1 - s0) / 2, 3)]})


# ------------------------------------------------------------------------------------------------ the ground
def waves(x, z, seed, n=5, scale=1.0):
    r = np.random.default_rng(seed); out = 0
    for k in range(n):
        a = r.uniform(0, TAU); f = scale * r.uniform(0.35, 1.0) * 2 ** k; out = out + np.sin((x * np.cos(a) + z * np.sin(a)) * f + r.uniform(0, TAU)) / 2 ** k
    return out / 1.9


PUDDLE_AT = [(0.55, 2.6, 0.75, 0.42, 0.045), (-0.7, 7.4, 0.6, 0.9, 0.04), (0.2, 11.3, 0.9, 0.5, 0.05), (-0.35, 15.6, 0.5, 0.7, 0.04), (0.9, 17.8, 0.45, 0.6, 0.035)]      # x, s, half-width, half-length, depth


def puddle(x, z):
    """How deep the puddle basins are at (x, z): 0 outside, 1 at a basin's middle."""
    d = 0
    for px, ps, rx, rs, _ in PUDDLE_AT:
        q = ((x - px) / rx) ** 2 + ((z - Z(ps)) / rs) ** 2 + 0.18 * waves(x * 3, z * 3, 5, 2)
        d = np.maximum(d, np.clip(1 - q, 0, 1))
    return d


def ground_h(x, z):
    s = -z
    h = 0.012 * waves(x, z, 1, 5, 1.6) + 0.02 * waves(x, z, 2, 3, 0.35)
    rut = lambda cx: np.exp(-((x - cx - 0.07 * np.sin(s * 0.45 + cx)) / 0.11) ** 2)
    h = h - 0.022 * (rut(-0.56) + rut(0.56)) * (np.abs(x) < HALF)
    h = h + 0.03 * np.clip((np.abs(x) - 1.2) / 0.55, 0, 1) ** 2 * (np.abs(x) < HALF + 0.3)          # earth banked against the walls
    pd = puddle(x, z); h = h - 0.045 * pd ** 0.7
    return h


def plateau_h(x, z):
    return TOP + 0.012 * waves(x, z, 7, 4, 1.3)


LANE_X, COARSE = 2.5, 0.5       # the finely meshed strip is |x| < LANE_X; everything else is meshed at COARSE


def lane_h(x, z):
    """The lane's height, eased at its borders onto the straight edges of the coarse ground beside it (no cracks between the two)."""
    def edge_x(xb, zz):                                   # the coarse mesh's edge along x = xb: straight between its vertices
        k = np.floor(zz / COARSE) * COARSE; t = (zz - k) / COARSE
        return (1 - t) * ground_h(xb, k) + t * ground_h(xb, k + COARSE)
    def edge_z(xx, zb):
        k = np.floor(xx / COARSE) * COARSE; t = (xx - k) / COARSE
        return (1 - t) * ground_h(k, zb) + t * ground_h(k + COARSE, zb)
    wx = np.clip((LANE_X - np.abs(x)) / 0.1, 0, 1); wz = np.clip((5.0 - z) / 0.1, 0, 1)
    h = ground_h(x, z)
    h = wx * h + (1 - wx) * edge_x(np.sign(x) * LANE_X, z)
    return wz * h + (1 - wz) * edge_z(x, np.full_like(z, 5.0))


def build_ground():
    grid(S, "earth", -LANE_X, LANE_X, Z(LEN), Z(-5), 0.1, lane_h, tile=2.0)                                   # the lane
    for a, b in ((-14.0, -LANE_X), (LANE_X, 14.0)): grid(S, "earth", a, b, Z(LEN), Z(-5), COARSE, ground_h, tile=2.0)      # the yards either side
    grid(S, "earth", -14, 14, Z(-5), Z(-17), COARSE, ground_h, tile=2.0)                                      # behind where the walk starts
    grid(S, "earth", -14, 14, Z(46), Z(LEN + STEP_N * STEP_RUN), COARSE, plateau_h, tile=2.0)                  # beyond the steps
    for px, ps, rx, rs, _ in PUDDLE_AT: PUDDLES.append({"x": px, "z": Z(ps), "rx": rx, "rz": rs})
    box_collider(-14, 14, -0.5, 0.0, -17, LEN)                    # what is walked on: level (the ruts and hollows are a few centimetres, for the eye)
    # stones along the lane's edges and a few in the ruts
    for _ in range(90):
        side = rng.choice([-1, 1]); s = rng.uniform(-3, LEN); x = side * rng.uniform(1.15, 1.7) if rng.random() < 0.8 else rng.uniform(-1.1, 1.1)
        k = rng.uniform(0.05, 0.16) * (1.8 if rng.random() < 0.08 else 1)
        rock(S, "stone", (k * rng.uniform(0.9, 1.5), k * rng.uniform(0.5, 0.8), k * rng.uniform(0.8, 1.3)), (x, float(ground_h(np.array(x), np.array(Z(s)))) + k * 0.12, Z(s)), rng, euler(0, rng.uniform(0, 360), 0), level=1, tile=1.0)


# ------------------------------------------------------------------------------------------------ fences
def plank_fence(side, s0, s1, h, seed, roofed=False, broken=(), ragged=0.0):
    r = np.random.default_rng(seed); x = side * HALF; out = side
    for s in np.arange(s0, s1 + 0.01, 1.8):                                              # posts, set behind the planks
        cbox(S, "wood_dark", (0.10, h - 0.12, 0.10), (x + out * 0.075, (h - 0.12) / 2, Z(min(s, s1))), euler(r.uniform(-1, 1), 0, r.uniform(-1, 1)), chamfer=0.008, grain=1, rng=r)
    for y in (0.42, h - 0.38):                                                           # two rails
        beam(S, "wood_dark", (x + out * 0.03, y, Z(s0)), (x + out * 0.03, y, Z(s1)), 0.045, 0.085, chamfer=0.005, rng=r)
    s = s0 + 0.02
    while s < s1 - 0.05:
        w = r.uniform(0.09, 0.155); gap = r.uniform(0.002, 0.01) + (0.03 if r.random() < 0.05 else 0)
        missing = any(a <= s <= b for a, b in broken) and r.random() < 0.55
        if not missing and r.random() > 0.015:
            ph = h + r.uniform(-0.09, 0.07) - ragged * h * r.random() ** 2.2; low = r.uniform(0.03, 0.07)          # (ragged: tops rotted away to every height)
            if any(a - 0.3 <= s <= b + 0.3 for a, b in broken) and r.random() < 0.5: ph *= r.uniform(0.35, 0.8)          # snapped off
            lean = r.uniform(-1.6, 1.6) + (r.uniform(-6, 6) if r.random() < 0.04 else 0)
            cbox(S, "wood_weathered", (0.019, ph - low, w), (x - out * 0.004 * r.random(), low + (ph - low) / 2, Z(s + w / 2)), euler(lean, 0, r.uniform(-0.8, 0.8)), chamfer=0.003, grain=1, rng=r)
        s += w + gap
    if roofed:                                                                           # a little board roof along the top
        for sgn, tilt in ((-1, 24), (1, -24)):
            cbox(S, "wood_dark", (0.24, 0.022, s1 - s0 + 0.2), (x + sgn * 0.1, h + 0.07, Z((s0 + s1) / 2)), euler(0, 0, tilt), chamfer=0.004, grain=2, rng=r)
        beam(S, "wood_dark", (x, h + 0.125, Z(s0 - 0.1)), (x, h + 0.125, Z(s1 + 0.1)), 0.05, 0.05, chamfer=0.006, rng=r)
    box_collider(x - 0.02, x + out * 0.14, 0, h, s0, s1)


def stake_row(side, s0, s1, h, seed, inset=0.3, gaps=0.3):
    """What is left of an older, lower fence, standing in the grass in front of the wall: split stakes of every height, leaning
    every way, with whole stretches gone and a rail still hanging where enough of them stand together."""
    r = np.random.default_rng(seed); s = s0; run = None
    def close(end):
        nonlocal run
        if run is not None and end - run > 0.55:
            x = side * (HALF - inset); y = float(lane_h(np.array(x), np.array(Z((run + end) / 2))))
            beam(S, "wood_dark", (x + side * 0.035, y + h * r.uniform(0.42, 0.55), Z(run - 0.05)), (x + side * 0.035, y + h * r.uniform(0.42, 0.55), Z(end + 0.05)), 0.03, 0.05, chamfer=0.004, rng=r)
            COLLIDE.append({"type": "box", "center": [round(x, 3), round(y + h * 0.45, 3), round(Z((run + end) / 2), 3)], "half": [0.05, round(h * 0.45, 3), round((end - run) / 2, 3)]})
        run = None
    while s < s1:
        if r.random() < gaps * 0.22: close(s); s += r.uniform(0.25, 1.0); continue
        if run is None: run = s
        w = r.uniform(0.045, 0.085); t = r.uniform(0.022, 0.04); ph = h * r.uniform(0.45, 1.12); x = side * (HALF - inset) + r.uniform(-0.03, 0.03)
        y = float(lane_h(np.array(x), np.array(Z(s))))
        cbox(S, "wood_weathered", (t, ph, w), (x, y - 0.06 + ph / 2, Z(s)), euler(r.uniform(-7, 7), r.uniform(-25, 25), r.uniform(-9, 9) - side * 2), chamfer=0.004, grain=1, rng=r)
        s += w + r.uniform(0.012, 0.07)
    close(s1)


# ------------------------------------------------------------------------------------------------ roofs
def eave(side, s0, s1, y, reach=0.75, back=2.6, pitch=23, seed=0, tiles=True):
    """The edge of a roof over the lane: rafters, a fascia, a deck, and rows of round tiles running down it. y: the top of the wall."""
    r = np.random.default_rng(seed); x = side * HALF; out = side; a = np.radians(pitch); L = s1 - s0
    lip = np.array([x - out * reach, y - np.tan(a) * reach]); top = np.array([x + out * back, y + np.tan(a) * back]); run = np.hypot(*(top - lip))
    tilt = euler(0, 0, out * pitch)                    # the roof climbs away from the lane
    for s in np.arange(s0 + 0.2, s1, 0.45):                                              # rafters under the eave
        beam(S, "wood_dark", (lip[0] + out * 0.05, lip[1] - 0.05, Z(s)), (x + out * 0.25, y + np.tan(a) * 0.25 - 0.07, Z(s)), 0.05, 0.07, chamfer=0.004, rng=r)
    beam(S, "wood_dark", (lip[0] + out * 0.02, lip[1] - 0.03, Z(s0 - 0.15)), (lip[0] + out * 0.02, lip[1] - 0.03, Z(s1 + 0.15)), 0.035, 0.11, chamfer=0.004, rng=r)      # fascia
    mid = (lip + top) / 2
    cbox(S, "roof_tile" if tiles else "wood_weathered", (run, 0.045, L + 0.3), (mid[0], mid[1] + 0.01, Z((s0 + s1) / 2)), tilt, chamfer=0.004, grain=0, rng=r)
    if tiles:
        for s in np.arange(s0 - 0.05, s1 + 0.1, 0.27):                                   # the rolls
            R = tilt @ rot_z(np.pi / 2)
            base = np.array([lip[0] - out * 0.015, lip[1] + 0.04, Z(s + r.uniform(-0.006, 0.006))])
            # a half-round laid along the slope: a lathe turned on its side
            lathe(S, "roof_tile", [(0.052, 0), (0.052, run + 0.02)], base, tilt @ rot_z(-out * np.pi / 2), n=8, rng=r, caps=(True, False))
            lathe(S, "roof_tile", [(0.0, -0.012), (0.058, -0.012), (0.062, 0.0), (0.058, 0.012)], base, tilt @ rot_z(-out * np.pi / 2), n=10, rng=r, caps=(False, False))      # the round end tile
    return lip


# ------------------------------------------------------------------------------------------------ walls
def timber_wall(side, s0, s1, h, bays, seed, wainscot=True):
    """A timber-framed wall with plaster between the posts. bays: [(width, what), ...] with what in plain | lattice | door | shutter | boards."""
    r = np.random.default_rng(seed); x = side * HALF; out = side; depth = 0.14
    cbox(S, "stone", (0.34, 0.22, s1 - s0 + 0.1), (x + out * 0.13, 0.09, Z((s0 + s1) / 2)), chamfer=0.02, grain=2, rng=r, tile=1.5)            # footing
    beam(S, "wood_dark", (x + out * 0.07, 0.275, Z(s0)), (x + out * 0.07, 0.275, Z(s1)), 0.15, 0.14, chamfer=0.008, rng=r)                      # sill
    beam(S, "wood_dark", (x + out * 0.07, h - 0.09, Z(s0 - 0.08)), (x + out * 0.07, h - 0.09, Z(s1 + 0.08)), 0.16, 0.18, chamfer=0.008, rng=r)   # top plate
    s = s0
    for i, (w, what) in enumerate(bays):
        a, b = s, s + w; mid = (a + b) / 2; y0, y1 = 0.35, h - 0.18
        cbox(S, "wood_dark", (0.13, y1 - y0, 0.13), (x + out * 0.065, (y0 + y1) / 2, Z(a)), chamfer=0.009, grain=1, rng=r)                         # post
        inner = x + out * 0.085                                                                                                              # the plane the infill sits on, behind the posts' faces
        if what == "door":
            cbox(S, "wood_dark", (0.05, 0.1, w - 0.13), (x + out * 0.05, 2.02, Z(mid)), chamfer=0.005, grain=2, rng=r)                           # lintel
            cbox(S, "plaster", (0.05, y1 - 2.07, w - 0.13), (inner, (2.07 + y1) / 2, Z(mid)), chamfer=0.002, grain=1, rng=r)
            dw = (w - 0.13) / 2                                                                                                              # two sliding leaves, one a hand's width open
            for k, (ds, dx) in enumerate(((a + 0.065 + dw / 2, 0.0), (b - 0.065 - dw / 2 + 0.11, 0.035))):
                cbox(S, "wood_weathered", (0.03, 1.66, dw), (inner + out * dx, 0.35 + 0.83, Z(ds)), chamfer=0.003, grain=1, rng=r)
                for yy in (0.42, 1.1, 1.92): cbox(S, "wood_dark", (0.04, 0.06, dw), (inner + out * dx - out * 0.012, yy, Z(ds)), chamfer=0.003, grain=2, rng=r)
                for zz in (-dw / 2 + 0.03, dw / 2 - 0.03): cbox(S, "wood_dark", (0.04, 1.66, 0.05), (inner + out * dx - out * 0.012, 0.35 + 0.83, Z(ds + zz)), chamfer=0.003, grain=1, rng=r)
        elif what == "lattice":
            cbox(S, "plaster", (0.05, 0.75, w - 0.13), (inner, y0 + 0.375, Z(mid)), chamfer=0.002, grain=1, rng=r)
            cbox(S, "plaster", (0.05, y1 - 2.05, w - 0.13), (inner, (2.05 + y1) / 2, Z(mid)), chamfer=0.002, grain=1, rng=r)
            cbox(S, "paper_dark", (0.02, 0.95, w - 0.2), (inner + out * 0.03, 1.575, Z(mid)), chamfer=0.001, grain=1, rng=r)                     # what is behind the slats
            for yy in (1.1, 2.05): cbox(S, "wood_dark", (0.07, 0.07, w - 0.13), (x + out * 0.045, yy, Z(mid)), chamfer=0.005, grain=2, rng=r)
            for zz in np.arange(a + 0.11, b - 0.09, 0.062): cbox(S, "wood_dark", (0.028, 0.9, 0.022), (x + out * 0.03, 1.575, Z(zz)), chamfer=0.002, grain=1, rng=r)
        elif what == "shutter":
            cbox(S, "plaster", (0.05, 0.6, w - 0.13), (inner, y0 + 0.3, Z(mid)), chamfer=0.002, grain=1, rng=r)
            cbox(S, "plaster", (0.05, y1 - 2.0, w - 0.13), (inner, (2.0 + y1) / 2, Z(mid)), chamfer=0.002, grain=1, rng=r)
            n = 7; bw = (w - 0.15) / n
            for k in range(n): cbox(S, "wood_weathered", (0.022, 1.05, bw - 0.004), (inner - out * 0.01, 1.475, Z(a + 0.075 + bw * (k + 0.5))), euler(0, 0, r.uniform(-0.5, 0.5)), chamfer=0.002, grain=1, rng=r)
            for yy in (1.05, 1.9): cbox(S, "wood_dark", (0.03, 0.05, w - 0.16), (inner - out * 0.03, yy, Z(mid)), chamfer=0.003, grain=2, rng=r)
        elif what == "boards":
            n = int(round((y1 - y0) / 0.19))
            for k in range(n): cbox(S, "wood_weathered", (0.02, (y1 - y0) / n + 0.012, w - 0.12), (inner - out * 0.004 * (k % 2), y0 + (y1 - y0) / n * (k + 0.5), Z(mid)), euler(0, 0, out * 3), chamfer=0.002, grain=2, rng=r)
        else:
            lo = 0.95 if wainscot else 0
            cbox(S, "plaster", (0.05, y1 - y0 - lo, w - 0.13), (inner, y0 + lo + (y1 - y0 - lo) / 2, Z(mid)), chamfer=0.002, grain=1, rng=r)
            if wainscot:
                for k in range(5): cbox(S, "wood_weathered", (0.02, 0.2, w - 0.12), (inner - out * (0.012 + 0.003 * (k % 2)), y0 + 0.095 + 0.19 * k, Z(mid)), euler(0, 0, out * 3), chamfer=0.002, grain=2, rng=r)
                cbox(S, "wood_dark", (0.035, 0.05, w - 0.12), (inner - out * 0.02, y0 + lo + 0.01, Z(mid)), chamfer=0.003, grain=2, rng=r)
            if what == "plain" and y1 - y0 - lo > 1.4: cbox(S, "wood_dark", (0.03, 0.09, w - 0.13), (inner - out * 0.012, y0 + lo + (y1 - y0 - lo) * 0.52, Z(mid)), chamfer=0.003, grain=2, rng=r)      # a tie rail across the plaster
        s = b
    cbox(S, "wood_dark", (0.13, h - 0.53, 0.13), (x + out * 0.065, 0.35 + (h - 0.53) / 2, Z(s1)), chamfer=0.009, grain=1, rng=r)
    box_collider(x - 0.01, x + out * 0.32, 0, h, s0, s1)


def storehouse(side, s0, s1, h, seed):
    """A fireproof store: thick plaster, a dark tiled base, one small barred window with a heavy shutter."""
    r = np.random.default_rng(seed); x = side * HALF; out = side
    cbox(S, "stone", (0.5, 0.3, s1 - s0 + 0.16), (x + out * 0.2, 0.13, Z((s0 + s1) / 2)), chamfer=0.03, grain=2, rng=r, tile=1.5)
    cbox(S, "tile_wall", (0.42, 0.95, s1 - s0), (x + out * 0.2, 0.3 + 0.475, Z((s0 + s1) / 2)), chamfer=0.012, grain=2, rng=r, tile=1.0)
    cbox(S, "plaster_white", (0.4, h - 1.25, s1 - s0 - 0.02), (x + out * 0.21, 1.25 + (h - 1.25) / 2, Z((s0 + s1) / 2)), chamfer=0.02, grain=1, rng=r)
    cbox(S, "plaster_white", (0.46, 0.12, s1 - s0 + 0.06), (x + out * 0.2, 1.3, Z((s0 + s1) / 2)), chamfer=0.03, grain=2, rng=r)                 # a moulding over the base
    ws = (s0 + s1) / 2 + 0.6                                                                                                                  # the window
    cbox(S, "paper_dark", (0.06, 0.62, 0.52), (x + out * 0.03, 2.55, Z(ws)), chamfer=0.002, grain=1, rng=r)
    for k in range(5): cyl(S, "iron", 0.011, 0.62, (x - out * 0.004, 2.24, Z(ws - 0.2 + 0.1 * k)), n=6, rng=r)
    for yy, hh in ((2.9, 0.1), (2.2, 0.1)): cbox(S, "plaster_white", (0.1, hh, 0.78), (x - out * 0.02, yy, Z(ws)), chamfer=0.02, grain=2, rng=r)
    cbox(S, "plaster_white", (0.09, 0.72, 0.5), (x - out * 0.05, 2.55, Z(ws + 0.56)), euler(0, side * 28, 0), chamfer=0.02, grain=1, rng=r)     # the shutter, swung open
    for dz in (-0.5, 0.0, 0.5): cbox(S, "iron", (0.05, 0.04, 0.05), (x - out * 0.02, 3.25, Z(ws + dz * 4)), chamfer=0.006, rng=r)                # hooks for what was once hung here
    box_collider(x - 0.03, x + out * 0.45, 0, h, s0, s1)


# ------------------------------------------------------------------------------------------------ lanterns
def paper_lantern(at, size=0.22, tall=0.34, seed=0, hang=0.18, lit=True, strength=1.0, group="lane"):
    """A paper lantern: a ribbed oval of paper between two dark caps, hung on a cord. at: the point it hangs from."""
    r = np.random.default_rng(seed); x, y, z = at; cy = y - hang - tall / 2
    prof = [(size * 0.45, -tall / 2)] + [(size * (0.45 + 0.55 * np.sin(np.pi * t)) * (1 + 0.035 * np.cos(t * 9 * TAU)), -tall / 2 + tall * t) for t in np.linspace(0.04, 0.96, 28)] + [(size * 0.45, tall / 2)]
    lathe(S, "paper_lit" if lit else "paper", prof, (x, cy, z), n=20, rng=r, tile=0.5, caps=(False, False))
    for sgn in (-1, 1): cyl(S, "wood_black", size * 0.47, 0.035, (x, cy + sgn * tall / 2 - (0.035 if sgn < 0 else 0), z), n=16, rng=r)
    cyl(S, "wood_black", 0.006, hang, (x, y - hang, z), n=5, rng=r)
    cyl(S, "wood_black", 0.004, 0.07, (x, cy - tall / 2 - 0.105, z), n=4, rng=r); cyl(S, "cloth_red", 0.02, 0.035, (x, cy - tall / 2 - 0.14, z), n=7, rng=r)      # a cord, a knot,
    cyl(S, "cloth_red", 0.026, 0.2 + 0.05 * r.random(), (x, cy - tall / 2 - 0.36, z), euler(r.uniform(-4, 4), 0, r.uniform(-4, 4)), n=8, r_top=0.014, rng=r)      # and a tassel that the damp has made heavy
    if lit: LAMPS.append({"pos": [round(x, 3), round(cy, 3), round(z, 3)], "kelvin": 2000, "range": 5.0, "strength": strength, "radius": round(size * 0.9, 3), "group": group})


def bracket_lantern(side, s, y, seed, reach=0.55, **kw):
    r = np.random.default_rng(seed); x = side * HALF
    beam(S, "wood_dark", (x + side * 0.05, y, Z(s)), (x - side * reach, y + 0.03, Z(s)), 0.05, 0.06, chamfer=0.005, rng=r)
    beam(S, "wood_dark", (x + side * 0.03, y - 0.32, Z(s)), (x - side * reach * 0.72, y - 0.02, Z(s)), 0.035, 0.04, chamfer=0.004, rng=r)
    paper_lantern((x - side * (reach - 0.06), y - 0.01, Z(s)), seed=seed, **kw)


def post_lantern(x, s, h, seed, arm=0.4, side=1, **kw):
    r = np.random.default_rng(seed)
    cbox(S, "wood_dark", (0.1, h, 0.1), (x, h / 2, Z(s)), euler(r.uniform(-1.5, 1.5), 0, r.uniform(-1.5, 1.5)), chamfer=0.009, grain=1, rng=r)
    beam(S, "wood_dark", (x, h - 0.08, Z(s)), (x - side * arm, h - 0.05, Z(s)), 0.05, 0.055, chamfer=0.005, rng=r)
    paper_lantern((x - side * (arm - 0.05), h - 0.08, Z(s)), seed=seed, **kw)
    COLLIDE.append({"type": "box", "center": [round(x, 3), round(h / 2, 3), round(Z(s), 3)], "half": [0.06, round(h / 2, 3), 0.06]})


# ------------------------------------------------------------------------------------------------ the steps and the gate
def stone_lantern(x, s, y, seed):
    r = np.random.default_rng(seed); R = euler(0, r.uniform(-8, 8), 0)
    cbox(S, "stone", (0.56, 0.16, 0.56), (x, y + 0.08, Z(s)), R, chamfer=0.025, rng=r, tile=1.0)
    lathe(S, "stone", [(0.13, 0), (0.105, 0.5), (0.12, 0.62)], (x, y + 0.16, Z(s)), n=10, rng=r, tile=1.0)
    cbox(S, "stone", (0.44, 0.07, 0.44), (x, y + 0.815, Z(s)), R, chamfer=0.02, rng=r, tile=1.0)
    for sx in (-1, 1):
        for sz in (-1, 1): cbox(S, "stone", (0.05, 0.24, 0.05), (x + sx * 0.14, y + 0.97, Z(s) + sz * 0.14), chamfer=0.008, rng=r, tile=1.0)
    cbox(S, "paper_lit", (0.2, 0.2, 0.2), (x, y + 0.97, Z(s)), chamfer=0.01, rng=r, tile=0.5)
    lathe(S, "stone", [(0.4, 0), (0.33, 0.05), (0.13, 0.2), (0.06, 0.24), (0.075, 0.3), (0.0, 0.36)], (x, y + 1.09, Z(s)), n=4, R=rot_y(np.pi / 4), rng=r, tile=1.0)
    LAMPS.append({"pos": [round(x, 3), round(y + 0.97, 3), round(Z(s), 3)], "kelvin": 2100, "range": 4.0, "strength": 0.55, "radius": 0.12, "group": "gate"})
    COLLIDE.append({"type": "box", "center": [round(x, 3), round(y + 0.7, 3), round(Z(s), 3)], "half": [0.28, 0.7, 0.28]})


def build_steps():
    r = np.random.default_rng(31); W = 2 * HALF + 0.2
    for i in range(STEP_N):
        s = LEN + i * STEP_RUN; y = i * STEP_RISE
        n = int(r.integers(2, 4)); cuts = np.sort(np.concatenate([[0, 1], r.uniform(0.25, 0.75, n - 1)])) * W - W / 2                      # each tread in two or three stones
        for a, b in zip(cuts[:-1], cuts[1:]):
            cbox(S, "stone", (b - a - 0.012, STEP_RISE + 0.5, STEP_RUN + 0.06), ((a + b) / 2 + r.uniform(-0.004, 0.004), y + STEP_RISE - (STEP_RISE + 0.5) / 2 + r.uniform(-0.006, 0.006), Z(s + STEP_RUN / 2) + r.uniform(-0.008, 0.008)),
                 euler(r.uniform(-0.8, 0.8), r.uniform(-0.6, 0.6), r.uniform(-0.8, 0.8)), chamfer=0.022, grain=0, rng=r, tile=1.2)
    for side in (-1, 1):                                                                 # retaining walls of fitted stone either side
        for i in range(7):
            s = LEN - 0.4 + i * 0.52; top = min(TOP + 0.5, max(0.5, (s - LEN + 0.6) / (STEP_N * STEP_RUN) * TOP + 0.75))
            for j in range(int(top / 0.36) + 1):
                hh = min(0.36, top - j * 0.36)
                if hh < 0.08: continue
                cbox(S, "stone", (0.42, hh - 0.012, 0.5), (side * (HALF + 0.36) + r.uniform(-0.015, 0.015), j * 0.36 + hh / 2, Z(s + 0.25 + (0.26 if j % 2 else 0))), euler(r.uniform(-1, 1), r.uniform(-2, 2), r.uniform(-1, 1)), chamfer=0.03, grain=2, rng=r, tile=1.2)
        box_collider(side * (HALF + 0.15), side * (HALF + 0.6), 0, TOP + 0.5, LEN - 0.4, LEN + 3.4)
        stone_lantern(side * (HALF + 0.38), LEN + STEP_N * STEP_RUN + 0.55, TOP, 40 + side)
    # walked on as a ramp: feet are put on the treads when the figure is drawn
    x = HALF + 0.1; s0, s1 = LEN - 0.02, LEN + STEP_N * STEP_RUN
    COLLIDE.append({"type": "hull", "points": [[-x, -0.3, Z(s0)], [x, -0.3, Z(s0)], [-x, 0.0, Z(s0)], [x, 0.0, Z(s0)], [-x, -0.3, Z(s1)], [x, -0.3, Z(s1)], [-x, TOP, Z(s1)], [x, TOP, Z(s1)]]})
    box_collider(-14, 14, TOP - 0.5, TOP, s1, 46)


def build_gate():
    """A roofed gate at the head of the steps: two heavy posts, a beam, a small tiled roof. Its doors are long gone."""
    r = np.random.default_rng(52); s = LEN + STEP_N * STEP_RUN + 1.5; y = TOP
    for side in (-1, 1):
        cbox(S, "stone", (0.5, 0.2, 0.5), (side * 1.55, y + 0.1, Z(s)), chamfer=0.03, rng=r, tile=1.0)
        cbox(S, "wood_dark", (0.24, 3.1, 0.24), (side * 1.55, y + 0.2 + 1.55, Z(s)), euler(0, 0, side * 0.6), chamfer=0.014, grain=1, rng=r)
        cbox(S, "wood_dark", (0.13, 2.2, 0.13), (side * 1.55, y + 0.2 + 1.1, Z(s + 0.75)), chamfer=0.009, grain=1, rng=r)                         # the back posts
        beam(S, "wood_dark", (side * 1.55, y + 2.1, Z(s)), (side * 1.55, y + 2.1, Z(s + 0.75)), 0.07, 0.1, chamfer=0.005, rng=r)
        COLLIDE.append({"type": "box", "center": [side * 1.55, round(y + 1.6, 3), round(Z(s), 3)], "half": [0.14, 1.6, 0.14]})
    beam(S, "wood_dark", (-2.15, y + 2.95, Z(s)), (2.15, y + 2.95, Z(s)), 0.2, 0.24, chamfer=0.012, rng=r)
    beam(S, "wood_dark", (-1.9, y + 2.55, Z(s)), (1.9, y + 2.55, Z(s)), 0.1, 0.16, chamfer=0.008, rng=r)
    for side in (-1, 1):                                                                 # the roof: two slopes, ridge along x
        mid = np.array([0.0, y + 3.42, Z(s) - side * 0.55])
        cbox(S, "roof_tile", (4.9, 0.05, 1.35), mid, euler(side * 26, 0, 0), chamfer=0.005, grain=2, rng=r)
        for xx in np.arange(-2.35, 2.36, 0.27):
            base = np.array([xx, y + 3.14, Z(s) - side * 1.14]); R = euler(side * 26, 0, 0) @ rot_x(-side * np.pi / 2)
            lathe(S, "roof_tile", [(0.052, 0), (0.052, 1.36)], base, R, n=8, rng=r, caps=(True, False))
    beam(S, "roof_tile", (-2.5, y + 3.74, Z(s)), (2.5, y + 3.74, Z(s)), 0.16, 0.16, chamfer=0.03, rng=r)
    for side in (-1, 1): paper_lantern((side * 1.05, y + 2.48, Z(s - 0.05)), size=0.2, tall=0.3, seed=60 + side, strength=0.8, group="gate")


# ------------------------------------------------------------------------------------------------ what was left behind
def barrel(x, s, seed, h=0.62, rr=0.27, lean=0.0):
    r = np.random.default_rng(seed); R = euler(lean, r.uniform(0, 360), 0); y = float(ground_h(np.array(x), np.array(Z(s))))
    prof = [(rr * 0.84, 0), (rr * 0.97, h * 0.25), (rr, h * 0.5), (rr * 0.97, h * 0.75), (rr * 0.86, h)]
    lathe(S, "wood_weathered", prof, (x, y, Z(s)), R, n=18, rng=r, tile=1.0)
    for t in (0.13, 0.42, 0.72, 0.93): cyl(S, "straw", rr * (0.9 + 0.1 * np.sin(np.pi * t)) + 0.006, 0.028, R @ np.array([0, h * t - 0.014, 0]) + np.array([x, y, Z(s)]), R, n=18, rng=r, tile=0.5)
    cyl(S, "wood_dark", rr * 0.8, 0.02, R @ np.array([0, h - 0.05, 0]) + np.array([x, y, Z(s)]), R, n=14, rng=r)
    COLLIDE.append({"type": "cylinder", "center": [round(x, 3), round(y + h / 2, 3), round(Z(s), 3)], "radius": round(rr, 3), "halfHeight": round(h / 2, 3)})


def crate(x, s, size, seed, yaw=0.0, y=None):
    r = np.random.default_rng(seed); w, h, d = size; y = float(ground_h(np.array(x), np.array(Z(s)))) if y is None else y; R = euler(0, yaw, 0)
    put = lambda sz, off, **kw: cbox(S, "wood_weathered", sz, R @ np.array(off) + np.array([x, y, Z(s)]), R, rng=r, **kw)
    n = max(3, int(round(h / 0.11)))
    for k in range(n):
        for sgn in (-1, 1):
            put((w, h / n - 0.006, 0.016), (0, h / n * (k + 0.5), sgn * (d / 2 - 0.008)), chamfer=0.002, grain=0)
            put((0.016, h / n - 0.006, d - 0.034), (sgn * (w / 2 - 0.008), h / n * (k + 0.5), 0), chamfer=0.002, grain=2)
    for sx in (-1, 1):
        for sz in (-1, 1): put((0.035, h + 0.01, 0.035), (sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02)), chamfer=0.003, grain=1)
    put((w - 0.02, 0.016, d - 0.02), (0, 0.012, 0), chamfer=0.002, grain=0)
    COLLIDE.append({"type": "box", "center": [round(x, 3), round(y + h / 2, 3), round(Z(s), 3)], "half": [round(w / 2, 3), round(h / 2, 3), round(d / 2, 3)], "yaw": yaw})


def jar(x, s, seed, k=1.0, mat="clay"):
    r = np.random.default_rng(seed); y = float(ground_h(np.array(x), np.array(Z(s))))
    prof = [(0.09 * k, 0), (0.19 * k, 0.1 * k), (0.235 * k, 0.26 * k), (0.2 * k, 0.42 * k), (0.12 * k, 0.5 * k), (0.135 * k, 0.55 * k), (0.11 * k, 0.56 * k)]
    lathe(S, mat, prof, (x, y, Z(s)), euler(r.uniform(-2, 2), r.uniform(0, 360), r.uniform(-2, 2)), n=16, rng=r, tile=1.0)
    COLLIDE.append({"type": "cylinder", "center": [round(x, 3), round(y + 0.28 * k, 3), round(Z(s), 3)], "radius": round(0.22 * k, 3), "halfHeight": round(0.28 * k, 3)})


def firewood(side, s0, s1, h, seed):
    r = np.random.default_rng(seed); x = side * (HALF - 0.24)
    for row in range(int(h / 0.105)):
        for s in np.arange(s0 + (0.05 if row % 2 else 0), s1, 0.105):
            rr = r.uniform(0.04, 0.055)
            lathe(S, "wood_log", [(rr, 0), (rr * r.uniform(0.9, 1.05), 0.42)], (x + side * 0.21, 0.07 + row * 0.1 + r.uniform(-0.006, 0.006), Z(s + r.uniform(-0.01, 0.01))), rot_z(side * np.pi / 2) @ rot_y(r.uniform(0, 6)), n=7, rng=r, tile=0.6)
    for s in (s0 - 0.04, s1 + 0.02): cbox(S, "wood_dark", (0.05, h + 0.15, 0.05), (x - side * 0.2, (h + 0.15) / 2, Z(s)), chamfer=0.004, grain=1, rng=r)
    box_collider(x - 0.22, x + 0.22, 0, h, s0, s1)


def handcart(x, s, seed, yaw=14.0):
    """A two-wheeled handcart left where it stopped, its shafts down in the dirt."""
    r = np.random.default_rng(seed); y = float(ground_h(np.array(x), np.array(Z(s)))); R = euler(-9, yaw, 2.5); O = np.array([x, y + 0.5, Z(s)])
    put = lambda mat, sz, off, rot=None, **kw: cbox(S, mat, sz, R @ np.array(off) + O, R if rot is None else R @ rot, rng=r, **kw)
    for k in range(7): put("wood_weathered", (0.125, 0.025, 1.5), (-0.39 + 0.13 * k, 0.07, 0), chamfer=0.003, grain=2)                         # the bed
    for sx in (-1, 1):
        put("wood_dark", (0.06, 0.08, 2.5), (sx * 0.43, 0.02, 0.45), chamfer=0.006, grain=2)                                                  # the shafts run forward to the handle
        for zz in (-0.6, 0.0, 0.6): put("wood_dark", (0.045, 0.3, 0.045), (sx * 0.43, 0.22, zz), chamfer=0.004, grain=1)
        put("wood_weathered", (0.02, 0.2, 1.5), (sx * 0.43, 0.24, 0), chamfer=0.003, grain=2)
        # a wheel: rim in arcs, twelve spokes, a hub
        C = R @ np.array([sx * 0.56, -0.02, -0.1]) + O; Rw = R @ rot_z(np.pi / 2)
        lathe(S, "wood_dark", [(0.44, -0.03), (0.47, -0.03), (0.47, 0.03), (0.44, 0.03), (0.44, -0.03)], C, Rw, n=28, rng=r, caps=(False, False), tile=1.0)
        lathe(S, "iron", [(0.471, -0.032), (0.478, -0.032), (0.478, 0.032), (0.471, 0.032)], C, Rw, n=28, rng=r, caps=(False, False), tile=0.5)
        lathe(S, "wood_dark", [(0.06, -0.07), (0.075, -0.03), (0.075, 0.03), (0.06, 0.07)], C, Rw, n=10, rng=r, tile=0.5)
        for k in range(12):
            a = k / 12 * TAU; d = R @ np.array([0, np.cos(a), np.sin(a)])
            beam(S, "wood_dark", C + d * 0.07, C + d * 0.445, 0.028, 0.04, chamfer=0.003, rng=r)
    put("wood_dark", (0.92, 0.05, 0.05), (0, 0.02, 1.68), chamfer=0.006, grain=0)                                                             # the handle bar
    put("wood_dark", (0.9, 0.06, 0.07), (0, -0.01, -0.1), chamfer=0.006, grain=0)                                                             # the axle tree
    COLLIDE.append({"type": "box", "center": [round(x, 3), round(y + 0.45, 3), round(Z(s), 3)], "half": [0.62, 0.45, 0.95], "yaw": yaw})


def noren(side, s, w, seed):
    """A door curtain in two panels, faded, one corner caught up."""
    r = np.random.default_rng(seed); x = side * (HALF - 0.012)
    cyl(S, "bamboo", 0.014, w + 0.16, (x, 2.0, Z(s - w / 2 - 0.08)), rot_x(-np.pi / 2), n=6, rng=r)
    for k in range(2):
        a = s - w / 2 + k * w / 2 + 0.012; ww = w / 2 - 0.024
        fold = lambda u, v, k=k: 0.018 * np.sin(u * 9 + k * 2 + v * 3) * v + 0.03 * v * v * np.sin(u * 3.1 + k)
        sheet(S, "cloth_indigo", (x - side * 0.004, 1.99, Z(a)), (0, 0, -ww), (0, -0.92 + 0.08 * k, 0), 10, 14, offset=lambda u, v: side * fold(u, v), tile=0.5, shade=0.4 + 0.2 * k)


def ladder(x, s, seed):
    r = np.random.default_rng(seed); y = float(ground_h(np.array(x), np.array(Z(s)))); R = euler(-86, 24, 3); O = np.array([x, y + 0.06, Z(s)])
    for sx in (-1, 1): cbox(S, "wood_weathered", (0.05, 2.6, 0.035), R @ np.array([sx * 0.2, 1.3, 0]) + O, R, chamfer=0.004, grain=1, rng=r)
    for k in range(8):
        if k == 5: continue                                                              # one rung is gone
        cbox(S, "wood_weathered", (0.42, 0.03, 0.03), R @ np.array([0, 0.25 + 0.3 * k, 0]) + O, R, chamfer=0.004, grain=0, rng=r)


def signboard(side, s, y, seed):
    r = np.random.default_rng(seed); x = side * HALF
    beam(S, "iron", (x + side * 0.03, y + 0.42, Z(s)), (x - side * 0.6, y + 0.42, Z(s)), 0.018, 0.018, chamfer=0.003, rng=r)
    for dz in (-0.0,): cbox(S, "wood_weathered", (0.42, 0.62, 0.028), (x - side * 0.34, y + 0.06, Z(s)), euler(0, 0, 2.5), chamfer=0.004, grain=1, rng=r)
    for dx in (0.18, 0.5): cyl(S, "iron", 0.004, 0.07, (x - side * dx, y + 0.36, Z(s)), n=4, rng=r)


def tree(x, s, seed, h=7.5, rr=0.34):
    """A big old trunk standing behind a fence: it is the trunk and the first boughs that are seen from the lane."""
    r = np.random.default_rng(seed); y = float(ground_h(np.array(x), np.array(Z(s))))
    prof = [(rr * 1.7, -0.2), (rr * 1.25, 0.25), (rr * 1.05, 0.9), (rr, 2.2), (rr * 0.9, 4.0), (rr * 0.7, h * 0.8), (rr * 0.45, h)]
    lathe(S, "bark", prof, (x, y, Z(s)), euler(r.uniform(-3, 3), r.uniform(0, 360), r.uniform(-3, 3)), n=14, rng=r, tile=1.0, squash=(1.0, 0.92))
    for k in range(5):
        a = r.uniform(0, TAU); y0 = r.uniform(2.8, h * 0.8); L = r.uniform(1.6, 3.2); d = np.array([np.cos(a), r.uniform(0.25, 0.6), np.sin(a)]); d /= np.linalg.norm(d)
        base = np.array([x, y + y0, Z(s)]); R = np.linalg.qr(np.stack([np.cross(d, [0, 0, 1.0]), d, np.cross(np.cross(d, [0, 0, 1.0]), d)], 1))[0]
        if np.dot(R[:, 1], d) < 0: R[:, 1] *= -1
        lathe(S, "bark", [(0.11, 0), (0.08, L * 0.5), (0.035, L)], base, R, n=7, rng=r, tile=1.0)
    COLLIDE.append({"type": "cylinder", "center": [round(x, 3), round(y + 2, 3), round(Z(s), 3)], "radius": round(rr * 1.1, 3), "halfHeight": 2.0})
    # the crown: a few masses of leaf. The bake shades the lane with them; the page hangs leaves in the same places.
    for k in range(4):
        a = r.uniform(0, TAU); d = r.uniform(0.4, 1.7) * (0 if k == 0 else 1); rx = r.uniform(1.9, 2.9) * (1.15 if k == 0 else 0.85)
        CANOPY.append({"center": [round(x + np.cos(a) * d, 3), round(y + h * (0.86 if k == 0 else r.uniform(0.66, 0.9)), 3), round(Z(s) + np.sin(a) * d, 3)], "radii": [round(rx, 3), round(rx * r.uniform(0.5, 0.68), 3), round(rx * r.uniform(0.85, 1.1), 3)], "seed": int(seed * 10 + k)})


def cedar(x, s, seed, h=18.0):
    """A tall cedar, the kind planted round a village and left: a straight bare trunk and a narrow crown of drooping tiers. They
    stand beyond everything else, and it is the mist that draws them."""
    r = np.random.default_rng(seed); z = Z(s); y = float(ground_h(np.array(x), np.array(z))); rr = h * 0.014
    lathe(S, "bark", [(rr * 1.5, -0.3), (rr, 1.0), (rr * 0.8, h * 0.45), (rr * 0.3, h * 0.9)], (x, y, z), euler(r.uniform(-2, 2), r.uniform(0, 360), r.uniform(-2, 2)), n=7, rng=r, tile=1.5)
    base = h * r.uniform(0.3, 0.44); n = 7
    for k in range(n):
        t = k / (n - 1); yy = base + (h - base) * 0.86 * t ** 0.9; rad = h * 0.13 * (1 - t) ** 0.8 + 0.35; tall = (h - base) / n * 1.9
        lathe(S, "needle", [(rad, 0), (rad * 0.62, tall * 0.3), (rad * 0.22, tall * 0.8), (0.03, tall)], (x + r.uniform(-0.15, 0.15), y + yy, z + r.uniform(-0.15, 0.15)),
              euler(r.uniform(-5, 5), r.uniform(0, 360), r.uniform(-5, 5)), n=8, rng=r, tile=2.0, squash=(r.uniform(0.85, 1.1), r.uniform(0.85, 1.1)), caps=(True, False))
    COLLIDE.append({"type": "cylinder", "center": [round(x, 3), round(y + 2, 3), round(z, 3)], "radius": round(rr * 1.2, 3), "halfHeight": 2.0})


def flagstones(seed=501):
    """Flat stones trodden into the middle of the lane: a path laid when the village was kept, sunk and parted since."""
    r = np.random.default_rng(seed); s = -4.6; x = 0.0
    while s < LEN - 0.35:
        x = float(np.clip(x + r.uniform(-0.16, 0.16), -0.42, 0.42)); w = r.uniform(0.34, 0.62); d = r.uniform(0.3, 0.5)
        for dx in ((0.0,) if r.random() < 0.6 else (-0.33, 0.33)):
            ww = w * (1.0 if dx == 0 else 0.72); xx = x + dx * (1 + r.uniform(-0.15, 0.15)); ss = s + r.uniform(-0.04, 0.04)
            if any(((xx - px) / (rx + 0.12)) ** 2 + ((ss - ps) / (rs + 0.12)) ** 2 < 1 for px, ps, rx, rs, _ in PUDDLE_AT): continue          # none in the standing water
            y = float(lane_h(np.array(xx), np.array(Z(ss))))
            rock(S, "stone", (ww, 0.09, d), (xx, y + 0.008, Z(ss)), r, R=euler(180 + r.uniform(-2.5, 2.5), r.uniform(0, 360), r.uniform(-2.5, 2.5)), level=2 if s < 11 else 1, rough=0.14, tile=1.5, flat_base=0.12)      # (turned over: the flat of it up)
        s += d + r.uniform(0.04, 0.3) + (r.uniform(0.4, 1.2) if r.random() < 0.12 else 0)


def ivy(side, s, y, seed, reach=1.0, tall=0.6, each=700, x=None):
    """Ivy over a fence or up a wall: only where it is and how much; the page hangs the leaves."""
    IVY.append({"center": [round(side * HALF if x is None else x, 3), round(y, 3), round(Z(s), 3)], "radii": [0.11, round(tall, 3), round(reach, 3)], "seed": int(seed), "each": int(each * 1.9), "size": 0.27})


def far_house(x, s, w, d, h, seed, lit=(), y=None, face=1):
    """A house seen only through the mist: walls, a roof, and a window or two with a light left burning. face: +1 its lit side looks
    back down the lane, -1 the other way."""
    r = np.random.default_rng(seed); y = TOP if y is None else y
    cbox(S, "wood_dark", (w, h, d), (x, y + h / 2, Z(s)), chamfer=0.03, grain=1, rng=r, tile=3.0)
    for sgn in (-1, 1): cbox(S, "roof_tile", (w + 1.0, 0.08, d * 0.62), (x, y + h + d * 0.13, Z(s) + sgn * d * 0.27), euler(-sgn * 27, 0, 0), chamfer=0.01, grain=2, rng=r, tile=3.0)
    for (dx, dy, ww, hh) in lit:
        zf = Z(s) + face * (d / 2 + 0.02); cbox(S, "window_lit", (ww, hh, 0.04), (x + dx, y + dy, zf), chamfer=0.004, rng=r, tile=0.5)
        # seen from close to it is a paper window in a wooden frame, not a square of light: a frame, a rail, two mullions, a sill
        zb = zf + face * 0.03
        for sx in (-1, 1): cbox(S, "wood_black", (0.05, hh + 0.1, 0.05), (x + dx + sx * (ww / 2 + 0.02), y + dy, zb), chamfer=0.004, grain=1, rng=r)
        for sy in (-1, 1): cbox(S, "wood_black", (ww + 0.14, 0.05, 0.06), (x + dx, y + dy + sy * (hh / 2 + 0.02), zb + face * (0.012 if sy < 0 else 0)), chamfer=0.004, grain=0, rng=r)
        cbox(S, "wood_black", (ww, 0.022, 0.03), (x + dx, y + dy + hh * 0.12, zb), chamfer=0.002, grain=0, rng=r)
        for k in (1, 2): cbox(S, "wood_black", (0.02, hh, 0.03), (x + dx - ww / 2 + ww * k / 3, y + dy, zb), chamfer=0.002, grain=1, rng=r)
    COLLIDE.append({"type": "box", "center": [round(x, 3), round(y + h / 2, 3), round(Z(s), 3)], "half": [round(w / 2, 3), round(h / 2, 3), round(d / 2, 3)]})


# ------------------------------------------------------------------------------------------------ putting it together
def build():
    build_ground()
    # left side
    timber_wall(-1, -5.0, 6.0, 3.6, [(2, "plain"), (1, "lattice"), (2, "plain"), (2, "door"), (1, "lattice"), (2, "plain"), (1, "boards")], 101)
    eave(-1, -5.0, 6.0, 3.6, seed=102)
    noren(-1, 1.0, 1.74, 103)
    plank_fence(-1, 6.0, 12.0, 2.15, 110, roofed=False, broken=((8.6, 9.3),), ragged=0.2)
    stake_row(-1, 6.3, 11.7, 0.95, 113, gaps=0.3); ivy(-1, 7.3, 1.75, 114, reach=1.0, tall=0.5); ivy(-1, 10.9, 1.25, 115, reach=0.7, tall=0.95)
    tree(-3.2, 9.6, 111); tree(-4.6, 6.4, 112, h=6.5, rr=0.27)
    storehouse(-1, 12.0, 20.0, 3.9, 120)
    eave(-1, 12.0, 20.0, 3.9, reach=0.45, back=2.0, pitch=26, seed=121)
    ivy(-1, 12.55, 1.9, 122, reach=0.5, tall=1.5, each=900, x=-(HALF - 0.04))
    # right side
    plank_fence(1, -5.0, 5.0, 2.0, 130, broken=((1.7, 2.9),), ragged=0.24)
    stake_row(1, 2.6, 4.8, 0.9, 132, gaps=0.2); ivy(1, 3.9, 1.5, 133, reach=1.0, tall=0.6, each=800)
    tree(3.4, 1.2, 131, h=8.0, rr=0.38)
    timber_wall(1, 5.0, 13.0, 3.25, [(2, "shutter"), (1, "plain"), (2, "boards"), (1, "plain"), (2, "shutter")], 140)
    eave(1, 5.0, 13.0, 3.25, reach=0.85, seed=141)
    firewood(1, 5.5, 7.3, 0.85, 142)
    signboard(1, 8.3, 2.45, 143)
    plank_fence(1, 13.0, 20.0, 2.3, 150, roofed=True)
    stake_row(1, 13.4, 19.6, 0.85, 152, gaps=0.4); ivy(1, 15.2, 2.2, 153, reach=1.3, tall=0.4, each=800); ivy(1, 18.6, 1.4, 154, reach=0.6, tall=0.9, each=500)
    tree(4.0, 16.5, 151, h=7.0, rr=0.3)
    # the far end
    build_steps(); build_gate()
    far_house(-4.6, 31.5, 6.0, 5.0, 3.4, 201, lit=((-1.2, 1.7, 0.9, 0.7), (1.4, 1.7, 0.6, 0.7)))
    far_house(4.9, 30.0, 5.4, 4.6, 3.1, 202, lit=((0.6, 1.6, 0.8, 0.6),))
    far_house(0.3, 39.0, 7.5, 5.5, 4.6, 203, lit=((-2.0, 3.1, 0.8, 0.6), (0.2, 1.7, 0.7, 0.9), (2.3, 3.1, 0.8, 0.6)))
    far_house(-9.5, 37.0, 5.0, 5.0, 3.8, 204); far_house(10.2, 36.0, 5.5, 5.0, 3.6, 205, lit=((-1.0, 1.8, 0.7, 0.6),))
    far_house(-5.2, -11.5, 6.0, 5.0, 3.5, 206, y=0.0, face=-1); far_house(4.6, -13.0, 5.5, 5.0, 3.3, 207, y=0.0, face=-1, lit=((0.8, 1.6, 0.7, 0.6),))      # and behind, so turning round shows a village too
    tree(-1.2, -9.5, 208, h=7.5, rr=0.32)
    # the cedars: a belt of them beyond the far houses, more down each side, a few behind
    rc = np.random.default_rng(600)
    for i, x in enumerate(np.arange(-13.0, 13.1, 2.35)): cedar(float(x + rc.uniform(-0.7, 0.7)), float(rc.uniform(41.0, 45.0)), 601 + i, h=float(rc.uniform(15, 22)))
    for i, (x, s) in enumerate(((-12.6, 34.5), (12.9, 33.0), (-7.4, 43.5), (7.9, 44.2))): cedar(x, s, 620 + i, h=float(rc.uniform(16, 21)))
    for i, s in enumerate(np.arange(-2.0, 29.0, 4.4)):
        for side in (-1, 1): cedar(float(side * rc.uniform(8.6, 13.0)), float(s + rc.uniform(-1.4, 1.4)), 630 + 2 * i + (side > 0), h=float(rc.uniform(13, 20)))
    for i, (x, s) in enumerate(((-10.5, -12.0), (11.0, -10.5), (-8.0, -15.5), (8.4, -15.0))): cedar(x, s, 660 + i, h=float(rc.uniform(14, 19)))
    flagstones()
    # lanterns down the lane (the two on the gate and the two stone ones are made with them)
    bracket_lantern(-1, 2.9, 2.62, 301); bracket_lantern(1, 6.4, 2.58, 302, reach=0.6)
    post_lantern(-1.52, 9.9, 2.75, 303, arm=0.42, side=-1)
    bracket_lantern(1, 12.6, 2.5, 304, reach=0.5); bracket_lantern(-1, 16.2, 2.85, 305, reach=0.5, size=0.2)
    # what was left behind
    barrel(-1.38, 3.7, 401); barrel(-1.3, 4.35, 402, h=0.56, rr=0.24); barrel(-1.05, 4.0, 403, h=0.3, rr=0.2, lean=86)
    handcart(0.92, 9.4, 410)
    crate(-1.32, 13.3, (0.62, 0.46, 0.5), 420, yaw=6); crate(-1.28, 13.95, (0.5, 0.4, 0.44), 421, yaw=-9); crate(-1.3, 13.4, (0.46, 0.36, 0.42), 422, yaw=21, y=0.47)
    jar(-1.25, 14.8, 430, 1.0); jar(-1.1, 15.35, 431, 0.72, "clay_dark"); jar(1.3, 13.8, 432, 0.85)
    ladder(1.05, 16.6, 440)
    # grass (blades to a square metre, before patchiness thins it; height in metres): thick and tall against the walls, thinning towards
    # where feet and wheels go; a little on the crown between the ruts; the yards and the far ground left to grow
    for side in (-1, 1):
        GRASS.append({"x0": side * (HALF - 0.03), "x1": side * (HALF - 0.46), "z0": Z(LEN), "z1": Z(-5), "density": 2800, "height": [0.28, 0.82]})
        GRASS.append({"x0": side * (HALF - 0.46), "x1": side * (HALF - 0.98), "z0": Z(LEN), "z1": Z(-5), "density": 1300, "height": [0.14, 0.46]})
        GRASS.append({"x0": side * (HALF + 0.4), "x1": side * 4.9, "z0": Z(LEN), "z1": Z(-5), "density": 170, "height": [0.3, 0.95]})      # as much of each yard as can be seen over a fence or through one
    GRASS.append({"x0": -0.3, "x1": 0.3, "z0": Z(LEN - 0.5), "z1": Z(-4), "density": 260, "height": [0.07, 0.24]})
    GRASS.append({"x0": -6, "x1": 6, "z0": Z(30), "z1": Z(LEN + STEP_N * STEP_RUN + 0.4), "density": 80, "height": [0.2, 0.6]})
    GRASS.append({"x0": -6, "x1": 6, "z0": Z(-5.3), "z1": Z(-11), "density": 110, "height": [0.25, 0.8]})


def paint(A):
    """The masks, from where each vertex is and which way it faces: R dirt, G moss, A wetness. (B is each piece's own shade.)"""
    for mat, m in A.items():
        P, N, C = m["position"], m["normal"], m["color"]
        s = -P[:, 2]; ground = np.where(s > LEN + STEP_N * STEP_RUN, TOP, np.where(s > LEN, np.clip((s - LEN) / (STEP_N * STEP_RUN), 0, 1) * TOP, 0)); y = P[:, 1] - ground
        low = waves(P[:, 0] * 0.7 + P[:, 1], P[:, 2] * 0.7, 11, 3, 1.0) * 0.5 + 0.5; fine = waves(P[:, 0] * 4, P[:, 2] * 4 + P[:, 1] * 4, 12, 3, 1.0) * 0.5 + 0.5
        dirt = np.clip(1 - y / 0.55, 0, 1) ** 1.5 * (0.55 + 0.45 * fine) + 0.12 * low
        moss = np.clip(N[:, 1], 0, 1) ** 0.7 * np.clip(low * 1.6 - 0.45, 0, 1) * (0.35 + 0.65 * np.clip(1 - y / 4.5, 0, 1)) + np.clip(1 - y / 0.3, 0, 1) * 0.45 * low
        wet = np.zeros(len(P))
        if mat == "earth": wet = np.where((s < LEN) & (np.abs(P[:, 0]) < LANE_X), np.clip((-0.012 - P[:, 1]) / 0.022, 0, 1), 0); moss = np.clip((np.abs(P[:, 0]) - 1.15) / 0.5, 0, 1) * low * 0.8 * (np.abs(P[:, 0]) < HALF + 0.2) + 0.25 * low * (np.abs(P[:, 0]) >= HALF + 0.2); dirt = 0.3 + 0.4 * fine
        if mat in ("paper_lit", "paper", "cloth_indigo", "cloth_red", "iron"): moss = moss * 0
        C[:, 0] = np.clip(dirt, 0, 1); C[:, 1] = np.clip(moss, 0, 1); C[:, 3] = np.clip(wet, 0, 1)


def heights(step=0.25):
    """How high the lane's ground is, on a grid, in millimetres: for whatever is planted in it or steps on it."""
    xs = np.arange(-LANE_X, LANE_X + 1e-6, step); zs = np.arange(Z(LEN), 5.0 + 1e-6, step); X, Zz = np.meshgrid(xs, zs, indexing="xy")
    return {"x0": float(xs[0]), "z0": float(zs[0]), "step": step, "nx": len(xs), "nz": len(zs), "mm": np.rint(lane_h(X, Zz) * 1000).astype(int).ravel().tolist()}


def toward(azimuth, elevation):
    """A direction: azimuth in degrees from straight down the lane (-z), positive to the left; elevation above the horizon."""
    a, e = np.radians(azimuth), np.radians(elevation)
    return [round(float(v), 4) for v in (-np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e))]


LIGHT = {
    "env": {"file": "sky.hdr", "intensity": 0.45},                                  # the overcast sky, as light and as reflections
    "sun": {"toward": toward(25, 24), "kelvin": 7000, "intensity": 1.6, "angle": 8},  # the key: low, cool, from ahead and to the left
    "lamp": {"kelvin": 2100, "candela": 1.5, "range": 5.0},                           # a paper lantern (each lamp scales this by its strength)
    "window": {"kelvin": 2300, "radiance": 3.0},                                      # a lit window far off
    "fog": {"color": [0.165, 0.248, 0.27], "sun": [0.16, 0.13, 0.09]},                  # the mist's own colour, and how much brighter it is looking towards the sun
    "exposure": 1.2,
}


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "build"; os.makedirs(out, exist_ok=True)
    build(); A = S.arrays(); paint(A)
    np.savez_compressed(os.path.join(out, "alley.npz"), **{f"{mat}/{k}": v for mat, m in A.items() for k, v in m.items()})
    side = {"colliders": COLLIDE, "lamps": LAMPS, "grass": GRASS, "puddles": PUDDLES, "canopy": CANOPY, "ivy": IVY, "light": LIGHT,
            "steps": {"foot": Z(LEN), "run": STEP_RUN, "rise": STEP_RISE, "n": STEP_N},
            "heights": heights(),
            "hero": {"pos": [0.0, 0.0, Z(4.6)], "yaw": 180},
            "shots": {"1": {"eye": [0.4, 1.5, Z(1.4)], "target": [0.05, 1.32, Z(14)], "fov": 40}, "2": {"eye": [-0.6, 1.2, Z(10.5)], "target": [0.4, 1.5, Z(21)], "fov": 40}, "3": {"eye": [1.1, 2.6, Z(-2.5)], "target": [-0.3, 1.0, Z(9)], "fov": 40},
                      "4": {"eye": [-1.25, 1.55, Z(5.6)], "target": [1.75, 1.35, Z(9.4)], "fov": 40}},          # (4: one section of wall, for the baked-against-dynamic comparison)
            "bounds": {"min": [-14, -0.5, Z(46)], "max": [14, 9, Z(-17)]},
            "ground": {"x": [-14, 14], "z": [Z(46), Z(-17)], "lane": LANE_X, "steps": [Z(LEN + STEP_N * STEP_RUN), Z(LEN)], "top": TOP}}
    json.dump(side, open(os.path.join(out, "side.json"), "w"), indent=1)
    tris = {mat: len(m["index"]) for mat, m in A.items()}
    print(f"{sum(tris.values())} triangles, {sum(len(m['position']) for m in A.values())} vertices in {len(A)} materials; {len(COLLIDE)} colliders, {len(LAMPS)} lamps")
    print("  " + ", ".join(f"{k} {v}" for k, v in sorted(tris.items(), key=lambda kv: -kv[1])))
