// Hanging task props: the things you promised yourself (decision log "吊掛的任務道具", 2026-12-07; claude/props-guide.md).
//
// Tapping an object is facing the thing; the pinned prop is what you promised and where you say "done". When an answer
// is sent, a prop tied to that task (an envelope, a phone handset, a box…) is pinned with a wooden clothespin to a
// clothesline across the sky: one look says what you promised, no words in the sky. It lives on its own layer, not in
// the scene: changing the weather, the camera pushing in and Return never move it, and it shows in every weather and
// on every layer. It doesn't show while choosing the weather or at "End the day": nothing from the world comes back to
// the home screen.
// The line exists only while there is a prop on it (props-guide §5). Each time the camera travels in to a scene, the
// line drops in once everything has arrived, then the props drop onto it one after another, like the hanging clouds
// and the canopy (designer, 2026-12-07).
// When a task is done, a paper bird flies in, plucks its prop off the line and carries it up into the clouds (props-guide
// §4; 2026-12-08). Birds only come for done things. The bird is the one that's common in the weather you're in when you
// finish it (BIRDS); it carries no string. The empty clothespin stays on the line until that spot is used again, or
// the line leaves with the last prop.
//
//   The list (state.promises) is global, plain data that could be saved as it is later (for now it's only in memory):
//     { id, taskId, smaller, text, weather, object, prop, slot }
//     prop – which picture (config/tasks.js `prop`; assets/objects/task_props/pinned/prop_<prop>.webp)
//     slot – which of the three fixed spots on the line it hangs in (SLOT_T)
//
//   newPromise({ taskId, smaller, text, weather, object, prop }) → the record (not added yet), or null when all three spots are taken
//   addPromise(record, { wait }) pins it: added to the list, and it drops onto the line. `wait`: it stays above the
//                       screen until releasePromise (it comes down to receive the task's words as they fly)
//   releasePromise(id)  a waiting prop drops in now (does nothing if it isn't waiting)
//   updatePromise(id, patch)
//   promiseRect(id)     the prop on screen where it hangs at rest, even while it's still coming down (where the task's
//                       words fly to)
//   catchWords(id)      a small bob as the words reach it
//   onPromiseTap(fn)    fn(id) when a prop is tapped, or pulled down off the line a little (js/steps/home.js)
//   carryAway(id, { weather, onGone }) a paper bird plucks it off the line and flies off with it; then it leaves the
//                       list (its spot is free). onGone() once the bird is out of sight (where the light comes in).
//                       Returns false if it isn't on the line.
//   letGoAway(id, { weather, onGone }) Let it go: the clothespin springs open and the wind takes the prop off sideways
//                       (no bird, no light); then it leaves the list. Returns false if it isn't on the line.
//   promises()          the list
//
// Pictures: assets/objects/task_props/pinned/ (the strung pictures with the string taken off, tools/prop_pins.py;
// pinned.json gives where the clothespin grips each one). The rope and the clothespin: assets/objects/clothesline/.
// Each prop is a real button named by the task itself; at least 44 px; the group is named "On the line", with no
// count (designer, 2026-12-10: "n of 3" read as a quest tracker and broke No numbers).
// Reduce motion: the line and the props fade in, nothing sways.
// Pull down to read (designer, 2026-12-08): the hand reaches for a pinned prop and tugs it down, as if taking it off the
// line to look at it; down to take, up to send. The prop follows the finger with resistance (the clothespin holds), the
// rope dips around it; let go after pulling far enough and it opens like a tap, springing back onto the line. It never
// comes off the clothespin: only a bird takes it (done) or the wind (let go). A tap still works.

import { getState, setState, subscribe } from './state.js';
import { reducedMotion } from './motion.js';
import { isBusy } from './stage.js';
import { arrival } from './arrival.js';
import { splashAt } from './tapsplash.js';

export const MAX_PROMISES = 3;

// The paper bird that comes for a finished task: the one you'd see in the weather you're in (designer, 2026-12-08).
//   Sunny swallow (out on fine days) · Cloudy waxwing (soft peach, like Cloudy's light) · Rainy dove (quiet, after the
//   rain) · Stormy storm petrel (flies in the storm) · Foggy chickadee (a little fluffed-up ball, low energy)
const BIRDS = { sunny: 'swallow', cloudy: 'waxwing', rainy: 'dove', stormy: 'petrel', foggy: 'chickadee' };
// Which way each picture faces (the bird is flipped to face the way it flies)
const FACES = { swallow: 1, waxwing: -1, dove: 1, petrel: -1, chickadee: 1 }; // 1 = right
const BIRD_POSES = 3;
const BIRD_SIZE = 0.8;  // the bird on screen: this × the props' scale (about as wide as a prop, a little more)
const FLAP = 0.1;       // s per picture while flying (stop motion, props-guide §4: 8–12 fps)

