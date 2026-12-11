// The world behind the UI: the weather (sky + particles) and the paper scenes in front of it.
//
// Scenes come from config/scenes.js. One camera system serves everything that moves between
// layers — the intro push-in, zooming in/out, and this weekend's meadow → outside move:
//   goTo(id)       – move to any scene, in or out, one layer at a time
//   zoomStep(±1)   – one layer in (+1) or out (−1); what the zoom buttons, wheel and pinch will call (P2)
//   showScene(id)  – after check-in: fade in at the planet, then step in to `id` and stay there
//   hideScene()    – fade the world out (during check-in the weather has the whole screen)
//
// Two ways to go in (set per scene in `push`, see config/scenes.js):
//   zoom – push until the next scene's layout lines up exactly, then swap with no cut
//   cut  – push into a cutout until its color fills the screen, swap, let the next scene settle in
// Going out plays the same move backwards. With "Reduce motion": a short fade instead.

import { weathers } from '../config/weathers.js';
import { scenes, order, WORLD, STONE_STACK } from '../config/scenes.js';
import { reducedMotion } from './motion.js';
import { setEffect, paintBand, setLight, setGlass } from './particles.js';
import { cam, distance, setPlanes, render, startCamera, stopCamera, onRender, setMainAlpha } from './camera.js';

// Flicker test switches, from the address: index.html#step=offer&weather=rainy&t=noband,late
//   noband  – no cloud band / fog band on layer 4      nofloor – no floor slopes on layer 4
//   nodrop  – no clouds / branch dropping in on layer 4        late    – swap the picture only once the camera stops
//   nofx    – no weather animation (sky color only)    nohd    – no high-res meadow tile
//   nocull  – never hide cutouts that left the screen  keep    – keep the faded-out meadow picture (not hidden)
//   fullfx  – weather drawn every frame during the push too
//   nograss – no grass cutouts at all (2026-12-05 late: ≈30 small layers added after the flicker was fixed)
//   noroot  – no root / root shadow cutouts on layer 4 (added after the fix too)
//   nowc    – cutout pictures without `will-change` (Chrome-only flicker test, 2026-12-06: Safari doesn't flicker)
//   nocovered – keep the cutouts a layer lists as `covered` (config/scenes.js) instead of hiding them
// Each turns one suspect off, to find which one makes the hills flicker. Nothing changes without `t=`.
const TEST = new Set((new URLSearchParams(location.hash.slice(1)).get('t') || '').split(',').filter(Boolean));
const testDrops = (l) =>
  (TEST.has('noband') && l.band) || (TEST.has('nofloor') && l.id?.startsWith('floor_')) ||
  (TEST.has('nodrop') && (l.id?.startsWith('cloud4_') || l.id === 'shelter_branch')) || (TEST.has('nohd') && l.id === 'art_hd') ||
  (TEST.has('nograss') && l.image?.startsWith('props/grass/')) || (TEST.has('noroot') && l.image?.startsWith('props/root')) ||
  (TEST.has('noprops') && l.prop) || (TEST.has('noclouds') && l.ownString);
// a scene's own pieces; weather-only pieces (the bands) only for the weather on screen
// `weather` may list several, e.g. 'rainy stormy foggy' (the campfire)
const extrasOf = (sc) => (sc.extra ?? []).filter((l) => !testDrops(l) && (!l.weather || l.weather.split(' ').includes(document.getElementById('stage').dataset.weather)));
const layersOf = (sc) => sc.layers.filter((l) => !testDrops(l));

// The picture a cutout shows. Grass slopes marked `wet: true` show the weather's version on Rainy,
// Stormy and Foggy days (`ground` in config/weathers.js → props/hill_arc_wet.webp …): separate pictures
// made in test-wet.html, never a live filter (filters flicker on the push). 2026-12-06.
const groundOf = () => weathers.find((w) => w.id === document.getElementById('stage').dataset.weather)?.ground;
function srcOf(l) {
  const base = l.image.includes('/') ? `assets/${l.image}` : `assets/placeholder/${l.image}`;
  const g = l.wet && groundOf();
  return `${base}${g ? `_${g}` : ''}.webp`;
}
// The same, for a weather that isn't on screen yet (changeWeatherHere decodes the new slopes before it flips).
function srcIn(l, wid) {
  const base = l.image.includes('/') ? `assets/${l.image}` : `assets/placeholder/${l.image}`;
  const g = l.wet && weathers.find((w) => w.id === wid)?.ground;
  return `${base}${g ? `_${g}` : ''}.webp`;
}
if (TEST.size) console.info('[flicker test] off:', [...TEST].join(', '));
if (TEST.has('nowc')) document.documentElement.classList.add('t-nowc');

const stage = document.getElementById('stage');
const sceneEl = document.getElementById('scene');
const cover = document.getElementById('cover');
const world = document.createElement('div');
world.className = 'world';
world.style.width = `${WORLD.w}px`;
world.style.height = `${WORLD.h}px`;
sceneEl.appendChild(world);

// The overlap layer: while two layers cross-fade, the other scene sits here, on top of the main one.
// The outer box copies the main scene's camera move every frame; the inner box adds how the other
// scene relates to it (e.g. 1 / 2.098 smaller before a zoom's swap).
const ghost = document.createElement('div');
ghost.className = 'ghost';
const ghostInner = document.createElement('div');
ghostInner.className = 'ghost-inner';
ghost.appendChild(ghostInner);
world.appendChild(ghost);
let ghostOn = false;
// Going in, cutouts only ever move outward, so each one is hidden as soon as it has left the screen
// (checked every 3rd frame) — one at a time, instead of all of them at once at a swap, which changed
// many of the browser's layers in a single frame and made the hills behind blink.
let cullTick = 0;
onRender(() => {
  if (journey && !TEST.has('nocull') && !(cullTick++ % 3)) cullOffscreen();
});
onRender(() => {
  if (!ghostOn) return;
  const plane = mainPlane();
  if (!plane) return;
  ghost.style.transform = plane.style.transform;
  ghost.style.transformOrigin = plane.style.transformOrigin;
});

// The plane holding the current scene's main cutout (the one its push is measured on).
function mainPlane() {
  const sc = current && scenes[current];
  const l = sc && sc.push && sc.layers.find((x) => x.id === sc.push.layer);
  return (l && world.querySelector(`:scope > .plane[data-depth="${l.depth}"]`)) || world.querySelector(':scope > .plane');
}

// ---------- pictures: fetched early, decoded per weather (2026-12-07 performance pass) ----------
// Every picture is fetched as soon as the page starts (bytes only: a picture is decoded when it's drawn or
// asked to). Decoding ALL of them up front held about 150 MB of bitmaps (plus the wet set), more than a
// phone likes; under memory pressure the browser drops tiles and the scene stutters. Now only the pictures
// the chosen weather can show are decoded and held: the planet, every layer on the way to the weather's
// scene (they share the meadow's cutouts), with this weather's slopes (wet or dry) and its own extras.
// The previous weather's set is let go. showScene waits (briefly) for the set before the push starts, so the
// push still builds with pictures that are ready (decision log: decode before the move).
const allSrcs = (l) => {
  const out = [];
  if (l.image) out.push(srcOf(l));
  if (l.contactImage) out.push(srcOf({ image: l.contactImage }));
  for (const [path] of l.frames ?? []) out.push(`assets/${path}.webp`);
  return out;
};
const fetched = new Map(); // src → Image (keeps the request alive; not decoded)
function fetchPic(src, high = false) {
  if (fetched.has(src)) return fetched.get(src);
  const img = new Image();
  if (high) img.fetchPriority = 'high';
  img.src = src;
  fetched.set(src, img);
  return img;
}
// the planet first (the push always starts there), everything else once the page has loaded (the opening
// logo's picture goes first, see index.html)
for (const l of scenes[order[0]].layers) allSrcs(l).forEach((src) => fetchPic(src, true));
const fetchRest = () => {
  for (const sc of Object.values(scenes)) for (const l of [...layersOf(sc), ...(sc.extra ?? [])]) allSrcs(l).forEach((src) => fetchPic(src));
};
if (document.readyState === 'complete') fetchRest(); else addEventListener('load', fetchRest, { once: true });

const preloaded = []; // the weather bands' pictures (small, painted here): kept for good
let held = new Map();  // src → decode promise, for the weather on screen
let holdTimer = 0;
// The pictures weather `wid` can show (no weather yet: just the planet).
function srcsFor(wid) {
  const w = weathers.find((x) => x.id === wid);
  const upTo = w && order.includes(w.scene) ? order.indexOf(w.scene) : 0;
  const srcs = new Set();
  for (let i = 0; i <= upTo; i++) {
    const sc = scenes[order[i]];
    // extrasOf already keeps only this weather's own pieces; srcOf picks this weather's slopes
    for (const l of [...layersOf(sc), ...extrasOf(sc)]) allSrcs(l).forEach((src) => srcs.add(src));
  }
  return srcs;
}
function holdNow() {
  clearTimeout(holdTimer);
  const next = new Map();
  for (const src of srcsFor(stage.dataset.weather)) {
    next.set(src, held.get(src) ?? (() => { const img = fetchPic(src, true); return { img, ready: img.decode ? img.decode().catch(() => {}) : Promise.resolve() }; })());
  }
  held = next; // the rest is let go: the browser may free those bitmaps
}
// Browsing the weathers changes it often: hold a moment after the sky settles.
function holdSoon() {
  clearTimeout(holdTimer);
  holdTimer = setTimeout(holdNow, 400);
}
// For the push: everything held for this weather is decoded, or `ms` has passed (never stall the push).
function picturesReady(ms = 1500) {
  holdNow();
  const all = Promise.all([...held.values()].map((h) => h.ready));
  return Promise.race([all, new Promise((r) => setTimeout(r, ms))]);
}
holdNow();

// Cutouts already made (built earlier, or warmed extras) switch to the new weather's slopes. The weather
// only changes while the world is hidden (choosing the weather), never while the camera moves.
function refreshGround() {
  const fix = (root) => root.querySelectorAll('img[data-wet]').forEach((img) => {
    const src = srcOf(img._layer);
    if (img.getAttribute('src') !== src) img.src = src;
  });
  fix(document);
  warm.forEach((p) => fix(p));
}

// The weather bands (layer 4's cloud banks and fog) are painted once, ahead of time, while the page
// is idle — painting them when layer 4 arrives would land in the middle of the camera move.
// They're turned into ordinary pictures (a blob URL for an <img>), like every other cutout: a canvas
// is a different kind of layer for the browser, and it flickered next to the hills.
const bandUrl = new Map(); // id → Promise of a blob URL
// every weather's bands, not only the weather on screen (2026-12-07 performance pass: the bands of weathers not yet
// chosen were skipped, so a rainy band was painted on the spot, mid-push, ~0.3 s on a laptop)
const bandLayers = () => Object.values(scenes).flatMap((sc) => (sc.extra ?? []).filter((l) => l.band && !testDrops(l)));
function paintOne(l) {
  if (bandUrl.has(l.id)) return;
  bandUrl.set(l.id, new Promise((res) => paintBand(l.band, l.w, l.h).toBlob((b) => {
    const url = URL.createObjectURL(b);
    const img = new Image();
    img.src = url;
    img.decode?.().catch(() => {});
    preloaded.push(img);
    res(url);
  }, 'image/png')));
}
// One band per idle moment, not all of them in one go (2026-12-07: together they held up the page ~0.3 s on a
// laptop, during the weather check-in, where a swipe could land on it).
const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 300));
function paintBandsSoon() {
  const next = bandLayers().find((l) => !bandUrl.has(l.id));
  if (!next) return;
  idle(() => { paintOne(next); paintBandsSoon(); }, { timeout: 1500 });
}
// Started by js/main.js once the opening logo is done or skipped (2026-12-10): on phones the bands, painted
// during the logo's 2 s of writing, made it stutter (each ~100 ms on a laptop, several times that on a phone).
// They're only needed when the camera reaches layer 4, and one not painted yet is painted on the spot there.
let bandsStarted = false;
export function startBandPainting() {
  if (bandsStarted) return;
  bandsStarted = true;
  paintBandsSoon();
}

const DEFAULT_SKY = '#2b3e72'; // before a weather is chosen: the pre-dawn sky (the gradient itself is css/stage.css .stage::before; designer, 2026-12-07)
const PULL_BACK = -0.4; // how far the camera backs away when a cut goes outward
let current = null;     // id of the scene that's built
let visible = false;
let busy = false;       // true while a transition runs (extra zoom requests are ignored)
let journey = null;     // the running continuous push (so it can be stopped)
let wanted = null;      // a scene asked for mid-transition (e.g. the weather changed again); visited next
const listeners = new Set();

// ---------- weather ----------

export function showWeather(weatherId) {
  const w = weathers.find((x) => x.id === weatherId);
  window.gsap.to(stage, {
    '--sky': w ? w.sky : DEFAULT_SKY,
    duration: reducedMotion() ? 0 : 0.8,
    ease: 'sine.inOut',
  });
  window.gsap.to('#dim', { opacity: w?.dim ?? 0, duration: reducedMotion() ? 0 : 0.8, ease: 'sine.inOut' });
  // the near layer's blend (w.blend) is set by setEffect, so the old weather's still keeps the old one
  stage.dataset.weather = w ? w.id : '';
  refreshGround();
  // changing the weather in place: the new set is held once the fade is over (changeWeatherHere), not in the middle of it
  if (!changing) holdSoon();
  setEffect(TEST.has('nofx') ? null : w?.effect, w ?? {});
}

// ---------- fitting the scene box to the screen ----------
// As in the layout: the box fills the screen's height, centered and anchored to the bottom.
// Phones crop the sides (they see the middle ≈ 464 units); wide screens see more.

// A scene may ask narrow screens to look at another spot than the middle (`frame`, e.g. the hollow on
// layer 4): the box slides sideways so that spot is centered. Phones get the full slide, desktop none,
// tablets in between.
//
// PHONES PULL BACK (decision log, "手機鏡頭拉遠", 2026-12-06): a scene's `band` is the stretch with the things
// you can tap ({ x0, x1, y0, y1 } in world units, y from the bottom). On narrow screens the box zooms out
// until the band's width fits, and lifts so the band sits above the bottom card (BAND_RESERVE of the screen
// height is kept for the card; the ground pieces reach below the scene, so the card covers grass).
// The space above is the weather's sky. Desktop doesn't change.
//   pan = { x: the spot looked at (world units), k: zoom-out (1 = none), lift: px the box is raised }
// Pushes animate all three together.
const BAND_RESERVE = 0.34; // bottom share of a phone screen kept for the card
const BAND_TOP = 0.06;     // and a little air at the top
const pan = { x: WORLD.w / 2, k: 1, lift: 0 };
const baseScale = () => Math.max(innerHeight / WORLD.h, innerWidth / WORLD.w);
// The lowest edge of a scene's ground, in scene-box units from the top, as it sits in this scene's own look
// (a "view" scene is the meadow seen closer: each plane carries those closer looks, see viewLook).
// Only the full-width ground strips count (`wet: true`, wider than the world), not ones hidden once
// stopped (`covered`), and of those the front-most (layer 4: its own floor, in front of the meadow's hills). Phones use it so the camera never shows the sky's colour below the grass.
const GROUND_SLACK = 45; // units: the floor picture's soft bottom edge (≈33) + the idle drift moving planes a few px
function groundBottom(sc) {
  const id = Object.keys(scenes).find((k) => scenes[k] === sc);
  if (!id) return null;
  const { chain } = viewChain(id);
  let low = null, front = -1;
  const own = new Set(extrasOf(sc)); // the scene's own pieces: in its own coordinates, no closer look
  for (const l of [...layersOf(sc), ...own]) {
    if (!l.wet || l.w < WORLD.w || sc.covered?.includes(l.id)) continue;
    const D = distance(l.depth);
    let c = 1, ty = 0;
    if (!own.has(l)) for (const vid of chain) {
      const { scale: b, oy } = viewLook(vid, D);
      c *= b;
      ty = b * ty + (1 - b) * oy;
    }
    const y = c * (WORLD.h - l.y) + ty;
    // the front-most strip is the one you see at the bottom (what's below it shows through as a "hole")
    if (low === null || l.depth > front || (l.depth === front && y > low)) { low = y; front = l.depth; }
  }
  return low;
}

