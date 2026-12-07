// One place that holds where the user is in the loop.
// Kept in memory only: refreshing the page starts over.

const initial = () => ({
  step: 'feeling',   // feeling → home (small talk is asked in the scene; "What's on your mind?" is off for now) (tappable objects; Cloudy / Stormy / Foggy: notyet)
  weather: null,     // id from config/weathers.js
  talk: {},          // small talk answers: { questionId: optionId }
  tags: [],          // tags from 'remember' small talk (unlock tasks later)
  mind: null,        // id from config/intents.js
  intent: null,      // task type that answer points to: 'farewell' | 'errand'
  taskId: null,      // (old placeholder steps) id from config/tasks.js
  done: [],          // task ids finished this session (so they aren't offered again)
  objects: {},       // tappable objects, keyed 'weather:id' → { status, answer, taskId, smaller }
                     //   status: 'chosen' (task picked) | 'done' | 'resting' (pillow: other sparkles fade); absent = untouched
  hinted: false,     // "Tap something that sparkles." shows until the first tap
  lanternHue: 0,     // which color the lantern is on (rotates, never counts up)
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

// Testing shortcut: index.html#step=mind&weather=rainy
export function readHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const patch = {};
  for (const key of ['step', 'weather', 'mind', 'intent', 'taskId']) {
    if (params.has(key)) patch[key] = params.get(key);
  }
  return patch;
}