// ─── the clothesline (props-guide §5; values from the designer's phone test page, test-clothesline.html, 2026-12-07) ───
// Where the line hangs is measured from the top of the hollow on screen, so the props never hang in front of it on any
// screen: its lowest point is ABOVE_HOLLOW px (phone px, grown with the props) above the hollow's top.
//   Layer 4 (Rainy, Stormy, Foggy): under the lowered branch's canopy, as if the tree keeps your promises dry too
//   (on a 390 × 844 phone: meets the sides at 40% of the height; the canopy is raised on phones to make room,
//   config/scenes.js SHELTER_Y_TALL).
//   Layers 2 and 3 (Sunny's meadow, Cloudy's big tree): a little higher (on a 390 × 844 phone, Sunny: 31%).
// Portrait (taller than wide): the line runs off both side edges and sags SAG of the height in the middle.
// Landscape: a wide, shallow arc with both ends just above the top edge, off-centre to the right (ARC); on layers 2
// and 3 it hangs at a fixed height high in the sky (WIDE_FIXED).
const ABOVE_HOLLOW = { 2: 72, 3: 72, 4: 104 }; // layer 4: 54 → 104 (designer, 2026-12-10: too close to the mailbox)
// Landscape, layer 4: a little lower than the phones' rule gives (designer's sketch, 2026-12-08).
const ABOVE_HOLLOW_WIDE = { 2: 72, 3: 72, 4: 80 }; // 37 → 80 (2026-12-10, same)
// The hollow's top, as a share of the height of the scene picture it's drawn in (measured on phone and desktop renders).
const HOLLOW = { 2: { id: 'art', v: 0.605 }, 3: { id: 'art', v: 0.605 }, 4: { id: 'art4', v: 0.50 } };
// If the picture can't be found: as a share of the screen's height (portrait: where the line meets the sides;
// landscape: the arc's lowest point).
const LINE = {
  tall: { 2: 0.31, 3: 0.31, 4: 0.40 },
  wide: { 2: 0.30, 3: 0.30, 4: 0.36 },
};
const SAG = 0.045;
// Landscape: where the arc's ends are (share of the width) and how far above the screen (px). Off-centre to the right,
// over the tree and clear of Return (designer's sketches, 2026-12-08; was the middle 40%, 0.30–0.70, a deep V).
const ARC = {
  2: { x0: 0.19, x1: 0.98, top: -10 },
  3: { x0: 0.19, x1: 0.98, top: -10 },
  // (2026-12-09, world-guide §4) shifted left so the props clear the windows on the right of the trunk (was 0.24–0.985)
  4: { x0: 0.08, x1: 0.80, top: -10 },
};
// Landscape, layers 2 and 3: the tree is small and far away there, so measuring from the hollow hung the line low across
// the trunk; it hangs high in the sky instead, at a fixed share of the height (designer's sketch, 2026-12-08).
const WIDE_FIXED = { 2: 0.20, 3: 0.20 };
const LAYER = {}; // (2026-12-09) every weather is on layer 4 now (Sunny was 2, Cloudy 3); kept for Go outside later
const arc = () => ARC[LAYER[getState().weather] ?? 4];
// Three fixed spots along the line (never re-spaced when one comes or goes), as a share of its span across.
const SLOT_T = [0.15, 0.35, 0.55]; // (2026-12-09) shifted left: the right one hung over the window on the trunk (was 0.28, 0.5, 0.72)
const SLOT_T_WIDE = [0.25, 0.5, 0.75];
// Pull down to read: the finger must move this far down (px) to open it; the prop and the rope give way at most
// TUG_MAX px (phone px, grown with the props), with more resistance the further it goes; the dip spreads TUG_SPREAD of
// the screen's width (portrait) or of the arc's span (landscape) either side.
const PULL = 40;
const TUG_MAX = 30;
const TUG_SPREAD = 0.2;
// Sizes on a phone, in px; on bigger screens everything grows with the props (ratio to the phone's prop scale).
const ROPE = 8;          // rope thickness
const PIN_H = 31;        // clothespin height
const PIN_ABOVE = 0.58;  // share of the clothespin above the line
const SIGN_CLEAR = 8;    // phones: between the time sign's lower edge and the top of a clothespin under it (computeLow)
const SIGN_RATIO = 750 / 707; // the time sign's picture (assets/objects/hanging/sign_time.webp), height / width
const GAP = 2;           // between the rope's lower edge and the top of the prop
const PROP_SIZE = 0.7;   // props are 70% of the size they had on strings (designer, 2026-12-10: was 85%)
const TILT = 0.6;        // the side props lean with 60% of the line's slope
const PHONE_SCALE = 0.078; // scale() on a 390-wide phone: the sizes above are for that
// Ropes (twisted or braided only: a plain strip doesn't read as rope). One is picked at random each time the line drops
// in, from the ones that show in this weather: the pale Cloudy and Foggy skies lose the light ropes.
const ROPES = ['cotton', 'jute', 'twist', 'braid_stripe', 'braid_faded'];
const LIGHT_ROPES = new Set(['cotton', 'braid_stripe', 'braid_faded']);
const PALE_SKIES = new Set(['cloudy', 'foggy']);

const tall = () => innerHeight > innerWidth;
// On screen, px per px of the 2x cutouts (a prop ~1000 px wide in the cutout is ~80 px on a phone, ~120 on a computer):
// a little smaller than the tappable objects.
const scale = () => (tall() ? Math.min(0.095, Math.max(0.07, innerWidth * 0.0002)) : Math.min(0.13, Math.max(0.09, innerHeight * 0.00014)));
const grow = () => scale() / PHONE_SCALE;

// The lowest point of the line on this screen (measured once each time the props are placed).
let lowY = null;
function computeLow() {
  const H = innerHeight;
  const layer = LAYER[getState().weather] ?? 4;
  const pic = [...document.querySelectorAll(`.plane .paper[data-id="${HOLLOW[layer].id}"]`)]
    .map((e) => ({ e, r: e.getBoundingClientRect() }))
    .find(({ e, r }) => r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.5);
  if (!tall() && WIDE_FIXED[layer] != null) return H * WIDE_FIXED[layer];
  let y = pic ? pic.r.top + HOLLOW[layer].v * pic.r.height - (tall() ? ABOVE_HOLLOW : ABOVE_HOLLOW_WIDE)[layer] * grow()
    : (tall() ? H * (LINE.tall[layer] + SAG) : H * LINE.wide[layer]);
  // (designer, 2026-12-10) Phones: never up against the time sign. On shorter phones the hollow sits high enough that
  // the rule above hung the line (and the clothespins on it) across the sign; where the line passes under the sign,
  // the top of the clothespins stays SIGN_CLEAR px (grown with the props) below the sign's lower edge.
  // The sign's place where it hangs at rest, from its layout box (offsetLeft/Top/Width: no swing, no fade, no hiding while
  // the hour changes) and the picture's own proportions (SIGN_RATIO), so the line doesn't move each time the sign does.
  if (tall()) {
    const t = document.querySelector('.time-tag');
    if (t && t.offsetWidth > 0) {
      const W = innerWidth, left = t.offsetLeft, right = left + t.offsetWidth, bottom = t.offsetTop + t.offsetWidth * SIGN_RATIO;
      const u = Math.min(Math.max(left, 0), Math.max(W - right, 0)) / W; // the sign's end nearest a side edge
      const need = bottom + (PIN_H * PIN_ABOVE + SIGN_CLEAR) * grow() + H * SAG * (1 - 4 * u * (1 - u));
      y = Math.max(y, need);
    }
  }
  // never off the top, never down among the objects
  y = tall() ? Math.min(Math.max(y, H * (0.12 + SAG)), H * 0.6) : Math.min(Math.max(y, H * 0.15), H * 0.6);
  return y;
}
const measure = () => { lowY = computeLow(); };
// The scene can still be settling when a prop is pinned (or the window was resized): every half second, check where
// the hollow is and move the line if it moved.
let since = 0;
function recheck(s) {
  since += s;
  if (since < 0.5) return;
  since = 0;
  if (lowY == null || Math.abs(computeLow() - lowY) > 1.5) placeAll();
}

