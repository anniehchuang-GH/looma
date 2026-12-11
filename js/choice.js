// Questions in the world, frameless, like a storybook (decision log, "問答 UI：無框、像故事書", 2026-12-06).
//
// The weather check-in has no question card: the sky is the interface. Questions inside the world work the
// same way. The story text sits right on the scene (no box), kept readable by a soft glow, and the answers
// are shown ONE AT A TIME, like the weather names: look left and right, feel whether you want this one, then
// send it up. Small talk (js/steps/talk.js) and the objects' questions (js/steps/home.js) both use this.
//
//   openStory(opts)  shows (or replaces) the story; returns nothing
//     kicker   – small line above the text ('For today')                       optional
//     care     – a line of care above the text (the pillow)                     optional
//     text     – the question / the story line                                  optional
//     choices  – [{ id, label, note?, disabled? }]; one at a time, dots below when there's more than one
//     verb     – what sending does, for the hints: 'choose' (default) | 'start' | 'done'
//     onChoose – (choice) => …   called after the send animation
//     exit     – { label, onExit }: the way out: an ✕ just above the words, at their top-left (the Skip hides
//                meanwhile), a tap anywhere outside the words, or Escape (2026-12-06; was a link at the bottom)
//     feature  – { label, onClick }: Make it smaller, under everything else with clear space above it (it's its own
//                thing, not part of the sentence), upright and underlined, larger than the closing line. No frame, no
//                mark (designer, 2026-12-08: in the bottom line it was too small and felt unimportant)      optional
//     actions  – [{ label, onClick }]: quiet extras at the bottom
//     gentle   – fade in slowly, the answers a moment after the words (the weather asked again)
//   lingerStory(opts) a story with nothing to choose that fades by itself (2026-12-06 evening: after an
//                    answer the screen used to just sit there). Tap anywhere to let it go sooner; it waits
//                    while the pointer rests on it or keyboard focus is in it (WCAG 2.2.1).
//     kicker, text, actions, exit – as above
//     line     – a closing line under the text ("Come back when you're ready.")   optional
//     seconds  – how long it stays once it has faded in (default 4; designer, 2026-12-06: 6 felt too long)
//     onClose  – called once it has gone, however it went
//     flyTo    – () => DOMRect: when it goes, the words fly into this spot and vanish instead of fading where they
//                are (a task flying to its hanging prop, like a flower into the basket; 2026-12-07)    optional
//     onStart  – called as the words set off (the hanging prop comes down to meet them; also when they only fade)
//     onArrive – called as the words reach flyTo
//   closeStory()     fades it out; returns a promise
//   storyOpen()
//
// Computers (a mouse, no touch; 2026-12-07): the answers sit in one row, like the weather names — point at one
// to look (it brightens, the others step back), click it to send. No arrows or dots there: the row already
// shows how many. Phones (2026-12-10, interaction-guide §3): all the answers at once too, one under another; the
// one-at-a-time picker (wire / .story-pick) is no longer shown. On a phone a tap, a swipe up or a press and hold all
// send (designer, 2026-12-10: a tap-only list felt bad, then tap-to-look-only too; both gestures stay).
// Phones keep the question and the answers in set places (CSS .story.is-q): the question never moves.
//
// Sending (all three play the same animation):
//   swipe up on the answer · press and hold it (a line fills) · one tap or click (like the weather)
//   keyboard: ← → to look, Enter to send
// One tap / click sends (feedback 2026-12-07; was tap once to arm, again to send): the first tap read as
// "nothing happened". An answer can be changed by tapping the object again (decision log, 主畫面).
// Gestures only work on the answer itself (bigger invisible hit area, never the whole grass), so they don't
// fight the phone's own edge swipes (home bar, Safari back).
// Position: phones, in the grass near the bottom (thumb); computers, in the middle of the screen (eyes). "Reduce motion": sending fades instead of flying up.
//
// The bottom line (home.js's card) keeps the quiet extras (Make it smaller…) and the how-to hint.

import { reducedMotion } from './motion.js';

