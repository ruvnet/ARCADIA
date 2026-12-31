"""The surfaces of the flat, made here: fourteen texture sets, each three pictures (albedo, normal, occlusion-roughness-metal),
in the forms and with the helpers of tools/alley/textures.py.

  python textures.py <out_dir> [only ...]

Most are drawn pale and plain, to be tinted: the flat's materials are few (one to a set) and each piece carries its own colour
(flat.py, FAMILIES). The floor, the walls' paper, the brick and the rug carry their own colours.
Everything is original and procedural: nothing is scanned or downloaded, and every pattern here was drawn for this place.
"""
import sys, os, importlib.util
import numpy as np
import cv2
from scipy.spatial import cKDTree

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("alley_textures", os.path.join(HERE, "..", "alley", "textures.py")); AT = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(AT)
noise, blur, smooth, strokes, colour, save, cells = AT.noise, AT.blur, AT.smooth, AT.strokes, AT.colour, AT.save, AT.cells
TAU = 2 * np.pi


def use(px, tile):
    """How many pixels across, and how many metres that is, for the set being made."""
    AT.N = px; AT.TILE = tile; v, u = np.mgrid[0:px, 0:px].astype(np.float32); return px, (u + 0.5) / px, (v + 0.5) / px      # u along the picture, v down it


def near(x, period=1.0):
    """How far x is from the nearest whole multiple of period."""
    return np.abs((x / period + 0.5) % 1.0 - 0.5) * period


def lattice(points):
    """For every pixel: the distance (pixels) to the nearest and the second nearest of the given points on the torus, and which is nearest."""
    N = AT.N; pts = np.asarray(points, np.float32); tiled = np.concatenate([pts + np.array([dx, dy], np.float32) * N for dx in (-1, 0, 1) for dy in (-1, 0, 1)])
    yy, xx = np.mgrid[0:N, 0:N]; d, i = cKDTree(tiled).query(np.stack([xx.ravel() + 0.5, yy.ravel() + 0.5], 1).astype(np.float32), k=2)
    return d[:, 0].reshape(N, N).astype(np.float32), d[:, 1].reshape(N, N).astype(np.float32), (i[:, 0] % len(pts)).reshape(N, N)


# ------------------------------------------------------------------------------------------------ floors
def boards(out):
    """Oak floorboards running along the picture, sixteen to the tile (125 mm each), butted end to end at random; waxed, a
    little worn where feet go."""
    N, u, v = use(1024, 2.0); rows = 16; r = np.random.default_rng(101)
    row = np.floor(v * rows).astype(np.int32); fv = v * rows - row
    piece = np.zeros((N, N), np.int32); butt = np.ones((N, N), np.float32)
    for k in range(rows):
        cuts = np.sort(r.uniform(0, 1, int(r.integers(2, 4)))); m = row == k; uu = u[m]
        piece[m] = k * 4 + np.searchsorted(cuts, uu) % len(cuts); butt[m] = np.min(np.abs(((uu[:, None] - cuts[None, :] + 0.5) % 1.0) - 0.5), axis=1)
    tone = r.uniform(0, 1, rows * 4).astype(np.float32)[piece]; warm = r.uniform(-1, 1, rows * 4).astype(np.float32)[piece]
    g = [noise(102 + i, 1.7, 5, 420, sx=26, sy=0.7) for i in range(3)]; grain = np.choose(piece % 3, g); fine = noise(106, 1.0, 90, 500, sx=12, sy=0.8)
    arch = np.sin(grain * 2.6 + fv * (5.0 + 4.0 * tone) + warm * 3.0)                        # the bands of each board's own figure
    across = np.minimum(fv, 1 - fv) * (2.0 / rows); gap = 1 - smooth(0.0006, 0.0022, np.minimum(across, butt * 2.0))
    wear = 0.5 + 0.5 * np.tanh(noise(107, 2.6, 1, 6) * 1.2); scratch = np.clip(blur(strokes(260, 108, (30, 260), 1, 0.0, 1.4, (0.4, 1.0), 0.02), 0.6) * 1.5, 0, 1)
    h = -0.0016 * gap + 0.00010 * arch + 0.00005 * fine + 0.00035 * (4 * fv * (1 - fv)) - 0.00006 * scratch
    alb = colour((0.185, 0.105, 0.050), (tone * 0.8, (0.345, 0.225, 0.118)), (np.clip(warm, 0, 1) * 0.35, (0.36, 0.19, 0.085)), (np.clip(arch * 0.5 + 0.5, 0, 1) * 0.22, (0.12, 0.065, 0.03)), (wear * 0.22, (0.40, 0.31, 0.21)), (gap, (0.022, 0.015, 0.010)))
    alb *= (0.94 + 0.06 * fine.clip(-2, 2) / 2)[..., None]
    save(out, "boards", alb, h, 0.50 + 0.22 * wear + 0.3 * gap + 0.12 * scratch - 0.05 * tone)


