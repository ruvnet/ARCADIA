"""The wanderer who stands in until an artist's hero arrives.

docs/ADR-001.txt asks for a rigged GLB made or cleaned up by an artist; the brief says "Load /assets/hero.glb; if missing, use a
stand-in and tell me". This is the stand-in: built here as plain arrays, given a skeleton, weights and two clips in Blender, and
exported as a GLB with the same things in it that a real hero must have (see docs/HERO.md), so that swapping the file is all the
change there is.

    python hero.py <build folder> [--blend] [--preview]

The design is our own: a traveller, not a swordsman. A wide low sedge hat, a straw rain cape in three tiers over the shoulders, a
bedroll strapped across it, a long dark cloak beneath (the cloth the page simulates), split trousers, wrapped shins, straw sandals.

Frame: Arcadia's (geo.py): x to the right, y up, the figure faces +z; so its left hand is at +x. Metres; 1.80 tall without the hat.
"""
import sys, os, json, argparse
import numpy as np
from geo import Soup, cbox, lathe, euler, rot_x, rot_y, rot_z, TAU

ap = argparse.ArgumentParser(); ap.add_argument("build"); ap.add_argument("--blend", action="store_true"); ap.add_argument("--preview", action="store_true"); args = ap.parse_args()
B = args.build; os.makedirs(B, exist_ok=True)
rng = np.random.default_rng(1802)
DEG = np.pi / 180

# ------------------------------------------------------------------------------------------------ the skeleton
HIPS, SPINE, CHEST, NECK, HEAD, CROWN = 0.98, 1.10, 1.26, 1.50, 1.58, 1.80
SH = np.array([0.19, 1.46, 0.0]); EL = np.array([0.21, 1.17, 0.0]); WR = np.array([0.225, 0.91, 0.03]); TIP = np.array([0.23, 0.80, 0.04])
HIPJ = np.array([0.095, 0.94, 0.0]); KNEE = np.array([0.095, 0.51, 0.0]); ANKLE = np.array([0.095, 0.085, 0.0]); BALL = np.array([0.095, 0.02, 0.14]); TOE = np.array([0.095, 0.02, 0.22])
L1 = float(np.linalg.norm(HIPJ - KNEE)); L2 = float(np.linalg.norm(KNEE - ANKLE))
mirror = lambda p: np.array([-p[0], p[1], p[2]])
SKELETON = [("root", None, (0, 0, 0), (0, 0.12, 0)), ("hips", "root", (0, HIPS, 0), (0, SPINE, 0)), ("spine", "hips", (0, SPINE, 0), (0, CHEST, 0)), ("chest", "spine", (0, CHEST, 0), (0, NECK, 0)),
            ("neck", "chest", (0, NECK, 0), (0, HEAD, 0.01)), ("head", "neck", (0, HEAD, 0.01), (0, CROWN, 0.01))]
for s, sg in (("L", 1), ("R", -1)):
    f = (lambda p: p) if sg > 0 else mirror
    SKELETON += [(f"clavicle_{s}", "chest", (0.03 * sg, 1.46, 0), tuple(f(SH))), (f"upper_arm_{s}", f"clavicle_{s}", tuple(f(SH)), tuple(f(EL))), (f"forearm_{s}", f"upper_arm_{s}", tuple(f(EL)), tuple(f(WR))),
                 (f"hand_{s}", f"forearm_{s}", tuple(f(WR)), tuple(f(TIP))), (f"thigh_{s}", "hips", tuple(f(HIPJ)), tuple(f(KNEE))), (f"shin_{s}", f"thigh_{s}", tuple(f(KNEE)), tuple(f(ANKLE))),
                 (f"foot_{s}", f"shin_{s}", tuple(f(ANKLE)), tuple(f(BALL))), (f"toe_{s}", f"foot_{s}", tuple(f(BALL)), tuple(f(TOE)))]
BONES = [b[0] for b in SKELETON]; BI = {n: i for i, n in enumerate(BONES)}; NB = len(BONES)

# ------------------------------------------------------------------------------------------------ weights
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, np.float64) - a) / (b - a), 0, 1))


def weights(P, rules):
    """rules: [(bone, amount per vertex), ...] -> (n, NB), each row summing to one."""
    W = np.zeros((len(P), NB))
    for bone, w in rules: W[:, BI[bone]] += np.broadcast_to(w, (len(P),))
    W = np.maximum(W, 0); return W / np.maximum(1e-9, W.sum(1, keepdims=True))


def trunk_w(P, band=0.05):
    """Up the spine: each bone takes over from the one below across its joint."""
    y = P[:, 1]; s = [ss(j - band, j + band, y) for j in (SPINE, CHEST, NECK, HEAD)]
    return [("hips", 1 - s[0]), ("spine", s[0] - s[1]), ("chest", s[1] - s[2]), ("neck", s[2] - s[3]), ("head", s[3])]


def side_of(P):
    return np.where(P[:, 0] >= 0, 1.0, 0.0), np.where(P[:, 0] < 0, 1.0, 0.0)


def leg_w(P, hip_band=0.07, knee_band=0.06, knee_max=1.0):
    """Down a leg: hips, thigh, shin, foot, toe. knee_max < 1: loose cloth that only half follows the shin."""
    y, z = P[:, 1], P[:, 2]; l, r = side_of(P)
    hip = ss(HIPJ[1] - hip_band, HIPJ[1] + hip_band, y); shin = (1 - ss(KNEE[1] - knee_band, KNEE[1] + knee_band, y)) * knee_max
    foot = 1 - ss(ANKLE[1] - 0.025, ANKLE[1] + 0.035, y); toe = foot * ss(0.105, 0.165, z)
    out = [("hips", hip)]
    for s, m in (("L", l), ("R", r)): out += [(f"thigh_{s}", (1 - hip) * (1 - shin) * m), (f"shin_{s}", (1 - hip) * shin * (1 - foot) * m), (f"foot_{s}", (1 - hip) * shin * (foot - toe) * m), (f"toe_{s}", (1 - hip) * shin * toe * m)]
    return out


