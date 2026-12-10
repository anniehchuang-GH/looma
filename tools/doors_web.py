"""Web versions of the three doors' new art (2026-12-09): trims the transparent margin, resizes, saves .webp.
Run from the repo root:  python3 tools/doors_web.py
Sources: assets/objects/mailbox/*.png, assets/objects/birdhouse/*.png  ->  <same folder>/web/<name>.webp"""
from PIL import Image
import glob, os

WIDTH = {  # target width in px (about 2x the size they show at on a large screen)
    'mailbox_body': 440, 'mailbox_closed_flag': 440, 'mailbox_closed': 440, 'mailbox_flag': 440, 'birdhouse': 420, 'birdhouse_nest': 420,
    'postcard': 260,
}
DEFAULT = {'letter': 240, 'gift': 200}
# Paired states share one canvas in the source files; crop them with the same box so they swap in place.
PAIRS = [('mailbox_body', 'mailbox_closed_flag'), ('birdhouse', 'birdhouse_nest')]

def box(path):
    return Image.open(path).convert('RGBA').getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()

SHARED = {}
for a, b in PAIRS:
    folder = 'mailbox' if a.startswith('mailbox') else 'birdhouse'
    ba, bb = box(f'assets/objects/{folder}/{a}.png'), box(f'assets/objects/{folder}/{b}.png')
    u = (min(ba[0], bb[0]), min(ba[1], bb[1]), max(ba[2], bb[2]), max(ba[3], bb[3]))
    SHARED[a] = SHARED[b] = u
# the closed mailbox and its flag (tools/mailbox_flag.py) share the mailbox pair's box
SHARED['mailbox_closed'] = SHARED['mailbox_flag'] = SHARED['mailbox_body']
u = SHARED['mailbox_body']
print('mailbox flag pivot, share of the web picture:', round((508 - u[0]) / (u[2] - u[0]), 3), round((363 - u[1]) / (u[3] - u[1]), 3))

for src in sorted(glob.glob('assets/objects/mailbox/*.png') + glob.glob('assets/objects/birdhouse/*.png')):
    name = os.path.splitext(os.path.basename(src))[0]
    im = Image.open(src).convert('RGBA')
    alpha = im.getchannel('A').point(lambda v: 255 if v > 12 else 0)
    im = im.crop(SHARED.get(name) or alpha.getbbox())
    w = WIDTH.get(name) or DEFAULT.get(name.split('_')[0], 300)
    if im.width > w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    out = os.path.join(os.path.dirname(src), 'web', name + '.webp')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.save(out, 'WEBP', quality=88, method=6)
    print(f'{out}  {im.width}x{im.height}  ratio {im.width / im.height:.3f}')
