"""What the flat is built from: flat faces, walls with openings, floors, windows, doors, and a frame to place furniture in.
Everything goes into one Soup (geo.py) under a material name; what a walker cannot pass through goes into COLLIDE.
"""
import sys, os
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "alley"))
from geo import Soup, cbox, lathe, cyl, beam, grid, rock, sheet, euler, rot_y, rot_x, rot_z, TAU

class Pieces(Soup):
    """As Soup, and it remembers which piece each vertex came with (each box, lathe, sheet or face is a piece). unwrap.py wants to
    know: a big piece gets a chart of its own in the stored light, a small one a handful of texels."""
    def __init__(self):
        super().__init__(); self.count = 0

    def add(self, mat, P, N, UV, T, shade=0.5):
        super().add(mat, P, N, UV, T, shade); self.parts[mat].setdefault("K", []).append(np.full(len(P), self.count, np.int64)); self.count += 1

    def arrays(self):
        out = super().arrays()
        for mat, p in self.parts.items(): out[mat]["piece"] = np.concatenate(p["K"])
        return out


S = Pieces(); COLLIDE = []; LAMPS = []; LEAVES = []; LABELS = {}
rng = np.random.default_rng(20261227)
FULL = 2.7                                   # the height of a whole wall
DOOR_H = 2.02


def quad(mat, P4, n, tile=2.0, shade=0.5, uv=None):
    """A flat four-cornered face. Corners in order round it; it is wound to face the way n points."""
    P = np.asarray(P4, np.float64); n = np.asarray(n, np.float64)
    if np.dot(np.cross(P[1] - P[0], P[2] - P[0]), n) < 0: P = P[::-1].copy(); uv = None if uv is None else np.asarray(uv)[::-1]
    if uv is None:
        a = int(np.argmax(np.abs(n))); u_ax, v_ax = [(2, 1), (0, 2), (0, 1)][a]; uv = P[:, [u_ax, v_ax]] / tile
    S.add(mat, P, np.tile(n, (4, 1)), uv, [[0, 1, 2], [0, 2, 3]], shade)


def face(mat, axis, at, a0, a1, y0, y1, sign, tile=2.0, shade=0.5, bands=(0.55,)):
    """An upright face of a wall: on the plane (z = at for a wall running along x; x = at for one running along z), from a0 to a1
    along the wall and y0 to y1 up it, looking towards sign (+1 or -1) along the other axis. Cut into bands by height, so that
    what is painted on its corners (dust lying low) has somewhere to change."""
    ys = [y0] + [b for b in bands if y0 + 1e-6 < b < y1 - 1e-6] + [y1]
    for ya, yb in zip(ys[:-1], ys[1:]):
        if axis == "x": quad(mat, [(a0, ya, at), (a1, ya, at), (a1, yb, at), (a0, yb, at)], (0, 0, sign), tile, shade)
        else: quad(mat, [(at, ya, a0), (at, ya, a1), (at, yb, a1), (at, yb, a0)], (sign, 0, 0), tile, shade)


def level(mat, axis, at0, at1, a0, a1, y, up=1, tile=2.0, shade=0.5):
    """A level face (the top of a wall, a sill, the underside of a lintel) between at0 and at1 across the wall."""
    if axis == "x": quad(mat, [(a0, y, at0), (a1, y, at0), (a1, y, at1), (a0, y, at1)], (0, up, 0), tile, shade)
    else: quad(mat, [(at0, y, a0), (at1, y, a0), (at1, y, a1), (at0, y, a1)], (0, up, 0), tile, shade)


def cross(mat, axis, at0, at1, a, y0, y1, sign, tile=2.0, shade=0.5):
    """A face across the thickness of a wall (a jamb, an end), at a along it, looking towards sign along the wall."""
    if y1 - y0 < 1e-6: return
    if axis == "x": quad(mat, [(a, y0, at0), (a, y0, at1), (a, y1, at1), (a, y1, at0)], (sign, 0, 0), tile, shade)
    else: quad(mat, [(at0, y0, a), (at1, y0, a), (at1, y1, a), (at0, y1, a)], (0, 0, sign), tile, shade)


SKIRTED = {"wall_sage", "wall_cream", "wall_blue", "paper_rose", "wall_bare"}      # finishes that have a skirting board at their foot


