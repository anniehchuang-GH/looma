# The creature poses for the web: one shared crop box (feet in the same place in every pose), a soft shadow under
# the feet, half size WebP. Run from the project folder:
#   python3 tools/creature_web.py        (reads assets/creature/*.png, writes assets/creature/web/)
# (2026-12-06) first 8 poses; cup mirrored to face left like the others.
# (2026-12-07) + the reactions, the startles and Rainy's idles (decision log "小獸的素材清單"). The two startles and
# the flop reach farther than the old box, so the box is bigger: config/scenes.js CREATURE_RATIO / CREATURE_FEET
# and js/creature.js BODY / the tail glow are measured against THIS box; change them together.
# The startles get no shadow (it's in the air: js/creature.js lifts it), nor Cloudy's three spots up in the tree.
# (2026-12-08) + 15 new poses, scaled to the others by the cup's area (about 22,000 px² in the 1400×1050 drawing).
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
SRC = f'{ROOT}/assets/creature'
OUT = f'{ROOT}/assets/creature/web'
os.makedirs(OUT, exist_ok=True)

# web name -> source file (creature_<source>.png)
NAMES = {
    'frizzy': 'rainy_frizzy', 'warm': 'rainy_warm', 'cup': 'cup', 'rest': 'rest',
    'sunny': 'sunny', 'flower': 'flower', 'sunbathe': 'sunbathe',
    'startled_a': 'startled_a', 'startled_b': 'startled_b',
    'look_left': 'look_left', 'look_right': 'look_right', 'ready': 'ready', 'content': 'content',
    'idle_flop': 'idle_flop', 'idle_cup': 'idle_cup', 'idle_tail': 'idle_tail', 'idle_watch': 'idle_watch',
    # (2026-12-08) small talk answers, Foggy's drool sleep, Cloudy's walk and its three spots up in the tree
    'daydream': 'daydream', 'leaf': 'leaf', 'leaf_light': 'leaf_light', 'listen_a': 'listen_a', 'listen_b': 'listen_b',
    'stretch_a': 'stretch_a', 'stretch_b': 'stretch_b', 'stretch_bag_a': 'stretch_bag_a', 'stretch_bag_b': 'stretch_bag_b',
    'sleep_drool': 'sleep_drool', 'cloudy_walk_a': 'cloudy_walk_a', 'cloudy_walk_b': 'cloudy_walk_b',
    'cloudy_crook': 'cloudy_crook', 'cloudy_branch': 'cloudy_branch', 'cloudy_drape': 'cloudy_drape',
    'startled_soft_a': 'startled_soft_a', 'startled_soft_b': 'startled_soft_b',  # the low days' startle
}
MIRROR = {'cup'}
# (2026-12-08, designer) some generated poses came out with a bigger body for the same eyes and cup: their head sits
# much nearer the top than the others'. Shrunk here, around the feet, until they sit right in a line-up with the rest
# (idle_watch standing). A compromise: by height alone they'd be ~0.78, but then their eyes would look too small.
SCALE = {'stretch_bag_a': 0.84, 'stretch_bag_b': 0.84, 'stretch_a': 0.86, 'stretch_b': 0.88, 'leaf_light': 0.88}
NO_SHADOW = {'startled_a', 'startled_b', 'startled_soft_a', 'startled_soft_b', 'cloudy_crook', 'cloudy_branch', 'cloudy_drape'}  # in the air / up in the tree
BASE = 993                          # the feet line (991–995 in the drawings; the shadow uses each pose's own)
X0, Y0, X1, Y1 = 150, 28, 1350, 1050  # shared crop: every pose + its shadow

for k, n in NAMES.items():
    im = Image.open(f'{SRC}/creature_{n}.png').convert('RGBA')
    if k in MIRROR:
        im = ImageOps.mirror(im)
    if k in SCALE:  # around the feet (x 700, y BASE), so the feet stay on the line
        f = SCALE[k]
        small = im.resize((round(im.width * f), round(im.height * f)), Image.LANCZOS)
        im = Image.new('RGBA', im.size, (0, 0, 0, 0))
        im.paste(small, (round(700 - 700 * f), round(BASE - BASE * f)), small)
    a = np.array(im)[:, :, 3]
    ys, xs = np.nonzero(a > 20)
    assert xs.min() >= X0 and xs.max() < X1 and ys.min() >= Y0 and ys.max() < Y1, (k, xs.min(), xs.max(), ys.min(), ys.max())
    comp = im
    if k not in NO_SHADOW:
        # (2026-12-07, designer: it looked like it was floating) a tight contact shadow, right under where it
        # touches the ground, tucked up under the body: just the columns whose bottom is on the ground. Lying
        # poses touch along a long edge, so theirs is capped to a small round patch in the middle of that.
        bottom = np.full(a.shape[1], -1)
        cols = np.nonzero((a > 20).any(axis=0))[0]
        for x in cols:
            bottom[x] = np.nonzero(a[:, x] > 20)[0].max()
        foot = bottom.max()
        touch = np.nonzero(bottom >= foot - 6)[0]
        body_w = cols.max() - cols.min()
        lying = body_w > 1.35 * (ys.max() - ys.min())
        cx = float(np.median(touch))
        w = min(touch.max() - touch.min() + 30, body_w * (0.22 if lying else 0.5))
        h = 16 if lying else 18
        sh = Image.new('L', im.size, 0)
        ImageDraw.Draw(sh).ellipse([cx - w / 2, foot - h * 0.65, cx + w / 2, foot + h * 0.35], fill=130)
        sh = sh.filter(ImageFilter.GaussianBlur(5))
        shadow = Image.new('RGBA', im.size, (52, 36, 28, 0))
        shadow.putalpha(sh)
        comp = Image.alpha_composite(shadow, im)
    c = comp.crop((X0, Y0, X1, Y1))
    c = c.resize((c.width // 2, c.height // 2), Image.LANCZOS)
    c.save(f'{OUT}/creature_{k}.webp', 'WEBP', quality=90, method=6)
print('box', X1 - X0, 'x', Y1 - Y0, '; feet', Y1 - BASE, 'px above the bottom')
