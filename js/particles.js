// Full-screen weather on two canvases:
//   back  (#fx, behind the UI)        – the weather itself
//   front (#fx-front, over the UI)    – what's close to you: near rain, drops on the glass, fog misting up
// Kept light on purpose so the text stays readable.
// Each weather in config/weathers.js names an `effect` from the list below.

import { reducedMotion } from './motion.js';
import { groundRain } from './groundrain.js';
import { updateShelter, shelterStop } from './shelter.js';
import { fireGlow } from './fireglow.js';

const layer = (id) => {
  const c = document.getElementById(id);
  return { c, ctx: c.getContext('2d') };
};
const back = layer('fx');
const front = layer('fx-front');

const isSmall = () => Math.min(innerWidth, innerHeight) < 600;
const calm = () => reducedMotion();
const rand = (a, b) => a + Math.random() * (b - a);

let W = 0, H = 0;
let current = null;
let cardBox = null; // the card's rectangle this frame

// Things drawn over the UI (clouds, fog) thin out where they cross the card,
// so the words stay readable. Returns 1 away from the card, down to `min` on top of it.
function overCard(x, y, r, min = 0.3) {
  if (!cardBox) return 1;
  const dx = Math.max(cardBox.left - x, 0, x - cardBox.right);
  const dy = Math.max(cardBox.top - y, 0, y - cardBox.bottom);
  const d = Math.hypot(dx, dy);
  return d >= r ? 1 : min + (1 - min) * (d / r);
}
// The same for the hanging clouds you can tap (2026-12-08): Cloudy's drifting front clouds are white like them and
// hid them completely on desktop. Thinned out over each visible cloud's button, so the paper cloud always shows.
let spotBoxes = [];
let spotK = 0; // eases from 0 to 1 once the clouds become buttons (on arrival), so nothing pops
function overSpots(x, y, r, min) {
  if (spotK < 0.01) return 1;
  let a = 1;
  for (const b of spotBoxes) {
    const d = Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom));
    if (d < r) a = Math.min(a, min + (1 - min) * (d / r));
  }
  return 1 - spotK * (1 - a);
}
// (2026-12-10, feedback 1) While words are open, the clouds drifting in front of everything step back to almost nothing
// (about half a second each way), like the rest of the scene dims around the object (css/objects.css .focus-veil).
// The thinning over the words' box (overCard) stays underneath, in case they're ever drawn over them.
let wordsK = 0;
const wordsOff = () => 1 - 0.92 * wordsK;
let raf = 0;
let last = 0;
// One painted sky for every weather (designer, 2026-12-10): impressionist brushstrokes in grey, laid over each weather's
// sky gradient with soft-light, so every weather keeps its own colour and all of them share one hand. Mid grey changes
// nothing; the strokes only lighten or darken a little. Drawn right after the gradient, under suns, clouds and hills.
// Cover-fit: phones crop the sides. Art: assets/art/sky_texture.webp (world-guide §7).
const SKY_TEXTURE_ALPHA = 0.5;
const skyTex = new Image();
skyTex.src = 'assets/art/sky_texture.webp';
// (designer, 2026-12-11) Each weather's own painted sky, in the colours and contrast of its swatch on the weather
// choice (star_sky_<weather>): the same grey strokes as sky_texture, each shade mapped to the swatch's colour at that
// shade, so the dark and light strokes and the little yellow / teal / rose flecks come back as in the swatch.
// Drawn over the gradient at `paint` (0–1); the grey soft-light texture keeps whatever share is left.
// Art: assets/art/sky_paint_<weather>.webp (1600 × 900, made from sky_texture + the designer's five swatches).
const skyPaint = {};
for (const k of ['sunny', 'cloudy', 'rainy', 'stormy', 'foggy']) {
  skyPaint[k] = new Image();
  skyPaint[k].src = `assets/art/sky_paint_${k}.webp`;
}
const cover = (b, img, mode, alpha) => {
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * s, h = img.naturalHeight * s;
  b.save();
  b.globalCompositeOperation = mode;
  b.globalAlpha = alpha;
  b.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  b.restore();
};
function paintSkyTexture(b, weather, paint = 1) {
  const p = skyPaint[weather];
  const k = p && p.complete && p.naturalWidth ? paint : 0;
  if (k > 0) cover(b, p, 'source-over', k);
  if (k < 1 && skyTex.complete && skyTex.naturalWidth) cover(b, skyTex, 'soft-light', SKY_TEXTURE_ALPHA * (1 - k));
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall() ? 1.5 : 2);
  W = innerWidth;
  H = innerHeight;
  for (const L of [back, front]) {
    // an effect may ask for a lighter back canvas (lightBack): its sky, clouds and far rain are soft,
    // so 1 pixel per CSS pixel looks the same and is a quarter of the work on retina screens
    const r = L === back && current?.lightBack ? 1 : dpr;
    if (L.c.width !== Math.round(W * r) || L.c.height !== Math.round(H * r)) {
      L.c.width = Math.round(W * r);
      L.c.height = Math.round(H * r);
    }
    L.ctx.setTransform(r, 0, 0, r, 0, 0);
  }
  current?.resize?.();
}

// ---------- building blocks ----------

// A field of rain streaks.
// `sheltered`: streaks stop on whatever keeps the rain off (Rainy's branch: somewhere on its canopy's face,
// each drop at its own depth `f`, so they don't all end on one line; js/shelter.js)
// `small`: other values for phones, e.g. { width, len, alpha } (thin lines keep the rain delicate there)
// `width` may be a function (read every frame); a change eases in over about a second
function rainField({ density, speed, slant, alpha, len, width, color = '220, 230, 242', sheltered = false, small = null }) {
  let drops = [];
  const pick = (key, base) => (small && small[key] !== undefined && isSmall() ? small[key] : base);
  let lineW = null; // the width drawn now, easing toward the wanted one
  const spawn = (anywhere) => ({
    x: rand(-80, W + 80),
    y: anywhere ? rand(-H * 0.2, H) : rand(-90, -20),
    len: rand(...pick('len', len)),
    v: pick('speed', speed) * (calm() ? 0.35 : 1) * rand(0.8, 1.25),
    a: rand(...pick('alpha', alpha)),
    f: Math.random(), // where on a canopy it would stop (sheltered fields only)
  });
  const make = () => {
    // density: screen area (px²) per streak; may be a function, e.g. denser on phones
    const n = Math.max(1, Math.round((W * H) / ((typeof density === 'function' ? density() : density) * (calm() ? 3.5 : 1))));
    drops = Array.from({ length: n }, () => spawn(true));
  };
  make();
  return {
    make,
    draw(ctx, dt) {
      const wantW = pick('width', width), want = typeof wantW === 'function' ? wantW() : wantW;
      lineW = lineW === null ? want : lineW + (want - lineW) * Math.min(1, dt * 2);
      ctx.lineWidth = lineW;
      ctx.lineCap = 'round';
      // Streaks of about the same strength are drawn together in one path (6 shades instead of
      // hundreds of separate strokes): the same picture, far fewer draw calls for the graphics card.
      const groups = new Map();
      for (const d of drops) {
        d.y += d.v * dt;
        d.x += d.v * slant * dt;
        if (d.y > H + 40) Object.assign(d, spawn(false));
        const k = Math.round(d.a * 20) / 20;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(d);
      }
      for (const [a, list] of groups) {
        ctx.strokeStyle = `rgba(${color}, ${a})`;
        ctx.beginPath();
        for (const d of list) {
          let y = d.y;
          if (sheltered) {
            // cut where the streak lands on the canopy: first straight down from its head, then once more where
            // the slanted streak actually crosses that height (Stormy's rain slants a lot, 2026-12-07)
            let top = shelterStop(d.x, d.f);
            if (slant && d.y > top && top !== Infinity) top = shelterStop(d.x - (d.y - top) * slant, d.f);
            if (d.y - d.len >= top) continue; // all of it under the canopy
            if (y > top) y = top;
          }
          ctx.moveTo(d.x - (d.y - y) * slant, y);
          ctx.lineTo(d.x - d.len * slant, d.y - d.len);
        }
        ctx.stroke();
      }
    },
  };
}

// Drops landing on the window: they appear, rest a moment, then slide down leaving a faint trail.
function windowDrops({ every, max, size = [3, 7], wind = 0 }) {
  let drops = [];
  let timer = rand(0.5, every[1]);
  return {
    draw(ctx, dt) {
      if (calm()) return;
      // looking out of the window only until you're in the world: off → no new drops, the rest fade away
      glassFade = glassOn ? 1 : Math.max(0, glassFade - dt / GLASS_OUT);
      if (!glassOn && glassFade === 0) { drops = []; return; }
      ctx.globalAlpha = glassFade;
      timer -= dt;
      if (glassOn && timer <= 0 && drops.length < max) {
        drops.push({ x: rand(16, W - 16), y: rand(0, H * 0.75), r: rand(size[0], size[1]), hold: rand(0.6, 2.5), v: 0, accel: rand(25, 70), trail: [] });
        timer = rand(every[0], every[1]);
      }
      // the trails first, all drops together, grouped by strength (one path per shade)
      const trails = new Map();
      for (const d of drops) {
        for (const t of d.trail) {
          t.a -= dt * 0.25;
          if (t.a <= 0) continue;
          const k = Math.round(t.a * 50) / 50;
          if (!trails.has(k)) trails.set(k, []);
          trails.get(k).push(t.x, t.y, d.r * 0.28);
        }
        d.trail = d.trail.filter((t) => t.a > 0).slice(-60);
      }
      for (const [a, pts] of trails) {
        ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 3) {
          ctx.moveTo(pts[i] + pts[i + 2], pts[i + 1]);
          ctx.arc(pts[i], pts[i + 1], pts[i + 2], 0, Math.PI * 2);
        }
        ctx.fill();
      }
      for (const d of drops) {
        if (d.hold > 0) d.hold -= dt;
        else {
          d.v = Math.min(d.v + d.accel * dt, 140);
          d.y += d.v * dt;
          d.x += d.v * wind * dt + Math.sin(d.y * 0.04) * 0.25; // blown sideways like the rain
          if (Math.random() < 0.5) d.trail.push({ x: d.x, y: d.y - d.r, a: 0.22 });
        }
        // the drop: clear body, bright rim, one highlight; stretches a little as it moves
        const ry = d.r * (1 + Math.min(d.v / 90, 0.6));
        ctx.strokeStyle = 'rgba(40, 55, 75, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(d.x + 0.8, d.y + 1.2, d.r, ry, 0, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.35, d.y - ry * 0.35, d.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      drops = drops.filter((d) => d.y < H + 30 && d.x > -30 && d.x < W + 30);
      ctx.globalAlpha = 1;
    },
  };
}

