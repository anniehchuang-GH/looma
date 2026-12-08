// Main scene: tappable objects (decision log, "主畫面：可互動的物件").
//
//   once the camera arrives the objects are there (2026-12-06: no small talk card in the way first)
//   campfire      → no sparkle; tapping it opens the small talk (js/steps/talk.js); after that, only a flare
//   tap an object → one question on the scene, answers one at a time (js/choice.js, frameless since
//                   2026-12-06 evening) → one task, sent up to start it
//   tap it again  → the task again, sent up when it's done, or pick a different one
//   twigs         → no card: one tap, or a swipe up, tosses it into the fire
//   pillow        → a few words of care; "Just resting" fades the other sparkles to about a third
//   untouched objects just stay where they are: no wilting, no reminders (principle 9)
//
// The objects are buttons in the scene itself (js/hotspots.js, over the cutouts that scenes.js marks with
// `tap`), with the designer's sparkles (js/sparkle.js). Twigs fly into the campfire (stage.js tossToFire).
// Object state lives in state.objects, so the scene draws sparkles and traces from the same data.

import { objectsFor, READY_LINES } from '../../config/objects.js';
import { line } from '../lines.js'; // a copy field can be a list of wordings (2026-12-07)
import { tasks } from '../../config/tasks.js';
import { getState, setState, subscribe, go } from '../state.js';
import { reducedMotion } from '../motion.js';
import { fireTalk, closeTalk } from './talk.js';
import { arrival } from '../arrival.js';
import { showHotspots, updateHotspots, hideHotspots, setRestDim, sparksAt, focusSparkle, setAttention } from '../hotspots.js';
import { tossToFire, tossToBasket, setGone, setBasketFill, openWindow } from '../stage.js';
import { openStory, lingerStory, closeStory, storyOpen, useBottom } from '../choice.js';
import { makeReturn, showReturn } from '../corner.js';
import { startle, warmUp, tappedObject, react } from '../creature.js';
import { rustleBranch } from '../rustle.js';

const FIRST_DELAY = 1.4; // s: objects that match "What's on your mind?" sparkle first, the rest this much later
// where each kind's sparkle sits on its cutout (0–1 across, 0–1 down) and which lab preset it uses
const SPARK = {
  flower: { preset: 'object', anchor: [0.5, 0.2] },
  mailbox: { preset: 'object', anchor: [0.5, 0.35] },
  basket: { preset: 'object', anchor: [0.5, 0.62] }, // the body, not the handle (the picture is mostly handle above it)
  pillow: { preset: 'object', anchor: [0.5, 0.45] },
  mushroom: { preset: 'object', anchor: [0.5, 0.3] }, // the caps
  window: { preset: 'object', anchor: [0.5, 0.5] },
  twig: { preset: 'twig', anchor: [0.5, 0.5] },
  leaf: { preset: 'twig', anchor: [0.5, 0.5] }, // Stormy's fallen leaves: the same quiet specks as a twig (not a task)
};
// A twig (into the fire) or a fallen leaf (onto the pile): one tap, no question, not a task (2026-12-08: leaves)
const isToss = (o) => o.tap === 'toss' || o.tap === 'gather';

// ─── object state helpers ─────────────────────────────────────────────────────
const key = (id) => `${getState().weather}:${id}`;
const objState = (id) => getState().objects[key(id)] ?? {};
const setObj = (id, patch) => {
  const objects = { ...getState().objects };
  if (patch === null) delete objects[key(id)];
  else objects[key(id)] = { ...objState(id), ...patch };
  setState({ objects, hinted: true });
};
const isResting = () => objState('pillow').status === 'resting';

// Task ids already picked by another object today (so two flowers don't offer the same visit).
function takenTasks(exceptId) {
  const w = getState().weather;
  const taken = new Set(getState().done);
  for (const [k, v] of Object.entries(getState().objects)) {
    if (k.startsWith(`${w}:`) && k !== `${w}:${exceptId}` && v.taskId) taken.add(v.taskId);
  }
  return taken;
}

