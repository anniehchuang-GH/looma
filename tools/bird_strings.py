"""Hang the paper birds on a string, the same way the paper clouds hang.

Input:  _incoming/birds/bird_<species>_<pose>.png  (cutouts, eyes erased, 2x)
        assets/objects/clouds/cloud_medium.webp    (the string is copied from it, so it matches)
Output: assets/objects/birds/bird_<species>_<pose>.webp

Like the clouds, the string is part of the picture:
- a hole is punched in the bird straight above its centre of mass (so it hangs level, as drawn),
  about as far below the bird's top edge as the cloud's hole is;
- the string runs from the top of the picture down to the hole, and sits in the middle of the
  picture, so the pivot is '50% 0%' (the same as ownString clouds in js/stage.js).

STRING (px above the bird's top edge) is the only number to change for a longer/shorter string.
2026-12-07 (paper birds in the scene): long enough that on the tallest phone (430 x 932) the top of the string
is above the screen even for the lowest of the three spots (js/birds.js SLOTS). The clouds' string is ~1600 px.

OUT_SCALE: the pictures are saved at this share of the 2x cutouts. With the long string a full-size picture is
about 1000 x 4600 px (~18 MB once the browser decodes it); on screen a bird is only ~80-110 px wide, so half
size still leaves 2x to spare on a retina screen. sizes.json is in the saved pictures' px, plus 'scale'.

Run from the project root:  python3 tools/bird_strings.py
"""
import glob
import json
import os

import numpy as np
from PIL import Image

STRING = 3800      # px of string above the bird's top edge (clouds: ~1600); was 550 (too short once hung)
OUT_SCALE = 0.5    # saved at half the cutouts' size (see above)
THICK = 2.2        # the string this many times as wide as the cloud's (designer, 2026-12-07: thinner than the far clouds' on screen)
HOLE_R = 10        # the cloud's hole is ~20 px across
HOLE_DEPTH = 42    # hole centre below the bird's top edge (the cloud's is 42 px)
PAD = 6            # transparent margin at the sides and bottom

CLOUD = 'assets/objects/clouds/cloud_medium.webp'
SRC = '_incoming/birds'
OUT = 'assets/objects/birds'


def cloud_string():
    """The cloud's own string: a clean straight piece and the frayed end at the hole."""
    c = np.array(Image.open(CLOUD).convert('RGBA'))
    strip = c[200:1400, 318:344].copy()        # string only (transparent around it)
    end = c[1628:1640, 318:344].copy()         # the end, just above the cloud's hole
    end[..., 3] = strip[:12, :, 3]             # keep the string's own edges, not the cloud behind it
    # thicker: stretched sideways only (the same fibres, wider)
    widen = lambda a: np.array(Image.fromarray(a).resize((round(a.shape[1] * THICK), a.shape[0]), Image.LANCZOS))
    return widen(strip), widen(end)


def hole_point(a):
    """Straight above the centre of mass, HOLE_DEPTH below the top edge, in a solid area."""
    h, w = a.shape
    ys, xs = np.mgrid[0:h, 0:w]
    wt = a.astype(float)
    cx = int(round((xs * wt).sum() / wt.sum()))
    col = np.where(a[:, cx] > 200)[0]
    yy, xx = np.mgrid[-HOLE_R - 8:HOLE_R + 9, -HOLE_R - 8:HOLE_R + 9]
    ring = np.hypot(xx, yy) <= HOLE_R + 8
    for y in range(col.min() + HOLE_DEPTH, h - HOLE_R - 8):
        patch = a[y - HOLE_R - 8:y + HOLE_R + 9, cx - HOLE_R - 8:cx + HOLE_R + 9]
        if patch.shape == ring.shape and (patch[ring] > 230).all():
            return cx, int(y), int(col.min())
    raise ValueError('no solid spot for the hole')


def build(path, strip, end):
    bird = np.array(Image.open(path).convert('RGBA'))
    a = bird[..., 3]
    hx, hy, top = hole_point(a)

    # punch the hole (soft 1 px edge)
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    d = np.hypot(xx - hx, yy - hy)
    bird[..., 3] = (a * np.clip(d - HOLE_R + 0.5, 0, 1)).astype(np.uint8)

    # canvas: string in the middle, top of the string at the top of the picture
    half = max(hx, bird.shape[1] - hx) + PAD
    W = 2 * half
    ox = half - hx
    oy = STRING - top + PAD
    H = oy + bird.shape[0] + PAD
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(Image.fromarray(bird), (ox, oy))

    # string: tile the cloud's straight piece from the top down to the hole, then its frayed end
    sw = strip.shape[1]
    sx = half - sw // 2
    length = oy + hy - HOLE_R          # down to the top of the hole
    rope = np.zeros((length, sw, 4), np.uint8)
    for y in range(0, length, strip.shape[0]):
        n = min(strip.shape[0], length - y)
        rope[y:y + n] = strip[:n]
    n = min(end.shape[0], length)
    rope[length - n:] = end[-n:]
    canvas.alpha_composite(Image.fromarray(rope), (sx, 0))

    name = os.path.splitext(os.path.basename(path))[0]
    k = OUT_SCALE
    out = canvas.resize((round(W * k), round(H * k)), Image.LANCZOS)
    out.save(f'{OUT}/{name}.webp', 'WEBP', quality=90, method=6, exact=True)
    return name, {'w': out.width, 'h': out.height, 'ratio': round(float(out.width / out.height), 4),
                  'birdTop': round((oy + top) * k), 'holeY': round((oy + hy) * k), 'bottom': round((oy + bird.shape[0]) * k),
                  'scale': k}


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    strip, end = cloud_string()
    info = dict(build(p, strip, end) for p in sorted(glob.glob(f'{SRC}/bird_*.png')))
    for k, v in info.items():
        print(k, v)
    with open(f'{OUT}/sizes.json', 'w') as f:
        json.dump(info, f, indent=1)
