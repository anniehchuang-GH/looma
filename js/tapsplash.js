// Every touch gets a small light (interaction-guide §1; reference: the touch glow in Harry Potter: Magic Awakened).
// Everywhere you touch, the words and controls too (designer, 2026-12-10: we're making a world to be immersed in).
//   Anything: a faint amber glow where the finger lands and a thin ring opening around it.
//   Something that answers (an object, a twig, a stone, a prop, a small talk spot): brighter and bigger, a bright core
//   at once, and specks of light that burst out from the first frame (designer, 2026-12-10: the two read too alike,
//   and the specks came late).
//   Swipes and drags: a wide, soft ribbon of light behind the finger, shedding a few motes (magic, not handwriting).
// Amber-gold, soft like firelight, never four-point stars (§5: sparkle means something to do). All of it is drawn on
// one canvas, one frame loop that sleeps when nothing is lit (2026-12-10: DOM glows with blur filters lagged).
// Reduced motion: one still glow fading in and out; no ring, specks or ribbon.
import { reducedMotion } from './motion.js';

const AMBER = [255, 192, 112];
const PALE = [255, 226, 170];
const THINGS = '.hotspot:not([disabled]), .promise-btn, .today-star:not([disabled])'; // + today's star at night (js/endday.js)
const TRAIL_LIFE = 1.0; // s a point of the ribbon lives (designer, 2026-12-10: like a finger drawn through the surface of
                        // water: the wake lingers, spreads a little and fades slowly)
const FOLLOW = 40;       // how quickly the ribbon's head catches up with the finger (per s): a gentle lag, never ahead of you
const rgba = (c, a) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const easeOut = (t) => 1 - (1 - t) ** 3;

let cv = null, cx = null, dpr = 1, raf = 0;
const taps = [];
const strokes = new Map(); // pointerId → [{ x, y, t }]

function ensure() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'tap-light';
  cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv);
  cx = cv.getContext('2d');
  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    cv.style.width = `${innerWidth}px`; cv.style.height = `${innerHeight}px`; // the same box the pointer reports in
  };
  size();
  addEventListener('resize', size);
}
// Asleep, the canvas is taken off the page (2026-12-10 performance pass): a full-screen layer over everything costs the
// graphics card memory and a blend every frame even when nothing is lit.
const wake = () => { if (!raf) { cv.style.display = ''; raf = requestAnimationFrame(frame); } };

