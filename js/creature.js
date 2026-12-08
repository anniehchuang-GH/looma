// The creature: which pose it's in, and swapping its picture (decision log, "小獸的設計方向" and
// "小獸的天氣場景與完成機制"). It's the user's stand-in and never speaks: how it's doing shows in its pose.
//
// The cutouts are in config/scenes.js (`creature: true`: layer 4 by the fire, the small copy on the way in,
// one by the big tree for Cloudy, two on the meadow for Sunny). All poses share one picture box with the
// feet in the same place, so a swap is just a new picture: no transition (paper theatre), a small wobble.
// On layer 4 the pose also decides where it is (on the rug, on the stump: CREATURE_SPOTS).
//
// Which pose (the first that applies):
//   startled – tapped: it jumps up, puffed out a little bigger, with a small blue-violet burst; then back (designer,
//              2026-12-06). Woken from a sunbath, it walks on.
//   rest     – resting on the pillow; Cloudy and Foggy rest by default (2026-12-07)
//   cup      – answered "Tea" / "Coffee" at the campfire (pose 'drink'): holds it until the next object is tapped
//   warm     – Rainy / Stormy / Foggy, once a twig has landed in the fire, 'Just the fire' at the campfire, or
//              anything is finished; for the day
//   frizzy   – Rainy and Stormy, arriving: the damp (the wind) makes its fur stick out, the cup knocked askew
//   Sunny    – it roams (see SUNNY below): sunny while walking, flower / sunbathe when it stops
//
// The tail's glow (decision log, "尾巴的光"): in the rest pose, on dim days (not Sunny; Stormy only when choosing
// to stop, which doesn't exist yet). A slow breath, never brighter over time; still in reduced motion (css/stage.css).
//
//   startle()        tapped
//   warmUp()         something finished, or a twig landed in the fire
//   tappedObject()   another object was tapped: put the cup down
// "Today" lives in memory only, like the twigs: a reload is a new day.

import { getState, subscribe } from './state.js';
import { reducedMotion } from './motion.js';
import { arrival } from './arrival.js';
import { sparksAt } from './hotspots.js';
import { CREATURE_SPOTS, CREATURE_WALK, CREATURE_ROAM, CREATURE_FEET, creatureGround } from '../config/scenes.js';

const POSES = ['frizzy', 'warm', 'cup', 'rest', 'sunny', 'flower', 'sunbathe', 'startled_a', 'startled_b',
  'look_left', 'look_right', 'ready', 'content', 'idle_flop', 'idle_cup', 'idle_tail', 'idle_watch'];
const src = (pose) => `assets/creature/web/creature_${pose}.webp`;
// decode every pose up front: a swap then shows at once, with no re-decode while the scene is on screen
const held = POSES.map((p) => { const i = new Image(); i.src = src(p); i.decode?.().catch(() => {}); return i; });

const STARTLE = 1.1;        // s
const JUMP = 0.128;         // startled: how high it jumps, × its picture box's height (the box grew 2026-12-07)
const HOP = 7;              // startled: how far it hops sideways, away from the finger (% of the box's width)
const PUFF = 1.08;          // startled: a little bigger (puffed out)
const GLOW_DAYS = new Set(['cloudy', 'rainy', 'foggy', 'stormy']); // Stormy: it only rests when choosing to stop (the pillow)
const FIRE_DAYS = new Set(['rainy', 'stormy', 'foggy']);

const warmed = new Set(); // weathers where it has warmed up today (Rainy)
let drinking = null;      // the weather where it holds its tea, until another object is tapped
let startled = false;
let scanPose = 'look_left', scanTimer = 0; // Stormy's look-around (IDLE below)
let startleTimer = 0;
let placed = 'frizzy'; // the pose whose spot it's in (startled stays where it was)
let startledPic = 'startled_b'; // the two startle pictures take turns
let reaction = null;      // { pose, timer }: a reaction to what you did (below)
const idleOf = {};        // weather → what it's busy with on its own right now (IDLE below; undefined = its base pose)
let warmingUntil = 0;     // fire days: warming itself by the fire for a little while after a twig / a finished task
let lastPointer = null;   // where the last tap was: it startles away from it

