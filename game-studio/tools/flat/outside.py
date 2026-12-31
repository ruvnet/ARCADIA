"""What stands round the flat: the rest of its own building below the cut, and the roofs of the town across the streets on every
side. Seen from above and through haze, so it is built plainly: walls, slates, chimneys, a few lit windows.
"""
import numpy as np
from kit import *
from kit import S, COLLIDE, LAMPS, rng

PI = np.pi


def pane(axis, at, a0, a1, y0, y1, out, lit=False, stone=True):
    """A window stuck on a wall's outer face: axis as for walls; at: the face; out: +1 or -1, the way the face looks."""
    d = 0.05; m = "window_lit" if lit else "window_dark"
    def piece(mat, lo, hi, ya, yb, depth, off=0.0):
        c = at + out * (off + depth / 2)
        if axis == "x": slab(mat, (hi - lo, yb - ya, depth), ((lo + hi) / 2, (ya + yb) / 2, c))
        else: slab(mat, (depth, yb - ya, hi - lo), (c, (ya + yb) / 2, (lo + hi) / 2))
    piece(m, a0, a1, y0, y1, 0.012)
    piece("trim_far", a0 - 0.04, a0 + 0.03, y0, y1, d); piece("trim_far", a1 - 0.03, a1 + 0.04, y0, y1, d); piece("trim_far", a0, a1, y1 - 0.04, y1 + 0.03, d); piece("trim_far", a0, a1, (y0 + y1) / 2 - 0.02, (y0 + y1) / 2 + 0.02, d * 0.8)
    piece("trim_far", (a0 + a1) / 2 - 0.015, (a0 + a1) / 2 + 0.015, y0, y1, d * 0.7)
    if stone: piece("stone", a0 - 0.1, a1 + 0.1, y0 - 0.08, y0, 0.12); piece("stone", a0 - 0.08, a1 + 0.08, y1 + 0.03, y1 + 0.2, 0.03)


def facade(axis, at, a0, a1, y0, y1, out, bays, storeys, lit=(), mat="brick", top=0.0):
    """The face of a building below a level: brick from y0 up to y1, a window to each bay on each storey (3 m to a storey,
    counted down from `top`), a band of stone at each floor. lit: (storey, bay) pairs whose windows glow."""
    if axis == "x": quad(mat, [(a0, y0, at), (a1, y0, at), (a1, y1, at), (a0, y1, at)], (0, 0, out), 1.8)
    else: quad(mat, [(at, y0, a0), (at, y0, a1), (at, y1, a1), (at, y1, a0)], (out, 0, 0), 1.8)
    bw = (a1 - a0) / bays
    for s in range(storeys):
        fy = top - 3.0 * (s + 1)
        if fy + 0.75 < y0: break
        c = at + out * 0.03
        if axis == "x": cbox(S, "stone", (a1 - a0 + 0.06, 0.16, 0.06), ((a0 + a1) / 2, fy + 2.92, c), chamfer=0.01, rng=rng, tile=1.0)
        else: cbox(S, "stone", (0.06, 0.16, a1 - a0 + 0.06), (c, fy + 2.92, (a0 + a1) / 2), chamfer=0.01, rng=rng, tile=1.0)
        for b in range(bays):
            m = a0 + bw * (b + 0.5); pane(axis, at, m - 0.55, m + 0.55, fy + 0.8, fy + 2.3, out, lit=(s, b) in lit)


