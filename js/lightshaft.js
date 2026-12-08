// The light after something is done (props-guide §4; decision log "完成的環境回饋", 2026-12-08).
//
// When the paper bird has carried a finished task up into the clouds, a crack opens in them and a beam of light falls
// where the creature is (layer 4: in front of the hollow; Cloudy, layer 3: by the big tree). The rain keeps falling:
// only your corner is lit. It stays a few seconds, then fades: a moment, never brighter with more tasks (principle 2).
// The sky never clears because you did something (the weather is the user's choice). Sunny has no clouds to part:
// no beam there, the bird flies straight into the sun (js/promises.js).
// It never takes a tap: everything stays tappable while it's lit.
//
//   lightAt(rect, { onFaded }) a beam from the top of the screen down onto rect (screen px); onFaded() once it's gone
//   lightOnCreature({ onFaded }) the same, onto the creature now showing (or the middle of the screen if it isn't)
//   clearLight()               gone at once (leaving the scene)
//
// Drawn with DOM and gradients only (no canvas, no filter): over the day's dimming (so it reads on the darkest days),
// under the sparkles, the props and the words. "Lighten" blending, so it only ever brightens what's under it.
// Reduce motion: it fades in and out the same way (no movement to take away).

import { reducedMotion } from './motion.js';

const IN = 1.4, HOLD = 5.2, OUT = 1.8; // s: fade in, stay (props-guide: 5–6 s in all), fade out
const BEAMS = [1, 0.78, 0.56, 0.34];     // widths of the nested slices (share of the widest)

let el = null;
let tl = null;

function ensure() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'lightshaft';
  el.setAttribute('aria-hidden', 'true');
  // the beam is a few nested slices, widest and faintest outside: soft edges without a blur filter (cheap on phones)
  el.innerHTML = `<div class="lightshaft-crack"></div>${BEAMS.map(() => '<div class="lightshaft-beam"></div>').join('')}<div class="lightshaft-pool"></div>`;
  document.getElementById('dim').after(el); // over the dimming (z 8), under the sparkles (z 9)
}

export function clearLight() {
  tl?.kill();
  tl = null;
  if (el) el.style.opacity = 0;
}

export function lightAt(rect, { onFaded } = {}) {
  ensure();
  clearLight();
  const W = innerWidth, H = innerHeight;
  const cx = rect.left + rect.width / 2;
  const foot = Math.min(H * 0.92, rect.bottom);
  const wBottom = Math.max(120, rect.width * 1.9), wTop = wBottom * 0.38;
  // a slight slant, as if the crack is a little to one side above
  const topX = cx + Math.min(60, W * 0.06);
  const beams = [...el.querySelectorAll('.lightshaft-beam')];
  beams.forEach((beam, i) => {
    const f = BEAMS[i], bt = wTop * f, bb = wBottom * f;
    Object.assign(beam.style, {
      left: '0px', top: '0px', width: `${W}px`, height: `${foot}px`,
      clipPath: `polygon(${topX - bt / 2}px 0, ${topX + bt / 2}px 0, ${cx + bb / 2}px ${foot}px, ${cx - bb / 2}px ${foot}px)`,
    });
  });
  const crack = el.querySelector('.lightshaft-crack');
  Object.assign(crack.style, { left: `${topX - wTop * 1.6}px`, top: `${-wTop * 0.55}px`, width: `${wTop * 3.2}px`, height: `${wTop * 1.1}px` });
  const pool = el.querySelector('.lightshaft-pool');
  const pw = wBottom * 1.5, ph = Math.max(36, wBottom * 0.32);
  Object.assign(pool.style, { left: `${cx - pw / 2}px`, top: `${foot - ph * 0.62}px`, width: `${pw}px`, height: `${ph}px` });
  const gsap = window.gsap;
  tl = gsap.timeline({ onComplete: () => { tl = null; onFaded?.(); } });
  tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: IN, ease: 'sine.out' })
    .to(el, { opacity: 1, duration: HOLD })
    .to(el, { opacity: 0, duration: OUT, ease: 'sine.in' });
  // the beam opens downward from the crack as it comes in (not with reduced motion: only the fade)
  if (!reducedMotion()) {
    tl.fromTo(beams, { '--reach': '0%' }, { '--reach': '100%', duration: IN * 0.9, ease: 'power1.out' }, 0);
  } else beams.forEach((b) => b.style.setProperty('--reach', '100%'));
  return tl;
}

export function lightOnCreature(opts = {}) {
  const me = [...document.querySelectorAll('#stage .paper[data-creature]')]
    .map((p) => ({ p, r: p.getBoundingClientRect(), cs: getComputedStyle(p) }))
    .find(({ r, cs }) => r.width > 4 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.3
      && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
  const r = me?.r ?? new DOMRect(innerWidth / 2 - 50, innerHeight * 0.45, 100, innerHeight * 0.18);
  return lightAt(r, opts);
}
