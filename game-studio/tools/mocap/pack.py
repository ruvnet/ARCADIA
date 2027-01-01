"""5. The clips as one small module of the engine: turns of 17 bones and the way the hips go, thirty times a second.
    python pack.py <session folder> <rig.json> <engine/figure/moves-data.js> [--add]        (--add: beside the clips that are there; one of the same name is replaced)"""
import sys, json, re, base64, session, numpy as np
folder, OUT, ADD = sys.argv[1], sys.argv[3], '--add' in sys.argv; rig = json.load(open(sys.argv[2])); USE = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR']; IX = [rig['names'].index(n) for n in USE]
clips = {}
for k in session.load(folder)['clips']:
    d = np.load(session.path(folder, k, 'move')); t = d['t']; n = int(round(t[-1] * 30)) + 1; g = np.minimum(np.arange(n) / 30, t[-1]); i = np.clip(np.searchsorted(t, g, side='right') - 1, 0, len(t) - 2); f = ((g - t[i]) / (t[i + 1] - t[i]))[:, None]
    Q = d['Q'][:, IX]; q0, q1 = Q[i], Q[i + 1]; q1 = q1 * np.where((q0 * q1).sum(-1, keepdims=True) < 0, -1, 1); q = q0 * (1 - f[..., None]) + q1 * f[..., None]; q /= np.linalg.norm(q, axis=-1, keepdims=True)
    m = d['move'][i] * (1 - f) + d['move'][i + 1] * f; dn = np.maximum(d['down'][:, [0, 1]], d['down'][:, [2, 3]]); dn = np.round(np.clip(dn[i] * (1 - f) + dn[i + 1] * f, 0, 1) * 100)      # his left foot, his right: how surely it is down
    clips[k] = dict(n=n, q=base64.b64encode(np.round(q * 32767).astype('<i2').tobytes()).decode(), m=np.round(m * 1000).astype(int).ravel().tolist(), down=dn.astype(int).ravel().tolist())
if ADD: clips = {**json.loads(re.search(r'export const CLIPS = (.*);\n', open(OUT).read()).group(1)), **clips}
out = "// Filmed movement: clips of somebody fighting the air, as turns of the skeleton's bones (rig.js) thirty times a second. Made by\n// tools/mocap from the clips; nothing of the pictures is in it. q: 17 bones a frame, four 16-bit numbers each (32767 is one);\n// m: where the hips are against where they rest, in millimetres; down: how surely his left foot and his right are on the floor, 0 to 100.\nexport const BONES = " + json.dumps(USE) + ";\nexport const FPS = 30;\nexport const CLIPS = " + json.dumps(clips, separators=(',', ':')) + ";\n"
open(OUT, 'w').write(out); print(len(out), 'bytes', {k: c['n'] for k, c in clips.items()})