// First task in an answer that's allowed (tag) and free.
function taskFor(obj, answer) {
  const taken = takenTasks(obj.id);
  const { tags } = getState();
  return (answer.tasks ?? []).find((t) => tasks[t] && !taken.has(t) && (!tasks[t].needsTag || tags.includes(tasks[t].needsTag)));
}

const say = (text) => {
  const live = document.getElementById('announce');
  if (live) live.textContent = text;
};

// ─── the question, frameless (js/choice.js) ───────────────────────────────────
// 2026-12-06 evening: no more card. The question sits on the scene like a line in a storybook and the
// answers come one at a time, sent up with a swipe (or hold, or tap twice). The task step sends the task
// itself up. Closing is the ✕ in the top-left corner, a tap outside the words, or Escape (no "Not now"
// button: if you don't want it, just close it; 2026-12-07). "Make it smaller" sits in the bottom line.
let openerId = null; // object to return focus to (the row redraws, so find it again by id)

function closeCard({ refocus = true } = {}) {
  if (!storyOpen() || document.body.classList.contains('talk-open')) return;
  closeStory().then(() => afterClose(refocus));
}

// Once the story has gone (closed, or faded by itself): the objects can be tapped again.
function afterClose(refocus = true) {
  if (storyOpen()) return; // another story has opened meanwhile
  document.body.classList.remove('obj-open');
  focusSparkle(null); // every sparkle back
  if (refocus && openerId) document.querySelector(`[data-obj="${openerId}"]`)?.focus({ preventScroll: true });
}

// A line that fades by itself (tap anywhere to let it go sooner).
function linger(o) {
  document.body.classList.add('obj-open');
  focusSparkle(openerId); // only the chosen object keeps sparkling
  lingerStory({ ...o, onClose: () => afterClose() });
}

function story(o) {
  document.body.classList.add('obj-open');
  focusSparkle(openerId); // only the chosen object keeps sparkling
  openStory(o);
}

const close = () => ({ label: 'Close', onExit: () => closeCard() }); // the ✕ / tap outside / Escape

// 1. Ask the object's one question.
function askView(obj) {
  story({
    care: obj.care,
    text: line(obj.question),
    choices: obj.answers.map((a) => {
      const free = a.rest || a.none || taskFor(obj, a);
      return { id: a.id, label: a.label, disabled: !free, note: free ? '' : 'picked already' };
    }),
    onChoose: (c) => {
      const a = obj.answers.find((x) => x.id === c.id);
      if (a.rest) return rest(obj);
      if (a.none) return nothing(obj);
      react('ready'); // decided to do it: Ready (js/creature.js; decision log "小獸的反應")
      offerView(obj, a, taskFor(obj, a));
    },
    exit: close(),
  });
}

// 2. The task for that answer. Sending the answer up WAS the decision (2026-12-06 evening): the task is the
//    world's reply, saved right away, with a closing line; it fades by itself after a few seconds.
function offerView(obj, answer, taskId, smaller = false) {
  const t = tasks[taskId];
  const title = smaller ? t.smaller : t.title;
  setObj(obj.id, { status: 'chosen', answer: answer.id, taskId, smaller });
  const ready = line(READY_LINES);
  say(`For today: ${title}. ${ready}`);
  const actions = [];
  if (t.smaller && !smaller) actions.push({ label: 'Make it smaller', onClick: () => offerView(obj, answer, taskId, true) });
  linger({
    kicker: 'For today',
    text: title,
    line: ready,
    actions,
    exit: close(),
  });
}

// 3. Tapped again after picking: send the task up when it's done, or something different.
function chosenView(obj) {
  const s = objState(obj.id);
  const t = tasks[s.taskId];
  const actions = [];
  if (t.smaller && !s.smaller) actions.push({ label: 'Make it smaller', onClick: () => { setObj(obj.id, { smaller: true }); chosenView(obj); } });
  actions.push({ label: 'Choose a different one', onClick: () => { setObj(obj.id, null); askView(obj); } });
  story({
    kicker: 'You picked',
    choices: [{ id: 'done', label: s.smaller ? t.smaller : t.title }],
    verb: 'done',
    onChoose: () => finish(obj),
    actions,
    exit: close(),
  });
}

