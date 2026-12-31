"""2. The lens, and how the phone was held, out of the room itself: straight edges (a door, a skirting board, a table) that run along three
directions at right angles to one another. Written into session.json; check that most of the edges fit, and that the clips agree.
    python lens.py <session folder>"""
import numpy as np, cv2, subprocess, sys, os, session
folder = sys.argv[1]; SES = session.load(folder); seen = []
def frame(src, i):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-vf', f"select=eq(n\\,{i}),scale={W}:{H}", '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(H, W)
rng = np.random.default_rng(1)
for k in SES['clips']:
    d = np.load(session.path(folder, k, 'track')); W, H = int(d['W']), int(d['H']); g = frame(os.path.join(folder, SES['clips'][k]['file']), 0); lsd = cv2.createLineSegmentDetector(); L = np.asarray(lsd.detect(cv2.GaussianBlur(g, (0, 0), 1.2))[0]).reshape(-1, 4)
    ln = np.hypot(L[:, 2] - L[:, 0], L[:, 3] - L[:, 1]); mid = np.stack([(L[:, 0] + L[:, 2]) / 2, (L[:, 1] + L[:, 3]) / 2], 1)
    x0, y0 = d['video2'][0, :, 0].min() - 90, d['video2'][0, :, 1].min() - 120; x1, y1 = d['video2'][0, :, 0].max() + 90, d['video2'][0, :, 1].max() + 60
    keep = (ln > 45) & ~((mid[:, 0] > x0) & (mid[:, 0] < x1) & (mid[:, 1] > y0) & (mid[:, 1] < y1)) & (mid[:, 1] < H * .65); L, ln = L[keep], ln[keep]      # (what lies on the floor is left out: a carpet's pattern runs any way it likes)
    P = np.stack([L[:, 0] - W / 2, L[:, 1] - H / 2, np.ones(len(L))], 1); Q = np.stack([L[:, 2] - W / 2, L[:, 3] - H / 2, np.ones(len(L))], 1)
    def score(f, R):
        K = np.array([f, f, 1.0]); a, b = P / K, Q / K; n = np.cross(a, b); n /= np.linalg.norm(n, axis=1, keepdims=True); e = np.abs(n @ R)      # the sine between each edge's plane and each direction
        m = e.min(1); s = 0.012; return (ln * np.exp(-(m / s) ** 2)).sum(), e
    best = (0,)
    from scipy.spatial.transform import Rotation as Ro
    for f in np.arange(520, 1500, 40):
        for yaw in np.arange(-45, 45, 3.0):
            for pitch in np.arange(-14, 15, 2.0):
                R = Ro.from_euler('yx', [yaw, pitch], degrees=True).inv().as_matrix().T; s = score(f, Ro.from_euler('xy', [pitch, yaw], degrees=True).as_matrix())[0]
                if s > best[0]: best = (s, f, pitch, yaw, 0.0)
    s, f, pitch, yaw, roll = best; step = np.array([30, 1.2, 1.5, 1.0])
    for it in range(4000):
        c = np.array([f, pitch, yaw, roll]) + rng.normal(size=4) * step * (0.02 + rng.random() ** 2); v = score(c[0], Ro.from_euler('zxy', [c[3], c[1], c[2]], degrees=True).as_matrix())[0]
        if v > s: s = v; f, pitch, yaw, roll = c
    e = score(f, Ro.from_euler('zxy', [roll, pitch, yaw], degrees=True).as_matrix())[1]; ok = e.min(1) < 0.012
    v = Ro.from_euler('zxy', [roll, pitch, yaw], degrees=True).as_matrix()[:, 1]; v = v * np.sign(v[1]); SES['clips'][k]['down'] = [round(float(q), 4) for q in v]; seen.append((float(f), float(ln[ok].sum()))); print('   down, in the camera (right, down, forward):', v.round(4))
    print(f"{k}: f {f:.0f} px ({f * 36 / H:.1f} mm)  pitch {pitch:+.2f}  yaw {yaw:+.2f}  roll {roll:+.2f}   {ok.sum()} of {len(L)} edges fit, {100 * ln[ok].sum() / ln.sum():.0f}% of their length; by direction {[int(ln[ok & (e.argmin(1) == i)].sum()) for i in range(3)]}")
f = sorted(seen)[len(seen) // 2][0]; print('lens', round(f), 'px, the middle one of', [round(a) for a, _ in seen])
if not SES['lens']: SES['lens'] = round(f)
session.save(folder, SES)
