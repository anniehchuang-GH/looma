"""Turns a screen recording of the logo being handwritten into assets/logo/logo-time.png,
which js/intro.js plays back as the opening: each ink pixel appears at the moment the pen reached it.

  python3 tools/logo_from_video.py <recording.mov> [out.png]

How the recording should look: dark ink on a plain, light, evenly colored canvas (any color),
written once from start to finish. Anything after the writing (undo, closing the app) is ignored:
the script stops at the moment the most ink was on screen. Needs ffmpeg, numpy, scipy, Pillow.

The PNG stores, per pixel: red = when it was drawn (1–255, 0 = no ink), green = how much ink covers it
(soft edges). Pauses where the pen was lifted are shortened to a short beat (PAUSE frames);
the rest keeps the real rhythm of the hand. The color comes from the code, not the recording.
"""
import subprocess, sys, tempfile, glob
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

FPS = 60
PAUSE = 4          # a lifted pen becomes at most this many frames (at 60 fps)
INK = 0.55         # darker than this share of the canvas brightness counts as ink

video = sys.argv[1]
out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / 'assets/logo/logo-time.png'

with tempfile.TemporaryDirectory() as tmp:
    # 1. find the canvas: the biggest evenly colored area in a frame near the start
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '0.2', '-i', video, '-frames:v', '1', f'{tmp}/first.png'], check=True)
    a = np.array(Image.open(f'{tmp}/first.png').convert('RGB')).astype(int)
    h, w, _ = a.shape
    ref = a[h // 2, w // 2]
    same = (np.abs(a - ref).sum(2) < 40)
    lab, n = nd.label(same)
    big = lab == lab[h // 2, w // 2]
    ys, xs = np.where(big)
    x0, x1, y0, y1 = xs.min() + 4, xs.max() - 4, ys.min() + 4, ys.max() - 4
    cw, ch = (x1 - x0) // 2 * 2, (y1 - y0) // 2 * 2
    print(f'canvas {cw}x{ch} at {x0},{y0}')

    # 2. frames of just the canvas, in gray
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vf',
                    f'fps={FPS},crop={cw}:{ch}:{x0}:{y0},format=gray', f'{tmp}/%05d.png'], check=True)
    files = sorted(glob.glob(f'{tmp}/0*.png'))
    bg = np.median(np.array(Image.open(files[0])))

    # 3. the moment each pixel first turned to ink; stop when the ink was at its fullest
    T = np.full((ch, cw), -1, np.int32)
    counts = []
    for i, f in enumerate(files):
        g = np.array(Image.open(f)).astype(np.float32)
        ink = g < bg * INK
        counts.append(int(ink.sum()))
        T[ink & (T < 0)] = i
    peak = int(np.argmax(counts))
    T[T > peak] = -1
    final = np.array(Image.open(files[peak])).astype(np.float32)
    cov = np.clip((bg - final) / (bg - 20), 0, 1)
    cov[final >= bg * INK * 1.25] = 0  # leave out the brush's soft shadow
    print(f'writing ends at frame {peak} ({peak / FPS:.1f}s)')

T = T.astype(float)
# soft edge pixels never got dark enough: give them the time of the ink next to them
for _ in range(6):
    m = (T < 0) & (cov > 0.03)
    if not m.any(): break
    mn = nd.minimum_filter(np.where(T < 0, 1e9, T), size=3)
    ok = m & (mn < 1e9)
    T[ok] = mn[ok]
cov[T < 0] = 0

# shorten pauses (pen lifted) to a short beat, keep the hand's own rhythm otherwise
act = np.unique(T[T >= 0]).astype(int)
remap, t, prev = {}, 0, None
for f in act:
    if prev is not None: t += min(f - prev, PAUSE)
    remap[f] = t; prev = f
Tn = np.zeros_like(T)
for f, v in remap.items(): Tn[T == f] = v
Tn /= max(t, 1)

ys, xs = np.where(cov > 0)
pad = 6
y0, y1, x0, x1 = ys.min() - pad, ys.max() + pad, xs.min() - pad, xs.max() + pad
Tn, cov = Tn[y0:y1, x0:x1], cov[y0:y1, x0:x1]
R = np.where(cov > 0, 1 + np.round(Tn * 254), 0).astype(np.uint8)
G = np.round(cov * 255).astype(np.uint8)
out.parent.mkdir(parents=True, exist_ok=True)
Image.fromarray(np.dstack([R, G, np.zeros_like(R)]), 'RGB').save(out, optimize=True)
print(f'{out}  {R.shape[1]}x{R.shape[0]}')
