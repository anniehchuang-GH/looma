# Contact shadows that hug an object's bottom edge (2026-12-07, designer: a soft ellipse under the stumps still
# read as floating). For each column, the object's lowest opaque pixel; a short dark band is drawn there, mostly
# tucked up behind the object and spilling a few pixels below its edge, then softened. Saved next to the object as
# <name>_contact.webp, the same width, 12% taller (room below the box): js/stage.js lays it behind the picture
# (config/scenes.js `contactImage`).
#   python3 tools/contact_shadow.py assets/objects/furniture/stump_b.webp ...
import sys
import numpy as np
from PIL import Image, ImageFilter

EXTRA = 0.12  # the shadow picture is this much taller than the object's box, below it
for path in sys.argv[1:]:
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[:, :, 3]
    h, w = a.shape
    H = int(round(h * (1 + EXTRA)))
    out = np.zeros((H, w), dtype=np.float32)
    up, down = max(3, int(h * 0.05)), max(2, int(h * 0.035))   # how far it reaches into / below the edge
    bottoms = {x: np.nonzero(a[:, x] > 40)[0].max() for x in range(w) if (a[:, x] > 40).any()}
    if not bottoms:
        continue
    lowest = max(bottoms.values())
    for x, yb in bottoms.items():
        if yb < lowest - h * 0.12:   # only what stands on the ground (not an overhang higher up)
            continue
        for y in range(yb - up, min(H, yb + down + 1)):
            out[y, x] = max(out[y, x], 1.0 if y <= yb else 1 - (y - yb) / (down + 1))
    sh = Image.fromarray((out * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(1.5, h * 0.012)))
    rgba = Image.new('RGBA', (w, H), (46, 32, 24, 0))
    rgba.putalpha(sh.point(lambda v: int(v * 0.6)))
    dst = path.rsplit('.', 1)[0] + '_contact.webp'
    rgba.save(dst, 'WEBP', quality=90)
    print(dst, (w, H))
