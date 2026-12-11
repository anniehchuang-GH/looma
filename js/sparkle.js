// Sparkle: marks the objects you can tap (decision log, "主畫面：可互動的物件" → Sparkle).
// A straight port of the designer's Sparkle Lab, so it looks exactly like what was tuned there:
// four-pointed stars with a soft glow and a white centre.
//   twinkle – stars light up and fade at random spots around the object, then reappear somewhere else
//   rise    – stars drift up slowly and fade
//
// Settings copied from the lab ("Copy settings"), sizes in CSS px on screen as in the lab:
//   objects (12/6, tuned on basket_a): {"effect":"twinkle","size":13,"count":5,"rhythm_s":6,"spread_px":110,"brightness":1,"color":"#fff6dc","glow":true}
//   earlier, on a flower (12/5):       {"effect":"rise","size":8,"count":4,"rhythm_s":5.2,"spread_px":60,...}  → preset objectRise
//   twig (12/6):                       {"effect":"rise","size":5.5,"count":2,"rhythm_s":2,"spread_px":140,"brightness":1,"color":"#ffd2bd","glow":true}
//
// Size follows the object: the lab shows one prop very large (the basket about 400px tall, the twig about 78px),
// while in the scene the same object is much smaller (and smaller again on a phone). Lab px values are scaled by
// (object height on screen ÷ refHeight) × SCALE, so the sparkle keeps the same size *relative to the object* as in the lab.
// SCALE = 1.5: chosen by the designer on the object preview page (12/6).
export const SCALE = 1.5;
//
// Used by js/hotspots.js: one layer over the whole screen, each tappable object added with add().

export const PRESETS = {
  // 2026-12-06 (designer): the stars wandered too far from the object (the basket's went off it), so it was hard
  // to tell which one sparkled. Tighter (radius 110 → 72) and filling in toward the middle (inner 0.35 → 0.15);
  // 60 / 0.1 was a little too crowded.
  object: { effect: 'twinkle', size: 13, count: 5, interval: 6, radius: 72, inner: 0.15, bright: 1, color: '#fff6dc', glow: true, refHeight: 400 },
  // (2026-12-07: no more "picked" sparkle. Once a task is promised the object has no effect at all; its paper bird
  // shows the promise, js/birds.js. One state left: warm white when it can be tapped.)
  // today's star at night (js/endday.js, 2026-12-10): the same twinkle as the objects, but the star is white paper, so
  // stars landing on it vanish; they sit further out, around its edges and on the night sky (inner 0.15 → 0.55, radius 72 → 120)
  nightStar: { effect: 'twinkle', size: 13, count: 5, interval: 6, radius: 120, inner: 0.55, bright: 1, color: '#fff6dc', glow: true, refHeight: 400 },
  objectRise: { effect: 'rise', size: 8, count: 4, interval: 5.2, radius: 60, bright: 1, color: '#fff6dc', glow: true, refHeight: 400 },
  // twig, 2026-12-07 (designer: too many, and they flew too high): count 2 → 1.2, and they rise about half as
  // far (lift 0.5: slower, same life). The 5 px floor (MIN_SIZE) is for the object stars only.
  twig: { effect: 'rise', size: 5.5, count: 1.2, interval: 2, radius: 140, bright: 1, color: '#ffd2bd', glow: true, flat: 0.5, refHeight: 78, lift: 0.5 },
};

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const rnd = (a, b) => a + Math.random() * (b - a);