function frameOf(sc) {
  const W = innerWidth, H = innerHeight, s0 = baseScale();
  const half = W / s0 / 2; // half the width the screen sees, in world units
  const amount = Math.min(1, Math.max(0, (800 - half) / 400)); // phone (≈230) → 1, desktop (≥800) → 0
  const b = TEST.has('nopull') ? null : sc?.band; // #t=nopull: no phone pull-back
  if (!b) {
    const fx = sc?.frame ? sc.frame.x : WORLD.w / 2;
    return { x: WORLD.w / 2 + (fx - WORLD.w / 2) * amount, k: 1, lift: 0 };
  }
  // zoom out until the band is as wide as the screen (never zoom in), and tall enough to fit above the card
  let k = Math.min(1, W / s0 / (b.x1 - b.x0));
  k = Math.min(k, (H * (1 - BAND_RESERVE - BAND_TOP)) / ((b.y1 - b.y0) * s0));
  // `zoom`: a little closer than "the band just fits" (layer 4, 2026-12-06: so the picture's cut top edge
  // and the floor's bottom edge both leave the screen); `keep: 'right'` crops only the left side then
  if (b.zoom) k = Math.min(1, k * b.zoom);
  const s = s0 * k;
  // `cx`: the spot to look at, when the things you tap aren't centred in the band (layer 4, 2026-12-07)
  const cx = b.cx ?? (b.keep === 'right' ? b.x1 - W / s / 2 : (b.x0 + b.x1) / 2);
  let lift = Math.max(0, H * BAND_RESERVE - b.y0 * s); // the band's bottom lands just above the card
  const kk = 1 + (k - 1) * amount;
  lift *= amount;
  // (2026-12-06, phone test) never lift the ground's bottom edge above the screen's: same zoom, the camera
  // just sits lower, so the grass reaches the bottom of the screen (no strip of sky colour under it).
  const g = groundBottom(sc);
  if (g !== null) lift = Math.min(lift, s0 * kk * (g - GROUND_SLACK - WORLD.h));
  return {
    x: WORLD.w / 2 + (cx - WORLD.w / 2) * amount,
    k: kk,
    lift,
  };
}
function fit() {
  const W = innerWidth;
  const H = innerHeight;
  const s = baseScale() * pan.k;
  world.style.transform = `translate(${(W - WORLD.w * s) / 2 + (WORLD.w / 2 - pan.x) * s}px, ${H - WORLD.h * s - pan.lift}px) scale(${s})`;
}
function setPan(f) { Object.assign(pan, f); fit(); }
const samePan = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.k - b.k) < 0.001 && Math.abs(a.lift - b.lift) < 0.5;
addEventListener('resize', () => { if (current) Object.assign(pan, frameOf(scenes[current])); fit(); });
fit();

// ---------- building a scene ----------

const SHAPES = {
  rect: '6px',
  round: '50%',
  mound: '50% 50% 0 0 / 100% 100% 0 0',
  plateau: '14% 14% 0 0 / 100% 100% 0 0',
  blob: '46% 54% 40% 42% / 58% 52% 40% 38%',
  arch: '50% 50% 8px 8px / 40% 40% 8px 8px',
};

// Make the planes and cutouts of scene `id` inside `into` (the main scene box, or the overlap layer).
// ---------- puppet-theatre entrances ----------
const RISE = 1.2; // seconds for a piece to be pushed up into place
const DROP = 1.1; // seconds for a cloud to drop in on its string

// Play a piece's entrance, `elapsed` seconds in (0 = from the start).
function enterPiece(p, l, elapsed) {
  const gsap = window.gsap;
  const tl = gsap.timeline({ delay: 0 });
  if (l.enter === 'rise') {
    // from just below the bottom of the screen, up into place with a small overshoot
    tl.from(p, { y: l.y + l.h + 80, duration: l.dur ?? RISE, ease: 'back.out(1.15)' }, l.delay ?? 0);
  } else if (l.enter === 'fade') {
    tl.from(p, { opacity: 0, duration: 1.6, ease: 'sine.inOut' }, l.delay ?? 0);
  } else if (l.enter === 'drop') {
    // from above the top of the screen; it swings from the top of its string as it lands, then settles
    // the pivot is the top of the string: drawn in the picture (new clouds) or far above (the drawn string);
    // `pivot` for pieces that hang from something else (Rainy's branch: the top of the branch)
    gsap.set(p, { transformOrigin: l.pivot ?? (l.ownString ? '50% 0%' : '50% -1400px') });
    tl.from(p, { y: -(1000 - l.y + 200), duration: DROP, ease: 'back.out(1.5)' }, l.delay ?? 0)
      .to(p, { rotation: 0.9, duration: 0.5, ease: 'sine.out' }, '>-0.3')
      .to(p, { rotation: -0.6, duration: 0.7, ease: 'sine.inOut' })
      .to(p, { rotation: 0.3, duration: 0.8, ease: 'sine.inOut' })
      .to(p, { rotation: 0, duration: 0.9, ease: 'sine.inOut' });
  }
  // while it's entering it may still be outside the screen on purpose: don't cull it meanwhile
  p.dataset.entering = '1';
  tl.eventCallback('onComplete', () => { delete p.dataset.entering; });
  if (elapsed > 0) tl.time(Math.min(elapsed, tl.duration()));
}

const enterClock = {}; // scene id → when its pieces started entering (performance.now())

// `opts.enterAt`: if set (a performance.now() time), pieces with `enter` play their entrance as if it
// started at that moment — so when a scene moves from the overlap layer to the main one mid-entrance,
// its rebuilt pieces carry on from the same point instead of starting over.
// The chain of closer looks a scene stands for, outermost first, and the scene they all start from.
// e.g. outside → { base: 'meadow', chain: ['tree', 'outside'] }
function viewChain(id) {
  const chain = [];
  let cur = id;
  while (scenes[cur].view) {
    chain.unshift(cur);
    cur = scenes[cur].view;
  }
  return { base: cur, chain };
}

// How much a plane at distance D is enlarged by the closer look of view scene `vid`, and around where.
function viewLook(vid, D) {
  const sc = scenes[vid];
  const ref = sc.layers.find((l) => l.id === (scenes[sc.view].push?.layer ?? 'art'));
  const zv = distance(ref.depth) * (1 - 1 / sc.viewScale);
  return { scale: D / (D - zv), ox: sc.viewFocus.x, oy: WORLD.h - sc.viewFocus.y };
}

// Every plane has exactly one `.view` wrapper that carries all the closer looks built into it, as a
// single scale + shift: p → c·p + (tx, ty). A new closer look is folded into that same wrapper by
// changing its transform — no element is moved, so the browser keeps every picture's layer as it is.
// (Moving the pictures into a new wrapper at the swap made the browser rebuild all their layers in
// one frame, and the ones that weren't ready blinked out: the hills flickering at 3 → 4.)
function setLook(inner, c, tx, ty) {
  Object.assign(inner.dataset, { c, tx, ty });
  inner.style.transformOrigin = '0 0';
  inner.style.transform = `translate(${tx}px, ${ty}px) scale(${c})`;
}
function addLook(inner, look) {
  const c = +(inner.dataset.c ?? 1), tx = +(inner.dataset.tx ?? 0), ty = +(inner.dataset.ty ?? 0);
  // scale b around (ox, oy), applied after the current look
  const b = look.scale;
  setLook(inner, c * b, b * tx + (1 - b) * look.ox, b * ty + (1 - b) * look.oy);
}