// The line's curve on this screen: y at x, and its slope.
function lineAt(x) {
  const p = restAt(x);
  if (!tug.d) return p;
  const k = dipAt(x);
  return { y: p.y + k.y, slope: p.slope + k.slope };
}
function restAt(x) {
  const W = innerWidth, H = innerHeight;
  if (lowY == null) measure();
  if (tall()) {
    const t = x / W, edge = lowY - H * SAG;
    return { y: edge + H * SAG * 4 * t * (1 - t), slope: (H * SAG * 4 * (1 - 2 * t)) / W };
  }
  const A = arc(), xa = W * A.x0, xb = W * A.x1, mid = (xa + xb) / 2, half = (xb - xa) / 2;
  const u = (x - mid) / half; // −1 … 1 across the arc
  return { y: lowY - (lowY - A.top) * u * u, slope: (-2 * (lowY - A.top) * u) / half };
}
// A prop being pulled: the rope dips around it (a soft bell, deepest at the clothespin).
const tug = { x: 0, d: 0 };
function dipAt(x) {
  const span = tall() ? innerWidth : innerWidth * (arc().x1 - arc().x0);
  const sg = span * TUG_SPREAD, u = (x - tug.x) / sg, e = Math.exp(-u * u);
  return { y: tug.d * e, slope: tug.d * e * (-2 * u / sg) };
}
function slotX(slot) {
  const W = innerWidth;
  if (tall()) return SLOT_T[slot] * W;
  const A = arc();
  return W * (A.x0 + (A.x1 - A.x0) * SLOT_T_WIDE[slot]);
}

// How a pinned prop moves in the weather (the hanging props' rule, decision log "舞台道具"): Stormy swings wider,
// Foggy is almost still, Sunny a light sway. Pinned, so smaller than on a string. Degrees each way, seconds per swing,
// steady lean (− = left, with the rain).
const SWING = {
  sunny: { amp: 0.7, period: 4.4, lean: 0 },
  cloudy: { amp: 0.5, period: 5.2, lean: 0 },
  rainy: { amp: 0.4, period: 5.6, lean: -0.2 },
  stormy: { amp: 1.8, period: 2.3, lean: -0.8 },
  foggy: { amp: 0.12, period: 7.5, lean: 0 },
};
const CALM = { amp: 0.4, period: 5, lean: 0 };

let flight = null; // birds/flight/flight.json: per picture { w, h, footX, footY (where the prop hangs from), scale }
let sizes = null; // pinned.json: per picture { w, h, pinX, pinY (where the clothespin grips), bottom, scale }
const tiles = {};  // rope name → Image
let pinImg = null;
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const ready = Promise.all([
  fetch('assets/objects/task_props/pinned/pinned.json').then((r) => r.json()).then((j) => { sizes = j; }).catch(() => {}),
  ...ROPES.map((n) => load(`assets/objects/clothesline/rope_${n}.webp`).then((i) => { tiles[n] = i; })),
  load('assets/objects/clothesline/clothespin.webp').then((i) => { pinImg = i; }),
  fetch('assets/objects/birds/flight/flight.json').then((r) => r.json()).then((j) => { flight = j; }).catch(() => {}),
]);

let layer = null;
let line = null;    // { el (canvas), rope (name), up (shown) }
const live = new Map(); // id → { rec, el, drop, swing, glow, motes, pic, img, pin, btn, wob: { r }, phase, tilt }
const empties = new Map(); // slot → the same kind of record, its prop carried off: only the clothespin left on the line
const dropping = new Set(); // ids that drop in when they appear
const waiting = new Set();  // ids held above the screen until releasePromise
let tapFn = null;
let shown = false;

export const onPromiseTap = (fn) => { tapFn = fn; };
// `?? []`: never trust the list to be there (a phone holding an older cached state.js doesn't have it; 2026-12-07)
export const promises = () => getState().promises ?? [];

// A little enchantment (designer, 2026-12-07): hanging things read poorly on some days, and they are not ordinary paper.
// A soft warm light behind each one, breathing slowly, and a few specks of light that drift down from it and fade,
// like a bit of the magic that holds it up. Round and falling, never the objects' four-pointed twinkle (which
// says "tap me"): storytelling, not a call for attention. CSS only (opacity / transform on a few small pieces).
// Reduce motion: the light stays still, no specks.
const MOTES = [
  { u: 0.28, v: 0.62, d: 0, t: 4.6, dx: -5 },
  { u: 0.62, v: 0.55, d: 1.7, t: 5.2, dx: 6 },
  { u: 0.45, v: 0.78, d: 3.1, t: 4.2, dx: -3 },
  { u: 0.74, v: 0.7, d: 4.4, t: 5.6, dx: 4 },
];

