// One place that holds where the user is in the loop.
// Kept in memory only: refreshing the page starts over.

const initial = () => ({
  step: 'feeling',   // feeling (choose the weather) → home (the scene with its tappable objects)
  weather: null,     // id from config/weathers.js
  chapter: ['job'],  // chapters picked in the opening: 'job' | 'moving' | 'lot' (Just a lot at once). The opening
                     // isn't built yet, so this is Skip's default: Changing jobs alone (decision-log §2, 2026-12-09); test others with #chapter=lot
  talk: {},          // small talk answers: { questionId: optionId }
  tags: [],          // tags from 'remember' small talk (unlock tasks later)
  done: [],          // task ids finished this session (so they aren't offered again)
  letGo: [],         // task ids let go this session: not offered again that day either (you said no; 2026-12-08)
  objects: {},       // tappable objects, keyed 'weather:id' → { status, answer, taskId, smaller, promise, picked }
                     //   status: 'promised' (its prop hangs from the top of the screen: no sparkle, can't be tapped) | 'done' |
                     //           'resting' (pillow: other sparkles fade); absent = can be tapped
                     //   picked: a flower / mushroom that went into the basket when it was decided on (stays gone)
  basket: [],        // what went into the basket today, 'weather:id' (kept when a flower's spot lights up again with another flower)
  promises: [],      // hanging task props, all weathers (js/promises.js): { id, taskId, smaller, text, weather, object, prop, slot }
                     //   plain data, so it could be saved as it is later (2026-12-07: memory only for now)
  hinted: false,     // "Tap something that sparkles." shows until the first tap
  lanternHue: 0,     // which color the lantern is on (rotates, never counts up)
  day: 1,            // which day of the chapter (fast-forward later)
  time: 0,           // the hour the light is in (js/day.js, the demo clock): 0 morning, 1 afternoon, 2 dusk, 3 night;
                     //   moves by itself (2026-12-10)
  night: false,      // dusk has come: the sign reads Night, the pillow is a bed (js/day.js)
  asleep: false,     // the bed was tapped at night: the creature sleeps, the ending follows (js/day.js sleepNow)
  skipped: false,    // *Skip to end* was used (no weather question at dusk)
  skies: [],         // the day's weathers in order, for the night star: the first at arrival, then the answer at dusk,
                     //   then any change through the weather window at night (js/steps/home.js)
  fortunes: [],      // the fortune of each landing today that has one, in order (the night star shows the latest; js/endday.js)
  doorWalked: false, // a door's path has been walked today: the corner offers *Skip to end* (js/corner.js, 2026-12-10)
});

let state = initial();
const listeners = new Set();

export const getState = () => state;

export function setState(patch) {
  const prev = state;
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn(state, prev));
}

export const go = (step) => setState({ step });

export const reset = () => setState(initial());

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Testing shortcut: index.html#step=home&weather=rainy
export function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const patch = {};
  for (const key of ['step', 'weather']) {
    if (params.has(key)) patch[key] = params.get(key);
  }
  if (params.has('chapter')) patch.chapter = params.get('chapter').split(',').filter(Boolean); // #chapter=lot or job,moving
  return patch;
}