// ---------- effects ----------

// Rainy (designer's refs 2 & 3): a cool blue-grey sky with soft slate clouds, deepening to a
// dusky teal below. Slow, straight rain; big drops on the glass.
const CLOUD_RAIN = { top: '176, 188, 204', mid: '132, 147, 166', base: '96, 110, 128', wash: '70, 84, 100', alpha: 0.9 };
const CLOUD_RAIN_NEAR = { top: '196, 206, 218', mid: '160, 172, 188', base: '124, 136, 152', wash: '90, 102, 118', alpha: 0.9 };
const CLOUD_STORM_NEAR = { top: '150, 140, 150', mid: '104, 98, 108', base: '70, 66, 76', wash: '44, 40, 50', alpha: 0.95 };
function rain() {
  const rainSun = veiledSunFor('rainy', 0.85);
  const far = rainField({ density: 5000, speed: 380, slant: -0.1, alpha: [0.16, 0.4], len: [10, 22], width: 1.2 });
  // (2026-12-06, designer: too subtle, almost invisible on phones — ≈ 35 streaks on a desktop, 5–6 on a phone,
  // and the canopy shelters the middle of a phone screen. Was density 60000, alpha 0.28–0.42, len 40–70,
  // width 2, color 150, 172, 200.) Now ≈ 80 on a desktop, ≈ 40 on a phone; thicker, longer and lighter.
  // Phones keep thin, shorter lines (designer: 2.5 was too thick there, it lost the delicate feel); the
  // number of streaks and the lighter color make them visible instead.
  // (2026-12-06, later: phones a little lighter — ≈ 30 streaks, was 40 with alpha 0.45–0.7; desktop lines
  // between the last two tries, 2.25 — 2.5 was a bit thick, 2 too thin; then 2.2, designer)
  // Desktop then lighter so Stormy stays the heavier rain: ≈ 55 streaks (was 80), alpha 0.32–0.5 (was 0.4–0.6).
  // Still too heavy on desktops: ≈ 45 streaks, back to the original length 40–70 (long streaks read as a downpour), width 2.1.
  // Desktop width: 2.1 while choosing the weather (looking out of the window), 2.4 once in the world, where
  // the paper scene has more colors and thinner rain got lost (designer; 2.25 → 2.4: a picture-book feel).
  // Phones keep 1.2 throughout.
  const near = rainField({ density: () => (isSmall() ? 11000 : 46000), speed: 480, slant: -0.1, alpha: [0.32, 0.5], len: [40, 70], width: () => (glassOn ? 2.1 : 2.4), color: '200, 215, 232', sheltered: true,
    small: { width: 1.2, len: [35, 60], alpha: [0.4, 0.62] } });
  // speed: 480 everywhere (designer, 2026-12-06: slower, so the day feels slowed down; was 620). The rain
  // landing on the ground uses the same speed in screen pixels (screenSpeed in config/wetground.js).
  const glass = windowDrops({ every: [1.5, 4], max: 8, size: [5, 10] });
  const ground = groundRain('rainy'); // drops landing on the grass and the tree at layer 4 (js/groundrain.js)
  const glow = fireGlow(); // the campfire's warm light (js/fireglow.js)
  const sky = cloudField({ count: () => (isSmall() ? 5 : 8), size: [220, 420], yRange: [-0.06, 0.3], speed: [3, 8], pal: CLOUD_RAIN });
  // a few soft clouds drifting in front of the scene (like Cloudy's), so the paper world has air in
  // front of it and doesn't look flat; only a few, painted at 1×, for the graphics card
  // Phones: only in the top part of the sky, and a bit smaller (2026-12-06: lower ones sometimes covered
  // the hollow and the fire, which sit in the middle of a phone screen). A cloud hangs from about 0.4 × its
  // size above its middle to 0.47 × below, so with these numbers it ends above ~0.3 of the screen height.
  const nearSky = cloudField({
    count: () => (isSmall() ? 2 : 3),
    size: () => (isSmall() ? [260, 360] : [300, 460]),
    yRange: () => (isSmall() ? [-0.06, 0.1] : [0.08, 0.6]),
    speed: [4, 9], pal: CLOUD_RAIN_NEAR,
  });
  // Once in the world, the clouds thin out (designer, 2026-12-07: too thick there): the sky's clouds to
  // 65 %, the ones drifting in front from 0.55 to 0.35; eases over about a second as you arrive.
  let inWorld = 0;
  // the clouds in front keep clear of the hollow (designer, 2026-12-07: they covered it again): where the
  // hollow and its things are this frame — from the mailbox to the basket, from above the arch down to the
  // fire — and each cloud fades out as it comes near that box (only once in the world; elsewhere there's no box)
  let keepOut = null;
  const findKeepOut = () => {
    const el = (id) => document.querySelector(`#scene .paper[data-id="${id}"]`)?.getBoundingClientRect();
    const mb = el('mailbox'), bk = el('basket_back'), fb = el('fire_base');
    keepOut = mb && bk && fb && mb.width ? { l: mb.left, r: bk.right, t: mb.top - mb.height * 0.8, b: fb.bottom } : null;
  };
  const clearOfHollow = (c) => {
    if (!keepOut || inWorld < 0.01) return 1;
    const dx = Math.max(keepOut.l - c.x, 0, c.x - keepOut.r), dy = Math.max(keepOut.t - c.y, 0, c.y - keepOut.b);
    const u = Math.min(1, Math.hypot(dx, dy) / c.s); // 0 over the hollow, 1 once well clear of it
    return 1 - inWorld + inWorld * u * u * (3 - 2 * u);
  };
  return {
    lightBack: true,
    resize() { far.make(); near.make(); sky.make(); nearSky.make(); },
    draw(dt, b, f) {
      inWorld += ((glassOn ? 0 : 1) - inWorld) * Math.min(1, dt * 1.5);
      const g = b.createLinearGradient(0, 0, 0, H);
      // (designer, 2026-12-11) in the world: matched to the painted swatch (star_sky_rainy); was #7d8fa5 / #8696a3 / #a2b0b8
      g.addColorStop(0, mixHex('#5a6c83', '#6e8a9b', inWorld)); // (2026-12-09, designer: too grey-black in the world) lighter
      g.addColorStop(0.45, mixHex('#4a5b6b', '#74919e', inWorld));
      g.addColorStop(1, mixHex('#2a383e', '#90abb4', inWorld)); // in the world the low sky is lighter: the hour shows in it
      b.fillStyle = g;
      b.fillRect(0, 0, W, H);
      paintSkyTexture(b, 'rainy', inWorld);
      rainSun(b, dt); // behind the rain clouds
      sky.draw(b, dt, (c) => (1 - 0.55 * inWorld) * lowSky(c, inWorld)); // thinner in the world (was 0.35 off): the sun shows through
      b.globalAlpha = 1;
      far.draw(b, dt);
      findKeepOut();
      if (nearFade > 0.01) nearSky.draw(f, dt, (c) => nearFade * (0.55 - 0.2 * inWorld) * overCard(c.x, c.y, c.s * 1.1, 0.15) * clearOfHollow(c) * wordsOff());
      updateShelter(); // where the branch's canopy is this frame (keeps the near rain and the ground under it dry)
      ground?.draw(f, dt, groundOpts());
      glow.draw(dt, groundOpts());
      if (!calm()) near.draw(f, dt);
      glass.draw(f, dt);
    },
  };
}