def own_building(X0, X1, Z0, Z1, t, depth=12.0):
    """The storeys under the flat and its stair: the south and east faces, which the camera sees, and plain walls on the other
    two. X0..X1, Z0..Z1: the inner faces of the building's outer walls on the top floor; t: how thick those are."""
    facade("x", Z1 + t, X0 - t, X1 + t, -depth, 0.0, +1, bays=8, storeys=3, lit=((0, 1), (0, 4), (1, 2), (1, 6), (2, 0), (2, 5)))
    facade("z", X1 + t, Z0 - t, Z1 + t, -depth, 0.0, +1, bays=5, storeys=3, lit=((0, 3), (1, 0), (1, 1), (2, 4)))
    quad("brick", [(X0 - t, -depth, Z0 - t), (X1 + t, -depth, Z0 - t), (X1 + t, 0, Z0 - t), (X0 - t, 0, Z0 - t)], (0, 0, -1), 1.8)
    quad("brick", [(X0 - t, -depth, Z0 - t), (X0 - t, -depth, Z1 + t), (X0 - t, 0, Z1 + t), (X0 - t, 0, Z0 - t)], (-1, 0, 0), 1.8)
    # a band of stone at the flat's own floor, and a rainwater pipe down the corner
    cbox(S, "stone", (X1 - X0 + 2 * t + 0.1, 0.2, 0.08), ((X0 + X1) / 2, -0.12, Z1 + t + 0.03), chamfer=0.012, rng=rng, tile=1.0)
    cbox(S, "stone", (0.08, 0.2, Z1 - Z0 + 2 * t + 0.1), (X1 + t + 0.03, -0.12, (Z0 + Z1) / 2), chamfer=0.012, rng=rng, tile=1.0)
    cyl(S, "iron_far", 0.05, depth + 1.0, (X1 + t + 0.09, -depth, Z1 + t - 0.5), n=8, tile=1.0, rng=rng)
    for y in (-2.0, -5.0, -8.0): slab("iron_far", (0.16, 0.05, 0.14), (X1 + t + 0.07, y, Z1 + t - 0.5))
    # a little iron balcony on the south face, one storey down
    bx0, bx1, by = X1 - 4.2, X1 - 2.0, -3.02
    cbox(S, "stone", (bx1 - bx0, 0.14, 1.0), ((bx0 + bx1) / 2, by - 0.07, Z1 + t + 0.5), chamfer=0.015, rng=rng, tile=1.0)
    for x in np.linspace(bx0 + 0.04, bx1 - 0.04, 15): slab("iron_far", (0.022, 0.95, 0.022), (float(x), by + 0.475, Z1 + t + 0.97))
    for z in np.linspace(Z1 + t + 0.1, Z1 + t + 0.9, 5):
        for x in (bx0 + 0.03, bx1 - 0.03): slab("iron_far", (0.022, 0.95, 0.022), (x, by + 0.475, float(z)))
    slab("iron_far", (bx1 - bx0, 0.04, 0.05), ((bx0 + bx1) / 2, by + 0.97, Z1 + t + 0.97))
    for x in (bx0 + 0.03, bx1 - 0.03): slab("iron_far", (0.05, 0.04, 0.95), (x, by + 0.97, Z1 + t + 0.5))
    A = At(bx0 + 0.5, Z1 + t + 0.5, 0, by, seed=201); A.lathe("terracotta", [(0.12, 0), (0.17, 0.26), (0.15, 0.26), (0.14, 0.2)], (0, 0, 0), n=10, caps=(True, False)); A.lathe("soil", [(0.14, 0.2), (0, 0.21)], (0, 0, 0), n=10, caps=(False, False))
    A.box("pine", (0.42, 0.03, 0.42), (1.0, 0.45, 0.0), chamfer=0.008); [A.box("pine", (0.035, 0.45, 0.035), (1.0 + sx * 0.17, 0.225, sz * 0.17), chamfer=0.006) for sx in (-1, 1) for sz in (-1, 1)]