def arm_w(P, top=0.05, band=0.05):
    """Down an arm: chest and clavicle at the shoulder, upper arm, forearm, hand."""
    y = P[:, 1]; l, r = side_of(P); sh = ss(SH[1] - top, SH[1] + top * 1.6, y); el = 1 - ss(EL[1] - band, EL[1] + band, y); wr = 1 - ss(WR[1] - 0.03, WR[1] + 0.03, y)
    out = [("chest", sh * 0.5)]
    for s, m in (("L", l), ("R", r)): out += [(f"clavicle_{s}", sh * 0.5 * m), (f"upper_arm_{s}", (1 - sh) * (1 - el) * m), (f"forearm_{s}", (1 - sh) * (el - wr) * m), (f"hand_{s}", (1 - sh) * wr * m)]
    return out


def cape_w(P):
    """The straw cape and what is tied over it: carried by the chest and the spine, lifted a little by each upper arm."""
    y, ax = P[:, 1], np.abs(P[:, 0]); l, r = side_of(P); low = 1 - ss(1.02, 1.30, y); arm = ss(0.15, 0.27, ax) * ss(1.0, 1.25, y) * 0.34; neck = ss(1.44, 1.52, y) * 0.5
    return [("chest", (1 - low * 0.6) * (1 - arm) * (1 - neck)), ("spine", low * 0.6 * (1 - arm) * (1 - neck)), ("neck", neck * (1 - arm)), ("upper_arm_L", arm * l), ("upper_arm_R", arm * r)]


def cloak_w(P):
    """The cloak when nothing simulates it: hung from the chest, swung a little by the thighs."""
    y = P[:, 1]; l, r = side_of(P); s1 = ss(SPINE - 0.08, CHEST, y); s0 = ss(HIPS - 0.12, SPINE, y); th = (1 - ss(0.55, 0.95, y)) * 0.42; side = ss(0.02, 0.16, np.abs(P[:, 0]))
    return [("chest", s1), ("spine", (s0 - s1).clip(0)), ("hips", (1 - s0) * (1 - th)), ("thigh_L", (1 - s0) * th * (0.5 + 0.5 * side * (2 * l - 1))), ("thigh_R", (1 - s0) * th * (0.5 - 0.5 * side * (2 * l - 1)))]


# ------------------------------------------------------------------------------------------------ gathering the pieces
PARTS = []          # (object, material, arrays, weights)


def piece(obj, build, weigh, dirt=None):
    s = Soup(); build(s)
    for mat, a in s.arrays().items():
        P = a["position"]; a["color"][:, 0] = np.clip((1 - ss(0.05, 0.75, P[:, 1])) * 0.85 + rng.random(len(P)) * 0.06, 0, 1) if dirt is None else dirt   # mud climbs from the hem
        a["color"][:, 3] = np.clip(1 - ss(0.0, 0.5, P[:, 1]), 0, 1) * 0.8                                                                      # and the damp with it
        rules = weigh(P); PARTS.append((obj, mat, a, weights(P, rules) if isinstance(rules, list) else rules))


def raw(obj, mat, P, N, UV, T, weigh, shade=0.5, uv1=None):
    s = Soup(); s.add(mat, P, N, UV, T, shade); a = s.arrays()[mat]
    a["color"][:, 0] = np.clip((1 - ss(0.05, 0.75, a["position"][:, 1])) * 0.85, 0, 1); a["color"][:, 3] = np.clip(1 - ss(0.0, 0.5, a["position"][:, 1]), 0, 1) * 0.8
    if uv1 is not None: a["uv1"] = np.asarray(uv1, np.float64)
    rules = weigh(a["position"]); PARTS.append((obj, mat, a, weights(a["position"], rules) if isinstance(rules, list) else rules))


def quad(P, N, UV, T, corners, normal, uvs):
    """Four corners in order round the quad, turned so that it faces along `normal`."""
    c = [np.asarray(q, np.float64) for q in corners]; i0 = len(P)
    if np.cross(c[1] - c[0], c[2] - c[0]) @ np.asarray(normal) < 0: c = c[::-1]; uvs = uvs[::-1]
    P += c; N += [np.asarray(normal, np.float64)] * 4; UV += list(uvs); T += [[i0, i0 + 1, i0 + 2], [i0, i0 + 2, i0 + 3]]


def tube(s, mat, a, b, radii, n=14, squash=(1.0, 1.0), tile=1.0, caps=(False, False), roll=0.0):
    """A lathe laid from point a to point b. radii: [(radius, how far along 0..1), ...]."""
    a = np.asarray(a, np.float64); b = np.asarray(b, np.float64); d = b - a; L = np.linalg.norm(d); y = d / L
    ref = np.array([0, 0, 1.0]) if abs(y[2]) < 0.9 else np.array([1.0, 0, 0]); x = np.cross(y, ref); x /= np.linalg.norm(x); z = np.cross(x, y)
    lathe(s, mat, [(r, t * L) for r, t in radii], a, np.stack([x, y, z], 1) @ rot_y(roll), n=n, rng=rng, tile=tile, caps=caps, squash=squash)


def ball(s, mat, at, radii, n=16, m=10, tile=1.0, R=None, cut=None):
    """An ellipsoid (radii: x, y, z)."""
    prof = [(max(1e-4, np.sin(np.pi * k / m)), -np.cos(np.pi * k / m)) for k in range(m + 1)]
    t = Soup(); lathe(t, mat, prof, (0, 0, 0), None, n=n, rng=rng, tile=tile, caps=(False, False)); a = t.arrays()[mat]
    P = a["position"] * np.asarray(radii); N = a["normal"] / np.asarray(radii); T = a["index"].reshape(-1, 3)
    if cut is not None: keep = ~np.all(cut(P[T] + np.asarray(at)), axis=1); T = T[keep]
    R = np.eye(3) if R is None else R
    s.add(mat, P @ R.T + np.asarray(at, np.float64), N @ R.T, a["uv"], T, rng.random())