// Stormy (designer's ref 1): heavy charcoal clouds covering almost the whole sky, moving so slowly
// you barely notice; a sliver of warm peach light at the very bottom; fast, slanted rain; lots of
// drops on the glass, blown sideways; soft, seizure-safe lightning.
const CLOUD_STORM = { top: '118, 108, 118', mid: '68, 63, 72', base: '38, 36, 44', wash: '24, 22, 28', alpha: 1 };
// '#rrggbb' a → b by t (0–1)
const mixHex = (a, b, t) => {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)).join(', ')})`;
};
// (2026-12-09, designer) Once in the world, Rainy's and Stormy's sky clouds keep to the top: the lower a cloud sits, the
// more it fades, so the sky low down shows through and the hour of the day (js/day.js) can be read in it.
// 0 = up high (stays), 1 = low (mostly gone); `w` is how far into the world (0 choosing the weather → 1 arrived).
const LOW_SKY = 0.95; // how much a low cloud fades
const lowSky = (c, w) => {
  const t = Math.min(1, Math.max(0, (c.y / H + 0.02) / 0.24)); // (designer, 2026-12-09: higher still) only the clouds right at the top stay; was 0.12–0.45
  return 1 - w * LOW_SKY * t * t * (3 - 2 * t);
};
// Flashes never repeat faster than twice in ~0.3s, then wait 2.5–6s (well under 3 flashes a second).
// With Reduce motion there is no lightning at all.
function storm() {
  const stormSun = veiledSunFor('stormy', 0.35);
  const far = rainField({ density: 2200, speed: 1050, slant: -0.36, alpha: [0.2, 0.5], len: [14, 28], width: 1.3 });
  // sheltered: the lowered branch's canopy keeps the rain off the fire on Stormy too (2026-12-07, js/shelter.js)
  const near = rainField({ density: 26000, speed: 1450, slant: -0.36, alpha: [0.3, 0.46], len: [50, 90], width: 2.2, color: '150, 172, 200', sheltered: true });
  const glass = windowDrops({ every: [0.1, 0.4], max: 40, wind: -0.36 });
  const ground = groundRain('stormy');
  const glow = fireGlow(); // the campfire's warm light (js/fireglow.js)
  // so dark you can barely see the clouds move; they cover ~90% of the sky
  // fewer, a little bigger (2026-12-05: was 22 / 13): about as covered, much lighter on the graphics card
  // (2026-12-05, later: still flickered at layer 4 once the clouds in front were added — fewer again,
  // bigger, and painted at half size: these are dark and soft, so it can't be seen; ≈54 MB → ≈12 MB)
  const sky = cloudField({ count: () => (isSmall() ? 6 : 9), size: [460, 720], yRange: [-0.1, 0.8], speed: [-3, -1], pal: CLOUD_STORM, res: 0.5 });
  // a few dark clouds blowing past in front of the scene, the way the rain slants (see rain()); kept in the
  // top half of the screen (yRange is where a cloud's middle sits; it hangs a little below that)
  const nearSky = cloudField({ count: () => (isSmall() ? 2 : 3), size: [320, 500], yRange: [-0.06, 0.22], speed: [-14, -7], pal: CLOUD_STORM_NEAR, res: 0.75 });
  let inWorld = 0; // as in rain(): eases in as you arrive
  const paintSky = (b) => {
    const g = b.createLinearGradient(0, 0, 0, H);
    // (designer, 2026-12-11) in the world: matched to the painted swatch (star_sky_stormy), a lighter dusky violet;
    // was #1a191f / #3a3340 / #4c4350 / #66586a / #8c7672 / #b8968a
    g.addColorStop(0, mixHex('#1a191f', '#56566b', inWorld));
    // in the world the low sky opens up a little (2026-12-09): lighter toward the horizon, so the hour shows there
    g.addColorStop(0.3, mixHex('#232026', '#65627c', inWorld));
    g.addColorStop(0.45, mixHex('#262329', '#6e6a82', inWorld));
    g.addColorStop(0.6, mixHex('#2c2830', '#7a748f', inWorld));
    g.addColorStop(0.86, mixHex('#54474a', '#8d8193', inWorld));
    g.addColorStop(1, mixHex('#9c7a6c', '#a08f9d', inWorld));
    b.fillStyle = g;
    b.fillRect(0, 0, W, H);
    paintSkyTexture(b, 'stormy', inWorld);
    const glow = b.createRadialGradient(W * 0.45, H * 0.95, 0, W * 0.45, H * 0.95, Math.max(W, H) * 0.4);
    glow.addColorStop(0, 'rgba(240, 190, 160, 0.25)');
    glow.addColorStop(1, 'rgba(240, 190, 160, 0)');
    b.fillStyle = glow;
    b.fillRect(0, 0, W, H);
  };
  // Lightning is kept below the WCAG 2.3.1 flash threshold: the screen's relative luminance rises
  // by less than 0.10 (measured), so it doesn't count as a flash at all. One soft pulse at a time
  // (no double flash), easing in over ~0.1s and out over ~0.6s, at least 4s apart.
  let next = rand(2, 4);
  let rising = 0;   // > 0 while easing in
  let flash = 0;    // 0..1
  let bolt = null;  // jagged path, shown with the flash
  const makeBolt = () => {
    const pts = [];
    let x = rand(W * 0.15, W * 0.85), y = -10;
    while (y < H * rand(0.45, 0.7)) {
      pts.push([x, y]);
      x += rand(-40, 40);
      y += rand(25, 55);
    }
    return pts;
  };
  // (2026-12-08) each strike is announced, so the world can answer it: on Stormy the creature may jump (js/creature.js)
  const strike = () => { rising = 1; bolt = makeBolt(); window.dispatchEvent(new CustomEvent('looma:lightning')); };

  return {
    lightBack: true,
    resize() { far.make(); near.make(); sky.make(); nearSky.make(); },
    draw(dt, b, f) {
      inWorld += ((glassOn ? 0 : 1) - inWorld) * Math.min(1, dt * 1.5);
      paintSky(b);
      stormSun(b, dt); // faint, behind the storm clouds
      sky.draw(b, dt, (c) => lowSky(c, inWorld));
      far.draw(b, dt);
      if (nearFade > 0.01) nearSky.draw(f, dt, (c) => nearFade * 0.6 * overCard(c.x, c.y, c.s * 1.1, 0.15) * wordsOff());
      updateShelter(); // where the branch's canopy is this frame (Stormy has it too, 2026-12-07)
      ground?.draw(f, dt, groundOpts());
      glow.draw(dt, groundOpts());
      if (!calm()) near.draw(f, dt);
      glass.draw(f, dt);
      if (calm()) return;

      next -= dt;
      if (next <= 0) {
        strike();
        next = rand(4, 8);
      }
      if (rising > 0) {
        flash = Math.min(1, flash + dt * 10);          // ~0.1s in
        if (flash >= 1) rising = 0;
      } else {
        flash = Math.max(0, flash - dt * 1.7);         // ~0.6s out
      }
      if (flash > 0) {
        b.fillStyle = `rgba(226, 232, 250, ${0.15 * flash})`;
        b.fillRect(0, 0, W, H);
        f.fillStyle = `rgba(226, 232, 250, ${0.05 * flash})`;
        f.fillRect(0, 0, W, H);
        if (bolt && flash > 0.3) {
          b.strokeStyle = `rgba(240, 244, 255, ${0.75 * flash})`;
          b.lineWidth = 2;
          b.lineJoin = 'round';
          b.beginPath();
          bolt.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
          b.stroke();
        }
      }
    },
  };
}

// Sunny: a clear blue sky, the sun high on the right with a starburst and a soft bloom,
// a wide fan of pale light toward the bottom-left, and lens-flare spots along the same diagonal
// (from the designer's references). Light and spheres sit in front of the UI (screen blend).
// ─── the sun follows the hour (designer, 2026-12-09; js/day.js setHour) ───────────────────────────────────────────
// Sunny's sun and Foggy's low sun behind the mountains move across the sky as the day goes: low on the left in the
// morning, high in the afternoon, low on the right at dusk and gone at night. While the weather is being chosen (looking
// out of the window) the sun is at dawn, just up on the left (designer, 2026-12-09); going into the world it slowly
// rises to where it is in the morning. Positions as shares of the screen [x, y], wide / tall screens;
// k = brightness, warm = how golden. The sun drifts to its new place over a few seconds (no jumps).
let hour = 0;
export function setHour(i) { hour = i; }
const SUN_PATH = {
  sunny: {
    choose: { wide: [0.1, 0.66], tall: [0.12, 0.5], k: 0.75, warm: 0.8 }, // dawn: just up over the horizon on the left (was top right)
    hours: [
      // placed in the open sky around the tree (under the branch, inside its curve, right of the trunk), so it's seen
      // (designer, 2026-12-10) the brushstroke mountains stand higher on screen: each hour's sun sits above them, so it
      // comes up from behind the range, never in front of it (was morning 0.4 / 0.42, afternoon 0.2 / 0.27, dusk 0.44 / 0.2)
      { wide: [0.26, 0.26], tall: [0.2, 0.2], k: 0.9, warm: 0.35 },  // morning: low on the left
      { wide: [0.5, 0.16], tall: [0.5, 0.14], k: 1, warm: 0 },        // afternoon: high in the middle
      { wide: [0.92, 0.3], tall: [0.9, 0.22], k: 0.75, warm: 1 },     // dusk: low on the right, golden
      { wide: [0.97, 0.62], tall: [0.95, 0.32], k: 0, warm: 1 },      // night: set
    ],
  },
  foggy: {
    choose: { wide: [0.14, 0.58], tall: [0.18, 0.33], k: 0.8, warm: 0 }, // dawn, low on the left (was 0.8, 0.6 / 0.62, 0.3)
    hours: [
      { wide: [0.24, 0.58], tall: [0.3, 0.3], k: 0.8, warm: 0 },
      { wide: [0.52, 0.44], tall: [0.5, 0.22], k: 1, warm: 0 },
      { wide: [0.82, 0.62], tall: [0.7, 0.32], k: 0.9, warm: 0 },
      { wide: [0.9, 0.75], tall: [0.8, 0.4], k: 0, warm: 0 },
    ],
  },
};
SUN_PATH.cloudy = SUN_PATH.rainy = SUN_PATH.stormy = SUN_PATH.sunny; // Cloudy has the same sun, softer (designer, 2026-12-09)
// The hills behind the tree: once in the world, the sun's light in front of the scene only shows once it's above them, so
// it rises from behind the hills instead of in front of them (designer, 2026-12-09). Share of the screen's height.
// (2026-12-10) measured on the brushstroke mountains (layer 4's hills4): crest ≈ 0.35–0.43 wide, 0.30–0.38 tall (was 0.5 / 0.46)
const HILLS = { wide: 0.4, tall: 0.33 };
// one eased sun per effect: call each frame with dt; returns { x, y, k, warm } in px
function sunPath(kind) {
  const P = SUN_PATH[kind];
  let cur = null;
  return (dt) => {
    const t = glassOn ? P.choose : P.hours[Math.min(hour, P.hours.length - 1)];
    const [fx, fy] = W > H ? t.wide : t.tall;
    const want = { x: W * fx, y: H * fy, k: t.k, warm: t.warm };
    if (!cur || calm()) cur = { ...want, up: 1 };
    else {
      const e = Math.min(1, dt * 0.3); // ≈ 6 s to get there: a slow rise
      for (const key of ['x', 'y', 'k', 'warm']) cur[key] += (want[key] - cur[key]) * e;
    }
    // up: 0 behind the hills → 1 clear of them (no hills while choosing the weather: always 1)
    const hy = H * (W > H ? HILLS.wide : HILLS.tall);
    const upWant = glassOn ? 1 : Math.min(1, Math.max(0, (hy - cur.y) / (H * 0.12)));
    cur.up = calm() ? upWant : cur.up + (upWant - cur.up) * Math.min(1, dt * 2);
    return cur;
  };
}

function sun() {
  let rays = [], spikes = [], ghosts = [], orbs = [], dust = [];
  let t = 0;
  let sx = 0, sy = 0;
  const FAN = [1.92, 2.9]; // ~110° (down) to ~166° (left), from where the sun sits while choosing; turned to face the
  // middle of the screen wherever the sun is (2026-12-09)
  const FAN_MID = (FAN[0] + FAN[1]) / 2;
  let turn = 0, K = 1, WARM = 0;
  const path = sunPath('sunny');
  const make = () => {
    sx = W * (W > H ? 0.8 : 0.78); sy = H * (W > H ? 0.16 : 0.12);
    rays = Array.from({ length: isSmall() ? 12 : 16 }, () => {
      const u = (Math.random() + Math.random()) / 2;
      return {
        angle: FAN[0] + u * (FAN[1] - FAN[0]),
        width: Math.random() < 0.3 ? rand(0.03, 0.05) : rand(0.008, 0.02),
        length: rand(0.5, 1.15), a: rand(0.08, 0.18), phase: rand(0, 6.3), speed: rand(0.3, 0.7),
      };
    });
    // starburst: thin spikes in every direction, a few long ones
    spikes = Array.from({ length: 14 }, (_, i) => ({
      angle: (i / 14) * Math.PI * 2 + rand(-0.08, 0.08),
      length: i % 3 === 0 ? rand(0.32, 0.5) : rand(0.12, 0.24),
      width: rand(0.006, 0.014), a: rand(0.28, 0.48), phase: rand(0, 6.3), // was 0.35–0.6 (softer sun, 2026-12-07)
    }));
    // lens-flare spots along the line from the sun through the middle of the screen
    ghosts = [
      { k: 0.55, r: 0.012, rgb: '255, 255, 255', a: 0.55 },
      { k: 0.72, r: 0.03, rgb: '170, 225, 255', a: 0.22 },
      { k: 0.98, r: 0.05, rgb: '120, 220, 230', a: 0.2 },
      { k: 1.18, r: 0.022, rgb: '140, 240, 210', a: 0.28 },
      { k: 1.4, r: 0.07, rgb: '150, 200, 255', a: 0.12 },
    ];
    // floating dust: tiny specks that drift and bob, catching the light inside the beams
    // (2026-12-06, designer: far too many on phones — same 60 as desktop on a screen a third the size;
    //  phones 60 → 25, desktop unchanged; still too many → 10)
    dust = Array.from({ length: isSmall() ? 10 : 60 }, () => ({
      x: rand(0, W), y: rand(0, H), r: rand(1, 2.6),
      vx: calm() ? 0 : rand(-5, 5), vy: calm() ? 0 : rand(-7, 2),
      amp: rand(4, 12), speed: rand(0.4, 1.1), phase: rand(0, 6.3), a: rand(0.35, 0.8),
    }));
    orbs = Array.from({ length: isSmall() ? 5 : 8 }, () => ({
      x: rand(0, W), baseY: rand(H * 0.05, H * 0.95), r: rand(20, 52),
      a: rand(0.06, 0.12), amp: rand(8, 22), speed: rand(0.35, 0.8), phase: rand(0, 6.3),
      vx: calm() ? 0 : rand(-6, 6),
    }));
  };
  make();
  const diag = () => Math.hypot(W, H);
  // r0: half the beam's width where it leaves the sun (designer, 2026-12-09: too thin at the root), in px
  const wedge = (ctx, angle, half, lengthK, a, rgb = '255, 252, 240', r0 = 0) => {
    const L = diag() * lengthK;
    a *= K;
    const g = ctx.createLinearGradient(sx, sy, sx + Math.cos(angle) * L, sy + Math.sin(angle) * L);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(0.5, `rgba(${rgb}, ${a * 0.45})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    const px = -Math.sin(angle) * r0, py = Math.cos(angle) * r0; // across the beam
    ctx.moveTo(sx - px, sy - py);
    ctx.lineTo(sx - px + Math.cos(angle - half) * L, sy - py + Math.sin(angle - half) * L);
    ctx.lineTo(sx + px + Math.cos(angle + half) * L, sy + py + Math.sin(angle + half) * L);
    ctx.lineTo(sx + px, sy + py);
    ctx.closePath();
    ctx.fill();
  };
  const glow = (ctx, x, y, r, a, rgb = '255, 255, 255') => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rgb}, ${a})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  return {
    resize: make,
    draw(dt, b, f) {
      t += dt;
      const p = path(dt);
      sx = p.x; sy = p.y; K = p.k * p.up; WARM = p.warm;
      const backK = p.k; // behind the paper: the hills cover it by themselves
      turn = Math.atan2(H * 0.55 - sy, W * 0.5 - sx) - FAN_MID;
      // the sky: deep blue at the top-left, lighter toward the sun and the horizon
      const sky = b.createLinearGradient(0, 0, W * 0.4, H);
      sky.addColorStop(0, '#6187b6'); // (designer, 2026-12-11) matched to the painted swatch (star_sky_sunny): was #1f5fb8
      sky.addColorStop(1, '#8cbce0'); // was #4f95da
      b.fillStyle = sky;
      b.fillRect(0, 0, W, H);
      paintSkyTexture(b, 'sunny');
      glow(b, sx, sy, Math.max(W, H) * 0.7, 0.55 * backK, WARM > 0.5 ? '255, 214, 170' : '200, 230, 255');
      // the sun itself behind the paper too, so it's seen rising from behind the hills (the light in front comes in as it clears them)
      glow(b, sx, sy, Math.min(W, H) * 0.12, 0.85 * backK, WARM > 0.5 ? '255, 232, 196' : '255, 252, 240');

      // in front (screen blend): fan, starburst, bloom, flare spots, spheres
      const mid = FAN_MID + turn, half = (FAN[1] - FAN[0]) / 2;
      const unit = Math.min(W, H);
      wedge(f, mid, half, 1.0, 0.07, undefined, unit * 0.012); // (2026-12-09: wider roots overlapped into a spotlight; kept slim)
      for (const r of rays) {
        const sh = calm() ? 1 : 0.65 + 0.35 * Math.sin(t * r.speed + r.phase);
        wedge(f, r.angle + turn, r.width, r.length, r.a * sh, undefined, unit * (r.width > 0.025 ? 0.01 : 0.004));
      }
      for (const k of spikes) {
        const sh = calm() ? 1 : 0.8 + 0.2 * Math.sin(t * 0.8 + k.phase);
        wedge(f, k.angle, k.width, k.length * (unit / diag()) * 2, k.a * sh);
      }
      // the sun's centre (2026-12-07, designer: too bright, hurt to look at): bloom 0.9 → 0.6, core 1 → 0.7 and a
      // touch warm, so the middle is no longer a pure white disc
      // warmer and lower toward dusk (WARM), gone at night (K)
      const core = WARM > 0.01 ? `255, ${Math.round(247 - 57 * WARM)}, ${Math.round(228 - 98 * WARM)}` : '255, 247, 228';
      glow(f, sx, sy, unit * 0.32, 0.6 * K, WARM > 0.5 ? '255, 226, 190' : '255, 255, 255');
      glow(f, sx, sy, unit * 0.09, 0.7 * K, core);
      const cx = W * 0.5, cy = H * 0.55;
      for (const g of ghosts) {
        const gx = sx + (cx - sx) * g.k, gy = sy + (cy - sy) * g.k;
        glow(f, gx, gy, unit * g.r, g.a * K, g.rgb);
      }
      for (const o of orbs) {
        o.x += o.vx * dt;
        if (o.x < -o.r) o.x = W + o.r;
        if (o.x > W + o.r) o.x = -o.r;
        const y = o.baseY + (calm() ? 0 : Math.sin(t * o.speed + o.phase) * o.amp);
        glow(f, o.x, y, o.r, o.a, '235, 248, 255');
      }
      // dust: brighter the closer it is to the middle of the light fan
      for (const d of dust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.x < -10) d.x = W + 10;
        if (d.x > W + 10) d.x = -10;
        if (d.y < -10) d.y = H + 10;
        if (d.y > H + 10) d.y = -10;
        const bob = calm() ? 0 : Math.sin(t * d.speed + d.phase) * d.amp;
        const px = d.x + bob * 0.5, py = d.y + bob;
        const ang = Math.atan2(py - sy, px - sx);
        const inBeam = Math.max(0, 1 - Math.abs(ang - mid) / (half * 1.1));
        const a = d.a * (0.35 + 0.65 * inBeam);
        glow(f, px, py, d.r * 3, a, '255, 250, 235');
      }
    },
  };
}

