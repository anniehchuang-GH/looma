// Main scene: tappable objects (decision log, "主畫面：可互動的物件").
//
//   once the camera arrives the objects are there (2026-12-06: no small talk card in the way first)
//   campfire      → no sparkle; tapping it opens the small talk (js/steps/talk.js); after that, only a flare
//   tap an object → one question on the scene, answers one at a time (js/choice.js, frameless since
//                   2026-12-06 evening) → sending the answer up IS the decision: the task is the world's reply,
//                   the task's prop comes down on a string from the top of the screen (js/promises.js) and the words fly into it;
//                   the object's sparkle goes (it's promised: no effect, can't be tapped); flowers and mushrooms
//                   go into the basket right then (2026-12-07, spec of 12/7 evening)
//   tap the prop  → what you promised, and "Done" to send up: a paper bird (the one common in the weather you're in)
//                   comes and carries it up into the clouds, a beam of light falls where the creature is (not on
//                   Sunny: the bird flies into the sun), and once the light has faded the object quietly lights up
//                   again (2026-12-08, props-guide §2 and §4)
//   twigs         → no card: one tap, or a swipe up, tosses it into the fire
//   pillow        → a few words of care; "Just resting" fades the other sparkles to about a third
//   untouched objects just stay where they are: no wilting, no reminders (principle 9)
//
// The objects are buttons in the scene itself (js/hotspots.js, over the cutouts that scenes.js marks with
// `tap`), with the designer's sparkles (js/sparkle.js). Twigs fly into the campfire (stage.js tossToFire).
// Object state lives in state.objects, so the scene draws sparkles and traces from the same data.

import { objectsFor, READY_LINES, PLENTY_LINES } from '../../config/objects.js';
import { line } from '../lines.js'; // a copy field can be a list of wordings (2026-12-07)
import { tasks } from '../../config/tasks.js';
import { answerTasks, optionsFor, newVisit } from '../options.js'; // chapters + rotating answers (2026-12-08)
import { getState, setState, subscribe, go } from '../state.js';
import { reducedMotion } from '../motion.js';
import { spotTapped, closeTalk, talking, startTalkVisit } from './talk.js';
import { arrival } from '../arrival.js';
import { showHotspots, updateHotspots, hideHotspots, setRestDim, sparksAt, focusSparkle, setAttention, followSpot } from '../hotspots.js';
import { changeWeatherHere, isChangingWeather, focusOn, unfocus, onFocusMove, openMailbox, fadeLetter, emptyMailbox, closeMailbox, birdBrings, clearGifts, residentFliesOff, nestGrows, clearNest, nestKept } from '../stage.js';
import { loadPath, depth, landText } from '../paths.js';
import { weathers } from '../../config/weathers.js';
import { asks } from '../../config/asks.js';
import { tossToFire, tossToBasket, tossToPile, setGone, setBasketFill, openWindow, setFireScale, retapFlower, stackStone, toppleStones, isStacked, stackSize } from '../stage.js';
import { lightOnCreature, clearLight } from '../lightshaft.js';
import { openStory, lingerStory, closeStory, storyOpen, useBottom } from '../choice.js';
import { makeDaySkip, showDaySkip } from '../corner.js';
import { advanceDay, TIMES } from '../day.js';
import { newPromise, addPromise, releasePromise, updatePromise, promiseRect, catchWords, onPromiseTap, promises, carryAway, letGoAway } from '../promises.js';
import { startle, warmUp, tappedObject, react, afterTask, lookAt, lookDone } from '../creature.js';
onFocusMove(followSpot); // the spotlight rides along when the camera pushes in on a door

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
  stone: { preset: null, anchor: [0.5, 0.5] },    // Foggy's stones: no sparkle, a thing to discover (2026-12-08)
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

// Task ids already given today: finished ones, the ones hanging as props (any weather), and any picked by
// another object here (so two flowers don't offer the same visit).
function takenTasks(exceptId) {
  const w = getState().weather;
  const taken = new Set([...getState().done, ...(getState().letGo ?? [])]); // let go counts too: you said no today
  for (const b of promises()) taken.add(b.taskId);
  for (const [k, v] of Object.entries(getState().objects)) {
    if (k.startsWith(`${w}:`) && k !== `${w}:${exceptId}` && v.taskId) taken.add(v.taskId);
  }
  return taken;
}

// First task in an answer that's allowed (tag) and free.
function taskFor(obj, answer) {
  const taken = takenTasks(obj.id);
  const { tags } = getState();
  return answerTasks(answer).find((t) => !taken.has(t) && (!tasks[t].needsTag || tags.includes(tasks[t].needsTag)));
}

const say = (text) => {
  const live = document.getElementById('announce');
  if (live) live.textContent = text;
};

// ─── the question, frameless (js/choice.js) ───────────────────────────────────
// 2026-12-06 evening: no more card. The question sits on the scene like a line in a storybook and the
// answers come one at a time, sent up with a swipe (or hold, or tap twice). The task step sends the task
// itself up. Closing is the ✕ in the top-left corner, a tap outside the words, or Escape (no "Not now"
// button: if you don't want it, just close it; 2026-12-07). "Make it smaller" sits under the words, set apart (2026-12-08).
let openerId = null; // object to return focus to (the row redraws, so find it again by id)

function closeCard({ refocus = true } = {}) {
  if (!storyOpen() || document.body.classList.contains('talk-open')) return;
  closeStory().then(() => afterClose(refocus));
}