# ------------------------------------------------------------------------------------------------ the body and its clothes
def build_body():
    oval = (1.0, 0.70)
    # robe, sash
    piece("Body", lambda s: lathe(s, "cloth_indigo", [(0.165, 0.90), (0.175, 0.98), (0.166, 1.08), (0.17, 1.20), (0.19, 1.32), (0.185, 1.40), (0.14, 1.46), (0.078, 1.50), (0.062, 1.55)], (0, 0, 0), n=28, rng=rng, tile=1.0, squash=oval, caps=(False, False)),
          lambda P: [(b, w * (1 - 0.5 * ss(0.12, 0.2, np.abs(P[:, 0])) * ss(1.36, 1.44, P[:, 1]))) for b, w in trunk_w(P)] + [(f"clavicle_{s}", 0.5 * ss(0.12, 0.2, np.abs(P[:, 0])) * ss(1.36, 1.44, P[:, 1]) * m) for s, m in zip("LR", side_of(P))])
    piece("Body", lambda s: lathe(s, "cloth_rust", [(0.172, 1.0), (0.183, 1.012), (0.184, 1.088), (0.172, 1.1)], (0, 0, 0), n=28, rng=rng, tile=0.5, squash=(1.0, 0.72), caps=(False, False)), trunk_w)
    # split trousers, wrapped shins, socks and sandals
    for sg in (1, -1):
        x = 0.1 * sg
        piece("Body", lambda s: lathe(s, "cloth_dark", [(0.127, 0.40), (0.13, 0.52), (0.126, 0.72), (0.118, 0.9), (0.1, 0.99)], (x, 0, 0), n=18, rng=rng, tile=1.0, squash=(0.86, 1.0), caps=(False, False)), lambda P: leg_w(P, knee_band=0.12, knee_max=0.5))
        piece("Body", lambda s: lathe(s, "cloth_grey", [(0.046, 0.075), (0.049, 0.13), (0.06, 0.3), (0.063, 0.4), (0.058, 0.52)], (0.095 * sg, 0, 0), n=14, rng=rng, tile=0.5, caps=(False, False)), leg_w)
        for k in range(4):          # the cords that bind the wrap
            rr = 0.05 + 0.011 * np.sin(np.pi * (0.12 + 0.1 * k) / 0.45); tip = euler(rng.uniform(-9, 9), 0, rng.uniform(-9, 9))
            piece("Body", lambda s: lathe(s, "cloth_rust", [(rr, 0.0), (rr + 0.004, 0.006), (rr, 0.012)], (0.095 * sg, 0.12 + 0.1 * k, 0), tip, n=14, rng=rng, tile=0.25, caps=(False, False)), leg_w)
        piece("Body", lambda s: cbox(s, "cloth_grey", (0.088, 0.078, 0.245), (0.095 * sg, 0.062, 0.055), None, chamfer=0.028, grain=2, rng=rng, tile=0.5), leg_w)
        piece("Body", lambda s: cbox(s, "straw", (0.102, 0.02, 0.272), (0.095 * sg, 0.012, 0.058), None, chamfer=0.006, grain=2, rng=rng, tile=0.25), leg_w)
        def ties(s):                # the sandal's ties, up over the foot from each side of the sole
            for z in (0.03, 0.12):
                for e in (-1, 1): tube(s, "straw", (0.095 * sg + e * 0.047, 0.026, z), (0.095 * sg, 0.104, z - 0.012), [(0.005, 0), (0.005, 1)], n=5, tile=0.25)
        piece("Body", ties, leg_w)
        # sleeve, arm guard, hand
        f = (lambda p: p) if sg > 0 else mirror
        piece("Body", lambda s: tube(s, "cloth_indigo", f(SH + [-0.012, 0.012, 0]), f(EL), [(0.05, 0), (0.078, 0.16), (0.08, 1.0)], n=14, tile=1.0), arm_w)
        piece("Body", lambda s: tube(s, "cloth_indigo", f(EL), f(EL + (WR - EL) * 0.55), [(0.08, 0), (0.092, 1.0)], n=14, tile=1.0), arm_w)
        piece("Body", lambda s: tube(s, "cloth_grey", f(EL + (WR - EL) * 0.2), f(WR), [(0.05, 0), (0.046, 0.5), (0.036, 1.0)], n=12, tile=0.5), arm_w)
        piece("Body", lambda s: ball(s, "skin", f(WR + (TIP - WR) * 0.55), (0.036, 0.07, 0.022), n=10, m=8, R=euler(8, 0, 2 * sg)), arm_w)
    # head: neck, skull, hair gathered at the nape, a scarf wound up over the mouth
    piece("Body", lambda s: lathe(s, "skin", [(0.052, 1.47), (0.05, 1.62)], (0, 0, 0.005), n=12, rng=rng, tile=0.5, caps=(False, False)), trunk_w)
    piece("Body", lambda s: ball(s, "skin", (0, 1.688, 0.012), (0.088, 0.117, 0.1), n=20, m=12), lambda P: [("head", 1.0)])
    piece("Body", lambda s: ball(s, "hair", (0, 1.697, 0.002), (0.0925, 0.115, 0.105), n=20, m=12, cut=lambda Q: (Q[..., 2] > 0.035) & (Q[..., 1] < 1.745)), lambda P: [("head", 1.0)])
    piece("Body", lambda s: ball(s, "hair", (0, 1.655, -0.108), (0.036, 0.03, 0.034), n=10, m=6), lambda P: [("head", 1.0)])
    for sg in (1, -1): piece("Body", lambda s: ball(s, "hair", (0.034 * sg, 1.708, 0.094), (0.013, 0.0075, 0.006), n=8, m=5), lambda P: [("head", 1.0)])          # eyes, in the hat's shadow

    def scarf(s):
        t = Soup(); lathe(t, "cloth_grey", [(0.076, 1.455), (0.09, 1.495), (0.094, 1.54), (0.088, 1.585), (0.074, 1.61)], (0, 0, 0.006), n=22, rng=rng, tile=0.5, caps=(False, False), squash=(1.0, 1.1)); a = t.arrays()["cloth_grey"]
        P = a["position"].copy(); P[:, 1] += 0.5 * P[:, 2] * ss(1.49, 1.6, P[:, 1])                          # higher at the front, over the mouth, than at the nape
        s.add("cloth_grey", P, a["normal"], a["uv"], a["index"].reshape(-1, 3), 0.4)
    piece("Body", scarf, trunk_w)


