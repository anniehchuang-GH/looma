// One day, in steps (decision-log §5, 2026-12-09; to-do rows 27 and 53).
// Dawn is the weather question. After it the camera pushes in once to layer 4 and it's morning; each thing done, let
// go or rested moves the day on one step (morning → afternoon → dusk → night). Nothing moves by itself. At night the
// day ends (the night sky of js/endday.js; pulling back to the meadow for it comes later, row 57).
//
//   advanceDay(why)  something was done ('done'), let go ('letgo') or rested ('rest'): the day moves on one step
//
// The light: a soft wash laid over the whole stage (sky and paper, never the words), one colour per step, blended
// with `multiply` so it only ever warms or darkens what's there. Shown only while in the world: the weather question
// keeps its own pre-dawn sky.
// The time sign (2026-12-09, world-guide §4, interaction-guide §9): the designer's wooden sign (sign_time) hangs
// top left while you're in the world and names the time of day in words (*Afternoon*). At each step it's lifted away
// and lowered again with the new time; only in that moment does it also say *Day 1*, which then fades. No clock, no
// standing count. It answers the shared gust with a small swing. The chapter tag that will hang under it comes later.

import { getState, setState, subscribe } from './state.js';
import { reducedMotion } from './motion.js';
import { arrival } from './arrival.js';
import { endDay, nightLine } from './endday.js';
import { setHour } from './particles.js'; // the sun moves with the hour (Sunny, Foggy)

export const TIMES = ['Morning', 'Afternoon', 'Dusk', 'Night'];
// the wash per step: colour and strength (multiply: white changes nothing)
const LIGHT = [
  { color: '#ffe3bf', a: 0.32 }, // morning: low, warm, a little golden
  { color: '#ffffff', a: 0 },    // afternoon: the weather as it is
  { color: '#f2a07a', a: 0.42 }, // dusk: peach going rose, a little darker
  { color: '#2f3a78', a: 0.7 }, // night: deep blue
];
// s: the day moves on right as you mark something done, let it go or rest, so the change reads as caused by that
// (designer, 2026-12-09: at 2.2 s it often landed while the next question was already open, and looked as if choosing
// a task had moved the day on). The last step of the day keeps its longer wait (LAST_AFTER).
const STEP_AFTER = 0.8;
// The last thing of the day (designer, 2026-12-09: the ending cut in too soon): the bird flies off and the creature
// finishes its reaction first, then night falls in the world (the light, the tag), stays a while, and the world fades
// out slowly before the night sky of the ending comes in.
const LAST_AFTER = 5;    // s after the third thing before night falls (the bird and the creature's reaction are done)
const NIGHT_HOLD = 7;    // s of night in the world (its 3 s fade included) before the world starts to fade
const FADE_OUT = 2.5;    // s for the world to fade out into the ending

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

function paint(instant = false) {
  const s = getState();
  const L = LIGHT[Math.min(s.time ?? 0, LIGHT.length - 1)];
  setHour(s.time ?? 0);
  const on = inWorld(s);
  window.gsap.to(wash, {
    backgroundColor: L.color,
    opacity: on ? L.a : 0,
    duration: instant || reducedMotion() ? 0.2 : on ? 3 : 0.6,
    ease: 'sine.inOut',
  });
}

