// Small talk: the world asks one caring question when you touch something that moves by itself (2026-12-08;
// interaction-guide §6). What sparkles gives you something to do; what moves by itself talks with you:
//   fire  – the campfire (Rainy, Stormy, Foggy): it flares
//   crown – the sheltering branch (Rainy, Stormy): it rustles (js/rustle.js)
//   cloud – a hanging cloud (Sunny, Cloudy): it swings on its string (stage.js swingCloud)
// Every tap gets the spot's own answer first; a question follows only if one is waiting for that spot.
// Nobody in particular is speaking and there's no voice: it's a conversation with the world.
// (2026-12-06 to 12-08 it was the campfire alone, once per visit.)
//
// When a question can come (all in memory; reloading is a new day):
//   - each question once a day (getState().talk[id] is set once it's answered)
//   - a pause of GATE ms after any talk ends, shared by every spot: you can keep talking, just not back to back
//   - closing one (✕, a tap outside, Escape) means "not today" for that spot: it stops asking this visit; the
//     other spots still can. A new visit (entering the scene again) clears it.
// Which spot a question belongs to: its `spot` in config/smalltalk.js (no `spot` = the fire, as before).
//
// Frameless, like a storybook (js/choice.js): the question sits on the scene, the answers come one at a time and
// are sent up. Answers can carry signal tags (config/smalltalk.js `tags`); a new tag replaces the others of its
// group (TAG_GROUPS: the latest answer wins). Tags only ever change the order things are offered in.
//
// For the creature: after an answer, a 'looma:react' event goes out on window with
//   detail: { questionId, optionId, pose, reaction }   (pose e.g. 'drink'; may be undefined)
// The creature listens for it and swaps its picture (js/creature.js). When the answer has a pose, that IS the
// reaction (no text, 2026-12-06); otherwise the reaction shows as a line of story text that fades by itself.

import { smalltalk } from '../../config/smalltalk.js';
import { getState, setState } from '../state.js';
import { flareFire, swingCloud } from '../stage.js';
import { rustleBranch } from '../rustle.js';
import { sparksAt, focusSparkle } from '../hotspots.js';
import { openStory, lingerStory, closeStory, storyOpen } from '../choice.js';
import { reducedMotion } from '../motion.js';

const REACTION_HOLD = 4; // s the reaction stays (tap anywhere to let it go sooner)
const GATE = 30000;      // ms after a talk ends before any spot may ask again (designer, 2026-12-08)
// s between the spot's own answer and the question: let the flare / rustle / swing be seen first
// (2026-12-08: crown 0.75 → 1.2, cloud 0.6 → 0.9: the drops, leaves and swing were hidden by the dimming too soon)
const AFTER = { fire: 0.35, crown: 1.2, cloud: 0.9 };
const RETRY = 200, TRIES = 12; // ms, times: a spot that can't move yet (the branch still lowering in) is tried again
// signal tags (Looma Task Script, Small talk tab): a new one replaces the others in its group
const TAG_GROUPS = [['out', 'home'], ['people', 'alone'], ['todo', 'next', 'goodbye'], ['small_task', 'unwind', 'company']];

let open = false;        // a talk is showing (or about to, right after the spot's own answer)
let openId = null;       // the button it was opened from (focus goes back there)
let wait = null;         // the delayed call that opens the question
let lastEnd = -Infinity; // when the last talk ended (performance.now())
const skipped = new Set(); // spots closed with "not today" this visit

export const spotOf = (id) => (id === 'fire' ? 'fire' : id === 'shelter' ? 'crown' : id.startsWith('cloud') ? 'cloud' : null);
export const talking = () => open;

// the next question this spot may ask now, or null
function nextQuestion(spot) {
  if (skipped.has(spot) || performance.now() - lastEnd < GATE) return null;
  const { weather, talk } = getState();
  return smalltalk.find((q) => (q.spot ?? 'fire') === spot && q.weathers.includes(weather) && !(q.id in talk)) ?? null;
}

