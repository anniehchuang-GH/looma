// One day on a demo clock (decision-log §6, interaction-guide §8; designer, 2026-12-10; was three steps and a night,
// archive-2 §32). Dawn is the weather question. After the push in it's morning, and from then on time moves by itself,
// whether or not anything is done: morning → afternoon → dusk → night, shown by the light and the sun. Doing more never
// speeds it up. The clock only runs while you're in the world and no words are open (a question, small talk, the words
// on a prop): reading and answering never cost time. Lengths: config/clock.js.
//
//   about 60 s of day → dusk: the sign turns to *Night*, the world asks the weather once (js/steps/home.js)
//   about 60 s of night → the ending, once anything open has closed (never in the middle of a conversation)
//   the pillow tapped at night (sleepNow) → the creature falls asleep in the bed, then the ending
//   *Skip to end* (skipToEnd, js/corner.js) → night now, then the ending; no weather question
//
// The light: a soft wash laid over the whole stage (sky and paper, never the words), blended with `multiply`, so it
// only ever warms or darkens what's there. Its colour moves continuously between the hours (with Reduce motion: one
// short fade at each hour). Shown only while in the world: the weather question keeps its own pre-dawn sky.
// The time sign (world-guide §4, interaction-guide §9): the designer's wooden sign (sign_time) hangs top left and reads
// *Day*, then *Night* from dusk on. It turns once: lifted away and lowered again, and only in that moment it also says
// *Day 1*, which then fades. No clock on screen, no standing count. It answers the shared gust with a small swing.

import { getState, setState, subscribe } from './state.js';
import { reducedMotion } from './motion.js';
import { arrival } from './arrival.js';
import { endDay, nightLine } from './endday.js';
import { setHour } from './particles.js'; // the sun moves with the hour (it glides to each hour's place by itself)
import { clock } from '../config/clock.js';

export const SIGN = ['Day', 'Night'];
const HOURS = ['morning', 'afternoon', 'dusk', 'night'];
// the wash per hour: colour and strength (multiply: white changes nothing)
const LIGHT = {
  morning: { color: '#ffe3bf', a: 0.32 },   // low, warm, a little golden
  afternoon: { color: '#ffffff', a: 0 },    // the weather as it is
  dusk: { color: '#f2a07a', a: 0.42 },      // peach going rose, a little darker
  night: { color: '#2f3a78', a: 0.7 },      // deep blue
};
// A wash of colour c at strength a over multiply is the same as a wash of (1 − a)·white + a·c at full strength, so the
// hours blend as plain colours (continuous, no jump in strength).
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const EFFECT = Object.fromEntries(Object.entries(LIGHT).map(([k, { color, a }]) => [k, rgb(color).map((v) => 255 * (1 - a) + v * a)]));
const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
const css = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;

// Testing: #dev&clock=10x (config/clock.js)
const SPEED = (() => {
  if (!location.hash.includes('dev')) return 1;
  const m = location.hash.match(/clock=([\d.]+)x?/);
  return m ? Math.max(0.05, parseFloat(m[1]) || 1) : 1;
})();

const stage = document.getElementById('stage');
const wash = document.createElement('div');
wash.className = 'daylight';
wash.setAttribute('aria-hidden', 'true');
stage.appendChild(wash); // last in the stage: over the sky, the paper and the near-stage cover; under the words

const tag = document.createElement('div');
tag.className = 'time-tag';
tag.setAttribute('aria-hidden', 'true'); // the screen reader hears it from #announce
tag.innerHTML = '<img class="time-tag-img" src="assets/objects/hanging/sign_time.webp" alt="" draggable="false">'
  + '<span class="time-tag-words"><span class="time-tag-day"></span><span class="time-tag-time"></span></span>';
document.body.appendChild(tag);

const say = (text) => { const a = document.getElementById('announce'); if (a) a.textContent = text; };
const inWorld = (s = getState()) => s.step === 'home';
// any words open: a question or a line (js/choice.js), or the small talk (js/steps/talk.js)
const wordsOpen = () => document.body.classList.contains('story-open') || document.body.classList.contains('talk-open');

// ─── the clock ────────────────────────────────────────────────────────────────────────────────────────────────────
let elapsed = 0;      // s of clock time since arriving in the world this day
let running = false;  // arrived in the world, clock started
let ending = false;   // the day is closing (asleep, skipped, or the night ran out): nothing moves it any more
let busy = () => false; // js/steps/home.js: something still has to finish before the night may end (setBusy)
export const setBusy = (fn) => { busy = fn; };
// js/steps/home.js: words that are open but don't stop the clock (the dusk question, untouched: the world asked, you
// didn't open anything; left alone, it goes when the night runs out, keeping today's weather)
let quiet = () => false;
export const setQuiet = (fn) => { quiet = fn; };
export const isEnding = () => ending;

