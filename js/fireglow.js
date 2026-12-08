// The campfire's warm light (designer, 2026-12-06: the scene felt too wet and cold, the middle not warm
// enough). On the days with a campfire (Rainy, Stormy, Foggy), at layer 4, once the camera has stopped:
//   - a soft peach glow around the fire, lying on the ground (wider than tall)
//   - the same light on the underside of the sheltering canopy (Rainy and Stormy), clipped to the canopy's own outline
//     (under the shelter it's dry and warm, outside it's wet and cold)
//   - the lantern on the rug in the hollow: a smaller, steadier golden light coming out of the (unlit) picture (the hollow picture is shaded as if
//     lit from inside on the right; this gives that shading its source, so it doesn't fight the campfire)
// The light flickers a little, like a flame; it never grows (decision log: the fire doesn't get bigger).
// When a twig makes the fire flare up, the light flares with it and settles back (it follows the flame
// cutout's own flare, so nothing else has to call this). Reduce motion: a steady glow.
// Values chosen in the Campfire Glow Lab (artifact), 2026-12-06.
//
// Drawn on its own canvas between the paper scene and the curtain (#cover), blended with `screen`, at half
// resolution (the light is soft anyway). Hidden — not just transparent — whenever it isn't needed, so the
// blending never costs anything during a camera push (blends and filters made layers flicker then).
// Where things are comes from the cutouts' boxes on the page, so it follows the camera's breathing.
//
//   fireGlow() → { draw(dt, { light, small, calm }) }   called each frame by the weather (js/particles.js)

const V = {
  intensity: 0.56,
  radius: 1.5,        // × the stone ring's width × 1.245 (the lab's 360 px on a 1920 screen at 1)
  radiusSmall: 1.2,   // phones: the fire sits in the middle of the screen, so a smaller pool of light
  color: '255, 150, 110', // peach
  bounce: 0.7,        // the light under the canopy
  flicker: 0.1,       // how much it flickers
  speed: 6,           // how fast (changes per second, roughly)
  lantern: 0.45,      // the lantern's light
  lanternRadius: 7,   // × the lantern's width (a small lantern, so a wide halo; was 4.2 for a bigger one)
  lanternColor: '255, 196, 120', // golden, warmer than daylight, softer than the fire
};

const SCALE = 0.5; // canvas resolution
let cv = null, ctx = null, tmp = null, branchImg = null;
let shown = false, lastDraw = 0;
const hide = () => { if (shown && cv) { cv.style.display = 'none'; shown = false; } };
// when the weather changes to one without a fire, nothing calls draw any more: hide the last frame
function watch() { if (shown && performance.now() - lastDraw > 250) hide(); requestAnimationFrame(watch); }
function setup() {
  if (cv) return;
  const stage = document.getElementById('stage'), cover = document.getElementById('cover');
  if (!stage) return;
  cv = document.createElement('canvas');
  cv.className = 'fire-glow';
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', mixBlendMode: 'screen', display: 'none' });
  stage.insertBefore(cv, cover ?? null);
  ctx = cv.getContext('2d');
  tmp = document.createElement('canvas');
  requestAnimationFrame(watch);
}

// smooth value noise for the flicker
const rnd = Array.from({ length: 512 }, () => Math.random());
const noise = (t) => { const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); return rnd[i & 511] * (1 - s) + rnd[(i + 1) & 511] * s; };

const paperEl = (id) => document.querySelector(`#scene .paper[data-id="${id}"]`);
const visible = (el) => el && el.style.visibility !== 'hidden' && !el.classList.contains('is-gone');

