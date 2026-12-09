// End the day (designer, 2026-12-07): a quick, quiet ending for the prototype.
// The day reaches night (js/day.js; the corner's "Skip to night" gets there too). The "End the day" button on the
// weather screen is gone (designer, 2026-12-09). Then: the sky turns into a clear night, paper stars and a moon drop in on
// their strings at random (one effect, the same every day: it doesn't count what was done, principle 1),
// Order (designer, 2026-12-09): the line comes first, in the middle of the screen, as the world starts to fade
// (nightLine, called by js/day.js); then the night sky and the hanging stars (endDay); once the last star has dropped,
// a quiet "Start a new day", sent like a weather name: swipe it up (or tap, or Enter) and it floats up and fades, and
// the page starts over, logo and all. Pictures: assets/objects/hanging/ (strings drawn in, so they sway from the top).
// Reduce motion: no drop or sway, everything fades in.

import { reducedMotion } from './motion.js';

// The day folds away, like the paper world it is; tomorrow is a new weather to choose (designer, 2026-12-09; was
// 'Sweet dreams. Thanks for today.'). No verdict on the day. Two lines (css/endday.css .night-line keeps the \n).
const LINE = 'The day folds away.\nTomorrow brings its own weather.';
const HANG = 'assets/objects/hanging/';
// [picture, width ÷ height]
const MOONS = [['moon_crescent', 103 / 502], ['moon_half', 82 / 506], ['moon_full', 149 / 505]];
const STARS = [
  ['star4_cream', 115 / 520], ['star4_cream_small', 77 / 367], ['star4_gold', 115 / 420], ['star_gold_big', 135 / 402],
  ['star_lilac_big', 145 / 558], ['star_lilac_small', 77 / 398], ['star_peach', 104 / 474], ['star_peach_small', 67 / 293],
];

let night = null;

// The tiny stars behind the hanging ones (2026-12-08): scattered at random, thicker near the top and thinning out
// toward the words; each twinkles gently on its own beat (no twinkle with "Reduce motion": css/endday.css).
function scatterStars(box) {
  const W = innerWidth, H = innerHeight;
  const n = Math.round(Math.min(110, Math.max(45, (W * H) / 16000)));
  const r = (a, b) => a + Math.random() * (b - a);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const star = document.createElement('span');
    const roll = Math.random();
    let size, kind = '';
    if (roll < 0.06) { size = r(9, 14); kind = 'glint'; }          // a few four-pointed glints
    else if (roll < 0.22) { size = r(2.2, 3.2); kind = 'glow'; }   // brighter stars with a soft glow
    else size = r(1, 2);                                          // the rest: fine dust
    star.className = `night-star ${kind}`;
    // more up high, none behind the words; phones spread them further down, so the middle isn't empty (designer, 2026-12-08)
    const y = Math.pow(Math.random(), W < 720 ? 1.15 : 1.6) * 0.68;
    const hi = kind ? r(0.75, 1) : r(0.45, 0.85);
    star.style.left = `${(Math.random() * 100).toFixed(2)}%`;
    star.style.top = `${(y * 100).toFixed(2)}%`;
    const vars = { '--s': `${size.toFixed(1)}px`, '--hi': hi.toFixed(2), '--lo': (hi * r(0.25, 0.5)).toFixed(2),
      '--t': `${r(2.4, 5.5).toFixed(2)}s`, '--d': `${(-Math.random() * 6).toFixed(2)}s` };
    for (const k in vars) star.style.setProperty(k, vars[k]);
    frag.appendChild(star);
  }
  box.appendChild(frag);
}

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// The night's frame: built once, the sky still clear, only the words show at first.
function ensureNight() {
  if (night) return night;
  night = document.createElement('section');
  night.className = 'night';
  night.setAttribute('aria-label', 'The end of the day');
  night.innerHTML = `
    <div class="night-sky" aria-hidden="true">
      <div class="night-band"></div>
      <div class="night-stars"></div>
      <div class="night-cloud c1"></div><div class="night-cloud c2"></div><div class="night-cloud c3"></div>
      <div class="night-grain"></div>
    </div>
    <div class="night-hang" aria-hidden="true"></div>
    <div class="night-words"><p class="night-line" tabindex="-1">${LINE}</p></div>
    <div class="night-actions"><button type="button" class="night-new" aria-label="Start a new day">Start a new day</button></div>`;
  document.body.appendChild(night);
  window.gsap.set(night.querySelector('.night-sky'), { opacity: 0 });
  wireNew(night.querySelector('.night-new'));
  return night;
}