// The poses with no spot of their own on layer 4 borrow one; the reactions and the startle stay where it is.
const SPOT_OF = { idle_tail: 'idle_cup', idle_watch: 'frizzy' };
const spotFor = (pz) => (CREATURE_SPOTS.creature_fire?.[pz] ? pz : SPOT_OF[pz] ?? null);

const papers = () => document.querySelectorAll('#stage .paper[data-creature]');

function pose() {
  const { weather: w, objects } = getState();
  if (startled) return startledPic;
  if (reaction) return reaction.pose;
  if (objects[`${w}:pillow`]?.status === 'resting') return 'rest';
  if (drinking === w) return 'cup';
  if (w === 'sunny') return walk.pose;
  // fire days: it warms itself by the fire for a little while after each twig (or finished task), then goes back
  // to its own things (designer, 2026-12-07: not warming itself forever)
  if (FIRE_DAYS.has(w) && performance.now() < warmingUntil) return 'warm';
  if (idleOf[w] === 'scan') return scanPose;
  if (idleOf[w]) return idleOf[w];
  // its base pose until the first idle: Rainy / Stormy arrive frizzy (damp, windblown); Foggy and Cloudy rest
  if (w === 'rainy' || w === 'stormy') return warmed.has(w) ? 'warm' : 'frizzy';
  return 'rest';
}