// "Nothing" (Cloudy's mushrooms, 2026-12-07): nothing is picked, a short line, the object stays as it was.
function nothing(obj) {
  const text = line(obj.noneLine);
  say(text);
  linger({ text, exit: close() });
}

// Pillow: rest. Other sparkles fade; tapping them still works.
function rest(obj) {
  react('content'); // resting is as big as finishing: Content, then it curls up (js/creature.js)
  setObj(obj.id, { status: 'resting' });
  say(obj.restLine);
  linger({ text: obj.restLine, exit: close() });
}

function restingView(obj) {
  story({
    text: obj.restLine,
    choices: [{ id: 'stay', label: 'Keep resting' }, { id: 'up', label: 'Get up' }],
    onChoose: (c) => {
      if (c.id === 'up') setObj(obj.id, null);
      closeCard();
    },
    exit: close(),
  });
}

// The "done" line: one of its wordings, or for the basket (`inOrder`) the next one in order: how many of this kind
// are already in it today, this one not counted yet.
function doneLine(obj) {
  if (!obj.inOrder) return line(obj.done);
  const n = objectsFor(getState().weather).filter((o) => o.kind === obj.kind && objState(o.id).status === 'done').length;
  return obj.done[Math.min(n, obj.done.length - 1)];
}

function finish(obj) {
  const s = objState(obj.id);
  // A flower (Sunny, 2026-12-07): picked and tossed into the basket, like a twig into the fire. The story closes
  // first so the toss is seen; it counts as done once it lands (then it shows in the basket), and the creature
  // reacts then. The line at the bottom, like a twig's.
  if (obj.pick) {
    const toss = () => tossToBasket(obj.id, {
      fill: obj.fill,
      onLand: (r) => {
        sparksAt(r);
        setObj(obj.id, { status: 'done' });
        if (s.taskId) setState({ done: [...getState().done, s.taskId] });
        react('content'); // done: Content (js/creature.js)
      },
    });
    toast(doneLine(obj));
    if (storyOpen()) closeStory().then(() => { afterClose(); toss(); });
    else toss();
    return;
  }
  const line = obj.open ? doneLine(obj) : null; // counted before this one is marked done
  setObj(obj.id, { status: 'done' });
  if (s.taskId) setState({ done: [...getState().done, s.taskId] });
  // A window (Cloudy, 2026-12-07): the hollow becomes a window, then its light comes on (js/stage.js openWindow)
  if (obj.open) {
    react('content');
    syncGone();
    const lit = () => openWindow(`cloudy:${obj.id}`, { onLit: (r) => sparksAt(r) });
    if (storyOpen()) closeStory().then(() => { afterClose(); lit(); });
    else lit();
    return toast(line);
  }
  // Content, then (fire days) warm by the fire (js/creature.js). A twig: not a task; it warms up once it has
  // landed in the fire (see openObject)
  if (obj.tap !== 'toss') { react('content'); warmUp(); } // done: Content, then warm by the fire (fire days)
  const done = doneLine(obj);
  if (obj.tap === 'toss') return toast(done); // a twig: no story, just the line at the bottom
  say(done);
  linger({ text: done, exit: close() });
}

// The entry point the scene will call once objects live in it.
export function openObject(id) {
  if (id === 'creature') return startle(); // tapped: it startles for a moment (js/creature.js)
  if (storyOpen()) return; // a question or the small talk is open
  react('look', id); // a tap: just a glance toward it (js/creature.js)
  // the sheltering branch (Rainy, Stormy): not a task. It rustles and shakes off water and a few leaves (js/rustle.js)
  if (id === 'shelter') { if (rustleBranch()) say('The branch rustles and shakes off a few drops.'); return; }
  if (id === 'fire') return fireTalk();
  tappedObject(); // reaching for something else: the creature puts its tea down
  const obj = objectsFor(getState().weather).find((o) => o.id === id);
  if (!obj) return;
  openerId = id;
  const s = objState(id);
  if (s.status === 'done') return;
  if (obj.tap === 'toss') {
    // the creature goes to warm itself only after the twig has landed and the fire has flared (designer, 2026-12-06)
    tossToFire(id, { onFlare: (r) => { sparksAt(r); setTimeout(warmUp, 350); } });
    return finish(obj);
  }
  if (s.status === 'resting') return restingView(obj);
  if (s.status === 'chosen') return chosenView(obj);
  askView(obj);
}