const HOLD = 0.65;      // s: press and hold to send
const SWIPE = 48;       // px up to send
const SIDE = 36;        // px sideways to look at the next answer
const TEACH = 2;
// Following the finger up (swipe to send): 1 : 1 for the first LIFT px, then a little give, never past LIFT_MAX.
const LIFT_START = 3, LIFT = 40, LIFT_MAX = 64;
export const lift = (dy) => -Math.min(LIFT_MAX, -dy <= LIFT ? -dy : LIFT + (-dy - LIFT) * 0.35);        // the "Swipe up to choose" hint shows until this many sends

const touch = () => matchMedia('(hover: none), (pointer: coarse)').matches;
const rowMode = () => true; // every screen lists all the answers (phones since 2026-12-10; computers since 2026-12-07)
const isRow = () => !!layer?.classList.contains('is-row');
const currentBtn = () => (isRow() ? layer.querySelectorAll('.story-opt')[index] : layer?.querySelector('.story-choice'));
const portrait = () => innerWidth < 720 || innerHeight > innerWidth;

let layer = null;     // the story element
let bottom = null;    // { setActions, setHint } from home.js's bottom line
let opts = null;
let index = 0;
let armed = false;
let sending = false;
let sends = 0;
let holdTween = null;
let linger = null;    // the fade-by-itself timer now running: { left, onClose, raf, last }

// home.js hands over its bottom line (hint + extras), so the story can use it.
export function useBottom(api) { bottom = api; }

// The same, for a simpler screen (the "still being built" weathers): a card holding [data-actions] and [data-how].
export function bindBottom(card) {
  const live = () => card.isConnected;
  useBottom({
    setActions: (list) => {
      if (!live()) return;
      const box = card.querySelector('[data-actions]');
      box.innerHTML = '';
      for (const a of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'skip';
        b.textContent = a.label;
        b.addEventListener('click', a.onClick);
        box.appendChild(b);
      }
    },
    setHint: (text) => {
      if (!live()) return;
      const h = card.querySelector('[data-how]');
      h.hidden = !text;
      if (text) h.textContent = text;
    },
  });
}

export const storyOpen = () => !!layer;

function ensureLayer() {
  if (layer) return layer;
  layer = document.createElement('section');
  layer.className = 'story';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-labelledby', 'story-text');
  document.body.appendChild(layer); // over the front weather (clouds pass behind the words)
  closeFollow?.observe(layer);
  document.body.classList.add('story-open');
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerdown', onDocDown, true);
  addEventListener('resize', place);
  return layer;
}