let tagTl = null;
let hanging = false; // the sign is down, in view
const DROP = () => -(tag.offsetHeight + 40); // far enough up that it's out of view
// Lower the sign with the time of day. `withDay`: a new step (or the day's first morning): it also says *Day N* for a
// moment. If it's already hanging, it's lifted away first and comes back down with the new words.
function showTag({ withDay = true } = {}) {
  const s = getState();
  const time = TIMES[s.time ?? 0];
  const dayEl = tag.querySelector('.time-tag-day'), timeEl = tag.querySelector('.time-tag-time');
  if (withDay) say(`Day ${s.day ?? 1} · ${time}`);
  const gsap = window.gsap;
  gsap.killTweensOf([tag, dayEl]);
  tagTl?.kill();
  const words = () => {
    dayEl.textContent = `Day ${s.day ?? 1}`;
    timeEl.textContent = time;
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
  // (immediateRender: false, or the drop's start would snap it up at once and the lift would never show)
  if (hanging) tagTl.to(tag, { y: DROP(), rotation: 1.5, duration: 0.9, ease: 'power2.in' }).to({}, { duration: 0.35 });
  // lowered on its strings, a small swing as it settles
  tagTl.add(words)
    .fromTo(tag, { autoAlpha: 1, y: DROP(), rotation: -2 }, { y: 0, rotation: 0, duration: 1.3, ease: 'back.out(1.3)', immediateRender: false })
    .to(tag, { rotation: 1.1, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 1 }, '<0.6')
    .call(landed);
  dayGoes(tagTl);
  hanging = true;
}
// The sign has come down and stopped swinging: the corner's Skip waits for this (js/corner.js, designer 2026-12-09)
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

let stepTimer = 0;
let ending = false;
let wanted = 0; // steps asked for but not shown yet (two things in quick succession each move the day on, one after the other)
export function advanceDay(why) {
  const s = getState();
  if (ending || (s.time ?? 0) + wanted >= TIMES.length - 1) return;
  wanted++;
  if (!stepTimer) schedule(why);
}
function schedule(why) {
  const last = (getState().time ?? 0) + 1 >= TIMES.length - 1;
  if (last) ending = true; // nothing else moves the day on meanwhile
  // the third thing is done: from now on nothing can be tapped (js/steps/home.js), while its reaction plays and night
  // falls (designer, 2026-12-09)
  if (last) window.dispatchEvent(new CustomEvent('looma:day-done'));
  stepTimer = setTimeout(() => {
    stepTimer = 0;
    wanted = Math.max(0, wanted - 1);
    if (!stepNow(why) && wanted) schedule(why);
  }, (reducedMotion() ? 0.6 : last ? LAST_AFTER : STEP_AFTER) * 1000);
}
// The day moves on one step now. True when that step was night (the day then closes after NIGHT_HOLD).
function stepNow(why) {
  const now = getState();
  const time = Math.min((now.time ?? 0) + 1, TIMES.length - 1);
  setState({ time, steps: [...(now.steps ?? []), why] });
  paint();
  showTag();
  if (time < TIMES.length - 1) return false;
  ending = true;
  setTimeout(closeDay, (reducedMotion() ? 2 : NIGHT_HOLD) * 1000);
  return true;
}

// The corner's "Skip to afternoon / dusk / night" (js/corner.js, designer 2026-12-09): one step now. A step already
// waiting (something just done) is the one that happens, at once, so a skip never adds a second step on top of it.
export function skipDay() {
  if (!inWorld() || (getState().time ?? 0) >= TIMES.length - 1) return;
  if (stepTimer) { clearTimeout(stepTimer); stepTimer = 0; wanted = Math.max(0, wanted - 1); }
  else if (ending) return; // night is already falling
  if (!stepNow('skip') && wanted) schedule('done');
}

// The corner's "Jump to night" (js/corner.js; interaction-guide §7, designer 2026-12-10): after the first door, a recruiter
// can go straight to the ending. Night falls now, the same as the last step of a day would (taps stop, the light and
// the sign turn to night, it holds a while, then the world fades into the ending).
export function jumpToNight() {
  const s = getState();
  if (!inWorld() || ending || (s.time ?? 0) >= TIMES.length - 1) return;
  if (stepTimer) { clearTimeout(stepTimer); stepTimer = 0; }
  wanted = 0;
  ending = true;
  window.dispatchEvent(new CustomEvent('looma:day-done')); // nothing answers any more (js/steps/home.js)
  setState({ time: TIMES.length - 1, steps: [...(s.steps ?? []), 'jump'] });
  paint();
  showTag();
  setTimeout(closeDay, (reducedMotion() ? 2 : NIGHT_HOLD) * 1000);
}

// The world fades out slowly, then the ending (js/endday.js) takes over.
function closeDay() {
  if (getState().step !== 'home') { ending = false; return; }
  const parts = ['#stage', '#ui', '#fx-front', '.hotspots', '.sparkle-layer', '.promises', '.corner-btn', '.time-tag'].filter((q) => document.querySelector(q));
  nightLine(); // the words first, in the middle of the screen, as the world starts to fade (designer, 2026-12-09)
  window.gsap.to(parts, { autoAlpha: 0, duration: reducedMotion() ? 0.4 : FADE_OUT, ease: 'sine.inOut', onComplete: endDay });
}

// Arriving in the world: the light of the hour, and on the day's first arrival the tag says it's morning.
let toldMorning = false;
subscribe((s, prev) => {
  if (s.step === prev.step) return;
  if (!inWorld(s)) {
    // leaving with a step still waiting (Return right after doing something): it happens now, quietly
    if (stepTimer) {
      clearTimeout(stepTimer);
      stepTimer = 0;
      setState({ time: Math.min((getState().time ?? 0) + wanted, TIMES.length - 1) });
      wanted = 0;
    }
    ending = false;
    paint(); hideTag(); return; }
  paint(true);
  // back in the world after night fell: the day closes as it would have
  if ((s.time ?? 0) >= TIMES.length - 1 && !ending) {
    ending = true;
    setTimeout(() => arrival().then(() => setTimeout(closeDay, (reducedMotion() ? 2 : NIGHT_HOLD) * 1000)), 0);
  }
  // next tick: main.js hands over this visit's arrival only after this listener has run. The day's first arrival:
  // the sign says it's morning (with the day); coming back to the world later, it just hangs there again.
  const first = !toldMorning;
  toldMorning = true;
  setTimeout(() => arrival().then(() => {
    if (inWorld()) setTimeout(() => showTag({ withDay: first }), reducedMotion() ? 0 : 600);
  }), 0);
});

if (location.hash.includes('dev')) window.__day = { advanceDay, skipDay, jumpToNight, TIMES };
