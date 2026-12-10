"""Splits the mailbox's flag off its closed picture (2026-12-09), so code can raise and lower it.
  in : assets/objects/mailbox/mailbox_closed_flag.png  (closed, flag up)
  out: assets/objects/mailbox/mailbox_closed.png       (closed, no flag: the side under the flag inpainted)
       assets/objects/mailbox/mailbox_flag.png         (the flag alone, same canvas, so it lines up)
The flag turns around its knob, PIVOT (source px). Then run tools/doors_web.py (prints the pivot as a share).
Run from the repo root: python3 tools/mailbox_flag.py"""
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'assets/objects/mailbox/mailbox_closed_flag.png'
PIVOT = (508, 363)  # the knob's middle, measured on the source (992 x 998)
KNOB_R = 30
FLAG_TOP = [(485, 58), (586, 58), (586, 140), (527, 154), (487, 154)]  # the flag itself, against the sky
POLE = (487, 150, 526, 340)                                          # the pole down the side of the box
BOX_TOP = 174       # the box's top edge under the pole: above it the flag is against the sky (just cleared)
EDGE_END = 186      # below the top edge's outline: from here down the side is refilled by copying the plain side
SHIFT = 64          # how far right the plain side is copied from

im = Image.open(SRC).convert('RGBA')
mask = Image.new('L', im.size, 0)
d = ImageDraw.Draw(mask)
d.polygon(FLAG_TOP, fill=255)
d.rectangle(POLE, fill=255)
d.ellipse([PIVOT[0] - KNOB_R, PIVOT[1] - KNOB_R, PIVOT[0] + KNOB_R, PIVOT[1] + KNOB_R], fill=255)
soft = mask.filter(ImageFilter.GaussianBlur(1.0))

flag = Image.new('RGBA', im.size, (0, 0, 0, 0))
flag.paste(im, (0, 0), soft)
flag.save('assets/objects/mailbox/mailbox_flag.png')

# the closed box: below the top edge, copy the plain side from the right (keeps the paper texture); the thin band
# at the top edge is inpainted; where the flag stood against the sky is cleared
rgba = np.array(im)
grown = np.array(mask.filter(ImageFilter.MaxFilter(7)))
out = rgba.copy()
ys, xs = np.nonzero(grown[EDGE_END:, :] > 0)
ys = ys + EDGE_END
src = rgba[ys, xs + SHIFT, :3]
blend = np.array(Image.fromarray(grown).filter(ImageFilter.GaussianBlur(2.5)))[ys, xs, None] / 255.0
out[ys, xs, :3] = (src * blend + rgba[ys, xs, :3] * (1 - blend)).astype(np.uint8)
band = grown.copy(); band[:BOX_TOP, :] = 0; band[EDGE_END + 2:, :] = 0
out[:, :, :3] = cv2.inpaint(np.ascontiguousarray(out[:, :, :3]), (band > 0).astype(np.uint8) * 255, 5, cv2.INPAINT_TELEA)
sky = grown.copy(); sky[BOX_TOP:, :] = 0
out[:, :, 3] = np.where(sky > 0, 0, rgba[:, :, 3])
Image.fromarray(out).save('assets/objects/mailbox/mailbox_closed.png')
print('pivot (source px)', PIVOT)
