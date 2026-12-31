"""4. The fitted body, frame by frame, as turns of Arcadia's skeleton.
    python retarget.py <session folder> <rig.json>        (rig.json: node tools/people/rig_json.mjs)
Joints are followed, not copied: every limb of the figure points the way the filmed one did, and the legs are then set by where
the feet were, so that a foot that stood still stands still. A person's left is the side at +x, which the skeleton calls R."""
import sys, json, session, numpy as np
from scipy.spatial.transform import Rotation as Ro, Slerp
from scipy.ndimage import gaussian_filter1d as smooth
def steady(x, y, w):
    """An axis across a limb that lies along y: carried along with the limb by the least turn, and eased towards x as surely as x is known (w)."""
    def run(order):
        out = np.zeros_like(x); prev = None
        for t in order:
            yt = unit(y[t]); want = unit(x[t] - yt * (x[t] @ yt))
            if prev is None: a = want
            else:
                a = Ro.align_vectors([yt], [unit(y[prev])])[0].apply(out[prev]); a = unit(a - yt * (a @ yt)); e = np.arctan2(np.cross(a, want) @ yt, a @ want); a = Ro.from_rotvec(yt * np.clip(e * .45 * w[t], -.4, .4)).apply(a)
            out[t] = a; prev = t
        return out
    f = run(range(len(x))); b = run(range(len(x) - 1, -1, -1)); m = f + b; near = (f * b).sum(1) > -.2      # from the front and from the back, and the middle of the two
    m[~near] = f[~near]; return unit(m)
folder = sys.argv[1]; rig = json.load(open(sys.argv[2])); NB = len(rig['names']); BI = {n: i for i, n in enumerate(rig['names'])}; POS = np.array([b['pos'] for b in rig['bones']]); PAR = [b['parent'] for b in rig['bones']]
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def frame(x, y):      # a turn whose y is y, and whose x is as near x as that allows
    y = unit(y); x = unit(x - y * (x * y).sum(-1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], -1)
def even(Q):          # quaternions that do not jump sign from one frame to the next
    Q = Q.copy()
    for i in range(1, len(Q)):
        if Q[i] @ Q[i - 1] < 0: Q[i] *= -1
    return Q
