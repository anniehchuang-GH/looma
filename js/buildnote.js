// The exploration-build note (designer, 2026-12-08): one plain line that says what this version is.
// It comes in right after the logo and the tagline, stays where it appeared once the logo fades,
// and is on the weather screen whenever you're there (hidden inside a world and at night).
// It's a note about the prototype, not part of the story, so it's control text: small, sans-serif.

import { reducedMotion } from './motion.js';

const TEXT = 'This build shows one complete day.\nNext: days that build on each other.'; // (designer, 2026-12-09; one line each)
let el = null;

function make() {
  el = document.createElement('p');
  el.className = 'build-note';
  el.textContent = TEXT;
  document.body.appendChild(el);
}

// Sit just under the intro's tagline (kept as a share of the screen height, so it holds on resize).
export function placeBuildNote(anchor) {
  if (!el) make();
  const r = anchor.getBoundingClientRect();
  if (!r.height) return;
  el.style.top = `${(((r.bottom + 14) / innerHeight) * 100).toFixed(1)}%`;
}

// (designer, 2026-12-10) switched off: it doesn't feel necessary now. Set to true to bring it back.
const SHOWN = false;
export function showBuildNote(on, { delay = 0, quick = false } = {}) {
  if (!SHOWN) on = false;
  if (!el) make();
  const gsap = window.gsap;
  const duration = reducedMotion() || quick ? 0.3 : on ? 0.8 : 0.4;
  gsap.to(el, { autoAlpha: on ? 1 : 0, duration, delay: on ? delay : 0, ease: 'sine.inOut', overwrite: true });
}