def build_hat():
    """A wide low hat of sedge: a shallow dome, bound at the rim, its reeds running from the crown outwards."""
    n = 44; prof = [(0.338, 0.0), (0.327, 0.012), (0.272, 0.05), (0.2, 0.095), (0.12, 0.135), (0.05, 0.16), (0.006, 0.166)]
    R = rot_x(7 * DEG); at = np.array([0, 1.752, 0.006]); wob = lambda a: 1 + 0.014 * np.sin(3 * a + 1) + 0.008 * np.sin(7 * a)
    for inner in (False, True):
        P, N, UV, T = [], [], [], []
        m = len(prof); L = np.concatenate([[0], np.cumsum([np.hypot(prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1]) for k in range(m - 1)])])
        for k, (r, y) in enumerate(prof):
            for i in range(n + 1):
                a = i / n * TAU; rr = r * wob(a) - (0.006 if inner else 0)
                P.append((rr * np.cos(a), y - (0.006 if inner else 0), rr * np.sin(a)))
                k0, k1 = max(0, k - 1), min(m - 1, k + 1); dr, dy = prof[k1][0] - prof[k0][0], prof[k1][1] - prof[k0][1]; l = np.hypot(dr, dy)
                nn = np.array([np.cos(a) * dy / l, -dr / l, np.sin(a) * dy / l]) * (-1 if dy < 0 else 1); nn = nn if nn[1] > -0.2 else -nn
                N.append(-nn if inner else nn); UV.append((a / TAU * 8.0, L[k] / 0.25))                 # eight repeats round, reeds along the profile
        for k in range(m - 1):
            for i in range(n):
                a, b, c, d = k * (n + 1) + i, k * (n + 1) + i + 1, (k + 1) * (n + 1) + i + 1, (k + 1) * (n + 1) + i
                T += [[a, b, c], [a, c, d]] if inner else [[a, c, b], [a, d, c]]
        P = np.array(P) @ R.T + at; raw("Body", "straw", P, np.array(N) @ R.T, UV, T, lambda Q: [("head", 1.0)], shade=0.35 if inner else 0.6)
    piece("Body", lambda s: lathe(s, "wood_dark", [(0.33, -0.006), (0.342, -0.002), (0.343, 0.008), (0.333, 0.013)], at, R, n=n, rng=rng, tile=0.25, caps=(False, False)), lambda Q: [("head", 1.0)])       # the rim's binding
    piece("Body", lambda s: lathe(s, "cloth_grey", [(0.058, 0.158), (0.034, 0.168), (0.004, 0.172)], at, R, n=14, rng=rng, tile=0.25, caps=(False, False)), lambda Q: [("head", 1.0)])           # the crown patch
    # reeds worked loose at the rim
    P, N, UV, T = [], [], [], []
    for k in range(52):
        a = rng.uniform(0, TAU); base = np.array([0.335 * np.cos(a), 0.004, 0.335 * np.sin(a)]); out = np.array([np.cos(a + rng.uniform(-0.5, 0.5)), rng.uniform(-0.55, 0.1), np.sin(a + rng.uniform(-0.5, 0.5))]); out /= np.linalg.norm(out)
        ln = rng.uniform(0.03, 0.085); side = np.cross(out, [0, 1, 0]); side /= np.linalg.norm(side); w = 0.0035; nn = np.cross(side, out); nn = nn if nn[1] > 0 else -nn
        quad(P, N, UV, T, [base - side * w, base + side * w, base + out * ln + side * w * 0.3, base + out * ln - side * w * 0.3], nn, [(0, 0), (0.02, 0), (0.02, ln * 4), (0, ln * 4)])
    raw("Body", "straw_loose", np.array(P) @ R.T + at, np.array(N) @ R.T, UV, T, lambda Q: [("head", 1.0)], shade=0.7)


TIERS = [  # the straw cape: (top y, top half-widths x z, hem y, hem half-widths x z, bundles, how soon it spreads: under 1 = at once)
    (1.525, (0.12, 0.105), 1.30, (0.34, 0.24), 46, 0.5),          # (the top tier has the shoulders to cover)
    (1.39, (0.25, 0.165), 1.10, (0.355, 0.255), 52, 0.85),
    (1.21, (0.27, 0.19), 0.90, (0.375, 0.275), 58, 0.85)]
GAP = 46 * DEG          # the cape is open at the front