def lino(out):
    """Linoleum in squares of 300 mm, cream and green, marbled; scuffed dull where the table's chairs move."""
    N, u, v = use(512, 1.2); n = 4
    iu = np.floor(u * n).astype(int); iv = np.floor(v * n).astype(int); dark = ((iu + iv) % 2).astype(np.float32)
    marble = noise(201, 2.3, 2, 60, sx=2.0); vein = np.clip(1 - np.abs(noise(202, 2.0, 3, 40)) * 3.0, 0, 1) ** 2
    seam = 1 - smooth(0.0, 0.0018, np.minimum(near(u * 1.2, 0.3), near(v * 1.2, 0.3)))
    wear = 0.5 + 0.5 * np.tanh(noise(203, 2.6, 1, 5) * 1.3); fine = noise(204, 1.0, 60, 250)
    cream = colour((0.56, 0.50, 0.36), (0.5 + 0.5 * np.tanh(marble), (0.66, 0.61, 0.47)), (vein * 0.5, (0.42, 0.36, 0.25)))
    green = colour((0.075, 0.125, 0.105), (0.5 + 0.5 * np.tanh(marble), (0.115, 0.185, 0.155)), (vein * 0.5, (0.20, 0.27, 0.22)))
    alb = cream * (1 - dark[..., None]) + green * dark[..., None]; alb = colour(alb, (seam * 0.8, (0.05, 0.045, 0.04)), (wear * 0.18, (0.40, 0.38, 0.33)))
    save(out, "lino", alb, -0.0005 * seam + 0.00004 * fine + 0.00008 * marble, 0.50 + 0.24 * wear + 0.2 * seam + 0.03 * fine.clip(-1, 1))


