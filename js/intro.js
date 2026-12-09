// Opening: the Looma logo writes itself in, then fades and the weather choice comes up (2026-12-06).
// Two placeholder sources, same timing:
//   'hand' – the designer's own handwriting, from a screen recording (assets/logo/logo-time.png, made by
//            tools/logo_from_video.py): every bit of ink appears when the pen reached it, in the hand's rhythm.
//   'font' – pen strokes of the single-line font EMS Allure (js/logo-path.js, made by tools/logo_path.py).
// Compare with #logo=font. The real logo (the new creature in the "o") comes later — see decision-log.md.
// Flow: first visit → logo → define the big event (not built yet); every visit after → logo → weather.
// Under the word, one line says what it's for (2026-12-07). A corner Skip from the first frame, tap, click or any key skips it (2026-12-07). Reduce motion: no writing, the logo just shows and fades.

import { reducedMotion } from './motion.js';
import { LOGO_VIEWBOX, LOGO_STROKES } from './logo-path.js';
import { placeBuildNote, showBuildNote } from './buildnote.js';

const SOURCE = new URLSearchParams(location.hash.slice(1)).get('logo') === 'font' ? 'font' : 'hand';
const WRITE = 2;    // seconds to write the word
const HOLD = 1.2;   // how long the finished word stays before fading (long enough to read the line under it)
const TAG = 'Small steps through big life changes.'; // one line that says what Looma is for (designer, 2026-12-07)
const TAG_IN = 1.8; // s after opening: the line fades in as the word finishes
const NOTE_IN = TAG_IN + 0.8; // the exploration-build note follows the tagline (js/buildnote.js, 2026-12-08)
const FADE = 1;
const UI_IN = 2.2;  // the weather choice starts fading in this long after the pen starts (2.4s after opening: after the line under the word, 2026-12-07)
const PEN = 38;     // 'font' only: line width, in font units (1000 = one em)
const TIME_MAP = 'assets/logo/logo-time.png';
// the logo's tan → copper, left to right
const INK = [[0, [210, 180, 140]], [0.55, [201, 154, 108]], [1, [200, 131, 90]]];

// ---------- 'hand': the recording, replayed on a canvas ----------
let handData = null; // decoded once: which pixels, when, how much ink
function loadHand() {
  if (handData) return Promise.resolve(handData);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const src = ctx.getImageData(0, 0, w, h).data;
      const idx = [], when = [], cover = [];
      for (let i = 0, p = 0; i < src.length; i += 4, p++) {
        if (src[i] === 0) continue;
        idx.push(p); when.push((src[i] - 1) / 254); cover.push(src[i + 1]);
      }
      handData = { w, h, idx: Int32Array.from(idx), when: Float32Array.from(when), cover: Uint8Array.from(cover) };
      resolve(handData);
    };
    img.onerror = reject;
    img.src = TIME_MAP;
  });
}

function inkAt(x) {
  for (let i = 1; i < INK.length; i++) {
    const [b, cb] = INK[i];
    if (x <= b) {
      const [a, ca] = INK[i - 1];
      const t = (x - a) / (b - a);
      return ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
    }
  }
  return INK[INK.length - 1][1];
}

function buildHand(d) {
  const canvas = document.createElement('canvas');
  canvas.className = 'intro-logo';
  canvas.width = d.w; canvas.height = d.h;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Looma');
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(d.w, d.h);
  const px = out.data;
  // color is fixed per pixel (by column); only the alpha changes as the pen moves
  for (let k = 0; k < d.idx.length; k++) {
    const p = d.idx[k], o = p * 4;
    const [r, g, b] = inkAt((p % d.w) / d.w);
    px[o] = r; px[o + 1] = g; px[o + 2] = b;
  }
  const SOFT = 0.012; // a short soft edge at the pen tip
  const draw = (at) => {
    for (let k = 0; k < d.idx.length; k++) {
      const s = (at - d.when[k]) / SOFT;
      px[d.idx[k] * 4 + 3] = s <= 0 ? 0 : s >= 1 ? d.cover[k] : d.cover[k] * s;
    }
    ctx.putImageData(out, 0, 0);
  };
  return { el: canvas, total: 1 + SOFT, draw, ease: 'none' }; // the hand keeps its own rhythm
}