def build_cape():
    loose_P, loose_N, loose_UV, loose_T = [], [], [], []
    for ti, (y0, (ax0, az0), y1, (ax1, az1), nb, flare) in enumerate(TIERS):
        P, N, UV, T = [], [], [], []
        for b in range(nb):
            # a bundle of straw: a strip four rows long, a little wider than its share so that it laps its neighbours
            a_mid = GAP / 2 + (TAU - GAP) * (b + 0.5) / nb; da = (TAU - GAP) / nb * 0.72; hem = y1 + rng.uniform(-0.055, 0.03); lift = rng.uniform(-0.006, 0.012); yaw = rng.uniform(-0.3, 0.3); u0 = rng.random() * 4
            for r in range(5):
                t = r / 4; y = y0 + (hem - y0) * t; bow = np.sin(np.pi * t) * 0.022 + lift * t; ax = ax0 + (ax1 - ax0) * t ** flare + bow; az = az0 + (az1 - az0) * t ** flare + bow
                for e in (-1, 1):
                    a = a_mid + e * da * (0.75 + 0.25 * t)          # (angle from straight ahead, +z, going round by +x)
                    p = np.array([ax * np.sin(a), y, az * np.cos(a)]); nn = np.array([np.sin(a + yaw) / max(ax, 1e-3) * 0.3, 0.32 - 0.25 * t, np.cos(a + yaw) / max(az, 1e-3) * 0.3]); nn /= np.linalg.norm(nn)
                    P.append(p); N.append(nn); UV.append((u0 + (e + 1) * 0.5 * da * (ax + az) / 2 / 0.25, t * (y0 - hem) / 0.25))
            i0 = b * 10
            for r in range(4):
                a, b2, c, d = i0 + r * 2, i0 + r * 2 + 1, i0 + r * 2 + 3, i0 + r * 2 + 2
                T += [[a, c, b2], [a, d, c]]
            # and a few straws that have worked out of it
            for _ in range(3 if ti else 2):
                t = rng.uniform(0.55, 1.0); y = y0 + (hem - y0) * t; ax = ax0 + (ax1 - ax0) * t ** flare + 0.02; az = az0 + (az1 - az0) * t ** flare + 0.02; a = a_mid + rng.uniform(-1, 1) * da
                base = np.array([ax * np.sin(a), y, az * np.cos(a)]); out = np.array([np.sin(a) * rng.uniform(0.15, 0.7), -1.0, np.cos(a) * rng.uniform(0.15, 0.7)]) + rng.normal(size=3) * 0.18; out /= np.linalg.norm(out)
                ln = rng.uniform(0.05, 0.14); side = np.cross(out, [np.sin(a), 0, np.cos(a)]); side /= np.linalg.norm(side); w = 0.004; nn = np.cross(side, out); nn = nn if nn @ np.array([np.sin(a), 0, np.cos(a)]) > 0 else -nn
                quad(loose_P, loose_N, loose_UV, loose_T, [base - side * w, base + side * w, base + out * ln + side * w * 0.3, base + out * ln - side * w * 0.3], nn, [(0, 0), (0.02, 0), (0.02, ln * 4), (0, ln * 4)])
        raw("Body", "straw_thatch", P, N, UV, T, cape_w, shade=0.45 + 0.12 * ti)
    raw("Body", "straw_loose", loose_P, loose_N, loose_UV, loose_T, cape_w, shade=0.7)
    # the cord that ties it at the throat
    piece("Body", lambda s: lathe(s, "cloth_rust", [(0.108, 0.0), (0.116, 0.008), (0.108, 0.016)], (0, 1.492, 0.002), n=20, rng=rng, tile=0.25, caps=(False, False)), cape_w)
    # the bedroll: a rush mat rolled and tied, slung across the back over the cape
    zc = -0.312; yc = 1.30; tilt = rot_z(81 * DEG)          # (its axis across the back, one end a little higher)
    piece("Body", lambda s: lathe(s, "straw", [(0.02, -0.235), (0.066, -0.232), (0.069, -0.2), (0.069, 0.2), (0.066, 0.232), (0.02, 0.235)], (0, yc, zc), tilt, n=18, rng=rng, tile=0.25, caps=(True, True)), cape_w)
    for t in (-0.15, 0.15): piece("Body", lambda s: lathe(s, "cloth_rust", [(0.0695, t - 0.008), (0.074, t), (0.0695, t + 0.008)], (0, yc, zc), tilt, n=18, rng=rng, tile=0.25, caps=(False, False)), cape_w)

    def over(y):                # how far out the cape reaches at a height: the outermost tier that covers it
        best = (0.0, 0.0)
        for y0, (ax0, az0), y1, (ax1, az1), _, flare in TIERS:
            if y1 - 0.03 <= y <= y0:
                t = (y0 - y) / (y0 - y1); bow = np.sin(np.pi * min(1, t)) * 0.022; best = max(best, (ax0 + (ax1 - ax0) * t ** flare + bow, az0 + (az1 - az0) * t ** flare + bow))
        return best
    # the strap it hangs from: over the left shoulder, under the right arm, lying on the straw all the way round
    P, N, UV, T = [], [], [], []; n = 56
    for i in range(n + 1):
        a = i / n * TAU; y = 1.265 + 0.17 * np.sin(a); ax, az = over(y); out = np.array([np.sin(a) / max(ax, 1e-3), 0.25, np.cos(a) / max(az, 1e-3)]); out /= np.linalg.norm(out)
        for e in (-1, 1): P.append(((ax + 0.013) * np.sin(a), y + e * 0.017, (az + 0.013) * np.cos(a))); N.append(out); UV.append((i / n * 7, (e + 1) * 0.07))
    for i in range(n): a, b, c, d = i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2; T += [[a, c, b], [a, d, c]]
    raw("Body", "cloth_rust", P, N, UV, T, cape_w, shade=0.4)


CLOAK = {"cols": 25, "rows": 15, "top": 1.43, "hem": 0.36, "spread": 128 * DEG}


def build_cloak():
    """The long cloak under the cape: a sheet of cloth from the shoulders to the calf, open at the front. It leaves here hanging
    still and skinned (what a page that simulates nothing shows); its second UV says where each vertex is in the sheet, and its
    colour's red how firmly it is pinned, which is what the simulation reads."""
    nc, nr = CLOAK["cols"], CLOAK["rows"]; P, N, UV, UV1, T, PIN = [], [], [], [], [], []
    for j in range(nr):
        v = j / (nr - 1); y = CLOAK["top"] + (CLOAK["hem"] - CLOAK["top"]) * v; ax = 0.235 + 0.135 * v ** 0.8; az = 0.168 + 0.132 * v ** 0.8
        for i in range(nc):
            u = i / (nc - 1); a = np.pi + (u - 0.5) * 2 * CLOAK["spread"]          # (pi: straight behind)
            fold = 1 + v * (0.06 * np.sin(u * 9 * np.pi + 0.7) + 0.028 * np.sin(u * 23 * np.pi + 2.1))          # the cloth hangs in folds, deeper towards the hem
            yy = y + (rng.uniform(-0.022, 0.012) if j == nr - 1 else 0)
            P.append((ax * fold * np.sin(a), yy, az * fold * np.cos(a))); nn = np.array([np.sin(a) / ax, 0.12, np.cos(a) / az]); N.append(nn / np.linalg.norm(nn))
            UV.append((u * 2 * CLOAK["spread"] * (ax + az) / 2 / 1.0, v * (CLOAK["top"] - CLOAK["hem"]) / 1.0)); UV1.append((u, v)); PIN.append(1.0 if j <= 1 else 0.45 if j == 2 else 0.0)
    for j in range(nr - 1):
        for i in range(nc - 1):
            a, b, c, d = j * nc + i, j * nc + i + 1, (j + 1) * nc + i + 1, (j + 1) * nc + i
            T += [[a, c, b], [a, d, c]]
    raw("Cloak", "cloth_dark", P, N, UV, T, cloak_w, shade=0.5, uv1=UV1)
    a = PARTS[-1][2]; a["color"][:, 1] = np.array(PIN)          # (green: how firmly pinned; red stays the mud at the hem)


