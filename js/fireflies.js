// FOGGY: ONE OR TWO FIREFLIES (decision log, "Foggy 加 1–2 隻緩慢明滅的螢火蟲", 2026-12-08). They drift slowly and
// glow on and off, away from the things you can tap: low over the grass at the sides of the screen, never over the
// middle where the hollow and the objects are. They're the little lantern's light source later on (the fireflies fly
// into it), so meeting them now is a hint of that. Soft and round, a cool firefly green (2026-12-08, designer: the warm
// yellow looked too much like the twigs' peach sparkle): never a four-point star or warm, so they don't read as a
// sparkle (the sign that something can be tapped).
//
// Light, not paper (the world guide: the weather and light are air): a soft glow drawn by CSS, in its own layer in
// front of the paper scene and behind the words. Two small elements, only transform and opacity change.
// Holds still while the camera moves (hidden), with the tab hidden, and with Reduce motion (not shown).

import { isBusy, isSceneShowing } from './stage.js';
import { reducedMotion } from './motion.js';

const stage = document.getElementById('stage');
const COUNT = 2;
const rand = (a, b) => a + Math.random() * (b - a);

const layer = document.createElement('div');
layer.className = 'firefly-layer';
layer.setAttribute('aria-hidden', 'true');
Object.assign(layer.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none', opacity: '0' });
stage.insertBefore(layer, document.getElementById('cover'));

const flies = Array.from({ length: COUNT }, (_, i) => {
  const el = document.createElement('div');
  Object.assign(el.style, {
    position: 'absolute', left: '0', top: '0', width: '34px', height: '34px', marginLeft: '-17px', marginTop: '-17px',
    borderRadius: '50%', opacity: '0',
    background: 'radial-gradient(circle, rgba(246,255,214,1) 0 9%, rgba(196,240,110,0.85) 17%, rgba(160,220,90,0.35) 34%, rgba(150,210,90,0.1) 52%, rgba(150,210,90,0) 70%)',
  });
  layer.appendChild(el);
  return { el, side: i === 0 ? -1 : 1, tl: null, blink: null };
});

// somewhere low over the grass at one side of the screen (the middle third belongs to the hollow and the objects)
function spot(side) {
  const W = innerWidth, H = innerHeight;
  const portrait = H > W;
  const x = side < 0 ? rand(0.03, portrait ? 0.18 : 0.22) : rand(portrait ? 0.82 : 0.84, 0.97);
  const y = portrait ? rand(0.48, 0.6) : rand(0.45, 0.66);
  return { x: x * W, y: y * H };
}

function wander(f) {
  const gsap = window.gsap;
  const to = spot(f.side);
  f.tl = gsap.to(f.el, { x: to.x, y: to.y, duration: rand(5, 8), ease: 'sine.inOut', onComplete: () => wander(f) });
}
function blink(f) {
  const gsap = window.gsap;
  f.blink = gsap.timeline({ repeat: -1, delay: rand(0, 2.5) })
    .to(f.el, { opacity: () => rand(0.65, 0.95), scale: 1, duration: () => rand(1.2, 1.8), ease: 'sine.inOut' })
    .to(f.el, { opacity: 0.08, scale: 0.75, duration: () => rand(1.4, 2.2), ease: 'sine.inOut' }, '+=0.6')
    .to({}, { duration: () => rand(0.8, 2.6) }); // dark for a while, then glows again
}

let on = false;
function start() {
  on = true;
  flies.forEach((f, i) => {
    if (i >= Math.round(rand(1, COUNT + 0.49))) return; // one or two
    const s = spot(f.side);
    window.gsap.set(f.el, { x: s.x, y: s.y, opacity: 0, scale: 0.75 });
    wander(f);
    blink(f);
  });
  window.gsap.to(layer, { opacity: 1, duration: 1.5, delay: 1 });
}
function stop() {
  on = false;
  window.gsap.killTweensOf(layer);
  layer.style.opacity = '0';
  flies.forEach((f) => { f.tl?.kill(); f.blink?.kill(); f.tl = f.blink = null; f.el.style.opacity = '0'; });
}

// They come out only on Foggy, once the camera has arrived; checked a few times a second (cheap).
window.gsap.ticker.add(() => {
  const want = stage.dataset.weather === 'foggy' && isSceneShowing() && !isBusy() && !document.hidden && !reducedMotion();
  if (want && !on) start();
  else if (!want && on) stop();
});
