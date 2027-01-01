"""A capture session: a folder with clips and a session.json that names them.

    { "lens": 870,                      the lens, in pixels of a picture 1920 high (lens.py works it out; 26 mm on a phone is about 1390, 13 mm about 690)
      "person": 1.75,                   how tall whoever is filmed is, in metres
      "clips": { "a": { "file": "a.mov",
                        "down": [0.04, 1.0, 0.0],      which way is down, in the camera (right, down, forward): lens.py
                        "tilt": 0,                     degrees to lean that by, if a floor comes out sloping
                        "stand": [0, 22],              frames in which it can be seen that they simply stand (may be left out)
                        "hand": { "31": { "knL": [735, 1140, 14] } },      places read off blurred frames by eye: x, y, how sure, in pixels
                        "near": [[35, "anL", "hiL", 0.15]] } } }           in frame 35 the left ankle is at least 15 cm nearer the camera than the left hip

What each step makes is kept beside it: <clip>.track.npz, <clip>.body.npz, <clip>.move.npz. None of it holds a picture."""
import json, os
def load(folder):
    s = json.load(open(os.path.join(folder, 'session.json'))); s.setdefault('lens', None); s.setdefault('person', 1.75); return s
def save(folder, s): json.dump(s, open(os.path.join(folder, 'session.json'), 'w'), indent=1)
path = lambda folder, clip, what: os.path.join(folder, f'{clip}.{what}.npz')