// One cutout element for layer `l`.
function makePaper(l, opts) {
  const p = document.createElement('div');
  p.className = l.image ? 'paper image' : l.art ? 'paper art' : 'paper';
  p.dataset.id = l.id;
  p.dataset.label = l.id;
  // a soft contact shadow just under where it touches the ground, inside the cutout so it goes (and turns) with
  // it (2026-12-07: twigs, the basket). `contact`: [x, y, w, h] of its middle and size, in % of the box.
  if (l.contact) {
    const c = document.createElement('i');
    c.className = 'paper-contact';
    const [cx, cy, cw, ch] = l.contact;
    Object.assign(c.style, { left: `${cx - cw / 2}%`, top: `${cy - ch / 2}%`, width: `${cw}%`, height: `${ch}%` });
    p.appendChild(c); // first, so the picture sits on top of it
  }
  // or a shadow drawn from the cutout's own bottom edge, so it hugs it (tools/contact_shadow.py; 12% taller than
  // the box, the extra below it): `contactImage` (2026-12-07: stumps, the fire, the basket)
  if (l.contactImage) {
    const c = document.createElement('img');
    c.className = 'paper-contact-img';
    c.src = srcOf({ image: l.contactImage });
    c.alt = '';
    c.draggable = false;
    p.appendChild(c);
  }
  const tapId = retired.has(l.id) ? null : (l.tap ?? carriedBy.get(l.id));
  if (retired.has(l.id)) p.classList.add('is-gone'); // a picked flower whose place another one has taken (retapFlower)
  else if (tapId) {
    p.dataset.tap = tapId; // an object you can tap (js/hotspots.js puts a button over it)
    if (gone.has(tapId)) p.classList.add('is-gone');
  }
  if (l.fill) {
    p.dataset.fill = l.fill; // something in the basket: shown once it's been gathered (setBasketFill)
    if (!filled.has(l.fill)) p.classList.add('is-gone');
  }
  if (l.weather) p.dataset.weather = l.weather; // only shown in that weather (see css/stage.css)
  if (l.creature) p.dataset.creature = ''; // the creature: js/creature.js swaps its pose picture
  if (l.night) p.dataset.night = l.night; // the night bed pair (config/scenes.js): shown by css/stage.css at night
  if (l.night === 'sleep') { // the amber tail tip's glow (creature-guide §8), in front of the picture
    const g = document.createElement('i');
    g.className = 'bed-glow';
    g.setAttribute('aria-hidden', 'true');
    p.appendChild(g);
  }
  Object.assign(p.style, {
    left: `${l.x - l.w / 2}px`,
    bottom: `${l.y}px`,
    width: `${l.w}px`,
    height: `${l.h}px`,
    background: l.color,
  });
  if (l.image) {
    // a placeholder picture (assets/placeholder/); set here so the path is relative to the page
    const src = srcOf(l); // the weather's wet version for grass slopes (see srcOf)
    // a real <img>: the browser keeps the decoded picture and just scales it on the GPU, instead of
    // re-painting a background at every zoom step (that re-painting is what flickered)
    p.style.background = 'none';
    if (l.enter === 'drop' && !l.ownString && !l.pivot) p.classList.add('puppet'); // draws the string (behind the picture); new clouds have it in the picture
    const img = document.createElement('img');
    img.className = 'paper-img';
    img.src = src;
    img.alt = '';
    img.draggable = false;
    if (l.wet) { img.dataset.wet = ''; img._layer = l; } // follows the weather (refreshGround)
    p.appendChild(img);
    if (l.frames) {
      // stop-motion (the campfire): more pictures stacked on the first, bottoms lined up; one shows at a time
      const all = [img];
      for (const [path, rel] of l.frames) {
        const f = document.createElement('img');
        f.className = 'paper-img';
        f.src = `assets/${path}.webp`;
        f.alt = '';
        f.draggable = false;
        Object.assign(f.style, { top: 'auto', height: `${rel * 100}%`, visibility: 'hidden' });
        p.appendChild(f);
        all.push(f);
      }
      flipbooks.add({ p, all, i: 0, t: 0 });
    }
  } else if (l.band) {
    // a weather band (clouds or fog), painted once into a canvas: soft, so a low resolution is fine
    p.style.background = 'none';
    p.classList.add('image');
    const cv = document.createElement('img');
    cv.alt = '';
    cv.draggable = false;
    if (!bandUrl.has(l.id)) paintOne(l); // not painted yet: just this one, now
    bandUrl.get(l.id).then((url) => { cv.src = url; cv.decode?.().catch(() => {}); });
    cv.className = 'paper-img';
    if (l.alpha != null) cv.style.opacity = l.alpha; // on the canvas, so the entrance fade (on the cutout) still works
    p.appendChild(cv);
    // thick over the hills at the sides, thin in the gap between them (layer 4's rain and storm banks, 2026-12-09): on the
    // cutout, so the clouds drift under it while the gap stays put
    if (l.mask) { p.style.webkitMaskImage = l.mask; p.style.maskImage = l.mask; }
    if (l.drift && !reducedMotion()) {
      window.gsap.to(cv, { x: l.drift, duration: 40, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    }
  } else if (l.art) {
    // set here (not in CSS) so the path is relative to the page, not the stylesheet
    const url = `url("assets/art/${l.art}.svg")`;
    p.style.webkitMaskImage = url;
    p.style.maskImage = url;
  }
  else p.style.borderRadius = SHAPES[l.shape] ?? SHAPES.rect;
  window.gsap.set(p, { rotation: l.rotate ?? 0, scaleX: l.flip ? -1 : 1 });
  if (l.id === 'fire_flame') window.gsap.set(p, { transformOrigin: '50% 100%', scaleX: fireBase, scaleY: fireBase }); // today's size (setFireScale)
  if (l.z) p.style.zIndex = l.z; // drawn above its neighbours on the plane (the front-corner grass)
  const onStack = l.tap && stacked.get(l.tap);
  if (onStack) { window.gsap.set(p, { x: onStack.x, y: onStack.y, rotation: onStack.rotation }); p.style.zIndex = onStack.z; } // Foggy's stack, kept across rebuilds
  if (l.enter && opts.enterAt != null && !reducedMotion()) enterPiece(p, l, (performance.now() - opts.enterAt) / 1000);
  if (l.hang) {
    // hangs from its top (the weather window's wreath, the birdhouse; 2026-12-09): a gust swings the picture (like the
    // clouds), and the cutout itself sways a little all the time. `hangFrom` {x, y} (world): it hangs from that point
    // instead (the bird on the birdhouse's perch, so the two move as one). `hangMax`: the most a gust turns it, in
    // degrees. Reduce motion: still.
    const o = l.hangFrom
      ? `${(((l.hangFrom.x - (l.x - l.w / 2)) / l.w) * 100).toFixed(2)}% ${(((l.y + l.h - l.hangFrom.y) / l.h) * 100).toFixed(2)}%`
      : '50% 0%';
    const img = p.querySelector('.paper-img');
    if (img) { img.style.transformOrigin = o; p.dataset.hang = l.hangFrom?.x ?? l.x; }
    if (l.hangMax) p.dataset.hangMax = l.hangMax;
    if (!reducedMotion()) window.gsap.fromTo(p, { rotation: -0.8 }, { rotation: 0.8, transformOrigin: o, duration: 2.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  }
  if (l.ownString) {
    // a hanging cloud: swings a little on its string when a gust blows through (see `looma:gust` below)
    const img = p.querySelector('.paper-img');
    if (img) { img.style.transformOrigin = '50% 0%'; p.dataset.hang = l.x; }
  }
  if (l.sway) {
    // moves in the wind (see the grass ticker below); the picture inside turns, so entrances on the
    // cutout itself (rise, drop) never fight with it
    const img = p.querySelector('.paper-img');
    if (img) {
      img.style.transformOrigin = '50% 100%';
      img.dataset.wx = l.x;
      img.dataset.k = (0.75 + ((l.x * 7919) % 50) / 100).toFixed(2); // each clump a little different, the same every time
      swaying.add(img);
    }
  }
  return p;
}

// ---------- grass in the wind ----------
// Cutouts with `sway` turn around their bottom. How much comes from the weather (`wind` in
// config/weathers.js) and blends over about a second when the weather changes. The sway travels
// across the screen from right to left (the way the rain slants), so it reads as one wind, not each
// clump on its own. While the camera moves, the grass holds still (no extra changing layers during a
// push, see the GPU budget in the decision log) and carries on from the same point afterwards.
// Gusts (2026-12-08): no longer timed here. The shared gust (js/gust.js) blows for every weather and sends a
// `looma:gust` event; the grass leans by its `grass` degrees (config/weathers.js `gust`).
const swaying = new Set();
const wind = { amp: 0, period: 4, lean: 0 };
let windPhase = 0, gustT = 99, gustAmp = 0;
const CALM = { amp: 1, period: 4, lean: 0 };
window.addEventListener('looma:gust', (e) => {
  gustT = 0;
  gustAmp = e.detail.grass ?? 0;
  swingClouds(e.detail.strength ?? 0.5);
  stirLeaves(e.detail.strength ?? 0.5);
  stirBasket(e.detail.strength ?? 0.5);
});
// The flowers in the basket (2026-12-08, designer) nod as a gust goes over: each turns a little on its stem (its
// bottom, inside the basket), one after another, then settles. Mushrooms are firm: they stay still.
function stirBasket(strength) {
  if (!visible || busy) return;
  const gsap = window.gsap;
  const flowers = [...world.querySelectorAll(':scope > .plane .paper[data-fill^="sunny:flower"]')]
    .filter((p) => !p.classList.contains('is-gone') && getComputedStyle(p).display !== 'none');
  flowers.forEach((p, i) => {
    const img = p.querySelector('.paper-img');
    if (!img) return;
    const a = (4 + 5 * strength) * (0.8 + Math.random() * 0.4); // pushed left, with the wind
    gsap.killTweensOf(img, 'rotation');
    gsap.timeline({ delay: 0.35 + i * 0.12 }) // right to left: the basket is near the right, the grass feels it first
      .set(img, { transformOrigin: '50% 100%' })
      .to(img, { rotation: -a, duration: 0.35, ease: 'sine.out' })
      .to(img, { rotation: a * 0.45, duration: 0.6, ease: 'sine.inOut' })
      .to(img, { rotation: -a * 0.15, duration: 0.6, ease: 'sine.inOut' })
      .to(img, { rotation: 0, duration: 0.7, ease: 'sine.inOut' });
  });
}
// Stormy's fallen leaves on the ground stir as a gust goes over: a quick flutter, then they lie still again.
function stirLeaves(strength) {
  if (!visible || busy) return;
  const gsap = window.gsap;
  for (const p of world.querySelectorAll(':scope > .plane .paper[data-tap^="leaf"]')) {
    if (p.dataset.flying || p.classList.contains('is-gone') || getComputedStyle(p).display === 'none') continue;
    const img = p.querySelector('.paper-img');
    const a = 10 * strength * (Math.random() < 0.5 ? -1 : 1);
    gsap.killTweensOf(img, 'rotation');
    gsap.timeline({ delay: 0.2 + Math.random() * 0.4 })
      .set(img, { transformOrigin: '30% 80%' })
      .to(img, { rotation: a, duration: 0.18, ease: 'sine.out' })
      .to(img, { rotation: -a * 0.5, duration: 0.25, ease: 'sine.inOut' })
      .to(img, { rotation: 0, duration: 0.4, ease: 'sine.inOut' });
  }
}
// The hanging clouds answer a gust: a small push on the string from the right, then they settle. The cloud furthest
// right feels it first, like the grass. Only the picture inside turns (around the top of its string), so it never
// fights the cutout's own entrance.
function swingClouds(strength) {
  if (!visible || busy) return;
  const gsap = window.gsap;
  const a = 1.1 * strength;
  for (const p of world.querySelectorAll(':scope > .plane .paper[data-hang]')) {
    if (p.dataset.entering || p.style.visibility === 'hidden') continue;
    const img = p.querySelector('.paper-img');
    const delay = Math.max(0, (WORLD.w - +p.dataset.hang) / 1200);
    const r = p.dataset.hangMax ? Math.min(a, +p.dataset.hangMax) : a; // the birdhouse never swings far, even on Stormy
    const swingers = [img, ...p.querySelectorAll(':scope > .door-gift')]; // the birdhouse's things swing with it
    gsap.killTweensOf(swingers, 'rotation');
    gsap.timeline({ delay })
      .to(swingers, { rotation: r, duration: 0.7, ease: 'sine.out' })
      .to(swingers, { rotation: -r * 0.45, duration: 1.1, ease: 'sine.inOut' })
      .to(swingers, { rotation: r * 0.18, duration: 1.2, ease: 'sine.inOut' })
      .to(swingers, { rotation: 0, duration: 1.3, ease: 'sine.inOut' });
  }
}
// A tapped cloud (a small talk spot, 2026-12-08): the same swing as a gust, a bit bigger, just that one cloud.
// Returns false if it can't swing now (still dropping in). Reduce motion: no swing (the question still comes).
export function swingCloud(tapId) {
  const p = world.querySelector(`:scope > .plane .paper[data-tap="${tapId}"]`);
  if (!p || p.dataset.entering) return false;
  if (reducedMotion()) return true;
  const gsap = window.gsap, img = p.querySelector('.paper-img');
  const a = 5 * (Math.random() < 0.5 ? -1 : 1); // big enough to see that the tap landed (2.2° was too subtle)
  gsap.killTweensOf(img, 'rotation');
  gsap.timeline()
    .to(img, { rotation: a, duration: 0.5, ease: 'sine.out' })
    .to(img, { rotation: -a * 0.5, duration: 0.9, ease: 'sine.inOut' })
    .to(img, { rotation: a * 0.2, duration: 1.0, ease: 'sine.inOut' })
    .to(img, { rotation: 0, duration: 1.1, ease: 'sine.inOut' });
  return true;
}
window.gsap.ticker.add((time, deltaMs) => {
  if (!swaying.size || !visible || busy || document.hidden || reducedMotion()) return;
  const s = Math.min(deltaMs, 50) / 1000;
  const target = weathers.find((w) => w.id === stage.dataset.weather)?.wind ?? CALM;
  const k = 1 - Math.exp(-s / 0.8);
  for (const key in wind) wind[key] += (target[key] - wind[key]) * k;
  windPhase += s * (2 * Math.PI / wind.period); // changing the period never makes a jump
  gustT += s;
  for (const img of swaying) {
    if (!img.isConnected) { swaying.delete(img); continue; }
    const x = +img.dataset.wx, f = +img.dataset.k;
    let r = wind.lean + wind.amp * f * Math.sin(windPhase + x * 0.004);
    // a gust: one push that reaches the right side first and passes left in about 2 s
    const g = gustT - (WORLD.w - x) / 1200;
    if (g > 0 && g < 1.6) r -= gustAmp * f * Math.sin(Math.PI * g / 1.6) ** 2;
    img.style.transform = `rotate(${r.toFixed(2)}deg)`;
  }
});

// ---------- stop-motion pictures (the campfire's flames) ----------
// One picture shows at a time, swapped at a paper-theatre pace (never the same one twice in a row).
// Holds still during a push (GPU budget) and with "Reduce motion".
const flipbooks = new Set();
const FLIP_EVERY = 0.16; // s per picture
window.gsap.ticker.add((time, deltaMs) => {
  if (!flipbooks.size || !visible || busy || document.hidden || reducedMotion()) return;
  for (const fb of flipbooks) {
    if (!fb.p.isConnected) { flipbooks.delete(fb); continue; }
    fb.t += Math.min(deltaMs, 100) / 1000;
    if (fb.t < FLIP_EVERY) continue;
    fb.t = 0;
    let n = Math.floor(Math.random() * (fb.all.length - 1));
    if (n >= fb.i) n++;
    fb.all[fb.i].style.visibility = 'hidden';
    fb.all[n].style.visibility = '';
    fb.i = n;
  }
});

// ---------- objects you can tap (js/hotspots.js and js/steps/home.js use these) ----------
const gone = new Set(); // objects used up today (a twig in the fire): stay hidden when the scene is rebuilt

// The cutouts of each tappable object in the scene now showing: tap id → [cutouts].
export function tapPapers() {
  const out = new Map();
  if (!visible) return out;
  for (const p of world.querySelectorAll(':scope > .plane .paper[data-tap]')) {
    if (p.classList.contains('is-gone')) continue;
    const cs = getComputedStyle(p);
    // hidden: e.g. the meadow's small copy of the mailbox on layer 4, once the big one has taken over (2026-12-07)
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (!out.has(p.dataset.tap)) out.set(p.dataset.tap, []);
    out.get(p.dataset.tap).push(p);
  }
  return out;
}

// What the basket holds (config/scenes.js BASKET_FILL, 2026-12-07): ids like 'sunny:flower1' for the objects
// gathered today. Their pictures show inside the basket; the rest stay hidden. Kept across rebuilds.
const filled = new Set();
export function setBasketFill(ids) {
  filled.clear();
  ids.forEach((id) => filled.add(id));
  for (const p of world.querySelectorAll('.paper[data-fill]')) p.classList.toggle('is-gone', !filled.has(p.dataset.fill));
}

// A flower lights up again (2026-12-08, props-guide §2): once a picked flower's task is done, another flower that's
// already in the same cluster, one you couldn't tap, takes over its button (same tap id, so config/objects.js and the
// basket don't change). No new flower grows. Returns false when the cluster has no other flower left (it stays dark).
// Kept across rebuilds (the build reads `retired` and `carriedBy`).
const retired = new Set();    // flower cutout ids that were picked and handed their tap on
const carriedBy = new Map();  // spare flower cutout id → the tap id it carries now
export function retapFlower(tapId) {
  const carrierId = [...carriedBy].find(([, t]) => t === tapId)?.[0] ?? tapId;
  let spare = null;
  for (const sc of Object.values(scenes)) {
    const layers = [...(sc.layers ?? []), ...(sc.extra ?? [])]; // (2026-12-09) Sunny's flowers are layer 4's own now
    const carrier = layers.find((l) => l.id === carrierId);
    if (!carrier) continue;
    // its cluster: the spare flowers are `<bush id>_f<n>`; the first tappable flowers carry their own ids, so the
    // cluster is the bush nearest to them on the same slope
    let prefix = /^(.*)_f\d+$/.exec(carrierId)?.[1];
    if (!prefix) {
      const bush = layers.filter((l) => /_bush$/.test(l.id) && l.depth === carrier.depth)
        .sort((a, b) => Math.abs(a.x - carrier.x) - Math.abs(b.x - carrier.x))[0];
      prefix = bush?.id.replace(/_bush$/, '');
    }
    if (!prefix) continue;
    const free = layers.filter((l) => new RegExp(`^${prefix}_f\\d+$`).test(l.id) && !l.tap && !retired.has(l.id) && !carriedBy.has(l.id))
      .sort((a, b) => Math.abs(a.x - carrier.x) - Math.abs(b.x - carrier.x));
    if (free.length) { spare = free[0].id; break; }
  }
  if (!spare) return false;
  retired.add(carrierId);
  carriedBy.delete(carrierId);
  carriedBy.set(spare, tapId);
  for (const p of world.querySelectorAll(`.paper[data-id="${carrierId}"]`)) { delete p.dataset.tap; p.classList.add('is-gone'); }
  for (const p of world.querySelectorAll(`.paper[data-id="${spare}"]`)) { p.dataset.tap = tapId; p.classList.toggle('is-gone', gone.has(tapId)); }
  return true;
}

// Which objects are used up (e.g. the twigs already in the fire). Hides them now and after rebuilds.
export function setGone(ids) {
  gone.clear();
  ids.forEach((id) => gone.add(id));
  for (const p of world.querySelectorAll('.paper[data-tap]')) {
    if (p.dataset.flying) continue; // a twig still in the air hides when it lands
    const hide = gone.has(p.dataset.tap);
    p.classList.toggle('is-gone', hide);
    // a twig tossed earlier and now back on the ground (twigs come back each visit): undo the flight
    if (!hide && p.dataset.home) {
      window.gsap.set(p, { x: 0, y: 0, ...JSON.parse(p.dataset.home) });
      delete p.dataset.home;
    }
  }
}

// The fire flares up and settles back (no bigger than before: the fire never grows). Used when a twig
// lands, and on its own when the campfire is tapped after today's small talk (js/steps/talk.js).
export function flareFire({ onFlare } = {}) {
  const fire = world.querySelector(':scope > .plane .paper[data-id="fire_flame"]');
  if (!fire) return;
  onFlare?.(fire.getBoundingClientRect()); // (may feed the fire: then it settles back to its new size, fireBase)
  if (reducedMotion()) { window.gsap.set(fire, { scaleX: fireBase, scaleY: fireBase }); return; }
  const gsap = window.gsap;
  gsap.killTweensOf(fire);
  flaring = true;
  gsap.timeline({ onComplete: () => { flaring = false; } })
    .set(fire, { transformOrigin: '50% 100%' })
    .to(fire, { scaleX: fireBase * 1.2, scaleY: fireBase * 1.45, filter: 'brightness(1.12) saturate(1.3)', duration: 0.22, ease: 'power2.out' })
    .to(fire, { scaleX: fireBase, scaleY: fireBase, filter: 'brightness(1) saturate(1)', duration: 1.1, ease: 'sine.inOut',
      onComplete: () => { fire.style.filter = ''; } });
}
// The campfire's size (designer, 2026-12-08, second pass): a little smaller to start, a little bigger with each twig,
// never past its full size (1). js/steps/home.js decides it; the flames grow from their base, on the logs.
let fireBase = 1, flaring = false;
export function setFireScale(s) {
  fireBase = Math.min(1, s);
  if (flaring) return; // the flare in progress settles to the new size by itself
  for (const fire of world.querySelectorAll(':scope > .plane .paper[data-id="fire_flame"]')) {
    window.gsap.set(fire, { transformOrigin: '50% 100%', scaleX: fireBase, scaleY: fireBase });
  }
}

// Swipe up on an object (js/hotspots.js): the cutout follows the finger (dx, dy in screen px), and settles
// back if it isn't sent. Sending it (the twig → the fire) starts from wherever it is: tossToFire is relative.
function planeRatio(p) {
  const r = p.parentElement.getBoundingClientRect(); // its plane (a scene-box-sized layer): screen px per unit
  return r.width / p.parentElement.offsetWidth || 1;
}
export function nudgePaper(id, dx, dy) {
  const p = world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
  if (!p || p.dataset.flying) return;
  const k = planeRatio(p);
  window.gsap.set(p, { x: dx / k, y: dy / k });
}
export function releasePaper(id) {
  const p = world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
  if (!p || p.dataset.flying) return;
  window.gsap.to(p, { x: 0, y: 0, duration: 0.35, ease: 'back.out(2)' });
}

// Twig → fire (the Rainy demo): the twig arcs into the flames, turning and shrinking; as it lands the
// fire flares up and settles back. `onFlare(rect)` gets the flames' rectangle on screen (for the sparks).
export function tossToFire(id, { onFlare } = {}) {
  const gsap = window.gsap;
  const twig = world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
  const fire = world.querySelector(':scope > .plane .paper[data-id="fire_flame"]');
  gone.add(id);
  if (!twig) return Promise.resolve();
  window.gsap.killTweensOf(twig, 'x,y'); // a twig let go mid swipe may still be settling back
  if (!twig.dataset.home) { // how it lay on the ground, to put it back on a later visit (setGone)
    const g = (k) => gsap.getProperty(twig, k);
    twig.dataset.home = JSON.stringify({ rotation: g('rotation'), scaleX: g('scaleX'), scaleY: g('scaleY') });
  }
  const flare = () => flareFire({ onFlare });
  return new Promise((resolve) => {
    twig.dataset.flying = '1';
    const end = () => { delete twig.dataset.flying; twig.classList.add('is-gone'); gsap.set(twig, { opacity: 1 }); resolve(); };
    if (!fire || reducedMotion()) {
      gsap.to(twig, { opacity: 0, duration: 0.3, onComplete: () => { flare(); end(); } });
      return;
    }
    // screen → the plane's own units: the fire is upright and unscaled, so its size on screen gives the ratio
    const fr = fire.getBoundingClientRect(), tr = twig.getBoundingClientRect();
    const k = fr.height / fire.offsetHeight;
    const dx = (fr.left + fr.width / 2 - (tr.left + tr.width / 2)) / k;
    const dy = (fr.bottom - fr.height * 0.2 - (tr.top + tr.height / 2)) / k;
    const lift = Math.max(70, Math.abs(dx) * 0.45); // how high the arc goes above the start
    const sx = gsap.getProperty(twig, 'scaleX');      // keep a flipped twig flipped
    const dur = 0.8;
    gsap.timeline({ onComplete: end })
      .to(twig, { x: `+=${dx}`, duration: dur, ease: 'none' }, 0)
      .to(twig, { y: `-=${lift}`, duration: dur * 0.42, ease: 'power2.out' }, 0)
      .to(twig, { y: `+=${dy + lift}`, duration: dur * 0.58, ease: 'power2.in' }, dur * 0.42)
      .to(twig, { rotation: `+=${dx > 0 ? 240 : -240}`, scaleX: sx * 0.4, scaleY: 0.4, duration: dur, ease: 'power1.in' }, 0)
      .to(twig, { opacity: 0, duration: 0.14 }, dur - 0.14)
      .add(flare, dur - 0.08);
  });
}

// Fallen leaf → the pile by the hollow (Stormy, 2026-12-08): the leaf lifts, arcs over and settles onto the pile
// with a little flutter, spinning a half turn; as it lands the pile gives a small puff. Leaf and pile share a plane,
// so the distance comes straight from their boxes (the pile may still be hidden: its box is set all the same).
// `onLand()` once it's down (then the pile is shown or grows: js/steps/home.js).
export function tossToPile(id, { onLand } = {}) {
  const gsap = window.gsap;
  const leaf = world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
  // where it lands: the first bed until it's made, then the second (both are on the rug; the boxes are set even
  // while they're still hidden)
  const firstMade = !!world.querySelector(':scope > .plane .paper[data-id="leaf_bed_1"]:not(.is-gone)');
  const pile = [...world.querySelectorAll(`:scope > .plane .paper[data-id="${firstMade ? 'leaf_bed_2' : 'leaf_bed_1'}"]`)].find((p) => p.parentElement === leaf?.parentElement);
  gone.add(id);
  if (!leaf) { onLand?.(); return Promise.resolve(); }
  gsap.killTweensOf(leaf, 'x,y');
  if (!leaf.dataset.home) {
    const g = (k) => gsap.getProperty(leaf, k);
    leaf.dataset.home = JSON.stringify({ rotation: g('rotation'), scaleX: g('scaleX'), scaleY: g('scaleY') });
  }
  return new Promise((resolve) => {
    leaf.dataset.flying = '1';
    const end = () => { delete leaf.dataset.flying; leaf.classList.add('is-gone'); gsap.set(leaf, { opacity: 1 }); resolve(); };
    const landed = () => {
      onLand?.();
      if (reducedMotion()) return;
      const shown = [...leaf.parentElement.querySelectorAll('.paper[data-id^="leaf_bed"], .paper[data-id^="leaf_loose"]')].filter((p) => !p.classList.contains('is-gone'));
      gsap.fromTo(shown, { scaleY: 0.86, scaleX: 1.06, transformOrigin: '50% 100%' }, { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'back.out(3)' });
    };
    if (!pile || reducedMotion()) {
      gsap.to(leaf, { opacity: 0, duration: 0.3, onComplete: () => { landed(); end(); } });
      return;
    }
    const box = (p) => ({ cx: parseFloat(p.style.left) + parseFloat(p.style.width) / 2, b: parseFloat(p.style.bottom), h: parseFloat(p.style.height) });
    const L = box(leaf), P = box(pile);
    const dx = P.cx - L.cx;
    const dy = -((P.b + P.h * 0.55) - (L.b + L.h / 2)); // gsap y grows downward
    const lift = Math.max(90, Math.abs(dx) * 0.4);
    const sx = gsap.getProperty(leaf, 'scaleX');
    const dur = 0.95;
    gsap.timeline({ onComplete: end })
      .to(leaf, { x: `+=${dx}`, duration: dur, ease: 'sine.inOut' }, 0)
      .to(leaf, { y: `-=${lift}`, duration: dur * 0.45, ease: 'power2.out' }, 0)
      .to(leaf, { y: `+=${dy + lift}`, duration: dur * 0.55, ease: 'sine.in' }, dur * 0.45)
      .to(leaf, { rotation: `+=${dx > 0 ? 180 : -180}`, scaleX: sx * 0.8, scaleY: 0.8, duration: dur, ease: 'sine.inOut' }, 0)
      .to(leaf, { opacity: 0, duration: 0.16 }, dur - 0.12)
      .add(landed, dur - 0.05);
  });
}

// ---------- Foggy: stacking stones (2026-12-08) ----------
// A stone set on the stack lifts, arcs over and comes down on top of the one below (or on the ground at STONE_STACK
// for the first), a little off-centre and tilted, and settles with a small wobble, the paper way (1–2°). Its place on
// the stack is kept (stacked) so the stack survives the scene being rebuilt. Stone and stack share a plane, so the
// distance comes straight from the boxes. Each stone set on top is drawn in front of the ones below (z-index).
const stacked = new Map(); // tap id → { x, y, rotation, z, bottom, h } (gsap offsets from where it lies on the ground)
const stonePaper = (id) => world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
export const isStacked = (id) => stacked.has(id);
export function stackStone(id) {
  const gsap = window.gsap;
  const p = stonePaper(id);
  if (!p || stacked.has(id)) return false;
  const box = { cx: parseFloat(p.style.left) + parseFloat(p.style.width) / 2, b: parseFloat(p.style.bottom), w: parseFloat(p.style.width), h: parseFloat(p.style.height) };
  const below = [...stacked.values()].sort((a, b) => b.z - a.z)[0];
  // rests on the one below, sunk a little into it (stones aren't boxes); the first sits on the ground
  const bottom = below ? below.bottom + below.h * 0.74 : STONE_STACK.y;
  const cx = STONE_STACK.x + (Math.random() - 0.5) * box.w * 0.14;
  const rot = (Math.random() - 0.5) * 7;
  const entry = { x: cx - box.cx, y: -(bottom - box.b), rotation: rot, z: String(20 + stacked.size), bottom, h: box.h };
  stacked.set(id, entry);
  gsap.killTweensOf(p, 'x,y,rotation');
  p.style.zIndex = entry.z;
  if (reducedMotion()) {
    gsap.timeline().to(p, { opacity: 0, duration: 0.15 }).set(p, { x: entry.x, y: entry.y, rotation: rot }).to(p, { opacity: 1, duration: 0.2 });
    return true;
  }
  const x0 = gsap.getProperty(p, 'x'), y0 = gsap.getProperty(p, 'y'); // where a swipe left it
  const lift = Math.max(70, Math.abs(entry.x - x0) * 0.3) + Math.max(0, y0 - entry.y);
  const peak = Math.min(y0, entry.y) - lift;
  const dur = 0.62;
  gsap.timeline()
    .to(p, { x: entry.x, duration: dur, ease: 'sine.inOut' }, 0)
    .to(p, { y: peak, duration: dur * 0.5, ease: 'power2.out' }, 0)
    .to(p, { y: entry.y, duration: dur * 0.5, ease: 'power2.in' }, dur * 0.5)
    .to(p, { rotation: rot + 2.2, duration: 0.12, ease: 'sine.out' }, dur)          // lands, rocks
    .to(p, { rotation: rot - 1.3, duration: 0.16, ease: 'sine.inOut' })
    .to(p, { rotation: rot + 0.5, duration: 0.16, ease: 'sine.inOut' })
    .to(p, { rotation: rot, duration: 0.18, ease: 'sine.inOut' });
  return true;
}
// The stack is tapped: it tumbles. The top stone goes first, each one tipping off to a side and rolling down to the
// ground, then they fade and lie about again where they were before. Nothing falls on its own: only when tapped.
export function toppleStones() {
  const gsap = window.gsap;
  const order = [...stacked.entries()].sort((a, b) => b[1].z - a[1].z);
  stacked.clear();
  order.forEach(([id, e], i) => {
    const p = stonePaper(id);
    if (!p) return;
    gsap.killTweensOf(p, 'x,y,rotation,opacity');
    const home = () => { gsap.set(p, { x: 0, y: 0, rotation: 0 }); p.style.zIndex = ''; };
    if (reducedMotion()) {
      gsap.timeline().to(p, { opacity: 0, duration: 0.2 }).add(home).to(p, { opacity: 1, duration: 0.3 });
      return;
    }
    const dir = Math.random() < 0.5 ? -1 : 1;
    const fall = e.y + (e.bottom - STONE_STACK.y) - e.h * 0.1;          // down to the ground the stack stands on
    gsap.timeline({ delay: i * 0.07 })
      .to(p, { x: e.x + dir * (40 + Math.random() * 60), duration: 0.5, ease: 'power1.out' }, 0)
      .to(p, { y: e.y - 18, duration: 0.14, ease: 'power1.out' }, 0)
      .to(p, { y: fall, duration: 0.36, ease: 'bounce.out' }, 0.14)
      .to(p, { rotation: e.rotation + dir * (35 + Math.random() * 70), duration: 0.5, ease: 'power1.out' }, 0)
      .to(p, { opacity: 0, duration: 0.3 }, 0.9)
      .add(home)
      .to(p, { opacity: 1, duration: 0.45 }, '+=0.1');
  });
  return order.length;
}
export const stackSize = () => stacked.size;

// Flower → basket (Sunny, 2026-12-07): a finished flower is picked and tossed into the basket by the tree, like a
// twig into the fire. It arcs up and away, shrinking into the distance (no spin) (the basket is far behind it on
// the meadow), and as it lands the basket gives a small bounce. `onLand(rect)` gets the basket's rectangle on screen.
// Mushrooms too (Cloudy, 2026-12-07): a clump is several papers sharing one tap; the biggest one that's showing
// flies, the rest give a small tug and fade. `fill` = its width inside the basket, as a share of the basket's width.
export function tossToBasket(id, { onLand, fill = 0.78 } = {}) {
  const gsap = window.gsap;
  const shown = (p) => { const cs = getComputedStyle(p); return cs.display !== 'none' && cs.visibility !== 'hidden' && !p.classList.contains('is-gone'); };
  const all = [...world.querySelectorAll(`:scope > .plane .paper[data-tap="${id}"]`)].filter(shown);
  const area = (p) => { const r = p.getBoundingClientRect(); return r.width * r.height; };
  all.sort((a, b) => area(b) - area(a));
  const flower = all[0] ?? world.querySelector(`:scope > .plane .paper[data-tap="${id}"]`);
  const rest = all.slice(1);
  if (rest.length) {
    rest.forEach((p) => { p.dataset.flying = '1'; });
    gsap.timeline({ onComplete: () => rest.forEach((p) => { delete p.dataset.flying; p.classList.add('is-gone'); gsap.set(p, { opacity: 1, y: 0 }); }) })
      .to(rest, { y: '-=10', duration: 0.12, ease: 'power1.out' }, 0)
      .to(rest, { opacity: 0, duration: 0.35, ease: 'power1.in' }, 0.1);
  }
  // the basket that's showing (the meadow's small copy on Sunny; the big one on layer 4)
  const basket = [...world.querySelectorAll(':scope > .plane .paper[data-id$="basket_front"]')]
    .find((p) => { const cs = getComputedStyle(p); return cs.display !== 'none' && cs.visibility !== 'hidden'; });
  gone.add(id);
  if (!flower) return Promise.resolve();
  gsap.killTweensOf(flower, 'x,y');
  return new Promise((resolve) => {
    flower.dataset.flying = '1';
    const end = () => { delete flower.dataset.flying; flower.classList.add('is-gone'); gsap.set(flower, { opacity: 1 }); resolve(); };
    const land = () => {
      const r = basket?.getBoundingClientRect();
      if (basket && !reducedMotion()) {
        // a small bounce of the whole basket (both halves and what's in it share its spot)
        const parts = [...basket.parentElement.querySelectorAll('.paper[data-id$="basket_back"], .paper[data-id$="basket_front"], .paper[data-fill][data-id*="bf_"]')]; // not the windows' (also fills)
        gsap.fromTo(parts, { scaleY: 0.9, transformOrigin: '50% 100%' }, { scaleY: 1, duration: 0.45, ease: 'back.out(3)' });
      }
      onLand?.(r ?? flower.getBoundingClientRect());
    };
    if (!basket || reducedMotion()) {
      gsap.to(flower, { opacity: 0, duration: 0.3, onComplete: () => { land(); end(); } });
      return;
    }
    const k = planeRatio(flower); // screen px per unit of the flower's own plane
    const br = basket.getBoundingClientRect(), fr = flower.getBoundingClientRect();
    const dx = (br.left + br.width / 2 - (fr.left + fr.width / 2)) / k;
    const dy = (br.top + br.height * 0.35 - (fr.top + fr.height / 2)) / k;
    const lift = Math.max(90, Math.abs(dx) * 0.35, Math.abs(dy) * 0.6); // a high arc, up and over
    // about the size it will have inside the basket (config/scenes.js BASKET_FILL: the flowers are ~0.78× the basket's width)
    const end_scale = Math.max(0.12, Math.min(1, (br.width * fill) / fr.width));
    const dur = 0.95;
    gsap.timeline({ onComplete: end })
      .to(flower, { y: '-=14', duration: 0.12, ease: 'power1.out' }, 0) // picked: a little tug up first
      .to(flower, { x: `+=${dx}`, duration: dur, ease: 'power1.inOut' }, 0.12)
      .to(flower, { y: `-=${lift}`, duration: dur * 0.45, ease: 'power2.out' }, 0.12)
      .to(flower, { y: `+=${dy + lift + 14}`, duration: dur * 0.55, ease: 'power2.in' }, 0.12 + dur * 0.45)
      .to(flower, { scale: end_scale, duration: dur, ease: 'power1.in' }, 0.12) // upright, no spin: a plain arc (designer, 2026-12-07)
      .to(flower, { opacity: 0, duration: 0.12 }, 0.12 + dur - 0.12)
      .add(land, 0.12 + dur - 0.06);
  });
}

// A window opens (Cloudy, 2026-12-07): the hollow is gone, the framed window settles in with a small bounce, then
// its light comes on slowly. `key` = the fill key of its two pictures (weather:id); `onLit(rect)` as the light comes on.
export function openWindow(key, { onLit } = {}) {
  const gsap = window.gsap;
  const papers = [...world.querySelectorAll(`:scope > .plane .paper[data-fill="${key}"]`)];
  const shown = papers.filter((p) => { const cs = getComputedStyle(p); return cs.display !== 'none' && cs.visibility !== 'hidden'; });
  const glow = shown.filter((p) => p.dataset.id?.endsWith('_glow'));
  const done = shown.filter((p) => p.dataset.id?.endsWith('_done'));
  if (!shown.length) return;
  if (reducedMotion()) { gsap.from(glow, { opacity: 0, duration: 0.6 }); onLit?.(shown[0].getBoundingClientRect()); return; }
  gsap.set(glow, { opacity: 0 });
  gsap.timeline()
    .from(done, { scale: 0.86, opacity: 0, transformOrigin: '50% 50%', duration: 0.5, ease: 'back.out(2.2)' }, 0)
    .add(() => onLit?.((glow[0] ?? done[0]).getBoundingClientRect()), 0.9)
    .to(glow, { opacity: 1, duration: 1.2, ease: 'power1.inOut' }, 0.9);
}

// The plane for `depth` inside `into`, made (in depth order) if it isn't there yet.
function planeFor(into, depth, before) {
  let el = [...into.querySelectorAll(':scope > .plane')].find((x) => +x.dataset.depth === depth);
  if (el) return el;
  el = document.createElement('div');
  el.className = 'plane';
  el.dataset.depth = depth;
  const after = [...into.querySelectorAll(':scope > .plane')].find((x) => +x.dataset.depth > depth);
  into.insertBefore(el, after ?? before);
  return el;
}

function makeScene(id, into, before = null, opts = {}) {
  const sc = scenes[id];
  const { base, chain } = viewChain(id);
  // one plane per depth, farthest first so nearer planes sit on top
  const depths = [...new Set(sc.layers.map((l) => l.depth))].sort((a, b) => a - b);
  const planes = depths.map((depth) => {
    const el = document.createElement('div');
    el.className = 'plane';
    el.dataset.depth = depth;
    into.insertBefore(el, before);
    const inner = document.createElement('div');
    inner.className = 'view';
    setLook(inner, 1, 0, 0);
    el.appendChild(inner);
    return { el, D: distance(depth), depth, box: inner, k: 1 };
  });

  // A "view" scene (the big tree, outside the hollow) is the meadow seen from closer. Each plane gets
  // that closer look built in, exactly as the camera would show it (near planes bigger than far ones),
  // one wrapper per step in, so arriving here from the scene before changes nothing on screen.
  for (const vid of chain) {
    for (const pl of planes) {
      const look = viewLook(vid, pl.D);
      addLook(pl.box, look);
      pl.k *= look.scale; // so the idle drift matches what the camera showed at that closer look
      pl.el.dataset.k = pl.k;
    }
  }
  if (chain.length && opts.enterAt == null && !opts.noEnter) opts = { ...opts, enterAt: enterClock[base] };

  for (const l of layersOf(sc)) {
    const p = makePaper(l, opts);
    if (opts.noEnter && l.enter) p._enter = l; // entrance played later (onePush)
    planes.find((x) => x.depth === l.depth).box.appendChild(p);
  }

  // This scene's own pieces (outside the closer looks, in the scene's own coordinates)
  for (const l of extrasOf(sc)) {
    let pl = planes.find((x) => x.depth === l.depth);
    if (!pl) {
      const el = planeFor(into, l.depth, before);
      pl = { el, D: distance(l.depth), depth: l.depth, box: el, k: 1 };
      planes.push(pl);
      planes.sort((a, b) => a.depth - b.depth);
    }
    const p = makePaper(l, opts.extrasEnter ? { enterAt: opts.enterAt } : {});
    if (opts.noEnter && l.enter) p._enter = l; // entrance played later (onePush)
    pl.el.appendChild(p);
  }
  // a scene that replaces its picture (outside the hollow): built directly, it starts already replaced
  if (sc.replace) { mixPicture(sc, 1, into); hideReplaced(sc, into); }

  return planes;
}

function hideReplaced(sc, root = world) {
  for (const id of sc.replace.hide) {
    root.querySelectorAll(`.plane [data-id="${id}"]`).forEach((el) => { el.style.visibility = 'hidden'; });
  }
}

// Layer 4 swaps the meadow picture for its own: a = 0 (meadow's) → 1 (its own). Its own picture (on top)
// comes in quickly and is solid by 60%; the meadow picture under it fades out between 30% and 70%, so the
// soft, low-resolution trunk is gone early (2026-12-06: it stayed solid until halfway and the designer
// could clearly see it), while the two together never leave the transparent sky showing much.
const IN_BY = 0.6, OUT_FROM = 0.3, OUT_BY = 0.7;
function mixPicture(sc, a, root = world) {
  const out = Math.max(0, Math.min(1, (OUT_BY - a) / (OUT_BY - OUT_FROM)));
  const inn = Math.min(1, a / IN_BY);
  for (const id of sc.replace.hide) {
    root.querySelectorAll(`.plane [data-id="${id}"]`).forEach((el) => { el.style.opacity = out; });
  }
  for (const l of extrasOf(sc)) {
    if (!l.withPicture) continue;
    root.querySelectorAll(`.plane [data-id="${l.id}"]`).forEach((el) => { el.style.opacity = inn; });
  }
}

// The point the camera pushes toward in scene `sc`, in CSS px of the scene box (y down).
const focusOf = (sc) => {
  const f = sc.push?.focus ?? sc.viewFocus ?? { x: WORLD.w / 2, y: WORLD.h / 2 };
  return { x: f.x, y: WORLD.h - f.y };
};

function build(id, opts = {}) {
  const sc = scenes[id];
  for (const pl of world.querySelectorAll(':scope > .plane')) {
    window.gsap.killTweensOf(pl.querySelectorAll('.paper'));
    pl.remove();
  }
  const planes = makeScene(id, world, ghost, opts); // planes go under the overlap layer
  // The camera pushes toward this scene's focus.
  setPlanes(planes, focusOf(sc));
  // a fresh build starts at this scene's own framing (after "Back to the start" the pan still held the
  // last layer's zoom and offset, so the planet came back off-centre; 2026-12-06 phone test)
  window.gsap.killTweensOf(pan);
  setPan(frameOf(sc));
  current = id;
  sceneEl.dataset.scene = id;
  listeners.forEach((fn) => fn(id));
}

// Where the camera ends up when it has pushed all the way in from scene `sc`.
function pushShot(sc) {
  if (sc.push.morph) return { kind: 'morph' };
  const { focus, layer, scale } = sc.push;
  const D = distance(sc.layers.find((l) => l.id === layer).depth);
  if (scale) {
    // zoom: the layer is exactly `scale` times bigger (s = D / (D − z))
    return { kind: 'zoom', z: D * (1 - 1 / scale), x: 0 };
  }
  // cut: the layer almost fills the screen, centered on the focus point
  const z = D * 0.95;
  return { kind: 'cut', z, x: (focus.x - WORLD.w / 2) * (D - z), color: sc.push.cover };
}

// Turn a scene's cutout to `deg` degrees around a point in world units (used by `push.rotate`).
function turn(sc, deg) {
  const r = sc.push?.rotate;
  if (!r) return;
  const l = sc.layers.find((x) => x.id === sc.push.layer);
  const el = world.querySelector(`:scope > .plane [data-id="${l.id}"]`);
  if (!el) return;
  // the pivot, in the cutout's own coordinates (left/top of the cutout = 0, 0)
  const ox = r.around.x - (l.x - l.w / 2);
  const oy = l.y + l.h - r.around.y;
  window.gsap.set(el, { rotation: deg, transformOrigin: `${ox}px ${oy}px` });
}

// Move a scene's cutout part of the way (k: 0 → 1) along its `push.morph`: turn and grow around the
// pivot. At k = 1 it lines up exactly with the next scene.
function morph(sc, k, kTurn = k) {
  const m = sc.push?.morph;
  if (!m) return;
  const l = sc.layers.find((x) => x.id === sc.push.layer);
  const el = world.querySelector(`:scope > .plane [data-id="${l.id}"]`);
  if (!el) return;
  const ox = m.pivot.x - (l.x - l.w / 2); // pivot in the cutout's own coordinates
  const oy = l.y + l.h - m.pivot.y;
  window.gsap.set(el, { rotation: m.rotate * kTurn, scale: Math.pow(m.scale, k), transformOrigin: `${ox}px ${oy}px` });
}

// A copy of the scene's main cutout as it looks right now, to fade out over the next scene.
function snapshot(sc) {
  const el = world.querySelector(`:scope > .plane [data-id="${sc.push?.layer ?? sc.layers[0].id}"]`);
  return el ? el.cloneNode(true) : null;
}

// Lay the copy over the scene that's now built (in its plane, so it moves with the camera), then fade it.
function dissolve(copy, duration) {
  if (!copy) return;
  copy.dataset.id = 'dissolving';
  const plane = world.querySelector(':scope > .plane');
  plane.appendChild(copy);
  window.gsap.to(copy, { opacity: 0, duration, ease: 'sine.inOut', onComplete: () => copy.remove() });
}

// ---------- cross-fading two layers ----------
// Opacity of the layer on top goes 0 → ½ before the swap (the next scene over the current one) and
// ½ → 0 after it (the previous scene over the new one), so the picture never jumps at the swap.

// Before the swap: show scene `id` in the overlap layer, `scale` times the main scene's size,
// around the point `origin` (CSS px). Starts invisible.
function ghostShow(id, scale, origin, opts = {}) {
  ghostClear();
  makeScene(id, ghostInner, null, opts);
  window.gsap.set(ghostInner, { scale, transformOrigin: `${origin.x}px ${origin.y}px` });
  window.gsap.set(ghost, { opacity: 0 });
  ghostOn = true;
  render();
}

// At the swap: the current scene's planes move into the overlap layer as they are (they keep the
// camera move they had at that moment), and scene `id` is built as the main scene.
// At the swap: the next scene is already drawn in the overlap layer, so its planes simply move down
// to become the main scene (nothing is rebuilt, so nothing has to load or paint again — rebuilding
// here used to flash). The current scene's planes move up into the overlap layer as they are.
function swapUnderGhost(id, z, x) {
  const old = [...world.querySelectorAll(':scope > .plane')];
  const incoming = [...ghostInner.querySelectorAll(':scope > .plane')];
  incoming.forEach((pl) => world.insertBefore(pl, ghost));
  window.gsap.set(ghostInner, { scale: 1, transformOrigin: '0px 0px' });
  old.forEach((pl) => ghostInner.appendChild(pl));
  adopt(id, incoming);
  Object.assign(cam, { z, x });
  ghostOn = true;
  render();
}

// Make the planes `els` (already in the main scene box) the camera's planes for scene `id`.
let panning = false; // a push is animating the pan itself
function adopt(id, els) {
  const planes = els.map((el) => {
    const depth = +el.dataset.depth;
    return { el, depth, D: distance(depth), k: el.dataset.k ? +el.dataset.k : 1 };
  });
  setPlanes(planes, focusOf(scenes[id]));
  current = id;
  const want = frameOf(scenes[id]);
  if (!panning && !samePan(pan, want)) {
    window.gsap.killTweensOf(pan); // never two framings pulling at once
    window.gsap.to(pan, { ...want, duration: reducedMotion() ? 0 : 1.2, ease: 'sine.inOut', onUpdate: fit });
  }
  sceneEl.dataset.scene = id;
  listeners.forEach((fn) => fn(id));
}

// Meadow → big tree: the big tree is the meadow seen closer, so keep every cutout where it is and just
// build the closer look into each plane (what the camera showed a moment ago), then hand the camera
// a fresh start. Nothing is rebuilt, nothing moves on screen.
// Hide cutouts that have left the screen entirely. Going in, the camera only pushes things further
// out, so they can't come back during the move. (Huge off-screen layers — the meadow's clouds and
// front grass at 10–15× — overload the GPU, which then drops other layers for a moment: flicker.)
function cullOffscreen() {
  const W = innerWidth;
  const H = innerHeight;
  const m = 80;
  for (const p of world.querySelectorAll(':scope > .plane .paper')) {
    if (p.style.visibility === 'hidden' || p.dataset.keep || p.dataset.entering) continue; // keep: this scene's own pieces (they may start off-screen to enter)
    const r = p.getBoundingClientRect();
    if (r.right < -m || r.left > W + m || r.bottom < -m || r.top > H + m) p.style.visibility = 'hidden';
  }
}

function becomeView(id, opts = {}) {
  const sc = scenes[id];
  let els = [...world.querySelectorAll(':scope > .plane')];
  for (const el of els) {
    const D = distance(+el.dataset.depth);
    const look = viewLook(id, D);
    let inner = el.querySelector(':scope > .view');
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'view';
      setLook(inner, 1, 0, 0);
      el.prepend(inner);
    }
    // anything sitting outside the wrapper (an earlier scene's own pieces) joins it, so it gets the look too
    for (const ch of [...el.children]) if (ch !== inner) inner.appendChild(ch);
    addLook(inner, look);
    el.dataset.k = (el.dataset.k ? +el.dataset.k : 1) * look.scale;
  }
  // this scene's own pieces: its picture (hidden at first), and e.g. the clouds that drop in
  for (const l of extrasOf(sc)) {
    const el = planeFor(world, l.depth, ghost);
    // made and decoded at the start of the push (see warmExtras), so nothing is built here
    let p = warm.get(l.id);
    if (p) {
      warm.delete(l.id);
      if (l.enter && opts.enterAt != null && !reducedMotion()) enterPiece(p, l, (performance.now() - opts.enterAt) / 1000);
    } else p = makePaper(l, { enterAt: opts.enterAt });
    p.dataset.keep = '1';
    if (l.withPicture) p.style.opacity = 0;
    el.appendChild(p);
  }
  els = [...world.querySelectorAll(':scope > .plane')];
  adopt(id, els);
  // z: the swap can happen before the camera arrives (layer 4): it then keeps pushing from here to 0
  Object.assign(cam, { z: opts.z ?? 0, x: 0 });
  render();
  if (!TEST.has('nocull')) cullOffscreen();
  // Layer 4: now that the two trees line up exactly, swap the meadow picture for this one
  if (sc.replace) {
    for (const id of sc.replace.drop ?? []) {
      world.querySelectorAll(`.plane [data-id="${id}"]`).forEach((el) => { el.style.visibility = 'hidden'; });
    }
    if (reducedMotion() || opts.enterAt == null) { mixPicture(sc, 1); hideReplaced(sc); }
    else {
      const m = { a: 0 };
      window.gsap.to(m, {
        a: 1, duration: sc.replace.fade ?? 1.8, ease: 'sine.inOut',
        onUpdate: () => mixPicture(sc, m.a),
        // once faded out, the meadow picture is hidden, so the graphics card can let go of it (tested
        // 2026-12-05: keeping it around at opacity 0 made the hills behind flicker more).
        onComplete: () => { if (!TEST.has('keep')) hideReplaced(sc); },
      });
    }
  }
}

function ghostClear() {
  ghostOn = false;
  setMainAlpha(1);
  ghost.style.zIndex = 2;
  window.gsap.killTweensOf(ghost);
  for (const pl of ghostInner.querySelectorAll('.plane')) {
    window.gsap.killTweensOf(pl.querySelectorAll('.paper'));
    pl.remove();
  }
  window.gsap.set(ghost, { opacity: 0, clearProps: 'transform' });
}

const swap = (id, z, x) => {
  build(id);
  Object.assign(cam, { z, x });
  render();
};

// ---------- moving between scenes ----------

// ---------- every layer keeps only what can be seen ----------
// Cutouts listed in a scene's `covered` (config/scenes.js) can't be seen once the camera has stopped
// there: hide them a moment after it stops, one per frame, and show them again (also one per frame)
// before the camera moves away.
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
let coverToken = 0;
function hideCovered(id) {
  const list = scenes[id]?.covered;
  if (!list?.length || TEST.has('nocovered')) return;
  const token = ++coverToken;
  setTimeout(async () => {
    for (const key of list) {
      if (token !== coverToken || busy || current !== id) return; // the camera moved on meanwhile
      for (const p of world.querySelectorAll(`:scope > .plane .paper[data-id="${key}"]`)) {
        if (p.style.visibility === 'hidden') continue; // already off (e.g. culled during the push)
        p.dataset.covered = '1';
        p.style.visibility = 'hidden';
      }
      await nextFrame();
    }
  }, 900); // after the camera has settled and the card has come up
}
async function showCovered() {
  coverToken++;
  const els = [...world.querySelectorAll(':scope > .plane .paper[data-covered]')];
  for (const p of els) {
    p.style.visibility = '';
    delete p.dataset.covered;
    await nextFrame();
  }
}

// One layer at a time: going from the meadow to outside passes through the big tree.
export async function goTo(id) {
  if (busy) {
    wanted = id; // don't drop it: go there once the current move finishes
    return false;
  }
  if (!scenes[id] || id === current) return false;
  if (!current) {
    build(id);
    hideCovered(id);
    return true;
  }
  busy = true; // nothing else may start while the covered cutouts come back
  await showCovered();
  busy = false;
  const from = order.indexOf(current);
  const to = order.indexOf(id);
  if (from < 0 || to < 0) {
    swap(id, 0, 0);
    return true;
  }
  const dir = Math.sign(to - from);
  if (dir > 0 && !reducedMotion()) {
    // Portrait screens (phones, a tablet held upright) go from the planet to the weather's layer in one
    // move: the build-up through the layers happens at the sides, which a portrait screen hardly shows.
    // Landscape keeps the layer-by-layer push. Decided when the move starts (2026-12-06).
    // #t=onepush / #t=chain force one or the other for testing.
    const portrait = TEST.has('onepush') || (!TEST.has('chain') && innerHeight > innerWidth);
    if (portrait && from === 0 && to > 1) await onePush(id);
    else await pushIn(to);
  } else {
    for (let i = from + dir; dir > 0 ? i <= to : i >= to; i += dir) {
      await step(order[i], dir > 0, i === to);
    }
  }
  if (wanted && wanted !== current) {
    const next = wanted;
    wanted = null;
    return goTo(next);
  }
  wanted = null;
  hideCovered(current);
  return true;
}

// ---------- the continuous push (going in) ----------
// Like a film's opening shot: one slow, steady push through every layer between here and the
// target, with no stops. Steady means the picture grows at the same rate the whole way (the camera
// moves in "zoom units", the log of the scale), so no layer rushes past. Cuts through a cover
// color fade in and out while the camera keeps moving. Only the start and the end ease.

const ZOOM_RATE = 0.5;    // how fast the picture grows: e^0.5 ≈ 1.65× per second at full speed
                          // (2026-12-05 late: 0.35 → 0.5, the designer found the whole push too slow)
const CUT_SCALE = 4;      // a cut pushes in this far (4×) while the cover color fades up
const ARRIVE_SCALE = 0.9; // after a cut, the next scene starts a little smaller and keeps pushing in
const COVER_OUT = 0.8;    // seconds for the cover color to fade away after a cut
const LAND = 1.8;         // when a cut is the last move, the new scene settles in over this many seconds
// The last zoom (layer 3 → 4) slows to a stop over LAST_TAIL × its steady length, with LAST_EASE (2026-12-10, designer
// picked in test-arrival.html). Was ×2 with 'power1.out': its last ~30 % barely moved while the meadow picture,
// blown up ~3.6×, sat soft on screen. sine.out at ×1.55 starts at about the same speed (π/2 ≈ 1.57) and stops sooner.
// Old values, to go back: LAST_TAIL = 2, LAST_EASE = 'power1.out'.
const LAST_TAIL = 1.55;
const LAST_EASE = 'sine.out';
const MORPH_MIN = 2.0;    // a morph (planet → meadow) takes at least this long, so the turn feels slow (was 3.0)
const DISSOLVE = 0.8;     // seconds for the old picture to fade into the new one (going out / reduced motion)
// Cross-fades going in, in timeline seconds (real time is ×1.25): half before the swap, half after.
const FADE_ZOOM = 0.8;    // each half for the zooms (meadow → tree → outside)
const FADE_MORPH = 0.8;   // each half for planet → meadow

const refDistance = (sc) =>
  distance((sc.push ? sc.layers.find((l) => l.id === sc.push.layer) : sc.layers[0]).depth);

// cam.z for a picture at distance D shown at scale e^u
const zFor = (D, u) => D * (1 - Math.exp(-u));

function buildPushIn(targetIndex) {
  const tl = window.gsap.timeline({ paused: true });
  let t = 0; // where the camera move is, in seconds (the cover fades overlap it)

  // Cross-fade to scene `next`, swapping at time `at`.
  // The incoming scene is always drawn on top: its opacity goes 0 → 1, while the outgoing scene
  // stays solid until halfway, then fades out (the pictures have transparent skies, so the old one
  // must fade too or it would show through). Before the swap the incoming scene is in the overlap
  // layer above the main scene; after it, the outgoing scene is in the overlap layer *below* the
  // main one — the stacking never changes on screen, so nothing jumps.
  //   Mid-path: the fade runs from `half` before the swap to `half` after; the camera keeps moving.
  //   Last move: the fade finishes at the swap, so nothing is still fading once the picture settles.
  const crossFade = (next, scale, origin, at, half, last) => {
    const start = last ? at - 2 * half : at - half;
    const dur = 2 * half;
    const f = { a: 0, swapped: false };
    const apply = () => {
      const inc = f.a;
      const out = Math.min(1, 2 * (1 - f.a));
      if (!f.swapped) {
        ghost.style.zIndex = 2;
        ghost.style.opacity = inc;
        setMainAlpha(out);
      } else {
        ghost.style.zIndex = 0;
        ghost.style.opacity = out;
        setMainAlpha(inc);
      }
    };
    tl.add(() => { f.enterAt = performance.now(); enterClock[next] = f.enterAt; ghostShow(next, scale, origin, { enterAt: f.enterAt }); f.swapped = false; f.a = 0; apply(); }, start);
    tl.fromTo(f, { a: 0 }, {
      a: 1, duration: dur, ease: last ? 'sine.inOut' : 'none', immediateRender: false,
      onUpdate: apply,
    }, start);
    tl.add(() => { swapUnderGhost(next, 0, 0); f.swapped = true; apply(); render(); }, at);
    tl.add(() => { ghostClear(); setMainAlpha(1); render(); }, start + dur);
  };
  let landsAfterCut = false;
  for (let i = order.indexOf(current); i < targetIndex; i++) {
    const last = i === targetIndex - 1;
    const sc = scenes[order[i]];
    const next = order[i + 1];
    const D = refDistance(sc);
    const p = { u: 0 };
    // Mid-path moves run at the steady rate. The last move slows to a stop instead: it starts at about the
    // same speed (LAST_EASE over LAST_TAIL × the length) and settles.
    const move = (u1) => {
      const steady = Math.abs(u1 - p.u) / ZOOM_RATE;
      const dur = last ? steady * LAST_TAIL : steady;
      tl.fromTo(p, { u: p.u }, {
        u: u1, duration: dur, ease: last ? LAST_EASE : 'none', immediateRender: false,
        onUpdate: () => { cam.z = zFor(D, p.u - (p.base ?? 0)); },
      }, t);
      // narrow screens: slide toward the next scene's framing during the same move
      const f0 = frameOf(sc);
      const f1 = frameOf(scenes[next]);
      if (!samePan(f0, f1)) {
        const q = { ...f0 };
        tl.fromTo(q, { ...f0 }, {
          ...f1, duration: dur, ease: last ? LAST_EASE : 'none', immediateRender: false,
          onStart: () => { panning = true; },
          onUpdate: () => setPan(q),
          onComplete: () => { panning = false; },
        }, t);
      }
      t += dur;
      return dur;
    };
    if (sc.push.morph) {
      // morph: turn + grow the picture until it lines up with the next scene, then fade across
      const lnS = Math.log(sc.push.morph.scale);
      // Last move: grow and turn together, slowing to a stop.
      // Mid-path: the turn eases in and out (it has stopped by the swap), while the growth speeds up
      // (ease-in) so that at the swap it's growing at about the same rate as the zoom that follows.
      const dur = last ? Math.max((2 * lnS) / ZOOM_RATE, MORPH_MIN) : Math.max((2 * lnS) / ZOOM_RATE, MORPH_MIN);
      const r = { k: 0, turn: 0 };
      tl.fromTo(r, { k: 0, turn: 0 }, {
        k: 1, turn: 1, duration: dur, immediateRender: false,
        ease: last ? 'power1.out' : 'none',
        onUpdate: () => {
          const e = last ? (x) => x : window.gsap.parseEase('power1.in');
          const et = last ? (x) => x : window.gsap.parseEase('sine.inOut');
          morph(sc, e(r.k), et(r.turn));
        },
      }, t);
      t += dur;
      // the meadow fades in over the last part of the turn (it's already where the planet is heading)
      crossFade(next, 1, { x: 0, y: 0 }, t, Math.min(FADE_MORPH, dur / 2), last);
    } else if (sc.push.scale) {
      // zoom: grow until the next scene lines up, swap with no cut
      const dur = move(Math.log(sc.push.scale));
      // cross-fade around the swap: the next scene appears inside this one (1 / scale its size,
      // around this scene's focus), and this one fades away inside the next
      if (scenes[next].view === order[i]) {
        // the next layer is this scene seen from closer: same cutouts, so no fade and no rebuild
        const nx = scenes[next];
        if (nx.replace && last) {
          // Layer 4 swaps its picture: start the swap (and the clouds, the floor) before the camera
          // has settled, so the fade doesn't wait for the slow end of the move. The two trees sit on the
          // same plane and line up all the way in, so they stay matched while the camera keeps going.
          // some weathers swap only once the camera has stopped (replace.lateIn: Stormy's heavy sky plus a
          // swap in motion made Chrome drop tiles, 2026-12-06)
          const late = TEST.has('late') || (nx.replace.lateIn ?? []).includes(stage.dataset.weather);
          const at = t - (late ? 0 : Math.min(nx.replace.lead ?? 1.6, dur * 0.6));
          const u1 = Math.log(sc.push.scale); // where this move ends
          tl.add(() => {
            const prog = p.u; // where the camera is right now
            p.base = u1;
            becomeView(next, { enterAt: performance.now(), z: zFor(D, prog - u1) });
          }, at);
        } else {
          tl.add(() => becomeView(next, { enterAt: performance.now() }), t);
        }
      } else {
        crossFade(next, 1 / sc.push.scale, focusOf(sc), t, Math.min(FADE_ZOOM, dur / 2), last);
      }
    } else {
      // cut: keep pushing while the cover color fades up, swap, and keep pushing in the new scene
      const color = sc.push.cover;
      const dur = move(Math.log(CUT_SCALE));
      if (sc.push.rotate) {
        // turn slowly the whole way in, at the same pace as the push
        const r = { deg: 0 };
        tl.fromTo(r, { deg: 0 }, {
          deg: sc.push.rotate.deg, duration: dur, ease: 'none', immediateRender: false,
          onUpdate: () => turn(sc, r.deg),
        }, t - dur);
      }
      tl.set(cover, { background: color }, t - dur);
      tl.to(cover, { opacity: 1, duration: dur * 0.45, ease: 'sine.in' }, t - dur * 0.45);
      const Dn = refDistance(scenes[next]);
      const ua = Math.log(ARRIVE_SCALE);
      tl.add(() => swap(next, zFor(Dn, ua), 0), t);
      tl.to(cover, { opacity: 0, duration: COVER_OUT, ease: 'sine.out' }, t);
      const q = { u: ua };
      // mid-path: keep the same steady rate; last move: settle in gently (the cover hides the change)
      const dur2 = last ? LAND : -ua / ZOOM_RATE;
      landsAfterCut = last;
      tl.fromTo(q, { u: ua }, {
        u: 0, duration: dur2, ease: last ? 'sine.out' : 'none', immediateRender: false,
        onUpdate: () => { cam.z = zFor(Dn, q.u); },
      }, t);
      t += dur2;
    }
  }
  tl.landsAfterCut = landsAfterCut;
  return tl;
}

// The pieces a scene adds when the camera arrives (layer 4: its picture, floor, clouds, band) are made
// and their pictures decoded at the start of the push, a few seconds early. Made at the swap itself,
// decoding the big picture froze the page for ~0.1 s right then, and the scene jumped (2026-12-05).
const warm = new Map(); // layer id → its cutout, ready to be placed
function warmExtras(id) {
  for (const l of extrasOf(scenes[id])) {
    if (warm.has(l.id)) continue;
    const p = makePaper(l, {}); // its entrance is played when it's placed
    p.querySelectorAll('img').forEach((img) => img.decode?.().catch(() => {}));
    warm.set(l.id, p);
  }
}

function pushIn(targetIndex) {
  const gsap = window.gsap;
  warm.clear();
  for (let i = order.indexOf(current) + 1; i <= targetIndex; i++) if (scenes[order[i]].view) warmExtras(order[i]);
  const tl = buildPushIn(targetIndex);
  busy = true;
  if (!TEST.has('fullfx')) setLight(true); // the weather draws every other frame during the push
  return new Promise((resolve) => {
    const done = () => { journey = null; busy = false; setLight(false); resolve(true); };
    // play the whole path with one gentle ease: slow start, steady middle, slow arrival
    journey = gsap.to(tl, {
      progress: 1,
      duration: tl.duration() * 1.25,
      // only ease the start: the last move slows to a stop by itself
      ease: 'sine.in',
      onComplete: done,
      onInterrupt: done,
    });
  });
}

// ---------- one push: planet → the weather's layer in a single move (portrait screens) ----------
// The designer's idea (2026-12-06): planet → meadow is the best-looking move, so every weather gets just
// one. The planet turns and grows as it does now (lining up with the meadow), and while it turns the
// camera keeps diving toward the tree (Cloudy) or the hollow (Rainy); the destination fades in during
// the dive, held exactly over the planet picture, and the planet fades out under it. The layers in
// between are never built. Props enter on the destination's own clock, from when it starts to fade in.
//   ONE_FADE: where in the move (0–1) the destination starts to show; it's fully there at the stop.
const ONE_RATE = 0.5 / 1.3; // zoom units per second, on average over the whole move
const ONE_MIN = 2.6, ONE_MAX = 4.5; // s
const ONE_FADE = 0.55;

// How the meadow maps onto layer `id`: point m on the meadow shows at Z·m + c there (world px, y down),
// i.e. a zoom by Z around the fixed point P. Built from the zooms between the layers (push.scale, focus).
function zoomTo(id) {
  let Z = 1, c = { x: 0, y: 0 };
  for (let i = 1; i < order.indexOf(id); i++) {
    const sc = scenes[order[i]];
    const s = sc.push.scale, F = focusOf(sc);
    Z *= s;
    c = { x: F.x + s * (c.x - F.x), y: F.y + s * (c.y - F.y) };
  }
  return { Z, P: { x: c.x / (1 - Z), y: c.y / (1 - Z) } };
}

// Hide the cutouts of `box` that are off the screen right now. Only zooming in follows, which pushes
// everything outward, so they can't come back (see cullOffscreen).
function cullIn(box) {
  const W = innerWidth, H = innerHeight, m = 80;
  for (const p of box.querySelectorAll('.paper')) {
    if (p.dataset.keep || p.dataset.entering || p._enter) continue;
    const r = p.getBoundingClientRect();
    if (r.right < -m || r.left > W + m || r.bottom < -m || r.top > H + m) p.style.visibility = 'hidden';
  }
}

function onePush(id) {
  const gsap = window.gsap;
  const planet = scenes[order[0]];
  const m = planet.push.morph;
  const art = planet.layers.find((x) => x.id === planet.push.layer);
  const el = world.querySelector(`:scope > .plane [data-id="${art.id}"]`);
  const { Z: Zt, P } = zoomTo(id);
  const L1 = Math.log(m.scale), L2 = Math.log(Zt), L = L1 + L2;
  const dur = Math.min(ONE_MAX, Math.max(ONE_MIN, L / ONE_RATE));
  const uTurn = Math.max(L1 / L, 0.45); // the turn takes at least this share of the move
  // the planet picture's own coordinates (its top-left corner = 0, 0) for the morph pivot and for P
  const left = art.x - art.w / 2, top = art.y + art.h; // y measured up in the config
  const O = { x: m.pivot.x - left, y: top - m.pivot.y };
  const Pl = { x: P.x - left, y: top - (WORLD.h - P.y) };
  const f0 = { ...pan }, f1 = frameOf(scenes[id]);
  const easeTurn = gsap.parseEase('sine.inOut');

  busy = true;
  panning = true;
  if (!TEST.has('fullfx')) setLight(true);
  let shown = false;
  const fade = { a: 0 };

  // u: 0 → 1 along the move, eased; the picture grows at a steady rate in zoom units (log of the scale)
  const apply = (u) => {
    const lam = u * L;
    const km = Math.min(1, lam / L1);                 // how far along the morph's own growth
    const Z = Math.exp(Math.max(0, lam - L1));        // and the dive past it
    const kt = easeTurn(Math.min(1, u / uTurn));
    // the morph (turn + grow around O) followed by the dive (zoom by Z around P) as one transform
    if (el) {
      gsap.set(el, {
        rotation: m.rotate * kt,
        scale: Math.pow(m.scale, km) * Z,
        x: (1 - Z) * (Pl.x - O.x),
        y: (1 - Z) * (Pl.y - O.y),
        transformOrigin: `${O.x}px ${O.y}px`,
      });
    }
    if (shown) gsap.set(ghostInner, { scale: Z / Zt, transformOrigin: `${P.x}px ${P.y}px` });
    setPan({
      x: f0.x + (f1.x - f0.x) * u,
      k: f0.k + (f1.k - f0.k) * u,
      lift: f0.lift + (f1.lift - f0.lift) * u,
    });
  };
  // 2026-12-07 performance pass (phone push dropped frames at layer 4): the destination used to be built
  // (100+ cutouts) and culled (a layout read per cutout) at the moment it appeared, mid-dive. Now it's built,
  // invisible, before the move starts, and culled for the camera as it will be at that moment; at the moment
  // itself only the entrances start and the fade begins.
  const uShow = ONE_FADE; // timeline time → u: power2.inOut at dur * ONE_FADE
  const uAt = gsap.parseEase('power2.inOut')(uShow);
  const prebuild = () => {
    ghostShow(id, 1, { x: 0, y: 0 }, { noEnter: true });
    ghost.style.zIndex = 2;
    // cull as the camera will see it when the destination appears (zooming in only pushes things outward,
    // so whatever is off-screen then stays off-screen); then put the camera back at the start
    shown = true;
    apply(uAt);
    render();
    cullIn(ghostInner);
    shown = false;
    apply(0);
    render();
  };
  const show = () => {
    // the destination, already at its final look, held over the planet by the overlap layer's scale
    const enterAt = performance.now();
    enterClock[id] = enterAt;
    shown = true;
    apply(prog.u);
    if (!reducedMotion()) {
      for (const p of ghostInner.querySelectorAll('.paper')) {
        if (!p._enter) continue;
        enterPiece(p, p._enter, 0);
        delete p._enter;
      }
    }
  };
  const prog = { u: 0 };
  prebuild();
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
    // two frames: the hidden destination is laid out and drawn before the planet starts to move
    const done = () => {
      journey = null;
      panning = false;
      busy = false;
      setLight(false);
      resolve(true);
    };
    if (!visible) { ghostClear(); return done(); } // hidden again in those two frames
    const tl = gsap.timeline({ onComplete: () => {
      swapUnderGhost(id, 0, 0);
      ghostClear();
      setMainAlpha(1);
      render();
      done();
    }, onInterrupt: done });
    tl.to(prog, { u: 1, duration: dur, ease: 'power2.inOut', onUpdate: () => apply(prog.u) }, 0);
    tl.add(show, dur * ONE_FADE);
    tl.fromTo(fade, { a: 0 }, {
      a: 1, duration: dur * (1 - ONE_FADE), ease: 'sine.inOut', immediateRender: false,
      onUpdate: () => {
        ghost.style.opacity = fade.a;
        // the planet starts fading a little later than the destination appears, but not as late as in
        // the layer-by-layer push: its rim showed through the destination's ground on phones
        setMainAlpha(Math.min(1, 1.4 * (1 - fade.a)));
      },
    }, dur * ONE_FADE);
    journey = tl;
  })));
}

