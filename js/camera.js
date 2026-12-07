// The camera of the paper theatre.
// The cutouts never animate themselves; the camera moving past them is what makes the world feel alive.
//
// Each depth is a flat "plane" at some distance from the camera:
//   depth 1 (closest)  → distance NEAR
//   depth 0 (farthest) → distance FAR
// Moving the camera sideways shifts near planes more than far ones (parallax).
// Moving it forward (cam.z) makes near planes grow faster than far ones. Planes the camera
// has flown past fade out, so the camera can travel deep into a scene, e.g. into the tree hollow.
//
//   cam.x, cam.y – sideways and up/down, in world units (transitions animate these)
//   cam.z        – forward (+) or pulled back (−), in the same units as distance
// On top of that, a slow idle drift and (on desktop) a little mouse parallax.
// Both are off with "Reduce motion".

import { reducedMotion } from './motion.js';

export const NEAR = 1;
export const FAR = 6;
export const distance = (depth) => NEAR + (1 - depth) * (FAR - NEAR);

export const cam = { x: 0, y: 0, z: 0 };

const extra = { x: 0, y: 0 };
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
let planes = []; // [{ el, D }]
let running = false;
let mainAlpha = 1; // the main scene's opacity during a cross-fade (see js/stage.js)
export const setMainAlpha = (a) => { mainAlpha = a; };
const afterRender = new Set(); // e.g. the stage keeps its overlap layer in step with the camera
export const onRender = (fn) => afterRender.add(fn);

// Called by the stage whenever it builds a scene.
// `origin` is the point (in world px from the top-left of the scene box) that the camera pushes toward.
export function setPlanes(list, origin) {
  planes = list;
  for (const p of planes) p.el.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  render();
}

export function render() {
  const x = cam.x + extra.x;
  const y = cam.y + extra.y;
  for (const p of planes) {
    const gap = p.D - cam.z;
    // fade a plane out just before the camera passes it
    const seen = Math.min(1, Math.max(0, (gap - 0.06) / 0.35));
    if (seen <= 0) {
      p.el.style.visibility = 'hidden';
      continue;
    }
    const op = seen * mainAlpha;
    // faded right out during a cross-fade (2026-12-07 performance pass): hidden, not just transparent, so the
    // graphics card stops drawing it (the planet blown up many times over, at the end of the phone push).
    // Its transform still follows the camera below: the overlap layer copies it.
    p.el.style.visibility = op <= 0.001 ? 'hidden' : '';
    p.el.style.opacity = op < 1 ? op : '';
    const s = p.D / gap;
    // k: a plane that already shows a closer look (a "view" scene) drifts by as much as it's enlarged
    const k = p.k ?? 1;
    p.el.style.transform = `translate3d(${(-x / gap) * k}px, ${(y / gap) * k}px, 0) scale(${s})`;
  }
  afterRender.forEach((fn) => fn());
}

function tick(time) {
  if (reducedMotion()) {
    extra.x = 0;
    extra.y = 0;
  } else {
    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    extra.x = Math.sin(time * 0.12) * 14 + pointer.x * 40;
    extra.y = Math.sin(time * 0.09 + 1) * 5 + pointer.y * 12;
  }
  render();
}

export function startCamera() {
  if (running) return;
  running = true;
  window.gsap.ticker.add(tick);
}

export function stopCamera() {
  if (!running) return;
  running = false;
  window.gsap.ticker.remove(tick);
}

// Desktop only: the world leans a little toward the mouse.
if (window.matchMedia('(pointer: fine)').matches) {
  addEventListener('pointermove', (e) => {
    pointer.tx = e.clientX / innerWidth - 0.5;
    pointer.ty = e.clientY / innerHeight - 0.5;
  });
}
