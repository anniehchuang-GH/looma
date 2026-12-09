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
const MAX_LEAVES = 8; // 3 for the everyday gusts; 7–8 for a season's gust (below)
// the sage leaves are the tree's own (the canopy's paper); on Sunny one now and then is a petal (the designer's own)
const LEAVES = ['folded_sage', 'round_sage', 'twist_sage'].map((n) => `assets/objects/leaves/${n}.webp`);
// A season's gust (2026-12-08, designer): answering the small talk *favorite season* sends one gust carrying 7–8 of
// that season's leaves (pose 'gust_fall' / 'gust_spring' / 'gust_winter' in config/smalltalk.js).
// Spring and winter use the designer's own petals and snowflakes (assets/objects/seasons/, 2026-12-08).
// Not a drift but a sweep in front of the screen (designer, 2026-12-08): a memory flashing past, like a quick
// change of scene. Big (as if close to the lens), all together, top right to bottom left, gone in about 2.5 s,
// moving steadily rather than racing. See swoosh() below.
//   scale – size against the others · spin – degrees it may turn on the way
const SEASON_ART = (kind) => [1, 2, 3, 4].map((i) => `assets/objects/seasons/${kind}_${i}.webp`);
const PETALS = SEASON_ART('petal');
const SEASONS = {
  gust_fall: { srcs: ['curled_amber', 'oak_rose', 'twist_amber', 'bitten_amber'].map((n) =>
    `assets/objects/leaves/${n}.webp`), scale: 1, spin: 160 },
  // petals with a few of the tree's green leaves among them (designer, 2026-12-08): about 3 petals to 1 leaf
  gust_spring: { srcs: [...PETALS, ...PETALS, ...LEAVES], scale: 0.9, spin: 200 },
  gust_winter: { srcs: SEASON_ART('snowflake'), scale: 0.8, spin: 90 },
};
// loaded and decoded ahead (and kept), so the first sweep doesn't stall decoding them
const decoded = [...LEAVES, ...Object.values(SEASONS).flatMap((k) => k.srcs)].map((src) => {
  const i = new Image();
  i.src = src;
  i.decode?.().catch(() => {});
  return i;
});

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
  const scale = petal ? 0.5 : 1;
  const size = Math.round(scale * Math.max(20, Math.min(36, Math.min(W, H) * 0.045)) * rand(0.8, 1.15));
  leaf.img.src = petal ? pick(PETALS) : pick(LEAVES);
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

// One piece of a season's sweep. depth 0–1: the nearer ones are bigger, travel further (so a little faster) and
// pass in front of the farther ones. It comes in past the top or the right edge, crosses about three quarters of
// the screen's diagonal and fades on the way out, so the whole sweep stays short without racing.
function swoosh(season, delay) {
  const leaf = pool.find((l) => !l.tl);
  if (!leaf) return;
  const gsap = window.gsap;
  const W = innerWidth, H = innerHeight;
  const depth = Math.random();
  const base = Math.max(20, Math.min(36, Math.min(W, H) * 0.045));
  const size = Math.round(base * (2.2 + 2.3 * depth) * season.scale * rand(0.9, 1.1)); // ~90–160 px on a laptop
  leaf.img.src = pick(season.srcs);
  leaf.box.style.width = `${size}px`;
  leaf.box.style.zIndex = String(Math.round(depth * 10));
  const fromTop = Math.random() < 0.5;
  const x0 = fromTop ? W * rand(0.45, 1) : W + size * 0.3;
  const y0 = fromTop ? -size : H * rand(-0.05, 0.4);
  const angle = rand(28, 40) * Math.PI / 180; // below the horizontal, heading left
  const L = Math.hypot(W, H) * rand(0.65, 0.85) * (0.85 + 0.3 * depth);
  const dur = rand(1.6, 2.1);
  const flutter = size * 0.12, period = rand(0.5, 0.8);
  gsap.set(leaf.box, { x: x0, y: y0, rotation: rand(0, 360), opacity: 0, visibility: 'visible' });
  gsap.set(leaf.img, { y: 0 });
  leaf.tl = gsap.timeline({
    delay,
    onComplete: () => { leaf.box.style.visibility = 'hidden'; leaf.box.style.zIndex = ''; leaf.tl = null; },
  })
    .to(leaf.box, { x: x0 - L * Math.cos(angle), y: y0 + L * Math.sin(angle), duration: dur, ease: 'none' }, 0)
    .to(leaf.box, { rotation: `+=${rand(-1, 1) * season.spin}`, duration: dur, ease: 'none' }, 0)
    .to(leaf.box, { opacity: 1, duration: 0.15 }, 0)
    .to(leaf.box, { opacity: 0, duration: 0.4, ease: 'power1.in' }, dur - 0.4)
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

window.addEventListener('looma:react', (e) => {
  const d = e.detail;
  const season = SEASONS[d?.pose];
  const w = weatherNow();
  if (!season || !w?.gust || !canBlow()) return; // not shown: talk.js shows the line
  if (d.probe) { d.shown = true; d.now = true; return; } // talk.js asking first: could it blow? yes, and at once
  window.dispatchEvent(new CustomEvent('looma:gust', { detail: { weather: w.id, strength: w.gust.strength, grass: w.gust.grass } }));
  const n = 7 + Math.round(Math.random());
  for (let i = 0; i < n; i++) swoosh(season, i * rand(0.03, 0.08)); // all together: one sweep
  clock = 0; // the everyday gust waits its turn after this one
  d.shown = true;
});

// For testing (js/dev.js): blow a gust now.
export const gustNow = () => { const w = weatherNow(); if (w?.gust && canBlow()) blow(w); };
window.loomaGust = gustNow;