// Once the story has gone (closed, or faded by itself): the objects can be tapped again.
function afterClose(refocus = true) {
  if (storyOpen()) return; // another story has opened meanwhile
  document.body.classList.remove('obj-open');
  unfocus(); // a door still in focus (the old question below): the camera eases back (no-op otherwise)
  if (pendingReaction === null) lookDone(); // the question's gone: it stops looking (a chosen task: it carries on, afterTask)
  focusSparkle(null); // every sparkle back
  if (refocus && openerId) document.querySelector(`[data-obj="${openerId}"]`)?.focus({ preventScroll: true });
}

// A line that fades by itself (tap anywhere to let it go sooner).
function linger(o) {
  document.body.classList.add('obj-open');
  focusSparkle(openerId); // only the chosen object keeps sparkling
  lingerStory({ ...o, onClose: () => { o.onStart?.(); o.onClose?.(); afterClose(); } }); // onStart again: a prop never stays waiting above the screen
}

function story(o) {
  document.body.classList.add('obj-open');
  focusSparkle(openerId); // only the chosen object keeps sparkling
  openStory(o);
}

const close = () => ({ label: 'Close', onExit: () => closeCard() }); // the ✕ / tap outside / Escape

// 1. Ask the object's one question.
function askView(obj) {
  lookAt(obj.id); // it keeps looking at the object while you think (js/creature.js)
  // a door asking its old question (no path file yet): the same camera as a path, so the words keep their set places
  // under it (designer's sketch, 2026-12-10)
  if (obj.path) focusOn(obj.id);
  story({
    care: line(obj.care),
    text: line(obj.question),
    // at most three answers, taking turns from visit to visit, plus the way out (js/options.js, 2026-12-08)
    choices: optionsFor(getState().weather, obj, (a) => !!taskFor(obj, a)).map((a) => {
      const free = a.rest || a.none || taskFor(obj, a);
      return { id: a.id, label: a.label, disabled: !free, note: free ? '' : 'picked already' };
    }),
    onChoose: (c) => {
      const a = obj.answers.find((x) => x.id === c.id);
      if (a.rest) return rest(obj);
      if (a.none) return nothing(obj);
      const t = taskFor(obj, a);
      pendingReaction = tasks[t]?.prop ?? null; // it reacts once the words have reached the prop (offerView)
      offerView(obj, a, t);
    },
    exit: close(),
  });
}

// 2. The task for that answer. Sending the answer up WAS the decision (2026-12-06 evening): the task is the world's
//    reply, with a closing line. Since 2026-12-07 the promise hangs as the task's prop (envelope, box, phone…): the task
//    stays about two seconds to be read, then as its words fly off the prop comes down on its string to receive them
//    (designer, 2026-12-07 evening). Closing the words sooner (a tap, ✕, Esc) starts it sooner. The object is promised now (no sparkle, can't be tapped); a flower or mushroom goes into the basket
//    at this moment (the flight that used to wait for "done").
// The creature's reaction to a chosen task (2026-12-08, designer): not at once, but like a small talk answer, once
// the task's words have been caught by its prop, after a beat: "oh, that's a good idea, I'll do that too". It gets ready
// the way the task needs (js/creature.js reactToTask). Once per choice ("Make it smaller" doesn't react again).
let pendingReaction = null;
const TASK_BEAT = 1.2; // s, as small talk's POSE_BEAT (doubled from 0.6, designer, 2026-12-08)
function taskReactionNow(promiseId) {
  if (pendingReaction === null) return;
  const prop = pendingReaction;
  pendingReaction = null;
  const r = promiseId != null ? promiseRect(promiseId) : null; // the prop that just came down: it looks up at it
  setTimeout(() => afterTask(prop, r ? r.left + r.width / 2 : null), (reducedMotion() ? 0 : TASK_BEAT) * 1000);
}
function offerView(obj, answer, taskId, smaller = false) {
  const t = tasks[taskId];
  const title = smaller ? t.smaller : t.title;
  const w = getState().weather;
  let promiseId = objState(obj.id).promise;
  if (!smaller || !promiseId) {
    const rec = newPromise({ taskId, smaller, text: title, weather: w, object: obj.id, prop: t.prop });
    if (!rec) return plenty(); // all three spots taken (shouldn't happen: objects say so before asking)
    promiseId = rec.id;
    addPromise(rec, { wait: true }); // waits above the screen for the words
    // a flower / mushroom flies into the basket now (before the state changes, so the scene doesn't hide it mid-flight);
    // it shows inside the basket once it lands
    if (obj.pick) {
      const k = key(obj.id);
      tossToBasket(obj.id, { fill: obj.fill, onLand: (r) => {
        sparksAt(r);
        setObj(obj.id, { picked: true });
        // the basket keeps it even after this flower's spot lights up again with another flower (state.basket)
        if (!(getState().basket ?? []).includes(k)) setState({ basket: [...(getState().basket ?? []), k] });
      } });
    }
    setObj(obj.id, { status: 'promised', answer: answer.id, taskId, smaller, promise: promiseId });
    if (obj.path) doorWalked();
  } else {
    // "Make it smaller" after it was sent: the same prop, the smaller task
    updatePromise(promiseId, { smaller: true, text: title });
    setObj(obj.id, { smaller: true });
  }
  const ready = line(READY_LINES);
  say(`For today: ${title}. ${ready}`);
  // No Make it smaller here (designer, 2026-12-08): it's offered when you open the prop, next to Done and Let it go.
  linger({
    kicker: 'For today',
    text: title,
    line: ready,
    exit: close(),
    seconds: 2,
    flyTo: () => promiseRect(promiseId),
    onStart: () => releasePromise(promiseId),
    onArrive: () => { catchWords(promiseId); taskReactionNow(promiseId); },
    onClose: () => { if (reducedMotion()) taskReactionNow(promiseId); }, // Reduce motion: the words don't fly, so no arrival
  });
}

