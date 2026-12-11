// The corner Skip (designer, 2026-12-09): one control in one place, top right (the time sign hangs top left). It replaces
// Return and End the day (both gone). While words are open it hides (CSS: body.story-open), and comes back when they
// close. What it skips depends on where you are:
//   - the logo: "Skip" goes straight to the weather (js/intro.js)
//   - the camera's push in: "Skip" fast-forwards it (js/main.js)
//   - the world: only "Skip to end" (interaction-guide §7, designer 2026-12-10; was "Skip to next" and "Skip to last"):
//     the day moves on its own, so one control is enough for someone short of time. It goes straight to night and the
//     ending (js/day.js skipToEnd). It appears once a door's path has been walked (state.doorWalked), so a recruiter
//     sees the opening, one deep conversation and the ending; it's gone at night.
// Styles in css/objects.css (.corner-btn, .corner-skip, .corner-end). On the body, not in #ui: #ui's layer sits under
// the front clouds and the dimming. Last in the page, so Tab reaches the scene's objects first.

import { getState, subscribe } from './state.js';
import { skipToEnd } from './day.js';
import { reducedMotion } from './motion.js';

// The world's Skip: made hidden; showDaySkip() lets it in once the camera has arrived and the sign has settled.
export function makeDaySkip() {
  document.querySelector('.corner-dayskip')?.remove();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'corner-btn corner-skip corner-dayskip corner-end';
  b.innerHTML = 'Skip to end <span aria-hidden="true">›</span>';
  b.setAttribute('aria-label', 'Skip to end: night, and the end of the day');
  b.hidden = true;
  b.ready = false; // the sign has come down and settled after arriving (showDaySkip)
  b.addEventListener('click', () => { b.hidden = true; skipToEnd(); });
  document.body.appendChild(b);
  // shown only once a door's path is walked, and never at night
  b.sync = () => {
    const s = getState();
    const want = b.ready && !!s.doorWalked && !s.night;
    if (want === !b.hidden) return;
    b.hidden = !want;
    if (want) window.gsap.fromTo(b, { opacity: 0 }, { opacity: 0.85, duration: reducedMotion() ? 0.2 : 0.8 });
  };
  const unsub = subscribe((s, prev) => {
    if (s.doorWalked !== prev.doorWalked || s.night !== prev.night) b.sync();
  });
  const remove = b.remove.bind(b);
  b.remove = () => { unsub(); remove(); };
  return b;
}

// Let it in once the time sign has come down and settled, and a little after (designer, 2026-12-09: right on arrival
// it was easy to tap by mistake). If the sign never lands (it was already hanging), it still comes, later.
const AFTER_TAG = 1;     // s after the sign has settled (designer, 2026-12-09: 2 felt long)
const FALLBACK = 9;      // s at the most
export function showDaySkip(b, reduced) {
  let done = false;
  const ready = () => {
    if (done || !b.isConnected) return;
    done = true;
    window.removeEventListener('looma:tag-landed', onLanded);
    clearTimeout(fallback);
    b.ready = true;
    b.sync();
  };
  const onLanded = () => setTimeout(ready, (reduced ? 0.5 : AFTER_TAG) * 1000);
  window.addEventListener('looma:tag-landed', onLanded, { once: true });
  const fallback = setTimeout(ready, FALLBACK * 1000);
}
