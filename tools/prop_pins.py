"""Task props for the clothesline (props-guide §5, 2026-12-07): the strung pictures without their string.

Input:  assets/objects/task_props/prop_<name>.webp + sizes.json   (made by tools/prop_strings.py, string drawn in)
Output: assets/objects/task_props/pinned/prop_<name>.webp + pinned.json

The string runs from the top of the picture down to `birdTop` (where it meets the prop). Everything above birdTop
that is part of the string (the thin line around its x) is erased; anything else up there (the grocery bag's green
onion) stays. The shirt was tied by its own drawn clothespin: it is cut just under where that pin stops sticking
out, and the code's clothespin covers the rest. The punched hole stays: the code's clothespin covers it.

pinned.json, per picture, in this picture's px: w, h, pinX, pinY (where the clothespin grips: top centre of the
prop), bottom, scale (copied from sizes.json).

Run from the project root:  python3 tools/prop_pins.py
"""
import json
import os

import numpy as np
from PIL import Image

SRC = 'assets/objects/task_props'
OUT = 'assets/objects/task_props/pinned'
CUT = {'prop_shirt': 1975}  # cut everything above this row (the drawn clothespin), in the strung picture's px
STRING_HALF = 14            # px each side of the string's centre that are erased above birdTop

os.makedirs(OUT, exist_ok=True)
sizes = json.load(open(f'{SRC}/sizes.json'))
out = {}
for name, s in sizes.items():
    im = np.array(Image.open(f'{SRC}/{name}.webp').convert('RGBA'))
    a = im[:, :, 3]
    top = s['birdTop']
    # follow the string down from the top edge to where it meets the prop, erasing it row by row
    # (it isn't always straight up and down; the green onion beside it is left alone)
    first = np.where(a[0] > 20)[0]
    sx = int(round(first.mean())) if first.size else im.shape[1] // 2
    y0 = CUT.get(name)
    for y in range(0, top + 1):
        xs_row = np.where(a[y] > 8)[0]
        near = xs_row[np.abs(xs_row - sx) <= STRING_HALF + 6]
        if near.size:
            sx = int(round(near.mean()))
        if y0 is None:
            im[y, max(0, sx - STRING_HALF):sx + STRING_HALF + 1, 3] = 0
    # crop to what is left
    if y0 is not None:
        im[:y0, :, 3] = 0
    a = im[:, :, 3]
    ys, xs = np.where(im[:, :, 3] > 8)
    x0, x1, yt, yb = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    crop = im[yt:yb, x0:x1]
    Image.fromarray(crop).save(f'{OUT}/{name}.webp', quality=90, method=6)
    pin_y = (y0 if y0 is not None else top) - yt
    out[name] = {'w': int(x1 - x0), 'h': int(yb - yt), 'pinX': int(sx - x0), 'pinY': int(max(0, pin_y)),
                 'bottom': int(yb - yt), 'scale': s.get('scale', 1)}
    print(name, out[name])

with open(f'{OUT}/pinned.json', 'w') as f:
    json.dump(out, f, indent=1)