def spans(fin, a0, a1):
    """A face's finish between a0 and a1: one material for the whole of it, or pieces [(from, to, material), ...] (what lies
    between pieces is hidden, where another wall meets this one)."""
    if fin is None: return []
    if isinstance(fin, str): return [(a0, a1, fin)]
    return [(max(a0, f0), min(a1, f1), m) for (f0, f1, m) in fin if min(a1, f1) - max(a0, f0) > 1e-6]


def wall(axis, at, a0, a1, t, h, neg, pos, openings=(), cap="cut", reveal="trim", ends=(None, None), solid=True, tile=2.0):
    """A wall along `axis` ('x' or 'z') on the line at, from a0 to a1, t thick and h high. neg and pos: the finish of the face that
    looks towards the lesser and the greater side (see spans). openings: (b0, b1, y0, y1) along the wall and up it: a door has
    y0 = 0. An opening taller than the wall is a gap in it. ends: the finish of each end, where it shows."""
    lo, hi = at - t / 2, at + t / 2; ops = sorted(openings); edges = [a0] + [v for o in ops for v in o[:2]] + [a1]
    for i in range(len(edges) - 1):
        b0, b1 = edges[i], edges[i + 1]
        if b1 - b0 < 1e-6: continue
        op = ops[i // 2] if i % 2 else None                           # odd spans are the openings
        parts = [(0.0, h)] if op is None else ([(0.0, op[2])] if op[2] > 1e-6 else []) + ([(op[3], h)] if op[3] < h - 1e-6 else [])
        for y0, y1 in parts:
            for (s0, s1, m) in spans(neg, b0, b1): face(m, axis, lo, s0, s1, y0, y1, -1, tile)
            for (s0, s1, m) in spans(pos, b0, b1): face(m, axis, hi, s0, s1, y0, y1, +1, tile)
            level(cap if abs(y1 - h) < 1e-6 else reveal, axis, lo, hi, b0, b1, y1, 1)
            if y0 > 1e-6: level(reveal, axis, lo, hi, b0, b1, y0, -1)
            if y0 < 1e-6 and y1 > 0.14:                               # skirting along the foot of each face that has one
                for side, fin in ((-1, neg), (+1, pos)):
                    for (s0, s1, m) in spans(fin, b0, b1):
                        if m not in SKIRTED: continue
                        p = lo - 0.009 if side < 0 else hi + 0.009
                        sz = (s1 - s0, 0.115, 0.018) if axis == "x" else (0.018, 0.115, s1 - s0); c = ((s0 + s1) / 2, 0.0575, p) if axis == "x" else (p, 0.0575, (s0 + s1) / 2)
                        cbox(S, "trim", sz, c, chamfer=0.004, grain=0 if axis == "x" else 2, tile=1.0, shade=0.5)
        if op is not None:                                            # the sides of the opening
            top = min(op[3], h); cross(reveal, axis, lo, hi, b0, op[2], top, +1); cross(reveal, axis, lo, hi, b1, op[2], top, -1)
        if solid and (op is None or op[2] > 0.3):                     # nobody climbs a cut wall: what stops a walker is as tall as the room was
            box_collider((b0, b1, 0.0, max(h, FULL), lo, hi) if axis == "x" else (lo, hi, 0.0, max(h, FULL), b0, b1))
    if ends[0]: cross(ends[0], axis, lo, hi, a0, 0.0, h, -1)
    if ends[1]: cross(ends[1], axis, lo, hi, a1, 0.0, h, +1)


def slab(mat, size, at, R=None, tile=1.0, shade=0.5):
    """A box without bevels (twelve triangles): for what is seen from far off, or is too thin to have any."""
    h = np.asarray(size, np.float64) / 2; R = np.eye(3) if R is None else R; at = np.asarray(at, np.float64)
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for sg in (-1, 1):
            n = np.zeros(3); n[a] = sg; P = []
            for (sb, sc) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                v = np.zeros(3); v[a] = sg * h[a]; v[b] = sb * h[b]; v[c] = sc * h[c]; P.append(R @ v + at)
            quad(mat, P, R @ n, tile, shade)


def box_collider(e):
    x0, x1, y0, y1, z0, z1 = e
    COLLIDE.append({"type": "box", "center": [round((x0 + x1) / 2, 3), round((y0 + y1) / 2, 3), round((z0 + z1) / 2, 3)], "half": [round(abs(x1 - x0) / 2, 3), round(abs(y1 - y0) / 2, 3), round(abs(z1 - z0) / 2, 3)]})


def floor(mat, x0, x1, z0, z1, step=0.4, tile=2.0, y=0.0):
    grid(S, mat, x0, x1, z0, z1, step, lambda X, Z: np.full_like(X, y), tile=tile, shade=0.5)


# how many metres one repeat of a material's picture covers on a piece laid by its own UVs (wood by its grain, cloth by its weave)
TILES = {"fab": 0.5, "linen": 0.5, "sheet": 0.5, "curtain": 0.5, "towel": 0.5, "coat": 0.5, "blanket": 0.5, "brass": 0.4, "steel": 0.4, "chrome": 0.4, "iron": 0.4, "card": 0.8, "tin": 0.4}


def tile_of(mat):
    for k, v in TILES.items():
        if mat.startswith(k): return v
    return 1.0


# ------------------------------------------------------------------------------------------------ things placed in a room
class At:
    """A place and a heading: pieces are given in its own frame (x to its right, z towards its front) and put into the world."""
    def __init__(self, x, z, yaw=0.0, y=0.0, seed=0):
        self.o = np.array([x, y, z], np.float64); self.R = rot_y(np.radians(yaw)); self.rng = np.random.default_rng(seed or int(rng.integers(1 << 30)))

    def p(self, v): return self.o + self.R @ np.asarray(v, np.float64)

    def box(self, mat, size, at, r=None, **kw):
        kw.setdefault("rng", self.rng); kw.setdefault("tile", tile_of(mat)); cbox(S, mat, size, self.p(at), self.R if r is None else self.R @ r, **kw)

    def slab(self, mat, size, at, r=None, shade=0.5):
        slab(mat, size, self.p(at), self.R if r is None else self.R @ r, tile_of(mat), shade)

    def ext(self, mat, x0, x1, y0, y1, z0, z1, **kw):
        self.box(mat, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), **kw)

    def cyl(self, mat, r, h, at, r_=None, **kw):
        kw.setdefault("rng", self.rng); kw.setdefault("tile", tile_of(mat)); cyl(S, mat, r, h, self.p(at), self.R if r_ is None else self.R @ r_, **kw)

    def lathe(self, mat, prof, at, r=None, **kw):
        kw.setdefault("rng", self.rng); kw.setdefault("tile", tile_of(mat)); lathe(S, mat, prof, self.p(at), self.R if r is None else self.R @ r, **kw)

    def beam(self, mat, a, b, w, t, **kw):
        kw.setdefault("rng", self.rng); kw.setdefault("tile", tile_of(mat)); beam(S, mat, self.p(a), self.p(b), w, t, **kw)

    def sheet(self, mat, origin, u, v, nu, nv, **kw):
        kw.setdefault("tile", tile_of(mat)); sheet(S, mat, self.p(origin), self.R @ np.asarray(u, np.float64), self.R @ np.asarray(v, np.float64), nu, nv, **kw)

    def flat(self, mat, x0, x1, z0, z1, y, uv01=True, shade=0.5):
        """A level rectangle in this frame, facing up, its picture laid once across it (a rug, a sheet of paper)."""
        P = [self.p((x0, y, z1)), self.p((x1, y, z1)), self.p((x1, y, z0)), self.p((x0, y, z0))]
        quad(mat, P, (0, 1, 0), tile_of(mat), shade, uv=[[0, 0], [1, 0], [1, 1], [0, 1]] if uv01 else None)

    def at(self, x, z, yaw=0.0, y=0.0):
        """A frame within this one."""
        c = self.p((x, y, z)); B = At(c[0], c[2], 0.0, c[1], seed=int(self.rng.integers(1 << 30))); B.R = self.R @ rot_y(np.radians(yaw)); return B

    def rock(self, mat, size, at, r=None, **kw):
        rock(S, mat, size, self.p(at), self.rng, self.R if r is None else self.R @ r, **kw)

    def solid(self, x0, x1, y0, y1, z0, z1):
        """What a walker cannot pass through: a box in this frame (given as a hull, since the frame may be turned)."""
        pts = [self.p((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        P = np.array(pts); lo, hi = P.min(0), P.max(0)
        if abs(np.sin(np.arctan2(self.R[0, 2], self.R[0, 0]) * 2)) < 1e-6: box_collider((lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]))
        else: COLLIDE.append({"type": "hull", "points": [[round(float(c), 3) for c in p] for p in pts]})

    def round(self, r, y0, y1, at=(0, 0, 0)):
        c = self.p(at); COLLIDE.append({"type": "cylinder", "center": [round(float(c[0]), 3), round((y0 + y1) / 2 + float(self.o[1]), 3), round(float(c[2]), 3)], "halfHeight": round((y1 - y0) / 2, 3), "radius": round(r, 3)})


def label(name, x, y, z): LABELS[name] = [round(float(x), 3), round(float(y), 3), round(float(z), 3)]


# ------------------------------------------------------------------------------------------------ windows and doors
def window(axis, at, b0, b1, y0, y1, t, inside, bars=(1, 0), sill=True):
    """A sash window in an opening of an outer wall: a painted frame set in the reveal, a meeting rail across the middle, glazing
    bars, glass, and a sill board on the room's side. inside: +1 or -1, the way the room lies from the wall."""
    f = 0.055; d = 0.07; mid = at - inside * (t / 2 - 0.11)           # the frame sits towards the outside of the wall
    def bar(a_lo, a_hi, ya, yb, depth=d, w=None):
        size_a, size_y = a_hi - a_lo, yb - ya; c_a, c_y = (a_lo + a_hi) / 2, (ya + yb) / 2
        if axis == "x": cbox(S, "trim", (size_a, size_y, depth), (c_a, c_y, mid), chamfer=0.004, grain=0 if size_a > size_y else 1, tile=1.0, rng=rng)
        else: cbox(S, "trim", (depth, size_y, size_a), (mid, c_y, c_a), chamfer=0.004, grain=2 if size_a > size_y else 1, tile=1.0, rng=rng)
    bar(b0, b0 + f, y0, y1); bar(b1 - f, b1, y0, y1); bar(b0 + f, b1 - f, y1 - f, y1); bar(b0 + f, b1 - f, y0, y0 + f * 1.3)
    ym = (y0 + y1) / 2; bar(b0 + f, b1 - f, ym - 0.022, ym + 0.022, depth=d * 0.8)
    nb, nv = bars
    for k in range(1, nb + 1):
        a = b0 + f + (b1 - b0 - 2 * f) * k / (nb + 1); bar(a - 0.011, a + 0.011, y0 + f, y1 - f, depth=0.03)
    for k in range(1, nv + 1):
        for (ya, yb) in ((y0 + f, ym), (ym, y1 - f)):
            y = ya + (yb - ya) * k / (nv + 1)
            bar(b0 + f, b1 - f, y - 0.011, y + 0.011, depth=0.03)
    # the glass: one sheet, seen from both sides
    g = mid
    if axis == "x": quad("glass", [(b0 + f, y0 + f, g), (b1 - f, y0 + f, g), (b1 - f, y1 - f, g), (b0 + f, y1 - f, g)], (0, 0, inside)); quad("glass", [(b0 + f, y0 + f, g), (b1 - f, y0 + f, g), (b1 - f, y1 - f, g), (b0 + f, y1 - f, g)], (0, 0, -inside))
    else: quad("glass", [(g, y0 + f, b0 + f), (g, y0 + f, b1 - f), (g, y1 - f, b1 - f), (g, y1 - f, b0 + f)], (inside, 0, 0)); quad("glass", [(g, y0 + f, b0 + f), (g, y0 + f, b1 - f), (g, y1 - f, b1 - f), (g, y1 - f, b0 + f)], (-inside, 0, 0))
    if sill:                                                           # a board that stands a little proud of the wall
        p = at + inside * (t / 2 + 0.035)
        if axis == "x": cbox(S, "trim", (b1 - b0 + 0.12, 0.032, 0.20), ((b0 + b1) / 2, y0 - 0.006, p - inside * 0.075), chamfer=0.008, grain=0, tile=1.0, rng=rng)
        else: cbox(S, "trim", (0.20, 0.032, b1 - b0 + 0.12), (p - inside * 0.075, y0 - 0.006, (b0 + b1) / 2), chamfer=0.008, grain=2, tile=1.0, rng=rng)
    # the stone sill outside
    q = at - inside * (t / 2 + 0.03)
    if axis == "x": cbox(S, "stone", (b1 - b0 + 0.16, 0.07, 0.16), ((b0 + b1) / 2, y0 - 0.035, q), chamfer=0.01, rng=rng)
    else: cbox(S, "stone", (0.16, 0.07, b1 - b0 + 0.16), (q, y0 - 0.035, (b0 + b1) / 2), chamfer=0.01, rng=rng)


def door(axis, at, b0, b1, t, h, hinge=0, swing=1, open_deg=0.0, leaf="door_paint", knob="brass", panels=True):
    """A door in an opening: the frame's boards on both faces, and the leaf hung at one end (hinge: 0 the lesser end, 1 the
    greater), opening to one side of the wall (swing: +1 the greater side, -1 the lesser), standing open by open_deg. In a cut
    wall the door is cut with it. Returns the leaf's own frame (x along it from the hinge, z through it)."""
    top = min(h, DOOR_H); w = b1 - b0; arch = 0.07
    def board(a_lo, a_hi, ya, yb, side):
        p = at + side * (t / 2 + 0.008); sa, sy = a_hi - a_lo, yb - ya
        if axis == "x": cbox(S, "trim", (sa, sy, 0.02), ((a_lo + a_hi) / 2, (ya + yb) / 2, p), chamfer=0.005, grain=0 if sa > sy else 1, tile=1.0, rng=rng)
        else: cbox(S, "trim", (0.02, sy, sa), (p, (ya + yb) / 2, (a_lo + a_hi) / 2), chamfer=0.005, grain=2 if sa > sy else 1, tile=1.0, rng=rng)
    for side in (-1, 1):
        board(b0 - arch, b0, 0, top, side); board(b1, b1 + arch, 0, top, side)
        if h >= DOOR_H + arch: board(b0 - arch, b1 + arch, DOOR_H, DOOR_H + arch, side)
    if leaf is None: return None
    ha = b0 if hinge == 0 else b1; along = 1.0 if hinge == 0 else -1.0; th = 0.042; lw = w - 0.012; q = np.radians(open_deg)
    if axis == "x": hp = (ha, at + swing * (t / 2 - th / 2)); yaw = np.degrees(np.arctan2(-swing * np.sin(q), along * np.cos(q)))
    else: hp = (at + swing * (t / 2 - th / 2), ha); yaw = np.degrees(np.arctan2(-along * np.cos(q), swing * np.sin(q)))
    A = At(hp[0], hp[1], yaw)
    A.box(leaf, (lw, top - 0.012, th), (lw / 2 + 0.004, top / 2 + 0.004, 0), chamfer=0.004, grain=1, tile=1.0)
    if panels:
        for (px0, px1, py0, py1) in ((0.12, lw / 2 - 0.05, 0.22, 0.95), (lw / 2 + 0.05, lw - 0.12, 0.22, 0.95), (0.12, lw / 2 - 0.05, 1.12, 1.86), (lw / 2 + 0.05, lw - 0.12, 1.12, 1.86)):
            if py0 >= top - 0.06: continue
            py1 = min(py1, top - 0.05)
            for zz in (-1, 1): A.box(leaf, (px1 - px0, py1 - py0, 0.012), ((px0 + px1) / 2, (py0 + py1) / 2, zz * (th / 2 - 0.002)), chamfer=0.006, grain=1, tile=1.0, shade=0.38)
    if top > 1.05 and knob:
        for zz in (-1, 1): A.lathe(knob, [(0.012, 0), (0.012, 0.03), (0.028, 0.045), (0.03, 0.06), (0.02, 0.072), (0.0, 0.074)], (lw - 0.07, 1.0, zz * th / 2), r=rot_x(zz * np.pi / 2), n=10, tile=0.3)
    A.lw = lw; A.th = th; A.top = top
    return A