// ─── the home layer: hint, feedback line, temporary object buttons ────────────
let home = null;

function toast(text) {
  say(text);
  const line = home?.querySelector('[data-toast]');
  if (!line) return;
  line.textContent = text;
  window.gsap.killTweensOf(line);
  window.gsap.fromTo(line, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 });
  window.gsap.to(line, { autoAlpha: 0, duration: 0.6, delay: 4 });
}

// Which objects are used up (twigs in the fire), so the scene keeps them hidden.
function syncGone() {
  const w = getState().weather;
  setGone(objectsFor(w).filter((o) => (o.tap === 'toss' || o.pick || o.open) && objState(o.id).status === 'done').map((o) => o.id));
  // the basket shows what was gathered today, on any day (flowers from Sunny, mushrooms from Cloudy)
  setBasketFill(Object.entries(getState().objects).filter(([, v]) => v?.status === 'done').map(([k]) => k));
}

let showing = false; // the objects are out (once the camera has arrived)

// Twigs come back every visit (designer, 2026-12-06: tossing them is too soothing to run out of).
// The first visit to a weather with twigs gives all three; every visit after that, 1–2 of them (which
// ones is random). A visit = each time this scene opens, same day or not. Kept in memory only: a reload
// counts as a new day and starts with three again (fine for the prototype).
const twigVisits = {}; // weather → visits so far
let lastRefill = { w: null, t: 0 };
function refillTwigs() {
  const w = getState().weather;
  const twigs = objectsFor(w).filter(isToss); // the fallen leaves come back the same way (Stormy)
  if (!twigs.length) return;
  // one visit, one refill: opening straight into a scene from the address (#step=home) draws this step twice, which
  // counted as a second visit and left only 1–2 on the ground (2026-12-08)
  if (lastRefill.w === w && performance.now() - lastRefill.t < 3000) return;
  lastRefill = { w, t: performance.now() };
  const visit = (twigVisits[w] = (twigVisits[w] ?? 0) + 1);
  // 3 twigs, then 1 or 2; Stormy's 5 leaves, then 2 or 3 (a restless day gets more to do)
  const keep = visit === 1 ? twigs.length : twigs.length > 3 ? 2 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 2);
  const order = twigs.map((o) => o.id).sort(() => Math.random() - 0.5);
  const objects = { ...getState().objects };
  order.forEach((id, i) => {
    if (i < keep) delete objects[`${w}:${id}`];      // back on the ground
    else objects[`${w}:${id}`] = { status: 'done' }; // not this visit: stays hidden like a tossed one
  });
  setState({ objects });
}

function drawObjects() {
  if (!home) return;
  const { intent, hinted } = getState();
  home.querySelector('[data-hint]').hidden = hinted || storyOpen();
  setAttention(!hinted); // until the first tap, the sparkles say "look here" a little louder (2026-12-07)
  syncGone();
  if (!showing) return;
  const list = objectsFor(getState().weather);
  const anyFirst = list.some((o) => o.intent && o.intent === intent);
  const items = list.map((o) => {
    const s = objState(o.id);
    const state = s.status ?? 'idle';
    const note = { chosen: ', task picked', resting: ', resting' }[state] ?? '';
    return {
      id: o.id,
      label: `${o.label}${note}`,
      state,
      ...(SPARK[o.kind] ?? SPARK.mailbox),
      ...(state === 'chosen' && o.tap !== 'toss' ? { preset: 'chosen' } : {}), // picked: warm amber, calmer
      delay: !anyFirst || o.intent === intent ? 0 : FIRST_DELAY,
      keepBright: o.kind === 'pillow',
      flick: o.tap === 'toss', // twigs: tap, or swipe up into the fire
    };
  });
  // The campfire: a button with no sparkle (preset null). Its button only shows where the scene has a fire.
  items.push({ id: 'fire', label: 'Campfire', state: 'idle', preset: null, anchor: [0.5, 0.5], delay: 0 });
  // The creature: a button with no sparkle too; tapping it makes it startle (2026-12-06). First in the list, so
  // where its box overlaps an object (the pillow behind it), the object's button is on top and wins the tap.
  items.unshift({ id: 'creature', label: 'The creature', state: 'idle', preset: null, anchor: [0.5, 0.5], delay: 0 });
  // The sheltering branch (Rainy, Stormy) (2026-12-07): no sparkle, a tap rustles it. First of all, so every object and the
  // creature win where their boxes overlap it; only its canopy is a button (the picture's u 0–0.72, v 0.38–0.86).
  // Its button only shows where the scene has the branch (Rainy and Stormy, layer 4).
  items.unshift({ id: 'shelter', label: 'The branch over the fire', state: 'idle', preset: null, anchor: [0.4, 0.6], delay: 0, area: [0, 0.38, 0.72, 0.86] });
  setRestDim(isResting());
  updateHotspots(items);
  return items;
}