function stopJourney() {
  if (journey) journey.kill();
  setLight(false);
  panning = false;
  ghostClear();
  window.gsap.set(cover, { opacity: 0 });
}

// One move between neighboring layers (going out, or with "Reduce motion"). `last` = the move ends here (ease out), otherwise keep going.
function step(id, inward, last = true) {
  const gsap = window.gsap;
  const outer = inward ? scenes[current] : scenes[id];
  const shot = pushShot(outer);
  busy = true;
  const tl = gsap.timeline();

  if (reducedMotion()) {
    cover.style.background = shot.color ?? 'var(--sky)';
    tl.to(cover, { opacity: 1, duration: 0.25 })
      .add(() => swap(id, 0, 0))
      .to(cover, { opacity: 0, duration: 0.25 });
  } else if (shot.kind === 'morph') {
    // going out from the meadow: show the planet lined up with the meadow, fade across, then unturn it
    if (inward) {
      const r = { k: 0 };
      tl.to(r, { k: 1, duration: MORPH_MIN, ease: 'power2.inOut', onUpdate: () => morph(outer, r.k) })
        .add(() => { const copy = snapshot(outer); swap(id, 0, 0); dissolve(copy, DISSOLVE); });
    } else {
      const copy = snapshot(scenes[current]);
      swap(id, 0, 0);
      morph(outer, 1);
      dissolve(copy, DISSOLVE);
      const r = { k: 1 };
      tl.to(r, { k: 0, duration: MORPH_MIN, ease: 'power2.inOut', onUpdate: () => morph(outer, r.k) }, 0.3);
    }
  } else if (shot.kind === 'zoom') {
    // continuous: the two scenes line up at the swap, so there's no cut
    const dur = 1.6;
    if (inward) {
      tl.to(cam, { z: shot.z, x: 0, duration: dur, ease: last ? 'power2.inOut' : 'power2.in' })
        .add(() => swap(id, 0, 0));
    } else {
      tl.add(() => swap(id, shot.z, 0))
        .to(cam, { z: 0, duration: dur, ease: last ? 'power2.out' : 'power2.inOut' });
    }
  } else {
    // paper-theatre cut through the cover color
    cover.style.background = shot.color;
    if (inward) {
      tl.to(cam, { z: shot.z, x: shot.x, duration: 1.3, ease: 'power2.in' })
        .to(cover, { opacity: 1, duration: 0.3 }, '-=0.3')
        .add(() => swap(id, PULL_BACK, 0))
        .to(cover, { opacity: 0, duration: 0.45 })
        .to(cam, { z: 0, duration: 1.1, ease: 'power2.out' }, '<');
    } else {
      tl.to(cam, { z: PULL_BACK, x: 0, duration: 0.9, ease: 'power2.in' })
        .to(cover, { opacity: 1, duration: 0.35 }, '-=0.35')
        .add(() => {
          swap(id, shot.z, shot.x);
          if (outer.push.rotate) {
            const r = { deg: outer.push.rotate.deg };
            turn(outer, r.deg);
            gsap.to(r, { deg: 0, duration: 1.4, ease: 'power2.out', onUpdate: () => turn(outer, r.deg) });
          }
        })
        .to(cover, { opacity: 0, duration: 0.35 })
        .to(cam, { z: 0, x: 0, duration: 1.4, ease: 'power2.out' }, '<');
    }
  }

  return new Promise((resolve) => {
    tl.eventCallback('onComplete', () => {
      busy = false;
      resolve(true);
    });
  });
}

