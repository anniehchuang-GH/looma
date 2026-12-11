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
//              2026-12-06). Woken from a sunbath, it walks on. Smaller on the low-energy days (STARTLE_LEVELS).
//   rest     – resting on the pillow; Cloudy and Foggy rest by default (2026-12-07)
//   cup      – answered "Tea" / "Coffee" at the campfire (pose 'drink'): holds it until the next object is tapped
//   warm     – Rainy / Stormy / Foggy, once a twig has landed in the fire, 'Just the fire' at the campfire, or
//              anything is finished; for the day
//   frizzy   – Rainy and Stormy, arriving: the damp (the wind) makes its fur stick out, the cup knocked askew
//   Sunny    – it roams (see SUNNY below): sunny while walking, flower / sunbathe when it stops
//   Cloudy   – strolls slowly across the lawn, or is up in the tree, among its idles (see CLOUDY below)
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
import { CREATURE_SPOTS, CREATURE_SPOTS_W, CREATURE_WALK, CREATURE_ROAM, CREATURE_TREE, CREATURE_FEET, CREATURE_RATIO, WALK4, creatureGround } from '../config/scenes.js';

const POSES = ['frizzy', 'warm', 'cup', 'rest', 'sunny', 'flower', 'sunbathe', 'startled_a', 'startled_b',
  'look_left', 'look_right', 'ready', 'content', 'idle_flop', 'idle_cup', 'idle_tail', 'idle_watch',
  // (2026-12-08) small talk answers (creature-guide §5), Foggy's drool sleep, Cloudy's walk and its spots in the tree
  'daydream', 'leaf', 'leaf_light', 'listen_a', 'listen_b', 'stretch_a', 'stretch_b', 'stretch_bag_a', 'stretch_bag_b',
  'sleep_drool', 'cloudy_walk_a', 'cloudy_walk_b', 'cloudy_crook', 'cloudy_branch', // cloudy_drape cut (designer, 2026-12-10)
  'startled_soft_a', 'startled_soft_b'];
const src = (pose) => `assets/creature/web/creature_${pose}.webp`;
// decode every pose up front: a swap then shows at once, with no re-decode while the scene is on screen
const held = POSES.map((p) => { const i = new Image(); i.src = src(p); i.decode?.().catch(() => {}); return i; });

// the startle's size (how long, how high × the picture box's height, how far sideways in % of its width, how much
// it puffs out): STARTLE_LEVELS below, one per day's energy
const GLOW_DAYS = new Set(['cloudy', 'rainy', 'foggy', 'stormy', 'sunny']); // Stormy and Sunny: it only rests when choosing to (the pillow)
const FIRE_DAYS = new Set(['rainy', 'stormy', 'foggy']);

const warmed = new Set(); // weathers where it has warmed up today (Rainy)
let drinking = null;      // the weather where it holds its tea, until another object is tapped
let startled = false;
let scanPose = 'look_left', scanTimer = 0; // Stormy's look-around (IDLE below)
let startleTimer = 0;
let placed = 'frizzy'; // the pose whose spot it's in (startled stays where it was)
let startledPic = 'startled_b'; // the two startle pictures take turns
// How big the startle is follows the day's energy (designer, 2026-12-08; interaction-guide's mood · energy): the full
// burst on the lively days, a lower jump on Rainy, and on the low days (Cloudy, Foggy) its own pictures: bounced up
// limp, still half asleep, only the eyes (and a tuft) awake. All in the air, so they follow any pose (in the tree too).
const BURST = ['startled_a', 'startled_b'], SOFT = ['startled_soft_a', 'startled_soft_b'];
const STARTLE_LEVELS = {
  big:   { pics: BURST, jump: 0.128, hop: 7, puff: 1.08, sparks: 12, secs: 1.1 },
  mid:   { pics: BURST, jump: 0.07,  hop: 4, puff: 1.05, sparks: 7,  secs: 0.9 },
  small: { pics: SOFT,  jump: 0.06,  hop: 0, puff: 1,    sparks: 4,  secs: 0.85 },
};
const STARTLE_BY_WEATHER = { sunny: 'big', stormy: 'big', rainy: 'mid', cloudy: 'small', foggy: 'small' };
let reaction = null;      // { pose, timer }: a reaction to what you did (below)
const idleOf = {};        // weather → what it's busy with on its own right now (IDLE below; undefined = its base pose)
let warmingUntil = 0;     // fire days: warming itself by the fire for a little while after a twig / a finished task
let lastPointer = null;   // where the last tap was: it startles away from it

// The poses with no spot of their own on layer 4 borrow one; the reactions and the startle stay where it is.
export const SPOT_OF = { idle_tail: 'idle_cup', idle_watch: 'frizzy', sleep_drool: 'idle_flop',
  // (2026-12-09) Sunny by the hollow: sitting with a flower, or sprawled in the sun on the rug
  sunny: 'frizzy', flower: 'idle_cup', sunbathe: 'idle_flop' };
// a weather's own spot for this pose (config/scenes.js SPOTS4_BY_WEATHER) comes first
const spotFor = (pz) => (CREATURE_SPOTS_W[getState().weather]?.[pz] || CREATURE_SPOTS.creature_fire?.[pz] ? pz : SPOT_OF[pz] ?? null);

const papers = () => document.querySelectorAll('#stage .paper[data-creature]');
// (2026-12-09) The whole day is on layer 4 now, so Sunny no longer walks the meadow's slopes and Cloudy no longer strolls
// the big tree's lawn or climbs into it: both stay by the hollow like the other days. Kept for Go outside (the meadow).
const ROAMING = false;

