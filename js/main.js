// Boot: wire state → UI step + world.

import { getState, setState, subscribe, readHash } from './state.js';
import { showWeather, showScene, hideScene } from './stage.js';
import { startDev } from './dev.js';
import { weathers } from '../config/weathers.js';
import { enter, leave } from './motion.js';
import { feelingStep, mindStep, notyetStep } from './steps/checkin.js';
import { setArrival } from './arrival.js';
import * as placeholder from './steps/placeholder.js';
import { homeStep } from './steps/home.js';
import { playIntro } from './intro.js';
import { showEndDay } from './endday.js';
import { showBuildNote } from './buildnote.js';
import './day.js'; // one day in steps: the light of each hour, the time tag, night after the third thing (2026-12-09)
import './creature.js'; // the creature's poses (listens to the state and the small talk)
import './promises.js'; // the hanging task props: their own layer, shown on the main scene in every weather
import './gust.js'; // the shared gust: leaves across the sky, and the grass, clouds, props and canopy answer it
import './fireflies.js'; // Foggy: one or two fireflies drift low at the sides, glowing on and off

// Each step is one object with a render(card) function.
// home = the main scene with tappable objects (replaces the old offer / golive / closure cards).
const steps = {
  feeling: feelingStep,
  mind: mindStep,
  notyet: notyetStep,
  home: homeStep,
  offer: placeholder,
  golive: placeholder,
  closure: placeholder,
  trace: placeholder,
  after: placeholder,
};

const ui = document.getElementById('ui');
let card = null;

async function showStep(step) {
  if (card) {
    const old = card;
    await leave(old);
    old.remove();
  }
  card = document.createElement('section');
  card.className = 'card';
  card.dataset.step = step;
  ui.appendChild(card);
  (steps[step] ?? placeholder).render(card);
  enter(card);
  // Move focus to the new heading so keyboard and screen reader users follow along.
  card.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
}

// During check-in the weather has the whole screen: no scene yet.
// Once the questions are done (weather, then "What's on your mind?"; small talk now opens from the campfire), the paper world appears at the first layer (the planet) and the
// camera steps in, one layer at a time, to that weather's scene and stays there
// (see `scene` in config/weathers.js: Sunny → meadow, Cloudy → big tree, Rainy / Stormy / Foggy → outside).
// "notyet" is not here on purpose: Cloudy / Stormy / Foggy also step in to their scene for testing,
// with the "still being built" card on top.
let pushedToday = false; // the dawn push has happened (a reload is a new day)
const CHECKIN = new Set(['feeling', 'mind']); // mind is off for now (2026-12-05 late), kept for later
function syncScene(s) {
  const w = weathers.find((x) => x.id === s.weather);
  if (CHECKIN.has(s.step) || !w) {
    hideScene();
    window.gsap.globalTimeline.timeScale(1);
    skipBtn?.remove();
    skipBtn = null;
  }
  // the objects wait for this (js/arrival.js), plus a beat: they shouldn't appear on the same frame
  // the camera stops (one change at a time for the graphics card)
  else {
    // the camera pushes in from the planet once a day, at dawn; after that the world is just there again (2026-12-09)
    const direct = pushedToday;
    pushedToday = true;
    const travel = showScene(w.scene, { direct });
    if (!direct) showSkip(travel);
    setArrival(travel.then(() => new Promise((r) => setTimeout(r, 500))));
  }
}

// "Skip" in the top-right corner while the camera travels in (designer, 2026-12-06): fast-forwards the
// push to today's scene. Everything in the push runs on GSAP, so speeding up GSAP's clock plays the same
// path in a blink (a quick whoosh, no jump cut), and every piece still lands where it should.
const SKIP_SPEED = 25;
let skipBtn = null;
function showSkip(travel) {
  skipBtn?.remove();
  const gsap = window.gsap;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'corner-btn corner-skip';
  b.setAttribute('aria-label', 'Skip the animation');
  b.innerHTML = 'Skip <span aria-hidden="true">›</span>';
  b.addEventListener('click', () => {
    gsap.globalTimeline.timeScale(SKIP_SPEED);
    b.disabled = true;
    gsap.to(b, { opacity: 0, duration: 0.15 });
  });
  document.body.appendChild(b);
  skipBtn = b;
  gsap.fromTo(b, { opacity: 0 }, { opacity: 1, duration: 0.2 }); // at once (feedback 2026-12-07; was a 0.4 s wait + 0.6 s fade)
  const done = () => {
    gsap.globalTimeline.timeScale(1);
    if (skipBtn !== b) return;
    skipBtn = null;
    gsap.to(b, { opacity: 0, duration: 0.3, onComplete: () => b.remove() });
  };
  Promise.resolve(travel).then(done, done);
}

// "End the day" (js/endday.js, 2026-12-07): on the weather screen, once someone has been into a world.
let visited = false;
subscribe((s, prev) => {
  if (s.step === 'home' || s.step === 'notyet') visited = true;
  if (s.step !== prev.step) showEndDay(visited && s.step === 'feeling');
  // the exploration-build note: only on the weather screen (js/buildnote.js, 2026-12-08)
  if (s.step !== prev.step) showBuildNote(s.step === 'feeling');
});

subscribe((s, prev) => {
  if (s.weather !== prev.weather) showWeather(s.weather);
  if (s.step !== prev.step) showStep(s.step);
  if (s.step !== prev.step || s.weather !== prev.weather) syncScene(s);
});

// Start (optionally jumping ahead with #step=…&weather=…)
const jump = readHash();
setState(jump);
showWeather(getState().weather);
syncScene(getState());
startDev();
// Opening logo on every visit, then the weather (2026-12-06). Jumping ahead with #step=… skips it,
// and so does #nointro. First visit → define the big event goes here once that step exists.
const noIntro = jump.step || new URLSearchParams(location.hash.slice(1)).has('nointro');
if (noIntro) { showStep(getState().step); showBuildNote(getState().step === 'feeling'); }
else playIntro(({ quick } = {}) => {
  // first screen comes up slowly under the logo, instead of the usual quick rise (skipped: quickly)
  showStep(getState().step);
  const c = ui.lastElementChild;
  window.gsap.killTweensOf(c);
  window.gsap.fromTo(c, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: quick ? 0.4 : 1.6, ease: 'sine.inOut' });
});