// All three props are hanging: one line, no question (batch 3 also fades the other sparkles).
function plenty() {
  const text = line(PLENTY_LINES);
  say(text);
  linger({ text, exit: close() });
}

// 3. Tapping a pinned prop: what you promised, the same frameless words, and two answers, sent up like every decision
//    (swipe up, hold, or tap): "Done" first, then "Let it go" (2026-12-08: both end the thing, so they sit together;
//    Let it go is there from the start, not from the next day: it's how you put down one you don't want). Under them,
//    set apart: Make it smaller. Close it (✕, a tap outside, Esc) to leave it on the line.
function openPromise(id) {
  if (storyOpen()) return;
  const b = promises().find((x) => x.id === id);
  if (!b) return;
  openerId = null;
  react('look');
  const t = tasks[b.taskId];
  // Make it smaller here too, the same look (under Done, set apart)
  const feature = t?.smaller && !b.smaller ? { label: 'Make it smaller', onClick: () => {
    updatePromise(id, { smaller: true, text: t.smaller });
    for (const [k, v] of Object.entries(getState().objects)) if (v?.promise === id) setState({ objects: { ...getState().objects, [k]: { ...v, smaller: true } } });
    closeStory().then(() => { afterClose(false); openPromise(id); });
  } } : null;
  document.body.classList.add('obj-open');
  focusSparkle(null);
  story({
    kicker: 'For today',
    text: b.text,
    choices: [{ id: 'done', label: 'Done' }, { id: 'letgo', label: 'Let it go' }],
    onChoose: (c) => { closeStory().then(() => afterClose(false)); if (c.id === 'letgo') letGo(b); else finishPromise(b); },
    feature,
    // no ✕ here (designer, 2026-12-09): only the question you get by tapping an object has one. A tap outside or Esc
    // still leaves it on the line.
    exit: { label: 'Close', button: false, onExit: () => { closeStory().then(() => afterClose(false)); } },
  });
}

// 3b. Let it go (props-guide §2; designer, 2026-12-08): the clothespin springs open and the wind takes the prop off
//    sideways (js/promises.js letGoAway). No bird, no light, no line of words (only the screen reader hears it). The
//    creature only watches it go (a look, not Content: that's for done and rest). Its spot frees up and the object
//    lights up again quietly, as after done; the task isn't offered again today. A flower already in the basket stays:
//    you did decide, once; letting go doesn't erase that.
function letGo(b) {
  const here = getState().weather;
  const k = Object.entries(getState().objects).find(([, v]) => v?.promise === b.id)?.[0] ?? `${b.weather}:${b.object}`;
  say(`Let go: ${b.text}.`);
  setState({ letGo: [...(getState().letGo ?? []), b.taskId] });
  advanceDay('letgo'); // putting something down moves the day on too (2026-12-09)
  react('look');
  const back = () => setTimeout(() => releaseObject(k), SUNNY_WAIT * 1000);
  const gone = letGoAway(b.id, { weather: here, onGone: back });
  if (!gone) { // not on the line (shouldn't happen): let it go all the same
    setState({ promises: promises().filter((p) => p.id !== b.id) });
    releaseObject(k);
  }
}

// The object after a let go: as after done (relight), except a window: nothing was repaired, so the hole is back as
// it was, sparkling again (done would have opened it).
function releaseObject(k) {
  const v = getState().objects[k];
  if (!v) return;
  const [w, id] = k.split(':');
  const obj = objectsFor(w).find((o) => o.id === id);
  if (obj?.open) {
    const objects = { ...getState().objects };
    delete objects[k];
    setState({ objects });
    return;
  }
  setState({ objects: { ...getState().objects, [k]: { ...v, status: 'done' } } });
  relight(k);
}

// 4. Done. The bird comes for the prop; once it's out of sight the light falls where the creature is (Sunny: no light,
//    the bird flew into the sun) and the creature leans back, content. The object lights up again only after the light
//    has faded, quietly: otherwise it reads as "done one, here's your reward: another" (props-guide §2).
// The beam of light (js/lightshaft.js) is off for now (designer, 2026-12-08: the effect isn't right yet). Turn it back
// on here; with it off, every weather waits like Sunny before the object lights up again.
const LIGHT_ON = false;
const LIGHT_TIME = 8.4;   // s: the light's whole life (js/lightshaft.js: in 1.4 + stay 5.2 + out 1.8)
const SUNNY_WAIT = 2.5;   // s after the bird has gone, on Sunny (no light)
function finishPromise(b) {
  const here = getState().weather;
  const k = Object.entries(getState().objects).find(([, v]) => v?.promise === b.id)?.[0] ?? `${b.weather}:${b.object}`;
  say(`Done: ${b.text}.`);
  setState({ done: [...getState().done, b.taskId] });
  advanceDay('done');
  const carried = carryAway(b.id, {
    weather: here,
    onGone: () => {
      react('content'); // done: Content, then (fire days) warm by the fire (js/creature.js)
      warmUp();
      const lit = LIGHT_ON && getState().step === 'home' && here !== 'sunny';
      if (lit) lightOnCreature();
      markDone(k);
      setTimeout(() => relight(k), (lit ? LIGHT_TIME : SUNNY_WAIT) * 1000);
    },
  });
  if (!carried) { // not on the line (shouldn't happen): finish it all the same
    setState({ promises: promises().filter((p) => p.id !== b.id) });
    markDone(k);
    relight(k);
  }
}