// The line, in the middle of the screen, as the world starts to fade (js/day.js closeDay).
let lineShown = false;
export function nightLine() {
  ensureNight();
  if (lineShown) return;
  lineShown = true;
  const calm = reducedMotion();
  window.gsap.fromTo(night.querySelector('.night-line'), { autoAlpha: 0, y: 8 }, {
    autoAlpha: 1, y: 0, duration: calm ? 0.3 : 1.6, ease: 'power1.out',
    onComplete: () => night?.querySelector('.night-line').focus({ preventScroll: true }),
  });
}

// "Start a new day", sent like a weather name (js/steps/checkin.js): the word follows the finger up 1:1; past SWIPE it
// floats away; less than that, it settles back. A tap, a click or Enter sends it too. Then the night fades and the
// page starts over.
const SWIPE = 48; // px up to send (same as the weather names and the answers)
function wireNew(btn) {
  let startY = null, dragged = false, sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    const gsap = window.gsap, calm = reducedMotion();
    gsap.to(btn, { y: calm ? 0 : -70, autoAlpha: 0, duration: calm ? 0.2 : 0.7, ease: 'power2.out' });
    // the stars, the moon and the words fade; the night sky stays, so nothing of the old world shows through before
    // the page starts over (its first screen is a pre-dawn sky too)
    gsap.to(night.querySelector('.night-words'), { autoAlpha: 0, duration: calm ? 0.2 : 0.5 }); // the line steps back at once: the word rises past it
    gsap.to(night.querySelectorAll('.night-hang, .night-stars'), { autoAlpha: 0, duration: calm ? 0.2 : 1, delay: calm ? 0.1 : 0.4,
      onComplete: () => { location.hash = ''; location.reload(); } });
  };
  btn.addEventListener('pointerdown', (e) => { if (!sent) { startY = e.clientY; dragged = false; btn.setPointerCapture?.(e.pointerId); } });
  btn.addEventListener('pointermove', (e) => {
    if (startY === null || sent) return;
    const dy = Math.min(0, e.clientY - startY); // up only
    if (dy < -4) dragged = true;
    if (!reducedMotion()) window.gsap.set(btn, { y: dy });
  });
  const up = (e) => {
    if (startY === null || sent) return;
    const dy = e.clientY - startY;
    startY = null;
    if (dy <= -SWIPE) return send();
    if (dragged) window.gsap.to(btn, { y: 0, duration: 0.3, ease: 'power2.out' }); // not far enough: back it goes
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', () => { startY = null; window.gsap.to(btn, { y: 0, duration: 0.3 }); });
  // a plain tap / click / Enter (a drag that ended short doesn't count as a click)
  btn.addEventListener('click', () => { if (!dragged) send(); dragged = false; });
}

