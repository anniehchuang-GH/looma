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
// The time tag: PLACEHOLDER until the chapter sign's art arrives (row 56): plain words, top right, that come down
// for a moment at each step (*Day 1 · Afternoon*) and go again. No clock, no standing count (world-guide §4).

import { getState, setState, subscribe } from './state.js';
import { reducedMotion } from './motion.js';
import { arrival } from './arrival.js';
import { endDay } from './endday.js';
import { setHour } from './particles.js'; // the sun moves with the hour (Sunny, Foggy)

export const TIMES = ['Morning', 'Afternoon', 'Dusk', 'Night'];
// the wash per step: colour and strength (multiply: white changes nothing)
const LIGHT = [
  { color: '#ffe3bf', a: 0.32 }, // morning: low, warm, a little golden
  { color: '#ffffff', a: 0 },    // afternoon: the weather as it is
  { color: '#f2a07a', a: 0.42 }, // dusk: peach going rose, a little darker
  { color: '#2f3a78', a: 0.7 }, // night: deep blue
];
const STEP_AFTER = 2.2;  // s: the day moves on once the reaction to what you did has played (the bird, the curl-up)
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
tag.innerHTML = '<span class="time-tag-string"></span><span class="time-tag-card"></span>';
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
function showTag() {
  const s = getState();
  const text = `Day ${s.day ?? 1} · ${TIMES[s.time ?? 0]}`;
  tag.querySelector('.time-tag-card').textContent = text;
  say(text);
  const gsap = window.gsap;
  gsap.killTweensOf(tag);
  tagTl?.kill();
  if (reducedMotion()) {
    tagTl = gsap.timeline().fromTo(tag, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.3 }).to(tag, { autoAlpha: 0, duration: 0.4 }, '+=2.6');
    return;
  }
  // lowered on its string, a small swing, a pause, then lifted away
  tagTl = gsap.timeline()
    .fromTo(tag, { autoAlpha: 1, y: -220, rotation: -2 }, { y: 0, rotation: 0, duration: 1.3, ease: 'back.out(1.4)' })
    .to(tag, { rotation: 1.2, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 1 }, '<0.6')
    .to(tag, { y: -220, duration: 1.1, ease: 'power2.in' }, '+=1.4')
    .set(tag, { autoAlpha: 0 });
}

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
  stepTimer = setTimeout(() => {
    stepTimer = 0;
    wanted = Math.max(0, wanted - 1);
    const now = getState();
    const time = Math.min((now.time ?? 0) + 1, TIMES.length - 1);
    setState({ time, steps: [...(now.steps ?? []), why] });
    paint();
    showTag();
    if (time === TIMES.length - 1) setTimeout(closeDay, (reducedMotion() ? 2 : NIGHT_HOLD) * 1000);
    else if (wanted) schedule(why);
  }, (reducedMotion() ? 0.6 : last ? LAST_AFTER : STEP_AFTER) * 1000);
}

// The world fades out slowly, then the ending (js/endday.js) takes over.
function closeDay() {
  if (getState().step !== 'home') { ending = false; return; }
  const parts = ['#stage', '#ui', '#fx-front', '.hotspots', '.sparkle-layer', '.promises', '.corner-btn', '.time-tag'].filter((q) => document.querySelector(q));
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
    paint(); tagTl?.kill(); window.gsap.to(tag, { autoAlpha: 0, duration: 0.3 }); return; }
  paint(true);
  // back in the world after night fell: the day closes as it would have
  if ((s.time ?? 0) >= TIMES.length - 1 && !ending) {
    ending = true;
    setTimeout(() => arrival().then(() => setTimeout(closeDay, (reducedMotion() ? 2 : NIGHT_HOLD) * 1000)), 0);
  }
  if (!toldMorning) {
    toldMorning = true;
    // next tick: main.js hands over this visit's arrival only after this listener has run
    setTimeout(() => arrival().then(() => { if (inWorld()) setTimeout(showTag, reducedMotion() ? 0 : 600); }), 0);
  }
});

if (location.hash.includes('dev')) window.__day = { advanceDay, TIMES };
