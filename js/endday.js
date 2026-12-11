// End the day (designer, 2026-12-07): a quick, quiet ending for the prototype.
// The day reaches night (js/day.js; the corner's "Skip to night" gets there too). The "End the day" button on the
// weather screen is gone (designer, 2026-12-09). Then: the sky turns into a clear night, paper stars and a moon drop in on
// their strings at random (one effect, the same every day: it doesn't count what was done, principle 1),
// Order (designer, 2026-12-09): the line comes first, in the middle of the screen, as the world starts to fade
// (nightLine, called by js/day.js); then the night sky and the hanging stars (endDay); once the last star has dropped,
// a quiet "Start a new day", sent like a weather name: swipe it up (or tap, or Enter) and it floats up and fades, and
// the page starts over, logo and all. Pictures: assets/objects/hanging/ (strings drawn in, so they sway from the top).
// Reduce motion: no drop or sway, everything fades in.
//
// Today's star (B6 + B7, designer 2026-12-10; interaction-guide §8, voice-guide §10 Fortunes): the day's one star drops
// in last, white, with the interactive sparkle (js/sparkle.js) and a faint "Pull it gently" under it; the two lines step
// back. Pulled down (the same feel as a prop on the line, js/promises.js) or tapped or Enter: it springs back, sways,
// brightens once and its sparkle stops; then the day's skies (state.skies) fade in on it, bottom to top, in order and in
// proportion; then one fortune shows in the middle. Not pulled, it stays white and no fortune shows; "Start a new day"
// comes either way. The fortune: the latest landing today that had one (state.fortunes); with none, one drawn from the
// doors' path files for the day's last weather (js/paths.js fortunesFor). The two are never mixed. No bell, no sound.

import { reducedMotion } from './motion.js';
import { getState } from './state.js';
import { loadPath, fortunesFor } from './paths.js';
import { createSparkleLayer } from './sparkle.js';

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

// Today's star: the designer's white paper star (string drawn in), [picture, width ÷ height]
const TODAY = ['star_today', 139 / 528];
const BODY = 0.26;      // the bottom share of the picture that is the star itself (the rest is string)
// Each weather on the star is a painted swatch, not a flat colour (designer, 2026-12-10): short brushstrokes in the
// weather's own colours (assets/art/star_sky_<weather>.webp, cut from the designer's five swatches), laid over the
// white paper with multiply so the star's own brushwork still shows through.
const SKY_TEX = 'assets/art/star_sky_';
const texCache = {};
const loadImg = (src) => (texCache[src] ??= new Promise((res) => {
  const i = new Image();
  i.onload = () => res(i);
  i.onerror = () => res(null);
  i.src = src;
}));
const DOORS = ['mailbox', 'pillow', 'birdhouse'];
const PULL = 40;        // px down to count as a pull (the props on the line: js/promises.js)
const TUG_MAX = 48;     // px the star gives way at most, more resistance the further it goes (designer, 2026-12-11: more than the props' 30, so the pull is felt)