export function endDay() { // called by js/day.js once the world has faded out (2026-12-09)
  ensureNight();
  if (night.dataset.ended) return;
  night.dataset.ended = 'yes';
  const gsap = window.gsap;
  const calm = reducedMotion();
  nightLine(); // if the world skipped its fade (it shouldn't), the line still comes
  gsap.to('#ui', { autoAlpha: 0, duration: calm ? 0.2 : 0.8 });

  scatterStars(night.querySelector('.night-stars'));

  // the hanging things: one moon and some stars, spread across the width at random heights
  const hang = night.querySelector('.night-hang');
  const W = innerWidth, H = innerHeight;
  const n = W < 720 ? 5 : 7; // fewer on computers: it looked too tidy with 10 (designer, 2026-12-07)
  const pics = [MOONS[Math.floor(Math.random() * MOONS.length)], ...shuffle([...STARS, ...STARS]).slice(0, n - 1)];
  const slots = shuffle([...Array(n).keys()]);
  const scale = Math.min(1.25, Math.max(0.7, H / 900)); // the pictures are drawn for about a 900 px tall screen
  pics.forEach(([name, ratio], i) => {
    // one hanging thing: the picture (string drawn in), and a thin line above it that carries the string on up
    // past the top of the screen, so it can hang at any height
    const item = document.createElement('div');
    item.className = 'night-item';
    const img = new Image();
    img.src = `${HANG}${name}.webp`;
    img.alt = '';
    const big = name.startsWith('moon') ? 1.25 : 1;
    let h = Math.round((360 + Math.random() * 220) * scale * big); // string + picture
    h = Math.min(h, Math.round((((W - 2 * Math.max(36, W * 0.07)) / n) * 0.85) / ratio)); // never wider than its slot (phones: no pile-ups)
    const w = Math.round(h * ratio);
    // spread across the width, but kept clear of the edges (designer, 2026-12-07: stars too close to the sides)
    const pad = Math.max(36, W * 0.07), span = W - 2 * pad;
    const x = pad + ((slots[i] + 0.2 + Math.random() * 0.6) / n) * span - w / 2;
    // where the star or moon ends up: on computers a wide spread of heights, so the row never looks lined up
    // (all above the words at the bottom)
    // (2026-12-09) the words sit in the middle of the screen now, so the hanging things stay in the top part, clear of them
    const [lo, hi] = W < 720 ? [0.14, 0.32] : [0.14, 0.36]; // low enough that every star shows whole
    // never so high that the star or moon goes off the top: the picture is the bottom ~30% of the item, the rest is
    // string (designer, 2026-12-08: on a short window the moon's top was cut off)
    const bottom = Math.max(Math.round(H * (lo + Math.random() * (hi - lo))), Math.round(h * 0.32) + 24);
    const top = bottom - h;
    Object.assign(item.style, { width: `${w}px`, height: `${h}px`, left: `${Math.round(x)}px`, top: `${top}px` });
    if (big > 1) { item.classList.add('is-moon'); item.style.setProperty('--mw', `${w}px`); }
    const line = document.createElement('span');
    line.className = 'night-string';
    item.append(line, img);
    hang.appendChild(item);
    if (calm) {
      gsap.fromTo(item, { opacity: 0 }, { opacity: 1, duration: 0.6, delay: 0.6 + i * 0.05 });
      return;
    }
    // lowered on its string, a little bounce at the end, then a slow sway from the top of the screen
    gsap.fromTo(item, { y: -(bottom + 40) }, { y: 0, duration: 1.6 + Math.random() * 0.6, ease: 'back.out(1.3)', delay: 1.4 + i * 0.28 + Math.random() * 0.2 });
    gsap.fromTo(item, { rotation: -(0.6 + Math.random()) }, {
      rotation: 0.6 + Math.random(), duration: 2.6 + Math.random() * 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1,
      transformOrigin: `50% ${-top}px`, delay: Math.random(), // swings from where the string leaves the screen
    });
  });

  // the drops end about 1.4 + n·0.28 + 0.2 + 2.2 s in (the last delay, plus the longest drop): "Start a new day" after that
  const t0 = calm ? 0.8 : 1.4 + n * 0.28 + 2.6;
  gsap.to(night.querySelector('.night-sky'), { opacity: 1, duration: calm ? 0.3 : 2.4, ease: 'sine.inOut' });
  gsap.fromTo(night.querySelector('.night-new'), { autoAlpha: 0, y: 6 }, { autoAlpha: 0.8, y: 0, duration: calm ? 0.3 : 1.2, delay: t0, ease: 'power1.out' });
}