def stair_hall(x0, x1, z0, z1, cut, landing_z=1.4, flight_w=1.2):
    """The common stair on the flat's east side, cut open with the rest: the landing the front door opens on, the flight that
    goes down northwards along the flat's own wall (where the camera can see it), the well beside it, and the flight below that
    comes back south. x0..x1, z0..z1: the hall between its walls' inner faces."""
    rise, run, n = 3.0 / 17, 0.27, 17; fx1 = x0 + flight_w
    # the top landing
    grid(S, "landing", x0, x1, landing_z, z1, 0.4, lambda X, Z: np.zeros_like(X), tile=1.0, shade=0.5)
    slab("stair_soffit", (x1 - x0, 0.22, z1 - landing_z), ((x0 + x1) / 2, -0.115, (landing_z + z1) / 2))
    box_collider((x0, x1, -0.3, 0.0, landing_z, z1))
    def flight(fx_a, fx_b, z_top, y_top, direction):
        for k in range(n - 1):
            y = y_top - rise * (k + 1); z = z_top + direction * run * (k + 0.5)
            cbox(S, "oak", (fx_b - fx_a - 0.04, 0.035, run + 0.03), ((fx_a + fx_b) / 2, y - 0.0175, z), chamfer=0.008, grain=0, tile=1.0, rng=rng)
            slab("stair_riser", (fx_b - fx_a - 0.04, rise - 0.035, 0.02), ((fx_a + fx_b) / 2, y - 0.035 - (rise - 0.035) / 2, z + direction * (run / 2 - 0.01)))
        L = run * (n - 1); a = (0, y_top - rise * 0.5 - 0.12, z_top); b = (0, y_top - rise * (n - 0.5) - 0.12, z_top + direction * L)
        for fx in (fx_a + 0.02, fx_b - 0.02): beam(S, "stair_string", (fx, a[1], a[2]), (fx, b[1], b[2]), 0.26, 0.04, chamfer=0.006, tile=1.0, rng=rng)
        return z_top + direction * L
    z_foot = flight(x0, fx1, landing_z, 0.0, -1)
    # the half landing below, and the flight under the well that comes back
    slab("landing", (x1 - x0, 0.2, z_foot - z0), ((x0 + x1) / 2, -3.1, (z0 + z_foot) / 2)); flight(x1 - flight_w, x1, z_foot, -3.0, +1)
    slab("landing", (x1 - x0, 0.2, z1 - landing_z), ((x0 + x1) / 2, -6.1, (landing_z + z1) / 2))
    # the balustrade: across the open edge of the landing, then down the flight's open side
    def rail(a, b, posts):
        beam(S, "mahogany", (a[0], a[1] + 0.92, a[2]), (b[0], b[1] + 0.92, b[2]), 0.06, 0.05, chamfer=0.014, tile=1.0, rng=rng)
        for k in range(posts):
            t = (k + 0.5) / posts; p = [a[i] + (b[i] - a[i]) * t for i in range(3)]; slab("baluster", (0.028, 0.9, 0.028), (p[0], p[1] + 0.45, p[2]))
    def newel(x, y, z): cbox(S, "mahogany", (0.1, 1.08, 0.1), (x, y + 0.54, z), chamfer=0.012, grain=1, tile=1.0, rng=rng); cbox(S, "mahogany", (0.13, 0.04, 0.13), (x, y + 1.1, z), chamfer=0.014, tile=1.0, rng=rng)
    newel(x1 - 0.05, 0.0, landing_z + 0.05); newel(fx1, 0.0, landing_z + 0.05); rail((fx1 + 0.05, 0.0, landing_z + 0.05), (x1 - 0.1, 0.0, landing_z + 0.05), 11)
    rail((fx1, 0.0 - rise * 0.5, landing_z - 0.1), (fx1, -3.0 + rise * 0.5, z_foot + 0.1), 30); newel(fx1, -3.0, z_foot - 0.05)
    box_collider((fx1 - 0.05, x1, 0.0, 1.1, landing_z - 0.04, landing_z + 0.1))
    box_collider((x0, fx1 + 0.05, 0.0, 2.2, landing_z - 0.12, landing_z - 0.02))      # nobody goes down: the game ends at the stair's head
    # the well's walls below the cut are the hall's own, in the same paint
    for (P4, nn) in (([(x0, -6.2, z0), (x0, -6.2, landing_z), (x0, 0, landing_z), (x0, 0, z0)], (1, 0, 0)), ([(x0, -6.2, z0), (x1, -6.2, z0), (x1, 0, z0), (x0, 0, z0)], (0, 0, 1)),
                     ([(x1, -6.2, z0), (x1, -6.2, landing_z), (x1, 0, landing_z), (x1, 0, z0)], (-1, 0, 0)), ([(x0, -3.0, landing_z), (x1, -3.0, landing_z), (x1, -0.23, landing_z), (x0, -0.23, landing_z)], (0, 0, -1))):
        quad("wall_stair", P4, nn, 2.0)
    return {"head": [round((x0 + fx1) / 2, 3), 0.0, round(landing_z + 0.75, 3)]}


def chimney(A, x, z, y, w=0.9, d=0.5, h=1.3, pots=2):
    A.box("brick", (w, h, d), (x, y + h / 2, z), chamfer=0.01, tile=1.8); A.box("stone", (w + 0.1, 0.09, d + 0.1), (x, y + h + 0.045, z), chamfer=0.015)
    for k in range(pots):
        px = x + (k - (pots - 1) / 2) * (w / pots)
        A.lathe("terracotta", [(0.1, 0), (0.085, 0.28), (0.1, 0.3), (0.1, 0.34), (0.07, 0.34)], (px, y + h + 0.09, z), n=8, caps=(True, False))