let night = null;
let fortuneP = null;    // the night's fortune (a promise of the text, or null), chosen as the night begins
let todaySparkle = null;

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
    <div class="night-today"></div>
    <canvas class="today-sparkle" aria-hidden="true"></canvas>
    <div class="night-words"><p class="night-line" tabindex="-1">${LINE}</p><p class="night-fortune" tabindex="-1"></p></div>
    <div class="night-actions"><button type="button" class="night-new" aria-label="Start a new day">Start a new day</button></div>`;
  document.body.appendChild(night);
  window.gsap.set(night.querySelector('.night-sky'), { opacity: 0 });
  wireNew(night.querySelector('.night-new'));
  fortuneP = chooseFortune();
  return night;
}

// ─── today's star ─────────────────────────────────────────────────────────────
// The fortune: the latest landing today that had one; with none, one drawn by the day's last weather from what the
// doors' path files can land on (designer, 2026-12-10). Never both.
function chooseFortune() {
  const s = getState();
  const mine = (s.fortunes ?? []).filter(Boolean);
  if (mine.length) return Promise.resolve(mine[mine.length - 1]);
  const weather = (s.skies ?? []).slice(-1)[0] ?? s.weather;
  return Promise.all(DOORS.map((d) => loadPath(d).then((t) => fortunesFor(t, { weather, chapter: s.chapter }), () => [])))
    .then((lists) => {
      const all = [...new Set(lists.flat())];
      return all.length ? all[Math.floor(Math.random() * all.length)] : null;
    })
    .catch(() => null);
}

// The day's skies, bottom to top, in order and in proportion (one share per stretch of the day), each its own painted
// swatch; where two meet the upper one comes in over a short soft edge, like wet paint (designer, 2026-12-10).
// Painted once, on a canvas over the star itself (the bottom BODY of the picture), clipped to the star's shape.
async function paintSkies(canvas, w, h) {
  const s = getState();
  const list = (s.skies ?? []).length ? s.skies : [s.weather ?? 'sunny'];
  const runs = [];
  for (const wx of list) {
    const last = runs[runs.length - 1];
    if (last && last.w === wx) last.n++;
    else runs.push({ w: wx, n: 1 });
  }
  const bodyH = h * BODY, dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(bodyH * dpr);
  Object.assign(canvas.style, { width: `${w}px`, height: `${bodyH}px` });
  const [star, ...tex] = await Promise.all([loadImg(`${HANG}${TODAY[0]}.webp`), ...runs.map((r) => loadImg(`${SKY_TEX}${r.w}.webp`))]);
  if (!star) return;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const band = document.createElement('canvas');
  band.width = canvas.width; band.height = canvas.height;
  const b = band.getContext('2d');
  let at = 0;
  runs.forEach((r, i) => {
    const lo = at / list.length; // where this band starts, from the bottom (0–1)
    at += r.n;
    const t = tex[i];
    if (!t) return;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, w, bodyH);
    // the swatch covers the star, its strokes about as big on the star as on the swatch
    const k = (Math.max(w, bodyH) / Math.min(t.width, t.height)) * 1.05;
    b.drawImage(t, (w - t.width * k) / 2, (bodyH - t.height * k) / 2, t.width * k, t.height * k);
    if (lo > 0) { // over the band below: comes in over a soft edge, so there's no hard line
      const soft = Math.min(0.08, (r.n / list.length) / 3);
      const g = b.createLinearGradient(0, bodyH, 0, 0); // bottom → top
      g.addColorStop(Math.max(0, lo - soft), 'rgba(0,0,0,0)');
      g.addColorStop(Math.min(1, lo + soft), '#000');
      b.globalCompositeOperation = 'destination-in';
      b.fillStyle = g;
      b.fillRect(0, 0, w, bodyH);
    }
    ctx.drawImage(band, 0, 0, w, bodyH);
  });
  // only the star itself: its picture's shape (the hole for the string included)
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(star, 0, bodyH - h, w, h);
}

// Build today's star (hidden above the screen until its drop) at its place: centred, below the other hanging things,
// clear of the words in the middle. Returns what endDay needs to drop it and wire it.
function buildToday({ W, H, n, scale }) {
  const box = night.querySelector('.night-today');
  const pad = Math.max(36, W * 0.07), slotW = (W - 2 * pad) / n;
  // a little bigger than the others; on phones it may take more than its slot (the others keep clear of it above)
  let h = Math.round(540 * scale);
  h = Math.min(h, Math.round((slotW * (W < 720 ? 1.35 : 0.85)) / TODAY[1]));
  const w = Math.round(h * TODAY[1]);
  const words = night.querySelector('.night-words').getBoundingClientRect();
  // its bottom: low in the top part, never over the words (with room for "Pull it gently" and a pull), never off the top
  const bottom = Math.max(Math.min(Math.round(H * 0.46), Math.round(words.top) - 40), Math.round(h * BODY) + 24); // (designer, 2026-12-11: a little lower; was 0.42)
  const top = bottom - h;
  const item = document.createElement('div');
  item.className = 'night-item today-item';
  Object.assign(item.style, { width: `${w}px`, height: `${h}px`, left: `${Math.round(W / 2 - w / 2)}px`, top: `${top}px` });
  item.innerHTML = `
    <div class="today-pull">
      <span class="night-string"></span>
      <img src="${HANG}${TODAY[0]}.webp" alt="" draggable="false">
      <canvas class="today-fill" aria-hidden="true"></canvas>
      <button type="button" class="today-star" disabled aria-label="Today's star. Pull it gently to read today's fortune."></button>
    </div>`;
  paintSkies(item.querySelector('.today-fill'), w, h); // ready long before it can be pulled
  const hint = document.createElement('p');
  hint.className = 'today-hint';
  hint.setAttribute('aria-hidden', 'true'); // the button says it
  hint.textContent = 'Pull it gently';
  hint.style.top = `${bottom + 6}px`;
  box.append(item, hint);
  return { item, hint, top, bottom, bodyTop: bottom - h * BODY, h };
}

// A sway from the top of its string, `a` degrees at first, dying away. Starts from wherever it is, so a tap while it's
// still swaying gives it a fresh push instead of a jump.
function swayToday(item, a = 4) {
  const gsap = window.gsap;
  gsap.killTweensOf(item, 'rotation');
  gsap.timeline()
    .to(item, { rotation: a, duration: 0.45, ease: 'sine.out' })
    .to(item, { rotation: -a * 0.7, duration: 0.85, ease: 'sine.inOut' })
    .to(item, { rotation: a * 0.35, duration: 0.85, ease: 'sine.inOut' })
    .to(item, { rotation: -a * 0.12, duration: 0.8, ease: 'sine.inOut' })
    .to(item, { rotation: 0, duration: 0.8, ease: 'sine.inOut' });
}

// Pull it down (it follows the finger with growing resistance and springs back), tap it or press Enter.
// Less than PULL: it springs back and nothing happens.
// Once pulled it stays touchable (designer, 2026-12-11: so it feels alive): a tap, or another pull, only makes it sway.
// Nothing else happens again: no brightening, no second fortune. Reduce motion: no sway, so nothing.
function wireToday({ item, hint }, scale) {
  const gsap = window.gsap;
  const btn = item.querySelector('.today-star'), pull = item.querySelector('.today-pull');
  const m = TUG_MAX * Math.max(1, scale);
  let start = null, moved = false, swallow = false, done = false;
  const springBack = () => gsap.to(pull, { y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
  const go = () => {
    if (done) { if (!reducedMotion()) swayToday(item, 3); return; } // pulled already: it only sways
    done = true;
    btn.setAttribute('aria-label', "Today's star."); // still a button: touching it makes it sway
    pulled({ item, hint, btn });
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || btn.disabled) return;
    start = { x: e.clientX, y: e.clientY, pid: e.pointerId };
    moved = false;
    swallow = false;
    btn.setPointerCapture?.(e.pointerId);
    gsap.killTweensOf(pull);
  });
  btn.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.pid) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) > 8) {
      moved = true;
      if (!reducedMotion() && !done) gsap.to(hint, { autoAlpha: 0, duration: 0.2, overwrite: true }); // the star comes down over it
    }
    if (!moved || reducedMotion()) return;
    gsap.set(pull, { y: m * (1 - Math.exp(-Math.max(0, dy) / m)) }); // gives way less and less: the string holds
  });
  const end = (e, cancelled = false) => {
    if (!start || e.pointerId !== start.pid) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (!moved) return; // a tap: the click that follows handles it
    swallow = true;
    setTimeout(() => { swallow = false; }, 400); // in case no click follows
    springBack();
    if (done) { if (!cancelled && !reducedMotion()) swayToday(item, 3); return; } // pulled already: only a sway
    if (!cancelled && dy > PULL && dy > Math.abs(dx) * 0.8) go();
    else gsap.to(hint, { autoAlpha: 0.7, duration: 0.5, delay: 0.3, overwrite: true }); // not far enough: back as it was
  };
  btn.addEventListener('pointerup', (e) => end(e));
  btn.addEventListener('pointercancel', (e) => end(e, true));
  btn.addEventListener('click', () => { if (swallow) { swallow = false; return; } go(); }); // tap, click, Enter, Space
}

// Pulled: it springs back and sways, brightens once, its sparkle stops; then the day's skies fade in on it (designer,
// 2026-12-10: a fade, not a fill rising from the bottom); then the fortune.
function pulled({ item, hint, btn }) {
  const gsap = window.gsap, calm = reducedMotion();
  const fill = item.querySelector('.today-fill'), img = item.querySelector('img');
  todaySparkle?.remove(btn);
  gsap.killTweensOf(hint);
  gsap.to(hint, { autoAlpha: 0, duration: calm ? 0.3 : 0.6 });
  let t = 0;
  if (calm) {
    gsap.fromTo(fill, { autoAlpha: 0 }, { autoAlpha: 1, duration: 1 });
    t = 1.1;
  } else {
    swayToday(item, 4); // (designer, 2026-12-11: bigger; was 2.4 / -1.5 / 0.6)
    gsap.fromTo(img, { filter: 'drop-shadow(0px 6px 10px rgba(0,0,0,0.25)) brightness(1)' },
      { filter: 'drop-shadow(0px 6px 10px rgba(0,0,0,0.25)) brightness(1.5)', duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut', delay: 0.15 });
    gsap.fromTo(fill, { autoAlpha: 0 }, { autoAlpha: 1, duration: 2, ease: 'sine.inOut', delay: 0.7 });
    t = 2.9;
  }
  fortuneP.then((text) => {
    if (!text || !night) return;
    const f = night.querySelector('.night-fortune');
    f.textContent = text;
    gsap.fromTo(f, { autoAlpha: 0, y: calm ? 0 : 8 }, {
      autoAlpha: 1, y: 0, duration: calm ? 0.6 : 1.6, delay: t, ease: 'power1.out',
      onStart: () => { const a = document.getElementById('announce'); if (a) a.textContent = text; },
      onComplete: () => { if (document.activeElement === btn || document.activeElement === document.body) f.focus({ preventScroll: true }); },
    });
  });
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
    todaySparkle?.stop();
    gsap.to(night.querySelectorAll('.night-hang, .night-stars, .night-today, .today-sparkle'), { autoAlpha: 0, duration: calm ? 0.2 : 1, delay: calm ? 0.1 : 0.4,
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
  gsap.to(night.querySelector('.night-sky'), { opacity: 1, duration: calm ? 0.3 : 2.4, ease: 'sine.inOut' });
  // the hanging things wait for the fortune to be chosen (it was started with the line, so it's there by now): the
  // words' box is sized to hold it, and today's star hangs clear of that box
  Promise.race([fortuneP, new Promise((r) => setTimeout(() => r(null), 1500))]).then((text) => hangThings(text));
}

function hangThings(text) {
  const gsap = window.gsap;
  const calm = reducedMotion();
  const f = night.querySelector('.night-fortune');
  if (text) f.textContent = text; // still hidden: it only sizes the words' box for now
  const words = night.querySelector('.night-words');
  night.style.setProperty('--words-half', `${Math.round(words.offsetHeight / 2)}px`); // "Start a new day" goes under the box

  // the hanging things: one moon and some stars, spread across the width at random heights; today's star in the middle
  const hang = night.querySelector('.night-hang');
  const W = innerWidth, H = innerHeight;
  const n = W < 720 ? 5 : 7; // fewer on computers: it looked too tidy with 10 (designer, 2026-12-07). Today's star is one of them
  const scale = Math.min(1.25, Math.max(0.7, H / 900)); // the pictures are drawn for about a 900 px tall screen
  const today = buildToday({ W, H, n, scale });
  const pics = [MOONS[Math.floor(Math.random() * MOONS.length)], ...shuffle([...STARS, ...STARS]).slice(0, n - 2)];
  const mid = Math.floor(n / 2);
  const slots = shuffle([...Array(n).keys()].filter((k) => k !== mid)); // the middle slot is today's star's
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
    h = Math.round(h * 0.8); // (designer, 2026-12-10) the scenery a little smaller, so today's star stands out
    const w = Math.round(h * ratio);
    // spread across the width, but kept clear of the edges (designer, 2026-12-07: stars too close to the sides)
    const pad = Math.max(36, W * 0.07), span = W - 2 * pad;
    const x = pad + ((slots[i] + 0.2 + Math.random() * 0.6) / n) * span - w / 2;
    // where the star or moon ends up: on computers a wide spread of heights, so the row never looks lined up
    // (all above the words at the bottom)
    // (2026-12-09) the words sit in the middle of the screen now, so the hanging things stay in the top part, clear of them
    // (2026-12-10) and above today's star where it could crowd it: every slot on phones, the two beside it on computers
    // (the rest keep the wide spread of heights)
    const near = W < 720 || Math.abs(slots[i] - mid) <= 1;
    const lo = 0.14, hi = Math.max(lo, Math.min(W < 720 ? 0.32 : 0.36, near ? (today.bodyTop - 10) / H : 1));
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

  // today's star drops in last, once the others have started down; it sways once as it lands and then hangs still
  const { item, hint, bottom, top } = today;
  const tDrop = 1.4 + (n - 2) * 0.28 + 0.3, // (designer, 2026-12-11: a little earlier; was + 0.9)
    tLand = calm ? 0.9 : tDrop + 2.0;
  if (calm) gsap.fromTo(item, { opacity: 0 }, { opacity: 1, duration: 0.6, delay: 0.6 });
  else {
    gsap.fromTo(item, { y: -(bottom + 40) }, { y: 0, duration: 2.0, ease: 'back.out(1.2)', delay: tDrop });
    gsap.timeline({ delay: tDrop + 1.3 })
      .set(item, { transformOrigin: `50% ${-top}px` })
      .to(item, { rotation: -3, duration: 0.9, ease: 'sine.out' })     // (designer, 2026-12-11: bigger; was -1.8 / 1.1)
      .to(item, { rotation: 1.9, duration: 1.1, ease: 'sine.inOut' })
      .to(item, { rotation: -0.7, duration: 1.0, ease: 'sine.inOut' })
      .to(item, { rotation: 0, duration: 1.0, ease: 'sine.inOut' });
  }
  const btn = item.querySelector('.today-star');
  wireToday(today, scale);
  gsap.delayedCall(tLand, () => {
    btn.disabled = false;
    // the interactive sparkle (§5: something to do), the same as on the objects in the day
    const cv = night.querySelector('.today-sparkle');
    todaySparkle = createSparkleLayer(cv, night);
    if (W < 720) todaySparkle.setSizeBoost(1.35); // phones, as the day's objects (js/hotspots.js)
    todaySparkle.add(btn, { preset: 'nightStar', anchor: [0.5, 0.55] });
    // the two lines step back, leaving the middle for the fortune
    const lineEl = night.querySelector('.night-line');
    const hadFocus = document.activeElement === lineEl || document.activeElement === document.body;
    gsap.to(lineEl, { autoAlpha: 0, y: calm ? 0 : -10, duration: calm ? 0.4 : 1.4, delay: calm ? 0.2 : 0.3, ease: 'sine.inOut' });
    if (hadFocus) btn.focus({ preventScroll: true });
    if (!btn.getAttribute('aria-disabled')) gsap.fromTo(hint, { autoAlpha: 0 }, { autoAlpha: 0.7, duration: calm ? 0.4 : 1.2, delay: calm ? 0.3 : 0.8 });
  });
  // "Start a new day" comes whether or not the star is pulled: nothing waits on it
  gsap.fromTo(night.querySelector('.night-new'), { autoAlpha: 0, y: 6 }, { autoAlpha: 0.8, y: 0, duration: calm ? 0.3 : 1.2, delay: tLand + (calm ? 0.5 : 1.8), ease: 'power1.out' });
}