// the spot's own answer to a touch; false when it can't answer right now (the branch still swinging in)
function answer(spot, id) {
  if (spot === 'fire') { flareFire({ onFlare: sparksAt }); return true; }
  if (spot === 'crown') return rustleBranch();
  return swingCloud(id);
}

function done() {
  if (!open) return;
  open = false;
  lastEnd = performance.now();
  document.body.classList.remove('talk-open');
  focusSparkle(null);
  document.querySelector(`.hotspot[data-obj="${openId}"]`)?.focus({ preventScroll: true });
}
const finish = () => closeStory().then(done);

// One of the talk spots was tapped (its button id: 'fire', 'shelter', 'cloud_…'). Returns true if a question is
// coming, so the caller can stay quiet; the spot's own answer (flare, rustle, swing) always happens here.
export function spotTapped(id) {
  const spot = spotOf(id);
  if (!spot || open || storyOpen()) return false;
  const q = nextQuestion(spot);
  if (!q) { answer(spot, id); return false; }
  open = true;
  openId = id;
  // every tap shows its answer first (designer, 2026-12-08: the first tap on the branch asked without rustling, because
  // the branch was still being lowered in). Not moved yet: try again shortly; the question waits for it.
  let tries = 0;
  const go = () => {
    wait = null;
    if (!open) return;
    if (!answer(spot, id) && ++tries < TRIES) { wait = setTimeout(go, RETRY); return; }
    wait = setTimeout(() => ask(q, spot), (reducedMotion() ? 0 : AFTER[spot]) * 1000);
  };
  go();
  return true;
}

function ask(q, spot) {
  wait = null;
  if (!open || storyOpen()) { open = false; return; }
  document.body.classList.add('talk-open'); // the scene's objects wait while the talk is open
  focusSparkle(openId); // the spots have no sparkle: the others rest while it talks
  openStory({
    text: q.question,
    choices: q.options.map((o) => ({ id: o.id, label: o.label })),
    exit: {
      label: 'Close', // closing it means "not today" for this spot (the others may still ask)
      onExit: () => {
        skipped.add(spot);
        finish();
      },
    },
    onChoose: (c) => {
      const opt = q.options.find((o) => o.id === c.id);
      setState({ talk: { ...getState().talk, [q.id]: opt.id }, tags: withTags(q, opt) });
      const detail = { questionId: q.id, optionId: opt.id, pose: opt.pose, reaction: opt.reaction };
      window.dispatchEvent(new CustomEvent('looma:react', { detail }));
      if (!opt.reaction) return finish();
      const live = document.getElementById('announce');
      if (live) live.textContent = opt.reaction;
      // the creature shows it (js/creature.js: the cup in its hands), so no line of text; screen readers still hear it
      if (opt.pose && detail.shown !== false) return finish(); // shown false: the creature is off the screen
      // the reaction stays a moment, then fades by itself
      lingerStory({ text: `<em>${opt.reaction}</em>`, seconds: REACTION_HOLD, onClose: done });
    },
  });
}

// today's tags after this answer: `tag` (one, the old field) and `tags` (a list, the signal tags). A 'remember'
// question's old tag replaces the tags of its own options; a signal tag replaces the others of its group.
function withTags(q, opt) {
  let tags = getState().tags;
  if (q.kind === 'remember' && opt.tag) tags = [...tags.filter((t) => !q.options.some((o) => o.tag === t)), opt.tag];
  for (const t of opt.tags ?? []) {
    const group = TAG_GROUPS.find((g) => g.includes(t)) ?? [t];
    tags = [...tags.filter((x) => !group.includes(x)), t];
  }
  return tags;
}

// Entering the scene again is a new visit: spots closed with "not today" may ask again (the 30 s pause still holds).
export function startTalkVisit() {
  skipped.clear();
}

// Leaving the scene (Return, a new weather) takes an open talk with it.
export function closeTalk() {
  if (wait) { clearTimeout(wait); wait = null; }
  if (!open) return;
  open = false;
  lastEnd = performance.now();
  document.body.classList.remove('talk-open');
  focusSparkle(null);
  closeStory();
}

// the retired "not yet" screen (js/steps/checkin.js) still opens the campfire's talk this way
export const fireTalk = () => spotTapped('fire');