// A field of painted clouds drifting sideways (negative speed = toward the left).
function cloudField({ count, size, yRange, speed, pal, stretch = 1, res = 1 }) {
  let list = [];
  // Painted at 1 pixel per CSS pixel, even on retina screens: the clouds are soft, so it looks the
  // same, and it takes a quarter of the memory (Stormy's 22 big clouds: ≈270 MB at 2× → ≈70 MB).
  // At 2× the graphics card ran short during the push into layer 4 and dropped scene layers: flicker.
  // res < 1 paints them smaller still and stretches them when drawn (0.5 = a quarter of the memory again).
  const dpr = () => res;
  const one = (x) => {
    const sz = typeof size === 'function' ? size() : size;
    const s = rand(sz[0], sz[1]) * (isSmall() ? 0.75 : 1);
    const yr = typeof yRange === 'function' ? yRange() : yRange; // [top, bottom] as a share of the screen height
    return { x, y: rand(yr[0], yr[1]) * H, s, v: calm() ? 0 : rand(speed[0], speed[1]), sp: paintedCloudSprite(s, dpr(), pal) };
  };
  const make = () => {
    const n = count();
    list = Array.from({ length: n }, (_, i) => one((W * (i + 0.5)) / n + rand(-60, 60)));
  };
  make();
  return {
    make,
    // alpha (optional): each cloud's opacity, e.g. thinner over the card when it's in front of the UI
    draw(ctx, dt, alpha) {
      for (const c of list) {
        c.x += c.v * dt;
        if (c.v > 0 && c.x - c.s > W) { release(c.sp.canvas); Object.assign(c, one(-c.s)); }
        if (c.v < 0 && c.x + c.s < 0) { release(c.sp.canvas); Object.assign(c, one(W + c.s)); }
        const sx = stretch, sy = 1 / Math.sqrt(stretch);
        if (alpha) ctx.globalAlpha = alpha(c);
        ctx.drawImage(c.sp.canvas, c.x - c.sp.ox * sx, c.y - c.sp.oy * sy, c.sp.w * sx, c.sp.h * sy);
      }
      ctx.globalAlpha = 1;
    },
  };
}