export function openStory(o) {
  stopLinger();
  const first = !layer;
  ensureLayer();
  opts = o;
  index = Math.max(0, (o.choices ?? []).findIndex((c) => !c.disabled));
  armed = false;
  sending = false;
  const many = (o.choices?.length ?? 0) > 1;
  layer.innerHTML = `
    <div class="story-glow" aria-hidden="true"></div>
    ${o.kicker ? `<p class="story-kicker">${o.kicker}</p>` : ''}
    ${o.care ? `<p class="story-care">${o.care}</p>` : ''}
    <p class="story-text" id="story-text" tabindex="-1">${o.text ?? ''}</p>
    ${o.choices?.length && rowMode() ? `
      <div class="story-row" role="group" aria-label="Answers">
        ${o.choices.map((c, i) => `<button type="button" class="story-opt${c.disabled ? ' is-off' : ''}" data-i="${i}"${c.disabled ? ' aria-disabled="true"' : ''} aria-describedby="story-how"><span class="story-label">${c.label}</span>${c.note ? `<span class="story-note">${c.note}</span>` : ''}<span class="story-fill" aria-hidden="true"></span></button>`).join('')}
      </div>
      <p class="story-how sr-only" id="story-how"></p>` : o.choices?.length ? `
      <div class="story-pick">
        ${many ? '<button type="button" class="story-step" data-step="-1" aria-label="Previous answer">‹</button>' : ''}
        <button type="button" class="story-choice" aria-describedby="story-how"><span class="story-label"></span><span class="story-note"></span><span class="story-fill" aria-hidden="true"></span></button>
        ${many ? '<button type="button" class="story-step" data-step="1" aria-label="Next answer">›</button>' : ''}
      </div>
      ${many ? `<div class="story-dots" aria-hidden="true">${o.choices.map(() => '<i></i>').join('')}</div>` : ''}
      <p class="story-how sr-only" id="story-how"></p>` : ''}
    ${o.line ? `<p class="story-line">${o.line}</p>` : ''}
    ${o.choices?.length ? `<div class="story-feature-slot">${o.feature ? `<button type="button" class="story-feature">${o.feature.label}</button>` : ''}</div>`
      : o.feature ? `<button type="button" class="story-feature">${o.feature.label}</button>` : ''}`;
  if (!o.text) layer.querySelector('.story-text').classList.add('is-empty');
  layer.classList.toggle('is-row', !!layer.querySelector('.story-row'));
  layer.classList.toggle('is-q', !!o.choices?.length); // a question: set places on phones (css/ui.css)
  layer.classList.toggle('is-fresh', isRow()); // nothing looked at yet: all answers even, until the pointer or keys arrive
  if (layer.classList.contains('is-row')) wireRow();
  else wire();
  layer.querySelector('.story-feature')?.addEventListener('click', () => { if (!sending) o.feature.onClick(); });
  show(0);
  bottom?.setActions(o.actions ?? []);
  setClose(o.exit);
  teach();
  place();
  const gsap = window.gsap;
  if (first && o.gentle && !reducedMotion()) {
    // gentle (the weather asked again, designer 2026-12-10): a slow fade, and the answers settle in a moment later
    gsap.fromTo(layer, { opacity: 0 }, { opacity: 1, duration: 1.6, ease: 'sine.inOut' });
    const rest = layer.querySelectorAll('.story-row, .story-pick, .story-feature-slot');
    gsap.fromTo(rest, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1.4, delay: 0.9, ease: 'sine.out' });
  } else if (first) gsap.fromTo(layer, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.2 : 0.7, ease: 'power1.out' });
  else gsap.fromTo(layer.children, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.15 : 0.5, stagger: 0.04 });
  layer.querySelector('.story-text').focus({ preventScroll: true });
}

// Nothing to choose: show it, then let it fade by itself.
export function lingerStory(o) {
  openStory({ ...o, choices: [] });
  setClose(null); // no ✕ on a line that fades by itself, e.g. the task you just got (designer, 2026-12-09): any tap lets it go
  layer.classList.add('is-lingering');
  bottom?.setHint(null);
  const fadeIn = reducedMotion() ? 0.2 : 0.7;
  linger = { left: (o.seconds ?? 4) + fadeIn, onClose: o.onClose, flyTo: o.flyTo, onStart: o.onStart, onArrive: o.onArrive, last: performance.now(), raf: 0 };
  const tick = (now) => {
    if (!linger) return;
    const dt = (now - linger.last) / 1000;
    linger.last = now;
    if (!paused()) linger.left -= dt;
    if (linger.left <= 0) return closeStory();
    linger.raf = requestAnimationFrame(tick);
  };
  linger.raf = requestAnimationFrame(tick);
  // tap anywhere to let it go sooner (onDocDown)
}

let hovering = false;
const paused = () => {
  if (hovering) return true;
  const f = document.activeElement;
  const inside = f && (layer?.contains(f) || f.closest?.('.home-temp'));
  return !!(inside && f.matches(':focus-visible')); // keyboard focus waits; a programmatic focus doesn't
};
addEventListener('pointerover', (e) => { hovering = !!e.target.closest?.('.story.is-lingering, .home-temp'); });

