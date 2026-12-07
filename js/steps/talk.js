// Small talk, opened by tapping the campfire (2026-12-06; before that it popped up as soon as the camera
// arrived, which got in the way of the first thing people want to do in a world like this: reach out and
// touch it). Nobody in particular is speaking and there's no voice: it's a conversation with the world.
// The campfire has no sparkle or extra effect; its flames already move, which is enough to invite a tap.
//
// Frameless, like a storybook (js/choice.js, 2026-12-06 evening; replaces the reply bubbles): the question
// sits on the scene, the answers come one at a time and are sent up. Closing it (the ✕, a tap outside, Escape)
// means "not today". At most one question per visit: once it's answered or skipped,
// tapping the fire again only makes it flare up for a moment (sparks, no question).
// Copy and reactions: config/smalltalk.js (from the Looma Task Script sheet).
// Only weathers with a campfire ask for now (Rainy, Stormy, Foggy); Sunny / Cloudy: later (decision log).
//
// For the creature: after an answer, a 'looma:react' event goes out on window with
//   detail: { questionId, optionId, pose, reaction }   (pose e.g. 'drink'; may be undefined)
// The creature listens for it and swaps its picture (js/creature.js). When the answer has a pose, that IS the
// reaction (no text, 2026-12-06); otherwise the reaction shows as a line of story text that fades by itself.

import { smalltalk } from '../../config/smalltalk.js';
import { getState, setState } from '../state.js';
import { flareFire } from '../stage.js';
import { sparksAt, focusSparkle } from '../hotspots.js';
import { openStory, lingerStory, closeStory, storyOpen } from '../choice.js';

const REACTION_HOLD = 4; // s the reaction stays (tap anywhere to let it go sooner)

let open = false; // the small talk is showing

const questionFor = (w) => smalltalk.find((x) => x.weathers.includes(w));

function done() {
  if (!open) return;
  open = false;
  document.body.classList.remove('talk-open');
  focusSparkle(null);
  document.querySelector('.hotspot[data-obj="fire"]')?.focus({ preventScroll: true });
}
const finish = () => closeStory().then(done);

// The campfire was tapped: ask today's question, or (already asked) just let the fire flare.
export function fireTalk() {
  if (open || storyOpen()) return;
  const q = questionFor(getState().weather);
  if (!q || q.id in getState().talk) {
    flareFire({ onFlare: sparksAt });
    return;
  }
  open = true;
  document.body.classList.add('talk-open'); // the scene's objects wait while the talk is open
  focusSparkle('fire'); // the fire has no sparkle: the others rest while it talks
  openStory({
    text: q.question,
    choices: q.options.map((o) => ({ id: o.id, label: o.label })),
    exit: {
      label: 'Close', // closing it means "not today": it won't ask again this visit
      onExit: () => {
        setState({ talk: { ...getState().talk, [q.id]: null } }); // skipped: don't ask again
        finish();
      },
    },
    onChoose: (c) => {
      const opt = q.options.find((o) => o.id === c.id);
      const tags = getState().tags.filter((t) => !q.options.some((o) => o.tag === t));
      if (q.kind === 'remember' && opt.tag) tags.push(opt.tag);
      setState({ talk: { ...getState().talk, [q.id]: opt.id }, tags });
      window.dispatchEvent(new CustomEvent('looma:react', {
        detail: { questionId: q.id, optionId: opt.id, pose: opt.pose, reaction: opt.reaction },
      }));
      if (!opt.reaction) return finish();
      const live = document.getElementById('announce');
      if (live) live.textContent = opt.reaction;
      // the creature shows it (js/creature.js: the cup in its hands), so no line of text; screen readers still hear it
      if (opt.pose) return finish();
      // the reaction stays a moment, then fades by itself (until the creature can show it instead)
      lingerStory({ text: `<em>${opt.reaction}</em>`, seconds: REACTION_HOLD, onClose: done });
    },
  });
}

// Leaving the scene (Start over, a new weather) takes an open talk with it.
export function closeTalk() {
  if (!open) return;
  open = false;
  document.body.classList.remove('talk-open');
  focusSparkle(null);
  closeStory();
}
