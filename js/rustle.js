// Rainy and Stormy: tapping the tree's lowered branch (2026-12-07). The canopy rustles: a quick shake from where the branch
// hangs (its `pivot`, the top of the branch), the leaves shiver, water shakes off its lower edge and falls like the
// drips (js/groundrain.js shakeCanopy, splashing below), and a few leaves come loose and flutter down.
// Not a task and not a reward: the world simply answers the touch, like the creature's startle.
//
//   rustleBranch() → true if it rustled (false: the branch isn't there, or it's still being lowered in)
//
// Reduce motion: no shake, no falling. Two leaves fade in just under the canopy and fade away where they are.
// The ground rain (and so the drops) is off with Reduce motion anyway.

import { tapPapers } from './stage.js';
import { reducedMotion } from './motion.js';
import { canopySpan, canopyCatchWorld } from './shelter.js';
import { shakeCanopy } from './groundrain.js';
import { scenes } from '../config/scenes.js';
import wet from '../config/wetground.js';
import { getState } from './state.js';

const TAP = 'shelter';
const PIVOT = (scenes.outside.extra ?? []).find((l) => l.tap === TAP)?.pivot ?? '50% 0%'; // where the branch hangs from
// the sage leaves match the canopy's paper (assets/objects/leaves/; the amber and rose ones are autumn ground leaves)
const LEAVES = ['folded_sage', 'round_sage', 'twist_sage'];
const LEAF_W = [30, 42];   // world units across (the leaf sprigs drawn on the canopy are about 25)
const LEAF_COUNT = [2, 3]; // "a few"
const FALL = [280, 380];   // world units a leaf falls before it has faded out
// the wind blows a falling leaf sideways along the rain's slant (config/wetground.js `slant`: Stormy −0.36,
// Rainy −0.1), a little more than the rain since a leaf is light (designer, 2026-12-07: Stormy's should lean)
const LEAF_WIND = 0.9;
const DROPS = 22;          // drops shaken off per rustle
// degrees around the pivot: a heavy canopy, so a small, slow give and a slow settle (designer, 2026-12-07: was
// 1.3 / −0.9 / 0.5 / −0.2 over 1.1 s, too lively for something this heavy)
const SHAKE = [0.45, -0.25, 0.1, 0];
const SHAKE_T = [0.22, 0.4, 0.45, 0.5];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// small pictures: load them once up front so the first leaves don't arrive late
const srcs = LEAVES.map((n) => `assets/objects/leaves/${n}.webp`);
srcs.forEach((s) => { const i = new Image(); i.src = s; });

// A gust (js/gust.js, 2026-12-08): the canopy gives a small, heavy sway from where it hangs, nothing falls.
// Stormy pushes it the most; on Rainy it barely moves. Skipped while it's being lowered in or rustling from a tap.
let rustling = false;
window.addEventListener('looma:gust', (e) => {
  const gsap = window.gsap;
  const p = tapPapers().get(TAP)?.[0];
  if (!p || p.dataset.entering || rustling || reducedMotion()) return;
  const k = 0.55 * (e.detail.strength ?? 0.5);
  gsap.set(p, { transformOrigin: PIVOT });
  gsap.killTweensOf(p, 'rotation');
  gsap.timeline({ delay: 0.3 }) // the grass on the right feels it first
    .to(p, { rotation: SHAKE[0] * k, duration: 0.6, ease: 'sine.out' })
    .to(p, { rotation: SHAKE[1] * k, duration: 0.9, ease: 'sine.inOut' })
    .to(p, { rotation: 0, duration: 1.1, ease: 'sine.inOut' });
});