// The ✕ sits just above the words, at their top-left (designer, 2026-12-09: by the words it closes, not in a screen
// corner; the corners belong to the time sign and Skip). placeClose() follows the words. Styles: .corner-btn in css/objects.css.
let closeBtn = null;
function setClose(exit) {
  if (!exit || exit.button === false) { closeBtn?.remove(); closeBtn = null; return; }
  if (!closeBtn) {
    closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'corner-btn corner-close'; // invisible until it has keyboard focus (designer, 2026-12-10: too loud)
    closeBtn.innerHTML = '<span aria-hidden="true">✕</span>';
    closeBtn.addEventListener('click', () => opts?.exit?.onExit());
    document.body.appendChild(closeBtn);
    window.gsap.fromTo(closeBtn, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.15 : 0.5 });
  }
  closeBtn.setAttribute('aria-label', 'Close');
  placeClose();
}
// Above the words, but to the left: the ✕ itself sits a little in from the time sign's left edge (designer, 2026-12-09), and
// sits well above the first line of the words (the care line and the question, not their full-width boxes, not the
// answers), so it reads as a way out, not as an invitation. Never off screen.
const CLOSE_GAP = 96;  // px between the ✕'s box and the first line (6, 22, then 48 were too close: it drew the eye)
const CLOSE_IN = 12;   // px further in from the screen edge than the time sign (designer, 2026-12-09)
const signLeft = () => parseFloat(getComputedStyle(document.querySelector('.time-tag') ?? document.body).left) || 26;
function wordsBox() {
  const els = [...layer.querySelectorAll('.story-kicker, .story-care, .story-text:not(.is-empty)')];
  let left = Infinity, top = Infinity;
  const r = document.createRange();
  for (const el of els) {
    r.selectNodeContents(el);
    const b = r.getBoundingClientRect();
    if (!b.width) continue;
    left = Math.min(left, b.left);
    top = Math.min(top, b.top);
  }
  if (left === Infinity) { const b = layer.getBoundingClientRect(); return { left: b.left, top: b.top }; }
  return { left, top };
}
function placeClose() {
  if (!closeBtn || !layer) return;
  const w = wordsBox();
  const h = closeBtn.offsetHeight || 52;
  const padLeft = parseFloat(getComputedStyle(closeBtn).paddingLeft) || 18; // the ✕ itself starts this far in
  closeBtn.style.left = `${Math.max(0, signLeft() + CLOSE_IN - padLeft).toFixed(0)}px`;
  closeBtn.style.top = `${Math.max(8, w.top - h - CLOSE_GAP).toFixed(0)}px`;
}
// the words change size (a new question, a care line, a reply): the ✕ follows
const closeFollow = typeof ResizeObserver === 'function' ? new ResizeObserver(() => placeClose()) : null;

// A tap outside the words closes them (with the exit's meaning: closing the small talk still means not today).
// A story that fades by itself goes on any tap, inside too. The tap only closes: its click is swallowed so
// it doesn't also open the object underneath. The ✕ and the bottom line's buttons do their own thing.
function onDocDown(e) {
  if (!layer || sending) return;
  const t = e.target;
  if (t.closest?.('.corner-close, .home-temp button, .story-feature')) return;
  if (!linger) {
    const r = layer.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (inside || !opts?.exit) return;
  }
  const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', swallow, true), 500);
  if (linger) closeStory();
  else opts.exit.onExit();
}

// Ends the timer; hands back its onClose (to call once the story has faded), and where its words fly to.
let flying = null; // { flyTo, onArrive } of the lingering story being closed
function stopLinger() {
  flying = null;
  if (!linger) return null;
  cancelAnimationFrame(linger.raf);
  const cb = linger.onClose;
  if (linger.flyTo) flying = { flyTo: linger.flyTo, onStart: linger.onStart, onArrive: linger.onArrive };
  linger = null;
  hovering = false;
  return cb;
}