def block(x, z, w, d, eave, rise, yaw=0.0, depth=12.0, ridge="x", chimneys=((0.3, 0.0),), lit=(), seed=1, roof="slate", wall="brick_far", flat_roof=False):
    """A neighbouring building: a brick box from far below up to its eaves at y = eave, under a slate roof that rises `rise` to a
    ridge along its length (or a flat roof behind a parapet). chimneys: (along, across) as fractions of its half sizes."""
    A = At(x, z, yaw, 0.0, seed=seed); r = A.rng; hw, hd = w / 2, d / 2
    # walls
    for (P4, n) in (([(-hw, -depth, hd), (hw, -depth, hd), (hw, eave, hd), (-hw, eave, hd)], (0, 0, 1)), ([(-hw, -depth, -hd), (hw, -depth, -hd), (hw, eave, -hd), (-hw, eave, -hd)], (0, 0, -1)),
                    ([(hw, -depth, -hd), (hw, -depth, hd), (hw, eave, hd), (hw, eave, -hd)], (1, 0, 0)), ([(-hw, -depth, -hd), (-hw, -depth, hd), (-hw, eave, hd), (-hw, eave, -hd)], (-1, 0, 0))):
        quad(wall, [A.p(q) for q in P4], A.R @ np.array(n, float), 1.8)
    if flat_roof:
        quad("roof_felt", [A.p(q) for q in [(-hw, eave - 0.15, hd), (hw, eave - 0.15, hd), (hw, eave - 0.15, -hd), (-hw, eave - 0.15, -hd)]], (0, 1, 0), 2.0)
        for (sx, sz, sw, sd) in ((0, 1, w, 0.25), (0, -1, w, 0.25), (1, 0, 0.25, d), (-1, 0, 0.25, d)):
            A.box(wall, (sw, 0.5, sd), (sx * (hw - 0.125), eave + 0.1, sz * (hd - 0.125)), chamfer=0.01, tile=1.8); A.box("stone", (sw + 0.06, 0.07, sd + 0.06), (sx * (hw - 0.125), eave + 0.385, sz * (hd - 0.125)), chamfer=0.012)
        A.box(wall, (1.6, 2.1, 1.8), (hw * 0.4, eave + 0.9, -hd * 0.3), chamfer=0.01, tile=1.8); A.box("roof_felt", (1.8, 0.1, 2.0), (hw * 0.4, eave + 2.0, -hd * 0.3), chamfer=0.02)
        A.lathe("tank", [(0.8, 0), (0.8, 1.2), (0.3, 1.5), (0, 1.5)], (-hw * 0.45, eave - 0.15 + 0.4, hd * 0.2), n=12)
        for k in range(4): a = k * TAU / 4 + 0.4; A.box("iron_far", (0.08, 0.4, 0.08), (-hw * 0.45 + np.cos(a) * 0.6, eave + 0.05, hd * 0.2 + np.sin(a) * 0.6), chamfer=0.01)
    else:
        ov = 0.3                                                     # the slates overhang the walls a little
        if ridge == "x":
            for sz in (-1, 1): quad(roof, [A.p(q) for q in [(-hw - ov, eave - 0.1, sz * (hd + ov)), (hw + ov, eave - 0.1, sz * (hd + ov)), (hw + ov, eave + rise, 0), (-hw - ov, eave + rise, 0)]], A.R @ np.array([0, hd, sz * rise]) / np.hypot(hd, rise), 1.2)
            for sx in (-1, 1): tri(wall, [A.p((sx * hw, eave, -hd)), A.p((sx * hw, eave, hd)), A.p((sx * hw, eave + rise * hd / (hd + ov), 0))], A.R @ np.array([sx, 0, 0.0]))
            A.box("lead", (w + 2 * ov, 0.08, 0.3), (0, eave + rise + 0.01, 0), chamfer=0.03)
        else:
            for sx in (-1, 1): quad(roof, [A.p(q) for q in [(sx * (hw + ov), eave - 0.1, -hd - ov), (sx * (hw + ov), eave - 0.1, hd + ov), (0, eave + rise, hd + ov), (0, eave + rise, -hd - ov)]], A.R @ np.array([sx * rise, hw, 0]) / np.hypot(hw, rise), 1.2)
            for sz in (-1, 1): tri(wall, [A.p((-hw, eave, sz * hd)), A.p((hw, eave, sz * hd)), A.p((0, eave + rise * hw / (hw + ov), sz * hd))], A.R @ np.array([0, 0, sz * 1.0]))
            A.box("lead", (0.3, 0.08, d + 2 * ov), (0, eave + rise + 0.01, 0), chamfer=0.03)
        for (fa, fc) in chimneys:
            if ridge == "x": cx, cz, base = fa * hw, fc * hd, eave + rise * (1 - abs(fc)) - 0.5
            else: cx, cz, base = fc * hw, fa * hd, eave + rise * (1 - abs(fc)) - 0.5
            chimney(A, cx, cz, base, w=0.95 if ridge == "x" else 0.5, d=0.5 if ridge == "x" else 0.95, h=1.7, pots=int(r.integers(2, 4)))
    # windows down the faces that look at the flat, some of them lit
    for (axis, at, out, a0, a1) in (("x", hd, 1, -hw, hw), ("x", -hd, -1, -hw, hw), ("z", hw, 1, -hd, hd), ("z", -hw, -1, -hd, hd)):
        n = max(1, int((a1 - a0) / 2.4)); bw = (a1 - a0) / n
        for s in range(2):
            fy = eave - 3.0 * (s + 1) + 0.2
            for b in range(n):
                m = a0 + bw * (b + 0.5); is_lit = r.random() < 0.22; mat = "window_lit" if is_lit else "window_dark"
                c = at + out * 0.02
                if axis == "x": A.slab(mat, (1.0, 1.5, 0.03), (m, fy + 1.45, c)); A.slab("stone", (1.2, 0.1, 0.1), (m, fy + 0.65, c + out * 0.03))
                else: A.slab(mat, (0.03, 1.5, 1.0), (c, fy + 1.45, m)); A.slab("stone", (0.1, 0.1, 1.2), (c + out * 0.03, fy + 0.65, m))