// ---------- 'font': single-line strokes as SVG paths ----------
function buildFont() {
  const [x, , w] = LOGO_VIEWBOX;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'intro-logo');
  svg.setAttribute('viewBox', LOGO_VIEWBOX.join(' '));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Looma');
  const stops = INK.map(([o, c]) => `<stop offset="${o}" stop-color="rgb(${c})"/>`).join('');
  svg.innerHTML = `
    <defs><linearGradient id="intro-ink" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x + w}" y1="0" y2="0">${stops}</linearGradient></defs>
    <g fill="none" stroke="url(#intro-ink)" stroke-width="${PEN}" stroke-linecap="round" stroke-linejoin="round">
      ${LOGO_STROKES.map((d) => `<path d="${d}"/>`).join('')}
    </g>`;
  return {
    el: svg,
    mount() {
      // each stroke in turn at one steady pen speed
      this.paths = [...svg.querySelectorAll('path')];
      this.lens = this.paths.map((p) => p.getTotalLength());
      this.total = this.lens.reduce((a, b) => a + b, 0);
      this.paths.forEach((p, i) => { p.style.strokeDasharray = `${this.lens[i]} ${this.lens[i] + 1}`; });
    },
    draw(at) {
      let left = at;
      this.paths.forEach((p, i) => {
        const shown = Math.max(0, Math.min(this.lens[i], left));
        p.style.strokeDashoffset = this.lens[i] - shown;
        p.style.visibility = shown > 0 ? 'visible' : 'hidden'; // round caps would show a dot
        left -= this.lens[i];
      });
    },
    ease: 'power1.inOut',
  };
}

// onStart runs once the pen is moving: the weather choice fades in slowly while the word is written.
// onStart({ quick: true }) means the intro was skipped: bring the weather up fast.
//
// Skip (feedback 2026-12-07: people waited ~25 s before they could choose anything): a "Skip ›" in the top-right
// corner from the very first frame, the same button the camera push uses, so it's one control in one place.
// It skips the whole logo, even while the ink map is still loading. Tapping anywhere or any key also skips, as before.
// The ink map is preloaded first (index.html), and if it still isn't here after LOAD_WAIT the font strokes
// are written instead, so the logo never holds the weather back.
const LOAD_WAIT = 1200; // ms
const SKIP_FADE = 0.35; // s: the logo's fade when skipped (the usual FADE feels like waiting again)
export async function playIntro(onStart) {
  const gsap = window.gsap;
  let started = false;
  const start = (quick = false) => { if (!started) { started = true; onStart?.({ quick }); } };

  // the corner Skip, shown at once
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'corner-btn corner-skip intro-skip';
  btn.setAttribute('aria-label', 'Skip the intro');
  btn.innerHTML = 'Skip <span aria-hidden="true">›</span>'; // just "Skip": the screen is busy enough (designer, 2026-12-09)
  document.body.appendChild(btn);
  const dropBtn = () => { btn.disabled = true; gsap.to(btn, { opacity: 0, duration: 0.2, onComplete: () => btn.remove() }); };

  // skipping before the logo is even on screen: no logo at all
  let skipNow = null; // set once the logo is up
  let skippedEarly = false;
  const skip = () => { if (skipNow) skipNow(); else skippedEarly = true; };
  window.addEventListener('pointerdown', skip, { once: true });
  window.addEventListener('keydown', skip, { once: true });
  const unlisten = () => { window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip); };

  let logo;
  if (SOURCE === 'hand') {
    const d = await Promise.race([loadHand().catch(() => null), new Promise((r) => setTimeout(() => r(null), LOAD_WAIT))]);
    logo = d ? buildHand(d) : buildFont(); // late or missing recording: the font strokes
  } else logo = buildFont();
  if (skippedEarly) { unlisten(); dropBtn(); start(true); showBuildNote(true, { quick: true }); return; }

  const el = document.createElement('div');
  el.className = 'intro';
  el.appendChild(logo.el);
  const tag = document.createElement('p');
  tag.className = 'intro-tag';
  tag.textContent = TAG;
  el.appendChild(tag);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `Looma. ${TAG}`);
  logo.el.setAttribute('aria-hidden', 'true'); // the whole intro is read once, as one image
  document.body.appendChild(el);
  logo.mount?.();
  placeBuildNote(tag); // the note sits under the tagline and stays there after the logo fades
  const pen = { at: 0 };
  const draw = () => logo.draw(pen.at);
  draw();

  return new Promise((resolve) => {
    let fading = false;
    const tl = gsap.timeline();

    const fade = (quick = false) => {
      if (fading) return;
      fading = true;
      tl.kill();
      unlisten();
      dropBtn();
      start(quick);
      showBuildNote(true, { quick }); // already in, unless skipped before its turn
      gsap.to(el, { autoAlpha: 0, duration: quick ? SKIP_FADE : FADE, ease: 'sine.inOut', onComplete: () => { el.remove(); resolve(); } });
    };

    if (reducedMotion()) {
      pen.at = logo.total; draw();
      tl.from(el, { autoAlpha: 0, duration: 0.3 }).call(start).call(fade, null, '+=1.4');
    } else {
      tl.to(pen, { at: logo.total, duration: WRITE, ease: logo.ease, delay: 0.2, onUpdate: draw })
        .call(start, null, 0.2 + UI_IN)
        .fromTo(tag, { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power1.out' }, TAG_IN)
        .call(() => showBuildNote(true), null, NOTE_IN)
        .call(fade, null, 0.2 + WRITE + HOLD);
    }

    skipNow = () => fade(true);
  });
}