// The words fly into a spot (the hanging prop) and vanish: an arc that shrinks as it goes, like a flower tossed into the
// basket. The glow under them just fades. Reduce motion: they only fade (no flying).
function flyAway(old, fly) {
  const gsap = window.gsap;
  const to = fly.flyTo?.();
  // (2026-12-10, feedback 2) Only the task's own words fly to the prop. The kicker ("For today") and the closing line
  // fade where they are first: when all three flew, they crossed on the way and read as words piled on each other,
  // with the prop coming down through them.
  const el = old.querySelector('.story-text:not(.is-empty)');
  if (!to || !el || reducedMotion()) return null;
  const tx = to.left + to.width / 2, ty = to.top + to.height * 0.45;
  const FADE = 0.25; // the other words go first; the prop (js/promises.js drop: 1.1 s) is nearly down when the words reach it
  const dur = 1.0;
  const tl = gsap.timeline();
  tl.to(old.querySelector('.story-glow'), { opacity: 0, duration: 0.4 }, 0);
  old.querySelectorAll('.story-kicker, .story-care, .story-line, .story-feature').forEach((e) => tl.to(e, { opacity: 0, duration: FADE }, 0));
  const r = el.getBoundingClientRect();
  const dx = tx - (r.left + r.width / 2), dy = ty - (r.top + r.height / 2);
  const lift = Math.min(60, Math.abs(dx) * 0.25 + 24); // a soft arc, up and over
  const at = FADE;
  tl.to(el, { x: dx, duration: dur, ease: 'power1.inOut' }, at)
    .to(el, { y: Math.min(dy, 0) - lift, duration: dur * 0.4, ease: 'power2.out' }, at)
    .to(el, { y: dy, duration: dur * 0.6, ease: 'power2.in' }, at + dur * 0.4)
    .to(el, { scale: 0.08, duration: dur, ease: 'power2.in' }, at)
    .to(el, { opacity: 0, duration: 0.18 }, at + dur - 0.18);
  tl.add(() => fly.onArrive?.(), at + dur - 0.05);
  return tl;
}

export function closeStory() {
  const done = stopLinger();
  const fly = flying;
  flying = null;
  if (!layer) { done?.(); return Promise.resolve(); }
  const old = layer;
  layer = null;
  opts = null;
  holdTween?.kill();
  removeEventListener('resize', place);
  closeFollow?.disconnect();
  document.removeEventListener('keydown', onKey);
  document.body.classList.remove('story-open');
  document.removeEventListener('pointerdown', onDocDown, true);
  closeBtn?.remove();
  closeBtn = null;
  bottom?.setActions([]);
  bottom?.setHint(null);
  return new Promise((finished) => {
    const end = () => { old.remove(); finished(); done?.(); };
    fly?.onStart?.();
    const tl = fly && flyAway(old, fly);
    if (tl) tl.eventCallback('onComplete', end);
    else window.gsap.to(old, { opacity: 0, duration: reducedMotion() ? 0.15 : 0.5, onComplete: end });
  });
}

// ─── placing it ──────────────────────────────────────────────────────────────
// Phones: in the grass above the bottom line (CSS). Computers: in the middle of the screen (designer,
// 2026-12-06: tried above the mailbox first, it looked off). Worked out once when it opens and on resize.
function place() {
  if (!layer) return;
  if (portrait()) {
    layer.classList.remove('at-anchor');
    layer.style.left = layer.style.top = '';
    placeClose();
    return;
  }
  layer.classList.add('at-anchor');
  const box = layer.getBoundingClientRect();
  const left = (innerWidth - box.width) / 2;
  let top;
  if (opts?.choices?.length) {
    // A question (designer, 2026-12-10: the words jumped as the answers changed length): three set places. The
    // question's last line sits on a fixed line; under it the answers and "This is enough" each keep a fixed
    // space (CSS), so a longer question only grows upward. Door in focus: the line is lower, under the door.
    const text = layer.querySelector('.story-text');
    const below = box.bottom - (text?.getBoundingClientRect().bottom ?? box.bottom); // answers + the feature slot
    const line = innerHeight * (document.body.classList.contains('door-focus') ? 0.6 : 0.52);
    top = line + below - box.height;
  } else {
    top = (innerHeight - box.height) / 2;
  }
  top = Math.max(24, top);
  layer.style.left = `${left.toFixed(0)}px`;
  layer.style.top = `${top.toFixed(0)}px`;
  placeClose();
}

