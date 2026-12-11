// Check-in:
//   feelingStep – "How are you feeling today?" (worded differently each time, config/asks.js). No question card: the sky is the control (2026-12-05).
//                 Browsing is free (point / swipe); one click on a name chooses it and goes in (2026-12-07); on a
//                 phone the first tap only picks it and a second tap goes in (2026-12-11); or send a name up with a
//                 swipe / press and hold, like the answers in the world (2026-12-06).
// Small talk lives in the scene: tapping the campfire opens it (js/steps/talk.js, 2026-12-06).

import { weathers } from '../../config/weathers.js';
import { getState, setState, go, subscribe } from '../state.js';
import { asks } from '../../config/asks.js';
import { lift } from '../choice.js';

// The question, worded differently each time (config/asks.js). Coming back from the world (a weather was
// already chosen) asks about "now"; the first time asks about today. Never the same line twice in a row.
let lastAsk = null;
function pickAsk() {
  const pool = getState().weather ? asks.again : asks.first;
  const options = pool.length > 1 ? pool.filter((x) => x !== lastAsk) : pool;
  lastAsk = options[Math.floor(Math.random() * options.length)];
  return lastAsk;
}

// ─── feeling: browse the weather ─────────────────────────────────────────────
// Came from the designer's test page (test-weather.html), where it was tried on a phone and a Mac.
//   Phone: drag the names, or swipe anywhere on the sky — the names follow the finger like a dial and
//          snap to the nearest one. Tap a name to choose it.
//   Computer: point at a name to try it on (short delay so passing over doesn't flash). Click to choose it.
//          Dragging the sky with the mouse steps one weather per ~70px.
//   Keyboard: ← / → to try weathers on, Enter to choose.
// One click / tap chooses (feedback 2026-12-07; was click to pick, click again to stay). The two-step had been
// added on 12-06 so a stray click while browsing wouldn't drop you into a weather, but it read as "nothing
// happened" to first-time users, and Return (top-left in the world) makes a wrong pick cheap to undo.
// The weather's line ("ready to move") shows for the name you're looking at: on hover, on the name in the middle
// of the phone dial, or the one the arrow keys reach (designer, 2026-12-07). The 12-06 idea was "feel first, words
// after", but the line only showed after a click and was gone a second later; a recruiter skimming needs it up
// front. It stays while the chosen name rises.
// While a finger is moving, the sky waits until a name has stayed in the middle for a moment, so
// sweeping past three weathers doesn't rebuild all three animations; letting go catches it up at once.
const SLOT = 128;   // width of one name on the phone dial (matches .card-browse.touch .names li in ui.css)
const STEP = 70;
let endBrowse = null;