export function splashAt(x, y, size = 60, { strong = true } = {}) {
  ensure();
  const R = strong ? Math.max(24, Math.min(40, size * 0.38)) : 26; // (2026-12-10: the thing's ring was too big and empty)
  const specks = [];
  if (strong && !reducedMotion()) {
    const n = 5 + Math.floor(Math.random() * 2); // (2026-12-10: 8–10 felt crowded)
    for (let i = 0; i < n; i++) {
      specks.push({ a: (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.8, d: R * (0.7 + Math.random() * 0.6),
        r: 1.6 + Math.random() * 2.2, life: 0.6 + Math.random() * 0.3 });
    }
  }
  taps.push({ x, y, R, strong, specks, t0: performance.now() });
  wake();
}

function drawTap(p, now) {
  const age = (now - p.t0) / 1000, s = p.strong, still = reducedMotion();
  const life = s ? 1.0 : 0.75; // (2026-12-10: a little slower than first, ~1.2×; 1.4× felt laggy)
  if (age > life) return false;
  // the glow
  const gin = s ? 0.08 : 0.16, gPeak = s ? 0.85 : 0.42;
  const ga = age < gin ? age / gin : 1 - (age - gin) / (life - gin);
  const gr = p.R * (s ? 1.3 : 1.15) * (still ? 1 : 0.7 + 0.4 * easeOut(Math.min(1, age / life)));
  const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, gr);
  g.addColorStop(0, rgba(AMBER, gPeak * ga)); g.addColorStop(s ? 0.55 : 0.45, rgba(AMBER, gPeak * (s ? 0.6 : 0.45) * ga)); g.addColorStop(1, rgba(AMBER, 0)); // a thing: the light fills the ring
  cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, gr, 0, Math.PI * 2); cx.fill();
  if (still) return true;
  // a bright core, at once (only on things that answer)
  if (s && age < 0.26) {
    const ca = 1 - age / 0.26, cr = p.R * 0.32;
    const c = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cr);
    c.addColorStop(0, rgba(PALE, 0.95 * ca)); c.addColorStop(1, rgba(PALE, 0));
    cx.fillStyle = c; cx.beginPath(); cx.arc(p.x, p.y, cr, 0, Math.PI * 2); cx.fill();
  }
  // the ring
  const rl = s ? 0.75 : 0.66, q = Math.min(1, age / rl);
  if (q < 1) {
    const rr = p.R * (0.2 + (s ? 0.8 : 0.85) * easeOut(q)), ra = (1 - q) * (s ? 0.85 : 0.55);
    cx.lineWidth = s ? 7 : 5; cx.strokeStyle = rgba(AMBER, ra * 0.22); cx.beginPath(); cx.arc(p.x, p.y, rr, 0, Math.PI * 2); cx.stroke();
    cx.lineWidth = s ? 2 : 1.3; cx.strokeStyle = rgba(PALE, ra); cx.stroke();
  }
  // specks: out from the first frame, then drifting up a little
  for (const k of p.specks) {
    const u = age / k.life;
    if (u >= 1) continue;
    const out = easeOut(Math.min(1, u * 1.25));
    const x = p.x + Math.cos(k.a) * (p.R * 0.15 + k.d * out);
    const y = p.y + Math.sin(k.a) * (p.R * 0.15 + k.d * out) - p.R * 0.35 * u * u;
    const a = u < 0.08 ? u / 0.08 : 1 - (u - 0.08) / 0.92;
    cx.fillStyle = rgba(AMBER, a * 0.35); cx.beginPath(); cx.arc(x, y, k.r * 2.6, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = rgba(PALE, a); cx.beginPath(); cx.arc(x, y, k.r, 0, Math.PI * 2); cx.fill();
  }
  return true;
}

// The ribbon (2026-12-10: thin lines read as handwriting; it should feel like magic): a soft round brush stamped
// along the path, wide and blurred, added like light; a few motes shed from it drift up and fade.
let brush = null;
function softBrush() {
  if (brush) return brush;
  brush = document.createElement('canvas');
  brush.width = brush.height = 64;
  const b = brush.getContext('2d'), g = b.createRadialGradient(32, 32, 0, 32, 32, 32);
  // no hot core and a long, even falloff (2026-12-10: the ribbon still looked sharp)
  g.addColorStop(0, rgba(AMBER, 0.55)); g.addColorStop(0.35, rgba(AMBER, 0.38)); g.addColorStop(0.7, rgba(AMBER, 0.12)); g.addColorStop(1, rgba(AMBER, 0));
  b.fillStyle = g; b.fillRect(0, 0, 64, 64);
  return brush;
}
const motes = [];
function drawStroke(pts, now) {
  while (pts.length && (now - pts[0].t) / 1000 > TRAIL_LIFE) pts.shift();
  if (!pts.length) return false;
  const img = softBrush();
  cx.save();
  cx.globalCompositeOperation = 'lighter';
  // Swiping up (designer, 2026-12-10): a shooting star, the tail narrowing to a point behind the head. Any other way:
  // the water wake, spreading as it fades. In between, a blend, so turning mid-swipe doesn't snap.
  const head = pts[pts.length - 1], back = pts[Math.max(0, pts.length - 10)];
  const vx = head.x - back.x, vy = head.y - back.y, vl = Math.hypot(vx, vy);
  const star = vl > 12 ? Math.max(0, Math.min(1, (-vy / vl - 0.35) / 0.4)) : (pts.star ?? 0);
  pts.star = star;
  for (let i = 0; i < pts.length; i++) {
    const age = (now - pts[i].t) / 1000, life = 1 - age / TRAIL_LIFE;
    const a = life ** 1.2; // lit right at the finger (a fade-in or a lagging head felt laggy), then a slow fade
    if (life <= 0) continue;
    const prev = pts[i - 1] ?? pts[i];
    const dx = pts[i].x - prev.x, dy = pts[i].y - prev.y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 5));
    const wWater = 44 + 34 * (1 - life);  // the wake spreads as it fades, like water settling
    const wStar = 5 + 69 * life ** 1.9;     // a shooting star: wide at the head (~74 px), thinning fast to a fine point (2026-12-10)
    const w = wWater + (wStar - wWater) * star;
    cx.globalAlpha = Math.min(0.4, 0.15 * a * Math.max(1, (44 / w) ** 0.6)); // a thin tail is a little denser, so it still shows
    for (let k = 1; k <= n; k++) cx.drawImage(img, prev.x + (dx * k) / n - w / 2, prev.y + (dy * k) / n - w / 2, w, w);
  }
  cx.restore();
  return true;
}
function drawMotes(now) {
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i], u = (now - m.t0) / 1000 / m.life;
    if (u >= 1) { motes.splice(i, 1); continue; }
    const a = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
    const x = m.x + m.vx * u, y = m.y - 22 * u + m.vy * u;
    cx.fillStyle = rgba(AMBER, a * 0.3); cx.beginPath(); cx.arc(x, y, m.r * 2.6, 0, Math.PI * 2); cx.fill();
    cx.fillStyle = rgba(PALE, a * 0.9); cx.beginPath(); cx.arc(x, y, m.r, 0, Math.PI * 2); cx.fill();
  }
  return motes.length > 0;
}