// The object's own trace of the finished task: a window opens (Cloudy; permanent); everything else just counts as done.
function markDone(k) {
  const v = getState().objects[k];
  if (!v) return;
  setState({ objects: { ...getState().objects, [k]: { ...v, status: 'done' } } });
  const [w, id] = k.split(':');
  const obj = objectsFor(w).find((o) => o.id === id);
  if (obj?.open && getState().weather === w && getState().step === 'home') openWindow(k, { onLit: (r) => sparksAt(r) });
}

// Lights up again (props-guide §2): the mailbox and the pillow as they were; a flower hands its spot to another flower
// already in the same cluster (none left: that cluster stays dark); the mushrooms stay as they are (the biggest one is
// in the basket, the rest faded); a window stays open (it's permanent). The object asks the same question again, but
// never gives a task already given today.
function relight(k) {
  const [w, id] = k.split(':');
  const obj = objectsFor(w).find((o) => o.id === id);
  const v = getState().objects[k];
  if (!obj || v?.status !== 'done') return;
  if (obj.open || (obj.pick && obj.kind === 'mushroom')) return;
  if (obj.pick && obj.kind === 'flower' && !retapFlower(id)) return;
  const objects = { ...getState().objects };
  delete objects[k];
  setState({ objects });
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
  const text = line(obj.restLine); // a list of wordings (2026-12-08); the same one stays while it rests
  setObj(obj.id, { status: 'resting', restText: text });
  if (obj.path) doorWalked();
  advanceDay('rest'); // resting counts as one (designer, 2026-12-09)
  say(text);
  linger({ text, exit: close() });
}