// Night (interaction-guide §8, designer 2026-12-10): from dusk it sits beside the bed writing in a small diary; tapping
// the bed at night, it falls asleep in it. Asleep is a picture of the bed with the creature in it (creature_bed_sleep,
// 2026-12-11: config/scenes.js, css/stage.css), so this cutout steps out then. The diary pose isn't drawn yet
// (creature_night_diary, creature-guide §10): cup stands in until it is (sitting on the stump in front, off the bed, which
// now fills the rug where its other spots are), then only this name changes, and the diary pose gets its own spot.
const NIGHT_POSES = { diary: 'cup', sleep: 'rest' }; // sleep: unseen (the cutout is hidden while asleep)

// resting on the pillow in this weather (the pillow's path, 2026-12-10): it stays curled up in the nest
const restingHere = () => { const { weather: w, objects } = getState(); return objects[`${w}:pillow`]?.status === 'resting'; };

function pose() {
  const { weather: w, objects, night, asleep } = getState();
  if (asleep) return NIGHT_POSES.sleep; // the bed at night: nothing wakes it now, the day is ending
  if (startled) return startledPic;
  if (reaction) return reaction.pose;
  if (night) return NIGHT_POSES.diary; // night: beside the bed with its diary (after dusk even a day's rest gets up for it)
  if (objects[`${w}:pillow`]?.status === 'resting') return objects[`${w}:pillow`].blanket ? TALK_POSES.leaf(w) : 'rest'; // the pillow's path (2026-12-10): in the nest, under its blanket
  if (drinking === w) return 'cup';
  if (w === 'sunny' && ROAMING) return walk.pose;
  // fire days: it warms itself by the fire for a little while after each twig (or finished task), then goes back
  // to its own things (designer, 2026-12-07: not warming itself forever)
  if (FIRE_DAYS.has(w) && performance.now() < warmingUntil) return 'warm';
  if (w === 'cloudy' && cw.on) return cw.pose;
  if (lw.on && LAWN_DAYS.has(w)) return lw.frame; // strolling in front of the hollow (STROLL below)
  if (idleOf[w] === 'scan') return scanPose;
  if (idleOf[w]) return idleOf[w];
  // its base pose until the first idle: Rainy / Stormy arrive frizzy (damp, windblown); Foggy rests; Cloudy
  // (2026-12-08, designer: it was always asleep when you arrived) stands and looks about, and soon gets going
  if (w === 'rainy' || w === 'stormy') return warmed.has(w) ? 'warm' : 'frizzy';
  return w === 'cloudy' ? 'idle_watch' : w === 'sunny' ? 'sunbathe' : 'rest';
}