def tri(mat, P3, n, tile=1.8):
    P = np.asarray(P3, np.float64); n = np.asarray(n, np.float64)
    if np.dot(np.cross(P[1] - P[0], P[2] - P[0]), n) < 0: P = P[::-1].copy()
    a = int(np.argmax(np.abs(n))); u_ax, v_ax = [(2, 1), (0, 2), (0, 1)][a]
    S.add(mat, P, np.tile(n / np.linalg.norm(n), (3, 1)), P[:, [u_ax, v_ax]] / tile, [[0, 1, 2]], 0.5)


def town(X0, X1, Z0, Z1, t):
    """The roofs across the streets. The sun is low in the south-west, so nothing there stands high enough to shade the flat.
    X0..X1, Z0..Z1: the building's top floor between its outer walls' inner faces (the flat and its stair)."""
    own_building(X0, X1, Z0, Z1, t)
    # south, across the street (in front of the camera, low in the picture): a terrace, its ridge along the street
    block(-9.5, Z1 + 16.5, 13.0, 9.0, -4.2, 2.6, seed=301, chimneys=((-0.55, 0.0), (0.35, 0.0)))
    block(4.5, Z1 + 15.5, 12.0, 8.5, -3.4, 2.8, seed=302, chimneys=((-0.3, 0.0), (0.6, 0.0)))
    block(17.5, Z1 + 16.0, 10.0, 9.0, -5.0, 2.4, seed=303, chimneys=((0.0, 0.0),))
    # east, across the other street
    block(X1 + 16.0, -8.5, 9.0, 12.0, -3.8, 2.6, ridge="z", seed=311, chimneys=((-0.4, 0.0), (0.5, 0.0)))
    block(X1 + 15.5, 5.0, 8.5, 11.0, -4.6, 2.5, ridge="z", seed=312, chimneys=((0.2, 0.0),))
    # north and west, beyond the whole walls (seen over them and through the windows): taller, catching the sun
    block(-8.0, Z0 - 15.5, 14.0, 9.0, -1.6, 2.9, seed=321, chimneys=((-0.5, 0.0), (0.1, 0.0), (0.7, 0.0)))
    block(7.5, Z0 - 16.5, 12.0, 9.5, -2.6, 2.7, seed=322, chimneys=((-0.2, 0.0), (0.6, 0.0)))
    block(X0 - 15.5, -7.0, 9.0, 13.0, -2.2, 2.8, ridge="z", seed=331, chimneys=((-0.3, 0.0), (0.45, 0.0)))
    block(X0 - 16.0, 8.5, 9.5, 11.0, -3.2, 0.0, seed=332, flat_roof=True, chimneys=())
    block(X0 - 17.0, Z0 - 18.0, 10.0, 10.0, -0.8, 3.0, seed=341, chimneys=((0.0, 0.0),))
    block(X1 + 17.0, Z0 - 17.5, 10.0, 9.0, -3.0, 2.6, seed=342, chimneys=((0.3, 0.0),))
    block(X1 + 17.0, Z1 + 17.0, 9.0, 9.0, -6.0, 0.0, seed=343, flat_roof=True, chimneys=())
    # the streets, far below
    quad("street", [(-45, -12, 45), (45, -12, 45), (45, -12, -45), (-45, -12, -45)], (0, 1, 0), 4.0)
