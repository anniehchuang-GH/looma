// Objects in the scene as real buttons (decision log, "主畫面：可互動的物件").
//
// The paper scene stays decorative (aria-hidden, inside #stage). Over it, this layer keeps one plain
// <button> on top of each tappable cutout, following it as the camera breathes and the flowers sway,
// so taps, keyboard focus and screen readers all work the normal way. The sparkles (js/sparkle.js)
// are drawn on their own canvas above the scene and the day's dimming.
//
//   showHotspots(items, onTap)  items: [{ id, label, preset, anchor, state, delay, keepBright }]
//                               preset: null = a button with no sparkle (the campfire)
//                               flick: true = can also be swiped up (the twigs into the fire)
//                               area: [u0, v0, u1, v1] = the button covers only this part of the cutout's box
//                                     (0–1 from its top left; Rainy's branch: the canopy, not the empty corner)
//   updateHotspots(items)        same list after a change (task picked, done, resting…)
//   setRestDim(on)               pillow rest: the other sparkles fade to about a third
//   sparksAt(rect)               a spray of sparks from the middle of a rectangle (the fire)
//   focusSparkle(id)             while a question is open: only this object's sparkle stays (null: all back)
//   setAttention(on)             before the first tap: larger, busier sparkles (2026-12-07)
//   hideHotspots()
//
// Buttons are at least 44 × 44 px (touch target), centred on the cutout when it's smaller than that.

import { createSparkleLayer } from './sparkle.js';
import { tapPapers, nudgePaper, releasePaper } from './stage.js';
import { reducedMotion } from './motion.js';
import { splashAt } from './tapsplash.js';

const MIN = 44; // px, smallest touch target
// Swipe up (items with `flick`, the twigs; 2026-12-06): the same send-it-up gesture as the weather and the
// answers. The cutout follows the finger a little; let go after moving up this far and it's sent (onTap,
// like a tap: the twig flies into the fire). Less than that, it settles back. A plain tap still works.
const SWIPE = 48;   // px up to send (same as js/choice.js)
const FOLLOW = 0.6; // how much of the finger's move the cutout follows
// these answer a tap with their own motion, not the small burst of light (the fire flares, the creature
// startles, Rainy's branch rustles)
const NO_TAP_SPARKS = new Set(['fire', 'creature', 'shelter']);
const noTapSparks = (id) => NO_TAP_SPARKS.has(id) || id.startsWith('cloud'); // the hanging clouds swing instead

let box = null;      // the buttons
let canvas = null;   // the sparkles
let sparkle = null;
let onTap = null;
let items = [];
let raf = 0;
let focusId = null;  // while a question is open: the one object whose sparkle stays
const live = new Map(); // id → { btn, el (the cutout the sparkle follows), at (when its sparkle may start) }

function ensure() {
  if (box) return;
  box = document.createElement('div');
  box.className = 'hotspots';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Things in the scene you can choose'); // no "tap": also read with a mouse or keyboard
  document.getElementById('ui').before(box); // Tab order: the scene's objects, then the card
  canvas = document.createElement('canvas');
  canvas.className = 'sparkle-layer';
  canvas.setAttribute('aria-hidden', 'true');
  document.getElementById('fx-front').before(canvas); // above the dimming, under the near rain
  sparkle = createSparkleLayer(canvas, box); // sized by the button layer (the whole screen)
  // phones: the sparkles a little larger (designer, 2026-12-06: they were hard to see on the small screen)
  const phone = matchMedia('(max-width: 719px)');
  const scale = () => sparkle.setSizeBoost(phone.matches ? 1.35 : 1); // bigger stars, same spread
  phone.addEventListener('change', scale);
  scale();
  sparkle.setAttention(attention);
  let swallowClick = false; // a swipe just ended on this button: its click isn't a tap
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-obj]');
    if (swallowClick) { swallowClick = false; return; }
    const tb = e.target.closest('.hotspot[data-obj]');
    // the touch light (js/tapsplash.js) replaces the old spark puff (tapSparks); a finger lights it on pointerdown,
    // a key press lights it here, in the middle of the thing
    if (tb && !tb.disabled && !e.clientX && !e.clientY) {
      const r = tb.getBoundingClientRect();
      splashAt(r.left + r.width / 2, r.top + r.height / 2, Math.min(r.width, r.height));
    }
    if (b && !b.disabled) onTap?.(b.dataset.obj);
  });

  // swipe up on a flickable object
  let g = null;
  box.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.hotspot[data-flick]');
    if (!b || b.disabled || e.button > 0) return;
    swallowClick = false;
    b.setPointerCapture(e.pointerId);
    g = { b, id: b.dataset.obj, pid: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  box.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.pid) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) > 10) g.moved = true;
    if (g.moved && !reducedMotion()) nudgePaper(g.id, dx * FOLLOW, Math.min(dy, 12) * FOLLOW); // mostly up
  });
  const end = (e, cancelled = false) => {
    if (!g || e.pointerId !== g.pid) return;
    const { id, moved, x, y } = g;
    g = null;
    if (!moved) return; // a tap: the click that follows handles it
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 400); // in case no click follows
    const dx = e.clientX - x, dy = e.clientY - y;
    if (!cancelled && -dy > SWIPE && -dy > Math.abs(dx) * 0.8) onTap?.(id); // sent: flies from where it is now
    else releasePaper(id);
  };
  box.addEventListener('pointerup', (e) => end(e));
  box.addEventListener('pointercancel', (e) => end(e, true));
}