function restingView(obj) {
  story({
    text: objState(obj.id).restText ?? line(obj.restLine),
    choices: [{ id: 'stay', label: 'Keep resting' }, { id: 'up', label: 'Get up' }],
    onChoose: (c) => {
      if (c.id === 'up') setObj(obj.id, null);
      else advanceDay('rest'); // keeping on resting is a choice too: the day moves on (designer, 2026-12-09)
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

// A twig or a fallen leaf: not a task, one tap and it's done. (Tasks are finished from their pinned prop: finishPromise.)
function finish(obj) {
  setObj(obj.id, { status: 'done' });
  toast(doneLine(obj)); // no story, just the line at the bottom
}

// The entry point the scene will call once objects live in it.
// THE WEATHER WINDOW (2026-12-09; interaction-guide §2): tap the round window on the trunk and the weather names
// appear, one at a time like any other answer. Sending one rolls the new weather in where you are (js/stage.js
// changeWeatherHere): the sky and the weather's own things fade across, the branch lifts or lowers. The day doesn't
// move on (changing the weather isn't one of the day's things), and the props on the clothesline stay.
// Today's weather isn't offered (choosing it would change nothing).
function weatherView() {
  lookAt('wxwindow');
  const here = getState().weather;
  story({
    text: 'Has the weather changed?',
    choices: weathers.filter((w) => w.id !== here).map((w) => ({ id: w.id, label: w.label })),
    onChoose: (c) => {
      closeStory().then(() => afterClose(false)); // nothing to say back: the new weather is the answer
      changeWeatherHere(c.id, { flip: () => setState({ weather: c.id }) });
    },
    exit: close(),
  });
}

// ─── THE WEATHER, ASKED AGAIN AFTER EACH STEP (decision-log §2; built 2026-12-10) ─────────────────────────────────
// Each time the day moves on because of something you did (a door's path, rest; not Skip), once the time sign has
// come down and settled the world asks again: today's weather first, as "Still rainy" (one tap keeps it), then the
// other four. Choosing another rolls it in where you are (as the weather window does); closing keeps it. Not at
// night: the day is over. What you answered is kept, in order, for the night star (state.skies: one per stretch of day).
const ASK_AFTER = 3;     // s after the time sign has settled: the landing, the prop and the creature's reaction finish first (designer, 2026-12-10: 0.9 cut in too soon)
const ASK_LATEST = 10;   // s after the step at the most, if the sign's "landed" never comes
let askTimer = 0;
const recordSky = (id) => setState({ skies: [...(getState().skies ?? []), id] });
function askWeatherAgain() {
  askTimer = 0;
  if (!home || isNight() || getState().step !== 'home') return;
  if (storyOpen() || talking() || isChangingWeather()) { askTimer = setTimeout(askWeatherAgain, 600); return; } // after what's open
  const here = getState().weather;
  const cur = weathers.find((w) => w.id === here);
  openerId = 'wxwindow';
  lookAt('wxwindow'); // the creature glances at the window, as when you tap it
  story({
    gentle: true, // fades in slowly, the answers a moment after the question (css-free: js/choice.js)
    text: line(asks.later[getState().time] ?? asks.again), // names the hour, never assumes a change (config/asks.js)
    choices: [
      { id: here, label: `Still ${cur?.label.toLowerCase() ?? here}` },
      ...weathers.filter((w) => w.id !== here).map((w) => ({ id: w.id, label: w.label })),
    ],
    onChoose: (c) => {
      recordSky(c.id);
      closeStory().then(() => afterClose(false)); // nothing said back: the sky is the answer
      if (c.id !== here) changeWeatherHere(c.id, { flip: () => setState({ weather: c.id }) });
    },
    exit: { label: 'Close', onExit: () => { recordSky(here); closeCard({ refocus: false }); } }, // closing keeps it
  });
}
subscribe((s, prev) => {
  if (s.time === prev.time || (s.time ?? 0) < (prev.time ?? 0) || isNight(s) || s.step !== 'home') return;
  const why = s.steps?.[s.steps.length - 1];
  if (why === 'skip' || why === 'jump') return; // skipping isn't a step you lived through: no question
  clearTimeout(askTimer);
  let asked = false;
  const go = () => { if (asked) return; asked = true; clearTimeout(askTimer); askTimer = setTimeout(askWeatherAgain, ASK_AFTER * 1000); };
  window.addEventListener('looma:tag-landed', go, { once: true });
  askTimer = setTimeout(go, ASK_LATEST * 1000);
});
if (location.hash.includes('dev')) window.__askWeather = askWeatherAgain; // to try the feel without walking a door

// ─── THE DOORS' PATHS (2026-12-09; decision-log §2, "explore until you can go") ───────────────────────────────────
// A door (for now the mailbox) asks its way down the designer's tree (content/paths/<door>.txt, js/paths.js): one
// question at a time, each answer a step closer, until it lands on one thing you could start within two minutes.
// Tapping the door pushes the camera in on it. Every step offers "Surprise me" (an answer picked for you); from the
// second step on, "This is enough" lands where you are. Closing (✕, a tap outside, Esc) = Not today: nothing changes.
// Landing: the suggestion hangs on the line (it dries by itself: nothing to report back), the door shows it's done
// (the mailbox: the last letters fade, the door closes, the flag comes down), and the day moves on one step.
let pathRun = null; // { obj, tree, trail: [answer labels] }

const DOOR_STEPS = false; // the birdhouse's birds and the pillow's cushions, one per answer (off, 2026-12-10)
// Resolves false when the door has no path file yet (the pillow then asks its old question).
async function pathView(obj) {
  let tree;
  try { tree = await loadPath(obj.path); } catch (e) { return false; }
  if (!tree.first || storyOpen()) return !!tree.first;
  lookAt(obj.id);
  pathRun = { obj, tree, trail: [] };
  focusOn(obj.id);
  if (obj.kind === 'mailbox') openMailbox(Math.min(4, depth(tree.first) + 1));
  askStep(tree.first, true);
  return true;
}

function askStep(step, first = false) {
  const run = pathRun;
  if (!run) return;
  story({
    care: first ? run.tree.opens ?? '' : '',
    text: step.text,
    choices: [...step.answers.map((a, i) => ({ id: String(i), label: a.label })), { id: 'surprise', label: 'Surprise me' }],
    feature: first ? null : { label: 'This is enough', onClick: () => landPath(null) },
    onChoose: (c) => {
      const a = c.id === 'surprise' ? step.answers[Math.floor(Math.random() * step.answers.length)] : step.answers[+c.id];
      if (!a) return;
      run.trail.push(a.label);
      if (run.obj.kind === 'mailbox') fadeLetter(); // one letter less for every answer (designer: just a slow fade)
      // (designer, 2026-12-10) off for now, being rethought: a bird bringing a thing for every answer, and one more
      // cushion for every answer (felt like too much). The pictures and motion stay in js/stage.js.
      if (DOOR_STEPS && run.obj.kind === 'birdhouse') birdBrings(); // a bird brings one small thing for every answer
      if (DOOR_STEPS && run.obj.kind === 'pillow') nestGrows(); // one more soft thing round the pillow: the nest
      if (!a.next) return landPath(null);
      if (a.next.type === 'land') return landPath(a.next);
      askStep(a.next);
    },
    exit: { label: 'Close', onExit: () => leavePath() },
  });
}

// Not today: the camera eases back, the door closes as it was, nothing else changes.
function leavePath() {
  const run = pathRun;
  pathRun = null;
  closeCard();
  unfocus();
  if (run?.obj.kind === 'mailbox') closeMailbox();
  if (run?.obj.kind === 'birdhouse') clearGifts();
  if (run?.obj.kind === 'pillow') clearNest();
}

// A door's path (or, until its path file exists, its old question) has been walked: the corner offers
// *Jump to night* from now on (js/corner.js; interaction-guide §7, designer 2026-12-10).
const doorWalked = () => { if (!getState().doorWalked) setState({ doorWalked: true }); };

function landPath(l) {
  const run = pathRun;
  if (!run) return;
  pathRun = null;
  doorWalked();
  const w = getState().weather;
  // "This is enough" (or an answer the file gives nowhere to go): the step you're at, in your own words
  const text = l ? landText(l, w) : `Just this for now: ${(run.trail[run.trail.length - 1] ?? '').toLowerCase()}.`;
  const says = l?.says ?? run.tree.says ?? line(READY_LINES);
  const rec = newPromise({ taskId: null, smaller: false, text, weather: w, object: run.obj.id, prop: run.obj.prop ?? 'envelope' });
  if (rec) addPromise(rec, { wait: true }); // it waits above the screen for the words, then hangs on the line
  // this door is done for today; the pillow's is rest: the creature curls up in the nest under its blanket
  // (js/creature.js), and tapping the pillow again asks Keep resting / Get up
  if (run.obj.kind === 'pillow') setObj(run.obj.id, { status: 'resting', blanket: true, restText: text, promise: rec?.id ?? null });
  else setObj(run.obj.id, { status: 'done', promise: rec?.id ?? null });
  // the day moves on as the words set off for the line, not while they're still being read (2026-12-10, feedback 2:
  // the time sign and the light changed under them). Not later than that either: the corner's Skip is back by then,
  // and a step not yet asked for could be skipped and then come on top of it.
  let moved = false;
  const moveDay = () => { if (!moved) { moved = true; advanceDay('path'); } };
  pendingReaction = run.obj.prop ?? 'envelope';
  if (run.obj.kind === 'mailbox') emptyMailbox();
  if (run.obj.kind === 'birdhouse') residentFliesOff(); // someone was reached: the bird that lives there flies off
  if (run.obj.kind === 'pillow') nestKept(); // the nest stays; the creature curls up in it (its reaction: the pillow prop's)
  say(`For today: ${text} ${says}`);
  linger({
    kicker: 'For today',
    text,
    line: says,
    exit: close(),
    seconds: 3,
    ...(rec ? { flyTo: () => promiseRect(rec.id), onStart: () => { releasePromise(rec.id); moveDay(); } } : {}),
    onArrive: () => { if (rec) catchWords(rec.id); taskReactionNow(rec?.id ?? null); },
    onClose: () => { unfocus(); if (reducedMotion() || !rec) taskReactionNow(rec?.id ?? null); moveDay(); },
  });
}

export function openObject(id) {
  if (id === 'creature') return startle(); // tapped: it startles for a moment (js/creature.js)
  if (storyOpen() || talking()) return; // a question or the small talk is open
  if (isChangingWeather()) return; // a new weather is rolling in
  if (id === 'wxwindow') { openerId = id; return weatherView(); } // the weather window (interaction-guide §2)
  react('look', id); // a tap: just a glance toward it (js/creature.js)
  // the small talk spots (2026-12-08): the campfire flares, the sheltering branch rustles and shakes off water
  // (js/rustle.js), a hanging cloud swings; then the world may ask (js/steps/talk.js). None of them is a task.
  if (id === 'fire' || id === 'shelter' || id.startsWith('cloud')) {
    const asks = spotTapped(id);
    if (asks) lookAt(id); // it keeps looking at it while the world asks (until the talk ends: js/steps/talk.js)
    else if (id === 'shelter') say('The branch rustles and shakes off a few drops.');
    return;
  }
  tappedObject(); // reaching for something else: the creature puts its tea down
  const obj = objectsFor(getState().weather).find((o) => o.id === id);
  if (!obj) return;
  openerId = id;
  const s = objState(id);
  if (s.status === 'done' || s.status === 'promised') return; // promised: its prop hangs in the sky
  if (obj.tap === 'toss') {
    // the creature goes to warm itself only after the twig has landed and the fire has flared (designer, 2026-12-06)
    // the fire grows a little as the twig lands (the flare then settles back to the new size)
    tossToFire(id, { onFlare: (r) => { feedFire(); sparksAt(r); setTimeout(warmUp, 350); } });
    return finish(obj);
  }
  if (obj.tap === 'gather') {
    // a fallen leaf onto the pile (Stormy, 2026-12-08); the pile shows (or grows) once it lands. Kept for the day:
    // the leaves come back each visit like the twigs, the pile stays (a reserve for a foggy day)
    tossToPile(id, { onLand: () => { addToPile(); syncGone(); } });
    return finish(obj);
  }
  if (obj.tap === 'stack') return stoneTap(id); // Foggy's stones (2026-12-08)
  if (s.status === 'resting') return restingView(obj);
  if (obj.path) { // a door: its path (the pillow, until its path file exists, asks its old question)
    if (promises().length >= 3) return plenty();
    pathView(obj).then((ok) => { if (!ok && obj.tap !== 'path') askView(obj); });
    return;
  }
  if (promises().length >= 3 && !isToss(obj)) return plenty();
  askView(obj);
}

// Foggy's stones (2026-12-08): a loose stone goes on top of the stack; a stone on the stack knocks the whole stack
// down. Not a task: no question, no state beyond today's stack (js/stage.js keeps it). One quiet line when all stand.
function stoneTap(id) {
  if (isStacked(id)) {
    toppleStones();
    drawObjects(); // they're loose again: swipeable
    return;
  }
  if (!stackStone(id)) return;
  drawObjects(); // on the stack: no longer swipeable, and its button now knocks the stack down
  const all = objectsFor(getState().weather).filter((o) => o.tap === 'stack').length;
  if (stackSize() === all) setTimeout(() => toast('Steady.'), 900);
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
  setGone(objectsFor(w).filter((o) => {
    const s = objState(o.id);
    return s.picked || (o.pick && s.status === 'promised') || ((isToss(o) || o.open) && s.status === 'done');
  }).map((o) => o.id));
  // The leaf bed on the rug (2026-12-08, second pass): every two of Stormy's leaves make one small bed, two at most;
  // a leaf still waiting for its pair lies loose on the rug. Shown in every weather once it's there.
  const n = getState().objects[PILE]?.leaves ?? 0;
  const pile = [];
  if (n >= 2) pile.push('bed:1');
  if (n >= 4) pile.push('bed:2');
  if (n === 1) pile.push('bed:loose1');
  if (n === 3) pile.push('bed:loose2');
  if (n >= 5) pile.push('bed:loose3');
  setFireScale(fireScale());
  // the basket shows what was gathered today, on any day (flowers from Sunny, mushrooms from Cloudy: in it from the
  // moment they were decided on); a window shows its frame once it's opened (the same fill pictures)
  setBasketFill([...new Set([...(getState().basket ?? []), ...Object.entries(getState().objects).filter(([k, v]) => v?.picked || (v?.status === 'done' && /:win\d/.test(k))).map(([k]) => k)]), ...pile]);
}
// How many leaves are on the pile today (in memory, like the twigs: a reload is a new day)
const PILE = 'stormy:pile';

// The campfire (designer, 2026-12-08, second pass): it starts a little smaller and each twig makes it a little bigger,
// up to its full size (what it was before) after three. Today only (in memory). Stormy has no twigs: its fire is full,
// holding out against the wind. (This replaces "the fire never grows": see the decision log.)
const FIRE_MIN = 0.74, FIRE_STEP = (1 - FIRE_MIN) / 3;
function fireScale() {
  const w = getState().weather;
  if (!objectsFor(w).some((o) => o.tap === 'toss')) return 1; // no twigs today (Stormy, Foggy): a full fire
  const fed = getState().objects[`${w}:fire`]?.twigs ?? 0;
  return Math.min(1, FIRE_MIN + FIRE_STEP * fed);
}
function feedFire() {
  const w = getState().weather, objects = { ...getState().objects };
  objects[`${w}:fire`] = { twigs: (objects[`${w}:fire`]?.twigs ?? 0) + 1 };
  setState({ objects });
  setFireScale(fireScale());
}
function addToPile() {
  const objects = { ...getState().objects };
  objects[PILE] = { leaves: (objects[PILE]?.leaves ?? 0) + 1 };
  setState({ objects });
}

let showing = false; // the objects are out (once the camera has arrived)
// Night (designer, 2026-12-09): once the night sign drops, the day is over and nothing can be done any more. Every
// sparkle goes out and every object, prop and spot stops answering; the world then fades into the ending (js/day.js).
const isNight = (s = getState()) => (s.time ?? 0) >= TIMES.length - 1;
function nightfall() {
  closeCard({ refocus: false });
  closeTalk();
  hideHint();
  focusSparkle(null);
  hideHotspots(); // the sparkles go with their buttons
  showing = false;
  document.body.classList.add('day-over'); // css/promises.css: the props on the line stop taking taps
}
// The third thing of the day is done (designer, 2026-12-09): the day is complete, so from that moment nothing can be
// tapped any more: the sparkles go out and objects, props and spots stop answering, as at night. The words that are
// showing (the rest line, the reply) stay until they fade; the creature's reaction and the bird play on. Night then
// falls (nightfall above).
function dayDone() {
  if (!home) return;
  closeTalk();
  hideHint();
  focusSparkle(null);
  hideHotspots();
  showing = false;
  document.body.classList.add('day-over');
}
window.addEventListener('looma:day-done', dayDone);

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
  const { hinted } = getState();
  home.querySelector('[data-hint]').hidden = !hintOn || storyOpen(); // when it shows: see the hint, below
  setAttention(!hinted); // until the first tap, the sparkles say "look here" a little louder (2026-12-07)
  syncGone();
  if (!showing) return;
  const list = objectsFor(getState().weather);
  // a promised object has no effect at all and isn't a button (out of the keyboard order too) until its task is done
  const items = list.filter((o) => objState(o.id).status !== 'promised').map((o) => {
    const s = objState(o.id);
    const state = s.status ?? 'idle';
    const note = { resting: ', resting' }[state] ?? '';
    return {
      id: o.id,
      label: o.tap === 'stack' && isStacked(o.id) ? 'The stone stack' : `${o.label}${note}`,
      state,
      ...(SPARK[o.kind] ?? SPARK.mailbox),
      delay: 0,
      keepBright: o.kind === 'pillow',
      flick: isToss(o) || (o.tap === 'stack' && !isStacked(o.id)), // twigs, fallen leaves, loose stones: tap, or swipe up
      door: DOORS.has(o.kind),
    };
  });
  // The weather window (2026-12-09): no sparkle (sparkles mean something to do; this stays quiet, one weather a day
  // is the norm). Only the round sky inside the bark is the button (the hole in window_weather.json).
  items.push({ id: 'wxwindow', label: 'Change the weather', state: 'idle', preset: null, anchor: [0.5, 0.52], delay: 0, area: [0.2, 0.23, 0.8, 0.81] });
  // The campfire: a button with no sparkle (preset null). Its button only shows where the scene has a fire.
  items.push({ id: 'fire', label: 'Campfire', state: 'idle', preset: null, anchor: [0.5, 0.5], delay: 0 });
  // The creature: a button with no sparkle too; tapping it makes it startle (2026-12-06). First in the list, so
  // where its box overlaps an object (the pillow behind it), the object's button is on top and wins the tap.
  items.unshift({ id: 'creature', label: 'The creature', state: 'idle', preset: null, anchor: [0.5, 0.5], delay: 0 });
  // The sheltering branch (Rainy, Stormy) (2026-12-07): no sparkle, a tap rustles it. First of all, so every object and the
  // creature win where their boxes overlap it; only its canopy is a button (the picture's u 0–0.72, v 0.38–0.86).
  // Its button only shows where the scene has the branch (Rainy and Stormy, layer 4).
  items.unshift({ id: 'shelter', label: 'The branch over the fire', state: 'idle', preset: null, anchor: [0.4, 0.6], delay: 0, area: [0, 0.38, 0.72, 0.86] });
  // The hanging clouds (Sunny, Cloudy; 2026-12-08): small talk spots, no sparkle. Only the cloud is a button, not its
  // string (the picture's lower part, v 0.78–1). A button only shows for a cloud this screen can see (js/hotspots.js).
  for (const id of CLOUD_SPOTS) {
    // named by where it hangs on this screen (js/hotspots.js placeName): three alike names told a screen reader nothing
    items.unshift({ id, label: 'Hanging cloud', place: true, state: 'idle', preset: null, anchor: [0.5, 0.9], delay: 0, area: [0.08, 0.78, 0.92, 1] });
  }
  // (2026-12-10, feedback 4) The list above is in tap order: where two buttons overlap, the later one wins. That stays,
  // as each button's stacking (`hit`). The keyboard and screen reader order follows meaning instead: the three doors,
  // the creature, the weather window, the things to play with, the fire, and the hanging clouds last.
  items.forEach((it, i) => { it.hit = i + 1; });
  const rank = (it) => (it.door ? 0 : it.id === 'creature' ? 1 : it.id === 'wxwindow' ? 2 : it.place ? 5 : it.id === 'fire' || it.id === 'shelter' ? 4 : 3);
  items.sort((a, b) => rank(a) - rank(b) || a.hit - b.hit);
  setRestDim(isResting());
  updateHotspots(items);
  return items;
}

let unsub = null;

// ─── "Tap something that sparkles." (designer, 2026-12-08) ─────────────────────
// It used to show as soon as the camera arrived, while the clouds and the branch were still being lowered in and
// couldn't be tapped yet. Now:
//   - first visit (nobody has tapped an object yet): it waits until every piece has finished entering, then a
//     little longer (HINT_AFTER), so the world is really ready and you've had a moment to look around
//   - it doesn't stay: it fades after HINT_HOLD, or as soon as you tap something that answers
//   - MISSES taps in a row that land on nothing you can tap bring it back (for the same while)
const HINT_AFTER = 2.5; // s after everything has settled
const HINT_HOLD = 6;    // s it stays
const MISSES = 3;       // taps in a row on nothing tappable
let hintOn = false, hintTimer = null, misses = 0;

const hintEl = () => home?.querySelector('[data-hint]');
function showHint() {
  const h = hintEl();
  if (!h || !showing || storyOpen() || talking()) return;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(hideHint, HINT_HOLD * 1000);
  if (hintOn) return;
  hintOn = true;
  h.hidden = false;
  window.gsap.fromTo(h, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.15 : 0.8 });
}
function hideHint() {
  clearTimeout(hintTimer);
  hintTimer = null;
  const h = hintEl();
  if (!hintOn || !h) { hintOn = false; return; }
  hintOn = false;
  window.gsap.to(h, { opacity: 0, duration: reducedMotion() ? 0.15 : 0.6, onComplete: () => { if (!hintOn) h.hidden = true; } });
}
// every piece of the scene has finished entering (clouds and branch lowered, things pushed up): js/stage.js marks
// a piece with data-entering until its entrance ends
function settled(card) {
  return new Promise((done) => {
    const check = () => {
      if (home !== card) return;
      if (document.querySelector('#stage [data-entering]')) setTimeout(check, 200);
      else done();
    };
    check();
  });
}
// a tap anywhere: on something that answers (an object, a cloud, the fire, the creature, a prop, any button) or not
function onSceneTap(e) {
  if (!home || !showing || storyOpen() || talking()) { misses = 0; return; }
  if (e.target.closest?.('button, a, [role="button"], .hotspot, [data-obj]')) {
    misses = 0;
    hideHint();
    return;
  }
  if (++misses >= MISSES) { misses = 0; showHint(); }
}

// the hanging clouds' tap ids (config/scenes.js): the meadow's four, the two hung for phones and for Cloudy,
// and layer 4's (Rainy, Stormy, Foggy): those only swing, nothing asks there (2026-12-08: every visible cloud is tappable)
const DOORS = new Set(['mailbox', 'birdhouse', 'pillow']); // the three doors (decision-log §2): first for the keyboard
const CLOUD_SPOTS = ['cloud_left', 'cloud_small_left', 'cloud_right', 'cloud_sunny', 'cloud_cloudy', 'cloud_cloudy2', 'cloud_cloudy3', 'cloud_cloudy4',
  'cloud4_left', 'cloud4_right', 'cloud4_back'];

export const homeStep = {
  render(card) {
    home = card;
    startTalkVisit(); // a new visit: spots closed with "not today" may ask again
    newVisit(); // and the objects draw their answers again (js/options.js)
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
    // "Skip to afternoon / dusk / night" sits small and quiet in the top-right corner (designer, 2026-12-09; it
    // replaced Return). It waits until the camera has arrived, and the ✕ takes its place while a question is open.
    // Outside the card on purpose: the card is moved with transforms, which would carry a fixed button along.
    // Keyboard order: it's last in the page, so Tab reaches the scene's objects first.
    const back = makeDaySkip(); // js/corner.js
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
    onPromiseTap(openPromise);
    showing = false;
    hintOn = false;
    misses = 0;
    clearTimeout(hintTimer);
    document.removeEventListener('pointerdown', onSceneTap, true);
    document.addEventListener('pointerdown', onSceneTap, true);
    refillTwigs();
    drawObjects();

    // Wait for the camera to arrive, then the objects. The small talk waits for a tap on the campfire.
    card.classList.add('is-waiting');
    const showObjects = () => {
      if (home !== card) return;
      const after = card.querySelector('[data-after-arrival]');
      after.hidden = false;
      showDaySkip(back, reducedMotion());
      if (!(getState().skies ?? []).length) recordSky(getState().weather); // the day's first sky (the night star starts here)
      if (isNight()) return nightfall(); // back in the world after night fell: nothing to tap
      showing = true;
      showHotspots([], openObject);
      drawObjects();
      window.gsap.fromTo(after, { opacity: 0 }, { opacity: 1, duration: reducedMotion() ? 0.2 : 0.5 });
      // first visit: the hint, once the world is really ready (see the hint, above)
      if (!getState().hinted) {
        settled(card).then(() => setTimeout(() => {
          if (home === card && !getState().hinted) showHint();
        }, (reducedMotion() ? 0.5 : HINT_AFTER) * 1000));
      }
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
        clearLight(); // the light belongs to this moment in this scene
        hideHotspots();
        focusSparkle(null);
        back.remove();
        showing = false;
        hideHint();
        document.removeEventListener('pointerdown', onSceneTap, true);
        unsub?.();
        unsub = null;
        home = null;
        return;
      }
      if (s.time !== prev.time && isNight(s)) { nightfall(); return; }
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