let unsub = null;

export const homeStep = {
  render(card) {
    home = card;
    card.classList.add('card-home');
    // The bottom line, frameless like the weather screen: the hint, a feedback line, and while a question is
    // open, any quiet extras (Make it smaller). The way out of a question is the ✕ in the corner.
    card.innerHTML = `
      <h1 class="sr-only" tabindex="-1">Today's scene</h1>
      <div data-after-arrival hidden>
        <p class="home-hint" data-hint>${matchMedia('(hover: none), (pointer: coarse)').matches ? 'Tap' : 'Click'} something that sparkles.</p>
        <p class="home-hint home-how" data-how hidden></p>
        <p class="home-toast" data-toast aria-hidden="true"></p>
      </div>
      <p class="home-temp"><span data-actions></span></p>`;
    // "Return" (back to choosing the weather) sits small and quiet in the top-left corner (designer,
    // 2026-12-06: "Start over" at the bottom centre looked like the next thing to press). It waits until
    // the camera has arrived, and hides while a question is open (answer or close it first).
    // Outside the card on purpose: the card is moved with transforms, which would carry a fixed button along.
    // Keyboard order: it's last in the page, so Tab reaches the scene's objects first.
    const back = makeReturn(() => go('feeling')); // js/corner.js
    useBottom({
      setActions: (list) => {
        if (home !== card) return;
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
        if (home !== card) return;
        const h = card.querySelector('[data-how]');
        if (!text) { h.hidden = true; return; }
        h.textContent = text;
        if (h.hidden) {
          h.hidden = false;
          window.gsap.fromTo(h, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.15 : 0.8 });
        }
      },
    });
    showing = false;
    refillTwigs();
    drawObjects();

    // Wait for the camera to arrive, then the objects. The small talk waits for a tap on the campfire.
    card.classList.add('is-waiting');
    const showObjects = () => {
      if (home !== card) return;
      const after = card.querySelector('[data-after-arrival]');
      after.hidden = false;
      showReturn(back, reducedMotion());
      showing = true;
      showHotspots([], openObject);
      drawObjects();
      window.gsap.fromTo(after, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.2 : 0.5 });
    };
    arrival().then(() => {
      if (home !== card) return;
      card.classList.remove('is-waiting');
      showObjects();
    });

    unsub?.();
    unsub = subscribe((s, prev) => {
      if (s.step !== 'home') {
        closeCard({ refocus: false });
        closeTalk();
        hideHotspots();
        focusSparkle(null);
        back.remove();
        showing = false;
        unsub?.();
        unsub = null;
        home = null;
        return;
      }
      if (s.objects !== prev.objects || s.hinted !== prev.hinted || s.weather !== prev.weather) {
        // Keep keyboard focus on the same object after the row redraws.
        const focused = document.activeElement?.closest?.('[data-obj]')?.dataset.obj;
        drawObjects();
        if (focused && !storyOpen()) {
          const same = document.querySelector(`.hotspot[data-obj="${focused}"]`);
          // A twig just went into the fire (its button is gone): move on to the next thing.
          (same ?? document.querySelector('.hotspot:not([hidden])'))?.focus({ preventScroll: true });
        }
      }
    });
  },
};