function sync() {
  const now = performance.now();
  const keep = new Set();
  for (const it of items) {
    if (it.state === 'done') continue;
    keep.add(it.id);
    let h = live.get(it.id);
    if (!h) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hotspot';
      btn.dataset.obj = it.id;
      box.appendChild(btn);
      h = { btn, el: null, at: now + (it.delay ?? 0) * 1000 };
      live.set(it.id, h);
    }
    h.item = it;
    h.btn.dataset.state = it.state ?? 'idle';
    if (it.flick) h.btn.dataset.flick = '';
    else delete h.btn.dataset.flick;
    if (!it.place) h.btn.setAttribute('aria-label', it.label); // placed names are set every frame (placeName)
    h.btn.style.zIndex = it.hit ?? ''; // which wins where two overlap: home.js's tap order, not the keyboard order
  }
  // the keyboard and screen reader order: the list's order (moved only when it differs, so focus isn't lost for nothing)
  const want = items.filter((it) => live.has(it.id)).map((it) => live.get(it.id).btn);
  if (want.some((b, i) => box.children[i] !== b)) {
    const had = document.activeElement;
    for (const b of want) box.appendChild(b);
    if (had && box.contains(had) && document.activeElement !== had) had.focus({ preventScroll: true });
  }
  for (const [id, h] of live) {
    if (keep.has(id)) continue;
    if (h.el) sparkle.remove(h.el);
    h.btn.remove();
    live.delete(id);
  }
}