// ─── one answer at a time ────────────────────────────────────────────────────
function show(dir) {
  const c = opts?.choices?.[index];
  if (!c) return;
  if (isRow()) return showRow();
  const btn = layer.querySelector('.story-choice');
  const n = opts.choices.length;
  btn.querySelector('.story-label').textContent = c.label;
  btn.querySelector('.story-note').textContent = c.note ?? '';
  btn.classList.toggle('is-off', !!c.disabled);
  btn.setAttribute('aria-label', `${c.label}${c.note ? `, ${c.note}` : ''}${n > 1 ? `, ${index + 1} of ${n}` : ''}`);
  layer.querySelectorAll('.story-dots i').forEach((d, i) => d.classList.toggle('on', i === index));
  disarm();
  if (dir && !reducedMotion()) {
    window.gsap.fromTo(btn.querySelector('.story-label'), { x: dir * 22, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power2.out' });
  }
  layer.querySelector('#story-how').textContent = howText();
}

// The row: the answer being looked at is lit, the others step back; keyboard focus follows it.
function showRow() {
  if (!layer.classList.contains('is-fresh') || layer.matches(':hover') || layer.contains(document.activeElement)) layer.classList.remove('is-fresh');
  const btns = [...layer.querySelectorAll('.story-opt')];
  const focusIn = layer.contains(document.activeElement) && document.activeElement.classList.contains('story-opt');
  btns.forEach((b, i) => {
    b.classList.toggle('is-on', i === index);
    b.tabIndex = i === index ? 0 : -1;
  });
  disarm();
  if (focusIn) btns[index]?.focus({ preventScroll: true });
  layer.querySelector('#story-how').textContent = howText();
}

function move(dir) {
  const n = opts?.choices?.length ?? 0;
  if (n < 2 || sending) return;
  index = (index + dir + n) % n;
  show(dir);
}

const verbHint = () => ({ start: 'to start', done: "when it's done" }[opts?.verb] ?? 'to choose');
function howText() {
  const many = (opts?.choices?.length ?? 0) > 1;
  return `${many ? 'Left and right arrows to look. ' : ''}Press Enter ${verbHint()}.`; // same words for the row
}

// The first few times: how to send, in the bottom line (then it fades for good).
function teach() {
  if (!bottom || !opts?.choices?.length) return bottom?.setHint(null);
  if (sends >= TEACH) return bottom.setHint(null);
  bottom.setHint(touch() ? `Tap or swipe up ${verbHint()}` : `Click ${verbHint()}`); // tap on touch, click with a mouse
}
function disarm() {
  armed = false;
  layer?.querySelectorAll('.story-choice, .story-opt').forEach((b) => b.classList.remove('is-armed'));
  if (layer) teach();
}
const tapped = () => send(); // one tap / click (2026-12-07)

function send() {
  if (sending || !opts) return;
  const c = opts.choices[index];
  if (c.disabled) return;
  sending = true;
  sends++;
  holdTween?.kill();
  const btn = currentBtn();
  const pick = isRow() ? btn : layer.querySelector('.story-pick');
  const label = btn.querySelector('.story-label');
  const o = opts;
  const after = () => o.onChoose?.(c);
  bottom?.setHint(null);
  if (reducedMotion()) {
    window.gsap.to(pick, { opacity: 0, duration: 0.2, onComplete: after });
    return;
  }
  // send it up: the answer rises and fades, the rest steps back
  const tl = window.gsap.timeline({ onComplete: after });
  pick.classList.add('sending'); // the answer rises over the question
  const others = [...layer.querySelectorAll('.story-step, .story-dots, .story-text, .story-kicker, .story-care, .story-line, .story-opt, .story-feature')].filter((el) => el !== btn);
  tl.to(others, { opacity: 0, duration: 0.14, ease: 'power1.out' }, 0) // quick, so the eye stays on the one sent (designer, 2026-12-10; was 0.3)
    .to(label, { y: -90, opacity: 0, scale: 1.12, duration: 0.6, ease: 'power2.in' }, 0)
    .to(btn.querySelector('.story-fill'), { opacity: 0, duration: 0.2 }, 0);
}

// ─── input ───────────────────────────────────────────────────────────────────
function wire() {
  layer.querySelectorAll('.story-step').forEach((b) =>
    b.addEventListener('click', () => move(Number(b.dataset.step)))
  );
  const btn = layer.querySelector('.story-choice');
  if (!btn) return;
  // keyboard / screen reader activation (pointer taps are handled below, so ignore their click)
  btn.addEventListener('click', (e) => { if (e.detail === 0) tapped(); });

  let g = null; // the gesture now going on
  // looked up once, not on every move (2026-12-07 performance pass)
  const fillEl = btn.querySelector('.story-fill');
  const labelEl = btn.querySelector('.story-label');
  const pickEl = layer.querySelector('.story-pick');
  const textEls = layer.querySelectorAll('.story-text, .story-kicker, .story-care');
  btn.addEventListener('pointerdown', (e) => {
    if (sending || e.button > 0) return;
    btn.setPointerCapture(e.pointerId);
    g = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, lifting: false };
    const c = opts.choices[index];
    if (c.disabled) return;
    // press and hold: a line fills under the answer, then it's sent
    holdTween?.kill();
    holdTween = window.gsap.fromTo(fillEl, { scaleX: 0, opacity: 1 }, {
      scaleX: 1, duration: HOLD, ease: 'none', delay: 0.18,
      onComplete: () => { if (g && !g.moved) { g = null; send(); } },
    });
  });
  btn.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) > 10) {
      g.moved = true;
      holdTween?.kill();
      window.gsap.to(fillEl, { opacity: 0, duration: 0.15 });
    }
    // follow the finger as soon as it heads up (2026-12-07 phone test: it used to wait for 10 px and then
    // move half as far as the finger, so it felt late): 1 : 1 up to LIFT px, then a little give
    if (reducedMotion() || !(dy < -LIFT_START && -dy > Math.abs(dx))) return;
    if (!g.lifting) { g.lifting = true; pickEl?.classList.add('sending'); }
    window.gsap.set(labelEl, { y: lift(dy) });
    window.gsap.set(textEls, { opacity: Math.max(0.25, 1 + dy / 160) });
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    const wasMoved = g.moved, wasLifting = g.lifting;
    g = null;
    holdTween?.kill();
    if (!wasMoved) {
      window.gsap.to(fillEl, { opacity: 0, duration: 0.15 });
      if (wasLifting) { // a few px of lift on a tap: back in place
        window.gsap.set(labelEl, { y: 0 });
        window.gsap.set(textEls, { opacity: 1 });
        pickEl?.classList.remove('sending');
      }
      return tapped();
    }
    if (-dy > SWIPE && Math.abs(dy) > Math.abs(dx) * 1.2) return send();
    window.gsap.to(labelEl, { y: 0, duration: 0.25, ease: 'power2.out' });
    window.gsap.to(textEls, { opacity: 1, duration: 0.25 });
    pickEl?.classList.remove('sending');
    if (Math.abs(dx) > SIDE && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', (e) => {
    if (!g || e.pointerId !== g.id) return;
    g = null;
    holdTween?.kill();
    window.gsap.to(labelEl, { y: 0, duration: 0.2 });
    window.gsap.to(fillEl, { opacity: 0, duration: 0.15 });
    window.gsap.to(textEls, { opacity: 1, duration: 0.2 });
    pickEl?.classList.remove('sending');
  });
}

