// Boot: wire state → UI step + world.

import { getState, setState, subscribe, readHash } from './state.js';
import { showWeather, showScene, hideScene, startBandPainting } from './stage.js';
import { startDev } from './dev.js';
import { weathers } from '../config/weathers.js';
import { enter, leave } from './motion.js';
import { feelingStep } from './steps/checkin.js';
import { setArrival } from './arrival.js';
import { homeStep } from './steps/home.js';
import { playIntro, fadeLogo } from './intro.js';
import { showBuildNote } from './buildnote.js';
import { startTouchLight } from './tapsplash.js';
startTouchLight(); // every touch on the world gets a small light (interaction-guide §1)
import './day.js'; // one day in steps: the light of each hour, the time tag, night after the third thing (2026-12-09)
import './creature.js'; // the creature's poses (listens to the state and the small talk)
import './promises.js'; // the hanging task props: their own layer, shown on the main scene in every weather
import './gust.js'; // the shared gust: leaves across the sky, and the grass, clouds, props and canopy answer it
import './fireflies.js'; // Foggy: one or two fireflies drift low at the sides, glowing on and off

// Each step is one object with a render(card) function.
// home = the main scene with tappable objects (replaces the old offer / golive / closure cards).
const steps = {
  feeling: feelingStep,
  home: homeStep,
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
  (steps[step] ?? feelingStep).render(card);
  enter(card);
  // Move focus to the new heading so keyboard and screen reader users follow along.
  card.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
}

// During check-in the weather has the whole screen: no scene yet.
// Once the weather is chosen, the paper world appears at the first layer (the planet) and the camera
// pushes in to the hollow (layer 4), where the whole day happens (decision-log §3, "One day, one place").
let pushedToday = false; // the dawn push has happened (a reload is a new day)
const CHECKIN = new Set(['feeling']);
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
    fadeLogo(); // the logo stays over the weather choice and fades as the world comes in (js/intro.js)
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

// (2026-12-09) no "End the day" on the weather screen any more: the day ends at night, or with the corner's
// "Skip to night" (js/corner.js).
subscribe((s, prev) => {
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
// #creaturetool: drag the creature and size it per pose, then copy the numbers (dev only, js/creaturetool.js)
if (new URLSearchParams(location.hash.slice(1)).has('creaturetool')) import('./creaturetool.js').then((m) => m.startCreatureTool());
// Opening logo on every visit, then the weather (2026-12-06). Jumping ahead with #step=… skips it,
// and so does #nointro. First visit → define the big event goes here once that step exists.
const noIntro = jump.step || new URLSearchParams(location.hash.slice(1)).has('nointro');
// The weather bands are painted after the logo, not during its writing (js/stage.js startBandPainting).
if (noIntro) { showStep(getState().step); showBuildNote(getState().step === 'feeling'); startBandPainting(); }
else playIntro(({ quick } = {}) => {
  // first screen comes up slowly under the logo, instead of the usual quick rise (skipped: quickly)
  showStep(getState().step);
  const c = ui.lastElementChild;
  window.gsap.killTweensOf(c);
  window.gsap.fromTo(c, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: quick ? 0.4 : 1.6, ease: 'sine.inOut' });
}).then(startBandPainting, startBandPainting);