build_body(); build_hat(); build_cape(); build_cloak()
n_tri = sum(len(a["index"]) for _, _, a, _ in PARTS); n_vert = sum(len(a["position"]) for _, _, a, _ in PARTS)          # (a Soup keeps its triangles three to a row); n_vert = sum(len(a["position"]) for _, _, a, _ in PARTS)
print(f"stand-in: {n_tri} triangles, {n_vert} vertices, {len({m for _, m, _, _ in PARTS})} materials, {NB} bones")

# ------------------------------------------------------------------------------------------------ the two clips
# A pose is, for each bone, a turn expressed in the figure's own axes as its parent carries them (so a thigh's swing is about x
# whatever the hips are doing), and for the hips a shift as well.
FPS = 30
STRIDE = 1.26          # metres the figure would cover in one cycle of the walk: the page plays the clip faster or slower to match its feet to the ground
STANCE = 0.62


def leg_ik(hip, ankle):
    """Thigh and shin angles about x (0: straight down; positive: the knee end behind) for a hip joint and an ankle in the y-z plane."""
    d = ankle - hip; dist = float(np.clip(np.hypot(d[1], d[2]), 0.05, L1 + L2 - 1e-4)); base = np.arctan2(-d[2], -d[1])
    a = np.arccos(np.clip((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1)); k = np.arccos(np.clip((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1))
    thigh = base - a; return thigh, thigh + (np.pi - k)          # the knee bends forwards


def foot_path(phi):
    """Where the ankle is, relative to the hip joint's place on the ground under a body that is walking on the spot, and how the
    foot is pitched (positive: toes down), at phase phi of the cycle (0: this heel strikes)."""
    ease = lambda t: t * t * (3 - 2 * t)
    if phi < STANCE:
        ball_z = 0.40 - STRIDE * phi; pitch = -15 * DEG * (1 - ease(min(1, phi / 0.09))) if phi < 0.09 else 42 * DEG * ease(max(0, (phi - 0.36) / (STANCE - 0.36))) ** 1.25
        if pitch <= 0: return np.array([0.085 + 0.012 * (-pitch / (15 * DEG)), ball_z - 0.14]), pitch, 0.0          # heel down, toes still coming down
        return np.array([0.02 + 0.065 * np.cos(pitch) + 0.14 * np.sin(pitch), ball_z + 0.065 * np.sin(pitch) - 0.14 * np.cos(pitch)]), pitch, -pitch * 0.75        # the heel rises; the toes stay flat
    u = (phi - STANCE) / (1 - STANCE); p0 = 42 * DEG; a0 = np.array([0.02 + 0.065 * np.cos(p0) + 0.14 * np.sin(p0), 0.40 - STRIDE * STANCE + 0.065 * np.sin(p0) - 0.14 * np.cos(p0)]); a1 = np.array([0.097, 0.26])
    e = ease(u); return np.array([a0[0] + (a1[0] - a0[0]) * e + 0.075 * np.sin(np.pi * u) ** 1.5, a0[1] + (a1[1] - a0[1]) * (e * 0.85 + u * 0.15)]), p0 + (-15 * DEG - p0) * ease(min(1, u * 1.25)), -p0 * 0.75 * (1 - ease(min(1, u * 3)))


def walk(phi):
    c1, s1, c2 = np.cos(TAU * phi), np.sin(TAU * phi), np.cos(2 * TAU * phi)
    yaw = -7 * DEG * c1; roll = 3 * DEG * s1; lean = 1.2 * DEG
    Rh = rot_y(yaw) @ rot_z(roll) @ rot_x(lean); shift = np.array([0.02 * s1, -0.032 - 0.012 * c2, 0.0])
    pose = {"hips": (Rh, shift), "spine": (rot_y(-0.6 * yaw) @ rot_z(-0.5 * roll) @ rot_x(1.6 * DEG), None), "chest": (rot_y(-0.9 * yaw) @ rot_z(-0.5 * roll) @ rot_x(1.6 * DEG), None),
            "neck": (rot_y(0.25 * yaw) @ rot_x(-2.0 * DEG), None), "head": (rot_y(0.25 * yaw) @ rot_x(-2.2 * DEG + 0.6 * DEG * c2), None)}
    for s, sg, ph in (("L", 1, phi), ("R", -1, (phi + 0.5) % 1.0)):
        joint = np.array([0, HIPS, 0]) + shift + Rh @ (np.array([HIPJ[0] * sg, HIPJ[1], HIPJ[2]]) - [0, HIPS, 0]); (ay, az), pitch, toe = foot_path(ph)
        th, sh = leg_ik(np.array([0, joint[1], joint[2]]), np.array([0, ay, az]))
        pose[f"thigh_{s}"] = (Rh.T @ rot_x(th), None); pose[f"shin_{s}"] = (rot_x(sh - th), None); pose[f"foot_{s}"] = (rot_x(pitch - sh), None); pose[f"toe_{s}"] = (rot_x(toe), None)
        swing = np.cos(TAU * ph)                                    # an arm goes back as its own leg comes forward
        pose[f"clavicle_{s}"] = (np.eye(3), None); pose[f"upper_arm_{s}"] = (rot_z(5 * DEG * sg) @ rot_x((19 * swing - 5) * DEG), None)
        pose[f"forearm_{s}"] = (rot_x(-(17 + 13 * (0.5 - 0.5 * swing)) * DEG), None); pose[f"hand_{s}"] = (rot_x(-6 * DEG), None)
    pose["root"] = (np.eye(3), None); return pose


def idle(t):
    """Standing: the weight moving from foot to foot, breath, a slow look about. t in 0..1 over four seconds."""
    a = TAU * t; shift = np.array([0.007 * np.sin(a), -0.006 + 0.0025 * np.sin(2 * a + 0.4), 0.004 * np.sin(a + 1.1)]); Rh = rot_y(1.2 * DEG * np.sin(a + 0.5)) @ rot_z(0.9 * DEG * np.sin(a))
    br = np.sin(2 * a)
    pose = {"root": (np.eye(3), None), "hips": (Rh, shift), "spine": (rot_z(-0.5 * DEG * np.sin(a)) @ rot_x((0.9 + 0.35 * br) * DEG), None), "chest": (rot_z(-0.4 * DEG * np.sin(a)) @ rot_x((0.6 + 0.5 * br) * DEG), None),
            "neck": (rot_y(2.2 * DEG * np.sin(a + 0.9)) @ rot_x(-1.0 * DEG), None), "head": (rot_y(2.6 * DEG * np.sin(a + 0.9)) @ rot_x((-1.2 + 0.8 * np.sin(a + 2.0)) * DEG), None)}
    for s, sg in (("L", 1), ("R", -1)):
        joint = np.array([0, HIPS, 0]) + shift + Rh @ (np.array([HIPJ[0] * sg, HIPJ[1], HIPJ[2]]) - [0, HIPS, 0]); th, sh = leg_ik(np.array([0, joint[1], joint[2]]), np.array([0, ANKLE[1], 0.012 * sg]))
        pose[f"thigh_{s}"] = (Rh.T @ rot_z(1.5 * DEG * sg) @ rot_x(th), None); pose[f"shin_{s}"] = (rot_x(sh - th), None); pose[f"foot_{s}"] = (rot_z(-1.5 * DEG * sg) @ rot_x(-sh), None); pose[f"toe_{s}"] = (np.eye(3), None)
        pose[f"clavicle_{s}"] = (rot_z(0.5 * DEG * sg * br), None); pose[f"upper_arm_{s}"] = (rot_z(5.5 * DEG * sg) @ rot_x((-3 + 1.2 * np.sin(a + sg)) * DEG), None)
        pose[f"forearm_{s}"] = (rot_x(-(15 + 2 * np.sin(a + 0.6 * sg)) * DEG), None); pose[f"hand_{s}"] = (rot_x(-5 * DEG), None)
    return pose


CLIPS = {"Idle": (120, lambda f: idle(f / 120)), "Walk": (30, lambda f: walk(f / 30))}

# what the page needs to know that a mesh cannot say
INFO = {"format": "arcadia.hero/1", "standin": True, "name": "Wanderer", "height": CROWN, "faces": "+z",
        "clips": {"idle": "Idle", "walk": "Walk"}, "stride": STRIDE,
        "legs": [{"thigh": f"thigh_{s}", "shin": f"shin_{s}", "foot": f"foot_{s}", "toe": f"toe_{s}"} for s in "LR"], "ankle": ANKLE[1], "hips": "hips",
        "cloak": {"mesh": "Cloak", **{k: CLOAK[k] for k in ("cols", "rows")}},
        "colliders": [{"a": "hips", "b": "chest", "r": 0.2, "pad_b": [0, 0.16, 0]}, {"a": "chest", "b": "neck", "r": 0.17}]
                   + [c for s in "LR" for c in ({"a": f"thigh_{s}", "b": f"shin_{s}", "r": 0.135}, {"a": f"shin_{s}", "b": f"foot_{s}", "r": 0.085}, {"a": f"upper_arm_{s}", "b": f"forearm_{s}", "r": 0.095})]}
json.dump(INFO, open(os.path.join(B, "hero.json"), "w"), indent=1)

# ------------------------------------------------------------------------------------------------ Blender: skeleton, skin, clips, GLB
import bpy
from mathutils import Matrix, Vector

C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], np.float64)          # Arcadia's axes into Blender's (z up, the figure facing -y)
to_bl = lambda P: np.asarray(P, np.float64) @ C.T
PALETTE = {"cloth_indigo": (0.03, 0.045, 0.09), "cloth_dark": (0.016, 0.02, 0.03), "cloth_grey": (0.16, 0.16, 0.15), "cloth_rust": (0.19, 0.07, 0.04), "straw": (0.42, 0.34, 0.18), "straw_thatch": (0.34, 0.27, 0.14),
           "straw_loose": (0.5, 0.42, 0.23), "skin": (0.42, 0.27, 0.19), "hair": (0.012, 0.011, 0.01), "wood_dark": (0.075, 0.06, 0.05)}

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = FPS
arm = bpy.data.armatures.new("Rig"); rig = bpy.data.objects.new("Wanderer", arm); sc.collection.objects.link(rig); bpy.context.view_layer.objects.active = rig; rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, parent, head, tail in SKELETON:
    eb = arm.edit_bones.new(name); eb.head = Vector(to_bl(head)); eb.tail = Vector(to_bl(tail)); eb.roll = 0
    if parent: eb.parent = arm.edit_bones[parent]; eb.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