// One layer in (+1) or out (−1). Does nothing at the innermost/outermost layer or mid-transition.
export function zoomStep(dir) {
  const next = order[order.indexOf(current) + dir];
  return next ? goTo(next) : Promise.resolve(false);
}

export const canZoom = (dir) => !!current && !!order[order.indexOf(current) + dir];
export const currentScene = () => current;
export const isBusy = () => busy;
export const isSceneShowing = () => visible; // a scene is on the screen (not the weather choice, not the opening)
export function onSceneChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------- showing and hiding the world ----------

// Not visible yet: fade in at the first layer (the planet), pause a moment, then step in to `id`.
// Already visible: just move there.
// `direct` (2026-12-09, one push a day): the camera pushes in from the planet only at dawn; coming back from the
// weather question later in the day, the world is simply there again: built at `id` and faded in, no journey.
export async function showScene(id, { direct = false } = {}) {
  if (visible) return goTo(id);
  visible = true;
  wanted = null;
  stopJourney();
  if (direct) {
    build(id);
    startCamera();
    Object.assign(cam, { x: 0, z: 0 });
    render();
    window.gsap.killTweensOf(sceneEl);
    await window.gsap.to(sceneEl, { autoAlpha: 1, duration: reducedMotion() ? 0.3 : 0.9, ease: 'sine.out' });
    if (!visible) return false;
    hideCovered(id);
    setGlass(false);
    return true;
  }
  const start = order.includes(id) ? order[0] : id;
  build(start);
  startCamera();
  const gsap = window.gsap;
  gsap.killTweensOf(sceneEl);
  if (reducedMotion()) {
    swap(start, 0, 0);
    await gsap.to(sceneEl, { autoAlpha: 1, duration: 0.3 });
  } else {
    // arrive: the world fades up while the camera drifts in a little
    Object.assign(cam, { x: 0, z: -0.25 });
    render();
    gsap.to(sceneEl, { autoAlpha: 1, duration: 0.7, ease: 'sine.out' });
    // (2026-12-05 late: drift 2 → 1.2 s, hold 0.7 → 0.3 s — the planet stayed too long;
    //  2026-12-06: still waited too long before moving: fade 0.9 → 0.7 s, drift 1.2 → 0.7 s, hold 0.3 → 0.1 s)
    const ready = picturesReady(); // decoding runs while the planet fades up
    await gsap.to(cam, { z: 0, duration: 0.7, ease: 'power2.out' });
    await new Promise((r) => setTimeout(r, 100)); // the planet is the wide shot: a beat, then in
    await ready; // usually done already (the weather's set started decoding while it was browsed)
  }
  if (!visible) return false; // hidden again meanwhile (e.g. "Start over")
  const arrived = await goTo(id);
  if (visible) setGlass(false); // in the world now: no more drops on the glass
  return arrived;
}

