"""Web versions of the night bed pair (designer, 2026-12-11; interaction-guide §8): bed_made and creature_bed_sleep share
one canvas (2048 x 1152, aligned), so both are cropped with the same box and swap in place.
Run from the repo root:  python3 tools/bed_web.py
Sources: assets/objects/bed/*.png  ->  assets/objects/bed/web/<name>.webp"""
from PIL import Image

NAMES = ['bed_made', 'creature_bed_sleep']
WIDTH = 900  # px, about 2x the size it shows at on a large screen

def box(path):
    return Image.open(path).convert('RGBA').getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()

bs = [box(f'assets/objects/bed/{n}.png') for n in NAMES]
u = (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs))
print('shared box', u)
for n in NAMES:
    im = Image.open(f'assets/objects/bed/{n}.png').convert('RGBA').crop(u)
    im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    out = f'assets/objects/bed/web/{n}.webp'
    im.save(out, 'WEBP', quality=88, method=6)
    print(f'{out}  {im.width}x{im.height}  ratio {im.width / im.height:.3f}')
# the amber tail tip in creature_bed_sleep (the glow's place, css/stage.css .bed-glow), share of the web picture
tail = (1460, 941)
print('tail tip', round((tail[0] - u[0]) / (u[2] - u[0]), 3), round((tail[1] - u[1]) / (u[3] - u[1]), 3))