export const feelingStep = {
  render(card) {
    endBrowse?.();
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
    const N = weathers.length;
    let cur = weathers.findIndex((w) => w.id === getState().weather); // -1 = none yet
    let stayed = false;
    let drag = null;
    let dragEndedAt = 0; // a drag that ends on a name must not count as a tap
    let skyTimer = 0;
    let hoverTimer = 0;
    let picked = -1; // the name just chosen (its dot shows while it rises)

    card.classList.add('card-browse');
    card.classList.toggle('touch', touch);
    document.body.classList.add('browsing');

    // Tap on phones and touch screens, click with a mouse (feedback 2026-12-07: one word per device).
    const hintText = () => {
      if (!touch) return 'Point at one to look. Click to choose.';
      if (cur < 0) return 'Swipe to look around. Tap one to pick it.';
      if (picked === cur) return `Tap ${weathers[cur].label} again, or swipe it up`;
      return `Tap ${weathers[cur].label} to pick it`;
    };

    const ask = pickAsk();
    card.innerHTML = `
      <h1 class="ask" tabindex="-1">${ask}</h1>
      <div class="names-wrap" data-wrap>
        <ul class="names" role="radiogroup" aria-label="${ask}">
          ${weathers.map((w, i) => `
            <li><button type="button" role="radio" aria-checked="false" tabindex="-1"
              data-i="${i}" aria-label="${w.label}, ${w.line}">${w.label}<span class="fill" aria-hidden="true"></span></button></li>`).join('')}
        </ul>
      </div>
      <p class="line" data-line></p>
      <p class="hint" data-hint aria-live="polite"></p>`;

    const wrap = card.querySelector('[data-wrap]');
    const track = card.querySelector('.names');
    const btns = [...card.querySelectorAll('.names button')];
    const offsetFor = (pos) => wrap.clientWidth / 2 - (pos * SLOT + SLOT / 2);

    // The sky follows the name in the middle (state.weather → showWeather in main.js).
    function setSky(wait) {
      clearTimeout(skyTimer);
      const id = cur < 0 ? null : weathers[cur].id;
      if (id === getState().weather) return;
      const apply = () => setState({ weather: id });
      if (wait) skyTimer = setTimeout(apply, 120);
      else apply();
    }

    function update() {
      btns.forEach((b, i) => {
        b.setAttribute('aria-checked', String(i === cur));
        b.tabIndex = i === (cur < 0 ? 0 : cur) ? 0 : -1;
        b.classList.toggle('near', cur >= 0 && Math.abs(i - cur) === 1);
        b.classList.toggle('picked', i === picked);
      });
      showLine(cur < 0 ? '' : weathers[cur].line); // the line shows for the name you're looking at (2026-12-07)
      showHint();
      // phone dial: center the weather being tried on (not while a finger is moving it)
      if (touch && !drag?.locked) {
        track.style.transition = '';
        track.style.transform = `translateX(${offsetFor(cur < 0 ? 0 : cur)}px)`;
      }
    }

    // The weather's line fades in slowly when a name is chosen and fades out slowly when you look away
    // (the text stays while it fades out). Another name chosen while one is showing: out first, then in.
    let lineTimer = 0;
    function showLine(text) {
      const line = card.querySelector('[data-line]');
      if (!text) { clearTimeout(lineTimer); line.classList.remove('shown'); return -1; }
      if (line.classList.contains('shown') && line.textContent === text) return -1;
      // still visible (shown, or fading out): fade the old words out before the new ones come in
      const shown = line.textContent !== text && +getComputedStyle(line).opacity > 0.05;
      clearTimeout(lineTimer);
      const fadeIn = () => { line.classList.remove('quick'); line.textContent = text; void line.offsetWidth; line.classList.add('shown'); };
      if (shown) {
        line.classList.add('quick'); // a short fade out, so switching doesn't drag
        line.classList.remove('shown');
        const wait = reduce() ? 0 : 450;
        lineTimer = setTimeout(fadeIn, wait);
        return wait;
      }
      fadeIn();
      return 0;
    }

    // The hint: on a computer it steps aside while you point at a name; on a phone it names the one in the middle.
    function showHint() {
      const hint = card.querySelector('[data-hint]');
      const hide = !touch && cur >= 0;
      if (hide) hint.classList.add('gone');
      else { hint.textContent = hintText(); hint.classList.remove('gone'); }
    }
    const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

    function tryOn(i, wait = false) {
      if (stayed) return;
      i = Math.max(0, Math.min(N - 1, i));
      if (i === cur) return;
      cur = i;
      if (picked !== i) picked = -1; // looking at another weather un-chooses the clicked one
      setSky(wait);
      update();
    }

    function stay() {
      if (cur < 0 || stayed) return;
      stayed = true;
      setSky(false);
      go('home');
    }
    const focusCur = () => btns[cur]?.focus({ preventScroll: true });

    // Choose a name: one click / tap goes in (2026-12-07). The name rises like a swipe up (sendUp), with its
    // dot and its line showing on the way.
    function choose(i) {
      if (stayed) return;
      picked = i;
      if (cur !== i) tryOn(i);
      update();
      sendUp();
    }

    btns.forEach((b) => {
      const i = Number(b.dataset.i);
      if (!touch) {
        b.addEventListener('pointerenter', (e) => {
          if (e.pointerType !== 'mouse') return;
          clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => tryOn(i), 140);
        });
        b.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
        b.addEventListener('click', () => {
          clearTimeout(hoverTimer);
          if (performance.now() - dragEndedAt < 350) return; // that was the end of a swipe up / hold
          choose(i);
        });
      } else {
        // Phones: the first tap only picks it (its dot and line, like pointing at it on a computer); a second tap
        // on the picked one, or a swipe up / hold, goes in (designer, 2026-12-11: one tap went in too easily,
        // there was no room to choose).
        b.addEventListener('click', () => {
          if (performance.now() - dragEndedAt < 350) return; // that was the end of a drag
          if (picked === i && cur === i) { choose(i); return; }
          tryOn(i);
          picked = i;
          update();
        });
      }
      b.addEventListener('keydown', (e) => {
        const k = e.key;
        if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); tryOn(cur < 0 ? 0 : cur + 1); focusCur(); }
        else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); tryOn(cur < 0 ? 0 : cur - 1); focusCur(); }
        else if (k === 'Home') { e.preventDefault(); tryOn(0); focusCur(); }
        else if (k === 'End') { e.preventDefault(); tryOn(N - 1); focusCur(); }
        else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(i); }
      });
    });

    // Dragging. Phone: the names follow the finger 1:1, a little give past the ends, snap on release;
    // finger left → the next weather comes in from the right (Sunny → … → Foggy).
    // Computer (static row): dragging the sky steps one weather per STEP px.
    function addDrag(el) {
      const down = (e) => {
        if (stayed) return;
        drag = { id: e.pointerId, el, x: e.clientX, y: e.clientY, locked: false, from: cur < 0 ? 0 : cur };
      };
      const move = (e) => {
        if (!drag || drag.el !== el || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.locked) {
          if (Math.abs(dx) < 8) return;
          if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // vertical: leave it to the browser
          drag.locked = true;
          el.setPointerCapture(e.pointerId);
          if (touch) track.style.transition = 'none';
          drag.x = e.clientX; // measure from here so the dial doesn't jump
          return;
        }
        if (touch) {
          let pos = drag.from - dx / SLOT;
          if (pos < 0) pos *= 0.3;
          if (pos > N - 1) pos = N - 1 + (pos - (N - 1)) * 0.3;
          track.style.transform = `translateX(${offsetFor(pos)}px)`;
          tryOn(Math.round(Math.max(0, Math.min(N - 1, pos))), true);
        } else if (Math.abs(dx) >= STEP) {
          tryOn(cur < 0 ? 0 : cur + (dx < 0 ? 1 : -1));
          drag.x = e.clientX;
        }
      };
      const end = () => {
        if (!drag || drag.el !== el) return;
        const was = drag.locked;
        drag = null;
        if (was) {
          dragEndedAt = performance.now();
          if (cur < 0) cur = 0;
          setSky(false);
          update();
        }
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }
    if (touch) addDrag(wrap);

    // Send it up, like the answers in the world (js/choice.js; designer, 2026-12-06): on the names only
    // (never the whole sky, so the phone's own edge swipes stay free). Swipe up on a name, or press and hold
    // it, and that weather is chosen straight away. One tap / click does the same (choose()).
    const HOLD = 0.65, UP = 48;
    let up = null;
    let holdTween = null;
    const nameEl = () => btns[cur];
    function sendUp() {
      if (stayed || cur < 0) return;
      dragEndedAt = performance.now();
      holdTween?.kill();
      const b = nameEl();
      const gsap = window.gsap;
      if (reduce()) { gsap.to(b, { opacity: 0, duration: 0.2, onComplete: stay }); return; }
      // the question and the other names step back; the chosen name rises over everything, sent off
      b.closest('li').classList.add('sending');
      // the weather's line stays: it's read as the name goes in (2026-12-07)
      const line = card.querySelector('[data-line]');
      line.textContent = weathers[cur].line;
      line.classList.remove('quick');
      line.classList.add('shown', 'now');
      gsap.to([card.querySelector('.ask'), card.querySelector('[data-hint]'), ...btns.filter((x) => x !== b)],
        { opacity: 0, duration: 0.3, ease: 'power1.out' });
      gsap.to(b, { y: -80, opacity: 0, scale: 1.4, duration: 0.6, ease: 'power2.in' });
      gsap.delayedCall(0.9, stay); // a beat longer than the rise, so the line can be read
    }
    wrap.addEventListener('pointerdown', (e) => {
      if (stayed || e.button > 0) return;
      const i = Number(e.target.closest?.('[data-i]')?.dataset.i ?? -1);
      up = { id: e.pointerId, x: e.clientX, y: e.clientY, on: i, moved: false, vertical: false };
      // hold: only on the weather being looked at (on a phone, the one in the middle)
      if (i < 0 || (cur >= 0 && i !== cur && touch)) return;
      const fill = btns[i].querySelector('.fill');
      holdTween?.kill();
      holdTween = window.gsap.fromTo(fill, { scaleX: 0, opacity: 1 }, {
        scaleX: 1, duration: HOLD, ease: 'none', delay: 0.18,
        onStart: () => { if (!touch && cur !== i) tryOn(i); },
        onComplete: () => { if (up && !up.moved) { up = null; sendUp(); } },
      });
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!up || e.pointerId !== up.id) return;
      const dx = e.clientX - up.x, dy = e.clientY - up.y;
      if (!up.moved && Math.hypot(dx, dy) > 10) {
        up.moved = true;
        holdTween?.kill();
        btns.forEach((b) => window.gsap.to(b.querySelector('.fill'), { opacity: 0, duration: 0.15 }));
        up.vertical = dy < 0 && Math.abs(dy) > Math.abs(dx);
        if (up.vertical) {
          wrap.setPointerCapture(e.pointerId);
          if (cur < 0 && up.on >= 0) tryOn(up.on); // nothing looked at yet: the name under the finger
        }
      }
      if (up.vertical && cur >= 0 && !reduce()) {
        // 1 : 1 with the finger, then a little give (2026-12-07: half speed felt late; js/choice.js lift)
        if (!up.lifting) { up.lifting = true; nameEl().closest('li').classList.add('sending'); up.ask = card.querySelector('.ask'); }
        window.gsap.set(nameEl(), { y: lift(Math.min(dy, 0)) });
        window.gsap.set(up.ask, { opacity: Math.max(0.25, 1 + Math.min(dy, 0) / 160) });
      }
    });
    const upEnd = (e) => {
      if (!up || e.pointerId !== up.id) return;
      const dy = e.clientY - up.y, dx = e.clientX - up.x;
      const was = up;
      up = null;
      holdTween?.kill();
      btns.forEach((b) => window.gsap.to(b.querySelector('.fill'), { opacity: 0, duration: 0.15 }));
      if (!was.vertical) return;
      if (-dy > UP && Math.abs(dy) > Math.abs(dx) * 1.2) return sendUp();
      dragEndedAt = performance.now();
      if (cur >= 0) window.gsap.to(nameEl(), { y: 0, duration: 0.25, ease: 'power2.out', clearProps: 'transform', // give the scale back to CSS
        onComplete: () => nameEl()?.closest('li').classList.remove('sending') });
      window.gsap.to(card.querySelector('.ask'), { opacity: 1, duration: 0.25, clearProps: 'opacity' });
    };
    wrap.addEventListener('pointerup', upEnd);
    wrap.addEventListener('pointercancel', upEnd);

    // The whole sky is a swipe area (behind the UI, above the world).
    const sky = document.createElement('div');
    sky.className = 'browse-sky';
    sky.setAttribute('aria-hidden', 'true');
    document.body.appendChild(sky);
    addDrag(sky);

    // Arrow keys work before a name has focus too
    const onKey = (e) => {
      if (stayed || e.target.closest?.('.names, input, textarea')) return;
      if (e.key === 'ArrowRight') tryOn(cur < 0 ? 0 : cur + 1);
      if (e.key === 'ArrowLeft') tryOn(cur < 0 ? 0 : cur - 1);
    };
    const onResize = () => update();
    document.addEventListener('keydown', onKey);
    addEventListener('resize', onResize);

    const unsub = subscribe((s) => { if (s.step !== 'feeling') endBrowse?.(); });
    endBrowse = () => {
      clearTimeout(skyTimer);
      clearTimeout(hoverTimer);
      clearTimeout(lineTimer);
      sky.remove();
      document.removeEventListener('keydown', onKey);
      removeEventListener('resize', onResize);
      document.body.classList.remove('browsing');
      unsub();
      endBrowse = null;
    };

    update();
  },
};
