"""Oil-paint colour map for the opening logo (designer, 2026-12-10).

Reads assets/logo/logo-time.png (R = when the pen reached the pixel, 0 = no ink; G = ink cover)
and writes assets/logo/logo-paint.webp (~70 KB): RGB = the paint colour of each pixel, A = how much of the
pen's ink survives (dry-brush gaps along the edges). js/intro.js uses it in place of the flat
tan -> copper gradient; the writing order and timing are unchanged.

How: the pen's direction comes from how "when" changes across the stroke; noise is smeared along
that direction (line integral convolution), which reads as bristle streaks. The streaks shift the
colour a little (broken colour), raise a height map, and light from the upper left (world-guide §8)
gives the paint body. Pure numpy.
"when" is only used by js/intro.js for the writing order.  python3 tools/logo_paint.py [--seed N] [--preview out.png]
"""
import sys, numpy as np
from PIL import Image

ROOT = __file__.rsplit('/tools/', 1)[0]
SRC, OUT = f'{ROOT}/assets/logo/logo-time.png', f'{ROOT}/assets/logo/logo-paint.webp'
args = sys.argv[1:]
SEED = int(args[args.index('--seed') + 1]) if '--seed' in args else 7
PREVIEW = args[args.index('--preview') + 1] if '--preview' in args else None

# the logo's tan -> copper, left to right (same stops as js/intro.js)
INK = [(0, (210, 180, 140)), (0.55, (201, 154, 108)), (1, (200, 131, 90))]

BRISTLE = 1.6     # px: width of one bristle streak (source pixels; the logo shows at ~0.4-0.6x)
STREAK = 34       # px: how far each streak is smeared along the stroke, each way
COLOR_VAR = 0.13  # broken colour: how far a streak moves lightness
HUE_VAR = 0.08    # ...and warmth (towards rose / towards ochre)
IMPASTO = 0.2    # strength of the light and shadow on the paint ridges
DRY = 0.55        # how much the edges break up into dry-brush gaps (0 = clean edge)

def blur(a, s):
    if s <= 0: return a
    h, w = a.shape
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))

def sample(img, x, y):
    h, w = img.shape
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0, y0 = x.astype(int), y.astype(int); fx, fy = x - x0, y - y0
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
            + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)

src = np.array(Image.open(SRC).convert('RGB')).astype(float)
ink = src[..., 0] > 0
when = np.where(ink, (src[..., 0] - 1) / 254, 0)
cover = src[..., 1] / 255 * ink
H, W = ink.shape
rng = np.random.default_rng(SEED)

# --- the stroke's direction, from its shape: the width runs across the gradient of the blurred ink,
# the stroke runs along the other way. ("when" is too coarse for this: one video frame covers ~60 px of
# pen travel, so its steps run across the stroke as often as along it.) ---
soft = blur(cover, 3)
gy, gx = np.gradient(soft)
jxx, jyy, jxy = blur(gx * gx, 9), blur(gy * gy, 9), blur(gx * gy, 9)
a = 0.5 * np.arctan2(2 * jxy, jxx - jyy) + np.pi / 2   # across -> along
dx, dy = np.cos(a), np.sin(a)

# --- bristle streaks: noise smeared along the pen (LIC) ---
noise = blur(rng.standard_normal((H, W)), BRISTLE * 0.5)
noise /= noise.std()
ys, xs = np.nonzero(ink)
acc = noise[ys, xs].copy(); n = np.ones_like(acc)
for sgn in (1, -1):
    px, py = xs.astype(float), ys.astype(float)
    for k in range(1, STREAK + 1):
        vx, vy = sample(dx, px, py), sample(dy, px, py)
        if k > 1:  # keep heading the same way along the line field
            flip = vx * lx + vy * ly < 0; vx[flip] *= -1; vy[flip] *= -1
        else:
            vx, vy = vx * sgn, vy * sgn
        lx, ly = vx, vy
        px, py = px + vx, py + vy
        wgt = np.exp(-(k / STREAK) ** 2 * 2) * (sample(ink.astype(float), px, py) > 0.5)
        acc += sample(noise, px, py) * wgt; n += wgt
streak = np.zeros((H, W)); streak[ys, xs] = acc / n
streak[ink] /= streak[ink].std()

# low-frequency patches: the paint is mixed unevenly on the brush
patch = blur(rng.standard_normal((H, W)), 28); patch /= patch[ink].std()

# --- colour ---
t = np.linspace(0, 1, W)[None, :].repeat(H, 0)
stops = np.array([s for s, _ in INK]); cols = np.array([c for _, c in INK], float)
base = np.stack([np.interp(t, stops, cols[:, k]) for k in range(3)], -1) / 255
light = 1 + COLOR_VAR * np.tanh(streak * 0.8) + 0.05 * patch
warm = HUE_VAR * np.tanh(0.6 * streak + 0.5 * patch)
col = base * light[..., None]
# warm > 0 leans rose; warm < 0 leans burnt sienna (darker, never green)
col += np.where(warm[..., None] > 0, warm[..., None] * np.array([0.35, -0.25, 0.05]),
                warm[..., None] * np.array([0.12, 0.30, 0.42]))

# --- impasto: ridges along the streaks, the stroke's body rounded at its edges, light from upper left ---
body = blur(cover, 2.5)
height = 1.2 * body + 0.22 * np.tanh(streak) * np.clip(body * 2, 0, 1)
hy, hx = np.gradient(blur(height, 0.8))
nx, ny = -hx * 6, -hy * 6
nz = np.ones_like(nx); ln = np.sqrt(nx ** 2 + ny ** 2 + 1)
L = np.array([-0.55, -0.65, 0.52]); L /= np.linalg.norm(L)
shade = (nx * L[0] + ny * L[1] + nz * L[2]) / ln - L[2]
col *= (1 + IMPASTO * np.clip(shade * 2.2, -1, 1))[..., None]
# a few bright catches on the highest ridges
spec = np.clip(shade * 3 - 0.55, 0, 1) ** 2 * 0.12
col += spec[..., None] * np.array([1, 0.96, 0.88])
col = np.clip(col, 0, 1)

# --- dry brush: thin ink at the edges breaks along the streaks ---
edge = 1 - np.clip(blur(cover, 1.5) * 1.6, 0, 1)            # 0 inside, 1 at the rim
keep = np.clip(1 - DRY * edge * (1.2 - np.tanh(streak)), 0, 1)
alpha = np.where(ink, keep, 0)

out = np.dstack([col * 255, alpha * 255]).round().clip(0, 255).astype(np.uint8)
out[~ink] = 0
if not PREVIEW: Image.fromarray(out, 'RGBA').save(OUT, 'WEBP', quality=85, alpha_quality=90, method=6)

if PREVIEW:  # before / after on the pre-dawn blue, at about the size it shows on screen
    def comp(rgb, a):
        bg = np.zeros((H, W, 3)); g = np.linspace(0, 1, H)[:, None, None]
        bg[:] = (np.array([43, 62, 114]) * (1 - g) + np.array([92, 96, 140]) * g) / 255
        return bg * (1 - a[..., None]) + rgb * a[..., None]
    flat = comp(base, cover)
    paint = comp(col, cover * alpha)
    img = np.concatenate([flat, paint], 0)
    Image.fromarray((img * 255).astype(np.uint8)).save(PREVIEW)
    crop = (paint[150:550, 0:700] * 255).astype(np.uint8)
    Image.fromarray(crop).resize((1400, 800), Image.LANCZOS).save(PREVIEW.replace('.png', '-zoom.png'))
print('ok', OUT if not PREVIEW else PREVIEW)
