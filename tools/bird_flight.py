"""The paper birds in flight, with no string (props-guide §4: a bird comes to carry a finished task's prop away; it is
flying, not hanging).

Input:  _incoming/birds/bird_<species>_<pose>.png  (cutouts, eyes erased, 2x)
Output: assets/objects/birds/flight/bird_<species>_<pose>.webp and flight.json

flight.json, per picture, in the saved picture's px: w, h, footX, footY (where the prop hangs from: just under the
bird's body, straight below its centre of mass), scale.

Run from the project root:  python3 tools/bird_flight.py
"""
import glob
import json
import os

import numpy as np
from PIL import Image

OUT_SCALE = 0.5   # same as the props (tools/bird_strings.py): half the 2x cutouts
PAD = 6
SRC = '_incoming/birds'
OUT = 'assets/objects/birds/flight'


def build(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[..., 3]
    ys, xs = np.nonzero(a > 20)
    im = im.crop((max(0, xs.min() - PAD), max(0, ys.min() - PAD), min(im.width, xs.max() + PAD + 1), min(im.height, ys.max() + PAD + 1)))
    a = np.array(im)[..., 3].astype(float)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    cx, cy = (xx * a).sum() / a.sum(), (yy * a).sum() / a.sum()
    col = np.nonzero(a[:, int(round(cx))] > 120)[0]
    foot = col[col >= cy].max() if (col >= cy).any() else cy  # the underside of the body below the centre of mass
    k = OUT_SCALE
    out = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    name = os.path.splitext(os.path.basename(path))[0]
    out.save(f'{OUT}/{name}.webp', 'WEBP', quality=90, method=6, exact=True)
    return name, {'w': out.width, 'h': out.height, 'footX': round(cx * k), 'footY': round(foot * k), 'scale': k}


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    info = dict(build(p) for p in sorted(glob.glob(f'{SRC}/bird_*.png')))
    for k, v in info.items():
        print(k, v)
    with open(f'{OUT}/flight.json', 'w') as f:
        json.dump(info, f, indent=1)