def blend(A, B, t): return A * Ro.from_rotvec((A.inv() * B).as_rotvec() * t)
def soften(R, s): q = even(R.as_quat()); return Ro.from_quat(unit(smooth(q, s, axis=0, mode='nearest')))
thigh, shin = np.linalg.norm(POS[BI['upperLegR']] - POS[BI['lowerLegR']]), np.linalg.norm(POS[BI['lowerLegR']] - POS[BI['footR']]); ankle = POS[BI['footR']][1]
for clip in session.load(folder)['clips']:
    d = np.load(session.path(folder, clip, 'body')); X = d['X'].copy(); N = list(d['names']); J = lambda n: X[:, N.index(n)]; T = len(X); down = dict(zip(('heL', 'heR', 'toL', 'toR'), d['down'].T))
    s = (thigh + shin) / (np.linalg.norm(J('hiL') - J('knL'), axis=1).mean() + np.linalg.norm(J('knL') - J('anL'), axis=1).mean())
    X = smooth(X, .55, axis=0, mode='nearest'); mid = lambda a, b: (J(a) + J(b)) / 2
    hips, sh = mid('hiL', 'hiR'), mid('shL', 'shR'); trunk = unit(sh - hips); up = np.array([0, 1.0, 0])
    G = {}
    G['hips'] = Ro.from_matrix(frame(J('hiL') - J('hiR'), unit(trunk * .62 + up * .38))); G['chest'] = Ro.from_matrix(frame(J('shL') - J('shR'), trunk)); G['spine'] = blend(G['hips'], G['chest'], .5)
    ears = mid('earL', 'earR'); fwd = unit(J('nose') - ears); side = unit(J('earL') - J('earR')); hy = unit(np.cross(fwd, side)); head = Ro.from_matrix(np.stack([unit(np.cross(hy, np.cross(side, hy))), hy, np.cross(side, hy)], -1)) * Ro.from_euler('x', -14, degrees=True)      # (a nose sits a little below the ears: that much is not a bowed head)
    rel = (G['chest'].inv() * head).as_rotvec(); a = np.linalg.norm(rel, axis=1, keepdims=True); rel *= np.minimum(1, 1.15 / np.maximum(a, 1e-6)); G['head'] = G['chest'] * Ro.from_rotvec(rel); G['neck'] = blend(G['chest'], G['head'], .4)
    for S, sg in (('L', 1), ('R', -1)):
        B = 'R' if S == 'L' else 'L'      # the skeleton's own name for that side
        u, f = unit(J('el' + S) - J('sh' + S)), unit(J('wr' + S) - J('el' + S)); n = np.cross(u, f); bend = np.linalg.norm(n, axis=1, keepdims=True)
        # which way the elbow folds: plain when it is bent, and carried over from the frames about it when it is straight
        rest = G['chest'].apply([-1.0, 0, 0]); w = np.clip((bend - .12) / .3, 0, 1); n = smooth(unit(n) * w + rest * .04, 1.2, axis=0, mode='nearest')
        UA = POS[BI['forearm' + B]] - POS[BI['upperArm' + B]]; FA = POS[BI['hand' + B]] - POS[BI['forearm' + B]]      # (at rest the arms hang a few degrees off the vertical)
        ax = steady(-n, -u, w[:, 0]); fit0 = Ro.from_matrix(frame(np.array([1.0, 0, 0]), -unit(UA))); G['upperArm' + B] = Ro.from_matrix(frame(ax, -u)) * fit0.inv()
        fit1 = Ro.from_matrix(frame(np.array([1.0, 0, 0]), -unit(FA))); FAg = Ro.from_matrix(frame(ax, -f)) * fit1.inv()
        # the hand: along its fingers and across its knuckles, held to what a wrist can do; half of its roll is the forearm's
        fing = unit((J('in' + S) + J('pi' + S)) / 2 - J('wr' + S)); knuck = unit(J('in' + S) - J('pi' + S)); hx = np.cross(-fing, knuck) * 1.0
        H = Ro.from_matrix(frame(hx * sg, -fing)); r = (FAg.inv() * H).as_rotvec(); r *= np.minimum(1, .8 / np.maximum(1e-6, np.linalg.norm(r, axis=1, keepdims=True))) * .6; tw = r[:, 1:2] * np.array([[0, 1.0, 0]])
        G['forearm' + B] = FAg * Ro.from_rotvec(tw * .5); G['hand' + B] = FAg * Ro.from_rotvec(r)
    # where the hips are, and the legs from where the feet were
    grow = lambda p: np.stack([(p[:, 0] - hips[0, 0]) * s, (p[:, 1] - .09) * s + ankle, (p[:, 2] - hips[0, 2]) * s], 1)
    P0 = grow(hips); feet = {}
    for S in 'LR':
        a_ = grow(J('an' + S)); on = np.maximum(down['he' + S], down['to' + S]) > .45; i = 0
        while i < T:      # a foot that is down is held where it stands, and let in and out over a few frames
            if not on[i]: i += 1; continue
            k = i
            while k < T and on[k] and np.linalg.norm(a_[k, [0, 2]] - a_[i, [0, 2]]) < .14: k += 1
            if k - i >= 3:
                c = np.median(a_[i:k], axis=0)
                for t in range(max(0, i - 2), min(T, k + 2)): w = 1 if i <= t < k else .4; a_[t, [0, 2]] += (c[[0, 2]] - a_[t, [0, 2]]) * w
            i = max(k, i + 1)
        feet[S] = smooth(a_, .4, axis=0, mode='nearest')
    reach = (thigh + shin) * .998
    for S in 'LR':
        B = 'R' if S == 'L' else 'L'; h = P0 + G['hips'].apply(POS[BI['upperLeg' + B]] - POS[BI['hips']]); v = feet[S] - h; dist = np.linalg.norm(v, axis=1, keepdims=True); dc = np.clip(dist, .25, reach); dirn = v / dist
        k_ = grow(J('kn' + S)) - h; pole = k_ - dirn * (k_ * dirn).sum(1, keepdims=True); pn = np.linalg.norm(pole, axis=1, keepdims=True); front = G['hips'].apply([0, 0, 1.0]); front = unit(front - dirn * (front * dirn).sum(1, keepdims=True))
        w = np.clip((pn - .02) / .08, 0, 1); pole = unit(smooth(unit(pole) * w + front * .06, .8, axis=0, mode='nearest')); pole = unit(pole - dirn * (pole * dirn).sum(1, keepdims=True))
        ca = np.clip((thigh ** 2 + dc ** 2 - shin ** 2) / (2 * thigh * dc), -1, 1); knee = h + dirn * thigh * ca + pole * thigh * np.sqrt(1 - ca ** 2); foot = h + dirn * dc
        u, f = unit(knee - h), unit(foot - knee); n = unit(np.cross(dirn, pole)) * 1.0      # the axis a knee folds about: +x when it folds back
        n = unit(np.cross(pole, dirn)); n = np.where((n * G['hips'].apply([1.0, 0, 0])).sum(1, keepdims=True) < -.95, -n, n)
        bent = np.clip((np.linalg.norm(np.cross(u, f), axis=1) - .1) / .35, .03, 1); n = steady(n, -u, bent); G['upperLeg' + B] = Ro.from_matrix(frame(n, -u)); G['lowerLeg' + B] = Ro.from_matrix(frame(n, -f))
        toe = unit(J('to' + S) - J('he' + S)); up_ = -f; x_ = np.cross(up_, toe); Fg = Ro.from_matrix(np.stack([unit(x_), unit(np.cross(toe, unit(x_))), toe], -1)); r = (G['lowerLeg' + B].inv() * Fg).as_rotvec(); r *= np.minimum(1, 1.0 / np.maximum(1e-6, np.linalg.norm(r, axis=1, keepdims=True))); G['foot' + B] = G['lowerLeg' + B] * Ro.from_rotvec(r)
    # turns of each bone against the one it hangs from
    L = {}
    for n_, g in G.items():
        p = rig['names'][PAR[BI[n_]]]; L[n_] = soften((G[p].inv() if p in G else Ro.identity(T)) * g, 1.3 if n_.startswith('foot') else .5)
    Q = np.zeros((T, NB, 4)); Q[..., 3] = 1
    for n_, r in L.items(): Q[:, BI[n_]] = even(r.as_quat())
    move = P0 - np.array([0, POS[BI['hips']][1], 0])
    # check: put the bones together again, and see where the feet come out
    W = np.zeros((T, NB, 3)); A = [None] * NB
    for i in range(NB):
        q = Ro.from_quat(Q[:, i]); p = PAR[i]
        if p < 0: A[i] = q; continue
        off = POS[i] - POS[p]; W[:, i] = W[:, p] + A[p].apply(off) + (move if rig['names'][i] == 'hips' else 0); A[i] = A[p] * q
    err = [np.linalg.norm(W[:, BI['foot' + ('R' if S == 'L' else 'L')]] - feet[S], axis=1) for S in 'LR']
    print(clip, 'scale', round(float(s), 3), 'feet off by (cm) median', [round(float(np.median(e)) * 100, 1) for e in err], 'worst', [round(float(e.max()) * 100, 1) for e in err], 'lowest ankle', W[:, [BI['footL'], BI['footR']], 1].min().round(3), 'hips', (W[:, BI['hips'], 1]).min().round(2), (W[:, BI['hips'], 1]).max().round(2))
    np.savez_compressed(session.path(folder, clip, 'move'), Q=Q, move=move, W=W, t=d['t'], down=d['down'])
