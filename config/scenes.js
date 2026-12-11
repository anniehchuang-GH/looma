// The layers of the world, from the outside in (see "世界結構" in the decision log).
// This weekend: the first four layers. Inside the hollow (layer 5) comes later.
//
// PLACEHOLDER ART (2026-12-05): each of the four layers is one image cut from the designer's
// 2×2 reference sheet, with the flat cream sky made transparent (assets/placeholder/). So the
// weather's sky shows behind the paper world, and rain / fog / light sit in front of it.
// Low resolution (≈ 690 × 373 px): placeholders only, until the real layered art arrives.
//
// Coordinates are in "world units": each scene is a 2400 × 1000 box, anchored to the bottom of the
// screen and filling its height. Each image is 1000 units tall and centered (≈ 1853 units wide).
//   PHONES see only the middle ≈ 464 units (x ≈ 968–1432); desktops see ≈ 1600–1780 units across.
//
//   order – outside → in. Zooming in moves one step right in this list, zooming out one step left.
//
// Each scene's `push` says how the camera goes in to the next layer:
//   focus – the point the camera pushes toward (y counts up from the bottom)
//   layer – the cutout the camera pushes toward
//   scale – if set: a continuous zoom. The camera pushes until that cutout is exactly `scale`
//           times bigger, which lines up with the next scene, then swaps with no cut.
//           Measured from the placeholder images by template matching (2026-12-05):
//           meadow → tree 2.19×, tree → outside 1.69×. Focus points are the zoom's fixed point.
//   morph – instead of scale/cover: { rotate, scale, pivot } moves the cutout (turn + grow around
//            `pivot`) until it lines up with the next scene, then the next scene fades in over it.
//            Used when the next layout is the same thing seen from another angle (planet → meadow).
//   cover – if no scale: a paper-theatre cut. The camera pushes into the cutout until its color
//           fills the screen, swaps, and the next scene settles in. `cover` is that color.
// Going out plays the same move backwards. The innermost scene has no push.
//
// Each layer (cutout):
//   id     – name (step 4 finds the campfire and creature by id)
//   depth  – 0 = farthest, 1 = closest to you; closer layers move more (parallax)
//   x, y   – x is the center, y is the bottom edge (0 = bottom of the screen; can be negative)
//   w, h   – size
//   image  – a picture from assets/placeholder/ (no cut edge or shadow added: they're in the art)
//   color  – fill (any CSS background: a color or a gradient), for shape / art layers
//   shape  – rect | round | mound | plateau | blob | arch
//   art    – instead of a shape: an SVG silhouette from assets/art/ (filled with `color`)
//   rotate – optional tilt in degrees
//   image  – a picture instead of a shape: 'name' = assets/placeholder/name.webp, 'props/name' = assets/props/name.webp
//   flip   – optional: mirror the picture left ↔ right
//   enter  – optional entrance when the scene arrives during a step-in: 'rise' (pushed up from below,
//            like a stage piece), 'drop' (lowered on a string from above, then swings a little)
//            or 'fade' (fades in, e.g. the mist)
//   delay  – seconds before that piece enters (to stagger them)
//   sway   – optional: moves in the wind, pivoting at its bottom; how much follows the weather (`wind` in config/weathers.js)
//
// The creature and campfire blobs were stand-ins (both removed 2026-12-05, kept commented out);
// they sit on the same plane as the picture so they move with it.

// COVERED — every layer keeps only what can be seen (designer, 2026-12-06: more things are coming, save
// wherever we can). `covered` lists cutouts that can't be seen once the camera has stopped at that layer:
// fully behind nearer cutouts, or off the screen. They're hidden a moment after the camera stops, one per
// frame (never many layer changes at once), and shown again before the camera moves away.
// How the list was made: with the camera stopped at the layer, each cutout was hidden in turn on a desktop,
// a wide and a phone screen, for three different days of grass; a cutout goes on the list only if the
// picture never changed. The daily grass isn't listed (whether a clump shows depends on the day).
// Adding something to a scene: re-check its layer the same way (Claude can run this check).
// Test switch t=nocovered: never hide them.

export const WORLD = { w: 2400, h: 1000 };
const BAND_GAP = 'linear-gradient(to right, #000 0%, #000 31%, rgba(0,0,0,0.08) 39%, rgba(0,0,0,0.08) 47%, #000 57%, #000 100%)';

// Hanging clouds (designer's new cutouts, assets/objects/clouds/, 2026-12-06): the string is part of the picture,
// so it always swings with the cloud. cloud(id, picture, x, bottom of the cloud, width, entrance delay)
const CLOUD = { cloud_long: 0.506, cloud_large: 0.4966, cloud_medium: 0.322, cloud_small: 0.1928 }; // width ÷ height
const cloud = (id, name, x, y, w, delay) =>
  ({ id, depth: 0.75, x, y, w, h: Math.round(w / CLOUD[name]), image: `objects/clouds/${name}`, enter: 'drop', delay, ownString: true });



export const order = ['planet', 'meadow', 'tree', 'outside'];

// Portrait screen (phones, a tablet held upright), read once when the page loads (like the twigs' spread).
const PORTRAIT = typeof innerWidth !== 'undefined' && innerHeight > innerWidth;
const SHELTER_Y_TALL = 680; // Rainy / Stormy's lowered branch on phones (see shelter_branch below)

// one placeholder picture filling the scene: 1000 units tall, centered, at the middle depth.
// Pictures are 5504 × 3072 originals (designer, 2026-12-05), saved as 2752 × 1536 WebP → 1792 units wide.
const picture = (name, width) => ({ id: 'art', depth: 0.5, x: 1200, y: 0, w: width, h: 1000, image: name });

// Grass clumps (designer's cutouts, assets/props/grass/, 2026-12-05). Only in front and on the meadow
// picture's own hill, never on the hills behind. Each one stands just behind the ground it grows from
// (listed before it, on the same plane), so its flat bottom is hidden and only the blades show.
//   grass(id, name, x, y, h, more) – one fixed clump: y is its bottom, h its height; the width follows the picture
//   (the clumps in front and on the hills use `patch` below instead: they change a little every day)
//   sway: true – moves in the wind (only some do; how much depends on the weather: `wind` in config/weathers.js)
const GRASS = { // width ÷ height of each picture
  small_1: 0.974, small_2: 0.971, small_3: 0.882, small_4: 0.879, small_5: 0.968, small_6: 0.878, // (2026-12-10) brushstroke versions from 11_grass_tufts
  mid_1: 0.991, mid_2: 0.99, mid_3: 0.902, mid_4: 0.902, mid_5: 0.995, mid_6: 0.901,
  tall_light: 0.897, tall_grey: 0.897, tall_dark: 0.903, // (2026-12-10) brushstroke versions, wider canvases
  tuft_light: 0.979, tuft_grey: 0.978, tuft_dark: 0.973,
  wide_light: 1.512, wide_grey: 1.468, wide_dark: 1.513,
};
const grass = (id, name, x, y, h, more = {}) =>
  ({ id, depth: 0.5, x, y, w: Math.round(h * GRASS[name]), h, image: `props/grass/${name}`, ...more });