// One four-pointed star (same shape and glow as the lab).
function star(cx, x, y, s, a, rot, color, glow, body = color) {
  if (a <= 0 || s <= 0) return;
  const [r, g, b] = hex(color);
  cx.save();
  cx.translate(x, y);
  cx.rotate(rot);
  if (glow) {
    const gr = cx.createRadialGradient(0, 0, 0, 0, 0, s * 2.4);
    gr.addColorStop(0, `rgba(${r},${g},${b},${0.5 * a})`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    cx.fillStyle = gr;
    cx.beginPath();
    cx.arc(0, 0, s * 2.4, 0, 7);
    cx.fill();
  }
  const arm = (L, w) => {
    cx.beginPath();
    cx.moveTo(0, -L);
    cx.quadraticCurveTo(w, -w, L, 0);
    cx.quadraticCurveTo(w, w, 0, L);
    cx.quadraticCurveTo(-w, w, -L, 0);
    cx.quadraticCurveTo(-w, -w, 0, -L);
    cx.fill();
  };
  const [br, bg, bb] = hex(body); // the star itself (a preset can make it lighter than its glow)
  cx.fillStyle = `rgba(${br},${bg},${bb},${a})`;
  arm(s, s * 0.2);
  cx.fillStyle = `rgba(255,255,255,${a})`;
  cx.beginPath();
  cx.arc(0, 0, s * 0.18, 0, 7);
  cx.fill();
  cx.restore();
}

// A canvas laid over an area; objects inside it get sparkles.
//   const layer = createSparkleLayer(canvas, host)
//   layer.add(el, { preset: 'object' | 'twig', anchor: [fx, fy] })  // anchor = point on el, 0–1
//   layer.remove(el); layer.setDim(true)  // resting day: about a third as bright
export function createSparkleLayer(canvas, host = canvas.parentElement) {
  const cx = canvas.getContext('2d');
  const targets = new Map();
  let bursts = [], dirty = false;
  let W = 0, H = 0, dim = false, last = performance.now(), running = true, time = 0, mult = SCALE;
  let boost = 1; // star size only (phones: a little larger, without spreading them further out)
  // "Look here" (feedback 2026-12-07: in screenshots the sparkles were hard to spot, and the hint says to tap
  // one): until the first tap, the object stars are a little larger (never under ATTN_MIN px) and a little more
  // frequent, same count. After that they go back to the lab-tuned values. Twinkle objects only (not the twigs).
  // Toned down the same night (designer: with the 5 px floor it was too much, too busy): was size ×1.6, +2 stars,
  // twice as frequent, 7 px floor.
  let attn = false;
  const ATTN = { size: 1.2, more: 0, pace: 0.8 }, ATTN_MIN = 6;
  // A floor on star size at all times (designer, 2026-12-07): scaled to the object, the mailbox's stars came out
  // about 4 px on a computer, too small to notice. CSS px, before the twinkle's own grow / shrink.
  const MIN_SIZE = 5;
  // Twinkle: a random spot around the object (same distribution as the lab)
  const spot = (S) => {
    const inner = S.inner ?? 0.35;
    const a = rnd(0, Math.PI * 2), r = inner + (1 - inner) * Math.sqrt(Math.random());   // in units of the radius
    return { ox: Math.cos(a) * r, oy: Math.sin(a) * r * (S.flat ?? 1) };
  };

  function size() {
    const r = host.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(size).observe(host);
  size();

  function head(t) {
    const hr = host.getBoundingClientRect(), er = t.el.getBoundingClientRect();
    return { x: er.left - hr.left + er.width * t.anchor[0], y: er.top - hr.top + er.height * t.anchor[1],
      k: (t.s.refHeight ? er.height / t.s.refHeight : 1) * mult };
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    // nothing to draw (and nothing left from last frame): leave the canvas alone
    if (!targets.size && !bursts.length) {
      if (dirty) { cx.clearRect(0, 0, W, H); dirty = false; }
      requestAnimationFrame(frame);
      return;
    }
    dirty = true;
    cx.clearRect(0, 0, W, H);
    // sparks from the fire: thrown up, slowed by the air, falling back a little as they fade
    bursts = bursts.filter((p) => (p.life += dt) < p.max);
    for (const p of bursts) {
      p.vy += 140 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.2 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const k = 1 - p.life / p.max;
      star(cx, p.x, p.y, p.size * (0.5 + 0.5 * k), k * k, p.life * 3, p.color, true);
    }
    for (const t of targets.values()) {
      const h = head(t), S = { ...t.s, size: t.s.size * h.k * boost, radius: t.s.radius * h.k }, flat = S.flat ?? 1, A = S.bright * (dim && !t.keepBright ? 0.3 : 1);
      if (S.effect === 'twinkle') S.size = Math.max(S.size, MIN_SIZE); // objects only; the twigs keep their lab size
      if (attn && S.effect === 'twinkle') {
        S.size = Math.max(S.size * ATTN.size, ATTN_MIN);
        S.count += ATTN.more;
        S.interval *= ATTN.pace;
      }
      if (reduced()) {
        // Still stars instead of moving ones
        [[-0.6, -0.5], [0.7, -0.2], [-0.1, 0.7]].slice(0, Math.min(S.count, 3)).forEach(([u, v]) =>
          star(cx, h.x + u * S.radius * 0.7, h.y + v * S.radius * 0.7 * flat, S.size, A * 0.85, 0, S.color, S.glow, S.body ?? S.color));
        continue;
      }
      if (S.effect === 'twinkle') {
        if (!t.parts) t.parts = [];
        while (t.parts.length < S.count) t.parts.push({ ...spot(S), start: time + rnd(0, S.interval), dur: S.interval * 0.45, rot: rnd(0, 1) });
        if (t.parts.length > S.count) t.parts = t.parts.filter((p, i) => i < S.count || (time >= p.start && time <= p.start + p.dur)); // back from "look here": extras finish, then go
        for (const p of t.parts) {
          if (time > p.start + p.dur) Object.assign(p, spot(S), { start: time + rnd(0.3, 1.1) * S.interval, dur: S.interval * 0.45, rot: rnd(0, 1) });
          if (time >= p.start) {
            const k = Math.sin((Math.PI * (time - p.start)) / p.dur);
            star(cx, h.x + p.ox * S.radius, h.y + p.oy * S.radius, S.size * (0.4 + 0.6 * k), A * k, p.rot, S.color, S.glow, S.body ?? S.color);
          }
        }
        continue;
      }
      if (Math.random() < (dt * S.count) / S.interval * 1.4) {
        t.parts.push({ x: h.x + rnd(-0.5, 0.5) * S.radius, y: h.y + rnd(-0.3, 0.3) * S.radius * flat,
          vx: rnd(-6, 6) * h.k, vy: -rnd(18, 38) * h.k * (S.lift ?? 1), life: 0, max: S.interval * 1.2 });
      }
      t.parts = t.parts.filter((p) => (p.life += dt) < p.max);
      for (const p of t.parts) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        const k = Math.sin((Math.PI * p.life) / p.max);
        star(cx, p.x, p.y, S.size * 0.65 * (0.5 + 0.5 * k), A * k, p.life, S.color, S.glow, S.body ?? S.color);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    add(el, { preset = 'object', anchor = [0.5, 0.35], keepBright = false } = {}) {
      targets.set(el, { el, s: PRESETS[preset], anchor, keepBright, parts: [] });
    },
    remove(el) { targets.delete(el); },
    clear() { targets.clear(); },
    setDim(v) { dim = v; },
    // a quick spray of warm sparks from a point (the fire taking a twig); size in CSS px.
    // Not in the lab: tuned by eye, colour from the twig preset's warm range.
    burst(x, y, { count = 12, size = 6, speed = 150, color = '#ffc489' } = {}) {
      if (reduced()) return;
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + rnd(-0.9, 0.9);
        const v = speed * rnd(0.45, 1);
        bursts.push({ x: x + rnd(-0.3, 0.3) * size * 3, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          size: size * rnd(0.6, 1.1), life: 0, max: rnd(0.6, 1.1), color });
      }
    },
    setScale(v) { mult = v; },   // testing: overrides SCALE
    setSizeBoost(v) { boost = v; },
    setAttention(v) { attn = !!v; },
    stop() { running = false; },
  };
}