REST = {b.name: np.array(b.matrix_local.to_3x3()) for b in arm.bones}          # each bone's own axes at rest, in the armature's space
rig["arcadia"] = json.dumps(INFO, separators=(",", ":"))


def make_object(name):
    parts = [(m, a, W) for o, m, a, W in PARTS if o == name]; mats = sorted({m for m, _, _ in parts})
    off = np.cumsum([0] + [len(a["position"]) for _, a, _ in parts])[:-1]
    P = np.concatenate([a["position"] for _, a, _ in parts]); N = np.concatenate([a["normal"] for _, a, _ in parts]); UV = np.concatenate([a["uv"] for _, a, _ in parts]); Wt = np.concatenate([W for _, _, W in parts])
    Cc = np.concatenate([a["color"] for _, a, _ in parts]); T = np.concatenate([a["index"].reshape(-1) + o for (_, a, _), o in zip(parts, off)]).astype(np.int32); n_t = len(T) // 3
    mat_of = np.concatenate([np.full(len(a["index"]), mats.index(m), np.int32) for m, a, _ in parts])
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.loops.add(n_t * 3); me.polygons.add(n_t)
    me.vertices.foreach_set("co", to_bl(P).astype(np.float32).ravel()); me.loops.foreach_set("vertex_index", T)
    me.polygons.foreach_set("loop_start", np.arange(0, n_t * 3, 3, dtype=np.int32)); me.polygons.foreach_set("loop_total", np.full(n_t, 3, np.int32)); me.polygons.foreach_set("use_smooth", np.ones(n_t, bool)); me.polygons.foreach_set("material_index", mat_of)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", UV[T].astype(np.float32).ravel())
    if all("uv1" in a for _, a, _ in parts): me.uv_layers.new(name="Sheet").data.foreach_set("uv", np.concatenate([a["uv1"] for _, a, _ in parts])[T].astype(np.float32).ravel())
    me.uv_layers["UVMap"].active_render = True
    me.color_attributes.new(name="Masks", type="FLOAT_COLOR", domain="CORNER").data.foreach_set("color", Cc[T].astype(np.float32).ravel())
    me.update(); me.normals_split_custom_set_from_vertices(to_bl(N).astype(np.float32).tolist())
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    for m in mats:
        mat = bpy.data.materials.get(m) or bpy.data.materials.new(m); mat.use_nodes = True; bsdf = mat.node_tree.nodes["Principled BSDF"]; bsdf.inputs["Base Color"].default_value = (*PALETTE.get(m, (0.3, 0.3, 0.3)), 1); bsdf.inputs["Roughness"].default_value = 0.85
        mat.use_backface_culling = m not in ("cloth_dark", "straw_thatch", "straw_loose"); me.materials.append(mat)
    for bi, bone in enumerate(BONES):
        vg = ob.vertex_groups.new(name=bone); w = np.round(Wt[:, bi], 3); idx = np.nonzero(w > 0.0005)[0]
        for value in np.unique(w[idx]): vg.add(idx[w[idx] == value].tolist(), float(value), "REPLACE")
    ob.parent = rig; mod = ob.modifiers.new("Armature", "ARMATURE"); mod.object = rig
    return ob