// Where the day is at `t` s: the hour (0–3) and the light's colour.
function at(t) {
  const L = clock.light;
  if (t < clock.day) {
    const f = t / clock.day;
    const hour = f < clock.sunAt.afternoon ? 0 : f < clock.sunAt.dusk ? 1 : 2;
    const c = f <= L.afternoon
      ? mix(EFFECT.morning, EFFECT.afternoon, (f - L.morning) / Math.max(1e-6, L.afternoon - L.morning))
      : mix(EFFECT.afternoon, EFFECT.dusk, Math.min(1, (f - L.afternoon) / Math.max(1e-6, L.dusk - L.afternoon)));
    return { hour, c };
  }
  const n = Math.min(1, (t - clock.day) / (clock.night * clock.deepen));
  return { hour: n >= 1 ? 3 : 2, c: mix(EFFECT.dusk, EFFECT.night, n) };
}

let shownHour = -1;
function paintAt(t, { instant = false } = {}) {
  const { hour, c } = at(t);
  if (hour !== shownHour) {
    shownHour = hour;
    setHour(hour);
    if (getState().time !== hour) setState({ time: hour });
    if (reducedMotion()) window.gsap.to(wash, { backgroundColor: css(EFFECT[HOURS[hour]]), duration: instant ? 0 : 1, ease: 'sine.inOut', overwrite: 'auto' });
  }
  if (!reducedMotion()) wash.style.backgroundColor = css(c);
}
// the wash shows only in the world
function showWash(on, instant = false) {
  window.gsap.to(wash, { opacity: on ? 1 : 0, duration: instant || reducedMotion() ? 0.2 : on ? 1.5 : 0.6, ease: 'sine.inOut', overwrite: 'auto' });
}

function tick(time, deltaMs) {
  if (!running || ending || !inWorld() || (wordsOpen() && !quiet())) return;
  const dt = Math.min(0.1, deltaMs / 1000) * SPEED; // a long frame (a background tab) never jumps the day on
  const before = elapsed;
  // the night has run out: wait for whatever is still open or about to open (the weather question), then end
  if (before >= clock.day + clock.night) { if (!busy()) closeDay('time'); return; }
  elapsed += dt;
  if (before < clock.day && elapsed >= clock.day) { elapsed = clock.day; dusk(); }
  paintAt(elapsed);
}

// Dusk: the sign turns to Night; js/steps/home.js asks the weather once (looma:dusk).
function dusk() {
  setState({ night: true });
  showTag();
  window.dispatchEvent(new CustomEvent('looma:dusk'));
}

// The pillow tapped at night (js/steps/home.js): the creature curls up in the bed and falls asleep, then the ending.
export function sleepNow() {
  if (!inWorld() || ending || !getState().night) return;
  ending = true;
  setState({ asleep: true }); // js/creature.js: the sleeping pose
  window.dispatchEvent(new CustomEvent('looma:day-done')); // nothing answers any more (js/steps/home.js)
  setTimeout(() => closeDay('sleep'), (reducedMotion() ? 1.2 : clock.sleepHold) * 1000);
}

// *Skip to end* (js/corner.js; interaction-guide §7): night falls now, with no weather question (a skipped stretch wasn't
// lived through), it holds a moment, then the world fades into the ending.
export function skipToEnd() {
  if (!inWorld() || ending || getState().night) return;
  ending = true;
  window.dispatchEvent(new CustomEvent('looma:day-done'));
  elapsed = clock.day + clock.night;
  shownHour = 3;
  setHour(3);
  setState({ night: true, time: 3, skipped: true });
  window.gsap.to(wash, { backgroundColor: css(EFFECT.night), duration: reducedMotion() ? 0.3 : 3, ease: 'sine.inOut', overwrite: 'auto' });
  showTag();
  setTimeout(() => closeDay('skip'), (reducedMotion() ? 2 : clock.skipHold) * 1000);
}

// The world fades out slowly, then the ending (js/endday.js) takes over. Not changed here: only how it's reached.
let closed = false;
function closeDay(why) {
  if (closed || !inWorld()) return;
  closed = true;
  if (!ending) { ending = true; window.dispatchEvent(new CustomEvent('looma:day-done')); }
  running = false;
  const parts = ['#stage', '#ui', '#fx-front', '.hotspots', '.sparkle-layer', '.promises', '.corner-btn', '.time-tag'].filter((q) => document.querySelector(q));
  nightLine(); // the words first, in the middle of the screen, as the world starts to fade (designer, 2026-12-09)
  window.gsap.to(parts, { autoAlpha: 0, duration: reducedMotion() ? 0.4 : clock.fadeOut, ease: 'sine.inOut', delay: why === 'time' ? 0.6 : 0, onComplete: endDay });
}