// Layer 4: each pose has its own spot (config/scenes.js SPOTS4: on the rug, on the stump…). Moving a cutout
// is a plain change of its box: no slide between spots (paper theatre: the piece is simply set down elsewhere).
function place(p, spotPose) {
  const b = CREATURE_SPOTS[p.dataset.id]?.[spotPose];
  if (!b || p.dataset.spot === spotPose) return;
  p.dataset.spot = spotPose;
  Object.assign(p.style, { left: `${b.x - b.w / 2}px`, bottom: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
}

function apply({ wobble = true } = {}) {
  const now = pose();
  // Stormy's restless look-around stands where it arrived (frizzy); a glance in reply to a tap stays where it is
  const scanning = idleOf[getState().weather] === 'scan';
  if (scanning && !scanTimer) scanTick(); // however it got there (the idle cycle, or back from warming up)
  const sp = !reaction && !startled && scanning ? 'frizzy' : spotFor(now);
  if (sp) placed = sp;
  const glow = now === 'rest' && GLOW_DAYS.has(getState().weather);
  for (const p of papers()) {
    const img = p.querySelector('.paper-img');
    if (!img) continue;
    // Sunny: only the cutout on the slope it's walking on shows
    if (CREATURE_WALK[p.dataset.id]) p.style.display = p.dataset.id === walk.id ? '' : 'none';
    let g = p.querySelector('.creature-glow');
    if (!g) {
      g = document.createElement('i');
      g.className = 'creature-glow';
      g.setAttribute('aria-hidden', 'true');
      p.appendChild(g); // in front of the picture: light on the tail's tip
    }
    g.classList.toggle('on', glow);
    place(p, placed);
    if (p.dataset.pose === now) continue;
    const first = !p.dataset.pose;
    p.dataset.pose = now;
    img.src = src(now);
    // a little wobble, as if the cutout was just put down on the stage (not on a fresh cutout, not in reduced
    // motion, not for the startle: that has its own jump)
    if (wobble && !first && !now.startsWith('startled') && !reducedMotion() && p.offsetParent) {
      window.gsap.fromTo(img, { rotation: -1.8, transformOrigin: '50% 96%' },
        { rotation: 0, duration: 0.45, ease: 'elastic.out(1.2, 0.4)' });
    }
  }
}

// Tapped (an easter egg, kept: designer, 2026-12-07): it jumps up, puffed out, a small blue-violet burst; it hops
// away from the finger (mirrored when it jumps left; the drawings jump right; no direction, e.g. a key: either
// way), and lands back where it was. The two startle pictures take turns.
export function startle({ quiet = false } = {}) {
  clearTimeout(startleTimer);
  startled = true;
  startledPic = startledPic === 'startled_a' ? 'startled_b' : 'startled_a';
  walk.hold = true;
  restartIdle();
  // woken from sunbathing: it walks on afterwards, it doesn't lie back down (designer, 2026-12-06)
  if (walk.on && walk.pose === 'sunbathe') {
    walk.until = 0;
    walk.pose = 'sunny';
  }
  apply();
  const gsap = window.gsap;
  for (const p of papers()) {
    if (!p.offsetParent || getComputedStyle(p).display === 'none') continue;
    const img = p.querySelector('.paper-img');
    const r = p.getBoundingClientRect();
    const fresh = !quiet && lastPointer && performance.now() - lastPointer.t < 800;
    const away = fresh ? (lastPointer.x > r.left + r.width / 2 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1); // on screen
    const pf = gsap.getProperty(p, 'scaleX') < 0 ? -1 : 1; // Sunny's walking cutout may be mirrored itself
    const face = away * pf;
    gsap.killTweensOf(img, 'x,y,xPercent,yPercent,scale,scaleX,scaleY,rotation');
    if (reducedMotion()) { gsap.set(img, { scaleX: face, scaleY: 1, xPercent: 0, yPercent: 0, transformOrigin: '50% 96%' }); continue; }
    if (!quiet) sparksAt({ left: r.left + r.width * 0.25, top: r.top - r.height * 0.05, width: r.width * 0.5, height: r.height * 0.6 },
      { count: 12, color: '#7983c5', size: Math.max(4, Math.min(9, r.height * 0.05)), speed: 140 }); // blue-violet, like a picked object's sparkle (designer, 2026-12-06)
    gsap.timeline()
      .set(img, { transformOrigin: '50% 96%', rotation: 0, scaleX: face, scaleY: 1 })
      .to(img, { yPercent: -JUMP * 100, xPercent: HOP * face, scaleX: PUFF * face, scaleY: PUFF, duration: 0.18, ease: 'power2.out' })
      .to(img, { yPercent: -JUMP * 100 * 0.85, duration: STARTLE - 0.45, ease: 'sine.inOut' })
      .to(img, { yPercent: 0, xPercent: 0, scaleX: face, scaleY: 1, duration: 0.27, ease: 'bounce.out' });
  }
  startleTimer = setTimeout(() => {
    startled = false;
    walk.hold = !!reaction;
    for (const p of papers()) window.gsap.set(p.querySelector('.paper-img'), { scaleX: 1, scaleY: 1, xPercent: 0, yPercent: 0 });
    apply();
  }, STARTLE * 1000);
}
window.addEventListener('pointerdown', (e) => { lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);

// ─── REACTIONS: in proportion to what you actually did (decision log "小獸的反應", 2026-12-07) ───────────────────
//   react('look', objectId)  tapped an object: a glance toward it (left or right of the creature)      ~1.5 s
//   react('ready')           sent an answer up (decided to do it)                                     ~2.5 s
//   react('content')         a task marked done, or chose to rest                                     ~3 s
// Information, not a reward: then back to the day's own state (frizzy, warm, walking…). Nothing for Skip, Return
// or closing a question. On Sunny it stops walking for it.
const REACT_SECS = { look: 1.5, ready: 2.5, content: 3, watch: 4 }; // watch: a small talk answer (2026-12-08)
export function react(kind, objectId) {
  const w = getState().weather;
  if (w === 'sunny' && (!walk.on || walk.offAt)) return false; // off the screen: no one to see it
  let pz = kind === 'watch' ? 'idle_watch' : kind;
  if (kind === 'look') {
    const me = [...papers()].find((p) => p.offsetParent && getComputedStyle(p).display !== 'none');
    const it = document.querySelector(`.hotspot[data-obj="${objectId}"]`);
    if (!me || !it) return false;
    const a = me.getBoundingClientRect(), b = it.getBoundingClientRect();
    pz = b.left + b.width / 2 < a.left + a.width / 2 ? 'look_left' : 'look_right';
  }
  clearTimeout(reaction?.timer);
  restartIdle(); // after the reaction it goes back to what it was doing
  walk.hold = true;
  reaction = { pose: pz, timer: setTimeout(() => { reaction = null; walk.hold = startled; apply(); }, REACT_SECS[kind] * 1000) };
  apply();
  return true;
}

export function warmUp() {
  const w = getState().weather;
  if (w === 'sunny') return; // (2026-12-07) a flower done: the Content reaction instead (js/steps/home.js)
  if (!FIRE_DAYS.has(w)) return; // the days with a campfire (Cloudy: no fire, nothing changes)
  warmed.add(w);
  {
    // warm for a little while, then off to one of its own things
    warmingUntil = performance.now() + WARM_SECS * 1000;
    clearTimeout(warmTimer);
    warmTimer = setTimeout(() => { idleOf[w] = pickIdle(w); restartIdle(); apply(); }, WARM_SECS * 1000); // back to the idle cycle
  }
  restartIdle();
  apply();
}
const WARM_SECS = 8; // s by the fire after a twig lands (a finished task: the 3 s Content comes first, within this)
let warmTimer = 0;

export function tappedObject() {
  restartIdle();
  if (drinking === null) return;
  drinking = null;
  apply();
}

// ─── IDLE: left alone, it finds things to do (decision log "Idle", 2026-12-07) ───────────────────────────────────
// Every 15–30 s it switches to something of its own, never the same twice in a row; from the moment it arrives
// (designer, 2026-12-07: any time, not only once it's warm). After a twig it warms itself for a few seconds, then
// goes back to this cycle. Only when nothing is going on: not while a question is open, not mid-reaction, not
// holding its tea, not resting on the pillow; any tap restarts the wait. Not in reduced motion.
// One set per weather (the day's pace, principle 6; designer, 2026-12-07):
//   Rainy         – flop flat, spin the cup with its feet, chew its tail, watch the weather
//   Stormy        – restless (decision log, "Rainy 靜、Stormy 動", 2026-12-08): looks left, right, left again
//                   (`scan`), watches the sky, chews its tail, and still flops (the face is too funny); no calm cup.
//                   It switches sooner (STORMY_IDLE_SECS), and a lightning strike may make it jump (below)
//   Foggy         – only lying down: flop, cup, tail, curled up resting (no standing to watch the weather)
//   Cloudy        – the same as Rainy plus resting, out on the lawn in front of the tree (a nicer day)
//   Sunny         – its roaming is its idle (below)
const IDLE_SETS = {
  rainy: ['idle_flop', 'idle_cup', 'idle_tail', 'idle_watch'],
  stormy: ['scan', 'idle_watch', 'idle_tail', 'idle_flop'],
  foggy: ['idle_flop', 'idle_cup', 'idle_tail', 'rest'],
  cloudy: ['idle_flop', 'idle_cup', 'idle_tail', 'idle_watch', 'rest'],
};
const pickIdle = (w) => {
  const set = IDLE_SETS[w] ?? [];
  const c = set.filter((x) => x !== idleOf[w]);
  return c[Math.floor(Math.random() * c.length)];
};
let idleTimer = 0;
const STORMY_IDLE_SECS = [8, 14]; // restless: it doesn't settle into anything for long
function restartIdle() {
  clearTimeout(idleTimer);
  const [a, b] = getState().weather === 'stormy' ? STORMY_IDLE_SECS : [15, 30];
  idleTimer = setTimeout(idleStep, (a + Math.random() * (b - a)) * 1000);
}

// Stormy's look-around: the two glance pictures take turns, cut straight from one to the other (paper theatre),
// every 1.2–2.2 s, for as long as `scan` is its idle.
function scanTick() {
  clearTimeout(scanTimer);
  scanTimer = 0;
  if (idleOf[getState().weather] !== 'scan') return;
  scanTimer = setTimeout(() => {
    if (idleOf[getState().weather] !== 'scan') { scanTimer = 0; return; }
    scanPose = scanPose === 'look_left' ? 'look_right' : 'look_left';
    if (!startled && !reaction) apply({ wobble: false });
    scanTick();
  }, (1.2 + Math.random()) * 1000);
}

// Lightning (js/particles.js, Stormy): sometimes it jumps, puffed out, like when it's tapped but without the sparks.
// Not every strike (they come every 4–8 s), at most once in LIGHTNING_REST seconds, and only when nothing else is
// going on (no question open, not mid-reaction, not drinking, not resting on the pillow).
const LIGHTNING_REST = 18;
let lastJolt = 0;
window.addEventListener('looma:lightning', () => {
  const { weather: w, step, objects } = getState();
  if (w !== 'stormy' || step !== 'home' || reducedMotion()) return;
  if (startled || reaction || drinking === w || objects[`${w}:pillow`]?.status === 'resting') return;
  if (document.body.classList.contains('obj-open')) return;
  if (performance.now() - lastJolt < LIGHTNING_REST * 1000 || Math.random() > 0.5) return;
  lastJolt = performance.now();
  setTimeout(() => startle({ quiet: true }), 120); // just after the flash
});
function idleStep() {
  restartIdle();
  const { weather: w, step, objects } = getState();
  if (!IDLE_SETS[w] || (step !== 'home' && step !== 'notyet') || reducedMotion()) return; // notyet: a weather not built yet
  if (startled || reaction || drinking === w || objects[`${w}:pillow`]?.status === 'resting') return;
  if (document.body.classList.contains('obj-open')) return; // a question or a line is open
  if (FIRE_DAYS.has(w) && performance.now() < warmingUntil) return; // still by the fire
  idleOf[w] = pickIdle(w);
  if (idleOf[w] === 'scan') { scanPose = Math.random() < 0.5 ? 'look_left' : 'look_right'; scanTick(); }
  roam();
  apply();
}

// Cloudy: it doesn't stay in one place either: with each new idle it's set down on another spot of the lawn (paper
// theatre: picked up and put down elsewhere, no walking) (designer, 2026-12-07).
let roamAt = 0;
function roam() {
  for (const p of papers()) {
    const spots = CREATURE_ROAM[p.dataset.id];
    if (!spots?.length) continue;
    const opts = spots.map((_, i) => i).filter((i) => i !== roamAt);
    roamAt = opts[Math.floor(Math.random() * opts.length)];
    const b = spots[roamAt], w = parseFloat(p.style.width);
    Object.assign(p.style, { left: `${b.x - w / 2}px`, bottom: `${b.y}px` });
  }
}

// ─── SUNNY: it roams (designer, 2026-12-06 night) ─────────────────────────────────────────────────────────────
// On a sunny day it's active: it walks slowly along a slope in front, bobbing up and down like a paper puppet
// pushed along on a stick; now and then it stops to play with a flower or lies down in the sun, then walks on.
// Once it has walked off the screen, after a moment it comes back in from that same side, on the same slope or the
// other one (one cutout per slope: config/scenes.js CREATURE_WALK). The walk moves the cutout with a transform
// (cheap for the graphics card); its picture box stays where the scene put it. Not in reduced motion: it stays put.
const SPEED = 38;     // world units a second
const STEP = 0.42;    // s per step (one bob)
const BOB = 7;        // units up at the top of a step
const TILT = 3;       // degrees, rocking from step to step
const walk = { id: 'creature_sunny_ground_wave', pose: 'sunny', x: 0, dir: 1, hold: false, on: false, t: 0,
  until: 0, offAt: 0, spots: [] };

const FACING = { sunny: 1, flower: -1, sunbathe: -1 }; // which way each picture faces (1 = right)
const rand = (a, b) => a + Math.random() * (b - a);
const walkPaper = () => document.querySelector(`#stage .paper[data-id="${walk.id}"]`);
const baseX = (p) => parseFloat(p.style.left) + parseFloat(p.style.width) / 2;

// RESTING SPOTS (designer, 2026-12-06 night: stopping "whenever the time came" almost never found room on a phone).
// When the creature comes on, the places along its slope where it may stop are worked out from what's on the screen
// now: its whole body inside the screen (with a margin), and not over any object you can tap (the flowers: it would
// hide them, and taps would get mixed up). Each time it walks past one, it stops there half the time: to play with a
// flower, or (where there's room for the lying pose) to sunbathe. Checked for both directions it might face.
const BODY = { flower: [0.133, 0.796, 0.273, 0.946], sunbathe: [0.065, 0.981, 0.523, 0.946] }; // x0 x1 y0 y1 in the (2026-12-07) box
const SPOT_CHANCE = 0.5;
const SPOT_GAP = 140; // world units between two spots on one slope, at least

// the body rectangle on screen if cutout `p` stood at x, in `stopPose`, facing `face` (1 right, -1 left)
function bodyAt(p, x, stopPose, face) {
  const { slope } = CREATURE_WALK[p.dataset.id];
  const plane = p.parentElement, R = plane.getBoundingClientRect();
  const k = R.width / plane.offsetWidth || 1;
  const w = parseFloat(p.style.width), h = parseFloat(p.style.height);
  const bottom = creatureGround(slope, x) - CREATURE_FEET * h;
  const box = { left: R.left + (x - w / 2) * k, top: R.top + (plane.offsetHeight - bottom - h) * k, width: w * k, height: h * k };
  let [x0, x1, y0, y1] = BODY[stopPose];
  if (face * FACING[stopPose] < 0) [x0, x1] = [1 - x1, 1 - x0];
  return { left: box.left + box.width * x0, right: box.left + box.width * x1, top: box.top + box.height * y0, bottom: box.top + box.height * y1 };
}
function fits(p, x, stopPose) {
  const taps = [...document.querySelectorAll('.hotspot:not([hidden])')]
    .filter((b) => b.dataset.obj !== 'creature' && b.dataset.obj !== 'fire').map((b) => b.getBoundingClientRect());
  for (const face of [1, -1]) {
    const r = bodyAt(p, x, stopPose, face), m = 8;
    if (r.left < m || r.right > innerWidth - m) return false;
    if (taps.some((q) => q.right > r.left - 4 && q.left < r.right + 4 && q.bottom > r.top - 4 && q.top < r.bottom + 4)) return false;
  }
  return true;
}
// scan the slope across the screen; each run of good places gives one spot in its middle
function findSpots(p) {
  const [l, r] = screenSpan(p), out = [];
  let run = null;
  const close = () => {
    if (!run) return;
    const x = (run.a + run.b) / 2;
    if (!out.length || x - out[out.length - 1].x >= SPOT_GAP) out.push({ x, lie: fits(p, x, 'sunbathe') });
    run = null;
  };
  for (let x = l; x <= r; x += 10) {
    if (fits(p, x, 'flower')) { if (run) run.b = x; else run = { a: x, b: x }; } else close();
  }
  close();
  return out;
}

function stopFor(what, secs) {
  if (!walk.on) return;
  walk.pose = what;
  walk.until = performance.now() + secs * 1000;
  apply();
}

// the screen's left and right edges in the walking cutout's plane (world units)
function screenSpan(p) {
  const plane = p.parentElement, r = plane.getBoundingClientRect();
  const k = r.width / plane.offsetWidth || 1;
  return [(0 - r.left) / k, (innerWidth - r.left) / k];
}

function tick() {
  if (!walk.on) return;
  const p = walkPaper();
  if (!p || !p.offsetParent) return;
  const now = performance.now(), dt = Math.min(0.05, window.gsap.ticker.deltaRatio() / 60);
  const { slope } = CREATURE_WALK[walk.id];
  const w = parseFloat(p.style.width);
  // mirrored so it faces the way it's going; a reaction picture as drawn (it looks the right way itself); the
  // startle keeps whatever it was
  const flip = reaction ? 1 : startled ? (walk.flip ?? 1) : walk.dir * (FACING[walk.pose] ?? 1);
  walk.flip = flip;
  let bob = 0, tilt = 0;
  if (walk.offAt) {
    // off the screen: wait a moment, then come back in from the same side
    if (now >= walk.offAt) {
      walk.offAt = 0;
      const side = walk.dir;                          // the side it left by
      walk.id = Math.random() < 0.5 ? 'creature_sunny_ground_wave' : 'creature_sunny_hill_arc';
      walk.dir = -side;
      walk.pose = 'sunny';
      const np = walkPaper();
      if (np) {
        const [l, r] = screenSpan(np);
        walk.x = side > 0 ? r + parseFloat(np.style.width) * 0.6 : l - parseFloat(np.style.width) * 0.6;
        walk.spots = findSpots(np); // where it may stop this time across (the flowers may have changed)
      }
      apply({ wobble: false });
    }
    return;
  }
  if (walk.until) {
    if (now < walk.until) { place2(p, slope, flip, 0, 0); return; }
    walk.until = 0;
    walk.pose = 'sunny';
    apply();
  }
  if (!walk.hold && !startled) {
    const was = walk.x;
    walk.x += walk.dir * SPEED * dt;
    walk.t += dt;
    const ph = (walk.t / STEP) % 1;
    bob = Math.sin(ph * Math.PI) * BOB;                         // up and down each step
    tilt = (Math.floor(walk.t / STEP) % 2 ? 1 : -1) * TILT * Math.sin(ph * Math.PI); // rocks one way, then the other
    // walking past a resting spot: stop there half the time (each spot once per walk across)
    for (const sp of walk.spots) {
      if (sp.done || (was - sp.x) * (walk.x - sp.x) > 0) continue;
      sp.done = true;
      if (Math.random() >= SPOT_CHANCE) continue;
      walk.x = sp.x;
      if (sp.lie && Math.random() < 0.5) return stopFor('sunbathe', 15); // a real sunbath (designer, 2026-12-06)
      return stopFor('flower', rand(3, 5));
    }
    // walked off the screen?
    const [l, r] = screenSpan(p);
    if ((walk.dir > 0 && walk.x - w / 2 > r) || (walk.dir < 0 && walk.x + w / 2 < l)) {
      walk.offAt = now + rand(1.5, 4) * 1000;
      return;
    }
  }
  place2(p, slope, flip, bob, tilt);
}

// the walking cutout at walk.x on its slope, lifted by `bob` (units), rocked by `tilt` (degrees)
function place2(p, slope, flip, bob, tilt) {
  const bx = baseX(p);
  const dy = creatureGround(slope, walk.x) - creatureGround(slope, bx); // up is positive in the scene
  window.gsap.set(p, { x: walk.x - bx, y: -(dy + bob), scaleX: flip, rotation: tilt * flip, transformOrigin: '50% 96%' });
}

function startWalking() {
  if (walk.on || reducedMotion()) return;
  const p = walkPaper();
  if (!p) return void setTimeout(() => { const st = getState(); if (st.step === 'home' && st.weather === 'sunny') startWalking(); }, 500);
  walk.on = true;
  walk.x = CREATURE_WALK[walk.id].start ?? baseX(p);
  walk.dir = Math.random() < 0.5 ? -1 : 1;
  walk.pose = 'sunny';
  window.gsap.ticker.add(tick);
  // the flowers' buttons settle over their cutouts on the next frames: look for spots a moment later
  setTimeout(() => { const q = walkPaper(); if (walk.on && q && !walk.offAt) walk.spots = findSpots(q); }, 400);
}

function stopWalking() {
  if (!walk.on) return;
  walk.on = false;
  window.gsap.ticker.remove(tick);
  Object.assign(walk, { id: 'creature_sunny_ground_wave', pose: 'sunny', until: 0, offAt: 0, hold: false, t: 0, spots: [] });
}

// ─── wiring ───────────────────────────────────────────────────────────────────────────────────────────────────
// the campfire's small talk answered with a drink (js/steps/talk.js sends this)
// (2026-12-07) 'warm' ("Just the fire"): it warms up for the day, as after a twig; 'stay': nothing changes
// (2026-12-08) 'watch': looks up and off for a moment (idle_watch). If it can't be seen (Sunny, off the screen),
// it says so in `detail.shown`, and talk.js shows the line instead.
window.addEventListener('looma:react', (e) => {
  const pose = e.detail?.pose;
  if (pose === 'watch') { e.detail.shown = react('watch'); return; }
  if (pose === 'warm') return warmUp();
  if (pose !== 'drink') return;
  drinking = getState().weather;
  apply();
});

subscribe((s, prev) => {
  // leaving the scene puts the cup down and stops the walk
  if (s.step !== prev.step && (s.step === 'feeling' || s.step === 'mind')) {
    drinking = null;
    startled = false;
    clearTimeout(startleTimer);
  }
  // arriving in a scene (or changing weather there): the idle countdown starts
  if (s.step !== prev.step || s.weather !== prev.weather) restartIdle();
  const sunnyHome = s.step === 'home' && s.weather === 'sunny';
  const wasSunnyHome = prev.step === 'home' && prev.weather === 'sunny';
  if (!sunnyHome && wasSunnyHome) stopWalking();
  if (sunnyHome && !wasSunnyHome) {
    // once the camera has arrived (the creature rises in with the slope first). Next tick: main.js hands over
    // this visit's arrival only after this listener has run.
    setTimeout(() => arrival().then(() => { const st = getState(); if (st.step === 'home' && st.weather === 'sunny') startWalking(); }), 0);
  }
  if (s.weather !== prev.weather || s.objects !== prev.objects || s.step !== prev.step) apply();
});

// scenes are built (and rebuilt) as the camera travels: a new creature cutout gets the current pose at once
const stageEl = document.getElementById('stage');
if (stageEl) {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; apply({ wobble: false }); });
  }).observe(stageEl, { childList: true, subtree: true });
}

if (location.hash.includes('dev')) window.__walk = walk; // for checking the resting spots (#dev)
export const creaturePosesHeld = held; // kept referenced so the decoded pictures stay in memory