body = make_object("Body"); cloak = make_object("Cloak"); cloak["cloak"] = json.dumps(INFO["cloak"])

# the clips: every bone keyed on every frame, so one clip never shows what another left behind
rig.animation_data_create()
for pb in rig.pose.bones: pb.rotation_mode = "QUATERNION"
for clip, (frames, at) in CLIPS.items():
    act = bpy.data.actions.new(clip); rig.animation_data.action = act; last = {}
    for f in range(frames + 1):
        pose = at(f % frames)
        for pb in rig.pose.bones:
            D, shift = pose.get(pb.name, (np.eye(3), None)); Bm = REST[pb.name]
            q = Matrix((Bm.T @ (C @ D @ C.T) @ Bm).tolist()).to_quaternion()
            if pb.name in last and last[pb.name].dot(q) < 0: q.negate()
            last[pb.name] = q.copy(); pb.rotation_quaternion = q; pb.keyframe_insert("rotation_quaternion", frame=f)
            if pb.name == "hips": pb.location = Vector((Bm.T @ (C @ shift)).tolist()); pb.keyframe_insert("location", frame=f)
    track = rig.animation_data.nla_tracks.new(); track.name = clip; strip = track.strips.new(clip, 0, act); strip.name = clip
    if hasattr(strip, "action_slot") and getattr(act, "slots", None) and len(act.slots): strip.action_slot = act.slots[0]
    rig.animation_data.action = None
for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)

for o in sc.collection.objects: o.select_set(True)
bpy.context.view_layer.objects.active = rig
want = dict(filepath=os.path.join(B, "hero_raw.glb"), export_format="GLB", use_selection=False, export_yup=True, export_apply=False, export_texcoords=True, export_normals=True, export_tangents=False,
            export_materials="EXPORT", export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True,
            export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_frame_range=False, export_optimize_animation_size=False, export_anim_single_armature=True,
            export_skins=True, export_all_influences=False, export_def_bones=False, export_rest_position_armature=True, export_cameras=False, export_lights=False, export_extras=True, export_image_format="NONE", export_morph=False)
known = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}; skipped = [k for k in want if k not in known]
if skipped: print("exporter does not know:", skipped)
bpy.ops.export_scene.gltf(**{k: v for k, v in want.items() if k in known})
print(f"exported {want['filepath']} ({os.path.getsize(want['filepath']) / 1e6:.2f} MB)")
if args.blend: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(B, "hero.blend"))

if args.preview:          # a look at it from behind and from the front, mid-stride and at rest
    import math
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.resolution_x = 420; sc.render.resolution_y = 620; sc.render.threads_mode = "FIXED"; sc.render.threads = 2
    world = bpy.data.worlds.new("w"); sc.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.42, 0.5, 0.56, 1); world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); sun.data.energy = 2.2; sun.rotation_euler = (math.radians(52), 0, math.radians(150)); sc.collection.objects.link(sun)
    gm = bpy.data.meshes.new("g"); gm.from_pydata([(-4, -4, 0), (4, -4, 0), (4, 4, 0), (-4, 4, 0)], [], [(0, 1, 2, 3)]); sc.collection.objects.link(bpy.data.objects.new("g", gm))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); cam.data.lens = 60; sc.collection.objects.link(cam); sc.camera = cam
    for tag, clip, frame, pos in (("back_walk", "Walk", 4, (0.9, 4.6, 1.5)), ("front_idle", "Idle", 0, (-1.0, -4.6, 1.4)), ("side_walk", "Walk", 19, (4.7, 0.2, 1.3))):
        rig.animation_data.action = bpy.data.actions[clip]
        if hasattr(rig.animation_data, "action_slot") and len(bpy.data.actions[clip].slots): rig.animation_data.action_slot = bpy.data.actions[clip].slots[0]
        for t in rig.animation_data.nla_tracks: t.mute = True
        sc.frame_set(frame); cam.location = pos; d = Vector((0, 0, 1.0)) - Vector(pos); cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = os.path.join(B, f"hero_{tag}.png"); bpy.ops.render.render(write_still=True); print("rendered", sc.render.filepath)