def hexes(out):
    """Small six-sided floor tiles (28 mm across), white, with a dark one here and there in a regular scatter."""
    N, u, v = use(512, 1.0); nx, ny = 36, 42; pts, tag = [], []
    for j in range(ny):
        for i in range(nx): pts.append(((i + 0.5 * (j % 2) + 0.25) / nx * N, (j + 0.5) / ny * N)); tag.append(1.0 if (i + 3 * (j // 2) + (j % 2) * 5) % 9 == 0 and j % 2 == 0 else 0.0)
    d1, d2, who = lattice(pts); edge = (d2 - d1) * (1.0 / N)                                   # metres to the joint, about
    grout = 1 - smooth(0.0006, 0.0016, edge); dark = np.asarray(tag, np.float32)[who]; shade = np.random.default_rng(301).uniform(-1, 1, len(pts)).astype(np.float32)[who]
    grime = 0.5 + 0.5 * np.tanh(noise(302, 2.4, 1, 8) * 1.2); fine = noise(303, 1.0, 50, 250)
    alb = colour((0.62, 0.63, 0.60), (dark, (0.045, 0.05, 0.055)), (grout, (0.30, 0.29, 0.26)), (grout * grime * 0.7, (0.12, 0.11, 0.10)))
    alb *= (1 + 0.05 * shade * (1 - grout))[..., None]
    h = -0.0009 * grout + 0.0002 * smooth(0.0, 0.004, edge) + 0.00002 * fine
    save(out, "hex", alb, h, 0.30 + 0.6 * grout + 0.1 * grime * (1 - grout))


# ------------------------------------------------------------------------------------------------ walls
def plaster(out):
    """Painted plaster, pale, to be tinted: the roller's stipple, the trowel's slow waves, a hairline crack or two."""
    N, u, v = use(1024, 2.0)
    wave = noise(401, 2.8, 1, 8); stipple = noise(402, 0.6, 120, 500); mid = noise(403, 2.0, 8, 80)
    crack = np.clip(blur(strokes(2, 404, (160, 380), 1, 1.3, 0.5, (0.4, 0.7), 0.12), 0.7) * 1.4, 0, 1)
    stain = 0.5 + 0.5 * np.tanh(noise(405, 2.6, 1, 6) * 1.1 - 0.8)
    h = 0.0010 * wave + 0.00012 * mid + 0.00007 * stipple - 0.0006 * crack
    alb = colour((0.66, 0.655, 0.64), (0.5 + 0.5 * np.tanh(mid), (0.70, 0.695, 0.68)), (stain * 0.16, (0.50, 0.47, 0.40)), (crack * 0.5, (0.32, 0.30, 0.27)))
    save(out, "plaster", alb, h, 0.90 + 0.05 * stipple.clip(-1, 1) - 0.04 * stain)


def wallpaper(out):
    """The bedroom's paper: a trellis of pale lines on dusty rose, a sprig of three leaves where they cross, a dot between. The
    repeat is 150 mm."""
    N, u, v = use(512, 0.6); n = 4                                                   # four repeats to the tile
    a = (u + v) * n; b = (u - v) * n; line = 1 - smooth(0.012, 0.03, np.minimum(near(a), near(b)))
    cu = near(u * n + 0.0); cv_ = near(v * n + 0.0)                                  # distance to the crossings (at whole and half steps of the two diagonals)
    def at(du, dv): return np.hypot(near(u * n - du), near(v * n - dv))
    # the trellis crosses at (0,0) and (.5,.5) of each repeat; sprigs at (0,0), dots at (.5,.5)
    fu = (u * n) % 1.0 - 0.0; fv = (v * n) % 1.0
    def leaf(cx, cy, ang, L=0.13, W=0.05):
        x = (u * n - cx + 0.5) % 1.0 - 0.5; y = (v * n - cy + 0.5) % 1.0 - 0.5; c, s = np.cos(ang), np.sin(ang); p = x * c + y * s; q = -x * s + y * c
        return 1 - smooth(0.75, 1.0, np.sqrt(((p - L * 0.6) / L) ** 2 + (q / W) ** 2))
    sprig = np.maximum.reduce([leaf(0, 0, -np.pi / 2), leaf(0, 0, -np.pi / 2 + 2.2, 0.10, 0.04), leaf(0, 0, -np.pi / 2 - 2.2, 0.10, 0.04)])
    dot = 1 - smooth(0.035, 0.05, at(0.5, 0.5)); ring = (1 - smooth(0.0, 0.012, np.abs(at(0.5, 0.5) - 0.085)))
    fibre = noise(501, 1.2, 40, 250, sx=3.0); age = 0.5 + 0.5 * np.tanh(noise(502, 2.6, 1, 5) * 1.1)
    ground = colour((0.50, 0.325, 0.29), (age * 0.3, (0.56, 0.40, 0.33)))
    alb = colour(ground, (line * 0.75, (0.70, 0.60, 0.52)), (sprig * 0.9, (0.30, 0.34, 0.26)), (dot * 0.9, (0.74, 0.62, 0.50)), (ring * 0.6, (0.36, 0.20, 0.20)))
    alb *= (0.96 + 0.04 * fibre.clip(-2, 2) / 2)[..., None]
    h = 0.00006 * (line + sprig + dot) + 0.00003 * fibre
    save(out, "wallpaper", alb, h, 0.92 - 0.05 * (sprig + dot).clip(0, 1) + 0.03 * fibre.clip(-1, 1))


def ceramic(out):
    """Glazed wall tiles, 100 mm square, white, to be tinted: each a little pillowed, the joints sunk and grey."""
    N, u, v = use(512, 1.0); n = 10
    e = np.minimum(near(u, 1.0 / n), near(v, 1.0 / n)); grout = 1 - smooth(0.0012, 0.0028, e); pillow = smooth(0.0, 0.012, e)
    iu = np.floor(u * n).astype(int); iv = np.floor(v * n).astype(int); shade = np.random.default_rng(601).uniform(-1, 1, (n, n)).astype(np.float32)[iv, iu]
    grime = 0.5 + 0.5 * np.tanh(noise(602, 2.4, 1, 6) * 1.2); ripple = noise(603, 2.2, 3, 30)
    alb = colour((0.74, 0.74, 0.72), (grout, (0.36, 0.35, 0.32)), (grout * grime * 0.6, (0.14, 0.13, 0.12))); alb *= (1 + 0.035 * shade * (1 - grout))[..., None]
    h = -0.0012 * grout + 0.0005 * pillow + 0.00004 * ripple
    save(out, "ceramic", alb, h, 0.36 + 0.6 * grout + 0.05 * grime * (1 - grout))


def brick(out):
    """Brickwork in running bond: 215 by 65 mm, 10 mm joints struck a little back; reds and browns, a burnt one here and there."""
    N, u, v = use(1024, 1.8); courses, per = 24, 8; r = np.random.default_rng(701)
    row = np.floor(v * courses).astype(int); fv = v * courses - row; uu = u * per + 0.5 * (row % 2); col = np.floor(uu).astype(int) % per; fu = uu - np.floor(uu)
    eu = np.minimum(fu, 1 - fu) * (1.8 / per); ev = np.minimum(fv, 1 - fv) * (1.8 / courses); e = np.minimum(eu, ev); mortar = 1 - smooth(0.004, 0.0065, e)
    who = row * per + col; tone = r.uniform(0, 1, courses * per).astype(np.float32)[who]; burnt = (r.uniform(0, 1, courses * per) < 0.09).astype(np.float32)[who]; pale = (r.uniform(0, 1, courses * per) < 0.07).astype(np.float32)[who]
    big = noise(702, 2.5, 1, 8); mid = noise(703, 1.8, 10, 120); fine = noise(704, 1.0, 80, 500)
    d, _, w2, rr = cells(700, 705); pit = smooth(1.0, 0.3, d / rr.uniform(1.5, 5.0, 700).astype(np.float32)[w2]) * (1 - mortar)
    soot = 0.5 + 0.5 * np.tanh(big * 1.2 + noise(706, 2.0, 2, 30, sx=0.4, sy=6) * 0.6 - 0.3)
    face = colour((0.235, 0.085, 0.050), (tone * 0.8, (0.36, 0.155, 0.085)), (np.clip(mid, 0, 1) * 0.25, (0.42, 0.22, 0.12)), (burnt * 0.8, (0.085, 0.060, 0.058)), (pale * 0.6, (0.46, 0.30, 0.19)), (pit * 0.6, (0.10, 0.05, 0.035)))
    alb = colour(face, (mortar, (0.43, 0.40, 0.35)), (soot * 0.32, (0.07, 0.06, 0.055))); alb *= (0.93 + 0.07 * fine.clip(-2, 2) / 2)[..., None]
    h = -0.0035 * mortar + 0.0007 * mid * (1 - mortar) + 0.0002 * fine - 0.0012 * pit + 0.0006 * smooth(0.0, 0.006, e)
    save(out, "brick", alb, h, 0.90 + 0.05 * fine.clip(-1, 1) + 0.04 * mortar)


def slate(out):
    """Roof slates in courses, each lapping the one below: blue-grey, some purple, lichen in specks. A course is 200 mm, a slate 300."""
    N, u, v = use(512, 1.2); courses, per = 6, 4; r = np.random.default_rng(801)
    row = np.floor(v * courses).astype(int); fv = v * courses - row; uu = u * per + 0.5 * (row % 2); col = np.floor(uu).astype(int) % per; fu = uu - np.floor(uu)
    who = row * per + col; tone = r.uniform(0, 1, courses * per).astype(np.float32)[who]; purple = (r.uniform(0, 1, courses * per) < 0.25).astype(np.float32)[who]
    side = 1 - smooth(0.002, 0.005, np.minimum(fu, 1 - fu) * (1.2 / per)); lap = 1 - smooth(0.0, 0.05, fv)               # the shadowed top of each course, under the lap of the one above
    cleft = noise(802, 2.2, 2, 60, sx=3.0); fine = noise(803, 1.0, 60, 250); lichen = smooth(1.9, 2.5, noise(804, 1.4, 12, 110))
    alb = colour((0.060, 0.066, 0.078), (tone * 0.7, (0.115, 0.125, 0.145)), (purple * 0.5, (0.115, 0.095, 0.125)), (lichen * 0.55, (0.24, 0.25, 0.18)), (side, (0.02, 0.02, 0.022)), (lap * 0.7, (0.02, 0.022, 0.026)))
    h = 0.006 * fv + 0.0005 * cleft + 0.0001 * fine - 0.003 * side                                # each course rises to its tail, then drops to the next
    save(out, "slate", alb, h, 0.72 + 0.1 * cleft.clip(-1, 1) + 0.15 * lichen)


# ------------------------------------------------------------------------------------------------ what furniture is made of
def woodfine(out):
    """Planed and polished furniture wood, pale, to be tinted: the grain runs up the picture, with the long arches of a board
    cut along the trunk."""
    N, u, v = use(512, 1.0)
    warp = noise(901, 2.6, 1, 5, sy=5.0) * 0.05; slow = noise(902, 2.2, 1, 12, sx=0.5, sy=8.0); pores = noise(903, 1.0, 40, 250, sx=0.5, sy=14.0)
    arch = np.sin((u + warp) * TAU * 17 + slow * 3.0 + np.sin(v * TAU) * 1.2)                # the growth bands, wandering a little
    ray = np.clip(noise(904, 1.4, 20, 200, sx=0.4, sy=5.0), 0, 2) * 0.5                       # short pale flecks
    band = 0.5 + 0.5 * arch
    alb = colour((0.305, 0.225, 0.165), (band * 0.75, (0.40, 0.32, 0.255)), (ray * 0.25, (0.50, 0.42, 0.34)), (np.clip(-pores, 0, 2) * 0.22, (0.16, 0.10, 0.07)))
    h = 0.00006 * arch - 0.00005 * np.clip(-pores, 0, 2)
    save(out, "woodfine", alb, h, 0.90 + 0.08 * np.clip(-pores, 0, 1) - 0.05 * band)


def fabric(out):
    """A plain weave, pale, to be tinted: threads over and under, slubs along the weft."""
    N, u, v = use(512, 0.5); n = 128                                                 # threads to the tile each way (3.9 mm a pair)
    wu = np.sin(u * TAU * n); wv = np.sin(v * TAU * n); over = np.sign(np.sin(u * TAU * n / 2) * np.sin(v * TAU * n / 2))          # which thread is on top, in a chequer
    weave = np.where(over > 0, np.abs(wu), np.abs(wv))
    slub = noise(1001, 1.5, 3, 120, sx=18.0, sy=0.6) * 0.6 + noise(1002, 1.5, 3, 120, sx=0.6, sy=18.0) * 0.4; fuzz = noise(1003, 1.0, 80, 250); slow = noise(1004, 2.6, 1, 6)
    alb = colour((0.56, 0.56, 0.545), (weave * 0.6, (0.68, 0.68, 0.66)), (np.clip(slub, 0, 2) * 0.12, (0.74, 0.74, 0.72)), (np.clip(-slub, 0, 2) * 0.10, (0.44, 0.44, 0.43)))
    alb *= (1 + 0.03 * slow)[..., None]
    h = 0.00018 * weave + 0.00008 * slub + 0.00003 * fuzz
    save(out, "fabric", alb, h, np.clip(0.93 + 0.04 * fuzz.clip(-1, 1), 0, 1))


def paint(out):
    """Gloss paint on wood or metal, pale, to be tinted: the brush's long strokes, a speck of dust caught here and there."""
    N, u, v = use(512, 1.0)
    brush = noise(1101, 1.2, 30, 250, sx=0.4, sy=20.0); slow = noise(1102, 2.6, 1, 6); d, _, who, r = cells(160, 1103); speck = smooth(1.0, 0.3, d / r.uniform(0.8, 2.2, 160).astype(np.float32)[who])
    alb = colour((0.70, 0.70, 0.685), (0.5 + 0.5 * np.tanh(slow), (0.72, 0.72, 0.705)))
    save(out, "paint", alb, 0.00004 * brush + 0.00015 * speck, np.clip(0.92 + 0.05 * brush.clip(-1, 1) + 0.03 * slow, 0, 1))


def metal(out):
    """Worked metal, pale, to be tinted (brass, steel, iron): fine scratches every way, and the dull bloom of years of handling."""
    N, u, v = use(512, 0.4)
    bloom = 0.5 + 0.5 * np.tanh(noise(1201, 2.4, 1, 10) * 1.2); fine = noise(1202, 1.0, 60, 250)
    scr = np.clip(blur(strokes(500, 1203, (20, 200), 1, 0.0, 3.2, (0.3, 1.0), 0.02), 0.5) * 1.4, 0, 1)
    alb = colour((0.80, 0.80, 0.80), (bloom * 0.35, (0.58, 0.57, 0.55)), (scr * 0.2, (0.9, 0.9, 0.9)))
    save(out, "metal", alb, -0.00002 * scr + 0.00001 * fine, np.clip(0.78 + 0.22 * bloom + 0.1 * scr, 0, 1), metal=np.ones((N, N), np.float32))


def card(out):
    """Corrugated cardboard: kraft brown, its fibres, the flutes just showing through as lines."""
    N, u, v = use(512, 0.8)
    flute = np.sin(v * TAU * 0.8 / 0.007); fibre = np.clip(blur(strokes(900, 1301, (10, 60), 1, 0.0, 3.2, (0.3, 1.0), 0.05), 0.5) * 1.3, 0, 1)
    slow = noise(1302, 2.5, 1, 8); fine = noise(1303, 1.0, 60, 250); crease = np.clip(blur(strokes(5, 1304, (200, 500), 1, 0.4, 1.5, (0.6, 1.0), 0.03), 0.9) * 1.5, 0, 1)
    alb = colour((0.39, 0.265, 0.145), (0.5 + 0.5 * np.tanh(slow), (0.45, 0.315, 0.175)), (fibre * 0.25, (0.52, 0.39, 0.24)), ((flute * 0.5 + 0.5) * 0.06, (0.33, 0.22, 0.12)), (crease * 0.3, (0.52, 0.40, 0.26)))
    alb *= (0.96 + 0.04 * fine.clip(-2, 2) / 2)[..., None]
    save(out, "card", alb, 0.00006 * flute + 0.00005 * fibre - 0.0003 * crease, np.clip(0.94 + 0.04 * fine.clip(-1, 1), 0, 1))


# ------------------------------------------------------------------------------------------------ the rug
def rug(out):
    """The living room's rug, laid once across what it covers: a madder-red field of small stepped crosses, guard stripes, and a
    border of running hooks on indigo. Drawn for this place."""
    N, u, v = use(1024, 2.0)                                                         # (it is stretched to the rug's own shape: 2.0 by 2.9 m)
    ex, ey = np.minimum(u, 1 - u), np.minimum(v, 1 - v) * 1.45                         # distance in from the edges, in the rug's own proportions (the long way counts for more)
    e = np.minimum(ex, ey)
    border = (e < 0.105).astype(np.float32); guard1 = ((e >= 0.105) & (e < 0.122)).astype(np.float32); guard2 = ((e >= 0.122) & (e < 0.134)).astype(np.float32); outer = (e < 0.018).astype(np.float32)
    # the border's hooks: a square wave that steps, running round
    along = np.where(ex < ey, v * 1.45, u); depth = np.clip((e - 0.018) / 0.087, 0, 1); k = along * 22.0; ph = (k % 1.0)
    hook = (((ph < 0.5) & (depth > 0.25) & (depth < 0.55)) | ((ph >= 0.5) & (depth > 0.55) & (depth < 0.8)) | ((np.abs(ph - 0.5) < 0.09) & (depth > 0.25) & (depth < 0.8)) | ((ph < 0.09) & (depth > 0.25) & (depth < 0.8))).astype(np.float32) * border * (1 - outer)
    # the field: stepped crosses on a grid, every other one a different colour
    fu, fv = (u - 0.134) / (1 - 0.268), (v - 0.134 / 1.45) / (1 - 0.268 / 1.45); nx, ny = 5, 8
    cx = (fu * nx) % 1.0 - 0.5; cy = (fv * ny) % 1.0 - 0.5; ix = np.floor(fu * nx).astype(int); iy = np.floor(fv * ny).astype(int)
    ax, ay = np.abs(cx), np.abs(cy); step = np.floor(np.minimum(ax, ay) * 12) / 12
    cross = ((np.maximum(ax, ay) < 0.36) & (np.minimum(ax, ay) < 0.085)).astype(np.float32) + (((ax < 0.17) & (ay < 0.17))).astype(np.float32); cross = np.clip(cross, 0, 1)
    heart = ((ax < 0.05) & (ay < 0.05)).astype(np.float32); tips = (((np.maximum(ax, ay) > 0.30) & (np.maximum(ax, ay) < 0.36)) & (np.minimum(ax, ay) < 0.13)).astype(np.float32)
    alt = ((ix + iy) % 2).astype(np.float32); field = 1 - np.clip(border + guard1 + guard2, 0, 1)
    speck = (((np.abs(ax - 0.5) < 0.03) & (np.abs(ay - 0.5) < 0.03))).astype(np.float32)
    abrash = noise(1401, 2.2, 1, 30, sx=14.0, sy=0.7) * 0.5; wear = 0.5 + 0.5 * np.tanh(noise(1402, 2.6, 1, 5) * 1.1 - 0.3); knot = noise(1403, 1.0, 80, 500)
    red = np.array([0.33, 0.055, 0.045]); indigo = np.array([0.035, 0.055, 0.14]); cream = np.array([0.56, 0.47, 0.32]); mustard = np.array([0.50, 0.32, 0.07]); teal = np.array([0.05, 0.19, 0.19])
    alb = colour(red, (field * cross * (1 - alt), cream), (field * cross * alt, indigo), (field * tips * alt, mustard), (field * heart * (1 - alt), red), (field * heart * alt, cream), (field * speck, teal),
                 (border, indigo), (hook, cream), (outer, red * 0.7), (guard1, mustard), (guard2, cream))
    alb *= (1 + 0.10 * abrash + 0.05 * knot.clip(-2, 2) / 2)[..., None]; alb = colour(alb, (wear * 0.18, (0.36, 0.28, 0.22)))
    rib = np.sin(v * TAU * 180)
    save(out, "rug", np.clip(alb, 0, 1), 0.0002 * rib + 0.0001 * knot, np.clip(0.95 + 0.03 * knot.clip(-1, 1), 0, 1))


SETS = {"boards": boards, "lino": lino, "hex": hexes, "plaster": plaster, "wallpaper": wallpaper, "ceramic": ceramic, "brick": brick, "slate": slate, "woodfine": woodfine, "fabric": fabric, "paint": paint, "metal": metal, "card": card, "rug": rug}

if __name__ == "__main__":
    out = sys.argv[1]; os.makedirs(out, exist_ok=True); only = sys.argv[2:]
    print("texture sets:")
    for name, make in SETS.items():
        if not only or name in only: make(out)