let lastFrame = 0;
function frame() {
  raf = 0;
  const now = performance.now();
  const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 1 / 60);
  lastFrame = now;
  let chasing = false;
  for (const pts of strokes.values()) if (follow(pts, now, dt)) chasing = true;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = taps.length - 1; i >= 0; i--) if (!drawTap(taps[i], now)) taps.splice(i, 1);
  for (const [id, pts] of strokes) if (!drawStroke(pts, now) && !pts.live && !chasing) strokes.delete(id);
  const moving = drawMotes(now);
  if (taps.length || strokes.size || moving) raf = requestAnimationFrame(frame);
  else { lastFrame = 0; cv.style.display = 'none'; }
}

export function startTouchLight() {
  addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const thing = e.target.closest?.(THINGS);
    let size = 60;
    if (thing) { const r = thing.getBoundingClientRect(); size = Math.min(r.width, r.height); }
    splashAt(e.clientX, e.clientY, size, { strong: !!thing });
    if (!reducedMotion()) { const pts = [{ x: e.clientX, y: e.clientY, t: performance.now() }]; pts.live = true; pts.head = { x: e.clientX, y: e.clientY }; strokes.set(e.pointerId, pts); }
  }, { passive: true, capture: true });
  addEventListener('pointermove', (e) => {
    const pts = strokes.get(e.pointerId);
    if (!pts?.live) return;
    pts.to = { x: e.clientX, y: e.clientY }; // the head follows it in frame()
    wake();
  }, { passive: true, capture: true });
  const end = (e) => { const pts = strokes.get(e.pointerId); if (pts) pts.live = false; };
  addEventListener('pointerup', end, { passive: true, capture: true });
  addEventListener('pointercancel', end, { passive: true, capture: true });
}

// The ribbon's head eases toward the finger each frame (and still arrives after you let go), so it never feels ahead
// of your hand; motes come off it now and then.
function follow(pts, now, dt) {
  const to = pts.to, head = pts.head;
  if (!to || !head) return false;
  const dx = to.x - head.x, dy = to.y - head.y, dist = Math.hypot(dx, dy);
  if (dist < 0.5) return false;
  const k = 1 - Math.exp(-FOLLOW * dt);
  head.x += dx * k; head.y += dy * k;
  const last = pts[pts.length - 1];
  const step = last ? Math.hypot(head.x - last.x, head.y - last.y) : 99;
  if (step >= 2) {
    pts.push({ x: head.x, y: head.y, t: now });
    pts.run = (pts.run ?? 0) + step;
    if (pts.run > 40 && motes.length < 20) { // now and then a mote comes off the ribbon
      pts.run = 0;
      const ex = head.x, ey = head.y;
      motes.push({ x: ex + (Math.random() - 0.5) * 14, y: ey + (Math.random() - 0.5) * 14, vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 8, r: 1.2 + Math.random() * 1.4, life: 0.8 + Math.random() * 0.5, t0: now });
    }
  }
  return true;
}