// ---------- changing the weather where you are (2026-12-09; interaction-guide §2, the weather window) ----------
// The day stays on layer 4: a new weather rolls in over the same place, no camera move. The sky and the weather
// animation crossfade (showWeather, called through `flip`); the old weather's own pieces fade out while the new
// one's fade in, as a season turns. The sheltering branch is the exception: it's lifted back up out of the frame
// when the rain stops, and lowered in again (its usual drop) once the new sky has turned.
// Wet and dry grass slopes crossfade too (the old picture is laid over the new one and fades).
// The clothesline isn't touched (its props keep hanging, js/promises.js).
//   changeWeatherHere(to, { flip }) – `flip()` sets the state's weather (it calls showWeather); returns a promise
//   that resolves once everything has settled.
const WX_OUT = 0.8;  // s: the old weather's pieces fade out
const WX_IN = 1.1;   // s: the new weather's pieces fade in
const WX_LIFT = 1.1; // s: the branch is lifted back up
const WX_DECODE = 1500; // ms: the most the new slopes may take to decode before the weather turns anyway
let changing = false;
export const isChangingWeather = () => changing;
export async function changeWeatherHere(to, { flip } = {}) {
  const sc = scenes[current];
  const from = stage.dataset.weather;
  if (!sc || !visible || changing || busy || to === from) return false;
  changing = true;
  // 0. (2026-12-11, iPhone Chrome crashed on the weather window) the new weather's slopes are decoded first, while
  //    nothing moves yet: the swap in step 3 then reuses those pictures. Before, they were decoded in the middle of
  //    the fade, with the old ones and their fading copies still on screen and the background hold (holdNow) decoding
  //    the whole set again at the same moment; the painted floor (2026-12-10) pushed that over an iPhone's memory
  //    and the page was killed. Never waits longer than WX_DECODE.
  const nextPics = [...new Set([...world.querySelectorAll('img[data-wet]')]
    .filter((img) => img._layer && img.offsetParent).map((img) => srcIn(img._layer, to)))] // only the ones on screen: hidden ones wait for holdSoon
    .map((src) => { const img = new Image(); img.src = src; return img; });
  await Promise.race([
    Promise.all(nextPics.map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()))),
    new Promise((r) => setTimeout(r, WX_DECODE)),
  ]);
  if (!visible || scenes[current] !== sc) { changing = false; return false; } // left meanwhile (e.g. Start over)
  const gsap = window.gsap;
  const quick = reducedMotion();
  const has = (l, w) => !l.weather || l.weather.split(' ').includes(w);
  const extras = (sc.extra ?? []).filter((l) => !testDrops(l));
  const leaving = extras.filter((l) => has(l, from) && !has(l, to));
  const arriving = extras.filter((l) => !has(l, from) && has(l, to));
  const elOf = (l) => world.querySelector(`:scope > .plane > .paper[data-id="${l.id}"]`);
  // the scene's own cutouts that show by weather (css/stage.css), not built per weather
  const shown = (el, w) => (el.dataset.weather ?? '').split(' ').includes(w);
  const cssPieces = [...world.querySelectorAll('.view .paper[data-weather]')];
  const cssOut = cssPieces.filter((el) => shown(el, from) && !shown(el, to));
  const cssIn = cssPieces.filter((el) => !shown(el, from) && shown(el, to));

  // 1. the new weather's pieces are built now, hidden (they only show once the weather flips), each in its plane
  //    and in the scene's order, so they stack as they would have if the scene had been built in this weather
  const built = [];
  for (const l of arriving) {
    const plane = planeFor(world, l.depth, ghost);
    const p = makePaper(l, {});
    const next = extras.slice(extras.indexOf(l) + 1).map(elOf).find((el) => el && el.parentElement === plane);
    plane.insertBefore(p, next ?? null);
    built.push([p, l]);
  }
  // 2. the old weather's pieces stay on screen while they fade (inline display beats the stylesheet)
  const outEls = [...leaving.map(elOf).filter(Boolean), ...cssOut];
  outEls.forEach((el) => { el.style.display = 'block'; });
  // the grass slopes: the old picture laid over the new one, fading
  const wetCopies = [...world.querySelectorAll('img[data-wet]')].map((img) => {
    const c = img.cloneNode();
    delete c.dataset.wet; // refreshGround mustn't swap the copy too
    img.after(c);
    return c;
  });
  // 3. the weather turns: sky, rain, light (showWeather) and the cutouts that show by weather
  built.forEach(([p, l]) => { if (l.enter !== 'drop') gsap.set(p, { opacity: 0 }); });
  cssIn.forEach((el) => gsap.set(el, { opacity: 0 }));
  flip?.();
  const tweens = [];
  // out
  for (const el of outEls) {
    const l = leaving.find((x) => x.id === el.dataset.id);
    if (l?.enter === 'drop' && !quick) {
      // lifted back up the way it came, swinging a little as it goes
      el.dataset.entering = '1'; // not landed any more: the rain stops landing on it (js/shelter.js)
      gsap.killTweensOf(el);
      gsap.set(el, { transformOrigin: l.pivot ?? (l.ownString ? '50% 0%' : '50% -1400px') });
      tweens.push(gsap.timeline()
        .to(el, { rotation: -0.8, duration: 0.35, ease: 'sine.out' })
        .to(el, { y: -(1000 - l.y + 200), rotation: 0.4, duration: WX_LIFT, ease: 'back.in(1.3)' }, '>-0.1'));
    } else tweens.push(gsap.to(el, { opacity: 0, duration: quick ? 0.3 : WX_OUT, ease: 'sine.inOut' }));
  }
  wetCopies.forEach((c) => tweens.push(gsap.to(c, { opacity: 0, duration: quick ? 0.3 : WX_IN, ease: 'sine.inOut' })));
  // in
  for (const [p, l] of built) {
    if (l.enter === 'drop') {
      // the branch comes down once the new sky has mostly turned (its usual entrance, js/stage.js enterPiece)
      if (quick) continue;
      p.style.visibility = 'hidden';
      tweens.push(gsap.delayedCall(0.7, () => { p.style.visibility = ''; enterPiece(p, { ...l, delay: 0 }, 0); }));
    } else tweens.push(gsap.to(p, { opacity: 1, duration: quick ? 0.3 : WX_IN, delay: quick ? 0 : 0.25, ease: 'sine.inOut' }));
  }
  cssIn.forEach((el) => tweens.push(gsap.to(el, { opacity: 1, duration: quick ? 0.3 : WX_IN, delay: quick ? 0 : 0.25, ease: 'sine.inOut' })));
  await Promise.all(tweens.map((t) => t.then?.() ?? t));
  // 4. tidy up: the old weather's built pieces go, the ones that show by weather are hidden by the stylesheet again
  leaving.map(elOf).filter(Boolean).forEach((el) => { gsap.killTweensOf(el); el.remove(); });
  cssOut.forEach((el) => { el.style.display = ''; gsap.set(el, { clearProps: 'opacity' }); });
  cssIn.forEach((el) => gsap.set(el, { clearProps: 'opacity' }));
  wetCopies.forEach((c) => c.remove());
  changing = false;
  nextPics.length = 0; // the slopes on screen hold them now
  holdSoon(); // only now: the new weather's set is held, the old one let go
  return true;
}

