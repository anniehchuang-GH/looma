// Creature placement tool (designer, 2026-12-09): open with #creaturetool (e.g. index.html#step=home&weather=rainy&creaturetool).
// Pick a pose, drag the creature anywhere on the screen to move it, change its size, then Copy and paste the numbers to Claude.
// The numbers go in SPOTS4_BY_WEATHER (that weather's block) in config/scenes.js: x = the middle of the picture box, y = its bottom, h = its height (world units).
// While the tool is open the creature's own behaviour is paused (js/creature.js checks window.__creatureTool).
// Dev only: nothing here is saved; reloading starts over from the numbers in config/scenes.js.

import { CREATURE_SPOTS, CREATURE_SPOTS_W, WEATHER_POSES } from '../config/scenes.js';
import { SPOT_OF } from './creature.js';
import { getState } from './state.js';
const src = (pose) => `assets/creature/web/creature_${pose}.webp`;

export function startCreatureTool() {
  window.__creatureTool = true;
  // this weather's poses, each starting where it shows today: its own spot, else the shared one, else the one it borrows
  const weather = getState().weather;
  const POSES = WEATHER_POSES[weather] ?? Object.keys(CREATURE_SPOTS.creature_fire ?? {});
  const all = CREATURE_SPOTS.creature_fire ?? {};
  const spots = {};
  for (const pose of POSES) {
    const b = CREATURE_SPOTS_W[weather]?.[pose] ?? all[pose] ?? all[SPOT_OF[pose] ?? { leaf: 'rest', leaf_light: 'rest' }[pose]] ?? all.frizzy;
    spots[pose] = { x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.h), flip: !!b.spotFlip, rot: b.spotRot ?? 0 };
  }
  const ratio = all.frizzy.w / all.frizzy.h;
  let pose = POSES[0];

  const paper = () => document.querySelector('#stage .paper[data-id="creature_fire"]');

  // a full-screen layer that takes the drag (the scene's buttons stay out of the way while the tool is open)
  const pad = document.createElement('div');
  pad.style.cssText = 'position:fixed;inset:0;z-index:900;cursor:grab;touch-action:none;';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:901;background:rgba(20,18,16,.88);color:#fff;' +
    'font:13px/1.4 system-ui,sans-serif;padding:10px 12px;border-radius:10px;max-width:min(96vw,360px);';
  panel.innerHTML = `
    <div style="font-weight:600;margin-bottom:6px">Creature placement · <span data-w></span></div>
    <label>Pose <select data-pose style="font:inherit"></select></label>
    <div style="margin:6px 0">Size <input data-size type="range" min="120" max="420" step="1" style="vertical-align:middle;width:150px">
      <span data-h></span></div>
    <div style="margin:6px 0">Rotate <input data-rot type="range" min="-45" max="45" step="1" style="vertical-align:middle;width:150px">
      <span data-rotv></span>°</div>
    <div style="opacity:.8;margin-bottom:6px">Drag anywhere to move · arrow keys nudge (Shift = 10) · + / − size · F flips · [ ] rotate</div>
    <textarea data-out readonly wrap="off" rows="8" style="white-space:pre;overflow-x:auto;width:100%;font:11px/1.35 ui-monospace,monospace;background:#111;color:#cfe;border:0;border-radius:6px;padding:6px"></textarea>
    <div style="display:flex;gap:6px;margin-top:6px">
      <button type="button" data-copy style="font:inherit;padding:4px 10px">Copy numbers</button>
      <button type="button" data-flipbtn style="font:inherit;padding:4px 10px">Flip ⇋</button>
      <button type="button" data-reset style="font:inherit;padding:4px 10px">Reset this pose</button>
      <button type="button" data-hide style="font:inherit;padding:4px 10px">Hide panel</button>
    </div>`;
  document.body.append(pad, panel);
  panel.querySelector('[data-w]').textContent = weather;
  const sel = panel.querySelector('[data-pose]');
  const size = panel.querySelector('[data-size]');
  const out = panel.querySelector('[data-out]');
  for (const p of POSES) sel.add(new Option(p, p));
  const start = JSON.parse(JSON.stringify(spots));

  function render() {
    const el = paper();
    if (!el) return;
    const s = spots[pose], w = Math.round(s.h * ratio);
    const img = el.querySelector('.paper-img');
    if (img && !img.src.endsWith(src(pose))) img.src = src(pose);
    el.style.display = '';
    Object.assign(el.style, { left: `${s.x - w / 2}px`, bottom: `${s.y}px`, width: `${w}px`, height: `${s.h}px` });
    el.dataset.spot = 'tool';
    if (img) window.gsap.set(img, { scaleX: s.flip ? -1 : 1, transformOrigin: '50% 96%' });
    el.dataset.flip = s.flip ? -1 : 1;
    el.style.rotate = s.rot ? `${s.rot}deg` : '';
    panel.querySelector('[data-rot]').value = s.rot;
    panel.querySelector('[data-rotv]').textContent = s.rot;
    size.value = s.h;
    panel.querySelector('[data-h]').textContent = s.h;
    out.value = `  ${weather}: {   // SPOTS4_BY_WEATHER\n` + POSES.map((p) => {
      const v = spots[p], moved = JSON.stringify(v) !== JSON.stringify(start[p]);
      return `    ${(p + ':').padEnd(12)}{ x: ${v.x}, y: ${v.y}, h: ${v.h}${v.flip ? ', flip: true' : ''}${v.rot ? `, rot: ${v.rot}` : ''} },${moved ? '   // changed' : ''}`;
    }).join('\n') + '\n  },';
  }
  // screen px → world units: the cutout's drawn size against its own box
  const scale = () => { const el = paper(); return el ? el.getBoundingClientRect().height / parseFloat(el.style.height) : 1; };

  let drag = null;
  pad.addEventListener('pointerdown', (e) => {
    pad.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, s: { ...spots[pose] }, k: scale() };
    pad.style.cursor = 'grabbing';
  });
  pad.addEventListener('pointermove', (e) => {
    if (!drag) return;
    spots[pose].x = Math.round(drag.s.x + (e.clientX - drag.x) / drag.k);
    spots[pose].y = Math.round(drag.s.y - (e.clientY - drag.y) / drag.k);
    render();
  });
  const end = () => { drag = null; pad.style.cursor = 'grab'; };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  pad.addEventListener('wheel', (e) => { e.preventDefault(); spots[pose].h = Math.max(80, spots[pose].h - Math.sign(e.deltaY) * 4); render(); }, { passive: false });
  size.addEventListener('input', () => { spots[pose].h = +size.value; render(); });
  panel.querySelector('[data-rot]').addEventListener('input', (e) => { spots[pose].rot = +e.target.value; render(); });
  sel.addEventListener('change', () => { pose = sel.value; render(); });
  addEventListener('keydown', (e) => {
    if (e.target === out) return;
    const step = e.shiftKey ? 10 : 2, s = spots[pose];
    const k = { ArrowLeft: () => (s.x -= step), ArrowRight: () => (s.x += step), ArrowUp: () => (s.y += step),
      ArrowDown: () => (s.y -= step), '+': () => (s.h += step), '=': () => (s.h += step), '-': () => (s.h -= step),
      f: () => (s.flip = !s.flip), F: () => (s.flip = !s.flip), '[': () => (s.rot -= 1), ']': () => (s.rot += 1) }[e.key];
    if (!k) return;
    e.preventDefault(); k(); render();
  });
  panel.querySelector('[data-copy]').addEventListener('click', async () => {
    out.select();
    try { await navigator.clipboard.writeText(out.value); } catch { document.execCommand('copy'); }
    panel.querySelector('[data-copy]').textContent = 'Copied';
    setTimeout(() => { panel.querySelector('[data-copy]').textContent = 'Copy numbers'; }, 1200);
  });
  panel.querySelector('[data-flipbtn]').addEventListener('click', () => { spots[pose].flip = !spots[pose].flip; render(); });
  panel.querySelector('[data-reset]').addEventListener('click', () => { spots[pose] = { ...start[pose] }; render(); });
  panel.querySelector('[data-hide]').addEventListener('click', () => {
    const hidden = out.style.display === 'none';
    for (const n of panel.querySelectorAll('label, div:not(:last-child), textarea')) n.style.display = hidden ? '' : 'none';
    panel.querySelector('[data-hide]').textContent = hidden ? 'Hide panel' : 'Show panel';
  });

  // wait for the creature to be on the stage (after the push in)
  const wait = setInterval(() => { if (paper()) { clearInterval(wait); render(); } }, 300);
}