// A painterly cloud (like the designer's photo reference): many soft overlapping puffs in a
// cumulus shape — a domed top and a flatter base — sunlit peach-white on top, lavender underneath,
// with feathered edges. Drawn once into its own canvas and reused every frame.
const CLOUD_PASTEL = { top: '255, 249, 242', mid: '250, 232, 224', base: '224, 212, 230', wash: '200, 186, 214', alpha: 1 };
function paintedCloudSprite(s, dpr, pal = CLOUD_PASTEL) {
  const pad = s * 0.35;
  const w = s * 1.6 + pad * 2, h = s * 0.9 + pad * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cx = w / 2, base = pad + s * 0.8;
  const puffs = [];
  const n = Math.round(44 + s / 5);
  for (let i = 0; i < n; i++) {
    const u = rand(-1, 1);                        // across the cloud
    const dome = Math.sqrt(1 - u * u);           // taller in the middle
    const x = cx + u * s * 0.72;
    const y = base - rand(0, 1) * dome * s * 0.62;
    const r = s * rand(0.1, 0.2) * (0.6 + 0.4 * dome);
    puffs.push({ x, y, r });
  }
  puffs.sort((a, b) => b.y - a.y); // lower (shadowed) puffs first, sunlit tops on top
  const top = base - s * 0.75;
  for (const p of puffs) {
    const k = Math.min(1, Math.max(0, (base - p.y) / (base - top))); // 0 at base, 1 at top
    const lit = k > 0.5 ? pal.top : k > 0.25 ? pal.mid : pal.base;
    const gr = g.createRadialGradient(p.x, p.y - p.r * 0.3, p.r * 0.1, p.x, p.y, p.r);
    gr.addColorStop(0, `rgba(${lit}, ${0.75 * pal.alpha})`);
    gr.addColorStop(0.6, `rgba(${lit}, ${0.42 * pal.alpha})`);
    gr.addColorStop(1, `rgba(${lit}, 0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.fill();
  }
  // a soft lavender wash along the base, so the underside reads as shadow
  const bw = g.createLinearGradient(0, base - s * 0.25, 0, base + s * 0.12);
  bw.addColorStop(0, `rgba(${pal.wash}, 0)`);
  bw.addColorStop(1, `rgba(${pal.wash}, 0.35)`);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = bw;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  made.push(c);
  return { canvas: c, w, h, ox: cx, oy: base - s * 0.35 };
}

// Cloudy: a soft pastel sky (pale blue, peach-lit clouds, lavender shadows, a hazy lavender band
// at the bottom), with cut-paper clouds in three sizes. Distant painterly clouds and the smaller
// paper clouds sit behind; big and extra-large paper clouds drift slowly in front of the UI and
// thin out over the card so the words stay readable. Wider screens get more clouds.
// Paper works here because the clouds move slowly.
// A veiled sun (2026-12-09): the same path as Sunny's, soft, drawn on the sky behind the paper (so the hills hide it until it
// rises) and behind the weather's clouds. Cloudy at full strength; Rainy and Stormy fainter, behind their heavier clouds,
// so every weather keeps the same sun and the same hours (designer: one standard when the weather changes).
// Returns a draw(b, dt) that gives back this frame's sun { x, y, k, warm }.
function veiledSunFor(kind, strength) {
  const path = sunPath(kind);
  // Cloudy's sun (2026-12-09): the same path as Sunny's, but soft and veiled: drawn behind the paper and behind the
  // drifting clouds, so the hills hide it until it rises and the clouds pass over it. A few faint wide beams.
  return (b, dt) => {
    const p = path(dt), u = Math.min(W, H), k = p.k * strength;
    if (k < 0.01) return p;
    const warm = p.warm > 0.5;
    const halo = b.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(W, H) * 0.55);
    halo.addColorStop(0, `rgba(255, ${warm ? 214 : 232}, ${warm ? 160 : 186}, ${0.8 * k})`); // warm against the pale sky
    halo.addColorStop(0.1, `rgba(255, ${warm ? 206 : 226}, ${warm ? 160 : 190}, ${0.45 * k})`);
    halo.addColorStop(1, 'rgba(255, 240, 225, 0)');
    b.fillStyle = halo;
    b.fillRect(0, 0, W, H);
    const core = b.createRadialGradient(p.x, p.y, 0, p.x, p.y, u * 0.07);
    core.addColorStop(0, `rgba(255, 250, 232, ${k})`);
    core.addColorStop(0.45, `rgba(255, 238, 200, ${0.75 * k})`);
    core.addColorStop(1, 'rgba(255, 252, 240, 0)');
    b.fillStyle = core;
    b.fillRect(p.x - u * 0.07, p.y - u * 0.07, u * 0.14, u * 0.14);
    // faint beams toward the middle of the screen, wide at the root
    const base = Math.atan2(H * 0.55 - p.y, W * 0.5 - p.x);
    for (const [da, half, a] of [[-0.35, 0.05, 0.1], [0, 0.08, 0.13], [0.3, 0.04, 0.09]]) {
      const ang = base + da, L = Math.hypot(W, H) * 0.9, r0 = u * 0.012;
      const g = b.createLinearGradient(p.x, p.y, p.x + Math.cos(ang) * L, p.y + Math.sin(ang) * L);
      g.addColorStop(0, `rgba(255, 250, 238, ${a * k})`);
      g.addColorStop(1, 'rgba(255, 250, 238, 0)');
      b.fillStyle = g;
      const qx = -Math.sin(ang) * r0, qy = Math.cos(ang) * r0;
      b.beginPath();
      b.moveTo(p.x - qx, p.y - qy);
      b.lineTo(p.x - qx + Math.cos(ang - half) * L, p.y - qy + Math.sin(ang - half) * L);
      b.lineTo(p.x + qx + Math.cos(ang + half) * L, p.y + qy + Math.sin(ang + half) * L);
      b.lineTo(p.x + qx, p.y + qy);
      b.closePath();
      b.fill();
    }
    return p;
  };
}

function clouds() {
  const veiledSun = veiledSunFor('cloudy', 1);
  let sp = null; // this frame's sun
  let far = [], paper = [], shadows = [];
  const SIZES = { small: [80, 130], big: [150, 240], huge: [260, 360] };
  const dpr = () => Math.min(window.devicePixelRatio || 1, isSmall() ? 1.5 : 2);
  const makePaper = (x, size, yRange) => {
    const s = rand(...SIZES[size]) * (isSmall() ? 0.75 : 1);
    const nb = size === 'small' ? 3 : size === 'big' ? 4 : 5;
    const nt = size === 'small' ? 2 : size === 'big' ? 3 : 4;
    const bottom = Array.from({ length: nb }, (_, i) => ({
      dx: (i - (nb - 1) / 2) * s * (0.96 / nb + 0.08), dy: rand(-4, 4), r: s * rand(0.18, 0.24),
    }));
    const top = Array.from({ length: nt }, (_, i) => ({
      dx: (i - (nt - 1) / 2) * s * (0.9 / nt + 0.06) + rand(-6, 6), dy: -s * rand(0.18, 0.28), r: s * rand(0.24, 0.32),
    }));
    const puffs = [...bottom, ...top];
    return {
      x, y: rand(yRange[0], yRange[1]) * H, s, size,
      sprite: paintedCloudSprite(s, dpr()),
      v: calm() ? 0 : rand(3, 7) * (size === 'small' ? 1 : size === 'big' ? 0.75 : 0.55),
      front: size !== 'small',
      yRange,
    };
  };
  const spread = (n, size, yRange) =>
    Array.from({ length: n }, (_, i) => makePaper((W * (i + 0.5)) / n + rand(-40, 40), size, yRange));
  const make = () => {
    // phones keep the original layout; wide screens get denser skies
    const wide = !isSmall();
    const k = wide ? Math.max(1, (W * H) / (1280 * 800)) : 1;
    far = Array.from({ length: Math.round((wide ? 14 : 8) * k) }, () => ({
      x: rand(-0.1, 1.1) * W, y: rand(0.05, 0.75) * H,
      r: Math.max(W, H) * rand(0.1, 0.2), v: calm() ? 0 : rand(1.5, 4),
    }));
    paper = wide
      ? [
          ...spread(Math.round(8 * k), 'small', [0.3, 0.75]),
          ...spread(Math.round(6 * k), 'big', [0.04, 0.55]),
          ...spread(Math.round(2 * k), 'huge', [0.02, 0.3]),
        ]
      : [
          ...spread(3, 'small', [0.3, 0.62]),
          ...spread(3, 'big', [0.04, 0.28]),
        ];
    // big soft shadows of clouds passing in front of the sun
    shadows = Array.from({ length: 3 }, (_, i) => ({
      x: rand(-0.3, 1.3) * W, y: rand(0.1, 0.9) * H,
      r: Math.max(W, H) * rand(0.45, 0.7),
      v: calm() ? 0 : rand(6, 12),
      a: rand(0.04, 0.07),
    }));
    // draw order: small (behind) → big → huge (nearest)
    const order = { small: 0, big: 1, huge: 2 };
    paper.sort((a, b) => order[a.size] - order[b.size]);
  };
  make();
  const drawPaper = (ctx, c, alpha) => {
    const sp = c.sprite;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sp.canvas, c.x - sp.ox, c.y - sp.oy, sp.w, sp.h);
    ctx.globalAlpha = 1;
  };
  return {
    resize: make,
    draw(dt, b, f) {
      // pastel sky with a hazy lavender band at the bottom
      const sky = b.createLinearGradient(0, 0, 0, H);
      // (designer, 2026-12-11) matched to the painted swatch (star_sky_cloudy): was #8fc6ee / #bcd8ef / #dcd6e8 / #e4dbe9
      sky.addColorStop(0, '#a3bbd4');
      sky.addColorStop(0.55, '#c2cede');
      sky.addColorStop(0.85, '#d4cfdc');
      sky.addColorStop(1, '#dad5e0');
      b.fillStyle = sky;
      b.fillRect(0, 0, W, H);
      paintSkyTexture(b, 'cloudy');
      // distant, soft painterly clouds: peach-lit, lavender shadow
      for (const c of far) {
        c.x += c.v * dt;
        if (c.x - c.r > W) c.x = -c.r;
        const g = b.createRadialGradient(c.x, c.y - c.r * 0.25, c.r * 0.1, c.x, c.y, c.r);
        g.addColorStop(0, 'rgba(255, 238, 228, 0.75)');
        g.addColorStop(0.6, 'rgba(226, 210, 228, 0.45)');
        g.addColorStop(1, 'rgba(226, 210, 228, 0)');
        b.fillStyle = g;
        b.beginPath();
        b.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        b.fill();
      }
      sp = veiledSun(b, dt); // over the far haze, behind the paper clouds (they drift across it)
      // paper clouds
      for (const c of paper) {
        c.x += c.v * dt;
        if (c.x - c.s * 0.9 > W) Object.assign(c, makePaper(-c.s * 0.9, c.size, c.yRange));
        if (c.front) drawPaper(f, c, Math.min(
          overCard(c.x, c.y, c.s * 1.1, 0.12),
          overSpots(c.x, c.y, c.s * 0.9, 0.1)) * wordsOff()); // never in front of a hanging cloud, nor of open words
        else drawPaper(b, c, 1);
      }
      // the sun glows a little through the paper clouds that drift over it
      if (sp && sp.k > 0.01) {
        const u = Math.min(W, H), g = b.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, u * 0.16);
        g.addColorStop(0, `rgba(255, 246, 222, ${0.45 * sp.k})`);
        g.addColorStop(1, 'rgba(255, 246, 222, 0)');
        b.fillStyle = g;
        b.fillRect(sp.x - u * 0.16, sp.y - u * 0.16, u * 0.32, u * 0.32);
      }
      // cloud shadows sweep slowly across everything, so the light dims and comes back
      for (const sh of shadows) {
        sh.x += sh.v * dt;
        if (sh.x - sh.r > W) { sh.x = -sh.r; sh.y = rand(0.1, 0.9) * H; }
        const g = f.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, sh.r);
        g.addColorStop(0, `rgba(70, 64, 100, ${sh.a})`);
        g.addColorStop(0.6, `rgba(70, 64, 100, ${sh.a * 0.6})`);
        g.addColorStop(1, 'rgba(70, 64, 100, 0)');
        f.fillStyle = g;
        f.fillRect(sh.x - sh.r, sh.y - sh.r, sh.r * 2, sh.r * 2);
      }
    },
  };
}

// Foggy — a rest day looking out at misty mountains at dusk: light, soft and calm, never heavy.
// Fog rolls in from the left, right and bottom together; the low fog stays thickest, so only the
// mountain tops show above it, which feels a little hopeful.
// Colors from the designer's reference: a warm peach-to-orange sky, slate-blue ridges, blue haze.
// A soft morning light far behind the fog; walls of fog roll in from the left and right
// over the UI and keep drifting. They thin out over the card so the words stay readable.
// soft, low-saturation dusk clouds that sit behind the mountains and calm the sky down
// Foggy's mountains before you're in the world (designer, 2026-12-11): the same brushstroke range as layer 4.
// FOG_RANGE_CREST: the highest peak's top as a share of the picture's height (row 20 of 328).
const FOG_RANGE = new Image();
FOG_RANGE.src = 'assets/props/hills_light.webp';
const FOG_RANGE_CREST = 20 / 328;
const CLOUD_DUSK = { top: '246, 236, 230', mid: '228, 214, 210', base: '204, 198, 208', wash: '186, 182, 196', alpha: 0.85 };
function fog() {
  const fogSun = sunPath('foggy');
  let banks = [], walls = [], ridges = [];
  const ground = groundRain('foggy'); // no rain on Foggy days: only a drop of dew now and then (js/groundrain.js)
  const glow = fireGlow(); // the campfire's warm light (js/fireglow.js)
  const duskHigh = cloudField({ count: () => (isSmall() ? 4 : 7), size: [200, 380], yRange: [0.08, 0.42], speed: [2, 5], pal: CLOUD_DUSK });
  const duskLow = cloudField({ count: () => (isSmall() ? 4 : 7), size: [180, 320], yRange: [0.48, 0.66], speed: [3, 6], pal: CLOUD_DUSK, stretch: 2.2 });
  let mist = calm() ? 1 : 0;
  let rise = calm() ? 1 : 0; // the low fog rising from below: 0 → 1
  let billows = [], floor = [];
  let t = 0;
  const make = () => {
    const n = isSmall() ? 9 : 13;
    banks = Array.from({ length: n }, (_, i) => ({
      x: rand(-W * 0.3, W * 1.1), y: rand(-H * 0.1, H * 1.05),
      r: Math.max(W, H) * rand(0.3, 0.55),
      v: calm() ? 0 : rand(5, 14) * (i % 2 ? 1 : -1),
      a: rand(0.1, 0.18),
      tone: Math.random() < 0.35 ? '168, 178, 198' : '236, 214, 198',
    }));
    // Mountains in the lower 30% of the screen. Ridgelines are traced from the designer's
    // reference photo (x and y as fractions of the photo), then squeezed into the bottom 30%.
    // Straight-ish slopes with softened corners, so the angles match the photo.
    const TRACE = [
      // far: a softer peak on the left, the tall flat-topped cone right of center
      [[0, .61], [.1, .575], [.22, .51], [.32, .565], [.42, .578], [.47, .575], [.61, .465], [.68, .463], [.8, .565], [.88, .552], [1, .545]],
      // middle hills: dipping in the center, a long ridge rising to the right
      [[0, .655], [.12, .675], [.3, .71], [.44, .695], [.53, .66], [.6, .668], [.7, .64], [.85, .603], [1, .585]],
      // nearer ridges: falling from the left to a valley, rising again on the right
      [[0, .7], [.13, .705], [.3, .735], [.45, .77], [.55, .79], [.67, .785], [.78, .772], [.9, .79], [1, .82]],
    ];
    // Each layer's base sits in the bottom 30%; its peaks are stretched upward (x1.9) so the
    // slopes keep the photo's angles instead of flattening out on a short, wide strip.
    const toScreen = (yr) => H * (0.7 + (yr - 0.46) * (0.3 / 0.54));
    const RELIEF = 1.9;
    const colors = ['#66728b', '#515f79', '#404d66']; // slate blues from the reference, hazier when farther
    ridges = TRACE.map((pts, i) => {
      const baseYr = Math.max(...pts.map((p) => p[1]));
      const baseY = toScreen(baseYr);
      // wide screens: the card sits in the middle, so ease the cone of the far layer to the right
      const shift = (x) => (i !== 0 || W <= H || x <= 0.42 ? x : x <= 0.68 ? 0.42 + (x - 0.42) * 1.46 : 0.8 + (x - 0.68) * 0.625);
      const P = pts.map(([x, y]) => [shift(x) * W, baseY - (baseYr - y) * (0.3 / 0.54) * H * RELIEF]);
      const rough = Array.from({ length: Math.ceil(W / 6) + 2 }, () => rand(-1.2, 1.2) * (1 - i * 0.2));
      return { color: colors[i], P, rough, top: Math.min(...P.map((p) => p[1])) };
    });
    // the soft, lumpy top edge of the low fog, drifting slowly
    billows = Array.from({ length: isSmall() ? 7 : 11 }, (_, i, ) => ({
      x: (W * (i + 0.5)) / (isSmall() ? 7 : 11) + rand(-30, 30),
      r: Math.min(W, H) * rand(0.18, 0.3),
      dy: rand(-0.02, 0.02) * H,
      v: calm() ? 0 : rand(-6, 6),
      a: rand(0.4, 0.6),
    }));
    // fog rising from the bottom edge, over the UI, at the same time as the side walls
    floor = Array.from({ length: isSmall() ? 5 : 8 }, (_, i) => {
      const r = Math.max(W, H) * rand(0.18, 0.3);
      const target = H - rand(0, 0.1) * H;
      return {
        x: (W * (i + 0.5)) / (isSmall() ? 5 : 8) + rand(-40, 40), r, target,
        y: calm() ? target : H + r * 1.2,
        a: W > H ? rand(0.32, 0.45) : rand(0.4, 0.55),
        sway: rand(0, 6.3), swaySpeed: rand(0.15, 0.3), swayAmp: rand(10, 24),
      };
    });
    const per = isSmall() ? 6 : 8;
    walls = [-1, 1].flatMap((side) =>
      Array.from({ length: per }, (_, i) => {
        const r = Math.max(W, H) * rand(0.22, 0.36);
        const reach = W > H ? [-0.16, 0.08] : [-0.08, 0.22]; // wide screens: keep the walls nearer the edges so the mountains show
        const target = side < 0 ? rand(reach[0], reach[1]) * W : W - rand(reach[0], reach[1]) * W;
        return {
          side, r, target,
          x: calm() ? target : side < 0 ? -r * 1.2 : W + r * 1.2, // start off-screen, roll in
          y: (H * (i + 0.5)) / per + rand(-30, 30),
          a: W > H ? rand(0.18, 0.28) : rand(0.3, 0.42),
          sway: rand(0, 6.3), swaySpeed: rand(0.15, 0.35), swayAmp: rand(10, 30),
        };
      })
    );
  };
  make();
  let inWorld = 0;
  return {
    resize() { make(); duskHigh.make(); duskLow.make(); },
    draw(dt, b, f) {
      t += dt;
      // once in the world, the fog in front thins to 60 % (designer, 2026-12-07: too thick there); choosing the
      // weather keeps the full "fog rolls in" moment. Eases over about a second as you arrive.
      inWorld += ((glassOn ? 0 : 1) - inWorld) * Math.min(1, dt * 1.5);
      const thin = 1 - 0.4 * inWorld;
      // pale peach-grey above, a soft warm peach toward the horizon (designer, 2026-12-10: the orange read as one hour,
      // a sunset; about half as saturated now, so it's warm fog rather than dusk; was #e6bfa0 / #e3a982 / #dfab87)
      const sky = b.createLinearGradient(0, 0, 0, H);
      // (designer, 2026-12-11) matched to the painted swatch (star_sky_foggy): was #d0c9c6 / #e0d2c8 / #e3cbb8 / #e0c1aa / #dcc0ac
      sky.addColorStop(0, '#d1c4bf');
      sky.addColorStop(0.3, '#ddcdc5');
      sky.addColorStop(0.55, '#dbc7ba');
      sky.addColorStop(0.7, '#d6beae');
      sky.addColorStop(1, '#d4bdaf');
      b.fillStyle = sky;
      b.fillRect(0, 0, W, H);
      paintSkyTexture(b, 'foggy');
      const blush = b.createRadialGradient(W * 0.5, H * 0.7, 0, W * 0.5, H * 0.7, W * 0.7);
      blush.addColorStop(0, 'rgba(244, 180, 130, 0.1)'); // halved with the orange (2026-12-10; was 0.2)
      blush.addColorStop(1, 'rgba(250, 170, 100, 0)');
      b.fillStyle = blush;
      b.fillRect(0, 0, W, H);
      // the light behind, kept clear of the card
      // a low, warm sun near the horizon; it moves with the hour in the world (2026-12-09, sunPath)
      const sp = fogSun(dt), lx = sp.x, ly = sp.y;
      const breathe = (calm() ? 1 : 0.85 + 0.15 * Math.sin(t * 0.35)) * sp.k;
      const halo = b.createRadialGradient(lx, ly, 0, lx, ly, Math.max(W, H) * 0.75);
      // a pale, diffuse sun in the fog, not a sunset (2026-12-10; was orange: 255,200,140 / 245,170,110)
      halo.addColorStop(0, `rgba(255, 240, 215, ${0.75 * breathe})`);
      halo.addColorStop(0.06, `rgba(255, 226, 190, ${0.45 * breathe})`);
      halo.addColorStop(0.3, `rgba(245, 210, 180, ${0.16 * breathe})`);
      halo.addColorStop(1, 'rgba(240, 205, 175, 0)');
      b.fillStyle = halo;
      b.fillRect(0, 0, W, H);
      // soft clouds behind the mountains: long low ones near the horizon, rounder ones above
      duskHigh.draw(b, dt);
      duskLow.draw(b, dt);
      // mountains, each followed by a soft band of fog so the far ones fade into it
      const fogBand = (r, i) => {
        const breathe = calm() ? 1 : 0.85 + 0.15 * Math.sin(t * 0.25 + i);
        const from = r.top - H * 0.02;
        const band = b.createLinearGradient(0, from, 0, H);
        band.addColorStop(0, 'rgba(150, 166, 192, 0)');
        band.addColorStop(0.35, `rgba(150, 166, 192, ${0.32 * breathe})`);
        band.addColorStop(1, `rgba(150, 166, 192, ${0.2 * breathe})`);
        b.fillStyle = band;
        b.fillRect(0, from, W, H - from);
      };
      // (designer, 2026-12-11) the mountains are the brushstroke range painted for the world (props/hills_light), not
      // drawn ridges: laid once, its highest peak where the far ridge's peak was and its foot below the screen; the fog
      // bands of the three ridges still drift over it, so the lower slopes still fade into the fog.
      const range = FOG_RANGE.complete && FOG_RANGE.naturalWidth;
      if (range) {
        const top = ridges[0].top, ratio = FOG_RANGE.naturalWidth / FOG_RANGE.naturalHeight;
        const rw = Math.max(W * 1.06, ((H - top) / (1 - FOG_RANGE_CREST)) * 1.02 * ratio), rh = rw / ratio; // wide enough to reach below the screen
        b.drawImage(FOG_RANGE, (W - rw) / 2, top - rh * FOG_RANGE_CREST, rw, rh);
      }
      ridges.forEach((r, i) => {
        if (range) return void fogBand(r, i);
        b.fillStyle = r.color;
        b.beginPath();
        b.moveTo(0, H);
        // straight slopes between traced points, like the photo, with a little natural roughness
        let k = 0;
        for (let x = 0; x <= W + 6; x += 6) {
          while (k < r.P.length - 2 && x > r.P[k + 1][0]) k++;
          const [x0, y0] = r.P[k], [x1, y1] = r.P[k + 1];
          const u = Math.min(1, Math.max(0, (x - x0) / (x1 - x0 || 1)));
          b.lineTo(x, y0 + (y1 - y0) * u + r.rough[Math.round(x / 6)]);
        }
        b.lineTo(W, H);
        b.closePath();
        b.fill();
        fogBand(r, i);
      });
      // thick banks drifting both ways so the light comes and goes
      for (const k of banks) {
        k.x += k.v * dt;
        if (k.v > 0 && k.x - k.r > W) k.x = -k.r;
        if (k.v < 0 && k.x + k.r < 0) k.x = W + k.r;
        const g = b.createRadialGradient(k.x, k.y, 0, k.x, k.y, k.r);
        g.addColorStop(0, `rgba(${k.tone}, ${k.a})`);
        g.addColorStop(0.6, `rgba(${k.tone}, ${k.a * 0.55})`);
        g.addColorStop(1, `rgba(${k.tone}, 0)`);
        b.fillStyle = g;
        b.fillRect(k.x - k.r, k.y - k.r, k.r * 2, k.r * 2);
      }
      // the low fog: rises from below (with the side walls) and settles thick over the lower
      // slopes, so only the mountain tops show above it — a little hopeful
      rise += (1 - rise) * Math.min(1, dt * 1.4);
      const far = ridges[0];
      const farBase = Math.max(...far.P.map((p) => p[1]));
      const lift = (1 - rise) * H * 0.45;              // starts below the screen, rises into place
      const y0 = far.top + (farBase - far.top) * 0.55 + lift; // fades in here: the upper peaks stay clear
      const y1 = farBase + H * 0.02 + lift;           // thick from here down
      if (y0 < H) {
        const low = b.createLinearGradient(0, y0, 0, H);
        const k = Math.min(0.99, (y1 - y0) / (H - y0 || 1));
        low.addColorStop(0, 'rgba(228, 220, 220, 0)');
        low.addColorStop(k, 'rgba(228, 220, 220, 0.86)');
        low.addColorStop(1, 'rgba(232, 224, 224, 0.96)'); // thickest at the very bottom
        b.fillStyle = low;
        b.fillRect(0, y0, W, H - y0);
        for (const bl of billows) {
          bl.x += bl.v * dt;
          if (bl.x < -bl.r) bl.x = W + bl.r;
          if (bl.x > W + bl.r) bl.x = -bl.r;
          const by = (y0 + y1) / 2 + bl.dy;
          const g = b.createRadialGradient(bl.x, by, 0, bl.x, by, bl.r);
          g.addColorStop(0, `rgba(230, 222, 222, ${bl.a})`);
          g.addColorStop(1, 'rgba(230, 222, 222, 0)');
          b.fillStyle = g;
          b.fillRect(bl.x - bl.r, by - bl.r, bl.r * 2, bl.r * 2);
        }
      }
      ground?.draw(f, dt, groundOpts()); // under the fog in front
      glow.draw(dt, groundOpts());
      // fog rising from the bottom edge over the UI
      for (const w of floor) {
        w.y += (w.target - w.y) * Math.min(1, dt * 1.4);
        const x = w.x + (calm() ? 0 : Math.sin(t * w.swaySpeed + w.sway) * w.swayAmp);
        const a = w.a * thin * overCard(x, w.y, w.r * 0.8, 0.12);
        const g = f.createRadialGradient(x, w.y, 0, x, w.y, w.r);
        g.addColorStop(0, `rgba(226, 218, 218, ${a})`);
        g.addColorStop(0.55, `rgba(226, 218, 218, ${a * 0.6})`);
        g.addColorStop(1, 'rgba(226, 218, 218, 0)');
        f.fillStyle = g;
        f.fillRect(x - w.r, w.y - w.r, w.r * 2, w.r * 2);
      }
      // walls of fog rolling in from both sides, over the UI
      for (const w of walls) {
        // rolls in fast (~2s) so the moment the fog arrives is felt, then settles
        w.x += (w.target - w.x) * Math.min(1, dt * 1.4);
        const sway = calm() ? 0 : Math.sin(t * w.swaySpeed + w.sway) * w.swayAmp;
        const x = w.x + sway * w.side * -1;
        const a = w.a * thin * overCard(x, w.y, w.r * 0.8, 0.12);
        const g = f.createRadialGradient(x, w.y, 0, x, w.y, w.r);
        g.addColorStop(0, `rgba(214, 208, 210, ${a})`);
        g.addColorStop(0.55, `rgba(214, 208, 210, ${a * 0.6})`);
        g.addColorStop(1, 'rgba(214, 208, 210, 0)');
        f.fillStyle = g;
        f.fillRect(x - w.r, w.y - w.r, w.r * 2, w.r * 2);
      }
      // and a light mist over everything
      mist = Math.min(1, mist + dt / 2.2);
      f.fillStyle = `rgba(236, 220, 206, ${0.05 * mist})`;
      f.fillRect(0, 0, W, H);
    },
  };
}

const effects = { rain, storm, sun, clouds, fog };

// A weather band inside the scene (layer 4): painted once into a canvas `w` × `h` (scene units) at
// `res` pixels per unit, then shown as a cutout between the hills behind and the tree.
//   rain / storm – a long, low bank of the weather's own clouds, lying over the hills
//   fog          – the foggy day's low fog: clear at the top, thick at the bottom, with a soft lumpy
//                  top edge; it sits low enough that the hilltops show above it
export function paintBand(kind, w, h, res = 0.75) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
  const g = c.getContext('2d');
  g.setTransform(res, 0, 0, res, 0, 0);
  if (kind === 'fog') {
    const top = h * 0.3; // the lumpy edge sits around here
    const low = g.createLinearGradient(0, top, 0, h);
    low.addColorStop(0, 'rgba(228, 220, 220, 0)');
    low.addColorStop(0.35, 'rgba(228, 220, 220, 0.78)');
    low.addColorStop(1, 'rgba(232, 224, 224, 0.94)');
    g.fillStyle = low;
    g.fillRect(0, top, w, h - top);
    const n = Math.round(w / 140);
    for (let i = 0; i < n; i++) {
      const x = (w * (i + 0.5)) / n + rand(-40, 40), r = rand(110, 190), y = top + h * 0.12 + rand(-20, 20);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(230, 222, 222, ${rand(0.45, 0.6)})`);
      gr.addColorStop(1, 'rgba(230, 222, 222, 0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  }
  const pal = kind === 'storm' ? CLOUD_STORM : CLOUD_RAIN;
  const n = Math.round(w / 230);
  const stretch = 1.8;
  for (let pass = 0; pass < 2; pass++) { // a back row a little higher, then the front row
    for (let i = 0; i < n; i++) {
      const s = rand(260, 380) * (pass ? 1 : 0.85);
      const sp = paintedCloudSprite(s, 1, pal);
      const x = (w * (i + (pass ? 0.5 : 0))) / n + rand(-50, 50);
      const base = h * (pass ? 0.6 : 0.44) + rand(-15, 15);
      const sx = stretch, sy = 1 / Math.sqrt(stretch);
      g.drawImage(sp.canvas, x - sp.ox * sx, base - sp.oy * sy, sp.w * sx, sp.h * sy);
    }
  }
  // soften the bottom (and top) edge so the band never ends in a straight line
  const m = g.createLinearGradient(0, 0, 0, h);
  m.addColorStop(0, 'rgba(0,0,0,0)');
  m.addColorStop(0.12, 'rgba(0,0,0,1)');
  m.addColorStop(0.7, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = m;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- loop ----------

// Cloud pictures are small canvases. The browser frees a canvas's memory only when it gets round to
// it, so switching weathers a few times piled them up on the graphics card (2026-12-05: the flash at
// layer 4 came after clicking another weather first). They're freed right away instead: when a cloud
// drifts off and is replaced, and all of a weather's clouds when the weather changes.
let made = [];
const release = (c) => { c.width = 0; c.height = 0; };

// While the camera pushes through the scene, the weather is drawn every other frame (it moves by time,
// so it keeps its speed): it leaves the graphics card room for the scene during the move.
let lightMode = false;
export function setLight(on) { lightMode = on; }
// for js/groundrain.js: nothing lands on the ground while the camera pushes
const groundOpts = () => ({ light: lightMode, overCard, small: isSmall(), calm: calm() });

// Drops on the glass (Rainy, Stormy) belong to looking out of a window: while choosing the weather and
// during the push in. Once the camera has arrived you're in the world, so they stop and the ones left
// fade out (2026-12-06, designer). stage.js turns them off on arrival and back on when the scene goes.
let glassOn = true, glassFade = 1;
const GLASS_OUT = 1.2; // s for the drops still on the glass to fade away
export function setGlass(on) { glassOn = on; }
// The clouds in front of the scene (Rainy, Stormy) stay on through the push.
// Test switch t=nonear (in the address, like stage.js's): no clouds in front at all.
const NO_NEAR = (new URLSearchParams(location.hash.slice(1)).get('t') || '').split(',').includes('nonear');
const nearFade = NO_NEAR ? 0 : 1;

let frameNo = 0;
function frame(t) {
  if (lightMode && frameNo % 2) { frameNo++; raf = requestAnimationFrame(frame); return; }
  const dt = Math.min((t - last) / 1000, 0.1);
  last = t;
  // (2026-12-05 late: fading them out during the push was tried and dropped — the designer saw the clouds
  // vanish after picking a weather and come back at the end, and the flicker stayed even with t=nonear)
  // where the card is: measured every 10th frame, not every frame (measuring forces a layout mid-frame)
  if (!(frameNo++ % 10)) {
    // the words: the frameless story since 2026-12-06 (js/choice.js); the check-in's .card otherwise. (Until 2026-12-10
    // this looked for .card only, so nothing thinned over the story's words.)
    cardBox = (document.querySelector('.story') ?? document.querySelector('.card'))?.getBoundingClientRect() ?? null;
    spotBoxes = [...document.querySelectorAll('.hotspot[data-obj^="cloud"]')].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect());
  }
  spotK += ((spotBoxes.length ? 1 : 0) - spotK) * Math.min(1, dt * 1.5);
  wordsK += ((document.body.classList.contains('story-open') ? 1 : 0) - wordsK) * Math.min(1, dt * 5);
  back.ctx.clearRect(0, 0, W, H);
  front.ctx.clearRect(0, 0, W, H);
  drawFading(dt); // the weather going away, under the new one (setEffect)
  current?.draw(dt, back.ctx, front.ctx);
  raf = requestAnimationFrame(frame);
}

function start() {
  if (raf || (!current && !fading)) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

function stop() {
  cancelAnimationFrame(raf);
  raf = 0;
}

// Switch weather with a real cross-fade (2026-12-07). The old way faded both canvases out, swapped and faded
// in, so for about half a second the plain sky colour behind them showed: a flat blue flash between two
// weathers. A still picture of the old weather was tried next and dropped the same evening (designer: the
// frozen rain read as the page stuttering). Now both weathers keep moving: the old one goes on drawing into a
// second pair of canvases just behind the main ones (`fading`) while the new one fades in over it, so the two
// melt into each other. Both draw only for the length of the fade (the weather changes while choosing it,
// when the world is hidden, so nothing at layer 4 — fire light, rain on the ground — is in play).
const under = (src) => {
  const c = document.createElement('canvas');
  c.className = src.c.className + ' fx-under';
  c.removeAttribute('id');
  c.setAttribute('aria-hidden', 'true');
  c.style.display = 'none';
  src.c.before(c);
  return { c, ctx: c.getContext('2d') };
};
const backU = under(back), frontU = under(front);
const FADE = 0.8; // s
let fading = null; // { fx, made } — the weather going away, drawn under the new one
function sizeUnder(fx) {
  const dpr = Math.min(window.devicePixelRatio || 1, isSmall() ? 1.5 : 2);
  for (const L of [backU, frontU]) {
    const r = L === backU && fx?.lightBack ? 1 : dpr;
    L.c.width = Math.round(W * r); L.c.height = Math.round(H * r);
    L.ctx.setTransform(r, 0, 0, r, 0, 0);
    L.c.style.opacity = '';
    L.c.style.display = '';
  }
}
function endFade() {
  if (!fading) return;
  fading.made.forEach(release); // its clouds
  fading = null;
  for (const L of [backU, frontU]) { L.c.style.display = 'none'; L.c.width = L.c.height = 0; }
}
function drawFading(dt) {
  if (!fading) return;
  backU.ctx.clearRect(0, 0, W, H);
  frontU.ctx.clearRect(0, 0, W, H);
  fading.fx.draw(dt, backU.ctx, frontU.ctx);
}

export function setEffect(name, opts = {}) {
  const gsap = window.gsap;
  const next = effects[name];
  const quick = calm() || !current;
  // switching again mid-fade: whichever of the two shows more stays as the one going away
  const shown = +getComputedStyle(back.c).opacity;
  gsap.killTweensOf([back.c, front.c, backU.c, frontU.c]);
  if (!quick && (!fading || shown >= 0.5)) {
    endFade();
    fading = { fx: current, made };
    sizeUnder(current);
    frontU.c.style.mixBlendMode = front.c.style.mixBlendMode; // its blend (sun: screen) goes with it
  } else if (!quick) {
    made.forEach(release); // the barely-shown one just goes; the older one keeps fading out underneath
  } else {
    endFade();
    made.forEach(release);
  }
  made = [];
  front.c.style.mixBlendMode = opts.blend ?? 'normal';
  current = next ? next(opts) : null;
  resize(); // the new effect may use a different back-canvas resolution
  back.ctx.clearRect(0, 0, W, H);
  front.ctx.clearRect(0, 0, W, H);
  if (current || fading) start();
  else stop();
  if (calm()) { gsap.set([back.c, front.c], { opacity: 1 }); return; }
  if (!fading) { gsap.fromTo([back.c, front.c], { opacity: 0 }, { opacity: 1, duration: FADE * 0.75 }); return; }
  // the new weather fades in over the old one, which keeps moving underneath until it's covered
  gsap.fromTo([back.c, front.c], { opacity: 0 }, { opacity: 1, duration: FADE, ease: 'sine.inOut', onComplete: endFade });
  // the old near layer (drops, flares) fades out as the new one comes in: they're light, not a full sky
  gsap.to(frontU.c, { opacity: 0, duration: FADE, ease: 'sine.inOut' });
  // no new weather (back to before choosing): the old sky fades away to the dawn behind
  if (!current) gsap.to(backU.c, { opacity: 0, duration: FADE, ease: 'sine.inOut' });
}

addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
resize();