// The row (computers): point to look, click to send; press and hold also sends.
let holdSentAt = 0;
function wireRow() {
  layer.querySelectorAll('.story-opt').forEach((b) => {
    const i = Number(b.dataset.i);
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || sending) return;
      if (layer.classList.contains('is-fresh')) { layer.classList.remove('is-fresh'); index = i; show(0); return; }
      if (i === index) return;
      index = i;
      show(0);
    });
    b.addEventListener('click', (e) => {
      if (sending || performance.now() - holdSentAt < 400) return;
      if (e.detail !== 0 && lastPointer === 'touch') return; // a finger's tap only looks (touchGestures); keys still send
      layer.classList.remove('is-fresh');
      if (i !== index) { index = i; show(0); }
      tapped();
    });
    let down = false;
    const stopHold = () => {
      down = false;
      holdTween?.kill();
      window.gsap.to(b.querySelector('.story-fill'), { opacity: 0, duration: 0.15 });
    };
    touchGestures(b, i);
    b.addEventListener('pointerdown', (e) => {
      lastPointer = e.pointerType;
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return; // fingers: touchGestures
      if (sending || e.button > 0 || opts.choices[i].disabled) return;
      down = true;
      holdTween?.kill();
      holdTween = window.gsap.fromTo(b.querySelector('.story-fill'), { scaleX: 0, opacity: 1 }, {
        scaleX: 1, duration: HOLD, ease: 'none', delay: 0.25,
        onComplete: () => { if (!down) return; down = false; index = i; holdSentAt = performance.now(); send(); },
      });
    });
    b.addEventListener('pointerup', stopHold);
    b.addEventListener('pointerleave', () => { if (down) stopHold(); });
    b.addEventListener('pointercancel', stopHold);
  });
}