// Layer 4: each pose has its own spot (config/scenes.js SPOTS4: on the rug, on the stump…). Moving a cutout
// is a plain change of its box: no slide between spots (paper theatre: the piece is simply set down elsewhere).
function place(p, spotPose) {
  const w = getState().weather;
  const own = p.dataset.id === 'creature_fire' && CREATURE_SPOTS_W[w]?.[spotPose]; // this weather's own spot for the pose
  const b = own || CREATURE_SPOTS[p.dataset.id]?.[spotPose];
  const key = own ? `${w}:${spotPose}` : spotPose;
  if (!b || p.dataset.spot === key) return;
  p.dataset.spot = key;
  p.style.rotate = own?.spotRot ? `${own.spotRot}deg` : ''; // a spot can tilt the pose to fit (e.g. along a branch)
  Object.assign(p.style, { left: `${b.x - b.w / 2}px`, bottom: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
}

function apply({ wobble = true } = {}) {
  if (window.__creatureTool) return; // the placement tool (#creaturetool, js/creaturetool.js) holds it still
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
    // off its spots (STROLL below): wherever the stroll has got to; otherwise the pose's own spot
    const free = lw.at && p.dataset.id === 'creature_fire' && LAWN_DAYS.has(getState().weather);
    if (free) setBox(p, lw.at); else place(p, placed);
    const lawn = CREATURE_ROAM[p.dataset.id];
    // Cloudy: anything but its three tree poses happens back down on the lawn (set down there: paper theatre)
    if (lawn && p.dataset.tree && !TREE_POSES.has(now) && !startled) setLawn(p, roamAt);
    // a mirrored reaction picture (TALK_POSES), or Cloudy's walk facing the way it goes; the startle mirrors itself
    // a pose placed mirrored at this weather's spot (SPOTS4_BY_WEATHER `flip: true`, e.g. up in the tree) faces the other way
    const spotFlip = CREATURE_SPOTS_W[getState().weather]?.[placed]?.spotFlip ? -1 : 1;
    const flip = startled ? null : reaction ? reaction.flip : lawn && cw.on ? cw.dir
      : free && FACING4[now] ? lw.dir * FACING4[now] : spotFlip; // strolling, or stopped on the lawn: facing the way it went
    if (flip !== null && +(p.dataset.flip ?? 1) !== flip) {
      p.dataset.flip = flip;
      window.gsap.set(img, { scaleX: flip, transformOrigin: '50% 96%' });
    }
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
  seq++; // cancels a task's reaction on its way
  const L = STARTLE_LEVELS[STARTLE_BY_WEATHER[getState().weather]] ?? STARTLE_LEVELS.big;
  startled = true;
  startledPic = startledPic === L.pics[0] ? L.pics[1] : L.pics[0]; // the two pictures take turns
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
      { count: L.sparks, color: '#8fc49a', size: Math.max(4, Math.min(9, r.height * 0.05)), speed: L.hop ? 140 : 90 }); // pale green, a lighter tint of the cup's leaf green (designer, 2026-12-09; was blue-violet)
    gsap.timeline()
      .set(img, { transformOrigin: '50% 96%', rotation: 0, scaleX: face, scaleY: 1 })
      .to(img, { yPercent: -L.jump * 100, xPercent: L.hop * face, scaleX: L.puff * face, scaleY: L.puff, duration: 0.18, ease: 'power2.out' })
      .to(img, { yPercent: -L.jump * 100 * 0.85, duration: L.secs - 0.45, ease: 'sine.inOut' })
      .to(img, { yPercent: 0, xPercent: 0, scaleX: face, scaleY: 1, duration: 0.27, ease: 'bounce.out' });
  }
  startleTimer = setTimeout(() => {
    startled = false;
    walk.hold = !!reaction;
    for (const p of papers()) { window.gsap.set(p.querySelector('.paper-img'), { scaleX: 1, scaleY: 1, xPercent: 0, yPercent: 0 }); delete p.dataset.flip; }
    apply();
  }, L.secs * 1000);
}
window.addEventListener('pointerdown', (e) => { lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);

// ─── REACTIONS: in proportion to what you actually did (decision log "小獸的反應", 2026-12-07) ───────────────────
//   react('look', objectId)  tapped an object: a glance toward it (left or right of the creature)      ~1.5 s
//   react('ready')           sent an answer up (decided to do it)                                     ~2.5 s
//                            (2026-12-08: a task's own reaction instead, by its kind: reactToTask below)
//   react('content')         a task marked done, or chose to rest                                     ~3 s
// Information, not a reward: then back to the day's own state (frizzy, warm, walking…). Nothing for Skip, Return
// or closing a question. On Sunny it stops walking for it.
const REACT_SECS = { look: 1.5, ready: 2.5, content: 3, watch: 4, flop: 4, sprawl: 4,
  daydream: 4, listen: 4, leaf: 4, stretch: 4, stretch_bag: 4 };
// Small talk answers (2026-12-08, creature-guide §5): the picture for each pose name in config/smalltalk.js.
// Some pick at random each time, so the same answer doesn't always look the same (designer, 2026-12-08), and some
// may be mirrored ([picture, 1 | -1]).
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const TALK_POSES = {
  watch: 'idle_watch', flop: 'idle_flop', sprawl: 'sunbathe', daydream: 'daydream',
  listen: () => pickOne([['listen_a', 1], ['listen_b', 1], ['listen_b', -1]]), // front-on, side-on, side-on mirrored
  leaf: (w) => (FIRE_DAYS.has(w) ? 'leaf' : 'leaf_light'), // wrapped right up on the cool days; a light cover on Sunny, Cloudy
  stretch: () => [pickOne(['stretch_a', 'stretch_b']), pickOne([1, -1])], // warming up, nothing decided yet
  stretch_bag: () => pickOne(['stretch_bag_a', 'stretch_bag_b']),
};
// Choosing a task (2026-12-08, designer): instead of the same Ready every time, it gets ready the way the task needs,
// borrowing the small talk pictures. Read from the task's hanging prop, which already groups tasks by kind
// (config/tasks.js, props-guide §3). A prop not listed here: Ready.
//   going out (the bag on: off it goes) · doing things at home (a big stretch) · reaching someone (settling in to talk)
//   · photos (thinking back) · looking after yourself (curling up, by the weather)
const TASK_REACTION = {
  coffee: 'stretch_bag', leaf: 'stretch_bag', bag_grocery: 'stretch_bag', bag_pharmacy: 'stretch_bag', bag_donate: 'stretch_bag',
  box: 'stretch', broom: 'stretch', tag: 'stretch', key: 'stretch', shirt: 'stretch',
  envelope: 'listen', phone: 'listen',
  photo: 'daydream',
  pillow: 'leaf',
};
// It holds it a good while (designer, 2026-12-08): the bag on and then straight back to something else felt abrupt.
const TASK_HOLD = 8; // s
const reactToTask = (prop) => doReact(TASK_REACTION[prop] ?? 'ready', null, TASK_REACTION[prop] ? TASK_HOLD : undefined);

// After a task is chosen (designer, 2026-12-08: the reaction came too soon, and the glance at the object didn't last):
// while the question is open it keeps looking at the object (lookAt … lookDone); once the task's prop has come down
// with its words, it looks up at the prop, mulls it over (a short stroll on the days it walks; on the others it looks
// at the weather), and only then gets ready the way the task needs: "oh, that's a good idea, I'll do that too".
// Any tap or other reaction on the way cancels the rest (seq).
const LOOK_PROP_SECS = 1.5; // looking up at the prop that just came down
const MULL_SECS = 2.5;      // looking at the weather (fire days)
const STROLL_SECS = 3;      // a short stroll (Cloudy; Sunny just walks on)
let seq = 0;
// Rest (2026-12-10, designer: after choosing rest it jumped to the nest, away to look at the prop and the weather, then
// back): it is already curled up in the nest, so no looking up, no mulling, no reaction on top. It just stays.
// Any other task (2026-12-11, designer: it jumped about the same way): it keeps looking at the door through the beat
// (expectReaction, called as the words land), then goes straight into getting ready. No look up at the prop, no look at
// the weather in between. (propX: no longer used; mullThen keeps it for now.)
export function afterTask(prop, propX) {
  clearTimeout(answerSoon); answerSoon = 0;
  seq++;
  if (restingHere()) { clearReaction(); return; }
  reactToTask(prop);
}
// a chosen task's reaction is on its way: hold the glance until it comes (at most 5 s)
export function expectReaction() {
  clearTimeout(answerSoon);
  answerSoon = setTimeout(() => { answerSoon = 0; lookDone(); }, 5000);
}

// Mulls it over, then does `act` (a chosen task, or a small talk answer, 2026-12-08): a look up at the prop first if
// there is one, then a short stroll on the days it walks, or a look at the weather on the others.
function mullThen(act, propX = null) {
  const my = ++seq, w = getState().weather;
  const later = (secs, fn) => setTimeout(() => { if (seq === my) fn(); }, (reducedMotion() ? 0 : secs) * 1000);
  restartIdle();
  if (propX != null) doReact('look', propX, LOOK_PROP_SECS + 0.3); // held a touch longer: no flicker between steps
  later(propX != null ? LOOK_PROP_SECS : 0, () => {
    const cp = ROAMING && w === 'cloudy' && !reducedMotion() && [...papers()].find((p) => CREATURE_ROAM[p.dataset.id]);
    if (cp) {
      clearReaction();
      idleOf.cloudy = 'walk';
      startCloudyWalk(cp);
      apply();
      later(STROLL_SECS, () => { stopCloudyWalk(); act(); });
    } else if (w === 'sunny' && ROAMING) {
      clearReaction(); // walks on
      later(STROLL_SECS, act);
    } else {
      doReact('watch', null, MULL_SECS + 0.3);
      later(MULL_SECS, act);
    }
  });
}
function clearReaction() {
  clearTimeout(reaction?.timer);
  reaction = null;
  walk.hold = startled;
  apply();
}
// While an object's question is open it keeps looking at it (no timer), until lookDone (the question closed).
export function lookAt(objectId) { seq++; return doReact('look', objectId, null); }
// Small talk answers (designer, 2026-12-11: like rest, it jumped about: back to its idle when the question faded, then
// a look at the weather, then the answer). Once an answer with a pose is chosen it keeps looking at the spot through
// the beat, then goes straight into the answer (tea: its cup).
let answerSoon = 0; // an answer is coming: the glance is held until it does (at most 5 s, in case it never does)
export function lookDone() { if (answerSoon) return; if (reaction?.held) clearReaction(); }
const talkPose = (kind, w) => {
  const v = TALK_POSES[kind], r = typeof v === 'function' ? v(w) : v;
  return Array.isArray(r) ? r : [r, 1];
};
export function react(kind, objectId, secs) { seq++; return doReact(kind, objectId, secs); }
// objectId: a tapped object's id, or for a look a screen x (the prop hanging above). secs null: held until lookDone.
function doReact(kind, objectId, secs = REACT_SECS[kind]) {
  const w = getState().weather;
  if (ROAMING && w === 'sunny' && (!walk.on || walk.offAt)) return false; // off the screen: no one to see it
  if (kind === 'look' && restingHere()) return false; // curled up in the nest: a tap elsewhere doesn't make it look up
  let [pz, flip] = TALK_POSES[kind] ? talkPose(kind, w) : [kind, 1];
  if (kind === 'look') {
    const me = [...papers()].find((p) => p.offsetParent && getComputedStyle(p).display !== 'none');
    const it = typeof objectId === 'number' ? null : document.querySelector(`.hotspot[data-obj="${objectId}"]`);
    if (!me || (!it && typeof objectId !== 'number')) return false;
    const a = me.getBoundingClientRect(), b = it?.getBoundingClientRect();
    const x = it ? b.left + b.width / 2 : objectId;
    pz = x < a.left + a.width / 2 ? 'look_left' : 'look_right';
  }
  clearTimeout(reaction?.timer);
  restartIdle(); // after the reaction it goes back to what it was doing
  walk.hold = true;
  reaction = { pose: pz, flip, held: secs == null,
    timer: secs == null ? 0 : setTimeout(() => { reaction = null; walk.hold = startled; apply(); }, secs * 1000) };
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
  walk.hold = !!reaction || startled; // Sunny: it had sat down in the grass with its cup; off it goes again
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
//   Cloudy        – out on the lawn in front of the tree. (2026-12-08, designer: it was lying about too much; *calm, a
//                   little tired*, but it gets on with things) a slow, aimless stroll (`walk`) or up in the tree
//                   (`tree`), now and then a lawn idle; no resting or flopping in the cycle (it flops in the tree).
//                   It arrives standing and strolls off first. See CLOUDY below.
//   Sunny         – its roaming is its idle (below)
const IDLE_SETS = {
  rainy: ['idle_flop', 'idle_cup', 'idle_tail', 'idle_watch'],
  stormy: ['scan', 'idle_watch', 'idle_tail', 'idle_flop'],
  foggy: ['idle_flop', 'idle_cup', 'idle_tail', 'rest', 'sleep_drool'], // + fast asleep, mouth open (2026-12-08)
  // no flop on the lawn (2026-12-08, designer): on Cloudy it goes up in the tree instead (cloudy_drape was cut, 2026-12-10);
  // the other days flop by the hollow
  cloudy: ['walk', 'walk', 'tree', 'tree', 'tree', 'idle_cup', 'idle_tail', 'idle_watch'],
};
// (2026-12-09) by the hollow all day: Cloudy looks about and potters with its cup (no flopping: it gets on with things);
// Sunny sprawls in the sun, sits with a flower, stands and looks out
if (!ROAMING) Object.assign(IDLE_SETS, {
  // (2026-12-11, designer) + `stroll`: a walk to somewhere on the grass in front of the hollow (STROLL below); and the
  // other idles are walked to as well, so it never jumps from one place to another on the ground
  cloudy: ['stroll', 'stroll', 'idle_watch', 'idle_cup', 'idle_tail', 'cloudy_branch', 'cloudy_crook'],
  sunny: ['stroll', 'stroll', 'sunbathe', 'flower', 'idle_watch', 'flower', 'idle_cup', 'cloudy_branch', 'cloudy_crook'],
  // (2026-12-09, designer) Sunny and Cloudy climb the tree again: on layer 4 now, at their spots in SPOTS4_BY_WEATHER
});
const pickIdle = (w) => {
  const set = IDLE_SETS[w] ?? [];
  const c = set.filter((x) => x !== idleOf[w]);
  return c[Math.floor(Math.random() * c.length)];
};
let idleTimer = 0;
const STORMY_IDLE_SECS = [12, 20]; // restless, sooner than other days (was 8–14: too many changes at once; designer, 2026-12-08)
const CLOUDY_FIRST_SECS = [3, 6];  // Cloudy: off on its stroll soon after you arrive
const CLOUDY_ARRIVED_SECS = [6, 12]; // Cloudy: how long it looks about at the end of a stroll
function restartIdle(secs) {
  clearTimeout(idleTimer);
  const w = getState().weather;
  if (secs) { idleTimer = setTimeout(idleStep, (secs[0] + Math.random() * (secs[1] - secs[0])) * 1000); return; }
  // Cloudy's first thing comes soon after it arrives (CLOUDY_FIRST_SECS), then the usual wait
  const [a, b] = w === 'stormy' ? STORMY_IDLE_SECS : ROAMING && w === 'cloudy' && idleOf.cloudy === undefined ? CLOUDY_FIRST_SECS
    : !ROAMING && LAWN_DAYS.has(w) && idleOf[w] === undefined ? [5, 10] : [15, 30]; // Sunny, Cloudy: off for a stroll soon
  idleTimer = setTimeout(idleStep, (a + Math.random() * (b - a)) * 1000);
}

// Stormy's look-around: the two glance pictures take turns, cut straight from one to the other (paper theatre),
// every 2.2–3.5 s, for as long as `scan` is its idle (was 1.2–2.2: twitchy rather than watchful; 2026-12-08).
function scanTick() {
  clearTimeout(scanTimer);
  scanTimer = 0;
  if (idleOf[getState().weather] !== 'scan') return;
  scanTimer = setTimeout(() => {
    if (idleOf[getState().weather] !== 'scan') { scanTimer = 0; return; }
    scanPose = scanPose === 'look_left' ? 'look_right' : 'look_left';
    if (!startled && !reaction) { apply({ wobble: false }); lastSwitch = performance.now(); }
    scanTick();
  }, (2.2 + Math.random() * 1.3) * 1000);
}

// Lightning (js/particles.js, Stormy): sometimes it jumps, puffed out, like when it's tapped but without the sparks.
// Not every strike (they come every 4–8 s), at most once in LIGHTNING_REST seconds, and only when nothing else is
// going on (no question open, not mid-reaction, not drinking, not resting on the pillow).
const LIGHTNING_REST = 30;   // s (was 18; 2026-12-08)
const AFTER_SWITCH = 4;      // s: no jump this soon after it changed what it's doing (three changes in a few seconds read as frantic)
let lastJolt = 0;
let lastSwitch = 0;          // when it last changed pose on its own (idle switch, a glance in the look-around)
window.addEventListener('looma:lightning', () => {
  const { weather: w, step, objects } = getState();
  if (w !== 'stormy' || step !== 'home' || reducedMotion()) return;
  if (startled || reaction || drinking === w || objects[`${w}:pillow`]?.status === 'resting') return;
  if (document.body.classList.contains('obj-open')) return;
  if (performance.now() - lastJolt < LIGHTNING_REST * 1000 || performance.now() - lastSwitch < AFTER_SWITCH * 1000 || Math.random() > 0.5) return;
  lastJolt = performance.now();
  setTimeout(() => startle({ quiet: true }), 120); // just after the flash
});
function idleStep() {
  restartIdle();
  const { weather: w, step, objects } = getState();
  if (!IDLE_SETS[w] || step !== 'home' || reducedMotion()) return;
  if (startled || reaction || drinking === w || objects[`${w}:pillow`]?.status === 'resting') return;
  if (document.body.classList.contains('obj-open')) return; // a question or a line is open
  if (FIRE_DAYS.has(w) && performance.now() < warmingUntil) return; // still by the fire
  if (w === 'cloudy' && cw.on) return; // still strolling: the next thing waits until it gets there
  if (!ROAMING && LAWN_DAYS.has(w)) return lawnIdle(w);
  // Cloudy's first thing after arriving is always a stroll (designer, 2026-12-08: it should look up and about)
  idleOf[w] = ROAMING && w === 'cloudy' && idleOf[w] === undefined ? 'walk' : pickIdle(w);
  lastSwitch = performance.now();
  if (idleOf[w] === 'scan') { scanPose = Math.random() < 0.5 ? 'look_left' : 'look_right'; scanTick(); }
  const cp = ROAMING && w === 'cloudy' && [...papers()].find((p) => CREATURE_ROAM[p.dataset.id]);
  if (cp && idleOf[w] === 'tree') idleOf[w] = toTree(cp);
  else if (cp && idleOf[w] === 'walk') startCloudyWalk(cp);
  else roam();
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
    setLawn(p, roamAt);
  }
}

// ─── CLOUDY: a slow stroll, and now and then up in the tree (designer, 2026-12-08) ───────────────────────────────
// The stroll: from where it is to another spot on the lawn (CREATURE_ROAM), much slower than Sunny's walk and with
// a smaller bob, glancing about as it goes (the two walk pictures take turns every few seconds; they face right, so
// they're mirrored to face the way it goes). It pauses for a reaction, a startle, its tea, the pillow or an open
// question; when it gets there it stops and looks about (idle_watch) until the next thing.
// The tree (CREATURE_TREE): set down on a branch, in the fork or over the top branch; no climbing (paper theatre).
// Smaller up there (farther back). Anything else it does happens back on the lawn (apply above).
const TREE_POSES = new Set(['cloudy_branch', 'cloudy_crook']);
const CLOUDY_SPEED = 16; // world units a second (Sunny: 38)
const CLOUDY_STEP = 0.6; // s per step
const CLOUDY_BOB = 3;    // units up at the top of a step
const cw = { on: false, p: null, x: 0, y: 0, tx: 0, ty: 0, dir: 1, pose: 'cloudy_walk_a', t: 0, glanceAt: 0 };
let treeAt = -1;

// its own size on the lawn, kept the first time it moves (the tree spots are smaller)
function lawnSize(p) {
  if (!p.dataset.h0) { p.dataset.w0 = p.style.width; p.dataset.h0 = p.style.height; }
  Object.assign(p.style, { width: p.dataset.w0, height: p.dataset.h0 });
  delete p.dataset.tree;
}
function setLawn(p, i) {
  lawnSize(p);
  const b = CREATURE_ROAM[p.dataset.id][i], w = parseFloat(p.style.width);
  Object.assign(p.style, { left: `${b.x - w / 2}px`, bottom: `${b.y}px` });
}
function toTree(p) {
  const spots = CREATURE_TREE[p.dataset.id] ?? [];
  if (!spots.length) return 'idle_watch';
  if (!p.dataset.h0) { p.dataset.w0 = p.style.width; p.dataset.h0 = p.style.height; }
  const opts = spots.map((_, i) => i).filter((i) => i !== treeAt);
  treeAt = opts[Math.floor(Math.random() * opts.length)];
  const b = spots[treeAt];
  Object.assign(p.style, { left: `${b.x - b.w / 2}px`, bottom: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
  p.dataset.tree = '1';
  return b.pose;
}
function startCloudyWalk(p) {
  const spots = CREATURE_ROAM[p.dataset.id];
  if (p.dataset.tree) setLawn(p, roamAt); // down from the tree first
  cw.x = parseFloat(p.style.left) + parseFloat(p.style.width) / 2;
  cw.y = parseFloat(p.style.bottom);
  const opts = spots.map((_, i) => i).filter((i) => i !== roamAt);
  roamAt = opts[Math.floor(Math.random() * opts.length)];
  Object.assign(cw, { on: true, p, tx: spots[roamAt].x, ty: spots[roamAt].y, pose: 'cloudy_walk_a', t: 0,
    glanceAt: performance.now() + rand(2, 4) * 1000 });
  cw.dir = cw.tx >= cw.x ? 1 : -1;
  window.gsap.ticker.add(cloudyTick);
}
function stopCloudyWalk() {
  if (!cw.on) return;
  cw.on = false;
  window.gsap.ticker.remove(cloudyTick);
  if (cw.p) cw.p.style.bottom = `${cw.y}px`;
  if (idleOf.cloudy === 'walk') idleOf.cloudy = 'idle_watch';
}
function cloudyTick() {
  const p = cw.p, { weather, objects } = getState();
  if (!cw.on || !p?.isConnected || weather !== 'cloudy') return stopCloudyWalk();
  if (startled || reaction || drinking === 'cloudy' || objects['cloudy:pillow']?.status === 'resting'
    || document.body.classList.contains('obj-open')) return; // it waits where it is
  const now = performance.now(), dt = Math.min(0.05, window.gsap.ticker.deltaRatio() / 60);
  cw.t += dt;
  const dx = cw.tx - cw.x, dy = cw.ty - cw.y, d = Math.hypot(dx, dy), step = CLOUDY_SPEED * dt;
  if (d <= step) {
    cw.x = cw.tx; cw.y = cw.ty;
    stopCloudyWalk();
    idleOf.cloudy = 'idle_watch'; // got there: it stands and looks about, not for long (designer, 2026-12-08)
    restartIdle(CLOUDY_ARRIVED_SECS);
    apply();
    return;
  }
  cw.x += (dx / d) * step;
  cw.y += (dy / d) * step;
  if (now >= cw.glanceAt) { // a glance another way
    cw.pose = cw.pose === 'cloudy_walk_a' ? 'cloudy_walk_b' : 'cloudy_walk_a';
    cw.glanceAt = now + rand(2.5, 4.5) * 1000;
    apply({ wobble: false });
  }
  const bob = Math.sin(((cw.t / CLOUDY_STEP) % 1) * Math.PI) * CLOUDY_BOB;
  Object.assign(p.style, { left: `${cw.x - parseFloat(p.style.width) / 2}px`, bottom: `${cw.y + bob}px` });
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
// A small talk answer with a pose (js/steps/talk.js sends this; config/smalltalk.js lists the poses). Whatever the
// creature can show, it sets `detail.shown = true`; when it can't (not drawn yet, off the screen on Sunny) it sets
// false or leaves it, and talk.js shows the line instead. Gust poses are js/gust.js's.
//   'drink' – holds its cup until the next object is tapped. Fire days: on the stump. Cloudy: where it is. Sunny
//             (2026-12-08, designer): stops and sits in the grass where it is, never off to a seat.
//   'warm'  – ("Just the fire") it warms up for the day, as after a twig;   'stay' – nothing changes
//   'watch' / 'flop' / 'sprawl' / 'daydream' / 'listen' / 'leaf' / 'stretch' / 'stretch_bag' – a picture for a few
//             seconds (TALK_POSES: some pick one of two or three, some are mirrored at random)
//   'drink' and the pictures: it mulls it over first (a look at the weather, or a short stroll), then answers
// `detail.probe` (talk.js asks first, while the question is still open): only say whether it could show, do nothing.
window.addEventListener('looma:react', (e) => {
  const d = e.detail;
  const pz = d?.pose;
  if (!pz) return;
  // curled up in the nest (designer, 2026-12-10): it sleeps on through small talk; the world answers in words instead
  if (restingHere() && pz !== 'stay') { d.shown = false; return; }
  const w = getState().weather;
  const offScreen = ROAMING && w === 'sunny' && (!walk.on || walk.offAt);
  if (d.probe) {
    if (pz === 'stay' || pz === 'warm') d.shown = true;
    else if (pz === 'drink' || TALK_POSES[pz]) d.shown = !offScreen;
    if ((pz === 'drink' || TALK_POSES[pz]) && d.shown) {
      clearTimeout(answerSoon);
      answerSoon = setTimeout(() => { answerSoon = 0; lookDone(); }, 5000);
    }
    return;
  }
  if (pz === 'stay') { d.shown = true; return; }
  if (pz === 'warm') { warmUp(); d.shown = true; return; }
  // (2026-12-08, designer) like a chosen task: it mulls it over first (mullThen), then answers
  if (pz === 'drink') {
    if (offScreen) { d.shown = false; return; }
    d.shown = true;
    // straight from the glance to the cup: no going back to its idle, no look at the weather first (answerSoon above)
    clearTimeout(answerSoon); answerSoon = 0;
    seq++;
    clearTimeout(reaction?.timer); reaction = null;
    drinking = getState().weather;
    walk.hold = drinking === 'sunny' || startled;
    restartIdle();
    apply();
    return;
  }
  if (TALK_POSES[pz]) {
    if (offScreen) { d.shown = false; return; }
    d.shown = true;
    clearTimeout(answerSoon); answerSoon = 0; // straight from the glance into the answer (answerSoon above)
    seq++;
    doReact(pz);
  }
});


// ─── STROLL: Sunny and Cloudy walk about in front of the hollow (designer, 2026-12-11) ──────────────────────────────
// On the days with no fire to sit by it gets about: a stroll to somewhere on the grass (then it stands and looks about),
// and every other idle on the ground is walked to, so it never jumps from place to place down there (the tree poses
// are still set down up in the tree, paper theatre). It walks along a lane in front of the fire ring and the roots
// (config/scenes.js WALK4): it may pass in front of the ring but never stops there, and the lane's ends follow what the
// screen shows right now, so it stays in view. Paused by anything else (a glance, a reaction, a startle, an open
// question); its tea or resting on the pillow ends the walk. Sunny: its walking picture, bobbing; Cloudy: two steps.
const LAWN_DAYS = new Set(['sunny', 'cloudy']);
const STROLL = {
  sunny:  { speed: 34, frames: ['sunny'], step: 0.45, bob: 7 },
  cloudy: { speed: 20, frames: ['cloudy_walk_a', 'cloudy_walk_b'], step: 0.6, bob: 3 },
};
const FACING4 = { sunny: 1, cloudy_walk_a: -1, cloudy_walk_b: 1, idle_watch: -1 }; // which way each picture faces (1 = right)
const WALK_H = 236; // its height while walking (world units; as it stands at the hollow)
const lw = { on: false, at: null, path: [], i: 0, dir: 1, frame: 'sunny', t: 0, last: 0, then: null, raf: 0 };
const lawnPaper = () => document.querySelector('#stage .paper[data-id="creature_fire"]');
function setBox(p, b) {
  const w = b.h * CREATURE_RATIO;
  p.dataset.spot = 'free';
  p.style.rotate = '';
  Object.assign(p.style, { left: `${b.x - w / 2}px`, bottom: `${b.y}px`, width: `${w}px`, height: `${b.h}px` });
}
// the part of layer 4 the screen shows right now, in world units (from where its own box shows)
function visible4(p) {
  const r = p.getBoundingClientRect(), w = parseFloat(p.style.width);
  if (!r.width || !w) return null;
  const s = r.width / w, left = parseFloat(p.style.left), bottom = parseFloat(p.style.bottom);
  return { x0: left - r.left / s, x1: left + (innerWidth - r.left) / s, y0: bottom + (r.bottom - innerHeight) / s };
}
function laneFor(p) {
  const v = visible4(p);
  if (!v) return null;
  const half = (WALK_H * CREATURE_RATIO) / 2;
  const x0 = v.x0 + half + WALK4.margin, x1 = v.x1 - half - WALK4.margin;
  const y0 = Math.max(WALK4.y[0], v.y0 + WALK4.bottomMargin), y1 = Math.max(y0, WALK4.y[1]);
  if (x1 - x0 < 120) return null;
  return { x0, x1, y0, y1, fire: [WALK4.fire[0] - half * 0.8, WALK4.fire[1] + half * 0.8] };
}
const boxNow = (p) => lw.at ? { ...lw.at }
  : { x: parseFloat(p.style.left) + parseFloat(p.style.width) / 2, y: parseFloat(p.style.bottom), h: parseFloat(p.style.height) };
// walk to `to` (a spot's box; then show `then` there) or, with no `to`, to a free point on the lane
function startStroll(to, then) {
  const p = lawnPaper(), lane = p && laneFor(p);
  if (!lane) return false;
  const from = boxNow(p);
  const ly = lane.y0 + Math.random() * (lane.y1 - lane.y0);
  if (!to) {
    for (let k = 0; k < 24 && !to; k++) {
      const x = lane.x0 + Math.random() * (lane.x1 - lane.x0);
      if ((x > lane.fire[0] && x < lane.fire[1]) || Math.abs(x - from.x) < 220) continue; // never stops at the fire
      to = { x, y: ly, h: WALK_H };
    }
    if (!to) return false;
  }
  const cx = (x) => Math.min(lane.x1, Math.max(lane.x0, x));
  const pts = [{ x: from.x, y: from.y }];
  if (Math.abs(from.y - ly) > 8 || cx(from.x) !== from.x) pts.push({ x: cx(from.x), y: ly }); // down onto the lane
  pts.push({ x: cx(to.x), y: ly });                                                              // along it
  if (Math.abs(to.y - ly) > 8 || cx(to.x) !== to.x) pts.push({ x: to.x, y: to.y });            // up to the spot
  Object.assign(lw, { on: true, path: pts, i: 0, at: { x: from.x, y: from.y, h: WALK_H }, then, t: 0, last: performance.now() });
  lw.frame = STROLL[getState().weather]?.frames[0] ?? 'sunny';
  cancelAnimationFrame(lw.raf);
  lw.raf = requestAnimationFrame(strollTick);
  apply();
  return true;
}
function stopStroll(leaveSpot) {
  cancelAnimationFrame(lw.raf);
  lw.raf = 0;
  if (lw.on) { const img = lawnPaper()?.querySelector('.paper-img'); if (img) window.gsap.set(img, { y: 0 }); }
  lw.on = false;
  lw.path = [];
  if (leaveSpot) lw.at = null; // back to the poses' own spots
}
function strollTick(now) {
  lw.raf = 0;
  if (!lw.on) return;
  const st = getState(), w = st.weather, p = lawnPaper();
  if (!p || st.step !== 'home' || !LAWN_DAYS.has(w) || st.night || st.asleep || restingHere()) return stopStroll(true);
  if (drinking === w) return stopStroll(false); // it sits down with its tea where it is
  const dt = Math.min(0.1, (now - lw.last) / 1000);
  lw.last = now;
  const S = STROLL[w];
  const paused = startled || reaction || window.__creatureTool || document.body.classList.contains('obj-open');
  if (!paused) {
    let d = S.speed * dt;
    while (d > 0 && lw.i < lw.path.length - 1) {
      const a = lw.at, b = lw.path[lw.i + 1];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      if (Math.abs(dx) > 1) lw.dir = dx > 0 ? 1 : -1;
      if (len <= d) { lw.at = { x: b.x, y: b.y, h: WALK_H }; d -= len; lw.i++; }
      else { lw.at = { x: a.x + (dx / len) * d, y: a.y + (dy / len) * d, h: WALK_H }; d = 0; }
    }
    lw.t += dt;
    lw.frame = S.frames[Math.floor(lw.t / S.step) % S.frames.length];
    if (lw.i >= lw.path.length - 1) return arrive(w);
  }
  apply({ wobble: false });
  const img = p.querySelector('.paper-img');
  if (img && !startled && !reaction) window.gsap.set(img, { y: paused ? 0 : -Math.abs(Math.sin((lw.t * Math.PI) / S.step)) * S.bob });
  lw.raf = requestAnimationFrame(strollTick);
}
function arrive(w) {
  const then = lw.then;
  stopStroll(false);
  if (then) { lw.at = null; idleOf[w] = then; } // at the spot: its own box takes over, in the same place
  else idleOf[w] = 'idle_watch';               // somewhere on the grass: it stands there and looks about
  lastSwitch = performance.now();
  restartIdle(then ? undefined : [8, 16]);
  apply();
}
// the next idle on Sunny and Cloudy (idleStep): a stroll, a walk to the next pose's spot, or up into the tree
function lawnIdle(w) {
  if (lw.on) return;
  const next = idleOf[w] === undefined ? 'stroll' : pickIdle(w);
  lastSwitch = performance.now();
  // down from the tree: set down on the ground first (paper theatre: no climbing); a stroll waits for the next time
  if (TREE_POSES.has(idleOf[w]) && !lw.at) {
    stopStroll(true);
    idleOf[w] = next === 'stroll' || TREE_POSES.has(next) ? 'idle_watch' : next;
    return apply();
  }
  if (next === 'stroll') { if (!startStroll(null, null)) { idleOf[w] = 'idle_watch'; apply(); } return; }
  if (!TREE_POSES.has(next)) {
    const sp = CREATURE_SPOTS_W[w]?.[next] ?? CREATURE_SPOTS.creature_fire?.[spotFor(next)];
    if (sp && startStroll({ x: sp.x, y: sp.y, h: sp.h }, next)) return;
  }
  stopStroll(true); // the tree (or nowhere to walk): set down at the pose's own spot
  idleOf[w] = next;
  apply();
}

subscribe((s, prev) => {
  // leaving the scene puts the cup down and stops the walk
  if (s.step !== prev.step && s.step === 'feeling') {
    drinking = null;
    startled = false;
    clearTimeout(startleTimer);
  }
  // arriving in a scene (or changing weather there): the idle countdown starts
  if (s.step !== prev.step || s.weather !== prev.weather) restartIdle();
  if (!(s.step === 'home' && s.weather === 'cloudy')) stopCloudyWalk();
  // the stroll: only on Sunny and Cloudy in the world, not at night (STROLL above)
  if (!(s.step === 'home' && LAWN_DAYS.has(s.weather)) || s.night || s.asleep) stopStroll(true);
  const sunnyHome = ROAMING && s.step === 'home' && s.weather === 'sunny';
  const wasSunnyHome = prev.step === 'home' && prev.weather === 'sunny';
  if (!sunnyHome && wasSunnyHome) stopWalking();
  if (sunnyHome && !wasSunnyHome) {
    // once the camera has arrived (the creature rises in with the slope first). Next tick: main.js hands over
    // this visit's arrival only after this listener has run.
    setTimeout(() => arrival().then(() => { const st = getState(); if (st.step === 'home' && st.weather === 'sunny') startWalking(); }), 0);
  }
  // the pillow's path has landed: it curls up in the nest at once (the glance held during the questions is let go)
  const nowRest = s.objects?.[`${s.weather}:pillow`]?.status === 'resting';
  const wasRest = prev.weather === s.weather && prev.objects?.[`${s.weather}:pillow`]?.status === 'resting';
  if (nowRest && !wasRest && reaction) { seq++; clearTimeout(reaction.timer); reaction = null; walk.hold = startled; }
  if (s.weather !== prev.weather || s.objects !== prev.objects || s.step !== prev.step || s.night !== prev.night || s.asleep !== prev.asleep) apply();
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

if (location.hash.includes('dev')) {
  window.__walk = walk; // for checking the resting spots (#dev)
  window.__stroll = { lw, startStroll, lawnIdle }; // (#dev) the layer-4 stroll
  window.__cloudy = (what) => { idleOf.cloudy = undefined; const p = [...papers()].find((q) => CREATURE_ROAM[q.dataset.id]); // 'walk' / 'tree'
    if (!p) return; stopCloudyWalk(); if (what === 'tree') idleOf.cloudy = toTree(p); else { idleOf.cloudy = 'walk'; startCloudyWalk(p); } apply(); };
}
export const creaturePosesHeld = held; // kept referenced so the decoded pictures stay in memory
