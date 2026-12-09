// End the day (designer, 2026-12-07): a quick, quiet ending for the prototype.
// Once someone has been into a world, choosing the weather shows "End the day" in the top-left corner (where
// Return sits inside a world). Pressing it: the sky turns into a clear night, paper stars and a moon drop in on
// their strings at random (one effect, the same every day: it doesn't count what was done, principle 1),
// then one line: "That's more than enough for today. Rest well." and a quiet "Start a new day" (a new day =
// the page starts over, logo and all). Pictures: assets/objects/hanging/ (strings drawn in, so they sway from the top).
// Reduce motion: no drop or sway, everything fades in.

import { reducedMotion } from './motion.js';

const LINE = 'Sweet dreams. Thanks for today.'; // a friend's goodnight: no verdict on the day (designer, 2026-12-07)
const HANG = 'assets/objects/hanging/';
// [picture, width ÷ height]
const MOONS = [['moon_crescent', 103 / 502], ['moon_half', 82 / 506], ['moon_full', 149 / 505]];
const STARS = [
  ['star4_cream', 115 / 520], ['star4_cream_small', 77 / 367], ['star4_gold', 115 / 420], ['star_gold_big', 135 / 402],
  ['star_lilac_big', 145 / 558], ['star_lilac_small', 77 / 398], ['star_peach', 104 / 474], ['star_peach_small', 67 / 293],
];

let btn = null;
let night = null;

export function showEndDay(on) {
  if (!on) { btn?.remove(); btn = null; return; }
  if (btn) return;
  btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'corner-btn corner-endday';
  btn.textContent = 'End the day';
  btn.addEventListener('click', endDay);
  document.body.appendChild(btn);
  window.gsap.fromTo(btn, { opacity: 0 }, { opacity: 0.85, duration: reducedMotion() ? 0.2 : 0.8, delay: 0.4 });
}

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

export function endDay() { // also called by js/day.js when the day reaches night (2026-12-09)
  if (night) return;
  const gsap = window.gsap;
  const calm = reducedMotion();
  showEndDay(false);
  gsap.to('#ui', { autoAlpha: 0, duration: calm ? 0.2 : 0.8 });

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
    <div class="night-words">
      <p class="night-line" tabindex="-1">${LINE}</p>
      <button type="button" class="night-new">Start a new day</button>
    </div>`;
  document.body.appendChild(night);
  night.querySelector('.night-new').addEventListener('click', () => {
    gsap.to(night, { autoAlpha: 0, duration: calm ? 0.2 : 0.8, onComplete: () => { location.hash = ''; location.reload(); } });
  });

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
    const [lo, hi] = W < 720 ? [0.14, 0.42] : [0.14, 0.52]; // low enough that every star shows whole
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

  const t0 = calm ? 0 : 1.4 + n * 0.28 + 1.2; // the words come once the last ones have dropped in
  gsap.fromTo(night.querySelector('.night-sky'), { opacity: 0 }, { opacity: 1, duration: calm ? 0.3 : 2.4, ease: 'sine.inOut' });
  gsap.fromTo(night.querySelector('.night-line'), { autoAlpha: 0, y: 8 }, {
    autoAlpha: 1, y: 0, duration: calm ? 0.3 : 1.4, delay: t0, ease: 'power1.out',
    onComplete: () => night?.querySelector('.night-line').focus({ preventScroll: true }),
  });
  gsap.fromTo(night.querySelector('.night-new'), { autoAlpha: 0 }, { autoAlpha: 0.8, duration: calm ? 0.3 : 1, delay: t0 + (calm ? 0 : 1.2) });
}