export function hideScene() {
  setGlass(true); // back to looking out of the window (choosing the weather)
  if (!visible) return;
  visible = false;
  stopJourney();
  window.gsap.killTweensOf(sceneEl);
  window.gsap.to(sceneEl, {
    autoAlpha: 0,
    duration: reducedMotion() ? 0.2 : 0.6,
    onComplete: () => { if (!visible) stopCamera(); },
  });
}

// ---------- the doors (2026-12-09; decision-log §2) ----------
// Tapping a door pushes the camera in on it (designer, 2026-12-09: the spotlight reads stronger, "honing in"): the paper
// scene grows around the door's own point, so the door stays where it is and the rest leans away. The sky (canvas)
// and the near weather stay as they are. One gentle move, not on the GPU-heavy push path: just the scene box scaling.
// Reduce motion: no push.
let focused = null;
const doorPaper = (id) => [...world.querySelectorAll(`:scope > .plane .paper[data-id="${id}"]`)].find((p) => p.offsetParent) ?? null;
// (designer, 2026-12-10) closer, and the door moves up into the top third so the words sit under it, not over it:
// phones put it a little higher still (their answers stack up from the bottom). The scene never pulls away from a
// screen edge: the move is clamped so the scene box still covers the whole screen.
// (designer's sketch, 2026-12-10) phones: the door sits top-right (ax: across, at: down), the question and answers
// take the rest of the screen under it; wide screens keep it centred.
const FOCUS = { phone: { scale: 1.75, at: 0.2, ax: 0.66, max: 3, words: 0.36 }, wide: { scale: 1.6, at: 0.3, ax: 0.5, max: 2.6 } }; // max: most zoom (phones 3: a door near the left edge needs it to reach the right)
// (2026-12-10, on a real phone) the door goes to the middle of the screen, right over the words: if the scene box
// can't slide that far at this zoom (the door is near its edge), the zoom grows just enough (up to 2.4×). The door
// also stays clear of the time sign: if they'd overlap, the door comes down under the sign.
export function focusOn(id, { scale } = {}) {
  const p = doorPaper(id);
  if (!p || focused || reducedMotion()) return;
  const W = innerWidth, H = innerHeight, f = H > W ? FOCUS.phone : FOCUS.wide;
  const r = p.getBoundingClientRect(), sr = sceneEl.getBoundingClientRect(); // measured at rest (scale 1, no move)
  const px = r.left + r.width / 2 - sr.left, py = r.top + r.height / 2 - sr.top;   // the door's middle, in the scene box
  // room to centre: the scene's left edge (sr.left + x) must stay ≤ 0 and its right edge ≥ W
  const cx = W * f.ax; // where the door's middle goes across the screen
  const need = Math.max(cx / Math.max(1, px + sr.left), (W - cx) / Math.max(1, sr.right - (r.left + r.width / 2)));
  // the time sign: if the door would sit under it, it has to come down below the sign, and near the scene's top edge
  // that takes more zoom too (designer, 2026-12-10: on the phone the plate still covered the mailbox)
  const sign = document.querySelector('.time-tag');
  const sb = sign && getComputedStyle(sign).visibility !== 'hidden' ? sign.getBoundingClientRect() : null;
  const under = (k) => sb && sb.right > cx - k * r.width / 2 && sb.left < cx + k * r.width / 2;
  const top0 = r.top - sr.top; // the door's top, in the scene box
  const needY = sb ? (sb.bottom + 14) / Math.max(1, top0) : 0;
  // a door low in the scene (the pillow): the scene's bottom edge must still reach the screen's, so moving it up to
  // the top third takes more zoom too (2026-12-10)
  const needDown = (H - H * f.at) / Math.max(1, sr.height - py);
  let k = scale ?? Math.min(f.max, Math.max(f.scale, need * 1.02, needDown * 1.02));
  if (scale == null && under(k)) k = Math.min(3, Math.max(k, needY * 1.02));
  let cy = H * f.at;
  if (under(k)) cy = Math.max(cy, sb.bottom + 14 + k * r.height / 2);
  // phones: the door's bottom stays above the question box (36% down, css/ui.css .story.is-q) and its care line
  if (f.words) cy = Math.max(k * r.height / 2 + 8, Math.min(cy, H * f.words - 40 - k * r.height / 2));
  const x = Math.min(-sr.left, Math.max(W - sr.left - k * sr.width, cx - sr.left - k * px));
  const y = Math.min(-sr.top, Math.max(H - sr.top - k * sr.height, cy - sr.top - k * py));
  // still under the sign (no room even at the most zoom)? the sign steps aside while the door is in focus
  const doorTop = sr.top + y + k * top0;
  document.body.classList.toggle('door-sign-off', !!(under(k) && doorTop < sb.bottom + 4));
  focused = id;
  document.body.classList.add('door-focus'); // the words sit lower on wide screens (js/choice.js place)
  pushScene({ x, y, k }, 1200, () => setTimeout(() => { followSpot(); checkSign(id); }, 60));
  window.__focusDebug = { W, H, sr: [sr.left, sr.top, sr.width, sr.height], door: [r.left, r.top, r.width, r.height], sign: sb && [sb.left, sb.bottom], k, x, y };
}
// After the move, look again at where the door really is (a phone's browser bars can make the sums above miss):
// if the sign still covers it, the sign steps aside.
function checkSign(id) {
  if (focused !== id) return;
  const p = doorPaper(id), sign = document.querySelector('.time-tag');
  if (!p || !sign) return;
  const d = p.getBoundingClientRect(), s = sign.getBoundingClientRect();
  if (s.right > d.left && s.left < d.right && s.bottom > d.top + 4) document.body.classList.add('door-sign-off');
}
export function unfocus() {
  if (!focused) return;
  focused = null;
  document.body.classList.remove('door-sign-off'); // the sign comes back down (its transition needs door-focus a moment longer)
  setTimeout(() => { if (!focused) document.body.classList.remove('door-focus'); }, 700);
  pushScene({ x: 0, y: 0, k: 1 }, 1100);
}
// The push-in runs on the compositor (Web Animations, 2026-12-10 performance pass): the GPU scales the layers it already
// has. Moved by script every frame (GSAP), the browser re-drew every picture at each new size: ~12× the raster work,
// the lag and the flashes. The spotlight still follows, read once a frame while the move runs.
let pushAnim = null, sceneAt = { x: 0, y: 0, k: 1 };
const sceneTf = (p) => `translate(${p.x}px, ${p.y}px) scale(${p.k})`;
function pushScene(to, ms, done) {
  const from = pushAnim ? new DOMMatrix(getComputedStyle(sceneEl).transform) : null;
  const start = from ? `translate(${from.e}px, ${from.f}px) scale(${from.a})` : sceneTf(sceneAt);
  pushAnim?.cancel();
  sceneEl.style.transformOrigin = '0px 0px';
  sceneEl.style.transform = sceneTf(to);
  sceneAt = to;
  const a = sceneEl.animate([{ transform: start }, { transform: sceneTf(to) }], { duration: ms, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' });
  pushAnim = a;
  if (!TEST.has('fullfx')) setLight(true); // the weather draws every other frame meanwhile, as on the camera's push
  const follow = () => { if (pushAnim !== a) return; followSpot(); requestAnimationFrame(follow); };
  requestAnimationFrame(follow);
  a.onfinish = () => { if (pushAnim === a) { pushAnim = null; setLight(false); } followSpot(); done?.(); };
}
// the spotlight (js/hotspots.js) rides along with the camera
let spotFollower = null;
export function onFocusMove(fn) { spotFollower = fn; }
function followSpot() { spotFollower?.(); }

// The mailbox (designer's art, 2026-12-09; tools/doors_web.py, tools/mailbox_flag.py): closed with the flag up = letters
// waiting. Opened, a few letters stand in its mouth; each answer, one fades away (designer: just a slow fade, nothing
// more); when the path lands the last ones go, the door closes and the flag comes down. The flag is its own cutout,
// turning around its knob.
const MAIL = { closed: 'assets/objects/mailbox/web/mailbox_closed.webp', open: 'assets/objects/mailbox/web/mailbox_body.webp' };
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => `assets/objects/mailbox/web/letter_${k}.webp`);
[MAIL.open, ...LETTERS].forEach((s) => { const i = new Image(); i.src = s; }); // ready before the first tap
// where the letters stand, in % of the mailbox picture: its open mouth is about 18–48% across, 15–50% down
const LETTER_SPOTS = [{ x: 21, w: 22, r: -9 }, { x: 25, w: 21, r: 4 }, { x: 18, w: 20, r: -3 }, { x: 28, w: 20, r: 10 }];

export function openMailbox(n = 4) {
  const p = doorPaper('mailbox');
  if (!p) return;
  const img = p.querySelector('.paper-img');
  if (img) img.src = MAIL.open;
  p.querySelectorAll('.mail-letter').forEach((l) => l.remove());
  const pics = [...LETTERS].sort(() => Math.random() - 0.5);
  for (let i = 0; i < Math.min(n, LETTER_SPOTS.length); i++) {
    const s = LETTER_SPOTS[i];
    const l = document.createElement('img');
    l.className = 'mail-letter';
    l.src = pics[i];
    l.alt = '';
    Object.assign(l.style, { position: 'absolute', left: `${s.x}%`, bottom: '50%', width: `${s.w}%`, height: 'auto',
      transform: `rotate(${s.r}deg)`, transformOrigin: '50% 100%', pointerEvents: 'none', zIndex: 2 });
    p.appendChild(l);
    window.gsap.fromTo(l, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: reducedMotion() ? 0.2 : 0.5, delay: 0.25 + i * 0.12, ease: 'sine.out' });
  }
}
// One letter fades away (the front one first). Resolves once it's gone.
export function fadeLetter() {
  const p = doorPaper('mailbox');
  const all = p ? p.querySelectorAll('.mail-letter') : [];
  const l = all[all.length - 1];
  if (!l) return Promise.resolve();
  l.classList.remove('mail-letter'); // counted as gone at once
  return new Promise((res) => window.gsap.to(l, { autoAlpha: 0, duration: reducedMotion() ? 0.2 : 0.9, ease: 'sine.inOut', onComplete: () => { l.remove(); res(); } }));
}
// The path has landed: the rest of the letters go one by one, the door closes, the flag comes down.
export async function emptyMailbox() {
  while (doorPaper('mailbox')?.querySelector('.mail-letter')) await fadeLetter();
  closeMailbox();
  flagDown(true);
}
// Not today: the door just closes, the letters still inside (they'll be there next time), the flag stays up.
export function closeMailbox() {
  const p = doorPaper('mailbox');
  if (!p) return;
  p.querySelectorAll('.mail-letter').forEach((l) => l.remove());
  const img = p.querySelector('.paper-img');
  if (img) img.src = MAIL.closed;
}
export function flagDown(down) {
  const img = doorPaper('mailbox_flag')?.querySelector('.paper-img');
  if (!img) return;
  window.gsap.to(img, { rotation: down ? 90 : 0, transformOrigin: '60% 33.8%', duration: reducedMotion() ? 0 : 0.7, ease: 'back.out(1.4)' });
}

