// THE GUST (decision log, "生命感來自一陣共用的陣風", 2026-12-08). One wind for the whole world: every so often a
// gust blows through from the right (the way the rain slants), and several things answer it together, so the
// world reads as one place rather than a set of separate loops:
//   – a few leaves are carried across the sky (here)
//   – the grass leans with it (js/stage.js), the hanging clouds swing a little (js/stage.js),
//     the props on the clothesline sway on their clothespins one after another (js/promises.js),
//     the sheltering canopy gives a small, heavy sway (js/rustle.js)
// Each of those listens for the `looma:gust` event on window: detail = { weather, strength (0–1), grass (degrees) }.
// How often, how strong and how many leaves: `gust` in config/weathers.js (Stormy often and slanted, Rainy rarely and
// heavy, Foggy almost never). The cost is set by what one gust moves, not by how much is on the screen.
//
// The leaves fly in their own layer just in front of the paper scene and behind the words, through the upper part of
// the screen: above the band where the things you can tap sit, so a moving leaf is never mistaken for a sparkle.
// Foggy is the exception (designer, 2026-12-08): weak puffs that carry a leaf low along the ground, below the fire.
// At most MAX_LEAVES in the air; the same few <img> are reused.
//
// Holds still: while the camera moves (no new layers during a push: the GPU budget), when the tab is hidden, when
// no scene is showing, and with Reduce motion (no gusts at all then; the world stays as it is).

import { weathers } from '../config/weathers.js';
import { isBusy, isSceneShowing } from './stage.js';
import { reducedMotion } from './motion.js';

const stage = document.getElementById('stage');
const MAX_LEAVES = 3;
// the sage leaves are the tree's own (the canopy's paper); the small pink one stands in for a petal on Sunny
const LEAVES = ['folded_sage', 'round_sage', 'twist_sage'].map((n) => `assets/objects/leaves/${n}.webp`);
const PETAL = 'assets/objects/leaves_old/tiny_pink.webp';
[...LEAVES, PETAL].forEach((s) => { const i = new Image(); i.src = s; });

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// their own layer, in front of the paper scene (and behind the cover used mid-transition)
const layer = document.createElement('div');
layer.className = 'gust-layer';
layer.setAttribute('aria-hidden', 'true');
Object.assign(layer.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none' });
stage.insertBefore(layer, document.getElementById('cover'));

const pool = Array.from({ length: MAX_LEAVES }, () => {
  const box = document.createElement('div');
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  Object.assign(box.style, { position: 'absolute', left: '0', top: '0', visibility: 'hidden', willChange: 'transform' });
  Object.assign(img.style, { display: 'block', width: '100%', height: 'auto' });
  box.appendChild(img);
  layer.appendChild(box);
  return { box, img, tl: null };
});

const weatherNow = () => weathers.find((w) => w.id === stage.dataset.weather);
const canBlow = () => isSceneShowing() && !isBusy() && !document.hidden && !reducedMotion();

// One leaf across the screen, right to left.
function fly(g, delay) {
  const leaf = pool.find((l) => !l.tl);
  if (!leaf) return;
  const gsap = window.gsap;
  const W = innerWidth, H = innerHeight;
  const petal = g.petals && Math.random() < g.petals;
  // about a fingertip and a half on a phone, a little bigger on a large screen; the petal is small
  const size = Math.round((petal ? 0.5 : 1) * Math.max(20, Math.min(36, Math.min(W, H) * 0.045)) * rand(0.8, 1.15));
  leaf.img.src = petal ? PETAL : pick(LEAVES);
  leaf.box.style.width = `${size}px`;
  // the upper part of the screen, above the band with the things you can tap (Foggy: low, skimming the ground)
  const [h0, h1] = g.height ?? [0.06, 0.4];
  const y0 = H * rand(h0, h1);
  const dur = rand(g.dur[0], g.dur[1]) * Math.max(0.8, Math.min(1.25, W / 1200)); // a wide screen takes a little longer
  const drop = H * rand(g.drop[0], g.drop[1]); // how far it sinks on the way across (Rainy: heavy and wet)
  const flutter = size * rand(0.5, 1.1) * (g.flutter ?? 1), period = rand(0.55, 0.9);
  const spin = rand(-1, 1) * g.spin;
  gsap.set(leaf.box, { x: W + size, y: y0, rotation: rand(0, 360), opacity: 1, visibility: 'visible' });
  gsap.set(leaf.img, { y: 0 });
  leaf.tl = gsap.timeline({
    delay,
    onComplete: () => { leaf.box.style.visibility = 'hidden'; leaf.tl = null; },
  })
    .to(leaf.box, { x: -size * 2, duration: dur, ease: 'none' }, 0)
    .to(leaf.box, { y: y0 + drop, duration: dur, ease: 'sine.in' }, 0)
    .to(leaf.box, { rotation: `+=${spin}`, duration: dur, ease: 'none' }, 0)
    .fromTo(leaf.img, { y: -flutter / 2 }, { y: flutter / 2, duration: period, ease: 'sine.inOut', yoyo: true, repeat: Math.ceil(dur / period) }, 0);
}

// The camera starts moving or the scene goes away: the leaves in the air just fade.
function clearLeaves() {
  for (const leaf of pool) {
    if (!leaf.tl) continue;
    leaf.tl.kill();
    leaf.tl = null;
    window.gsap.to(leaf.box, { opacity: 0, duration: 0.25, onComplete: () => { leaf.box.style.visibility = 'hidden'; } });
  }
}

function blow(w) {
  const g = w.gust;
  window.dispatchEvent(new CustomEvent('looma:gust', { detail: { weather: w.id, strength: g.strength, grass: g.grass } }));
  const n = Math.floor(rand(g.leaves[0], g.leaves[1] + 1));
  for (let i = 0; i < n; i++) fly(g, i * rand(0.15, 0.6));
}

let clock = 0, next = 6, lastWeather = null, wasBlowing = false;
window.gsap.ticker.add((time, deltaMs) => {
  const ok = canBlow();
  if (!ok) {
    if (wasBlowing && (isBusy() || !isSceneShowing())) clearLeaves();
    wasBlowing = false;
    return;
  }
  wasBlowing = true;
  const w = weatherNow();
  if (!w?.gust) return;
  if (w.id !== lastWeather) { // a new weather: the first gust comes a little after arriving
    lastWeather = w.id;
    clock = 0;
    next = rand(3, 6);
  }
  clock += Math.min(deltaMs, 100) / 1000;
  if (clock < next) return;
  clock = 0;
  next = rand(w.gust.every[0], w.gust.every[1]);
  blow(w);
});

// For testing (js/dev.js): blow a gust now.
export const gustNow = () => { const w = weatherNow(); if (w?.gust && canBlow()) blow(w); };
window.loomaGust = gustNow;
