// Which answers an object offers this visit, and which task each answer gives (2026-12-08;
// claude/interaction-guide.md "Rotating options"; decision log "定義重大事件").
//
// Testing the same objects every day felt repetitive: the same question, the same three answers. So:
//   - each object has a pool of answers; an answer can give different tasks for each chapter picked in the
//     opening (state.chapter: 'moving' | 'job' | 'lot'). An answer with no task for the chapters picked doesn't show.
//   - at most MAX_OPTIONS answers show at once. The way out (the pillow's Rest, the mushrooms' Nothing) is always
//     there and isn't counted.
//   - answers shown last time are less likely this time, and never the very same set twice in a row.
//   - a small talk tag only makes an answer more likely (answer.tags); it never hides one (interaction-guide §6).
//   - within one visit nothing changes: close a question and open it again, it's the same answers and the same task.
//     A new visit (back to the weather screen, another weather) draws again. Reshuffling on every tap would turn the
//     object into a slot machine.
//   - the tasks under one answer take turns too: each visit starts the list somewhere else.
//
// answer.tasks: an array (every chapter) or { any, moving, job, lot } (task ids, config/tasks.js).
// Memory only, like the rest of state.

import { getState } from './state.js';
import { tasks } from '../config/tasks.js';

export const MAX_OPTIONS = 3;
const LAST_SHOWN = 0.25; // weight of an answer that showed last time
const TAGGED = 2;        // weight of an answer a small talk tag points to
const TAKEN = 0.05;      // weight of an answer whose tasks are all given already (it can still show, greyed)

export const isExit = (a) => !!(a.rest || a.none);

let visit = 0;
const shown = new Map(); // 'weather:objectId' → { visit, ids }
export const newVisit = () => { visit += 1; };

// The answer's candidate tasks for the chapters picked, in the order this visit tries them.
export function answerTasks(a) {
  const t = a.tasks;
  if (!t) return [];
  let list;
  if (Array.isArray(t)) list = t;
  else {
    list = [];
    for (const k of [...(getState().chapter ?? []), 'any']) {
      for (const id of t[k] ?? []) if (!list.includes(id)) list.push(id);
    }
  }
  list = list.filter((id) => tasks[id]);
  if (list.length < 2) return list;
  const start = (visit + hash(a.id)) % list.length; // take turns, but stay put within a visit
  return [...list.slice(start), ...list.slice(0, start)];
}

// The answers to show now, in the object's own order. isFree(a): does the answer still have a task to give?
export function optionsFor(weather, obj, isFree) {
  const k = `${weather}:${obj.id}`;
  const pool = (obj.answers ?? []).filter((a) => isExit(a) || answerTasks(a).length);
  const prev = shown.get(k);
  if (prev && prev.visit === visit) {
    const kept = pool.filter((a) => prev.ids.includes(a.id));
    if (kept.length) return kept;
  }
  const others = pool.filter((a) => !isExit(a));
  let pick = others;
  if (others.length > MAX_OPTIONS) {
    const last = new Set(prev?.ids ?? []);
    const tags = getState().tags ?? [];
    const weight = (a) => (isFree(a) ? 1 : TAKEN)
      * (last.has(a.id) ? LAST_SHOWN : 1)
      * ((a.tags ?? []).some((t) => tags.includes(t)) ? TAGGED : 1);
    pick = sample(others, MAX_OPTIONS, weight);
    // never the very same set twice in a row: swap one for something that didn't show last time
    if (prev && pick.every((a) => last.has(a.id))) {
      const fresh = others.filter((a) => !last.has(a.id));
      if (fresh.length) pick[Math.floor(Math.random() * pick.length)] = fresh[Math.floor(Math.random() * fresh.length)];
    }
  }
  const ids = pool.filter((a) => isExit(a) || pick.includes(a)).map((a) => a.id);
  shown.set(k, { visit, ids });
  return pool.filter((a) => ids.includes(a.id));
}

// n items, without repeats, each drawn by its weight.
function sample(items, n, weight) {
  const left = items.map((a) => ({ a, w: Math.max(weight(a), 0.0001) }));
  const out = [];
  while (out.length < n && left.length) {
    let r = Math.random() * left.reduce((s, x) => s + x.w, 0);
    let i = 0;
    while (i < left.length - 1 && (r -= left[i].w) > 0) i += 1;
    out.push(left.splice(i, 1)[0].a);
  }
  return out;
}

function hash(s) {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}