// ---------- the birdhouse (interaction-guide §4, "The mailbox and the birdhouse"; 2026-12-10) ----------
// Reaching out brings something back: with each answer a bird flies in with a small thing, leaves it at its own spot
// on the house and flies off. Its own spot each, so nothing piles up. The things hang on the house, so they sway and
// swing with it (they're inside its cutout, and a gust turns them around the same point as the picture).
// On landing the bird that lives there flies off: someone was reached.
const HOUSE = { plain: 'assets/objects/birdhouse/web/birdhouse.webp', nest: 'assets/objects/birdhouse/web/birdhouse_nest.webp' };
const HOUSE_RATIO = 420 / 448; // the house picture's width / height
// In % of the house picture (its round hole: centre 49% across, 60% down; the board: 30–67% across at 88% down;
// the rope: 49% across, top 27%; the eave ends: 3% and 95% across at 62% down). The bird that lives there perches over
// the board and the hole's lower half, so the board's berries and button moved to places that show (designer's
// guide said board): berries hang from the right eave, the button sits on the roof. `twig` swaps in the nest.
// x, y = the thing's centre; w = its width; r = its own turn; img: w × h of its picture.
const GIFTS = [
  { id: 'bow', x: 49, y: 19, w: 22, r: 0, img: [200, 163] },        // tied onto the rope
  { id: 'feather', x: 79, y: 56, w: 19, r: 24, img: [200, 216] },   // tucked beside the hole
  { id: 'daisy', x: 21, y: 63, w: 14, r: -18, img: [200, 287] },    // tucked on the other side
  { id: 'bells', x: 50, y: 112, w: 13, r: 0, img: [200, 314] },     // hanging under the house
  { id: 'yarn', x: 12, y: 71, w: 20, r: 0, img: [200, 168] },       // hanging under the left eave
  { id: 'berries', x: 90, y: 72, w: 14, r: 0, img: [200, 235] },    // hanging under the right eave
  { id: 'twig', nest: true, x: 49, y: 66, w: 30 },                  // into the hole: the house gets its nest
  { id: 'button', x: 30, y: 38, w: 10, r: -12, img: [200, 198] },   // on the roof
];
const GIFT_SRC = (id) => `assets/objects/birdhouse/web/gift_${id}.webp`;
[HOUSE.nest, ...GIFTS.filter((g) => !g.nest).map((g) => GIFT_SRC(g.id))].forEach((s) => { const i = new Image(); i.src = s; });
const VISITORS = ['swallow', 'waxwing', 'dove', 'petrel']; // the chickadee lives there
const VISITOR_FACES = { swallow: 1, waxwing: -1, dove: 1, petrel: -1, chickadee: 1 }; // 1 = the picture faces right
const FLIGHT_FRAMES = 3;

// A bird flying across the screen (not part of the world: it flies over everything, under the words), its three
// poses swapped stop-motion style. `to` is a function, so a swaying house is met where it is now.
function flyBird(species, size, from, to, { hover = 0.35, onThere, away, dur = 1.1 } = {}) {
  const gsap = window.gsap;
  const el = document.createElement('div');
  el.className = 'door-bird';
  el.setAttribute('aria-hidden', 'true');
  const face = document.createElement('div');
  face.className = 'door-bird-face';
  el.appendChild(face);
  const pics = [];
  for (let n = 1; n <= FLIGHT_FRAMES; n++) {
    const img = document.createElement('img');
    img.alt = ''; img.draggable = false;
    img.src = `assets/objects/birds/flight/bird_${species}_${n}.webp`;
    Object.assign(img.style, { width: `${size}px`, left: `${-size / 2}px`, top: `${-size / 2}px` });
    if (n > 1) img.style.visibility = 'hidden';
    face.appendChild(img);
    pics.push(img);
  }
  document.body.appendChild(el);
  let t = 0, k = 0;
  const flap = (time, dms) => {
    t += dms / 1000;
    if (t < 0.1) return;
    t = 0; pics[k].style.visibility = 'hidden'; k = (k + 1) % pics.length; pics[k].style.visibility = '';
  };
  gsap.ticker.add(flap);
  const pos = { x: from.x, y: from.y, u: 0 };
  const facing = (dx) => gsap.set(face, { scaleX: (dx >= 0 ? 1 : -1) * (VISITOR_FACES[species] ?? 1) });
  const place = () => { el.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px)`; };
  const start = { ...from };
  facing((to().x) - from.x);
  place();
  const end = () => { gsap.ticker.remove(flap); el.remove(); };
  const tl = gsap.timeline();
  // in on a soft arc, easing into a hover where the thing goes (it follows the house as it sways)
  tl.to(pos, { u: 1, duration: dur, ease: 'power2.out', onUpdate: () => {
    const p = to(), u = pos.u;
    pos.x = start.x + (p.x - start.x) * u;
    pos.y = start.y + (p.y - start.y) * u - Math.sin(u * Math.PI) * 40;
    place();
  } });
  tl.add(() => onThere?.(), '+=0');
  tl.to(pos, { y: '-=6', duration: hover, ease: 'sine.inOut', yoyo: true, repeat: 1, onUpdate: place });
  // and away, up and out the other side
  tl.add(() => { const a = away(); facing(a.x - pos.x); gsap.to(pos, { x: a.x, y: a.y, duration: 1.3, ease: 'power1.in', onUpdate: place, onComplete: end }); });
  return tl;
}

// The house's spot for a gift, on screen now (a gust or the camera moves it: read it when needed).
function houseRect() { return doorPaper('birdhouse')?.getBoundingClientRect() ?? null; }
function houseAt(xPct, yPct) {
  const r = houseRect();
  if (!r) return { x: innerWidth * 0.75, y: innerHeight * 0.4 };
  return { x: r.left + (r.width * xPct) / 100, y: r.top + (r.height * yPct) / 100 };
}
function placeGift(g) {
  const p = doorPaper('birdhouse');
  if (!p) return null;
  const pimg = p.querySelector('.paper-img');
  if (g.nest) {
    if (pimg) pimg.src = HOUSE.nest;
    return pimg;
  }
  const hPct = g.w * (g.img[1] / g.img[0]) * HOUSE_RATIO; // its height, in % of the house's height
  const box = document.createElement('div');
  box.className = 'door-gift';
  box.dataset.gift = g.id;
  const left = g.x - g.w / 2, top = g.y - hPct / 2;
  // it turns with the house on a gust: around the house's own point (the rope's top, 50% 0%)
  Object.assign(box.style, { position: 'absolute', left: `${left}%`, top: `${top}%`, width: `${g.w}%`, height: `${hPct}%`,
    zIndex: 2, pointerEvents: 'none', transformOrigin: `${((50 - left) / g.w) * 100}% ${((0 - top) / hPct) * 100}%` });
  const img = document.createElement('img');
  img.alt = ''; img.draggable = false; img.src = GIFT_SRC(g.id);
  Object.assign(img.style, { display: 'block', width: '100%', height: '100%', transform: `rotate(${g.r}deg)` });
  box.appendChild(img);
  p.appendChild(box);
  return box;
}

let giftsGiven = 0;
// One answer: one bird, one thing. Resolves when the thing is in place.
export function birdBrings() {
  const g = GIFTS[giftsGiven % GIFTS.length];
  giftsGiven++;
  const gsap = window.gsap;
  if (reducedMotion() || !houseRect()) {
    const el = placeGift(g);
    if (el && !g.nest) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4 });
    return;
  }
  const r = houseRect();
  const size = Math.max(36, r.width * 0.42);
  const species = VISITORS[Math.floor(Math.random() * VISITORS.length)];
  const fromRight = r.left + r.width / 2 > innerWidth / 2;
  const from = { x: fromRight ? innerWidth + size : -size, y: Math.max(40, r.top - innerHeight * 0.18) };
  flyBird(species, size, from, () => { const a = houseAt(g.x, g.y); return { x: a.x, y: a.y - size * 0.28 }; }, {
    onThere: () => {
      const el = placeGift(g);
      if (!el) return;
      if (g.nest) gsap.fromTo(el, { opacity: 0.4 }, { opacity: 1, duration: 0.5 });
      else gsap.fromTo(el.firstChild, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.45, ease: 'back.out(2)' });
    },
    away: () => ({ x: fromRight ? -size * 1.5 : innerWidth + size * 1.5, y: -size * 1.5 }),
  });
}
// Not today: the things go again (only that door's questions build them, and closing builds nothing).
export function clearGifts() {
  giftsGiven = 0;
  const p = doorPaper('birdhouse');
  if (!p) return;
  p.querySelectorAll('.door-gift').forEach((g) => window.gsap.to(g, { opacity: 0, duration: 0.4, onComplete: () => g.remove() }));
  const img = p.querySelector('.paper-img');
  if (img) img.src = HOUSE.plain;
}
// Landing: the bird that lives there flies off, up and away (someone was reached). The things stay for the day.
export function residentFliesOff() {
  giftsGiven = 0;
  const p = doorPaper('birdhouse_bird');
  if (!p || p.style.visibility === 'hidden') return;
  const r = p.getBoundingClientRect();
  p.style.visibility = 'hidden';
  if (reducedMotion()) return;
  const start = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  const size = r.width;
  flyBird('chickadee', size, start, () => ({ x: start.x - size * 0.6, y: start.y - size * 0.9 }), {
    dur: 0.5, hover: 0.15,
    away: () => ({ x: -size * 2, y: -size * 2 }),
  });
}

// ---------- the pillow: rest makes the nest (decision-log §2; 2026-12-10) ----------
// With each answer one more soft thing gathers round the pillow, so by the end it's a nest; on landing the creature
// curls up in it under its blanket (js/creature.js). In % of the pillow picture (it's square-ish: 416 × 402); z 0 =
// behind the pillow, 2 = in front. Only cushions and the folded blanket (no cups in the scene).
const NEST = [
  { src: 'rainy/pillow_round_yellow_x2', x: -10, y: 30, w: 78, r: -10, z: 0, img: [414, 402] },   // behind, left
  { src: 'rainy/pillow_leaf_lilac_x2', x: 108, y: 30, w: 62, r: 16, z: 0, img: [330, 420] },     // behind, right
  { src: 'home/blanket_folded', x: -18, y: 84, w: 72, r: -4, z: 2, img: [401, 266] },            // in front, left
  { src: 'rainy/pillow_bolster_yellow_x2', x: 62, y: 96, w: 92, r: 3, z: 2, img: [410, 172] },   // in front, along the rug
  { src: 'home/pillow_sage', x: 52, y: -2, w: 66, r: 6, z: 0, img: [316, 304] },                  // behind, on top
];
const PILLOW_RATIO = 416 / 402;
NEST.forEach((n) => { const i = new Image(); i.src = `assets/objects/${n.src}.webp`; });
let nestBuilt = 0;
export function nestGrows() {
  const n = NEST[nestBuilt % NEST.length];
  nestBuilt++;
  const p = doorPaper('pillow');
  if (!p) return;
  const hPct = n.w * (n.img[1] / n.img[0]) * PILLOW_RATIO;
  const el = document.createElement('img');
  el.className = 'door-nest';
  el.alt = ''; el.draggable = false; el.src = `assets/objects/${n.src}.webp`;
  Object.assign(el.style, { position: 'absolute', left: `${n.x - n.w / 2}%`, top: `${n.y - hPct / 2}%`, width: `${n.w}%`,
    height: `${hPct}%`, zIndex: n.z, pointerEvents: 'none' });
  p.appendChild(el);
  const gsap = window.gsap;
  if (reducedMotion()) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4 });
  else gsap.fromTo(el, { opacity: 0, y: -14, rotation: n.r - 6 }, { opacity: 1, y: 0, rotation: n.r, duration: 0.6, ease: 'back.out(1.6)' });
}
export function clearNest() {
  nestBuilt = 0;
  doorPaper('pillow')?.querySelectorAll('.door-nest').forEach((e) => window.gsap.to(e, { opacity: 0, duration: 0.4, onComplete: () => e.remove() }));
}
export function nestKept() { nestBuilt = 0; } // landing: the nest stays for the day
