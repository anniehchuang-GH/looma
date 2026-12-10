// The corner Skip (designer, 2026-12-09): one control in one place, top right (the time sign hangs top left). It replaces Return (gone) and End the
// day (gone). While the words are open, the ✕ takes its place (CSS: body.story-open hides it; js/choice.js puts the ✕
// in the same spot). What it skips depends on where you are:
//   - the logo: "Skip" goes straight to the weather (js/intro.js)
//   - the camera's push in: "Skip" fast-forwards it (js/main.js)
//   - the world: "Skip to next" moves the day on one step (was "Skip to afternoon / dusk / night"); at night it's gone (below)
//   - the world, once a door's path is walked (state.doorWalked): "Skip to last" under it goes straight to the ending,
//     the recruiter's quick route (interaction-guide §7, designer 2026-12-10). Not when the next step is night anyway.
// Styles in css/objects.css (.corner-btn, .corner-skip). On the body, not in #ui: #ui's layer sits under the front
// clouds and the dimming. Last in the page, so Tab reaches the scene's objects first.

import { getState, subscribe } from './state.js';
import { TIMES, skipDay, jumpToNight } from './day.js';
import { reducedMotion } from './motion.js';

// The world's Skip: made hidden; showDaySkip() brings it in once the camera has arrived.
export function makeDaySkip() {
  document.querySelector('.corner-dayskip')?.remove();
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'corner-btn corner-skip corner-dayskip';
  b.hidden = true;
  b.addEventListener('click', () => skipDay());
  document.body.appendChild(b);
  // Skip to last (to night): its own button just under Skip, shown with it
  document.querySelector('.corner-jump')?.remove();
  const j = document.createElement('button');
  j.type = 'button';
  j.className = 'corner-btn corner-skip corner-jump';
  j.innerHTML = 'Skip to last <span aria-hidden="true">›</span>';   // (designer, 2026-12-10; was "Jump to night")
  j.setAttribute('aria-label', 'Skip to last: night, the end of the day');
  j.hidden = true;
  j.addEventListener('click', () => { j.hidden = true; b.hidden = true; jumpToNight(); });
  document.body.appendChild(j);
  b.jump = j;
  const syncJump = () => {
    const t = getState().time ?? 0;
    const want = !b.hidden && !!getState().doorWalked && t + 1 < TIMES.length - 1; // the next step isn't night already
    if (want === !j.hidden) return;
    j.hidden = !want;
    if (want) window.gsap.fromTo(j, { opacity: 0 }, { opacity: 0.85, duration: reducedMotion() ? 0.2 : 0.8 });
  };
  b.syncJump = syncJump;
  const label = () => {
    const t = getState().time ?? 0;
    const next = TIMES[t + 1];
    b.dataset.night = next ? '' : 'yes'; // night: nothing left to skip to
    if (!next) return;
    // plain words, not a game's (designer, 2026-12-10): "Skip to next" / "Skip to last"; the sign names the time
    b.setAttribute('aria-label', `Skip to next: ${next.toLowerCase()}`);
    b.innerHTML = 'Skip to next <span aria-hidden="true">›</span>';
  };
  label();
  // Each step of the day: it steps aside while the time sign is lifted and lowered again, and comes back only once
  // the sign has settled (designer, 2026-12-09: the same reason as on arrival, it was easy to tap by mistake).
  const unsub = subscribe((s, prev) => {
    if (s.doorWalked !== prev.doorWalked) syncJump();
    if (s.time === prev.time) return;
    label();
    if (b.hidden) return; // not shown yet (still arriving): showDaySkip waits for the sign anyway
    b.hidden = true;
    syncJump();
    waitForSign(b, reducedMotion());
  });
  const remove = b.remove.bind(b);
  b.remove = () => { unsub(); j.remove(); remove(); };
  return b;
}

// Fade it in once the time sign has come down and settled, and a little after (designer, 2026-12-09: right on
// arrival it was easy to tap by mistake). If the sign never lands (it was already hanging), it still comes, later.
const AFTER_TAG = 1;     // s after the sign has settled (designer, 2026-12-09: 2 felt long)
const FALLBACK = 9;      // s at the most
export const showDaySkip = (b, reduced) => waitForSign(b, reduced);
function waitForSign(b, reduced) {
  let shown = false;
  const show = () => {
    if (shown || !b.isConnected) return;
    shown = true;
    window.removeEventListener('looma:tag-landed', onLanded);
    clearTimeout(fallback);
    b.hidden = false;
    window.gsap.fromTo(b, { opacity: 0 }, { opacity: 0.85, duration: reduced ? 0.2 : 0.8 });
    b.syncJump?.();
  };
  const onLanded = () => setTimeout(show, (reduced ? 0.5 : AFTER_TAG) * 1000);
  window.addEventListener('looma:tag-landed', onLanded, { once: true });
  const fallback = setTimeout(show, FALLBACK * 1000);
}
