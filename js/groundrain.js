// Rain reaching the ground (decision log, 2026-12-06 wet ground): on layer 4 (outside the hollow), once the
// camera has stopped, drops land on the grass slopes and the tree — splashes on the ground and on the tree's
// upward edges, spatter, a darker wet spot and a run of water on the bark's sides — and water drips from a
// few fixed points (leaf edges, the branch, the arch). Inside the no-rain zone under the tree nothing shows.
// Ported from test-wet.html, where the designer tuned it; values in config/wetground.js (world units).
//
// Drawn on the front canvas (over the UI, like the near rain), so it thins out over the card.
// Where things are comes from the paper cutouts on the page (their boxes are their world rectangles), so the
// marks follow the camera's breathing exactly; nothing here knows how the camera works.
// Off with Reduce motion. Lighter on phones.
//
//   groundRain(weatherId) → { draw(ctx, dt, { light, overCard, small, calm }) } or null
//   light: the camera is pushing (nothing is drawn, and what was there is dropped)
//   shakeCanopy(list)  Rainy's branch rustled (js/rustle.js): a burst of drops falls from its canopy.
//                      list: [{ x, y, vx, vy, delay }] in world units (y up), seconds

import wet from '../config/wetground.js';
import { scenes } from '../config/scenes.js';
import { weathers } from '../config/weathers.js';
import { sheltered, onCanopy, shelterDrips, canopyCatchWorld } from './shelter.js';

const SCENE = 'outside';
const FLOORS = [{ id: 'floor_back', ground: 'back' }, { id: 'floor_front', ground: 'front' }]; // back to front
const TREE = 'art4';
const spec = (id) => (scenes[SCENE].extra ?? []).find((l) => l.id === id);
// the paper clouds hanging in front of the tree (2026-12-06, designer: the clouds aren't touched by the rain)
const CLOUDS = (scenes[SCENE].extra ?? []).filter((l) => l.ownString).map((l) => l.id);
const rand = (a, b) => a + Math.random() * (b - a);

// drops shaken off the lowered branch, waiting for the next frame (dropped if the ground rain isn't showing)
let shakeQueue = [];
export function shakeCanopy(list) {
  shakeQueue = shakeQueue.concat(list).slice(-80);
}

