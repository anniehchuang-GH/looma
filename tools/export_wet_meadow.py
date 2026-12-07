# Wet versions of the meadow picture and its high-res tile (only their grass), for Rainy / Stormy / Foggy.
# The grass slopes are exported from test-wet.html ("Download WebP"); the meadow picture can't be, because
# its tree must stay as it is. This script runs the same recolor (test-wet.html, values from
# config/wetground.js, no sheen: on a picture this big it breaks into blocks), keeps only the grass, and adds
# the same dry patch under the tree as the layer-4 floor. Why: without it the ground stayed dry through the
# whole push and turned wet all at once when layer 4's floor came up (2026-12-06).
# For Claude sessions; needs Python + Playwright + Pillow + numpy.
#   1. serve the project:  python3 -m http.server 8123   (from the project folder)
#   2. run:                python3 tools/export_wet_meadow.py
# Writes assets/placeholder/meadow_{wet,storm,damp}.webp and assets/props/meadow_hd_{wet,storm,damp}.webp.
import asyncio, base64, io, json, re
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

URL = 'http://localhost:8123/test-wet.html'
# world boxes from config/scenes.js: (file, bottom y, height, left x, width)
PICS = {
    'meadow': ('assets/placeholder/meadow', 0.0, 1000.0, 1200 - 1792 / 2, 1792.0),
    'meadow_hd': ('assets/props/meadow_hd', 150.07, 550.13, 1200.33 - 1000.19 / 2, 1000.19),
}
CFG = json.loads(re.sub(r'^.*?export default ', '', open('config/wetground.js').read(), flags=re.S).rstrip().rstrip(';'))
ZONE = CFG['zones']['outside']
VERSIONS = ['wet', 'storm', 'damp']

async def recolored():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        await pg.goto(URL); await pg.wait_for_timeout(2000)
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(3000)
        out = await pg.evaluate("""async (pics) => {
          const res = {};
          for (const v of ['wet', 'storm', 'damp']) values.color[v].shAmt = 0;
          for (const [name, src] of pics) {
            prep(name, await loadImage(src));
            for (const ver of ['wet', 'storm', 'damp']) res[`${name}_${ver}`] = recolor(name, ver).toDataURL('image/png').split(',')[1];
          }
          return res;
        }""", [[k, v[0] + '.webp'] for k, v in PICS.items()])
        await b.close()
        return out

def main():
    out = asyncio.run(recolored())
    for name, (path, wy0, wh, wx0, ww) in PICS.items():
        orig = np.array(Image.open(path + '.webp').convert('RGBA')).astype(np.float32)
        h, w, _ = orig.shape
        wy = wy0 + wh * (1 - (np.arange(h, dtype=np.float32) + 0.5) / h)
        wx = wx0 + ww * (np.arange(w, dtype=np.float32) + 0.5) / w
        # only below the lowest leaves (world y 420 → 380), and only grass colours: the trunk, roots and the
        # hollow are 25–40° in hue, the grass about 75°
        below = np.clip((420 - wy) / 40, 0, 1)[:, None]
        rgb = orig[..., :3] / 255
        mx, mn = rgb.max(-1), rgb.min(-1)
        d = mx - mn + 1e-6
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
        grass = np.where(d < 0.03, 1.0, np.clip((hue - 45) / 15, 0, 1))
        base = below * grass
        for ver in VERSIONS:
            c = CFG['color'][ver]
            rx, ry = ZONE['w'] / 2 * c['drySize'], ZONE['h'] / 2 * c['drySize']
            dd = np.sqrt(((wx[None, :] - ZONE['x']) / rx) ** 2 + ((wy[:, None] - ZONE['y']) / ry) ** 2)
            t = np.clip((1 - dd) / max(0.02, c['dryFeather']), 0, 1)
            m = (base * (1 - c['dry'] * t * t * (3 - 2 * t)))[..., None]
            wet = np.array(Image.open(io.BytesIO(base64.b64decode(out[f'{name}_{ver}']))).convert('RGBA')).astype(np.float32)
            res = orig.copy()
            res[..., :3] = orig[..., :3] * (1 - m) + wet[..., :3] * m
            Image.fromarray(res.round().clip(0, 255).astype(np.uint8), 'RGBA').save(f'{path}_{ver}.webp', quality=90, method=6)
            print('wrote', f'{path}_{ver}.webp')

if __name__ == '__main__':
    main()