// Things alike (the hanging clouds; 2026-12-10, feedback 4: a screen reader heard three "A hanging cloud"s): each one
// is named by where it hangs on this screen: "Hanging cloud, left", "… middle", "… right"; two on the same side
// become "left, higher" and "left, lower"; more than that are counted. Written only when it changes.
function placeNames() {
  const groups = new Map();
  for (const h of live.values()) {
    if (!h.item?.place || h.btn.hidden || !h.box) continue;
    const [l, t, r, b] = h.box, cx = (l + r) / 2 / innerWidth;
    const side = cx < 1 / 3 ? 'left' : cx > 2 / 3 ? 'right' : 'middle';
    const k = `${h.item.label}|${side}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ h, y: (t + b) / 2, side });
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.y - b.y);
    list.forEach(({ h, side }, i) => {
      const extra = list.length === 1 ? '' : list.length === 2 ? (i ? ', lower' : ', higher') : ` ${i + 1}`;
      const name = `${h.item.label}, ${side}${extra}`;
      if (h.btn.getAttribute('aria-label') !== name) h.btn.setAttribute('aria-label', name);
    });
  }
}

// #dev: two things on screen with the same name is a bug (a screen reader can't tell them apart). Checked every 2 s.
if (location.hash.includes('dev')) setInterval(() => {
  const names = [...live.values()].filter((h) => !h.btn.hidden).map((h) => h.btn.getAttribute('aria-label')).filter(Boolean);
  const twice = names.filter((n, i) => names.indexOf(n) !== i);
  if (twice.length) console.error('[a11y] same name on screen twice:', [...new Set(twice)].join(', '));
}, 2000);

// Every frame: put each button over its cutout, and keep the sparkle on the cutout now showing
// (the scene can be rebuilt underneath, e.g. after a weather change).
function follow() {
  raf = requestAnimationFrame(follow);
  placeNames(); // last frame's places (a frame late is fine for a name)
  const papers = tapPapers();
  const now = performance.now();
  for (const [id, h] of live) {
    const els = papers.get(id);
    if (!els) {
      h.btn.hidden = true;
      if (h.el) { sparkle.remove(h.el); h.el = null; }
      continue;
    }
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const el of els) {
      const q = el.getBoundingClientRect();
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
    if (h.item.area) {
      const [u0, v0, u1, v1] = h.item.area, bw = r - l, bh = b - t;
      [l, t, r, b] = [l + u0 * bw, t + v0 * bh, l + u1 * bw, t + v1 * bh];
    }
    // wholly off the screen (the meadow's side clouds on a phone): no button, so the keyboard never lands on it
    if (r < 0 || b < 0 || l > innerWidth || t > innerHeight) {
      h.btn.hidden = true;
      if (h.el) { sparkle.remove(h.el); h.el = null; }
      continue;
    }
    const w = Math.max(MIN, r - l), hh = Math.max(MIN, b - t);
    const x = (l + r) / 2 - w / 2, y = (t + b) / 2 - hh / 2;
    h.btn.hidden = false;
    h.btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    h.btn.style.width = `${w.toFixed(1)}px`;
    h.btn.style.height = `${hh.toFixed(1)}px`;
    if (h.item.place) h.box = [l, t, r, b];
    const main = els[els.length - 1]; // the front piece (the basket's front half)
    if (h.item.preset === null) continue; // a button with no sparkle (the campfire: its flames already move)
    // a question is open about another object: its sparkle rests until the question closes (2026-12-06)
    if (focusId !== null && id !== focusId) {
      if (h.el) { sparkle.remove(h.el); h.el = null; }
      continue;
    }
    const preset = h.item.preset ?? 'object';
    if (now >= h.at && (h.el !== main || h.preset !== preset)) { // new cutout, or its look changed (picked)
      if (h.el) sparkle.remove(h.el);
      sparkle.add(main, { preset, anchor: h.item.anchor, keepBright: h.item.keepBright });
      h.el = main;
      h.preset = preset;
      // first time this object sparkles while nobody has tapped yet: a small "hello" puff of its stars
      if (attention && !h.hello && !reducedMotion()) {
        h.hello = true;
        const q = main.getBoundingClientRect();
        sparkle.burst(q.left + q.width * (h.item.anchor?.[0] ?? 0.5), q.top + q.height * (h.item.anchor?.[1] ?? 0.4),
          { count: 5, size: Math.max(4, Math.min(7, q.height * 0.05)), speed: 70, color: '#fff6dc' });
      }
    }
  }
}

export function showHotspots(list, handler) {
  ensure();
  onTap = handler;
  items = list;
  sync();
  box.style.visibility = '';
  if (!raf) follow();
}

export function updateHotspots(list) {
  if (!box) return;
  items = list;
  sync();
}

// A small burst of light where an object was tapped: the tap is felt (2026-12-06). Not on the twigs (they get
// the fire's sparks) or the fire (it flares by itself).
function tapSparks(rect) {
  sparkle?.burst(rect.left + rect.width / 2, rect.top + rect.height * 0.45,
    { count: 10, size: Math.max(4, Math.min(9, rect.height * 0.06)), speed: 110, color: '#fff1cf' });
}

// While words are open: only this object's sparkle stays, and the rest of the scene dims around it, a soft
// spotlight on the object (2026-12-06: the bright scene made the words hard to focus on). null: all back.
let veil = null;
let spot = null; // last spotlight position written
export function focusSparkle(id) {
  focusId = id ?? null;
  if (!veil) {
    veil = document.createElement('div');
    veil.className = 'focus-veil';
    veil.setAttribute('aria-hidden', 'true');
    document.getElementById('fx-front').after(veil); // over the scene and the near weather, under the words
  }
  spot = null;
  veil.classList.toggle('on', focusId !== null);
  if (focusId === null) return;
  const h = live.get(focusId);
  if (h && !h.btn.hidden) placeSpot(h.btn.getBoundingClientRect());
  else veil.style.removeProperty('--r'); // nothing to light: an even dim
}
// The camera pushing in on a door (js/stage.js focusOn) moves the spotlight with it, on the hotspot's new spot.
export function followSpot() {
  if (focusId === null || !veil) return;
  const h = live.get(focusId);
  if (h && !h.btn.hidden) placeSpot(h.btn.getBoundingClientRect());
}
// The spotlight is placed once, when the words open, and stays put (designer, 2026-12-07: it drifted while
// swiping through the answers). Only a resize or a turn of the phone moves it.
addEventListener('resize', () => {
  if (focusId === null || !veil) return;
  const h = live.get(focusId);
  if (h && !h.btn.hidden) placeSpot(h.btn.getBoundingClientRect());
});
function placeSpot(r) {
  const x = r.left + r.width / 2, y = r.top + r.height / 2, rad = Math.max(r.width, r.height) * 0.75;
  if (spot && Math.abs(spot[0] - x) < 1 && Math.abs(spot[1] - y) < 1 && Math.abs(spot[2] - rad) < 1) return;
  spot = [x, y, rad];
  veil.style.setProperty('--x', `${x.toFixed(0)}px`);
  veil.style.setProperty('--y', `${y.toFixed(0)}px`);
  veil.style.setProperty('--r', `${rad.toFixed(0)}px`);
}

// "Look here" until the first tap (2026-12-07): larger, busier sparkles and a hello puff as each one starts
// (js/sparkle.js setAttention). home.js turns it off with the "Tap something that sparkles" hint.
let attention = false;
export function setAttention(on) {
  attention = !!on;
  sparkle?.setAttention(attention);
}

export function setRestDim(on) {
  sparkle?.setDim(on);
}

export function sparksAt(rect, more = {}) { // more: burst options to override (e.g. color; the creature's startle)
  if (!sparkle) return;
  sparkle.burst(rect.left + rect.width / 2, rect.top + rect.height * 0.45, { count: 14, size: Math.max(5, rect.height * 0.12), ...more });
}

export function hideHotspots() {
  if (!box) return;
  cancelAnimationFrame(raf);
  raf = 0;
  for (const h of live.values()) {
    if (h.el) sparkle.remove(h.el);
    h.btn.remove();
  }
  live.clear();
  items = [];
  box.style.visibility = 'hidden';
}