// ---------- the ground and the tree, measured once from the pictures (only their transparency) ----------
let geo = null;
let geoLoading = null;
// `scale`: read a smaller copy. 2026-12-07 performance pass: reading the tree (2752 × 1536) held up the page for
// ~1 s on a phone-speed CPU right as the planet fades in; the picture was decoded again on the page's own thread
// to be read. Now it's decoded and shrunk off that thread (createImageBitmap from the file), and only the small
// copy is read. Only the outlines are needed (the tree was sampled at half size anyway).
async function pixels(src, scale = 1) {
  let pic, w, h;
  try {
    const probe = new Image(); // its size (loading reads the header; it isn't decoded unless drawn)
    probe.src = src;
    await new Promise((ok, no) => { probe.onload = ok; probe.onerror = no; if (probe.complete && probe.naturalWidth) ok(); });
    w = Math.ceil(probe.naturalWidth * scale); h = Math.ceil(probe.naturalHeight * scale);
    const blob = await (await fetch(src)).blob();
    pic = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
  } catch {
    pic = new Image(); // older browsers: the old way
    pic.src = src;
    await pic.decode();
    w = Math.ceil(pic.naturalWidth * scale); h = Math.ceil(pic.naturalHeight * scale);
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(pic, 0, 0, w, h);
  pic.close?.();
  const d = x.getImageData(0, 0, c.width, c.height);
  c.width = c.height = 0;
  return d;
}
function loadGeo() {
  if (geo || geoLoading) return;
  geoLoading = (async () => {
    const floors = [];
    for (const f of FLOORS) {
      const L = spec(f.id);
      const d = await pixels(`assets/${L.image}.webp`); // the dry picture: same outline as the wet ones
      const top = new Int32Array(d.width).fill(d.height);
      for (let x = 0; x < d.width; x++) {
        for (let y = 0; y < d.height; y++) if (d.data[(y * d.width + x) * 4 + 3] >= 128) { top[x] = y; break; }
      }
      floors.push({ ...f, L, w: d.width, h: d.height, top });
    }
    // the tree: its transparency at half size, and its upward edges (opaque with sky just above)
    const T = spec(TREE);
    const d = await pixels(`assets/placeholder/${T.image}.webp`, 0.5); // read at half size directly
    const aw = d.width, ah = d.height;
    const alpha = new Uint8Array(aw * ah);
    for (let i = 0; i < aw * ah; i++) alpha[i] = d.data[i * 4 + 3];
    const tops = [], cols = [];
    const GAP = 2;
    for (let x = 0; x < aw; x++) {
      const col = [];
      for (let y = GAP; y < ah; y++) {
        if (alpha[y * aw + x] >= 128 && alpha[(y - GAP) * aw + x] < 128) {
          const wy = T.y + T.h - ((y + 0.5) / ah) * T.h;
          tops.push(T.x - T.w / 2 + ((x + 0.5) / aw) * T.w, wy);
          col.push(wy);
        }
      }
      cols.push(col);
    }
    // the hanging paper clouds (their transparency, quarter size): nothing lands where they cover the tree
    const clouds = {};
    for (const id of CLOUDS) {
      const C = spec(id), cd = await pixels(`assets/${C.image}.webp`, 0.25); // read at quarter size directly
      const cw = cd.width, ch = cd.height, ca = new Uint8Array(cw * ch);
      for (let i = 0; i < cw * ch; i++) ca[i] = cd.data[i * 4 + 3];
      clouds[id] = { aw: cw, ah: ch, alpha: ca };
    }
    geo = { floors, tree: { L: T, aw, ah, alpha, tops: new Float32Array(tops), cols }, clouds };
  })().catch(() => { geoLoading = null; });
}

const crestAt = (f, x) => {
  const u = (x - (f.L.x - f.L.w / 2)) / f.L.w;
  if (u < 0 || u >= 1) return null;
  const t = f.top[Math.floor(u * f.w)];
  return t >= f.h ? null : f.L.y + f.L.h - t * (f.L.h / f.h);
};
const treeAlpha = (x, y) => {
  const t = geo.tree, L = t.L;
  const u = (x - (L.x - L.w / 2)) / L.w, v = (L.y + L.h - y) / L.h;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return 0;
  return t.alpha[Math.floor(v * t.ah) * t.aw + Math.floor(u * t.aw)];
};
const zone = wet.zones?.[SCENE];
const inZone = (x, y) => {
  if (!zone || !zone.w || !zone.h) return false;
  const dx = (x - zone.x) / (zone.w / 2), dy = (y - zone.y) / (zone.h / 2);
  return dx * dx + dy * dy <= 1;
};

// ---------- where the cutouts are on screen ----------
// A cutout's box is its world rectangle (x − w/2 … x + w/2, y … y + h), so world → screen is a straight
// scale of that box. Ground marks use the front floor's box, tree marks the tree picture's.
const paperEl = (id) => document.querySelector(`#scene .paper[data-id="${id}"]`);
function mapping(id) {
  const el = paperEl(id), L = spec(id);
  if (!el || !L) return null;
  const r = el.getBoundingClientRect();
  if (!r.width) return null;
  const k = r.width / L.w, ky = r.height / L.h;
  return { el, L, r, k, ky, x0: L.x - L.w / 2 };
}
const sx = (m, x) => m.r.left + (x - m.x0) * m.k;
const sy = (m, y) => m.r.bottom - (y - m.L.y) * m.ky;

// ---------- the effect ----------
export function groundRain(weatherId) {
  const fx = wet.fx?.[weatherId];
  if (!fx) return null;
  const points = wet.drips?.[weatherId]?.[SCENE] ?? [];
  // the front canvas is above the day's dimming, so the marks are dimmed here to match the scene
  const dim = 1 - (weathers.find((w) => w.id === weatherId)?.dim ?? 0);
  const rgbCache = new Map();
  const rgb = (hex) => {
    if (!rgbCache.has(hex)) {
      const n = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * dim));
      rgbCache.set(hex, n.join(', '));
    }
    return rgbCache.get(hex);
  };
  const rgba = (hex, a) => `rgba(${rgb(hex)}, ${Math.max(0, Math.min(1, a))})`;

  let drops = [], splashes = [], bits = [], spats = [], trickles = [], wets = [], dripState = [], shook = [];
  let acc = 0, on = 0, frameNo = 0, artShown = false;
  const reset = () => { drops = []; splashes = []; bits = []; spats = []; trickles = []; wets = []; dripState = []; shook = []; acc = 0; };

  // where a drop at x lands on the ground: a visible spot on one of the slopes, not behind the tree
  function landing(x, box, maxY = Infinity, forceFront = null) {
    const ok = geo.floors.filter((f) => crestAt(f, x) !== null);
    if (!ok.length) return null;
    const front = ok.filter((f) => f.ground === 'front'), back = ok.filter((f) => f.ground === 'back');
    const order = (forceFront ?? Math.random() < fx.frontBias) ? [...front, ...back] : [...back, ...front];
    for (const f of order) {
      const top = Math.min(crestAt(f, x), maxY);
      let low = box.y0; // the slopes in front hide the lower part of this one
      for (const g of geo.floors.slice(geo.floors.indexOf(f) + 1)) { const c = crestAt(g, x); if (c !== null && c > low) low = c; }
      if (top - low < 2) continue;
      for (let tries = 0; tries < 4; tries++) {
        const u = Math.random(), y = top - (top - low) * u;
        if (inZone(x, y) || treeAlpha(x, y) > 100) continue;
        return { x, y, kind: 'ground', scale: (f.ground === 'back' ? fx.backScale : 1) * (1 + fx.nearGrow * u) };
      }
    }
    return null;
  }
  function treeLanding(box, onTop) {
    const t = geo.tree, L = t.L;
    for (let tries = 0; tries < 12; tries++) {
      let x, y;
      if (onTop) {
        const n = t.tops.length / 2;
        if (!n) return null;
        const i = Math.floor(Math.random() * n);
        x = t.tops[i * 2]; y = t.tops[i * 2 + 1];
      } else {
        x = rand(L.x - L.w / 2, L.x + L.w / 2); y = rand(L.y, L.y + L.h);
        if (treeAlpha(x, y) < 200) continue;
      }
      if (x < box.x0 || x > box.x1 || y < box.y0 || y > box.y1 || inZone(x, y)) continue;
      return { x, y, scale: 1 + (Math.random() - 0.5) * 0.3, kind: onTop ? 'top' : 'bark' };
    }
    return null;
  }
  function treeTopBelow(x, y0) {
    const t = geo.tree, L = t.L;
    const col = t.cols[Math.floor(((x - (L.x - L.w / 2)) / L.w) * t.aw)];
    if (!col) return null;
    let best = null;
    for (const y of col) if (y < y0 && (best === null || y > best) && !inZone(x, y)) best = y;
    return best;
  }
  function barkBelow(x, y, max) {
    const step = (geo.tree.L.h / geo.tree.ah) * 1.5;
    let d = 0;
    while (d < max && treeAlpha(x, y - d - step) >= 200 && !inZone(x, y - d - step)) d += step;
    return d;
  }
  function addSplash(x, y, s, tree, maxSplash) {
    if (splashes.length >= maxSplash) return;
    splashes.push({ x, y, s, t: 0, tree });
    if (Math.random() < fx.dropChance) {
      for (let n = 0; n < fx.dropCount; n++) {
        const up = Math.sqrt(2 * fx.gravity * fx.dropHeight * s) * rand(0.6, 1.2);
        bits.push({ x, y, vx: (Math.random() - 0.5) * up * 0.8 + fx.slant * up * 0.6, vy: up, s, y0: y, tree });
      }
    }
  }
  function barkHit(at) {
    if (wets.length < 120 && fx.wetAlpha > 0) wets.push({ x: at.x, y: at.y, s: at.scale, t: 0, dur: fx.wetDur * rand(0.7, 1.3) });
    if (spats.length < 300) {
      for (let n = 0; n < fx.spatN; n++) {
        const ang = Math.PI * rand(0.1, 0.45), sp = fx.spatDist * rand(4, 8), side = Math.random() < 0.5 ? -1 : 1;
        spats.push({ x: at.x, y: at.y, vx: Math.cos(ang) * sp * side + fx.slant * sp, vy: Math.sin(ang) * sp * 0.6, t: 0, life: rand(0.12, 0.22), s: at.scale });
      }
    }
    if (Math.random() < fx.trickle && trickles.length < 60) {
      const len = barkBelow(at.x, at.y, fx.trickleLen * rand(0.6, 1.4));
      if (len > 3) trickles.push({ x: at.x, y: at.y, len, t: 0, dur: fx.trickleDur * rand(0.7, 1.3) });
    }
  }

  return {
    draw(ctx, dt, { light, overCard, small, calm }) {
      if (calm) return;
      if (!geo) { loadGeo(); return; }
      const sceneEl = document.getElementById('scene');
      const sceneId = sceneEl?.dataset.scene;
      // the whole world fades out on "Start over" (stage.js hideScene: autoAlpha on #scene); the rain on the
      // ground goes with it. An inline style, so reading it every frame costs nothing.
      const sceneAlpha = !sceneEl || sceneEl.style.visibility === 'hidden' ? 0 : +(sceneEl.style.opacity || 1);
      // the tree picture fades in when the camera stops at layer 4; checked every 10th frame (reading styles costs)
      if (!(frameNo++ % 10)) {
        const art = paperEl(TREE);
        artShown = !!art && +getComputedStyle(art).opacity > 0.9;
      }
      const active = sceneId === SCENE && !light && artShown && sceneAlpha > 0.02;
      if (!active) { shakeQueue = []; if (on) { on = 0; reset(); } return; }
      on = Math.min(1, on + dt / 0.8); // eases in after arriving
      const vis = on * sceneAlpha; // and fades out with the world
      const mf = mapping('floor_front'), mt = mapping(TREE);
      if (!mf || !mt) return;
      const W = innerWidth, H = innerHeight;
      const box = { // what's on screen, in world units (the floor's plane)
        x0: mf.x0 + (0 - mf.r.left) / mf.k, x1: mf.x0 + (W - mf.r.left) / mf.k,
        y0: mf.L.y + (mf.r.bottom - H) / mf.ky, y1: mf.L.y + (mf.r.bottom - 0) / mf.ky,
      };
      const rate = small ? (fx.smallRate ?? fx.rate * 0.5) : fx.rate, maxSplash = Math.round(fx.maxSplash * (small ? 0.6 : 1));
      // where the hanging clouds are this frame (the ones on screen)
      const cloudBoxes = [];
      for (const id of CLOUDS) {
        const el = paperEl(id), mask = geo.clouds[id];
        if (!el || !mask || el.style.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width) cloudBoxes.push({ r, mask });
      }
      const underCloud = (X, Y) => cloudBoxes.some(({ r, mask }) => {
        const u = (X - r.left) / r.width, v = (Y - r.top) / r.height;
        return u >= 0 && u < 1 && v >= 0 && v < 1 && mask.alpha[Math.floor(v * mask.ah) * mask.aw + Math.floor(u * mask.aw)] >= 128;
      });

      // ---- move ----
      acc += rate * dt * ((box.x1 - box.x0) / 1000);
      while (acc >= 1) {
        acc--;
        let at = Math.random() < fx.treeShare ? treeLanding(box, Math.random() < fx.topShare) : landing(rand(box.x0, box.x1), box);
        if (!at) continue;
        // Rainy: nothing lands under the lowered branch's canopy (js/shelter.js). A drop that would have
        // reached the ground (or the tree behind the canopy) there lands on the canopy's face instead,
        // between its top edge and the catch line, with the same splash as on the tree's upward edges:
        // the canopy catches the rain (designer, 2026-12-06).
        const am = at.kind === 'ground' ? mf : mt;
        let X = sx(am, at.x), Y = sy(am, at.y);
        if (sheltered(X, Y) || (at.kind !== 'ground' && onCanopy(X, Y))) {
          const tx = mt.x0 + (X - mt.r.left) / mt.k, ty = canopyCatchWorld(tx, Math.random()); // the same spot on the tree's plane
          if (ty === null) continue;
          at = { x: tx, y: ty, kind: 'top', scale: 1 + (Math.random() - 0.5) * 0.3 };
          X = sx(mt, tx); Y = sy(mt, ty);
        }
        if (underCloud(X, Y)) continue; // the clouds stay dry
        const fall = fx.visFall * rand(0.7, 1.3);
        drops.push({ at, d: fall, d0: fall, v: (fx.screenSpeed ?? fx.speed) * rand(0.85, 1.15) });
      }
      // screenSpeed: v is in screen px/s (same as the near rain), turned into the landing plane's world units
      for (const d of drops) d.d -= (fx.screenSpeed ? d.v / (d.at.kind === 'ground' ? mf : mt).k : d.v) * dt;
      drops = drops.filter((d) => {
        if (d.d > 0) return true;
        if (d.at.kind === 'bark') barkHit(d.at);
        else addSplash(d.at.x, d.at.y, d.at.scale * (d.at.kind === 'top' ? fx.treeRing : 1), d.at.kind === 'top', maxSplash);
        return false;
      });
      for (const s of splashes) s.t += dt;
      splashes = splashes.filter((s) => s.t < fx.dur);
      for (const b of bits) { b.vy -= fx.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
      bits = bits.filter((b) => b.y >= b.y0 - 2);
      for (const s of spats) { s.t += dt; s.vy -= fx.gravity * 0.5 * dt; s.x += s.vx * dt; s.y += s.vy * dt; }
      spats = spats.filter((s) => s.t < s.life);
      for (const t of trickles) t.t += dt;
      trickles = trickles.filter((t) => t.t < t.dur);
      for (const w of wets) w.t += dt;
      wets = wets.filter((w) => w.t < w.dur);
      // drips: grow at the point, fall, land on a root or the ground below
      // (plus, on Rainy, the lowered branch's canopy once it has landed: js/shelter.js; `own` = not hidden by the no-rain zone)
      const pts = points.concat(shelterDrips());
      while (dripState.length < pts.length) dripState.push({ phase: 'wait', wait: rand(fx.dripMin, Math.max(fx.dripMin, fx.dripMax)), r: 0 });
      if (fx.dripOn) {
        pts.forEach((p, i) => {
          const D = dripState[i];
          // the tree's own drip points under the lowered canopy stay dry (Rainy, js/shelter.js)
          if (!p.own && D.phase === 'wait' && (sheltered(sx(mt, p.x), sy(mt, p.y)) || onCanopy(sx(mt, p.x), sy(mt, p.y)))) { D.wait = Math.max(D.wait, 0.5); return; }
          if (D.phase === 'wait') { D.wait -= dt; if (D.wait <= 0) { D.phase = 'grow'; D.g = 0; } }
          else if (D.phase === 'grow') {
            D.g += dt;
            D.r = fx.dripSize * Math.min(1, fx.dripGrow ? D.g / fx.dripGrow : 1);
            if (D.g >= fx.dripGrow) {
              D.phase = 'fall'; D.y = p.y; D.vy = 0;
              D.land = landing(p.x, box, p.y - fx.dripSize * 2, true);
              const top = treeTopBelow(p.x, p.y - fx.dripSize * 2);
              if (top !== null && (!D.land || top > D.land.y)) D.land = { y: top, scale: fx.treeRing, tree: true };
            }
          } else {
            D.vy += fx.gravity * dt; D.y -= D.vy * dt;
            const ly = D.land ? D.land.y : box.y0 - 50;
            if (D.y <= ly) {
              if (D.land && fx.dripSplash) addSplash(p.x, ly, D.land.scale * 0.8, !!D.land.tree, maxSplash);
              Object.assign(D, { phase: 'wait', r: 0, wait: rand(fx.dripMin, Math.max(fx.dripMin, fx.dripMax)) });
            }
          }
        });
      }

      // drops shaken off the branch (js/rustle.js): flung a little, then they fall like drips and splash below
      const dsz = fx.dripSize ?? 3;
      for (const q of shakeQueue) {
        const land = landing(q.x, box, q.y - dsz * 2, true);
        const top = treeTopBelow(q.x, q.y - dsz * 2);
        shook.push({ ...q, r: dsz * rand(0.9, 1.4), land: top !== null && (!land || top > land.y) ? { y: top, scale: fx.treeRing, tree: true } : land });
      }
      shakeQueue = [];
      for (const d of shook) {
        if (d.delay > 0) { d.delay -= dt; continue; }
        d.vy -= fx.gravity * dt; d.y += d.vy * dt;
        // the day's wind carries them like the rain: the same slant as the rain's streaks (Stormy leans hard,
        // Rainy barely; designer, 2026-12-07), on top of how they were flung off
        d.x += (d.vx + (fx.slant ?? 0) * Math.max(0, -d.vy) * 0.8) * dt;
      }
      shook = shook.filter((d) => {
        if (d.delay > 0) return true;
        const ly = d.land ? d.land.y : box.y0 - 50;
        if (d.y > ly) return true;
        if (d.land && fx.dripSplash !== false) addSplash(d.x, ly, (d.land.scale ?? 1) * 0.9, !!d.land.tree, maxSplash);
        return false;
      });

      // ---- draw ---- (ground marks on the floor's plane, tree marks on the tree's)
      const m = (tree) => (tree ? mt : mf);
      // nothing shows where a hanging cloud is in front (they may still be swinging in when a drop is sent)
      const fade = (x, y) => (underCloud(x, y) ? 0 : vis * overCard(x, y, 24, 0));
      ctx.save();
      ctx.lineCap = 'round';
      // on the bark: wet spots, then runs of water
      for (const w of wets) {
        if (inZone(w.x, w.y)) continue;
        const u = w.t / w.dur, X = sx(mt, w.x), Y = sy(mt, w.y);
        const a = fx.wetAlpha * (u < 0.1 ? u / 0.1 : 1 - (u - 0.1) / 0.9) * fade(X, Y);
        const r = Math.max(1, fx.wetSize * w.s * mt.k * (0.8 + 0.4 * Math.min(1, u * 4)));
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, r);
        g.addColorStop(0, rgba(fx.wetColor, a)); g.addColorStop(1, rgba(fx.wetColor, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(X, Y, r, r * 1.25, 0, 0, Math.PI * 2); ctx.fill();
      }
      for (const t of trickles) {
        const u = t.t / t.dur, grow = Math.min(1, u / 0.45), f = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
        const X = sx(mt, t.x), Y0 = sy(mt, t.y), Y1 = sy(mt, t.y - t.len * grow), a = fx.trickleAlpha * f * fade(X, Y0);
        ctx.strokeStyle = rgba(fx.trickleColor, a); ctx.lineWidth = Math.max(0.5, fx.trickleWidth * mt.k);
        ctx.beginPath(); ctx.moveTo(X, Y0); ctx.lineTo(X, Y1); ctx.stroke();
        ctx.fillStyle = rgba(fx.trickleColor, a * 1.3);
        ctx.beginPath(); ctx.arc(X, Y1, Math.max(0.6, fx.trickleWidth * 0.9 * mt.k), 0, Math.PI * 2); ctx.fill();
      }
      // streaks: only the last part of the fall, cut where they would cross the no-rain zone
      for (const d of drops) {
        const tree = d.at.kind !== 'ground', mm = m(tree);
        const y = d.at.y + d.d, x = d.at.x - fx.slant * d.d;
        if (inZone(x, y)) continue;
        let len = Math.min(fx.len, d.d0 - d.d + fx.len) * d.at.scale;
        for (let s = 1; s <= 8; s++) { const f = (len * s) / 8; if (inZone(x - fx.slant * f, y + f)) { len = (len * (s - 1)) / 8; break; } }
        if (len <= 0) continue;
        const X = sx(mm, x), Y = sy(mm, y);
        const a = fx.alpha * Math.min(1, (d.d0 - d.d) / (d.d0 * 0.35)) * fade(X, Y);
        ctx.strokeStyle = rgba(fx.color, a); ctx.lineWidth = Math.max(0.5, fx.width * d.at.scale * mm.k);
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(sx(mm, x - fx.slant * len), sy(mm, y + len)); ctx.stroke();
      }
      for (const s of splashes) {
        if (inZone(s.x, s.y)) continue;
        const mm = m(s.tree), t = s.t / fx.dur, ease = 1 - (1 - t) * (1 - t);
        const r = Math.max(0.5, (fx.r0 + (fx.r1 - fx.r0) * ease) * s.s * mm.k);
        const X = sx(mm, s.x), Y = sy(mm, s.y);
        ctx.strokeStyle = rgba(s.tree ? fx.treeRingColor : fx.color, (s.tree ? fx.treeRingAlpha : fx.ringAlpha) * Math.pow(1 - t, 1.4) * fade(X, Y));
        ctx.lineWidth = Math.max(0.5, fx.ringWidth * s.s * mm.k);
        ctx.beginPath(); ctx.ellipse(X + fx.slant * r * 0.4, Y, r, Math.max(0.5, r * fx.flat), 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (const b of bits) {
        if (inZone(b.x, b.y)) continue;
        const mm = m(b.tree), X = sx(mm, b.x), Y = sy(mm, b.y);
        ctx.fillStyle = rgba(fx.color, Math.min(1, fx.ringAlpha * 1.4) * fade(X, Y));
        ctx.beginPath(); ctx.arc(X, Y, Math.max(0.6, fx.dropSize * b.s * mm.k), 0, Math.PI * 2); ctx.fill();
      }
      for (const s of spats) {
        if (inZone(s.x, s.y)) continue;
        const X = sx(mt, s.x), Y = sy(mt, s.y);
        ctx.fillStyle = rgba(fx.spatColor, fx.spatAlpha * (1 - s.t / s.life) * fade(X, Y));
        ctx.beginPath(); ctx.arc(X, Y, Math.max(0.6, fx.spatSize * s.s * mt.k), 0, Math.PI * 2); ctx.fill();
      }
      // drips (they hang from the tree)
      if (fx.dripOn) {
        pts.forEach((p, i) => {
          const D = dripState[i];
          if (!D || D.phase === 'wait') return;
          const y = D.phase === 'fall' ? D.y : p.y - D.r * 0.6;
          if (!p.own && inZone(p.x, y)) return;
          const X = sx(mt, p.x), Y = sy(mt, y), r = Math.max(0.5, D.r * mt.k), stretch = D.phase === 'fall' ? 1.5 : 1.15, f = fade(X, Y);
          ctx.fillStyle = rgba(fx.dripColor, fx.dripAlpha * f);
          ctx.beginPath(); ctx.ellipse(X, Y, r * 0.8, r * stretch, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = `rgba(255, 255, 255, ${fx.dripAlpha * 0.7 * f * dim})`;
          ctx.beginPath(); ctx.arc(X - r * 0.25, Y - r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill();
        });
      }
      for (const d of shook) {
        if (d.delay > 0) continue;
        // a little bigger than the drips and never thinner than about 2.4 px across, so they read on a phone
        // (designer, 2026-12-07: 0.6–1.1× the drip was too thin, 1.3–2.1× with 3.6 px at least too big)
        const X = sx(mt, d.x), Y = sy(mt, d.y), r = Math.max(1.2, d.r * mt.k), f = fade(X, Y);
        ctx.fillStyle = rgba(fx.dripColor ?? fx.color, Math.min(1, (fx.dripAlpha ?? 0.6) * 1.2) * f);
        ctx.beginPath(); ctx.ellipse(X, Y, r * 0.8, r * 1.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255, 255, 255, ${(fx.dripAlpha ?? 0.6) * 0.7 * f * dim})`;
        ctx.beginPath(); ctx.arc(X - r * 0.25, Y - r * 0.35, r * 0.25, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    },
  };
}