export function rustleBranch() {
  const gsap = window.gsap;
  const p = tapPapers().get(TAP)?.[0];
  if (!p || p.dataset.entering) return false; // still swinging in from above: its own entrance owns the rotation
  const span = canopySpan();
  if (!span) return false;
  const calm = reducedMotion();

  if (!calm) {
    // the whole branch shakes from where it hangs; the picture inside shivers a little faster
    gsap.set(p, { transformOrigin: PIVOT });
    gsap.killTweensOf(p, 'rotation');
    rustling = true;
    const tl = gsap.timeline({ onComplete: () => { rustling = false; } });
    SHAKE.forEach((r, i) => tl.to(p, { rotation: r, duration: SHAKE_T[i], ease: i ? 'sine.inOut' : 'power2.out' }));
    const img = p.querySelector('.paper-img');
    if (img) {
      gsap.killTweensOf(img, 'x');
      gsap.fromTo(img, { x: 0 }, { x: 1, duration: 0.06, repeat: 7, yoyo: true, ease: 'sine.inOut', onComplete: () => gsap.set(img, { x: 0 }) }); // a faint rustle, not a wobble
    }
    // water off the lower edge: two waves, with the first two swings
    const drops = [];
    for (let n = 0; n < DROPS; n++) {
      const x = rand(span.x0 + 20, span.x1 - 20), y = canopyCatchWorld(x, rand(0.8, 1));
      if (y === null) continue;
      drops.push({ x, y, vx: rand(-20, 20), vy: rand(-20, 35), delay: n < DROPS * 0.6 ? rand(0, 0.2) : rand(0.45, 0.65) }); // with the two slower swings
    }
    shakeCanopy(drops);
  }

  // a few leaves come loose
  const count = calm ? 2 : Math.round(rand(LEAF_COUNT[0], LEAF_COUNT[1] + 0.49));
  for (let n = 0; n < count; n++) {
    const x = rand(span.x0 + 40, span.x1 - 40), y = canopyCatchWorld(x, rand(0.35, 0.95));
    if (y !== null) leaf(p.parentElement, x, y, calm, n * rand(0.08, 0.2));
  }
  return true;
}

// One leaf at world (x, y), in front of the branch on its plane, so it moves with the camera like the rest.
function leaf(plane, x, y, calm, delay) {
  const gsap = window.gsap;
  const w = rand(LEAF_W[0], LEAF_W[1]);
  const el = document.createElement('img');
  el.src = pick(srcs);
  el.alt = '';
  el.draggable = false;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { position: 'absolute', left: `${x - w / 2}px`, bottom: `${y - w / 2}px`, width: `${w}px`, height: 'auto', pointerEvents: 'none' });
  plane.appendChild(el);
  const spin = rand(-40, 40);
  gsap.set(el, { rotation: spin, opacity: 0, transformOrigin: '50% 30%' });
  const done = () => el.remove();

  if (calm) {
    gsap.timeline({ delay, onComplete: done })
      .to(el, { opacity: 1, duration: 0.3 })
      .to(el, { opacity: 0, duration: 0.9 }, '+=0.6');
    return;
  }
  // a little quicker than first tried (designer, 2026-12-07: was 2.6–3.6 s, period 0.6–0.85 s)
  const dur = rand(2.0, 2.8), fall = rand(FALL[0], FALL[1]);
  const sway = rand(18, 30) * (Math.random() < 0.5 ? -1 : 1), period = rand(0.5, 0.7);
  const swings = Math.ceil(dur / period);
  const slant = wet.fx?.[getState().weather]?.slant ?? 0;
  const drift = slant * fall * LEAF_WIND * rand(0.8, 1.2); // CSS px in world units: slant < 0 blows left, as the rain does
  const lean = Math.max(-30, Math.min(30, -drift * 0.15)); // tipped into the wind
  gsap.timeline({ delay, onComplete: done })
    .fromTo(el, { scale: 0.6 }, { scale: 1, opacity: 1, duration: 0.18, ease: 'power2.out' }, 0) // pops out of the canopy
    .to(el, { y: fall, duration: dur, ease: 'sine.in' }, 0)
    .to(el, { left: `+=${drift}`, duration: dur, ease: 'sine.in' }, 0) // carried by the wind (left, so the sway's x stays free)
    .fromTo(el, { x: -sway / 2, rotation: spin + lean - sway * 0.7 }, { x: sway / 2, rotation: spin + lean + sway * 0.7, duration: period, ease: 'sine.inOut', yoyo: true, repeat: swings }, 0) // side to side as it falls
    .to(el, { opacity: 0, duration: dur * 0.35, ease: 'power1.in' }, dur * 0.65);
}