// A finger on one answer of the list (phones, 2026-12-10): it follows the finger up and is sent past SWIPE px;
// pressed and held, a line fills under it and it's sent; a plain tap sends it too (designer, 2026-12-10).
let lastPointer = 'mouse';
function touchGestures(b, i) {
  let g = null;
  const fillEl = b.querySelector('.story-fill');
  const labelEl = b.querySelector('.story-label');
  const rest = () => [...layer.querySelectorAll('.story-text, .story-kicker, .story-care, .story-opt, .story-feature')].filter((el) => el !== b);
  const settle = (d = 0.25) => {
    window.gsap.to(labelEl, { y: 0, duration: d, ease: 'power2.out' });
    window.gsap.set(rest(), { clearProps: 'opacity' }); // the answers ease back by their own CSS transition
    window.gsap.to(fillEl, { opacity: 0, duration: 0.15 });
    b.classList.remove('sending');
  };
  b.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || sending || opts.choices[i].disabled) return;
    b.setPointerCapture(e.pointerId);
    g = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, lifting: false };
    holdTween?.kill();
    holdTween = window.gsap.fromTo(fillEl, { scaleX: 0, opacity: 1 }, {
      scaleX: 1, duration: HOLD, ease: 'none', delay: 0.18,
      onComplete: () => { if (g && !g.moved) { g = null; index = i; holdSentAt = performance.now(); send(); } },
    });
  });
  b.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) > 10) {
      g.moved = true;
      holdTween?.kill();
      window.gsap.to(fillEl, { opacity: 0, duration: 0.15 });
    }
    if (reducedMotion() || !(dy < -LIFT_START && -dy > Math.abs(dx))) return;
    if (!g.lifting) { g.lifting = true; b.classList.add('sending'); }
    window.gsap.set(labelEl, { y: lift(dy) });
    window.gsap.set(rest(), { opacity: Math.max(0.25, 1 + dy / 160) });
  });
  b.addEventListener('pointerup', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    const moved = g.moved;
    g = null;
    holdTween?.kill();
    if (moved && -dy > SWIPE && Math.abs(dy) > Math.abs(dx) * 1.2) {
      index = i;
      window.gsap.set(rest(), { clearProps: 'opacity' });
      return send();
    }
    if (!moved) { index = i; layer.classList.remove('is-fresh'); window.gsap.set(labelEl, { y: 0 }); window.gsap.set(rest(), { clearProps: 'opacity' }); return send(); }
    settle(0.25);
  });
  b.addEventListener('pointercancel', (e) => {
    if (!g || e.pointerId !== g.id) return;
    g = null;
    holdTween?.kill();
    settle(0.2);
  });
}

function onKey(e) {
  if (!layer) return;
  // arrows only while focus is in the story (they shouldn't steal the page's keys elsewhere); Escape anywhere
  if (e.key === 'Escape' && opts?.exit) { e.preventDefault(); opts.exit.onExit(); return; }
  if (!layer.contains(document.activeElement)) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); move(1); }
}
