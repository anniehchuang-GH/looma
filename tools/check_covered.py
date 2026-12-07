# Check which cutouts can't be seen once the camera has stopped at a layer ("every layer keeps only
# what can be seen", config/scenes.js → COVERED). For Claude sessions; needs Python + Playwright.
#   1. serve the project:  python3 -m http.server 8123   (from the project folder)
#   2. run:                python3 tools/check_covered.py [seed]
# For each weather's layer and three screen sizes it hides each cutout in turn and compares screenshots
# (weather off, reduced motion so nothing moves). "never seen" = safe to add to that layer's `covered`.
# Run it with two or three seeds: the daily grass changes with the date.
import asyncio, sys, json
SEED = sys.argv[1] if len(sys.argv) > 1 else ''
from playwright.async_api import async_playwright
from PIL import Image, ImageChops
import io
CASES = [('sunny','meadow'),('cloudy','tree'),('rainy','outside'),('stormy','outside'),('foggy','outside')]
SIZES = [('desktop',1440,900,False),('wide',1920,1000,False),('phone',390,844,True)]
async def shot(pg):
    b = await pg.screenshot(); return Image.open(io.BytesIO(b)).convert('RGB')
async def main():
    res = {}
    async with async_playwright() as p:
        br = await p.chromium.launch()
        for w, scene in CASES:
            for name, W, H, mob in SIZES:
                ctx = await br.new_context(viewport={'width':W,'height':H}, is_mobile=mob, has_touch=mob, reduced_motion='reduce')
                pg = await ctx.new_page()
                await pg.goto(f'http://localhost:8123/index.html#step=home&weather={w}&t=nofx,noband' + (f'&seed={SEED}' if SEED else ''))
                await pg.wait_for_timeout(9000)
                # hide all UI so only the scene is compared
                await pg.add_style_tag(content='#ui,#dim,#fx-front,.fx{display:none!important}')
                await pg.wait_for_timeout(500)
                base = await shot(pg)
                ids = await pg.evaluate("[...document.querySelectorAll('#scene .paper')].filter(p=>getComputedStyle(p).visibility!=='hidden' && getComputedStyle(p).display!=='none' && p.closest('.plane')).map(p=>p.dataset.id)")
                vis = {}
                for i in ids:
                    await pg.evaluate(f"document.querySelectorAll('#scene .paper[data-id=\"{i}\"]').forEach(p=>p.style.setProperty('visibility','hidden','important'))")
                    await pg.wait_for_timeout(120)
                    img = await shot(pg)
                    bbox = ImageChops.difference(base, img).point(lambda v: 255 if v>3 else 0).getbbox()
                    vis[i] = bbox is not None
                    await pg.evaluate(f"document.querySelectorAll('#scene .paper[data-id=\"{i}\"]').forEach(p=>p.style.removeProperty('visibility'))")
                    await pg.wait_for_timeout(60)
                res[(w,name)] = vis
                await ctx.close()
        await br.close()
    # a cutout can go only if it's invisible at every size, per weather
    for w, scene in CASES:
        allids = set().union(*[set(res[(w,n)]) for n,_,_,_ in SIZES])
        never = sorted(i for i in allids if not any(res[(w,n)].get(i, False) for n,_,_,_ in SIZES))
        print(f'{w} ({scene}): {len(allids)} shown, never seen: {never}')
asyncio.run(main())