// GRASS THAT CHANGES A LITTLE EVERY DAY (designer, 2026-12-05: coming back each day, the view shouldn't be
// exactly the same). Each `patch` is a stretch of one ground's top edge where a clump may grow. Every day
// it picks, for each patch: whether a clump grows there, where along the stretch, which picture, how tall,
// mirrored or not, and whether it sways. The same all day (it's seeded by the date), different tomorrow.
// The clump's bottom always sits just under that ground's top edge, so only the blades show.
// To try other days: add seed=<anything> to the address, e.g. index.html#step=offer&weather=sunny&seed=3
//   patch(id, ground, [from, to], [shortest, tallest], pool, more)
//     ground – whose top edge it grows behind: a key of CREST below
//     pool   – the pictures it may pick from
//     more   – chance (that it grows at all, default 0.85), sway (chance it sways, default 0.5), plus
//              any cutout setting (depth, enter, delay …)
// CREST: each ground's top edge (y) every 25 units from x = 200, measured from the pictures
// (the meadow picture's: the lowest point nearby, so its own grass tufts don't count as ground).
const CREST = {
  picture: [0, 0, 0, 0, 118, 118, 133, 145, 165, 176, 176, 180, 186, 210, 227, 244, 256, 265, 271, 273, 270, 270, 270, 277, 299, 298, 298, 306, 310, 315, 497, 520, 532, 532, 538, 600, 608, 665, 680, 687, 693, 674, 672, 663, 650, 643, 629, 604, 547, 535, 323, 318, 312, 310, 310, 307, 307, 278, 270, 264, 264, 266, 266, 258, 250, 235, 210, 185, 178, 178, 178, 160, 149, 136, 122, 109, 109, 0, 0, 0, 0, 0, 0, 0, 0],
  hill_arc: [51, 59, 65, 71, 78, 83, 89, 95, 100, 106, 112, 117, 121, 127, 132, 136, 140, 146, 149, 153, 157, 161, 164, 166, 170, 174, 176, 178, 181, 181, 185, 185, 187, 189, 189, 191, 193, 193, 193, 193, 193, 193, 193, 193, 191, 189, 189, 187, 185, 185, 181, 180, 178, 174, 172, 170, 166, 163, 159, 155, 151, 148, 144, 140, 136, 131, 126, 121, 116, 112, 106, 101, 97, 91, 85, 78, 72, 67, 61, 55, 48, 42, 35, 29, 21],
  ground_wave: [-11, -14, -17, -21, -23, -26, -28, -30, -32, -34, -36, -36, -38, -38, -38, -38, -38, -36, -36, -36, -34, -32, -30, -28, -26, -23, -21, -18, -15, -11, -7, -3, 1, 5, 9, 12, 16, 20, 24, 28, 34, 38, 42, 46, 49, 51, 55, 59, 63, 65, 67, 71, 73, 75, 75, 77, 77, 77, 77, 75, 75, 73, 71, 69, 67, 63, 61, 57, 55, 51, 48, 44, 40, 36, 32, 28, 22, 18, 14, 10, 5, 3, -1, -5, -9],
  floor_back: [216, 222, 230, 237, 244, 250, 258, 264, 270, 276, 282, 288, 294, 300, 304, 310, 314, 320, 324, 328, 332, 336, 341, 344, 348, 352, 354, 358, 360, 362, 366, 368, 370, 370, 372, 374, 374, 376, 378, 378, 378, 378, 378, 378, 378, 376, 376, 374, 374, 372, 370, 368, 366, 364, 362, 358, 356, 352, 348, 346, 342, 338, 334, 330, 325, 320, 316, 311, 306, 302, 296, 290, 286, 280, 274, 268, 262, 256, 249, 242, 236, 230, 223, 216, 208],
  floor_front: [165, 171, 179, 185, 192, 198, 205, 211, 217, 223, 229, 235, 240, 246, 250, 256, 260, 264, 271, 275, 279, 283, 287, 289, 294, 298, 300, 304, 306, 308, 310, 312, 314, 317, 319, 319, 321, 321, 323, 323, 323, 323, 323, 323, 323, 323, 321, 319, 319, 317, 314, 314, 310, 308, 306, 304, 300, 298, 294, 292, 287, 283, 279, 275, 271, 267, 262, 257, 252, 247, 242, 237, 231, 227, 221, 215, 208, 202, 196, 190, 183, 177, 171, 165, 157],
};
const crestAt = (ground, x) => {
  const t = CREST[ground], i = (x - 200) / 25, a = Math.floor(i);
  return t[a] + (t[a + 1] - t[a]) * (i - a);
};
const DAY = (() => {
  const asked = typeof location !== 'undefined' && new URLSearchParams(location.hash.slice(1)).get('seed');
  const d = new Date();
  return asked || `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; // the device's local date
})();
// a small seeded random generator (mulberry32), one per patch, so adding a patch doesn't change the others
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SMALL = ['small_1', 'small_2', 'small_3', 'small_4', 'small_5', 'small_6'];
const MID = ['mid_1', 'mid_2', 'mid_3', 'mid_4', 'mid_5', 'mid_6'];
const DARK_SMALL = ['small_3', 'small_4', 'small_5', 'small_6']; // layer 4 (rain, storm, fog): no bright greens
const DARK_MID = ['mid_3', 'mid_4', 'mid_5', 'mid_6'];
function patch(id, ground, [x0, x1], [h0, h1], pool, more = {}) {
  const r = seeded(`${DAY}/${id}`);
  const { chance = 0.85, sway = 0.5, ...rest } = more;
  const grows = r() < chance;
  const x = Math.round(x0 + r() * (x1 - x0));
  const h = Math.round(h0 + r() * (h1 - h0));
  const name = pool[Math.floor(r() * pool.length)];
  const flip = r() < 0.5;
  const sways = r() < sway;
  if (!grows) return [];
  return [grass(id, name, x, Math.round(crestAt(ground, x) - 0.22 * h), h, { flip, sway: sways, ...rest })];
}
// The same daily choice for a clump on open ground (no crest to hide behind): its bottom at `y`, usually below the
// screen's bottom edge, so only the blades show. Used for layer 4's front corners (2026-12-08).
function tuft(id, [x0, x1], y, [h0, h1], pool, more = {}) {
  const r = seeded(`${DAY}/${id}`);
  const { chance = 0.9, sway = 0.85, ...rest } = more;
  const grows = r() < chance;
  const x = Math.round(x0 + r() * (x1 - x0));
  const h = Math.round(h0 + r() * (h1 - h0));
  const name = pool[Math.floor(r() * pool.length)];
  const flip = r() < 0.5;
  const sways = r() < sway;
  if (!grows) return [];
  return [grass(id, name, x, y, h, { flip, sway: sways, ...rest })];
}


// ---------- FLOWERS (2026-12-06) ----------
// Sunny and Cloudy have flowers (designer). The flower pictures are the designer's cutouts (assets/objects/flowers/).
const FLOWER = { // width ÷ height of each picture
  daisy: 0.675, clover: 0.465, bellflower: 0.954, buttercup: 0.628, forgetmenot: 0.703, yarrow: 0.534,
  sage_sprig: 0.521, grass_stalk: 0.549, // (2026-12-10) brushstroke versions: same height, stem base centred, wider
};
const FLOWER_WEATHER = 'sunny cloudy';
const TAP_KIND = {}; // today's tappable flowers: flower1–3 → { name, flip } (filled in by cluster())
// one flower cutout: y = where its stem meets the ground (the bottom 8% is tucked behind that ground)
// (designer, 2026-12-10) the brushstroke flowers have bigger heads: every flower is drawn at 80% of the height asked for
const FLOWER_SCALE = 0.8;
const flower = (id, name, x, ground, h0, more = {}) => {
  const h = Math.round(h0 * FLOWER_SCALE);
  return { id, prop: true, depth: 0.5, x, y: Math.round(ground - 0.08 * h), w: Math.round(h * FLOWER[name]), h,
    image: `objects/flowers/${name}`, sway: true, weather: FLOWER_WEATHER, ...more };
};
// BUSH CLUSTERS ON THE MEADOW (designer, 2026-12-06 night; replaces the single flowers scattered on the front slope).
// A lone flower on a bare slope looked sparse, so flowers grow in front of a bush, with a little swaying grass:
//   one cluster = 1 bush (doesn't move) + 1–3 flowers (sway) + 0–2 grass clumps (sway),
//   tucked behind one slope's top edge, back to front: bush → grass and flowers → the slope itself.
// Only on the two slopes in front (hill_arc, ground_wave); none on the picture's own hill (it would cover the
// mailbox / hollow / basket). The nearer slope gets bigger pieces. Somewhere new every day (seeded like the grass),
// kept near the middle: on desktop the clusters stay inside the middle of the screen; the two "phone" clusters
// always sit where a phone can see them (x ≈ 968–1432) and carry the three flowers you can tap (flower1–3,
// config/objects.js), split 1 + 2 or 2 + 1. A desktop-only cluster may grow further out on each slope.
// Sunny only: on a Cloudy day the camera goes on to the big tree, where these would loom huge in front.
// Bush pictures: the designer's watercolor cutouts (assets/objects/ground/), ~300–380 px wide for now —
// a first try; 4× versions come once the layout is settled.
const BUSH = { // width ÷ height
  bush_olive_wide: 2.842, bush_bluegreen: 2.75, bush_moss: 2.809, bush_olive_round: 2.0,
};
// (the watercolor grass clumps, grass_clump_wide / grass_clump_blue, read as grass rather than a bush: left out)
const TAP_FLOWERS = ['daisy', 'buttercup', 'clover', 'bellflower', 'forgetmenot', 'yarrow'];
const MEADOW_ON = { enter: 'rise', weather: 'sunny', prop: true };
// per slope: plane, entrance delay, bush width, flower height, grass height
const SLOPE = {
  hill_arc:    { depth: 0.58, delay: 0.3,  bushW: [280, 330], flowerH: [115, 140], grassH: [70, 100] },
  ground_wave: { depth: 0.66, delay: 0.45, bushW: [330, 390], flowerH: [170, 205], grassH: [90, 125] },
};
const pick = (r, list) => list[Math.floor(r() * list.length)];
const span = (r, [a, b]) => a + r() * (b - a);
function cluster(id, slope, cx, nFlowers, taps, r) {
  const S = SLOPE[slope], on = { ...MEADOW_ON, depth: S.depth, delay: S.delay };
  const bushName = pick(r, Object.keys(BUSH)), bw = Math.round(span(r, S.bushW)), bh = Math.round(bw / BUSH[bushName]);
  // the slopes tilt (the middle one drops to the right, the front one to the left), so the bush sits on the lowest
  // point of the edge across its whole width: otherwise its bottom showed on the low side (designer, 2026-12-06).
  // A bit lower is fine; its bottom must never show.
  let low = Infinity;
  for (let k = 0; k <= 8; k++) low = Math.min(low, crestAt(slope, cx - bw / 2 + (k * bw) / 8));
  const out = [{ id: `${id}_bush`, ...on, x: cx, y: Math.round(low - 0.15 * bh), w: bw, h: bh,
    image: `objects/ground/${bushName}`, flip: r() < 0.5 }];
  // grass first (behind the flowers), toward the bush's ends
  const nGrass = Math.floor(r() * 3);
  for (let i = 0; i < nGrass; i++) {
    const x = Math.round(cx + (i ? 1 : -1) * bw * span(r, [0.22, 0.42])), h = Math.round(span(r, S.grassH));
    out.push(grass(`${id}_g${i}`, pick(r, SMALL), x, Math.round(crestAt(slope, x) - 0.22 * h), h, { ...on, sway: true, flip: r() < 0.5 }));
  }
  // flowers spread across the bush's middle, never touching (tap targets)
  const pool = [...TAP_FLOWERS];
  for (let i = 0; i < nFlowers; i++) {
    const t = nFlowers === 1 ? 0 : i / (nFlowers - 1) - 0.5;            // -0.5 … 0.5
    const x = Math.round(cx + t * bw * 0.45 + span(r, [-10, 10])), h = Math.round(span(r, S.flowerH));
    const name = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const tap = taps[i];
    const flip = r() < 0.5;
    if (tap) TAP_KIND[tap] = { name, flip }; // the basket shows this same flower once it's picked (2026-12-07)
    out.push(flower(tap ?? `${id}_f${i}`, name, x, crestAt(slope, x), h, { ...on, flip, ...(tap ? { tap } : {}) }));
  }
  return out;
}
const meadowClusters = () => {
  const r = seeded(`${DAY}/bush_clusters`);
  const front = r() < 0.5 ? 1 : 2;                                     // how many tappable flowers go on the front slope
  const backTaps = ['flower1', 'flower2', 'flower3'].slice(0, 3 - front), frontTaps = ['flower1', 'flower2', 'flower3'].slice(3 - front);
  // the phone clusters: one per slope, kept apart sideways so they don't stack on the phone
  // Middle slope: to the left or right of the hollow (x ≈ 1150–1290 on the meadow), never in front of it: its
  // flowers would cover the pillow and the basket, which you can tap too.
  // (all centres within 1070–1320, so even the outer flowers stay inside a phone's view)
  const backX = Math.round(r() < 0.5 ? span(r, [1070, 1100]) : span(r, [1290, 1320]));
  // landscape screens: the front slope runs right behind the bottom line of text ("Tap something that sparkles"),
  // so there the front cluster stands to the text's left or right instead (still inside the middle of the screen)
  const frontX = PORTRAIT
    ? Math.round(span(r, backX < 1200 ? [1200, 1300] : [1100, 1200]))
    : Math.round(backX < 1200 ? span(r, [1470, 1560]) : span(r, [840, 930]));
  // (2026-12-09) no buttons here any more: Sunny's day is on layer 4 (frontClusters4); on the meadow they're seen on the way in
  const back = [cluster('bush_a', 'hill_arc', backX, backTaps.length + (r() < 0.4 ? 1 : 0), [], r)];
  const fwd = [cluster('bush_w', 'ground_wave', frontX, frontTaps.length + (r() < 0.4 ? 1 : 0), [], r)];
  // a desktop-only cluster on the middle slope (inside the middle of a 16:10 screen)
  const side = frontX > 1200 ? -1 : 1;                                // on the side away from the front cluster
  if (r() < 0.75) back.push(cluster('bush_a2', 'hill_arc', Math.round(1200 + side * span(r, [330, 470])), 1 + Math.floor(r() * 2), [], r));
  // (no second cluster on the front slope: a phone can't see it, and on landscape the bottom of the screen got busy)
  return { back: back.flat(), front: fwd.flat(), frontX };
};

// LAYER 4'S FRONT EDGE (designer's layout, 2026-12-09; world-guide §4): the whole day happens outside the hollow now, so
// layer 4 gets the old Cloudy scene's watercolor bushes along the front edge, in every weather. On a sunny day the
// three flowers you can tap grow in front of them (and a few that only sway), with small single grasses behind the
// bushes (Sunny only). One cluster on each side of the open ground in front of the hollow, clear of the fire's spot
// (mushrooms on Cloudy), the stump and the line of words at the bottom. Somewhere a little different every day
// (seeded like the grass). On the picture's plane, fading in with the picture.
//   Coordinates: layer 4's own. Desktop (16:10) sees x ≈ 400–2000 with the screen's bottom at y ≈ 0; 4:3 sees
//   x ≈ 533–1867. Phones see x ≈ 984–1762 and much more ground below (to y ≈ -300).
//   The bushes' bottoms never show (designer, 2026-12-09): each one's bottom sits below the screen's bottom edge, and
//   Sunny's flowers grow up from below it too, tall, so their heads are in the band you tap in, above the words.
//   The screen's bottom in layer 4's units (measured): phones -260 (any portrait shape), wide screens 5, 4:3 about -77.
//   Phones too: the same two bushes near the middle in every weather (designer, 2026-12-10; they used to move to the two
//   bottom corners on the days without flowers). On Sunny the flowers and more small grass grow at them.
const BOTTOM4 = PORTRAIT ? -260 : typeof innerWidth === 'undefined' ? 5 : Math.round(5 - Math.max(0, 1.6 - innerWidth / innerHeight) * 300);
const FRONT4 = PORTRAIT
  ? { a: [1120, 1140], b: [1610, 1635], bushW: [570, 630], flowerH: [260, 290], grassH: [190, 230], // flowers 350–390 → 260–290 (designer, 2026-12-09: too big on phones)
      // bushW 380–420 → 570–630 (designer, 2026-12-10): the brushstroke bushes are rounder, so on phones they read too small
    }
  : { a: [760, 830], b: [1660, 1720], bushW: [440, 520], flowerH: [300, 340], grassH: [180, 220] };
// (designer, 2026-12-10) the bushes stand with their bottoms below the screen's real bottom edge. Measured: a portrait
// screen's bottom on the bushes' plane sits at about -347 at h/w 1.70 and lower the taller the screen (-463 at h/w 2.16),
// not at BOTTOM4, so the bigger brushstroke bushes showed their flat bottoms. Flowers keep BOTTOM4 (their heads are tuned
// to the band you tap in).
const BUSH_BOTTOM4 = PORTRAIT && typeof innerWidth !== 'undefined'
  ? Math.min(BOTTOM4, Math.round(-347 - 252 * Math.max(0, innerHeight / innerWidth - 1.70)) - 10)
  : BOTTOM4;
// z: in front of all the grass on layer 4, the front-corner clumps too (z 100; designer, 2026-12-09: every grass behind the bushes)
const ON4 = { depth: 0.5, withPicture: true, prop: true, z: 101 };
function cluster4(id, cx, bushName, nFlowers, taps, r, bushOn = {}) {
  const S = FRONT4;
  const bw = Math.round(span(r, S.bushW)), bh = Math.round(bw / BUSH[bushName]);
  const groundY = BUSH_BOTTOM4 - 30; // below the screen's bottom edge
  const out = [];
  // Sunny's single grasses, behind the bush (they show above its top): 3–4, on both sides (designer, 2026-12-10: more; was 1–2)
  const nGrass = 3 + Math.floor(r() * 2);
  for (let i = 0; i < nGrass; i++) {
    const x = Math.round(cx + (i % 2 ? 1 : -1) * bw * span(r, i < 2 ? [0.26, 0.44] : [0.06, 0.2])), h = Math.round(span(r, S.grassH));
    // (designer, 2026-12-10) rooted at the bush's own bottom, below the screen's edge, and taller by the same amount: the
    // brushstroke bushes are narrower in their pictures, so a grass rooted a quarter up the bush showed its foot beside it
    out.push(grass(`${id}_g${i}`, pick(r, SMALL), x, groundY, Math.round(h + bh * 0.25), { ...ON4, z: 100, sway: true, flip: r() < 0.5, weather: 'sunny' })); // z 100: behind every bush, not only its own
  }
  out.push({ id: `${id}_bush`, ...ON4, x: cx, y: groundY, w: bw, h: bh,
    image: `objects/ground/${bushName}`, flip: r() < 0.5, ...bushOn });
  // flowers in front of the bush, spread across its middle, never touching (tap targets)
  const pool = [...TAP_FLOWERS];
  for (let i = 0; i < nFlowers; i++) {
    const t = nFlowers === 1 ? 0 : i / (nFlowers - 1) - 0.5;
    const x = Math.round(cx + t * bw * 0.5 + span(r, [-10, 10])), h = Math.round(span(r, S.flowerH));
    const name = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const tap = taps[i];
    const flip = r() < 0.5;
    if (tap) TAP_KIND[tap] = { name, flip }; // the basket shows this same flower once it's picked
    // stands just at the screen's bottom edge: its picture's bottom (8% of it below that) never shows
    // (designer, 2026-12-10) on phones the flowers stand at the screen's real bottom (BUSH_BOTTOM4), so their stems never
    // end in view; half of that drop is given back in height, so the heads stay near the band you tap in
    const drop = BOTTOM4 - BUSH_BOTTOM4;
    out.push(flower(tap ?? `${id}_f${i}`, name, x, Math.round(BUSH_BOTTOM4 + span(r, [0, 12])), Math.round(h + drop / (2 * 0.92 * FLOWER_SCALE)),
      { ...ON4, flip, weather: 'sunny', ...(tap ? { tap } : {}) }));
  }
  return out;
}
const frontClusters4 = () => {
  const r = seeded(`${DAY}/front4`);
  const leftTaps = r() < 0.5 ? 1 : 2;
  const taps = ['flower1', 'flower2', 'flower3'];
  // a different bush in each place, a new mix every day (designer, 2026-12-09: never the same picture twice in a day)
  const names = Object.keys(BUSH).map((n) => [n, r()]).sort((p, q) => p[1] - q[1]).map(([n]) => n);
  return [
    ...cluster4('bush4_a', Math.round(span(r, FRONT4.a)), names[0], leftTaps + (r() < 0.4 ? 1 : 0), taps.slice(0, leftTaps), r),
    ...cluster4('bush4_b', Math.round(span(r, FRONT4.b)), names[1], 3 - leftTaps + (r() < 0.4 ? 1 : 0), taps.slice(leftTaps), r),
  ];
};

// `wet: true` (2026-12-06): a grass slope with wet versions; on Rainy / Stormy / Foggy it shows the
// weather's version (`ground` in config/weathers.js, e.g. props/hill_arc_wet) instead of the dry picture.
// The meadow picture and its high-res tile have them too (only their grass, made with the same values and
// the same dry patch under the tree): otherwise the ground stayed dry through the whole push and turned wet
// all at once when layer 4's floor came up (designer's screen recording, 2026-12-06).
export const scenes = {
  // Layer 1 — the planet: a small round world with the tree on its shoulder. Not tied to a weather
  // yet (planned for the opening).
  planet: {
    label: 'Planet',
    // Planet → meadow: the planet picture turns 14.2° counter-clockwise, grows 1.54× and moves down
    // until its tree sits exactly on the meadow's tree (measured from the two pictures), then the
    // meadow fades in over it. `pivot` is the one point that stays put during that move (world units).
    push: {
      layer: 'art',
      morph: { rotate: -14.21, scale: 1.542, pivot: { x: 1744, y: 929 } },
    },
    layers: [picture('planet', 1792)],
  },

  // Layer 2 — the meadow: a gentle hill with the tree on it. Sunny.
  meadow: {
    label: 'Meadow',
    push: { focus: { x: 1164, y: 453 }, layer: 'art', scale: 2.098 }, // measured: meadow tree × 2.098 = big tree
    // phones: the stretch with the flowers you can tap stays above the bottom card (see `band` in js/stage.js)
    band: { x0: 980, x1: 1420, y0: 170, y1: 400 },
    // Puppet-theatre props (designer's cutouts, assets/props/). When the meadow arrives they enter
    // like stage pieces: the grass strips are pushed up from below, the clouds drop in on a string.
    // They're wider than the picture, so on wide screens they hide where the picture is cut off.
    // Back to front: hills behind the picture → picture → grass in front → clouds on top.
    layers: [
      { id: 'hills_light', wet: true, depth: 0.4, x: 1200, y: -26, w: 2900, h: 637, image: 'props/hills_light', enter: 'rise', delay: 0 }, // (designer, 2026-12-10) brushstroke mountains, a little lower than the old hills' crest (y 614 → 574); was y -40, h 654
      { id: 'grass_dome', wet: true, depth: 0.42, x: 470, y: 230, w: 1000, h: 321, image: 'props/grass_dome', enter: 'rise', delay: 0.1 },
      // (designer, 2026-12-10) the old dark hill row is gone: the new mountains above are the whole range
      // { id: 'hills_dark', wet: true, depth: 0.45, x: 1200, y: -60, w: 2900, h: 565, image: 'props/hills_dark', enter: 'rise', delay: 0.15 },
      // a faint mist between the hills behind and the meadow picture, so the back reads as farther away
      // (the back hills themselves are slightly softened and hazed in their pictures)
      { id: 'mist', depth: 0.47, x: 1200, y: 60, w: 3200, h: 520, image: 'props/mist', enter: 'fade', delay: 0.3 },
      // grass on the meadow picture's hill, behind its top edge (faded out with the picture on layer 4: `replace.hide`)
      ...patch('grass_p1', 'picture', [815, 900], [110, 145], MID),
      ...patch('grass_p2', 'picture', [1475, 1535], [80, 100], SMALL),
      ...patch('grass_p3', 'picture', [600, 740], [80, 105], SMALL),
      ...patch('grass_p4', 'picture', [1660, 1800], [95, 125], MID),
      { ...picture('meadow', 1792), wet: true }, // the meadow picture now has no clouds (they're props below); its grass has wet versions (only the grass: the tree stays as it is)
      // the meadow's middle at full resolution, laid exactly over it (edges feathered): the big tree is the
      // meadow seen 2.1× closer, and the half-size picture alone was too soft there on phones
      { id: 'art_hd', wet: true, depth: 0.5, x: 1200.33, y: 150.07, w: 1000.19, h: 550.13, image: 'props/meadow_hd' },
      // (2026-12-05) character placeholder removed: plain shapes (not pictures) flickered during the push
      // { id: 'creature', depth: 0.5, x: 1398, y: 290, w: 30, h: 38, color: '#c98b5b', shape: 'blob' },
      // grass behind the wide hill's edge (rises with it)
      // PHONES (2026-12-08, designer: on a phone most of the grass grew off the screen): a portrait screen sees only
      // x ≈ 969–1431 of the meadow, so there the clumps grow inside that window instead, one near each edge (the middle
      // belongs to the flower clusters and the hollow). Wide screens keep the spread below.
      ...(PORTRAIT ? [
        // (2026-12-08, third pass: on the big tree, layer 3, these loomed huge in front of its foreground bushes, so
        // they're Sunny's only; Cloudy has its own small grass behind the bushes, see CLOUDY'S FOREGROUND)
        ...patch('grass_a2', 'hill_arc', [1050, 1090], [95, 120], SMALL, { depth: 0.58, enter: 'rise', delay: 0.3, chance: 1, weather: 'sunny' }),
        ...patch('grass_a3', 'hill_arc', [1305, 1340], [90, 115], SMALL, { depth: 0.58, enter: 'rise', delay: 0.3, chance: 1, weather: 'sunny' }),
      ] : [
        ...patch('grass_a1', 'hill_arc', [460, 650], [145, 180], MID, { depth: 0.58, enter: 'rise', delay: 0.3 }),
        ...patch('grass_a2', 'hill_arc', [930, 1100], [95, 120], SMALL, { depth: 0.58, enter: 'rise', delay: 0.3 }),
        ...patch('grass_a3', 'hill_arc', [1250, 1420], [90, 115], SMALL, { depth: 0.58, enter: 'rise', delay: 0.3 }),
        ...patch('grass_a4', 'hill_arc', [1600, 1790], [150, 185], MID, { depth: 0.58, enter: 'rise', delay: 0.3 }),
        ...patch('grass_a5', 'hill_arc', [1960, 2150], [100, 125], SMALL, { depth: 0.58, enter: 'rise', delay: 0.3 }),
        ...patch('grass_a6', 'hill_arc', [740, 860], [90, 115], SMALL, { ...{ depth: 0.58, enter: 'rise', delay: 0.3 }, chance: 0.5 }),
      ]),
      { id: 'hill_arc', wet: true, depth: 0.58, x: 1200, y: -380, w: 3000, h: 601, image: 'props/hill_arc', enter: 'rise', delay: 0.3 },
      // grass behind the front ground's edge: the closest, so the biggest (phones: inside their window, as above)
      ...(PORTRAIT ? [
        ...patch('grass_w1', 'ground_wave', [985, 1045], [150, 185], MID, { depth: 0.66, enter: 'rise', delay: 0.45, chance: 0.95 }),
        ...patch('grass_w2', 'ground_wave', [1170, 1330], [105, 130], SMALL, { depth: 0.66, enter: 'rise', delay: 0.45 }),
        ...patch('grass_w3', 'ground_wave', [1355, 1415], [145, 180], MID, { depth: 0.66, enter: 'rise', delay: 0.45, chance: 0.95 }),
      ] : [
        ...patch('grass_w1', 'ground_wave', [1500, 1680], [175, 210], MID, { depth: 0.66, enter: 'rise', delay: 0.45 }),
        ...patch('grass_w2', 'ground_wave', [1170, 1330], [105, 130], SMALL, { depth: 0.66, enter: 'rise', delay: 0.45 }),
        ...patch('grass_w3', 'ground_wave', [1900, 2080], [145, 180], MID, { depth: 0.66, enter: 'rise', delay: 0.45 }),
        ...patch('grass_w4', 'ground_wave', [820, 960], [150, 185], MID, { ...{ depth: 0.66, enter: 'rise', delay: 0.45 }, chance: 0.5 }),
      ]),
      { id: 'ground_wave', wet: true, depth: 0.66, x: 1200, y: -420, w: 3100, h: 526, image: 'props/ground_wave', enter: 'rise', delay: 0.45 },
      // new clouds (designer, 2026-12-06): the string is drawn in the picture, long enough to leave the top of the screen;
      // y is the bottom of the cloud, h the whole picture (mostly string)
      // The hanging clouds are small talk spots (2026-12-08, interaction-guide §6): each is its own button (`tap`), so
      // a tap swings that cloud and the world may ask a question. On layer 3 they're `covered`, so Cloudy has its own.
      { ...cloud('cloud_left', 'cloud_long', 330, 640, 600, 0.5), tap: 'cloud_left' },
      // (2026-12-08, designer) moved from the left sky (730, 500) to hang over the branch under the dark cloud, top right,
      // where the picture's colour runs out (pale): the cloud hides it.
      { ...cloud('cloud_small_left', 'cloud_small', 1316, 497, 165, 0.75), tap: 'cloud_small_left' },
      { ...cloud('cloud_right', 'cloud_large', 2070, 700, 580, 0.6), tap: 'cloud_right' },
      // (2026-12-08, designer: Sunny has three clouds, the far left and far right stay; cloud_small_right was removed)
      // Phones (portrait) see none of the four above, so Sunny hangs one in the top-right corner of the sky, and Cloudy
      // (which stops at the big tree, where the meadow's clouds are gone) hangs one top-right on every screen.
      // Placed by measuring where the camera stops (Sunny: the meadow; Cloudy: layer 3), 2026-12-08.
      ...(PORTRAIT ? [{ ...cloud('cloud_sunny', 'cloud_medium', 1354, 655, 154, 0.9), tap: 'cloud_sunny', weather: 'sunny' }] : []),
      PORTRAIT
        // phones (designer, 2026-12-08): three clouds. The first one is bigger and hangs over the pale patch under the
        // right branch (where the tree picture's colour runs out), so it stays put in the scene rather than following
        // the screen's top edge; the other two sit in the gaps of sky. Measured at 395×668 (the designer's phone).
        ? { ...cloud('cloud_cloudy', 'cloud_medium', 1214, 485, 43, 0.9), tap: 'cloud_cloudy', weather: 'cloudy' }
        : { ...cloud('cloud_cloudy', 'cloud_medium', 1225, 481, 41, 0.9), tap: 'cloud_cloudy', weather: 'cloudy' }, // (2026-12-08, designer) was 1286, 503: now over the pale branch on wide screens too
      // Cloudy is cloudy (designer, 2026-12-08): four clouds on wide screens, around the crown (measured at 1440×900).
      // Phones have three (below): the crown fills most of their sky.
      ...(PORTRAIT ? [
        { ...cloud('cloud_cloudy2', 'cloud_small', 1237, 443, 26, 1.05), tap: 'cloud_cloudy2', weather: 'cloudy' },
        { ...cloud('cloud_cloudy3', 'cloud_large', 1171, 487, 23, 0.8), tap: 'cloud_cloudy3', weather: 'cloudy' },
      ] : [
        { ...cloud('cloud_cloudy2', 'cloud_large', 1309, 503, 31, 1.05), tap: 'cloud_cloudy2', weather: 'cloudy' }, // (2026-12-08, designer) was y 459: raised so its string runs off the top of the screen
        { ...cloud('cloud_cloudy3', 'cloud_small', 1098, 505, 38, 0.8), tap: 'cloud_cloudy3', weather: 'cloudy' },
        { ...cloud('cloud_cloudy4', 'cloud_medium', 1069, 481, 27, 1.0), tap: 'cloud_cloudy4', weather: 'cloudy' }, // (2026-12-08, designer) was y 449: same
      ]),
    ],
  },

  // Layer 3 — the big tree. Not a picture of its own any more (2026-12-05): it's the meadow seen
  // from closer — the camera stopped where the meadow's tree is 2.098× bigger (the framing measured
  // from the old big-tree picture). Going meadow → big tree is one camera move through the same
  // cutouts, so nothing cross-fades: the grass in front grows faster than the tree and slides out
  // below, the clouds fly out past the edges, the hills behind barely move.
  // Cloudy stops here (repairs show up on the trunk later).
  //   view      – the scene this layer is a closer look at
  //   viewScale – how much bigger the tree is than in that scene
  //   viewFocus – the point the camera moved toward to get here (that scene's push focus)
  tree: {
    label: 'Big tree',
    view: 'meadow',
    viewScale: 2.098,
    viewFocus: { x: 1164, y: 453 },
    push: { focus: { x: 991, y: 30 }, layer: 'art', scale: 1.695 }, // measured: big tree × 1.695 = outside
    // phones: the tree's foot, from the mushrooms on the left roots to the ones on the right
    band: { x0: 870, x1: 1610, y0: 60, y1: 330 },
    // covered – see COVERED below
    covered: ['cloud_left', 'cloud_right', 'cloud_small_left', 'hill_arc', 'ground_wave'],
    layers: [], // filled in below: the meadow's own cutouts
  },

  // Layer 4 — outside the hollow: right up at the trunk. Rainy, Stormy and Foggy for now.
  // Also a closer look at the meadow (2026-12-05): the camera keeps pushing from the big tree, with all
  // the meadow's grass and hills still in place at their own depths, until the meadow's tree lines up
  // exactly with this layer's tree (1.695× more, measured). Only then does the picture change: the
  // meadow picture fades out as this layer's picture fades in — and while that happens, a cloud drops
  // in on each side, hiding the cut-off leaves at the picture's edges and giving the eye some movement.
  //   replace – which of the meadow's cutouts fade out (and how long the swap takes, seconds)
  //   extra   – this layer's own cutouts, in its own coordinates (not enlarged by the closer looks);
  //             withPicture: fades in together with the picture
  outside: {
    label: 'Outside the hollow',
    view: 'tree',
    viewScale: 1.695,
    viewFocus: { x: 991, y: 30 }, // the big tree's push focus
    push: null, // inside the hollow (layer 5) comes after this weekend
    covered: ['cloud_left', 'cloud_right', 'cloud_small_left', 'hill_arc', 'ground_wave', 'grass_dome'],
    // lead: the picture swap starts this many timeline seconds before the camera stops
    //   (2026-12-05: 0 → 1.6, at the stop felt too late. 2026-12-06: back to 0 — swapping while the camera
    //   was still moving made Chrome drop tiles of the big hill / floor pictures (Safari was fine); with the
    //   faster push the stop comes sooner anyway. Tested with t=late on the designer's Mac: no flicker.)
    // drop: [ids] hidden right at the swap instead of fading (was used for the high-res tile while the swap still began in motion; not used now)
    // (2026-12-10, designer, test-arrival.html) lead 0 → 1.6 and fade 0.7 → 1.2: waiting for the stop left the blown-up
    //   meadow picture soft on screen for about a second. lead is capped at 60 % of the last move (js/stage.js), so with
    //   the shorter last move the swap starts about 1 timeline second before the stop.
    //   IF THE FLICKER COMES BACK (tiles of the hills / floor blinking at 3 → 4, Chrome, Rainy or Stormy first): add those
    //   weathers to `lateIn` (e.g. lateIn: ['rainy', 'stormy']), or test everything late with #t=late. Old values: fade 0.7, lead 0.
    replace: { hide: ['art', 'art_hd', 'creature', 'grass_p1', 'grass_p2', 'grass_p3', 'grass_p4'], fade: 1.2, lead: 1.6 },
    // (2026-12-06) the full-resolution middle (art_hd) is no longer dropped the moment the swap starts: that
    // left only the soft half-size meadow tree on screen while it faded, the "low-resolution trunk" the
    // designer saw. It now fades out with the rest, and the swap is quick (1.8 → 0.7 s).
    // The end of this push is still soft: the meadow picture is shown ~2× past its real resolution there (4×
    // for the half-size parts). Starting the swap 1 s before the camera stopped (lead: 1.0) fixed that, but
    // Chrome dropped tiles in Rainy and Stormy (two big pictures during camera motion, decision log "大圖不在
    // 鏡頭移動中換"), so the swap is back to once the camera has stopped. replace.lateIn / #t=late still work.
    // narrow screens look at the hollow instead of the middle (phones: the hollow centered)
    frame: { x: 1504 },
    // phones pull back to show everything you can tap, mailbox to basket, twigs and fire (decision log,
    // "手機鏡頭拉遠"); this replaces `frame` on phones
    band: { x0: 900, x1: 1740, y0: 95, y1: 520, zoom: 1.08, cx: 1373 },
    // zoom / keep (2026-12-06 phone test): once the grass reaches the bottom of the screen, this picture isn't
    // tall enough and its cut top edge showed. 8% closer, cropping the left (the basket is close to the right
    // edge, the mailbox has room), hides it on most phones; on tall ones the left cloud covers the corner.
    // cx (2026-12-07 phone test, replaces keep: 'right'): cropping only the left left the mailbox with room to
    // spare and the basket touching the right edge. The camera now centres on the things you tap, mailbox to
    // basket, so both sides keep the same margin (designer: tappable things never near the edges).
    layers: [], // filled in below: the meadow's own cutouts
    extra: [
      // a soft shadow under the roots, on the ground behind the tree (same size and place as the picture;
      // painted at quarter size, it's soft anyway). Layer 2's picture has its own shadow.
      { id: 'root_shadow', depth: 0.5, x: 1241, y: 60, w: 1810, h: 1010, image: 'props/root_shadow', withPicture: true },
      { ...picture('outside', 1792), id: 'art4', x: 1241, y: 60, w: 1810, h: 1010, withPicture: true }, // moved +44, +62 and 1% bigger (around the hollow): measured from the two renders so its tree sits on the meadow's
      // phones (portrait): a branch with a crown of leaves hangs from above, over the spot where the trunk runs
      // out of the top of this picture. On tall-and-narrow screens (height > ~1.72 × width) the camera can't rise
      // any higher (the grass must reach the bottom of the screen), so that cut showed (2026-12-07 phone test,
      // "又可以看到被切掉的樹幹"). Designer's cutout, assets/objects/tree/canopy_top (548 × 664, background removed).
      // Placed so its crown sits across the cut (picture top: y 1070; trunk at the cut: x 1217–1365), with
      // ~300 units of branch above it, enough for screens up to ~2:1. Same plane as the picture, fades in with it.
      ...(PORTRAIT ? [{ id: 'canopy_top', depth: 0.5, x: 1308, y: 947, w: 347, h: 421, image: 'objects/tree/canopy_top', withPicture: true }] : []),
      // tall grass left of the tree, in front of the picture (fixed, not daily: it has a job): hides a few blades of the picture's own grass
      // that weren't cleaned out (fades in with the picture)
      grass('grass_t1', 'tall_grey', 500, 192, 268, { withPicture: true }),
      grass('grass_t2', 'tall_dark', 728, 244, 292, { withPicture: true, sway: true }),
      grass('grass_t3', 'tuft_grey', 470, 192, 150, { withPicture: true }), // low clumps at their feet
      grass('grass_t4', 'tuft_dark', 778, 240, 128, { withPicture: true }),
      // FRONT CORNERS (2026-12-08, designer: the middle of layer 4 looked empty and still): a few clumps on the open
      // ground nearest you, in front of the picture, growing up from below the bottom edge like the front of a stage.
      // Inside what a 4:3 screen sees (x ≈ 515–1954) on landscape, the corners of a phone's view (x ≈ 984–1762) on
      // portrait; clear of the twigs, the fire, the stump and the line of text at the bottom. They sway (and answer
      // the gusts). Fade in with the picture.
      ...(PORTRAIT ? [
        // (2026-12-08, second pass: hardly seen in the corners) further in and higher, standing on the ground
        // (designer, 2026-12-10) rooted below the screen's real bottom (BUSH_BOTTOM4), behind the bushes, the same height above it
        ...tuft('grass_c1', [1040, 1075], BUSH_BOTTOM4 - 30, [190 + (-225 - BUSH_BOTTOM4), 225 + (-225 - BUSH_BOTTOM4)], ['tuft_dark', 'tall_dark'], { depth: 0.5, withPicture: true, chance: 1 }),
        ...tuft('grass_c2', [1670, 1705], BUSH_BOTTOM4 - 30, [175 + (-225 - BUSH_BOTTOM4), 210 + (-225 - BUSH_BOTTOM4)], ['tuft_grey', 'tall_grey'], { depth: 0.5, withPicture: true, chance: 1 }),
      ] : [
        ...tuft('grass_c1', [545, 600], -70, [190, 230], ['tuft_dark', 'tall_dark'], { depth: 0.5, withPicture: true, chance: 1 }),
        ...tuft('grass_c2', [1500, 1580], -20, [110, 140], ['tuft_grey', 'tuft_dark'], { depth: 0.5, withPicture: true }),
        ...tuft('grass_c3', [1880, 1930], -70, [190, 230], ['tuft_grey', 'tall_grey'], { depth: 0.5, withPicture: true, chance: 1 }),
      ]),
      // the left roots cut out of this layer's picture, laid exactly over it: the two clumps on the right
      // stand behind the roots instead of on top of them
      { id: 'root_left', depth: 0.5, x: 770.08, y: 230.3, w: 260.45, h: 330.1, image: 'props/root_left', withPicture: true },
      // (2026-12-05) campfire placeholder removed until the real art arrives (a plain shape, like the creature's)
      // { id: 'campfire', depth: 0.5, x: 1201, y: 132, w: 86, h: 70, color: '#e38b3a', shape: 'blob', withPicture: true },
      // { id: 'creature4', depth: 0.5, x: 1523, y: 132, w: 80, h: 92, color: '#c98b5b', shape: 'blob', withPicture: true },
      // weather bands between the hills behind and the tree (in front of the hills, behind the trunk
      // and the floor); each shows only in its own weather. alpha: see-through (the cloud banks). Fog sits lower so the hilltops show above it.
      // (2026-12-09, designer) the banks lie thick over the hills on both sides and thin out in the gap between them, where
      // the sky shows through: the hour of the day reads there (js/day.js), and the gap gives depth. BAND_GAP is the mask
      // across the band's width (x −600…3000): thick until x ≈ 520, thin from ≈ 800 to ≈ 1090 (the valley left of the trunk),
      // thick again by ≈ 1450 (the hill behind the tree's right side).
      // (designer, 2026-12-10) the brushstroke mountains, layer 4's own copy: the meadow's (hills_light, plane 0.4) is shown
      // ~3.6x enlarged here and its purple filled the whole sky, so it fades out at the swap (replace.hide below) and this
      // one stands on the floor's plane, its peaks just above the dark slope, the sky open above
      { id: 'hills4', wet: true, depth: 0.47, x: 1244, y: 87, w: 2900, h: 637, image: 'props/hills_light', enter: 'rise', delay: 0, dur: 0.7 },
      { id: 'band_rain', depth: 0.47, x: 1200, y: 400, w: 3600, h: 420, band: 'rain', alpha: 0.5, /* 0.72 → 0.5 → 0.38 (2026-12-06/07: too thick once in the world) → 0.5 with the gap (2026-12-09) */ mask: BAND_GAP, weather: 'rainy', drift: 60, enter: 'fade', delay: 0.3 },
      { id: 'band_storm', depth: 0.47, x: 1200, y: 400, w: 3600, h: 460, band: 'storm', alpha: 0.85, /* 0.75 → 0.85 with the gap (2026-12-09) */ mask: BAND_GAP, weather: 'stormy', drift: -40, enter: 'fade', delay: 0.3 },
      { id: 'band_fog', depth: 0.47, x: 1200, y: 120, w: 3600, h: 520, band: 'fog', weather: 'foggy', drift: 50, enter: 'fade', delay: 0.3 },
      // the floor: this picture has no ground of its own, so grass cutouts sit behind the tree
      // (in front of the meadow's hills); pushed up from below while the picture swaps
      // two wide arcs like the big tree's framing: the back one (dark) with its crest along the top of
      // the rearmost roots, the front one (light) lower; colors from the meadow's hill
      // (props/floor_arc_*: the wide arc, recolored)
      // grass behind the floor's back slope (rises with it)
      ...patch('grass_b1', 'floor_back', [560, 720], [75, 95], DARK_SMALL, { depth: 0.47, enter: 'rise', delay: 0, dur: 0.7 }),
      ...patch('grass_b2', 'floor_back', [2080, 2220], [80, 100], DARK_SMALL, { depth: 0.47, enter: 'rise', delay: 0, dur: 0.7 }),
      // (designer, 2026-12-10) the dark slope behind the tree is the designer's painted slope (was props/floor_arc_back, y -230, h 638)
      { id: 'floor_back', wet: true, depth: 0.47, x: 1244, y: -535, w: 3000, h: 965, image: 'props/floor_back_paint', enter: 'rise', delay: 0, dur: 0.7 },
      // grass behind the floor's front slope, in front of the back one; the tree stands in front of it all,
      // so near the roots the grass is behind the trunk.
      // (2026-12-08, designer: most of it grew behind the trunk, even on a desktop, and a phone saw almost none.)
      // Only where the slope's edge actually shows: left of the mailbox's roots, and right of the basket's roots
      // (the trunk and its roots hide x ≈ 1050–1750). A phone sees x ≈ 984–1762, so only the two edges of that.
      ...(PORTRAIT ? [
        ...patch('grass_f1', 'floor_front', [990, 1035], [130, 160], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7, chance: 0.95 }),
        ...patch('grass_f2', 'floor_front', [1720, 1760], [120, 150], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7, chance: 0.95 }),
      ] : [
        ...patch('grass_f1', 'floor_front', [280, 380], [90, 115], DARK_SMALL, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7 }),
        ...patch('grass_f2', 'floor_front', [540, 660], [135, 165], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7 }),
        ...patch('grass_f3', 'floor_front', [940, 1030], [180, 215], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7 }),
        ...patch('grass_f4', 'floor_front', [1765, 1820], [170, 205], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7, chance: 0.95 }),
        ...patch('grass_f6', 'floor_front', [1845, 1900], [180, 215], DARK_MID, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7 }),
        ...patch('grass_f7', 'floor_front', [1920, 1980], [150, 185], DARK_SMALL, { depth: 0.47, enter: 'rise', delay: 0.05, dur: 0.7 }),
      ]),
      // (designer, 2026-12-10) the front slope is now the designer's painted ground (props/floor_paint, brushstroke, wet versions
      // from the same recolour as the strips): tall enough to run under the tree and down past the bottom of any screen,
      // its crest just behind the roots (was props/floor_arc_front, x 1244, y -310, w 3100, h 664)
      { id: 'floor_front', wet: true, depth: 0.47, x: 1244, y: -948, w: 3000, h: 1688, image: 'props/floor_paint', enter: 'rise', delay: 0.05, dur: 0.7 },
      // dur: the floor rises fast (0.7 s) so it's in place before the meadow picture has faded out
      // (≈0.9 s); otherwise the ground behind the tree is empty for a moment and the hills show through
      // (2026-12-05) the bands and the floor all sit on the mist's plane (0.47, listed in stacking order:
      // bands, then the floor): new planes appearing near the end of the push made the hills flicker
      // the two clouds that drop in during the swap, over the cut-off leaves on each side
      // (2026-12-05: made ≈1.45× bigger — the cut-off canopy still showed around them)
      // left: a chubby cloud (2026-12-06; the long flat one often missed the cut in the picture's foliage at
      // its left edge, which runs from the top of the screen down to about y 690)
      // phones (portrait) don't see x 300: there the left cloud hangs in the top-left corner instead, over the
      // picture's cut top edge (2026-12-06, designer). Smaller, so it doesn't hide the tree.
      // every hanging cloud you can see is a button (2026-12-08, designer: clouds must always be tappable): a tap swings it.
      // On these weathers they don't ask anything (small talk here is the fire and the branch).
      { ...(PORTRAIT ? cloud('cloud4_left', 'cloud_medium', 1040, 985, 400, 0.15) : cloud('cloud4_left', 'cloud_medium', 300, 600, 720, 0.15)), tap: 'cloud4_left' },
      // (2026-12-09) wide screens: a little further right and up, so the round window on the trunk shows (was 2170, 770)
      { ...(PORTRAIT ? cloud('cloud4_right', 'cloud_large', 2170, 770, 900, 0.4) : cloud('cloud4_right', 'cloud_large', 2240, 795, 900, 0.4)), tap: 'cloud4_right' },
      // a small cloud behind the tree (2026-12-06): phones only see the middle, so without it they never see
      // a cloud drop in on layer 4. On the mist's plane (0.47, behind the tree, in front of the hills): an
      // existing plane, since new planes appearing at the end of the push made the hills flicker.
      // Not on Rainy (2026-12-06): the shelter branch's canopy hides it there, and the branch is the piece phones see drop in.
      // (2026-12-07: Foggy only — Stormy has the shelter branch now, and its canopy hides it there too)
      { ...cloud('cloud4_back', 'cloud_long', 1150, 650, 260, 0.6), depth: 0.47, weather: 'foggy sunny cloudy', tap: 'cloud4_back' }, // small and flat, clear of the branch (2026-12-06)
      // RAINY: THE TREE SHELTERS YOU (decision log, "Rainy：大樹替你擋雨", 2026-12-06). One of the tree's branches
      // is lowered from above like a stage piece and holds its canopy over the fire and the hollow. No string:
      // the branch itself comes in from the top edge (its cut end stays above the screen) and swings from
      // there (`pivot`, the top of the branch) as it lands. Comes in after the clouds, once the scene has settled.
      // On the picture's plane (0.5), in front of the trunk; the canopy's lower edge stays above the mailbox.
      // (2026-12-06: raised and 7% smaller, so the branch under the canopy clears the top of the hollow on
      // desktops; was x 1508, y 516, w 951.)
      // Picture: designer's cutout (2× upscale), cropped; 1770 × 1180.
      //   shelter – the part that keeps the rain off: from u0 to u1 across the picture (0–1, the canopy, not the
      //             branch going up), everything under its top edge is dry (js/shelter.js: the near rain stops
      //             at the canopy, nothing lands on the ground below it)
      //   drips   – where water drips from the canopy's lower edge, as [u, v] in the picture (0–1 from top left)
      //   tap     – tapping the canopy rustles it: it shakes off water and a few leaves (js/rustle.js, 2026-12-07)
      // Stormy too (designer, 2026-12-07): the same branch and canopy over the fire.
      // Phones (portrait) raise it a little more (2026-12-07, designer): the clothesline with your promises hangs under
      // the canopy there (props-guide §5), between its lower edge and the top of the hollow. Was y 590 on phones too.
      { id: 'shelter_branch', depth: 0.5, x: 1496, y: PORTRAIT ? SHELTER_Y_TALL : 590, w: 884, h: 590, image: 'objects/rainy/shelter_branch',
        weather: 'rainy stormy', enter: 'drop', pivot: '93.6% 0%', delay: 1.2, tap: 'shelter',
        shelter: { u0: 0.015, u1: 0.70 },
        drips: [[0.271, 0.828], [0.395, 0.851], [0.571, 0.788]] }, // none on the far left: it fell over the mailbox
    ],
  },

  // Layer 5 — inside the hollow. Not in `order` this weekend; kept as a starting point.
  inside: {
    label: 'Inside the hollow',
    push: null,
    layers: [
      { id: 'wall', depth: 0.1, x: 1200, y: 0, w: 3000, h: 1100, color: '#3a2c22', shape: 'rect' },
      { id: 'floor', depth: 0.5, x: 1200, y: -200, w: 3200, h: 380, color: '#5a4434', shape: 'mound' },
      { id: 'leaf_bed', depth: 0.7, x: 1150, y: 60, w: 360, h: 90, color: '#9c6b3a', shape: 'blob' },
      { id: 'lantern', depth: 0.75, x: 1420, y: 80, w: 50, h: 70, color: '#e9b35a', shape: 'arch' },
      { id: 'creature', depth: 0.72, x: 1110, y: 110, w: 110, h: 70, color: '#c98b5b', shape: 'blob' },
    ],
  },
};

// The big tree is the meadow seen from closer: same cutouts.

// ---------- OBJECTS BY THE TREE (2026-12-06, test) ----------
// The tappable objects and the little furniture have one place each, from the designer's layout image
// (_incoming/layout_outside.md). Layer 4 shows them at full size; the meadow (and the big tree on the way)
// shows the very same things in the same spots by the tree, just smaller — the meadow is layer 4 seen from
// farther away, so they're scaled down by exactly the two closer looks (2.098 × 1.695).
// Not every weather shows every object: `weather` lists the ones that do (e.g. the campfire: not on Sunny / Cloudy days).
// Everything else shows in every weather for now (test).
//
//   obj(id, image, width ÷ height, [x%, y%, w%], more) – x, y = bottom centre on outside.webp, w = width, in %
const FIRE = 'rainy stormy foggy'; // the weathers with a campfire (not Sunny / Cloudy)
const ART4 = { x: 1241, y: 60, w: 1810, h: 1010 }; // where layer 4's own picture sits (art4 in outside.extra)
const stoneStackAt = () => Object.assign(STONE_STACK, { x: ART4.x - ART4.w / 2 + (ART4.w * STONE_AT[0]) / 100, y: ART4.y + ART4.h * (1 - STONE_AT[1] / 100) });
const obj = (id, image, ratio, [px, py, pw], more = {}) => {
  const w = (ART4.w * pw) / 100;
  return { id, depth: 0.5, x: ART4.x - ART4.w / 2 + (ART4.w * px) / 100, y: ART4.y + ART4.h * (1 - py / 100),
    w: Math.round(w), h: Math.round(w / ratio), image: `objects/${image}`, withPicture: true, prop: true, ...more };
};
// A soft contact shadow under something standing on the ground (2026-12-07, designer: the campfire and the two
// stumps looked like they were floating). One picture for all (objects/shadows/contact: a soft dark ellipse, 4:1),
// listed just before its cutout so it sits behind it; its middle a little below the cutout's base, nudged right
// (the light comes from the upper left). [px, py, pw] like obj(): the cutout's base point, the shadow's width.
// (2026-12-07, designer: they still looked like they floated) tighter: narrower than the cutout, flatter, and tucked
// up under its base (most of it hidden behind the cutout), so only a thin dark line shows where it meets the ground.
// Second pass (designer: the stump still floated): a thin, flat band centred right on the base line, about as wide
// as the base, so the dark hugs the bottom edge instead of hiding behind it.
const SHADOW_RATIO = 7;
const shadowUnder = (id, [px, py, pw], more = {}) => {
  const w = pw * 0.94;
  const hp = ((ART4.w * w) / 100 / SHADOW_RATIO / ART4.h) * 100; // the shadow's height, in % of the picture's
  return obj(id, 'shadows/contact', SHADOW_RATIO, [px + 0.15, py + hp * 0.55, w], more);
};
// Twigs: three, somewhere new every day (like the grass), on the ground in front, never on the fire or each other.
// Only when there's a campfire (designer, 2026-12-06: no fire, no twigs on the ground).
// (The *_x2 pictures are the designer's 2× upscales, 2026-12-06.)
// (2026-12-08) The places on the ground are shared with Stormy's fallen leaves (groundSpots below); each has its own
// seed, so the leaves don't lie exactly where the twigs would.
const TWIG_DAYS = 'rainy'; // Stormy has fallen leaves to gather instead (decision log, "Rainy 靜、Stormy 動"); Foggy, stones to stack (2026-12-08)
function twigs() {
  const r = seeded(`${DAY}/twigs`);
  const pool = [['twigs/twig_straight_x2', 5.197], ['twigs/twig_fork_x2', 2.703], ['twigs/twig_leaf_top_x2', 2.644],
    ['twigs/twig_curved_x2', 3.698], ['twigs/twig_knot_x2', 3.728], ['twigs/twig_leaf_under_x2', 2.433]]; // (2026-12-10) brushstroke versions
  return groundSpots(r).map((t, i) => {
    const [image, ratio] = pool[Math.floor(r() * pool.length)];
    pool.splice(pool.findIndex((p) => p[0] === image), 1);
    return obj(`twig${i + 1}`, image, ratio, [t.x, t.y, 9.5], { rotate: Math.round(r() * 70 - 35), flip: r() < 0.5, weather: TWIG_DAYS, tap: `twig${i + 1}` }); // (2026-12-07: no shadow under twigs, designer: it didn't sit right) // ±35° (was ±8°: they all lay flat)
  });
}
// STORMY: FALLEN LEAVES (decision log, "Rainy 靜、Stormy 動", 2026-12-08). The storm has blown three leaves down onto
// the open ground, where the twigs lie on other days. Tap one (or swipe it up) and it flies onto the pile by the
// hollow: a thing to do with restless hands, gathering what the wind knocked down. The pile is a reserve: on a foggy
// day it's the creature's bed (leafBed below). Old leaves in the pile's own colours (amber, rose, tan, a little sage),
// not the canopy's green: these are last season's, knocked loose from the ground and the roots.
// (2026-12-08, second pass, designer: too big, and too few for a restless day) five, smaller; each one tapped
// flies onto the leaf bed in the hollow (LEAF BED below).
const LEAF_COUNT = 5;
function groundLeaves() {
  const r = seeded(`${DAY}/leaves`);
  const pool = Object.entries(LEAF_RATIO).map(([n, ratio]) => [`leaves/${n}`, ratio]);
  return leafSpots(r).map((t, i) => {
    const [image, ratio] = pool[Math.floor(r() * pool.length)];
    pool.splice(pool.findIndex((p) => p[0] === image), 1);
    return obj(`leaf${i + 1}`, image, ratio, [t.x, t.y, 3.3], { rotate: Math.round(r() * 120 - 60), flip: r() < 0.5, weather: 'stormy', tap: `leaf${i + 1}` });
  });
}
// Five spots on the open ground, by the twigs' rules (groundSpots): phones in front of the fire, inside mailbox →
// basket; landscape at the two sides (three on one, two on the other, swapping by day); never on each other.
// (Foggy's stones use it too: `phone` is the stretch they take on a portrait screen, so they leave room for the stack.)
function leafSpots(r, count = LEAF_COUNT, phone = [43, 70]) {
  const LEAF_COUNT = count;
  const portrait = typeof innerWidth !== 'undefined' && innerHeight > innerWidth;
  const spread = (a, b, n) => Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n + 0.4, a + ((b - a) * (i + 1)) / n - 0.4]);
  let lanes = spread(34, 72, LEAF_COUNT), ys = lanes.map((_, i) => (i % 2 ? [101, 105] : [97, 100]));
  if (portrait) {
    lanes = spread(phone[0], phone[1], LEAF_COUNT);
    ys = lanes.map((_, i) => (i % 2 ? [111, 121] : [99, 107])); // two rows, so neighbours never touch
  } else if (typeof innerWidth !== 'undefined') {
    const s0 = Math.max(innerHeight / WORLD.h, innerWidth / WORLD.w);
    const half = innerWidth / s0 / 2;
    const pct = (wx) => ((wx - (ART4.x - ART4.w / 2)) / ART4.w) * 100;
    const L = Math.max(4, pct(WORLD.w / 2 - half) + 5), R = Math.min(96, pct(WORLD.w / 2 + half) - 5);
    const roomL = 27 - L >= 9, roomR = R - 79 >= 6;
    const threeLeft = r() < 0.5;
    if (roomL && roomR) lanes = [...spread(L, 27, threeLeft ? 3 : 2), ...spread(79, R, threeLeft ? 2 : 3)];
    else if (roomL) lanes = spread(L, 27, LEAF_COUNT);
    else if (roomR) lanes = spread(79, R, LEAF_COUNT);
    if (roomL || roomR) ys = lanes.map((_, i) => (i % 2 ? [92, 96] : [86, 90]));
  }
  return lanes.map(([a, b], i) => ({ x: a + r() * (b - a), y: ys[i][0] + r() * (ys[i][1] - ys[i][0]) }));
}
// FOGGY: STONES TO STACK (designer's idea, 2026-12-08; decision log "疊石頭"). Five stones lie about on the open ground,
// where the twigs lie on Rainy days. Tap one (or swipe it up) and it's set on top of the little stack in front of the
// hollow; tap the stack and it tumbles down, and the stones lie about again. Something for idle hands on a slow day:
// no sparkle (a discovery, like the small talk), no task, no count; nothing falls by itself, and tomorrow they're
// scattered again. Big flat ones and small round ones, so any order makes a slightly different, wobbly cairn.
// The stack stands at STONE_STACK, on the ground between the creature's stump and the basket, clear of the pillow.
const STONES = [ // picture, width ÷ height, width (% of the picture)
  ['furniture/stone_slab', 2.457, 6.0],
  ['furniture/stone_seat', 1.698, 4.8],
  ['ground/stone_flat', 1.898, 4.3],
  ['ground/stone_round', 1.371, 3.7],
  ['ground/stone_tall', 0.608, 2.2],
];
const STONE_AT = [68.6, 99.5]; // the stack's spot [x %, y %] on the picture, like obj()
export const STONE_STACK = { x: 0, y: 0 }; // in world units (filled in once ART4 is known, below)
function groundStones() {
  const r = seeded(`${DAY}/stones`);
  const order = STONES.map((s, i) => [s, r()]).sort((a, b) => a[1] - b[1]).map(([s]) => s); // which lies where: daily
  return leafSpots(r, STONES.length, [42, 62]).map((t, i) => {
    const [image, ratio, w] = order[i];
    return obj(`stone${i + 1}`, image, ratio, [t.x, t.y, w], { flip: r() < 0.5, weather: 'foggy', tap: `stone${i + 1}` });
  });
}
// width ÷ height of the leaf pictures (assets/objects/leaves/)
const LEAF_RATIO = { big_gold: 0.6, curl_rose: 1.07, oak_rose: 0.873, curled_amber: 1.261, long_tan: 1.473, bitten_amber: 0.668, plain_tan: 0.657 };
// Three spots on the open ground in front, one per lane (the twigs' rules, 2026-12-06/07; see the notes inside).
function groundSpots(r) {
  // (2026-12-06) on the open ground in front of (below) the fire, down to the bottom of the picture: they
  // used to land by the stool and the little table. One twig per lane across the ground, so the three are
  // always spread out (picking freely bunched them, or found room for only two); the card is put away by
  // the time you tap them, so it may cover this ground meanwhile.
  // How far down: the picture ends at 106%. Portrait screens (phones) show a lot of ground below it,
  // above the card, so there they may lie further down; landscape screens end at the picture's bottom.
  // Decided when the page loads.
  const portrait = typeof innerWidth !== 'undefined' && innerHeight > innerWidth;
  const [y0, y1] = portrait ? [99, 124] : [98, 105];
  const lanes = [[34, 44], [46, 56], [64, 72]]; // the right lane clear of the stump in front (2026-12-06 night; was 58–68)
  // phones (2026-12-07): the left lane started left of the mailbox, past the phone's view (a twig hung off the
  // left edge); there the lanes keep inside mailbox → basket, away from both edges
  if (portrait) lanes.splice(0, 3, [44, 49], [52, 58], [64, 70]);
  let ys = lanes.map(() => [y0, y1]);
  // landscape (desktop, 2026-12-07 designer): in front of the fire they lay too low, too close to the fire and
  // to the words at the bottom. On wide screens the twigs go to the two sides instead, higher up: left of the
  // roots and the mailbox, right of the basket's stump. Two on one side, one on the other (which side gets two
  // changes by day), kept 5% inside what this screen shows (worked out from its shape when the page loads).
  if (!portrait && typeof innerWidth !== 'undefined') {
    const s0 = Math.max(innerHeight / WORLD.h, innerWidth / WORLD.w);
    const half = innerWidth / s0 / 2;                         // half the width the screen sees, world units
    const pct = (wx) => ((wx - (ART4.x - ART4.w / 2)) / ART4.w) * 100;
    const L = Math.max(4, pct(WORLD.w / 2 - half) + 5), R = Math.min(96, pct(WORLD.w / 2 + half) - 5);
    const left = [L, 27], right = [79, R];
    const roomL = left[1] - left[0] >= 6, roomR = right[1] - right[0] >= 6; // a narrow (4:3) screen hardly shows the right side
    const cut = ([a, b], n) => Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / n + 0.5, a + ((b - a) * (i + 1)) / n - 0.5]);
    const twoLeft = r() < 0.5;
    const sides = roomL && roomR ? (twoLeft ? [...cut(left, 2), right] : [left, ...cut(right, 2)])
      : roomL ? cut(left, 3) : roomR ? cut(right, 3) : null; // no room at either side: stay in front of the fire
    if (sides) {
      lanes.splice(0, 3, ...sides);
      ys = lanes.map(([a]) => (a < 50 ? [87, 95] : [88, 96])); // left: in front of the tall grass; right: below the roots
      // all three on one side (narrow screens): one row each, so they lie one above the other, not on top of each other
      if (!(roomL && roomR)) ys = [[85, 88], [89.5, 92.5], [94, 97]];
    }
  }
  return lanes.map(([a, b], i) => ({ x: a + r() * (b - a), y: ys[i][0] + r() * (ys[i][1] - ys[i][0]) }));
}
// (2026-12-06 night) no flowers around the roots any more (designer: too busy; Sunny stops on the meadow anyway,
// and the big tree is Cloudy's, with mushrooms). Was treeFlowers().
// Cloudy: mushrooms around the tree instead of flowers (designer, 2026-12-06: flowers in the sun, mushrooms
// in the damp shade). Mushrooms grow in little clumps of one kind, different sizes — placed from the designer's
// sketch (12/6, drawn on the big-tree picture; mapped onto layer 4 by matching the two trees). Not tappable.
//   [picture, width ÷ height, x%, y% (where it stands), height in % of the picture's height], back to front
function treeMushrooms() {
  const M = { cream: ['ground/mushroom_cream', 0.455], pair: ['ground/mushroom_pair', 0.526], terra: ['ground/mushroom_terracotta', 0.837] };
  // (2026-12-07) re-laid out from the designer's new sketch (drawn on the big-tree picture, mapped onto
  // layer 4 by matching the trees): bigger, closer in to the roots. Was 29.6/81.7… (12/6 sketch).
  // (2026-12-09, designer's layout, world-guide §4) the whole day is on layer 4 and Cloudy has no fire, so the mushrooms
  // grow where the fire would be, and by the right-hand root. Was: cream on the left roots (33.2, 77.2 …), the pair by
  // the root left of the hollow (49.2, 88.4).
  // (2026-12-09, designer's phone mockup) all inside what a phone shows: tall cream ones by the mailbox's roots, a small
  // one up on the trunk, the pair in the grass in front, the terracotta ones by the right root. The same on desktop.
  const clumps = [
    ['cream', 40.6, 88.0, 22.5], ['cream', 42.6, 86.8, 10.4], ['cream', 58.0, 50.5, 8.0],  // left roots, and one on the trunk by the hollow's rim
    ['pair', 45.8, 104.0, 18.5],                                                             // in the grass in front, left
    ['terra', 75.6, 92.0, 15.5], ['terra', 77.4, 93.5, 8.0], ['terra', 73.8, 94.5, 8.0],     // by the right root (lower, the desktop's front bush hides them)
  ];
  return clumps.map(([kind, x, y, hPct], i) => {
    const [image, ratio] = M[kind];
    // each clump is one button (2026-12-07): tapping any of its mushrooms asks the mushroom question
    const tap = { cream: 'mush1', pair: 'mush2', terra: 'mush3' }[kind];
    return obj(`tmush${i + 1}`, image, ratio, [x, y, hPct * ratio * (1536 / 2752)], { weather: 'cloudy', tap });
  });
}
// Cloudy's windows (designer, 2026-12-07): the repairs start from a quiet hollow in the bark, not a broken window
// (decision log, "小獸的天氣場景" Cloudy). Placed from the designer's sketch on the big-tree picture (round one up the
// trunk, arched one below it), mapped onto layer 4 by matching the trees. On every day (they're part of the home),
// a button only on Cloudy. Finished: the hollow goes, a framed window shows and its light comes on (`fill`, the same
// switch as the basket: js/stage.js setBasketFill). Pictures: assets/objects/windows/, three states, same box.
//   [shape, tap id, x%, y% (bottom), width%]
function treeWindows() {
  const R = { round: 508 / 506, arch: 452 / 494, square: 446 / 386 };
  // (2026-12-08) bigger, from the designer's new sketch on layer 3 (designer: too small there), matched onto layer 4
  // by template-matching the trunk. Was round 75.7, 29.7, 5.8 / arch 73.0, 48.0, 5.4.
  // (2026-12-09, designer's phone mockup) the arched window moves up, under the crown on the right of the trunk; the round
  // one comes down beside the hollow's top (it becomes the weather window later, interaction-guide §2). Measured from
  // the mockup by lining up the mailbox, pillow, fire and basket; the round one then a touch higher and bigger, clear of
  // the hollow's rim below and the arched window above (designer). Was round 77.1, 34.7, 8.3 / arch 71.3, 52.6, 9.5.
  // (2026-12-09) the round one is now the weather window (weatherWindow below), so Cloudy keeps one window: the arched one.
  // The weather window's spot: from the designer's guide boxes on the phone mockup (was 71.6, 51.2, 9.0).
  return [...weatherWindow([71.2, 52.2, 9.0]), ...[['arch', 'win2', 75, 31.2, 6.9]].flatMap(([shape, tap, x, y, w]) => [
    obj(`${tap}_hole`, `windows/window_${shape}_hole`, R[shape], [x, y, w], { tap }),
    obj(`${tap}_done`, `windows/window_${shape}_done`, R[shape], [x, y, w], { fill: `cloudy:${tap}` }),
    obj(`${tap}_glow`, `windows/window_${shape}_glow`, R[shape], [x, y, w], { fill: `cloudy:${tap}` }),
  ])];
}
// THE WEATHER WINDOW (2026-12-09; interaction-guide §2): the round hollow in the trunk, where you see today's weather.
// No glass: the bark hole (windows/window_weather, its middle cut out) in front of one round watercolor sky per weather
// (windows/sky_<weather>, only the day's shows), with a soft shadow inside the hole's top edge so the sky sits inside
// the trunk. Rain lines and the hour's light come from code (the rain, the day's wash) like everywhere else.
// Tappable (2026-12-09, to-do row 55): `tap: 'wxwindow'` opens the weather names (js/steps/home.js weatherView).
// HOLE: the hole in window_weather's own pixels (assets/objects/windows/window_weather.json).
const HOLE = { cx: 252, cy: 262.7, r: 143.4, w: 508, h: 506 };
function weatherWindow([x, y, w]) {
  const k = (ART4.w * w) / 100 / HOLE.w;                       // world units per pixel of the window picture
  const r = HOLE.r + 6;                                          // the sky's radius: a little past the hole, so no edge shows
  const sx = x + (((HOLE.cx - HOLE.w / 2) * k) / ART4.w) * 100;  // the hole's middle, in % of layer 4's picture
  const sy = y - (((HOLE.h - HOLE.cy - r) * k) / ART4.h) * 100;  // the sky's bottom (y% counts down from the top)
  const sw = ((2 * r * k) / ART4.w) * 100;
  const skies = ['sunny', 'cloudy', 'rainy', 'stormy', 'foggy'].map((wx) =>
    obj(`wxsky_${wx}`, `windows/sky_${wx}`, 1, [sx, sy, sw], { weather: wx }));
  // the shadow inside the top edge: a ring that's darker where the hole's rim overhangs (light from above)
  const { image, ...shade } = obj('wxsky_shade', 'none', 1, [sx, sy, sw], { shape: 'round',
    color: 'radial-gradient(circle at 50% 60%, rgba(70, 45, 25, 0) 58%, rgba(70, 45, 25, 0.38) 70%)' });
  // a flower wreath around it (2026-12-09, designer's mockup): it makes the window read as something to touch. It hangs
  // from the top and sways a little all the time, and swings with a gust (js/stage.js, \`hang\`).
  const wreath = obj('wx_wreath', 'home/wreath', 410 / 398, [x, y + 1.9, w * 1.23], { hang: true });
  return [...skies, shade, obj('wxwindow', 'windows/window_weather', HOLE.w / HOLE.h, [x, y, w], { tap: 'wxwindow' }), wreath];
}
// ---------- THE CREATURE (2026-12-06 night; decision log, "小獸的設計方向") ----------
// The designer's hand-drawn poses (assets/creature/, 1400 × 1050, feet on y 990), cropped to one shared box with a
// soft shadow under the feet and saved half size (assets/creature/web/, by tools/creature_web.py): every pose has
// the same size and the feet in the same place, so swapping pictures never makes it jump. js/creature.js picks
// the pose (and swaps the picture); the picture set here is just the first one shown.
// It's a button (tap: 'creature'): tapping it makes it startle for a moment (designer, 2026-12-06).
//   creature(id, x, feet y, height, more) – x is the centre of the box (not quite the body), feet y in world units
// (2026-12-07) the box grew for the new startles and the flop (tools/creature_web.py): 1200 × 1022, was 1124 × 817
const CREATURE_RATIO = 1200 / 1022, CREATURE_FEET = 57 / 1022; // box width ÷ height; feet above the box's bottom
// a spot { x, y (box bottom), h } → the cutout's box
const box = ({ x, y, h }) => ({ x, y, h, w: Math.round(h * CREATURE_RATIO) });
export const CREATURE_SPOTS = {}; // cutout id → pose → { x, y, w, h } (filled in below, once the scenes exist)
// Sunny's roaming creature: cutout id → { slope, h, start (its x at first; null = not where it starts) }.
// js/creature.js walks it along `creatureGround(slope, x)`, the slope's top edge.
export const CREATURE_WALK = {};
// Cloudy's creature moves around the lawn: cutout id → [{ x (box centre), y (box bottom) }] (js/creature.js)
export const CREATURE_ROAM = {};
// …and now and then it's up in the big tree (2026-12-08): cutout id → [{ pose, x, y, w, h }] (js/creature.js)
export const CREATURE_TREE = {};
const SUNNY_TUCK = 14 / 263; // feet this far below the slope's edge (× height): tucked behind it, like the bushes
export const creatureGround = (slope, x) => crestAt(slope, Math.min(2290, Math.max(200, x))) - SUNNY_TUCK * (CREATURE_WALK[`creature_sunny_${slope}`]?.h ?? 0);
export { CREATURE_RATIO, CREATURE_FEET };
const creature = (id, x, feet, h, more = {}) => ({
  id, depth: 0.5, x: Math.round(x), y: +(feet - CREATURE_FEET * h).toFixed(1), w: Math.round(h * CREATURE_RATIO), h,
  image: 'creature/web/creature_frizzy', prop: true, tap: 'creature', creature: true, ...more,
});
// Layer 4: where it is depends on the pose (designer's four sketches, 2026-12-06 night, measured from them):
// arriving it stands on the rug at the hollow's mouth; warming up and drinking it sits on the stump by the fire;
// resting it curls up on the rug in front of the pillow. Sizes from the sketches too (a little smaller further back).
// Each spot: x = centre of the picture box, y = its bottom, h = its height (world units; the width follows).
// The startled pose stays wherever it was. (id: not 'creature', which layer 4's swap still hides, from the old stand-in.)
// (2026-12-07: the same spots in the bigger box; + Rainy's idles on the rug, from the designer's two sketches.
// The other poses borrow a spot: js/creature.js SPOT_OF; the reactions stay wherever it is.)
const SPOTS4 = {   // Rainy's, placed by the designer with the tool (#creaturetool, 2026-12-09); the default for every weather
  frizzy:    { x: 1522, y: 218, h: 236 },
  warm:      { x: 1478, y: 106, h: 255 },   // (2026-12-10) = RAINY4 below
  cup:       { x: 1501, y: 112, h: 260 },
  rest:      { x: 1491, y: 227, h: 225 },
  idle_flop: { x: 1475, y: 208, h: 254 },
  idle_cup:  { x: 1516, y: 244, h: 225 },
};
// Each weather can place any of its poses on its own (designer, 2026-12-09: Sunny's sprawl isn't Rainy's flop). A pose
// a weather doesn't list here uses SPOTS4, then the spot it borrows (js/creature.js SPOT_OF). Placed with #creaturetool.
// Rainy's spots, placed by the designer with #creaturetool (2026-12-10). Every weather uses these for the same poses
// (designer, 2026-12-10: so a change of weather never makes it jump to another place); a weather lists only its own poses.
const RAINY4 = {
  frizzy:     { x: 1522, y: 218, h: 236 },
  warm:       { x: 1478, y: 106, h: 255, flip: true },
  cup:        { x: 1501, y: 112, h: 260 },
  rest:       { x: 1491, y: 227, h: 225, flip: true },
  leaf:       { x: 1481, y: 219, h: 217 },
  idle_flop:  { x: 1475, y: 208, h: 254 },
  idle_cup:   { x: 1516, y: 244, h: 225 },
  idle_tail:  { x: 1475, y: 255, h: 225, rot: 1 },
  idle_watch: { x: 1510, y: 120, h: 236, flip: true },
};
// Sunny and Cloudy share these too (the light blanket, and their spots up in the tree)
const LIGHT4 = {
  leaf_light:    { x: 1503, y: 200, h: 251 },   // (2026-12-10, designer)
  cloudy_branch: { x: 1108, y: 256, h: 224 },   // up in the tree (Sunny and Cloudy climb it; 2026-12-10, designer)
  cloudy_crook:  { x: 1111, y: 275, h: 218, flip: true, rot: 2 },
};
export const SPOTS4_BY_WEATHER = {
  rainy: { ...RAINY4 },
  stormy: { ...RAINY4 },
  foggy: {   // placed by the designer with #creaturetool (2026-12-09)
    ...RAINY4,
    sleep_drool: { x: 1489, y: 199, h: 213, rot: 1 },   // (2026-12-10, designer)
  },
  cloudy: { ...RAINY4, ...LIGHT4 },
  sunny: {   // placed by the designer with #creaturetool (2026-12-09)
    ...RAINY4, ...LIGHT4,
    sunbathe: { x: 1458, y: -12, h: 288, flip: true },   // (2026-12-10, designer)
    flower:   { x: 1376, y: -77, h: 257 },
  },
};
// the poses each weather shows by the hollow (js/creature.js pose() and IDLE_SETS): the ones the tool lists
// + the blankets (2026-12-09, designer: resting under a different blanket by the weather; leaf = wrapped right up on the
// fire days, leaf_light = a light cover on Sunny and Cloudy). Placed now; resting under them comes with the pillow's path.
export const WEATHER_POSES = {
  rainy:  ['frizzy', 'warm', 'cup', 'rest', 'leaf', 'idle_flop', 'idle_cup', 'idle_tail', 'idle_watch'],
  stormy: ['frizzy', 'warm', 'cup', 'rest', 'leaf', 'idle_flop', 'idle_tail', 'idle_watch'],
  foggy:  ['rest', 'leaf', 'warm', 'cup', 'idle_flop', 'idle_cup', 'idle_tail', 'sleep_drool'],
  cloudy: ['idle_watch', 'idle_cup', 'idle_tail', 'cup', 'rest', 'leaf_light', 'cloudy_branch', 'cloudy_crook'],
  sunny:  ['sunbathe', 'flower', 'idle_watch', 'idle_cup', 'cup', 'rest', 'leaf_light', 'cloudy_branch', 'cloudy_crook'],
};
export const CREATURE_SPOTS_W = {}; // weather → pose → { x, y, w, h } (filled in below)
// (2026-12-09) every weather: the whole day is on layer 4 now, Sunny and Cloudy too (they had their own on the meadow / big tree)
const CREATURE4 = { ...creature('creature_fire', 0, 0, 0, { weather: 'sunny cloudy rainy stormy foggy' }), ...box(SPOTS4.frizzy), withPicture: true };

// What the basket holds (2026-12-07): the flowers gathered on a sunny day and the mushrooms on a cloudy one show
// inside it on every day after (Rainy: the basket is just a basket now, it tells the story). Hidden until then;
// js/stage.js setBasketFill(ids) shows them. `fill` = the object it stands for (weather:id in the state).
// Sizes and spots checked on a composite of the basket (flowers behind, mushrooms in front, all peeking over the rim).
// The flowers are 2× (designer, 2026-12-07; 3× was too big), and each is the same kind as the flower that was picked:
// the pictures listed here are placeholders, swapped for today's kinds once the meadow's clusters exist (below).
export const BASKET_FILL = [
  { id: 'bf_flower1', fill: 'sunny:flower1', image: 'flowers/daisy', ratio: 0.675, at: [72.6, 75.6, 3.0], rotate: -16 },
  { id: 'bf_flower2', fill: 'sunny:flower2', image: 'flowers/buttercup', ratio: 0.628, at: [74.0, 75.2, 3.0], rotate: 3 },
  { id: 'bf_flower3', fill: 'sunny:flower3', image: 'flowers/bellflower', ratio: 0.954, at: [75.7, 75.6, 3.0], rotate: 17 },
  { id: 'bf_mush1', fill: 'cloudy:mush1', image: 'ground/mushroom_cream', ratio: 0.455, at: [73.0, 74.4, 1.3], rotate: -12 },
  { id: 'bf_mush2', fill: 'cloudy:mush2', image: 'ground/mushroom_pair', ratio: 0.526, at: [74.9, 74.4, 1.4], rotate: 8 },
  { id: 'bf_mush3', fill: 'cloudy:mush3', image: 'ground/mushroom_terracotta', ratio: 0.837, at: [74.1, 74.6, 1.9], rotate: -4 },
]
function basketFill() {
  return BASKET_FILL.map((f) => obj(f.id, f.image, f.ratio, f.at, { rotate: f.rotate, fill: f.fill, weather: 'never' }));
}
// The birdhouse hangs from its rope (designer, 2026-12-09): it sways a little all the time and swings with a gust, never
// much (hangMax, degrees: Stormy's strong gusts mustn't throw it about). The bird on its perch sways with it, around the
// same point (hangFrom: the top of the rope, in world units).
const BIRDHOUSE = obj('birdhouse', 'birdhouse/web/birdhouse', 0.938, [73.5, 75, 9.4], { hang: true, hangMax: 1.6, tap: 'birdhouse' }); // tap (2026-12-10): a door
const BIRDHOUSE_BIRD = obj('birdhouse_bird', 'birds/flight/bird_chickadee_1', 1, [73.8, 74, 4],
  { flip: true, hang: true, hangMax: 1.6, hangFrom: { x: BIRDHOUSE.x, y: BIRDHOUSE.y + BIRDHOUSE.h } });
// back to front. `tap` = the object id in config/objects.js: a button over it in the scene (js/hotspots.js)
const BY_TREE = [
  ...treeWindows(), // on the trunk, behind everything else
  obj('rug', 'furniture/rug_green_x2', 2.398, [62, 84, 14.5]),
  obj('pillow', 'rainy/pillow_square_pink_x2', 1.035, [58, 77, 6.8], { tap: 'pillow' }), // (designer, 2026-12-09) 64.5 → 59.6: the three doors spread evenly, the pillow clear of the birdhouse // 67 → 64.5 (2026-12-06): too close to the basket, easy to tap the wrong one
  // THE BED (designer, 2026-12-11; interaction-guide §8): at night the pillow becomes the made bed, lying on the rug with
  // its pillow end where the pillow was; tapped, the sleeping creature swaps in. A paired state: both pictures share one
  // canvas (tools/bed_web.py), so they share this box. `night`: shown only at night / asleep (css/stage.css); the bed
  // carries the pillow's tap, so its button moves onto it.
  obj('bed', 'bed/web/bed_made', 2.128, [62, 82.5, 13.3], { tap: 'pillow', night: 'bed' }),
  obj('bed_sleep', 'bed/web/creature_bed_sleep', 2.128, [62, 82.5, 13.3], { night: 'sleep' }),
  // LEAF BED (designer's mockup, 2026-12-08, second pass). Stormy's fallen leaves go straight onto the rug in the
  // hollow and become a bed: every two leaves make one small bed of leaves, two of them side by side at most. A leaf
  // that's waiting for its pair lies loose on the rug, so every tap shows something at once (a portfolio piece: the
  // feedback has to be right there). Once there's a bed it's there in every weather (and on the meadow's small copy):
  // what you did on a restless day is waiting for you on a slow one. Never more than the two beds.
  // (Placed low and wide, just under the line where the creature sits, so the leaves show around and below it.)
  obj('leaf_bed_1', 'leaves/bed', 3.09, [59.6, 83.6, 8.8], { fill: 'bed:1' }),
  obj('leaf_bed_2', 'leaves/bed', 3.09, [66.6, 83.2, 8.4], { fill: 'bed:2', flip: true }),
  obj('leaf_loose_1', 'leaves/curled_amber', 1.261, [58.8, 83.4, 2.4], { fill: 'bed:loose1', rotate: -18 }),
  obj('leaf_loose_2', 'leaves/oak_rose', 0.873, [67.2, 83.0, 2.2], { fill: 'bed:loose2', rotate: 24 }),
  obj('leaf_loose_3', 'leaves/big_gold', 0.6, [63.3, 83.8, 1.9], { fill: 'bed:loose3', rotate: 70 }),
  // a small lantern on the rug, right of the pillow (designer's sketch, 2026-12-06): the hollow picture is shaded
  // as if lit from inside on the right, the opposite of the campfire's light; the lantern gives that shading
  // its own source. The unlit picture (no flame drawn): two flames on screen fought each other, so the light
  // comes out of it by code instead (js/fireglow.js). Only on the days with a campfire for now.
  // (later: a little further right, it was too close to the pillow — x 68.3 → 69.3; the shade tinted pale
  // yellow, home/lantern_warm = lantern_off with its shade recolored, so it reads as candlelight through paper)
  obj('lantern', 'home/lantern_warm', 0.516, [69.3, 79.8, 1.5], { weather: FIRE }),
  // the stump: the creature's seat by the fire now (designer's sketch, 2026-12-06 night). It used to be a little
  // table for the cup, behind the fire (57.0, 82.6, 5.6); the creature carries its own cup now.
  // (2026-12-07, third pass: a soft ellipse under it still read as floating) the shadow is drawn from the stump's
  // own bottom edge and sits inside the cutout (`contactImage`, tools/contact_shadow.py): it hugs the base line
  // (2026-12-09, designer) no stump seat any more: the creature sits on the ground by the fire to drink its tea and warm up.
  // Was: obj('stump_table', 'furniture/stump_b', 1.303, [60.5, 96.5, 6.5], …)
  // (2026-12-06) no cup on the table any more: the creature carries its own teacup (on its head), and drinking
  // is its reaction when you answer the campfire's small talk. Was:
  // obj('cup', 'smalltalk/mug_blue_a', 0.781, [56.7, 76.0, 2.5], { weather: 'cloudy rainy stormy foggy' }),
  // (2026-12-06 night) no stool: it wasn't used and the spot was crowded (designer). Was:
  // obj('stool', 'furniture/stool_legs', 1.058, [62.2, 84.0, 3.7]),
  // (2026-12-09, designer) the basket is gone: the birdhouse has its spot, and picked flowers will hang around the tree.
  // The birdhouse (2026-12-09): the door for reaching out. It hangs from a short rope on the right root, where the basket
  // was. A friend lives here (decision-log §2). Not a button yet: its path comes next. Placed from the designer's
  // phone mockup (2026-12-09): higher, on the root beside the hollow.
  BIRDHOUSE,
  // the friend who lives there: one of the paper birds, standing on the little board under the door (first version: no
  // cut-out doorway, it just stands on the perch; designer 2026-12-09). Facing into the scene.
  // (designer, 2026-12-10) off: no bird on the birdhouse at the start. Kept for when the path's ending is decided.
  // BIRDHOUSE_BIRD,
  // (2026-12-09, designer's layout) a red mailbox on a post, standing left of the hollow; closed, flag up: letters waiting.
  // Was the wall mailbox on the trunk: obj('mailbox', 'rainy/mailbox_wall_x2', 1.100, [43.0, 69.5, 8.1], { tap: 'mailbox' })
  // Placed from the designer's phone mockup (2026-12-09): higher, its box level with the hollow's rim.
  // The flag is its own cutout (tools/mailbox_flag.py) so code can raise and lower it: it turns around its knob
  // (pivot 60% across, 33.8% down the picture). Up = letters waiting; down once the mailbox is empty.
  obj('mailbox', 'mailbox/web/mailbox_closed', 0.804, [46, 62.5, 6.8], { tap: 'mailbox' }), // (2026-12-09) placed by the designer's guide boxes on the phone mockup
  obj('mailbox_flag', 'mailbox/web/mailbox_flag', 0.804, [46, 63, 6.8], { pivot: '60% 33.8%' }),
  // no campfire on Sunny / Cloudy days (designer, 2026-12-06)
  // tap: 'fire' (2026-12-06): tapping the campfire opens the small talk. No sparkle, no extra effect: the
  // flames already move, which is enough to invite a tap (designer). See js/steps/talk.js.
  obj('fire_base', 'campfire/base_stones_x2', 1.544, [53, 98, 13.8], { weather: FIRE, tap: 'fire', contactImage: 'objects/campfire/base_stones_x2_contact' }), // (2026-12-10) brushstroke base; was campfire_old, 1.715
  // (2026-12-09, designer) on the days with no fire the ring of stones and wood stays, only the flames go. Not a button
  // there (the fire's small talk is for fire days).
  obj('fire_base_cold', 'campfire/base_stones_x2', 1.544, [53, 98, 13.8], { weather: 'sunny cloudy', contactImage: 'objects/campfire/base_stones_x2_contact' }),
  // stop-motion: the three flame pictures take turns (heights relative to flame_1; same width, bottoms lined up)
  // (2026-12-10) brushstroke flames: one canvas for all three (281 × 351), bottoms and bottom widths matched, so every frame is 1
  obj('fire_flame', 'campfire/flame_1', 0.801, [53, 88, 5.3],
    { weather: FIRE, tap: 'fire', frames: [['objects/campfire/flame_2', 1], ['objects/campfire/flame_3', 1]] }),
  CREATURE4, // in front of the fire (on the stump it sits nearer than the fire), behind the twigs
  ...twigs(),
  ...groundLeaves(),
  ...(stoneStackAt(), groundStones()),
  ...treeMushrooms(),
];

// LAYER 4 STROLL (designer, 2026-12-11): on Sunny and Cloudy it walks about on the grass in front of the hollow
// (js/creature.js, STROLL). Along a lane in front of the fire ring and the roots: it may pass in front of the ring but
// never stops there; its left and right ends follow what the screen shows, so it never walks off. World units; `y` is
// the bottom of its picture box, as in the spots above.
const FIRE4 = BY_TREE.find((l) => l.id === 'fire_base');
export const WALK4 = {
  y: PORTRAIT ? [-50, 20] : [15, 50],
  bottomMargin: PORTRAIT ? 160 : 10, // at least this far above the screen's bottom edge (phones: clear of the flowers)
  margin: 30,                        // and this far in from the left and right edges
  fire: [FIRE4.x - FIRE4.w / 2, FIRE4.x + FIRE4.w / 2],
};
// The meadow copy: undo the closer looks of the big tree and of layer 4 (each scales the picture's plane
// by its viewScale around its viewFocus; y measured from the top here, as the browser does).
function onMeadow(l) {
  let x = l.x, top = WORLD.h - l.y, k = 1;
  for (const v of [scenes.outside, scenes.tree]) {           // undo the last look first
    const ox = v.viewFocus.x, oy = WORLD.h - v.viewFocus.y;
    x = (x - ox) / v.viewScale + ox;
    top = (top - oy) / v.viewScale + oy;
    k *= v.viewScale;
  }
  // The small copies are buttons too (2026-12-07): Cloudy stops at the big tree, where they're the ones you tap.
  // Only the ones Cloudy uses keep their `tap` (mailbox, pillow, mushrooms); on layer 4 those copies are hidden once
  // the big ones take over, and js/stage.js tapPapers skips hidden cutouts. The creature's copy stays a picture
  // (Cloudy has its own creature_cloudy), and so do the twigs and the fire (no copies to toss or tap by mistake).
  const { withPicture, ...rest } = l;
  if (l.creature || (l.weather && !l.weather.split(' ').includes('cloudy'))) delete rest.tap; // only what Cloudy uses
  return { ...rest, id: `m_${l.id}`, x: +x.toFixed(2), y: +(WORLD.h - top).toFixed(2), w: +(l.w / k).toFixed(2), h: +(l.h / k).toFixed(2) };
}
{
  const m = scenes.meadow.layers, at = m.findIndex((l) => l.id === 'art_hd') + 1;
  const bushes = meadowClusters();
  const front4 = frontClusters4(); // after the meadow's: these carry today's tappable flowers (TAP_KIND)
  // the basket's flowers: the same kind (and facing) as today's tappable flowers, so the one you picked is the one inside
  for (const l of BY_TREE) {
    const f = l.fill?.startsWith('sunny:') && TAP_KIND[l.fill.slice(6)];
    if (!f) continue;
    l.image = `objects/flowers/${f.name}`;
    l.h = Math.round(l.w / FLOWER[f.name]);
    l.flip = f.flip;
  }
  m.splice(m.findIndex((l) => l.id === 'hill_arc'), 0, ...bushes.back);      // behind the middle slope's edge
  m.splice(m.findIndex((l) => l.id === 'ground_wave'), 0, ...bushes.front); // behind the front slope's edge
  // Sunny: the creature roams the two slopes in front (designer, 2026-12-06 night: on a sunny day it's active,
  // wandering, stopping to play with a flower or lie in the sun; js/creature.js walks it). One cutout per slope,
  // each behind its slope's edge like the bushes; only the one it's on shows. It starts on the front slope, on the
  // far side from the front flower cluster. Heights: the middle slope is farther away, so smaller (like its flowers).
  {
    const fx = bushes.frontX;
    const x = PORTRAIT ? (fx >= 1200 ? 1085 : 1300) : (fx > 1200 ? 900 : 1500);
    const on = { weather: 'sunny', image: 'creature/web/creature_sunny' };
    for (const [slope, depth, h] of [['ground_wave', 0.66, PORTRAIT ? 213 : 263], ['hill_arc', 0.58, PORTRAIT ? 150 : 188]]) {
      const id = `creature_sunny_${slope}`;
      m.splice(m.findIndex((l) => l.id === slope), 0,
        creature(id, x, crestAt(slope, x) - SUNNY_TUCK * h, h, { ...on, depth, ...(slope === 'ground_wave' ? { enter: 'rise', delay: 0.5 } : {}) }));
      CREATURE_WALK[id] = { slope, h, start: slope === 'ground_wave' ? x : null };
    }
  }
  m.splice(at, 0, ...BY_TREE.map(onMeadow));                  // on the meadow picture, under the hills in front
  // Cloudy stops at the big tree: there the creature by the tree is a button too (the small copies aren't)
  // Cloudy stops at the big tree: there the creature is out on the lawn in front of the tree, every pose (designer,
  // 2026-12-07: a nicer day, it comes out to roll in the grass). On the picture's plane, in front of the tree; clear
  // of the line of text at the bottom (desktop: left of it; phones: above it). A button, like the others.
  // (2026-12-07: bigger than by the hollow, it's nearer the camera: 105 → 170 → 140, designer: 170 was too big.)
  // It doesn't stay in one place: each time it switches to something else it moves to another of these spots on the
  // lawn (CREATURE_ROAM, js/creature.js), all clear of the line of text, the tree's objects and the screen's edges.
  const roam = CREATURE_ROAM.creature_cloudy = (PORTRAIT
    ? [[1122, 120], [1208, 133], [1290, 120], [1204, 88]]        // feet [x, y], world units
    : [[962, 254], [1031, 249], [1380, 257], [1440, 252]]).map(([x, feet]) => ({ x, y: +(feet - CREATURE_FEET * 140).toFixed(1) }));
  // (2026-12-08, designer: Cloudy felt too idle) now and then it's up in the tree instead, set down there like any
  // other spot (paper theatre: no climbing): sitting on the long branch to the left, leaning in the fork, draped over
  // the arched branch at the top (its back half cut off in the picture: hidden behind the trunk). Placed from the
  // designer's own mockup on a phone (2026-12-08); the tree is the same in every screen
  // shape, so one set of spots (world units), checked on a phone (390 × 844) and a laptop (1280 × 800): clear of the
  // hanging clouds (the fork is next to one). Farther back than the lawn, so smaller (lawn: 140); the branch and the
  // draped one a touch smaller again after a line-up (designer, 2026-12-08), each shrunk around where it touches the wood.
  CREATURE_TREE.creature_cloudy = [
    { pose: 'cloudy_branch', ...box({ x: 1081, y: 424, h: 92 }) },
    { pose: 'cloudy_crook', ...box({ x: 1209, y: 515, h: 74 }) },
  ];
  m.splice(at + BY_TREE.length, 0,
    creature('creature_cloudy', roam[0].x, roam[0].y + CREATURE_FEET * 140, 140, { weather: 'cloudy', image: 'creature/web/creature_idle_watch' }));
  // CLOUDY'S FOREGROUND (designer's mockup, 2026-12-08: the lawn in front of the big tree looked empty). Watercolor
  // bushes and grass clumps along the bottom edge, in front of the tree, its objects and the creature (designer: the
  // creature stays behind the foreground). Placed in what each screen shape sees of the big tree (phones: x ≈ 1024–1377, the
  // bottom edge at y ≈ 6–52; 4:3 to wide landscape: x ≈ 842–1528, the bottom at y ≈ 210–237), clear of the creature's
  // spots on the lawn and the line of text. On the picture's plane, so on the way in they're simply small bushes on
  // the lawn that grow with the tree. Cloudy only. The bushes stay still; the grass clumps sway (and answer the gusts).
  // Pictures: the ~330 px cutouts for now (soft this big on a phone): 4× versions to come.
  {
    const fg = (id, name, ratio, x, y, w, more = {}) =>
      ({ id, depth: 0.5, x, y, w, h: Math.round(w / ratio), image: `objects/ground/${name}`, weather: 'cloudy', prop: true, ...more });
    const CLUMP = { grass_clump_wide: 2.514, grass_clump_blue: 1.954 };
    const front = PORTRAIT ? [
      fg('fg3_clump_r', 'grass_clump_wide', CLUMP.grass_clump_wide, 1235, 30, 270, { sway: true }),
      fg('fg3_clump_l', 'grass_clump_blue', CLUMP.grass_clump_blue, 1040, 40, 150, { sway: true }),
      fg('fg3_bush_l', 'bush_bluegreen', BUSH.bush_bluegreen, 1090, -6, 310),
      fg('fg3_bush_r', 'bush_olive_wide', BUSH.bush_olive_wide, 1345, -14, 430),
    ] : [
      fg('fg3_clump_l', 'grass_clump_blue', CLUMP.grass_clump_blue, 1000, 205, 150, { sway: true }),
      fg('fg3_clump_r', 'grass_clump_wide', CLUMP.grass_clump_wide, 1380, 212, 200, { sway: true }),
      fg('fg3_bush_l', 'bush_bluegreen', BUSH.bush_bluegreen, 860, 172, 340),
      fg('fg3_bush_r', 'bush_olive_wide', BUSH.bush_olive_wide, 1505, 166, 380),
    ];
    // (2026-12-08, designer: no small grass out on the middle of the lawn: it cut into the creature. Back to front:
    // the creature → the grass clumps → the bushes; everything in the foreground stands in front of the creature.)
    m.splice(at + BY_TREE.length + 1, 0, ...front.filter((l) => l.id.includes('clump')), ...front.filter((l) => l.id.includes('bush')));
  }
  // where each creature cutout goes for each pose (js/creature.js moves it when the pose changes)
  for (const [pose, spot] of Object.entries(SPOTS4)) {
    const big = { ...CREATURE4, ...box(spot) };
    (CREATURE_SPOTS.creature_fire ??= {})[pose] = big;
    (CREATURE_SPOTS.m_creature_fire ??= {})[pose] = onMeadow(big);
  }
  for (const [w, list] of Object.entries(SPOTS4_BY_WEATHER)) {
    CREATURE_SPOTS_W[w] = {};
    // `flip: true` in a spot = that pose faces the other way there; `rot` = turned this many degrees (#creaturetool)
    for (const [pose, spot] of Object.entries(list)) CREATURE_SPOTS_W[w][pose] = { ...CREATURE4, ...box(spot), spotFlip: !!spot.flip, spotRot: spot.rot ?? 0 };
  }
  const ex = scenes.outside.extra, after = ex.findIndex((l) => l.id === 'root_left') + 1;
  ex.splice(after, 0, ...BY_TREE);                            // layer 4: in front of its picture and roots
  // the front-corner grass stands in front of everything on the ground (designer, 2026-12-08: Foggy's stones behind it)
  {
    const fronts = ex.filter((l) => /^grass_c\d/.test(l.id));
    fronts.forEach((l) => { l.z = 100; }); // and above the stacked stones, which are lifted with a z-index (js/stage.js)
    fronts.forEach((l) => ex.splice(ex.indexOf(l), 1));
    ex.splice(ex.indexOf(BY_TREE[BY_TREE.length - 1]) + 1, 0, ...fronts);
  }
  scenes.outside.replace.hide.push(...BY_TREE.map((l) => `m_${l.id}`)); // the small ones fade out as the big ones fade in
  // (2026-12-09) Sunny's and Cloudy's own pieces on the meadow / big tree (the flower clusters, their creatures, Cloudy's
  // foreground and clouds) are seen on the way in; on layer 4 they fade out with the meadow picture
  scenes.outside.replace.hide.push(...m.filter((l) => l.weather && /\b(sunny|cloudy)\b/.test(l.weather) && !l.id.startsWith('m_')).map((l) => l.id));
  // layer 4's front edge (bushes, and Sunny's flowers): in front of everything on the ground, behind the front-corner grass
  ex.splice(ex.indexOf(BY_TREE[BY_TREE.length - 1]) + 1, 0, ...front4);
}

scenes.tree.layers = scenes.meadow.layers;
// Outside the hollow too: the meadow's cutouts, plus its own picture and clouds (`extra`).
scenes.outside.layers = scenes.meadow.layers;

// ---------- LAYER 4 KEEPS ONLY WHAT THIS SCREEN CAN SEE (designer, 2026-12-09) ----------
// 1. The meadow's grass on its two front slopes (grass_a*, grass_w*) is seen on the way in; on layer 4 it's enlarged
//    3.6× and its tips poked up at the bottom of the screen (a pale green blade at the bottom right on desktop). It
//    fades out with the meadow picture now.
scenes.outside.replace.hide.push(...scenes.meadow.layers.filter((l) => /^grass_[aw]\d/.test(l.id)).map((l) => l.id));
scenes.outside.replace.hide.push('hills_light'); // (2026-12-10) layer 4 has its own mountains (hills4)
// 2. Layer 4's own grass and roots that fall wholly outside what this screen shape shows aren't made at all
//    (decided when the page loads, like the twigs). What each shape sees, in layer 4's units (measured 2026-12-09):
//    portrait x 996–1774; 16:10 and wider about 412–2012 (up to 323–2101); 4:3 about 603–1937.
if (typeof innerWidth !== 'undefined') {
  const s0 = Math.max(innerHeight / WORLD.h, innerWidth / WORLD.w);
  const [v0, v1] = PORTRAIT ? [996, 1774]
    : (() => { const half = innerWidth / s0 / 2, c = innerWidth / innerHeight >= 1.5 ? 1212 : 1270; return [c - half, c + half]; })();
  const MARGIN = 10; // a little room for the camera's idle drift
  // (on the picture's plane and the floor's, which move with it; the hanging clouds sit nearer and drift further, so they stay)
  const optional = (l) => l.depth <= 0.5 && /^(grass_|root_left$)/.test(l.id);
  scenes.outside.extra = scenes.outside.extra.filter((l) => !optional(l) || (l.x + l.w / 2 > v0 - MARGIN && l.x - l.w / 2 < v1 + MARGIN));
}