export function fireGlow() {
  let on = 0, t = 0, frameNo = 0, artShown = false;
  return {
    draw(dt, { light, small, calm }) {
      setup();
      if (!cv) return;
      lastDraw = performance.now();
      const sceneEl = document.getElementById('scene');
      const sceneAlpha = !sceneEl || sceneEl.style.visibility === 'hidden' ? 0 : +(sceneEl.style.opacity || 1);
      if (!(frameNo++ % 10)) { const art = paperEl('art4'); artShown = !!art && +getComputedStyle(art).opacity > 0.9; }
      const flame = paperEl('fire_flame'), base = paperEl('fire_base');
      const active = sceneEl?.dataset.scene === 'outside' && !light && artShown && sceneAlpha > 0.02 && visible(flame) && visible(base);
      on = active ? Math.min(1, on + dt / 0.8) : Math.max(0, on - dt / 0.3);
      if (on <= 0 || light) { on = light ? 0 : on; hide(); return; }
      if (!shown) { cv.style.display = 'block'; shown = true; }

      // the canvas's own box, not innerWidth / innerHeight: on phones the browser bars slide away when
      // you swipe, the window's size changes, and the fixed stage doesn't always follow at the same moment
      // (2026-12-06 bug: swiping up on a phone moved the light). Everything is placed relative to this box.
      const cr = cv.getBoundingClientRect();
      if (!cr.width || !cr.height) return;
      const W = Math.round(cr.width * SCALE), H = Math.round(cr.height * SCALE);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const kx = W / cr.width, ky = H / cr.height;
      const px = (x) => (x - cr.left) * kx, py = (y) => (y - cr.top) * ky;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      if (!flame || !base) return;

      t += dt;
      const fr = flame.getBoundingClientRect(), br = base.getBoundingClientRect();
      // the flame cutout flares up when a twig lands (stage.js flareFire scales it up to ×1.45): follow it
      const sy = new DOMMatrixReadOnly(getComputedStyle(flame).transform).d || 1;
      const flare = Math.max(0, (sy - 1) / 0.45) * 0.6;
      const m = (calm ? 1 : 1 + V.flicker * ((noise(t * V.speed) * 2 - 1) * 0.75 + (noise(t * V.speed * 2.7 + 50) * 2 - 1) * 0.25)) + flare;
      const a = Math.max(0, V.intensity * m) * on * sceneAlpha;
      const fx = px(fr.left + fr.width / 2), fy = py(fr.top + fr.height * 0.7);
      const R = br.width * 1.245 * (small ? V.radiusSmall : V.radius) * kx * (1 + (m - 1) * 0.15);

      // under the canopy (the branch is only there on Rainy and Stormy)
      const branch = paperEl('shelter_branch');
      if (V.bounce > 0 && visible(branch)) {
        if (!branchImg) { branchImg = branch.querySelector('img'); }
        const b = branch.getBoundingClientRect();
        if (branchImg?.complete && b.width) {
          if (tmp.width !== W || tmp.height !== H) { tmp.width = W; tmp.height = H; }
          const t2 = tmp.getContext('2d');
          t2.globalCompositeOperation = 'source-over';
          t2.clearRect(0, 0, W, H);
          const uy = py(b.top + b.height * 0.8), ur = b.width * 0.55 * kx;
          const g = t2.createRadialGradient(fx, uy, 0, fx, uy, ur);
          g.addColorStop(0, `rgba(${V.color}, ${Math.min(1, V.bounce * m * on * sceneAlpha)})`);
          g.addColorStop(1, `rgba(${V.color}, 0)`);
          t2.setTransform(1, 0, 0, 0.45, 0, uy * 0.55);
          t2.fillStyle = g;
          t2.fillRect(0, -H * 4, W, H * 10);
          t2.setTransform(1, 0, 0, 1, 0, 0);
          t2.globalCompositeOperation = 'destination-in';
          t2.drawImage(branchImg, px(b.left), py(b.top), b.width * kx, b.height * ky);
          ctx.drawImage(tmp, 0, 0);
        }
      }

      // the lantern in the hollow: steady, with a very slow, small breath (a candle behind paper)
      const lan = paperEl('lantern');
      if (V.lantern > 0 && visible(lan)) {
        const l = lan.getBoundingClientRect();
        if (l.width) {
          const lm = calm ? 1 : 1 + 0.05 * Math.sin(t * 1.3) + 0.03 * (noise(t * 2 + 200) * 2 - 1);
          const lx = px(l.left + l.width / 2), ly = py(l.top + l.height * 0.62), lr = l.width * V.lanternRadius * kx;
          const la = Math.min(1, V.lantern * lm * on * sceneAlpha);
          const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
          lg.addColorStop(0, `rgba(${V.lanternColor}, ${la})`);
          lg.addColorStop(0.3, `rgba(${V.lanternColor}, ${la * 0.5})`);
          lg.addColorStop(1, `rgba(${V.lanternColor}, 0)`);
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lx, ly, lr, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // the glow around the fire
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(1, 0.72);
      const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gg.addColorStop(0, `rgba(${V.color}, ${Math.min(1, a)})`);
      gg.addColorStop(0.35, `rgba(${V.color}, ${Math.min(1, a * 0.55)})`);
      gg.addColorStop(1, `rgba(${V.color}, 0)`);
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
}
