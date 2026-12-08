"""Hang the task props on a string (decision log, "吊掛的任務道具", 2026-12-07).

Input:  _incoming/task_props/prop_<name>.png   (cutouts, about the paper birds' size on screen)
Output: assets/objects/task_props/prop_<name>.webp and sizes.json (same keys as the birds' sizes.json)

The string is the birds' string, which is the hanging clouds' string: length, thickness, output scale, hole
size and depth all come from tools/bird_strings.py, so changing them there changes them here too.

Where the string goes (HANG):
- 'centre' (default): a hole punched straight above the centre of mass, like the birds and clouds,
  so the prop hangs as drawn.
- 'hole':  the prop's own hole (the price tag, the key's bow). No new hole.
- 'top':   tied to the topmost point (the clothespin on the shirt). No hole.
- 'tip':   a hole near the end that sticks out highest (the broom's handle).
For 'hole', 'top' and 'tip' the prop is turned so its centre of mass is straight below the string,
the way it would really hang (a tag hung from its hole doesn't stay tilted).

sizes.json, per picture, in the saved picture's px: w, h, ratio, birdTop (top of the prop where the string
meets it), holeY (where the string ends: the hole or the knot), bottom, scale. The key names are the birds'
so js/birds.js's placing code can be reused as it is.

Run from the project root:  python3 tools/prop_strings.py
"""
import glob
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bird_strings import STRING, OUT_SCALE, HOLE_R, HOLE_DEPTH, PAD, cloud_string, hole_point  # noqa: E402

SRC = '_incoming/task_props'
OUT = 'assets/objects/task_props'
HANG = {'prop_tag': 'hole', 'prop_key': 'hole', 'prop_shirt': 'top', 'prop_broom': 'tip'}
KNOT = 8  # 'top': how far the string's end overlaps the prop, so it reads as tied on


def centroid(a):
    ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    w = a.astype(float)
    return (xs * w).sum() / w.sum(), (ys * w).sum() / w.sum()


def own_hole(a):
    """The see-through area enclosed by the prop (its own hole): (centre x, top y).
    Tiny see-through specks inside the paper are wiped out first (shrink, then grow back), so only the real hole is left."""
    m = Image.fromarray(np.pad(np.where(a > 128, 255, 0).astype(np.uint8), 1)).copy()  # writable copy
    ImageDraw.floodfill(m, (0, 0), 255)               # everything outside the prop
    holes = Image.fromarray(np.where(np.array(m) == 0, 255, 0).astype(np.uint8))
    big = holes.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(13))
    real = (np.array(holes) > 0) & (np.array(big) > 0)
    if not real.any():
        raise ValueError('no hole found')
    ys, xs = np.nonzero(real[1:-1, 1:-1])
    return float(xs.mean()), float(ys.min())


def turn_under(img, hx, hy):
    """Turn the prop about (hx, hy) so its centre of mass is straight below; returns img, hx, hy (cropped)."""
    a = np.array(img)[..., 3]
    cx, cy = centroid(a)
    ang = math.degrees(math.atan2(cx - hx, cy - hy))   # how far the weight is from straight down
    pad = int(math.hypot(*img.size)) + 10
    big = Image.new('RGBA', (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    big.alpha_composite(img, (pad, pad))
    hx, hy = hx + pad, hy + pad
    for sign in (-1, 1):                               # PIL's direction, checked rather than assumed
        r = big.rotate(sign * ang, resample=Image.BICUBIC, center=(hx, hy))
        rx, _ = centroid(np.array(r)[..., 3])
        if abs(rx - hx) < 2:
            break
    ys, xs = np.nonzero(np.array(r)[..., 3] > 4)
    x0, y0 = xs.min(), ys.min()
    return r.crop((x0, y0, xs.max() + 1, ys.max() + 1)), hx - x0, hy - y0


def build(path, strip, end):
    name = os.path.splitext(os.path.basename(path))[0]
    img = Image.open(path).convert('RGBA')
    mode = HANG.get(name, 'centre')
    punch = None
    if mode == 'centre':
        hx, hy, _ = hole_point(np.array(img)[..., 3])
        punch = (hx, hy)
        end_y = hy - HOLE_R
    elif mode == 'hole':
        hx, top = own_hole(np.array(img)[..., 3])
        img, hx, end_y = turn_under(img, hx, top)
    elif mode == 'top':
        a = np.array(img)[..., 3]
        ys, xs = np.nonzero(a > 128)
        hx = float(xs[ys < ys.min() + 6].mean())
        img, hx, top = turn_under(img, hx, float(ys.min()))
        end_y = top + KNOT
    elif mode == 'tip':
        a = np.array(img)[..., 3]
        ys, xs = np.nonzero(a > 128)
        tx, ty = float(xs[ys < ys.min() + 6].mean()), float(ys.min())
        cx, cy = centroid(a)
        d = math.hypot(cx - tx, cy - ty)
        hx, hy = tx + (cx - tx) / d * HOLE_DEPTH, ty + (cy - ty) / d * HOLE_DEPTH
        img, hx, hy = turn_under(img, hx, hy)
        punch = (hx, hy)
        end_y = hy - HOLE_R

    prop = np.array(img)
    a = prop[..., 3]
    if punch:
        yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        dd = np.hypot(xx - punch[0], yy - punch[1])
        prop[..., 3] = (a * np.clip(dd - HOLE_R + 0.5, 0, 1)).astype(np.uint8)
    hx = int(round(hx))
    col = np.where(a[:, min(max(hx, 0), a.shape[1] - 1)] > 128)[0]
    top = int(col.min()) if len(col) else int(end_y)

    # canvas: string in the middle, its top at the top of the picture (pivot '50% 0%')
    half = max(hx, prop.shape[1] - hx) + PAD
    W = 2 * half
    ox = half - hx
    oy = STRING - top + PAD
    H = oy + prop.shape[0] + PAD
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    canvas.alpha_composite(Image.fromarray(prop), (ox, oy))

    sw = strip.shape[1]
    length = int(round(oy + end_y))
    rope = np.zeros((length, sw, 4), np.uint8)
    for y in range(0, length, strip.shape[0]):
        n = min(strip.shape[0], length - y)
        rope[y:y + n] = strip[:n]
    n = min(end.shape[0], length)
    rope[length - n:] = end[-n:]
    canvas.alpha_composite(Image.fromarray(rope), (half - sw // 2, 0))

    k = OUT_SCALE
    out = canvas.resize((round(W * k), round(H * k)), Image.LANCZOS)
    out.save(f'{OUT}/{name}.webp', 'WEBP', quality=90, method=6, exact=True)
    return name, {'w': out.width, 'h': out.height, 'ratio': round(float(out.width / out.height), 4),
                  'birdTop': round((oy + top) * k), 'holeY': round((oy + end_y) * k),
                  'bottom': round((oy + prop.shape[0]) * k), 'scale': k, 'hang': mode}


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    strip, end = cloud_string()
    info = dict(build(p, strip, end) for p in sorted(glob.glob(f'{SRC}/prop_*.png')))
    for k, v in info.items():
        print(k, v)
    with open(f'{OUT}/sizes.json', 'w') as f:
        json.dump(info, f, indent=1)