// ─── the sign ─────────────────────────────────────────────────────────────────────────────────────────────────────
let tagTl = null;
let hanging = false; // the sign is down, in view
const DROP = () => -(tag.offsetHeight + 40); // far enough up that it's out of view
// Lower the sign with Day or Night. `withDay`: it also says *Day N* for a moment. If it's already hanging, it's lifted
// away first and comes back down with the new word.
function showTag({ withDay = true } = {}) {
  const s = getState();
  const word = SIGN[s.night ? 1 : 0];
  const dayEl = tag.querySelector('.time-tag-day'), timeEl = tag.querySelector('.time-tag-time');
  if (withDay) say(s.night ? `Day ${s.day ?? 1}. Night falls.` : `Day ${s.day ?? 1}.`);
  const gsap = window.gsap;
  gsap.killTweensOf([tag, dayEl]);
  tagTl?.kill();
  const words = () => {
    dayEl.textContent = `Day ${s.day ?? 1}`;
    timeEl.textContent = word;
    gsap.set(dayEl, { autoAlpha: withDay ? 1 : 0 });
  };
  const dayGoes = (tl) => withDay && tl.to(dayEl, { autoAlpha: 0, duration: 0.8, ease: 'sine.inOut' }, '+=2.4');
  if (reducedMotion()) {
    tagTl = gsap.timeline();
    if (hanging) tagTl.to(tag, { autoAlpha: 0, duration: 0.3 });
    tagTl.add(words).set(tag, { y: 0, rotation: 0 }).to(tag, { autoAlpha: 1, duration: 0.3 }).call(landed);
    dayGoes(tagTl);
    hanging = true;
    return;
  }
  tagTl = gsap.timeline();
  // already hanging: the old sign is pulled up out of view first, a short pause, then the new one comes down
  if (hanging) tagTl.to(tag, { y: DROP(), rotation: 1.5, duration: 0.9, ease: 'power2.in' }).to({}, { duration: 0.35 });
  // lowered on its strings, a small swing as it settles
  tagTl.add(words)
    .fromTo(tag, { autoAlpha: 1, y: DROP(), rotation: -2 }, { y: 0, rotation: 0, duration: 1.3, ease: 'back.out(1.3)', immediateRender: false })
    .to(tag, { rotation: 1.1, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 1 }, '<0.6')
    .call(landed);
  dayGoes(tagTl);
  hanging = true;
}
// The sign has come down and stopped swinging: the corner's Skip and the dusk question wait for this
const landed = () => window.dispatchEvent(new CustomEvent('looma:tag-landed'));
function hideTag() {
  tagTl?.kill();
  hanging = false;
  window.gsap.to(tag, { autoAlpha: 0, duration: 0.3 });
}
// the shared gust (js/gust.js): a small swing from the top, then still again
window.addEventListener('looma:gust', (e) => {
  if (!hanging || reducedMotion() || tagTl?.isActive()) return;
  const a = 1 + 2.5 * (e.detail?.strength ?? 0.5);
  window.gsap.timeline()
    .to(tag, { rotation: -a, duration: 0.9, ease: 'sine.out' })
    .to(tag, { rotation: a * 0.4, duration: 1.1, ease: 'sine.inOut' })
    .to(tag, { rotation: 0, duration: 1.2, ease: 'sine.inOut' });
});

// ─── arriving ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The night bed (css/stage.css): the pillow becomes the bed at dusk; asleep, the sleeping picture swaps in
subscribe((s, prev) => {
  if (s.night !== prev.night) document.body.classList.toggle('is-night', !!s.night);
  if (s.asleep !== prev.asleep) document.body.classList.toggle('is-asleep', !!s.asleep);
});

// Arriving in the world: the light of the hour; once the camera has arrived the sign comes down (Day, with *Day 1*)
// and the clock starts.
let toldDay = false;
subscribe((s, prev) => {
  if (s.step === prev.step) return;
  if (!inWorld(s)) { showWash(false); hideTag(); return; }
  paintAt(elapsed, { instant: true });
  showWash(true, true);
  // next tick: main.js hands over this visit's arrival only after this listener has run
  const first = !toldDay;
  toldDay = true;
  setTimeout(() => arrival().then(() => {
    if (!inWorld()) return;
    if (!running) { running = true; window.gsap.ticker.add(tick); }
    setTimeout(() => showTag({ withDay: first }), reducedMotion() ? 0 : 600);
  }), 0);
});

if (location.hash.includes('dev')) {
  window.__day = {
    skipToEnd, sleepNow, SPEED, state: getState,
    get elapsed() { return elapsed; },
    set elapsed(v) { elapsed = v; },
    get running() { return running; },
    get ending() { return ending; },
  };
}