const uid = () => `promise_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function newPromise({ taskId, smaller = false, text, weather, object, prop }) {
  const used = new Set(promises().map((b) => b.slot));
  const free = [0, 1, 2].filter((i) => !used.has(i));
  if (!free.length) return null;
  return {
    id: uid(),
    taskId,
    smaller,
    text,
    weather,
    object,
    prop: prop ?? 'box',
    slot: free[Math.floor(Math.random() * free.length)],
  };
}

export function addPromise(rec, { wait = false } = {}) {
  (wait ? waiting : dropping).add(rec.id);
  setState({ promises: [...promises(), rec] });
}

export function releasePromise(id) {
  if (!waiting.delete(id)) return;
  const h = live.get(id);
  if (h && shown && !layer.hidden) drop(h);
}

export function updatePromise(id, patch) {
  setState({ promises: promises().map((b) => (b.id === id ? { ...b, ...patch } : b)) });
}

export function promiseRect(id) {
  const h = live.get(id);
  if (!h) return null;
  const r = h.btn.getBoundingClientRect();
  const dy = window.gsap.getProperty(h.drop, 'y') || 0; // still coming down: where it will hang
  return new DOMRect(r.left, r.top - dy, r.width, r.height);
}

// The words land on it: it gives a small bob on its clothespin.
export function catchWords(id) {
  const h = live.get(id);
  if (!h || reducedMotion()) return;
  const gsap = window.gsap;
  gsap.killTweensOf(h.wob);
  gsap.timeline()
    .to(h.wob, { r: 1.6, duration: 0.18, ease: 'sine.out' })
    .to(h.wob, { r: -0.9, duration: 0.45, ease: 'sine.inOut' })
    .to(h.wob, { r: 0, duration: 0.6, ease: 'sine.inOut' });
}

// ─── the layer ────────────────────────────────────────────────────────────────
// Over the near weather and the dimming that comes with a question (so a promise is never lost in the dark), under the
// words (z 11) and the corner buttons (z 12). js/hotspots.js puts its dimming veil right after #fx-front, which keeps
// it under this layer. The rope is a canvas at the back of the layer; the props (with their clothespins) are in front.
function ensure() {
  if (layer) return;
  layer = document.createElement('div');
  layer.className = 'promises';
  layer.setAttribute('role', 'group');
  layer.hidden = true;
  document.getElementById('fx-front').after(layer);
  const c = document.createElement('canvas');
  c.className = 'promise-line';
  c.setAttribute('aria-hidden', 'true');
  layer.appendChild(c);
  line = { el: c, rope: null, up: false };
  layer.addEventListener('click', (e) => {
    if (swallowClick) { swallowClick = false; return; } // a pull just ended here: it already opened (or didn't)
    const b = e.target.closest('.promise-btn');
    if (b && !document.body.classList.contains('story-open')) {
      if (!e.clientX && !e.clientY) { const r = b.getBoundingClientRect(); splashAt(r.left + r.width / 2, r.top + r.height / 2, Math.min(r.width, r.height)); } // a key press (a finger: js/tapsplash.js)
      tapFn?.(b.dataset.promise);
    }
  });
  layer.addEventListener('pointerdown', pullStart);
  layer.addEventListener('pointermove', pullMove);
  layer.addEventListener('pointerup', (e) => pullEnd(e));
  layer.addEventListener('pointercancel', (e) => pullEnd(e, true));
  addEventListener('resize', placeAll);
}

// ─── pull down to read ────────────────────────────────────────────────────────
let pull = null;          // { h, pid, x, y, moved }
let swallowClick = false; // a pull just ended on this button: its click isn't a tap
let tugFrame = 0;
function pullStart(e) {
  const b = e.target.closest('.promise-btn');
  if (!b || e.button > 0 || document.body.classList.contains('story-open') || document.body.classList.contains('talk-open')) return;
  const h = live.get(b.dataset.promise);
  if (!h || h.el.dataset.leaving || window.gsap.isTweening(h.drop)) return; // still dropping in, or being carried off
  swallowClick = false;
  b.setPointerCapture(e.pointerId);
  window.gsap.killTweensOf(tug);
  pull = { h, pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  tug.x = slotX(h.rec.slot);
}
function pullMove(e) {
  if (!pull || e.pointerId !== pull.pid) return;
  const dx = e.clientX - pull.x, dy = e.clientY - pull.y;
  if (!pull.moved && Math.hypot(dx, dy) > 8) pull.moved = true;
  if (!pull.moved || reducedMotion()) return;
  const m = TUG_MAX * grow(), down = Math.max(0, dy);
  tug.d = m * (1 - Math.exp(-down / m)); // gives way less and less: the clothespin holds
  drawTug();
}
function pullEnd(e, cancelled = false) {
  if (!pull || e.pointerId !== pull.pid) return;
  const { h, moved, x, y } = pull;
  pull = null;
  if (!moved) return; // a tap: the click that follows handles it
  swallowClick = true;
  setTimeout(() => { swallowClick = false; }, 400); // in case no click follows
  const dx = e.clientX - x, dy = e.clientY - y;
  const open = !cancelled && dy > PULL && dy > Math.abs(dx) * 0.8;
  springBack();
  if (open && live.has(h.rec.id)) tapFn?.(h.rec.id);
}
// Redraw the rope and move the props with it (once per frame at most).
function drawTug() {
  if (tugFrame) return;
  tugFrame = requestAnimationFrame(() => {
    tugFrame = 0;
    if (line?.up) drawLine();
    for (const h of live.values()) {
      if ((h.el.dataset.leaving && !h.shaking) || waiting.has(h.rec.id) || window.gsap.isTweening(h.drop)) continue;
      window.gsap.set(h.drop, { y: tug.d ? dipAt(slotX(h.rec.slot)).y : 0 });
    }
  });
}
// Let go: the rope springs back, the prop bounces once on its clothespin.
function springBack() {
  const gsap = window.gsap;
  if (!tug.d) return;
  gsap.to(tug, { d: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)', onUpdate: drawTug, onComplete: drawTug });
}

// Pick a rope for this weather (each time the line drops in).
function pickRope() {
  const pale = PALE_SKIES.has(getState().weather);
  const pool = ROPES.filter((n) => tiles[n] && !(pale && LIGHT_ROPES.has(n)));
  line.rope = pool[Math.floor(Math.random() * pool.length)] ?? null;
}

// Draw the rope along the curve: the tile repeats in thin slices that follow the curve, never stretched (stretching
// drags the twist out of shape).
function drawLine() {
  if (!line) return;
  const c = line.el, dpr = Math.min(devicePixelRatio || 1, 3);
  const W = innerWidth, H = innerHeight;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  c.style.width = `${W}px`; c.style.height = `${H}px`;
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const tile = tiles[line.rope];
  if (!tile) return;
  const th = ROPE * grow(), tw = tile.width * (th / tile.height);
  const x0 = tall() ? -12 : W * arc().x0 - 4, x1 = tall() ? W + 12 : W * arc().x1 + 4;
  let s = 0, prev = lineAt(x0).y;
  for (let x = x0; x < x1; x += 1) {
    const p = lineAt(x);
    if (p.y < -th && !tall()) { prev = p.y; continue; } // above the screen
    s += Math.hypot(1, p.y - prev); prev = p.y;
    const u = ((s % tw) / tw) * tile.width;
    const sw = Math.min((tile.width / tw) * 1.6, tile.width - u);
    ctx.save(); ctx.translate(x, p.y); ctx.rotate(Math.atan(p.slope));
    ctx.drawImage(tile, u, 0, sw, tile.height, 0, -th / 2, 1.6, th);
    ctx.restore();
  }
}

// The line drops in from above (reduce motion: fades in); it leaves when the last prop has gone.
function lineIn(delay = 0) {
  const gsap = window.gsap;
  if (!line.rope) pickRope();
  drawLine();
  line.up = true;
  gsap.killTweensOf(line.el);
  if (reducedMotion()) { gsap.fromTo(line.el, { opacity: 0, y: 0 }, { opacity: 1, duration: 0.6, delay }); return; }
  const from = -(lineAt(innerWidth / 2).y + 40);
  gsap.fromTo(line.el, { y: from, opacity: 1 }, { y: 0, duration: 0.9, delay, ease: 'back.out(1.3)' });
}
function lineOut() {
  for (const slot of [...empties.keys()]) clearEmpty(slot, true); // the empty clothespins go with the line
  if (!line?.up) return;
  line.up = false;
  window.gsap.to(line.el, { opacity: 0, duration: reducedMotion() ? 0.15 : 0.4 });
}

function place(h) {
  const s = sizes?.[`prop_${h.rec.prop}`];
  if (!s) return;
  const g = grow();
  const k = (scale() / (s.scale ?? 1)) * PROP_SIZE;
  const x = slotX(h.rec.slot), p = restAt(x); // at rest: a pull moves .promise-drop, not this
  const w = s.w * k, hh = s.h * k, px = s.pinX * k, py = s.pinY * k;
  const top = (ROPE / 2 + GAP) * g; // the prop's grip point hangs this far below the line
  // the prop's spot = where the clothespin grips the line; it leans with the line and sways around that point
  h.el.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  h.tilt = (Math.atan(p.slope) * 180 / Math.PI) * TILT;
  Object.assign(h.img.style, { width: `${w.toFixed(1)}px`, height: `${hh.toFixed(1)}px`, left: `${(-px).toFixed(1)}px`, top: `${(top - py).toFixed(1)}px` });
  // the clothespin over the line, a little more of it above
  const ph = PIN_H * g, pw = pinImg ? pinImg.width * (ph / pinImg.height) : ph * 0.37;
  Object.assign(h.pin.style, { width: `${pw.toFixed(1)}px`, height: `${ph.toFixed(1)}px`, left: `${(-pw / 2).toFixed(1)}px`, top: `${(-ph * PIN_ABOVE).toFixed(1)}px` });
  // the button covers the prop, not the line; at least 44 px
  const pTop = top - py + Math.max(0, py - 2), pBot = top - py + s.bottom * k;
  const cx = -px + w / 2;
  const bw = Math.max(44, w * 0.86), bh = Math.max(44, pBot - pTop);
  const by = (pTop + pBot) / 2 - bh / 2;
  Object.assign(h.btn.style, { width: `${bw.toFixed(1)}px`, height: `${bh.toFixed(1)}px`, left: `${(cx - bw / 2).toFixed(1)}px`, top: `${by.toFixed(1)}px` });
  h.dropFrom = -(p.y + pBot + 40); // far enough up that the whole prop starts above the screen
  // the light behind the prop, and where the specks start (spread over it)
  const gw = Math.max(w, pBot - pTop) * 1.45, gcy = (pTop + pBot) / 2;
  Object.assign(h.glow.style, { width: `${gw.toFixed(1)}px`, height: `${gw.toFixed(1)}px`, left: `${(cx - gw / 2).toFixed(1)}px`, top: `${(gcy - gw / 2).toFixed(1)}px` });
  h.motes.forEach((el, i) => {
    const m = MOTES[i];
    el.style.left = `${(-px + m.u * w).toFixed(1)}px`;
    el.style.top = `${(pTop + m.v * (pBot - pTop)).toFixed(1)}px`;
  });
  h.swing.style.transform = `rotate(${h.tilt.toFixed(3)}deg)`;
}
function placeAll() {
  measure();
  if (line?.up) drawLine();
  for (const h of live.values()) place(h);
  for (const h of empties.values()) place(h);
}

function make(rec) {
  clearEmpty(rec.slot); // a new prop takes the spot where an empty clothespin was left
  const el = document.createElement('div');
  el.className = 'promise';
  el.dataset.promise = rec.id;
  el.innerHTML = `
    <div class="promise-drop"><div class="promise-swing">
      <div class="promise-glow" aria-hidden="true"></div>
      <img class="promise-img" alt="" draggable="false" src="assets/objects/task_props/pinned/prop_${rec.prop}.webp">
      <img class="promise-pin" alt="" draggable="false" src="assets/objects/clothesline/clothespin.webp">
      ${MOTES.map((m) => `<i class="promise-mote" aria-hidden="true" style="--d:${m.d}s;--t:${m.t}s;--dx:${m.dx}px"></i>`).join('')}
      <button type="button" class="promise-btn" data-promise="${rec.id}"></button>
    </div></div>`;
  // three wrappers, each moved by one thing only: .promise its spot on the line, .promise-drop the drop in (GSAP),
  // .promise-swing the lean and the sway around the clothespin
  const h = { rec, el, drop: el.firstElementChild, swing: el.querySelector('.promise-swing'), glow: el.querySelector('.promise-glow'), motes: [...el.querySelectorAll('.promise-mote')], img: el.querySelector('.promise-img'), pin: el.querySelector('.promise-pin'), btn: el.querySelector('button'), wob: { r: 0 }, phase: Math.random() * 6.28, tilt: 0 };
  h.btn.setAttribute('aria-label', rec.text); // the task itself (no "Your promise", no where it came from)
  layer.appendChild(el);
  live.set(rec.id, h);
  place(h);
  return h;
}

// Waiting above the screen for the words (reduce motion: in place, not shown yet).
function hold(h) {
  if (reducedMotion()) window.gsap.set(h.drop, { opacity: 0, y: 0 });
  else window.gsap.set(h.drop, { y: h.dropFrom ?? -innerHeight, opacity: 1 });
}

// Drop onto the line from above and give a small swing on the clothespin as it lands.
function drop(h, delay = 0) {
  const gsap = window.gsap;
  if (!line.up) { lineIn(delay); delay += 0.45; } // the first prop brings the line with it
  gsap.killTweensOf(h.drop);
  if (reducedMotion()) { gsap.fromTo(h.drop, { opacity: 0, y: 0 }, { opacity: 1, duration: 0.6, delay }); return; }
  gsap.fromTo(h.drop, { y: h.dropFrom ?? -innerHeight, opacity: 1 }, { y: 0, duration: 1.0, delay, ease: 'back.out(1.4)' });
  gsap.timeline({ delay: delay + 0.75 })
    .to(h.wob, { r: 2.0, duration: 0.45, ease: 'sine.out' })
    .to(h.wob, { r: -1.2, duration: 0.6, ease: 'sine.inOut' })
    .to(h.wob, { r: 0.5, duration: 0.7, ease: 'sine.inOut' })
    .to(h.wob, { r: 0, duration: 0.8, ease: 'sine.inOut' });
}

function sync() {
  ensure();
  const list = promises();
  layer.setAttribute('aria-label', 'On the line'); // no count (2026-12-10): screen readers list the props themselves
  const keep = new Set(list.map((b) => b.id));
  for (const [id, h] of live) {
    if (keep.has(id)) continue;
    live.delete(id);
    if (h.plucked) { leaveEmpty(h); continue; } // carried off by a bird: its clothespin stays on the line
    h.el.remove();
  }
  if (!list.length) { lineOut(); for (const slot of [...empties.keys()]) clearEmpty(slot, true); } // the line only exists while something is on it
  for (const rec of list) {
    const h = live.get(rec.id);
    if (!h) {
      const n = make(rec);
      if (waiting.has(rec.id)) { hold(n); if (shown && !line.up) lineIn(); } // the line is there for the words to fly to
      else if (dropping.has(rec.id) && shown) drop(n);
      dropping.delete(rec.id);
    } else if (h.rec !== rec) {
      h.rec = rec;
      h.btn.setAttribute('aria-label', rec.text);
    }
  }
}

// Entering the main scene: wait until the camera has arrived and the props have dropped in (js/arrival.js: the push
// plus half a second; a little more for the clouds and canopy to settle), then the line drops in (with a rope picked
// for this weather) and every prop drops back onto its own spot, one after another. Leaving: they fade.
const SETTLE = 0.5;   // s after arrival
const STAGGER = 0.25; // s between props
let entry = 0;
function show(on) {
  ensure();
  if (on === shown) return;
  shown = on;
  const gsap = window.gsap;
  gsap.killTweensOf(layer);
  if (on) {
    const my = ++entry;
    layer.hidden = true;
    // main.js hands over the new arrival in the same state change: read it once that has run
    setTimeout(() => arrival().then(() => {
      if (my !== entry || !shown) return;
      layer.hidden = false;
      gsap.set(layer, { opacity: 1 });
      line.up = false;
      for (const slot of [...empties.keys()]) clearEmpty(slot); // a fresh line each time it drops in
      pickRope();
      placeAll();
      const list = [...live.values()].sort((a, b) => a.rec.slot - b.rec.slot);
      if (!list.length) { gsap.set(line.el, { opacity: 0 }); return; }
      lineIn(SETTLE);
      list.forEach((h, i) => { waiting.delete(h.rec.id); drop(h, SETTLE + 0.45 + i * STAGGER); });
    }), 0);
  } else {
    entry++;
    gsap.to(layer, { opacity: 0, duration: reducedMotion() ? 0.15 : 0.35, onComplete: () => { if (!shown) layer.hidden = true; } });
  }
}

// Swaying in the weather: each prop on its own phase around its clothespin, the weather blended in over about a second.
const swing = { ...CALM };
let clock = 0;
window.gsap.ticker.add((time, deltaMs) => {
  if (!shown || !live.size || document.hidden || layer.hidden) return;
  if (!isBusy()) recheck(Math.min(deltaMs, 50) / 1000);
  const s = Math.min(deltaMs, 50) / 1000;
  const still = reducedMotion() || isBusy(); // the camera is moving: hold still (GPU budget), carry on afterwards
  if (!still) {
    const target = SWING[document.getElementById('stage')?.dataset.weather] ?? CALM;
    const k = 1 - Math.exp(-s / 0.9);
    for (const key in swing) swing[key] += (target[key] - swing[key]) * k;
    clock += s;
  }
  for (const h of live.values()) {
    const r = still ? h.wob.r : swing.lean + swing.amp * Math.sin(clock * (2 * Math.PI / swing.period) + h.phase) + h.wob.r;
    h.swing.style.transform = `rotate(${(h.tilt + r).toFixed(3)}deg)`;
  }
});

// A gust (js/gust.js, 2026-12-08): the props swing on their clothespins one after another, the one furthest right
// first, then settle back into the weather's sway. Held firmly by the pins: even on a storm day what you promised
// yourself stays on the line.
window.addEventListener('looma:gust', (e) => {
  if (!shown || !live.size || layer.hidden || reducedMotion() || isBusy()) return;
  const gsap = window.gsap;
  const a = 6 * (e.detail.strength ?? 0.5); // degrees: pinned, so it swings at the bottom, not off the line
  const W = innerWidth;
  for (const h of live.values()) {
    if (h.el.dataset.leaving) continue;
    const x = h.el.getBoundingClientRect().left;
    gsap.killTweensOf(h.wob);
    gsap.timeline({ delay: Math.max(0, (W - x) / W) * 0.6 })
      .to(h.wob, { r: a, duration: 0.45, ease: 'sine.out' })
      .to(h.wob, { r: -a * 0.5, duration: 0.8, ease: 'sine.inOut' })
      .to(h.wob, { r: a * 0.2, duration: 0.9, ease: 'sine.inOut' })
      .to(h.wob, { r: 0, duration: 1, ease: 'sine.inOut' });
  }
});

// ─── done: a paper bird carries it away (props-guide §4) ──────────────────────────
// Left on the line after its prop has gone: just the clothespin (no button, no light).
function leaveEmpty(h) {
  h.btn.remove();
  h.glow.remove();
  h.motes.forEach((m) => m.remove());
  h.img.remove();
  h.el.dataset.leaving = '';
  clearEmpty(h.rec.slot);
  empties.set(h.rec.slot, h);
}
function clearEmpty(slot, fade = false) {
  const h = empties.get(slot);
  if (!h) return;
  empties.delete(slot);
  if (fade && !reducedMotion()) window.gsap.to(h.el, { opacity: 0, duration: 0.35, onComplete: () => h.el.remove() });
  else h.el.remove();
}

// The bird: a few stacked pictures of its flight poses (only one shows at a time), flipped to face the way it flies.
function makeBird(species, k) {
  const el = document.createElement('div');
  el.className = 'promise-bird';
  el.setAttribute('aria-hidden', 'true');
  const pics = [];
  for (let n = 1; n <= BIRD_POSES; n++) {
    const f = flight?.[`bird_${species}_${n}`];
    if (!f) continue;
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = `assets/objects/birds/flight/bird_${species}_${n}.webp`;
    // placed so (0, 0) is where the prop hangs from (its feet)
    Object.assign(img.style, { width: `${(f.w * k).toFixed(1)}px`, height: `${(f.h * k).toFixed(1)}px`, left: `${(-f.footX * k).toFixed(1)}px`, top: `${(-f.footY * k).toFixed(1)}px` });
    if (pics.length) img.style.visibility = 'hidden';
    el.appendChild(img);
    pics.push(img);
  }
  return { el, pics };
}

export function carryAway(id, { weather, onGone } = {}) {
  const h = live.get(id);
  if (!h || h.plucked) return false;
  h.plucked = true;
  h.el.dataset.leaving = '';
  h.btn.disabled = true;
  const gsap = window.gsap;
  const done = () => {
    setState({ promises: promises().filter((p) => p.id !== id) }); // its spot on the line is free now
    onGone?.();
  };
  const species = BIRDS[weather] ?? 'dove';
  const f = flight?.[`bird_${species}_1`];
  if (!f || reducedMotion() || layer.hidden) {
    // reduce motion (or nothing to draw with): the prop fades off the line, and that's it
    gsap.to([h.img, h.glow, ...h.motes], { opacity: 0, duration: layer.hidden ? 0 : 0.6, onComplete: done });
    return true;
  }
  const W = innerWidth;
  const k = (scale() / (f.scale ?? 1)) * BIRD_SIZE;
  const bird = makeBird(species, k);
  // the prop goes with the bird: the same picture, at the same size, hanging from its feet
  const carried = document.createElement('div');
  carried.className = 'promise-carry';
  const pic = h.img.cloneNode();
  const rot = h.tilt + (h.wob?.r ?? 0);
  const iw = h.img.offsetWidth, ih = h.img.offsetHeight;
  const gx = -parseFloat(h.img.style.left), gy = -parseFloat(h.img.style.top) + ((ROPE / 2 + GAP) * grow()); // its grip point
  Object.assign(pic.style, { left: `${(-gx).toFixed(1)}px`, top: `${(-gy).toFixed(1)}px`, width: `${iw}px`, height: `${ih}px`, opacity: 1, visibility: '' });
  carried.appendChild(pic);
  carried.style.visibility = 'hidden';
  // where it is now: the clothespin's grip point on screen
  const at = h.el.getBoundingClientRect(); // a zero-size box at the clothespin
  const px = at.left, py = at.top + (ROPE / 2 + GAP) * grow();
  // in from the side the prop is on, and on out the other side, up into the sky: one smooth pass, never turning back
  // (designer, 2026-12-08). It climbs first and crosses high, so it doesn't fly through the other props.
  const fromLeft = px < W / 2;
  const side = fromLeft ? -1 : 1;
  const sx = fromLeft ? -90 : W + 90, sy = Math.max(30, py - innerHeight * 0.16);
  const out = { x: fromLeft ? W + 120 : -120, y: -140 };
  layer.appendChild(carried);
  layer.appendChild(bird.el);
  const pos = { x: sx, y: sy, s: 1 };
  const draw = () => {
    bird.el.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${pos.s.toFixed(3)})`;
    carried.style.transform = `translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${pos.s.toFixed(3)}) rotate(${(pos.r ?? 0).toFixed(2)}deg)`;
  };
  // flapping: the poses swap in place, stop-motion style
  let t = 0, n = 0;
  const flap = (time, dms) => {
    t += dms / 1000;
    if (t < FLAP || bird.pics.length < 2) return;
    t = 0;
    bird.pics[n].style.visibility = 'hidden';
    n = (n + 1) % bird.pics.length;
    bird.pics[n].style.visibility = '';
  };
  gsap.ticker.add(flap);
  const birdEl = bird.el; // the bird's own transform carries its facing (scaleX) on an inner wrapper
  const wrap = document.createElement('div');
  wrap.className = 'promise-bird-face';
  while (birdEl.firstChild) wrap.appendChild(birdEl.firstChild);
  birdEl.appendChild(wrap);
  const faceTo = (dx) => gsap.set(wrap, { scaleX: (dx >= 0 ? 1 : -1) * (FACES[species] ?? 1) });
  faceTo(px - sx);
  pos.r = 0;
  draw();
  const tl = gsap.timeline({ onUpdate: draw, onComplete: () => { gsap.ticker.remove(flap); bird.el.remove(); carried.remove(); done(); } });
  // 1. flies in on a soft arc, slowing to a hover right over the clothespin
  tl.to(pos, { x: px, duration: 1.15, ease: 'power2.out' }, 0)
    .to(pos, { y: py - 4, duration: 1.15, ease: 'sine.inOut' }, 0)
  // 2. plucks it: the prop leaves the clothespin (which stays), a little tug up, the line gives a small bounce
    .add(() => {
      carried.style.visibility = '';
      pos.r = rot;
      h.img.style.visibility = 'hidden';
      gsap.to([h.glow, ...h.motes], { opacity: 0, duration: 0.3 });
      gsap.timeline().to(h.wob, { r: side * 2.5, duration: 0.15 }).to(h.wob, { r: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' });
    }, 1.2)
    .to(pos, { y: py - 14, r: rot * 0.3, duration: 0.3, ease: 'power1.out' }, 1.2)
  // 3. on and away out the far side, climbing into the sky and getting smaller
    .to(pos, { x: out.x, duration: 1.9, ease: 'power1.in' }, 1.5)
    .to(pos, { y: out.y, duration: 1.9, ease: 'power1.out' }, 1.5)
    .to(pos, { s: 0.7, r: 0, duration: 1.9, ease: 'power1.in' }, 1.5);
  return true;
}

// ─── let go: the wind takes it (props-guide §2; designer, 2026-12-08) ─────────────
// The clothespin springs open (a quick jolt of the empty pin, which stays on the line like a done one's) and the prop
// drifts off sideways, turning over as it goes, sinking a little and lifting on the gusts. No bird, no light: quiet,
// not a punishment, not a celebration. How it goes follows the weather's wind:
//   side  – which way: 'near' = out the nearest side; -1 = left (the weathers whose grass leans left, config/weathers.js)
//   dur   – s to leave the screen · fall – share of the height it sinks overall · bob – px it lifts and dips on the gusts
//   spin  – degrees it turns over on the way · far – share of the width it travels (Foggy: it fades into the fog first)
const DRIFT = {
  sunny: { side: 'near', dur: 2.6, fall: 0.08, bob: 18, spin: 70, far: 1 },
  cloudy: { side: -1, dur: 2.9, fall: 0.1, bob: 14, spin: 60, far: 1 },
  rainy: { side: -1, dur: 3.2, fall: 0.18, bob: 10, spin: 45, far: 1 },
  stormy: { side: -1, dur: 1.5, fall: 0.06, bob: 26, spin: 160, far: 1 },
  foggy: { side: 'near', dur: 4.2, fall: 0.1, bob: 8, spin: 30, far: 0.45, fade: true },
};
export function letGoAway(id, { weather, onGone } = {}) {
  const h = live.get(id);
  if (!h || h.plucked) return false;
  h.plucked = true; // like a done one: its clothespin stays on the line (sync → leaveEmpty)
  h.el.dataset.leaving = '';
  h.btn.disabled = true;
  const gsap = window.gsap;
  const done = () => {
    setState({ promises: promises().filter((p) => p.id !== id) }); // its spot on the line is free now
    onGone?.();
  };
  if (reducedMotion() || layer.hidden) {
    gsap.to([h.img, h.glow, ...h.motes], { opacity: 0, duration: layer.hidden ? 0 : 0.6, onComplete: done });
    return true;
  }
  const d = DRIFT[weather] ?? DRIFT.sunny;
  const W = innerWidth, H = innerHeight;
  // the prop leaves as a copy at the same size, gripped at the same point (as the bird's catch does)
  const carried = document.createElement('div');
  carried.className = 'promise-carry';
  const pic = h.img.cloneNode();
  const rot = h.tilt + (h.wob?.r ?? 0);
  const iw = h.img.offsetWidth, ih = h.img.offsetHeight;
  const gx = -parseFloat(h.img.style.left), gy = -parseFloat(h.img.style.top) + ((ROPE / 2 + GAP) * grow());
  Object.assign(pic.style, { left: `${(-gx).toFixed(1)}px`, top: `${(-gy).toFixed(1)}px`, width: `${iw}px`, height: `${ih}px`, opacity: 1, visibility: '' });
  carried.appendChild(pic);
  const at = h.el.getBoundingClientRect();
  const px = at.left, py = at.top + (ROPE / 2 + GAP) * grow();
  const dir = d.side === 'near' ? (px < W / 2 ? -1 : 1) : d.side;
  const reach = d.fade ? W * d.far : (dir < 0 ? px + iw + 60 : W - px + iw + 60); // all the way out (Foggy: part way)
  const pop = { y: 0 }; // the prop hops up off the clothespin as it springs open
  const draw = (p) => {
    const x = px + dir * reach * p;
    const y = py + pop.y + H * d.fall * p * p - Math.sin(p * Math.PI * 2.5) * d.bob * (0.4 + p);
    const r = rot + dir * d.spin * p + Math.sin(p * Math.PI * 3) * 8;
    carried.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(2)}deg)`;
    if (d.fade) carried.style.opacity = String(Math.max(0, 1 - p * 1.15).toFixed(3));
  };
  draw(0);
  layer.appendChild(carried);
  h.img.style.visibility = 'hidden';
  gsap.to([h.glow, ...h.motes], { opacity: 0, duration: 0.3 });
  // the clothespin springs open (designer, 2026-12-08: the first version was too subtle): the pin snaps open and
  // flicks, the prop hops up off it, and the rope, suddenly lighter there, jumps up and shakes itself still,
  // carrying the other props along
  const g = grow();
  gsap.timeline()
    .to(h.pin, { scaleY: 1.4, scaleX: 1.12, rotation: dir * -12, duration: 0.09, ease: 'power2.out' })
    .to(h.pin, { scaleY: 1, scaleX: 1, rotation: 0, duration: 0.9, ease: 'elastic.out(1.1, 0.3)' });
  gsap.timeline().to(h.wob, { r: dir * 7, duration: 0.12 }).to(h.wob, { r: 0, duration: 1.1, ease: 'elastic.out(1, 0.3)' });
  gsap.timeline().to(pop, { y: -16 * g, duration: 0.16, ease: 'power2.out' }).to(pop, { y: 0, duration: 0.5, ease: 'sine.inOut' });
  if (!pull) { // a finger isn't tugging the line right now
    gsap.killTweensOf(tug);
    tug.x = slotX(h.rec.slot);
    h.shaking = true;
    gsap.timeline({ onUpdate: drawTug, onComplete: () => { h.shaking = false; tug.d = 0; drawTug(); } })
      .to(tug, { d: -12 * g, duration: 0.1, ease: 'power2.out' })
      .to(tug, { d: 0, duration: 1.4, ease: 'elastic.out(1.2, 0.25)' });
  }
  const t = { p: 0 };
  gsap.to(t, {
    p: 1, duration: d.dur, ease: 'sine.in', delay: 0.12,
    onUpdate: () => draw(t.p),
    onComplete: () => { carried.remove(); done(); },
  });
  return true;
}

ready.then(() => {
  sync();
  show(getState().step === 'home');
  subscribe((st, prev) => {
    if (st.promises !== prev.promises) sync();
    if (st.step !== prev.step) show(st.step === 'home');
  });
});
