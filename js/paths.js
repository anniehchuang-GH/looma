// The doors' paths (2026-12-09; decision-log §2, "explore until you can go"). Each door (the mailbox, the pillow, the
// birdhouse) asks its way down a tree written by the designer in a plain text file, content/paths/<door>.txt, until
// it lands on one thing you could start within two minutes. The file's own header explains how to write it.
//
//   loadPath(name) → { opens, says, first } (fetched fresh each time, so an edited file shows on the next open)
//   step = { type: 'ask', text, answers: [{ label, next }] } | { type: 'land', text, says, weather: { sunny: … } }
//   An answer's `next` is null when the file gives it nowhere to go: the game lands it as "This is enough".

import { getState } from './state.js';

const WEATHERS = ['sunny', 'cloudy', 'rainy', 'stormy', 'foggy'];

export async function loadPath(name) {
  const res = await fetch(`content/paths/${name}.txt`, { cache: 'no-cache' });
  // no questions written yet: the door asks its old question instead (js/steps/home.js openObject). The stand-in
  // below is for trying a door with no old question: return parsePath(PLACEHOLDER) here.
  if (!res.ok) throw new Error(`content/paths/${name}.txt: ${res.status}`);
  return parsePath(await res.text());
}
// (2026-12-10) Until a door's own file exists: four plain steps, clearly not copy, so its pictures and motion can be
// seen. The door's file replaces it as soon as it's there.
const PLACEHOLDER = `opens: (Placeholder: questions coming.)
says: (Placeholder)
? (Placeholder) First question?
- Answer A
  ? (Placeholder) Second question?
  - Answer A
    ? (Placeholder) Third question?
    - Answer A
      → (Placeholder) Where it lands.
    - Answer B
      → (Placeholder) Where it lands.
  - Answer B
    → (Placeholder) Where it lands.
- Answer B
  → (Placeholder) Where it lands.
`;

// (2026-12-10) The path files can also write a part once and use it in many places, and carry lines for later:
//   define NAME (at the left edge, its lines indented under it) … and `use: NAME` under an answer pastes it there.
//     Parts can lead into each other, even in a circle: they're looked up only when an answer is chosen.
//   if: moving        under an answer: shows only in that chapter (or `if: sunny cloudy` for weathers)
//   care: …           under an answer: a short line that acknowledges it, for above the next question (answer.care)
//   step: …           under a landing: an optional next step after an insight (landing.step)
//   fortune: …        under a landing: the night star's fortune for it (landing.fortune; voice-guide §10)
//   a ? under a →     what "Want to keep going?" asks after that landing (landing.cont)
// The game reads care / step / fortune / cont when it's ready to show them; until then they're simply carried.
const KEYS = [...WEATHERS, 'says', 'step', 'fortune', 'care', 'if', 'use'];

export function parsePath(text) {
  const meta = {};
  const sections = { main: [] };
  let cur = 'main';
  for (const raw of text.replace(/\t/g, '  ').split('\n')) {
    const t = raw.trim();
    if (!t || t.startsWith('#')) continue;
    let indent = raw.length - raw.trimStart().length;
    let m;
    if (indent === 0 && (m = t.match(/^define\s+([A-Za-z_]+)\s*$/))) { cur = m[1]; sections[cur] = []; continue; }
    if (indent === 0 && cur === 'main' && (m = t.match(/^(opens|says):\s*(.*)$/))) { meta[m[1]] = m[2]; continue; }
    if (cur !== 'main') indent -= 2;
    if (t.startsWith('?')) sections[cur].push({ indent, kind: 'ask', body: t.slice(1).trim() });
    else if (t.startsWith('-')) sections[cur].push({ indent, kind: 'answer', body: t.slice(1).trim() });
    else if (t.startsWith('→') || t.startsWith('->')) sections[cur].push({ indent, kind: 'land', body: t.replace(/^(→|->)/, '').trim() });
    else if ((m = t.match(/^([a-z]+):\s*(.*)$/)) && KEYS.includes(m[1])) sections[cur].push({ indent, kind: 'extra', key: m[1], body: m[2] });
    // anything else is ignored (a stray line shouldn't break the path)
  }
  const defs = {};
  const ctx = { defs };
  for (const [name, lines] of Object.entries(sections)) if (name !== 'main') defs[name] = block(nest(lines), ctx);
  return { ...meta, first: resolve(block(nest(sections.main), ctx), defs) };
}

// nest by indentation
function nest(lines) {
  const root = { children: [] };
  const stack = [{ indent: -1, node: root }];
  for (const l of lines) {
    const node = { ...l, children: [] };
    while (stack[stack.length - 1].indent >= l.indent) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ indent: l.indent, node });
  }
  return root.children;
}

// a `use: NAME` stands for that part until it's needed
function resolve(step, defs) {
  for (let n = 0; step?.type === 'ref' && n < 20; n++) step = defs[step.name] ?? null;
  return step?.type === 'ref' ? null : step;
}

const steps = (children) => children.filter((c) => c.kind !== 'extra' || c.key === 'use');
const extra = (children, key) => children.find((c) => c.kind === 'extra' && c.key === key)?.body;

function landing(l, ctx) {
  const out = { type: 'land', text: l.body, weather: {} };
  for (const c of l.children) {
    if (c.kind !== 'extra') continue;
    if (c.key === 'says') out.says = c.body;
    else if (c.key === 'step') out.step = c.body;
    else if (c.key === 'fortune') out.fortune = c.body;
    else if (WEATHERS.includes(c.key)) out.weather[c.key] = c.body;
  }
  const cont = block(steps(l.children), ctx);
  Object.defineProperty(out, 'cont', { get: () => resolve(cont, ctx.defs), enumerable: true });
  return out;
}

// An answer shows when its `if:` fits today: the chapter, and the weather if it names any.
function fits(cond) {
  if (!cond.length) return true;
  const { weather, chapter = [] } = getState();
  const ws = cond.filter((t) => WEATHERS.includes(t));
  if (ws.length && !ws.includes(weather)) return false;
  return cond.filter((t) => !WEATHERS.includes(t)).every((t) => chapter.includes(t));
}

// A run of sibling lines: a question, its answers, and maybe a question after them that every answer with nothing
// under it goes on to (so a shared question is written once), or a landing.
function block(items, ctx) {
  if (!items.length) return null;
  const [head, ...rest] = items;
  if (head.kind === 'land') return landing(head, ctx);
  if (head.kind === 'extra' && head.key === 'use') return { type: 'ref', name: head.body.trim() };
  if (head.kind !== 'ask') return block(rest, ctx);
  let i = 0;
  const answers = [];
  while (i < rest.length && rest[i].kind === 'answer') answers.push(rest[i++]);
  const shared = block(rest.slice(i), ctx);
  const all = answers.map((a) => {
    const own = block(steps(a.children), ctx);
    const cond = (extra(a.children, 'if') ?? '').split(/[\s,]+/).filter(Boolean);
    const ans = { label: a.body, care: extra(a.children, 'care'), if: cond };
    Object.defineProperty(ans, 'next', { get: () => resolve(own ?? shared, ctx.defs), enumerable: true });
    return ans;
  });
  // only the answers that fit today (chapter, weather); `all` keeps every one
  return { type: 'ask', text: head.body, all, get answers() { return all.filter((a) => fits(a.if)); } };
}

// How many questions the longest way down asks (the mailbox shows a letter for each, plus one).
// Parts can lead into each other in a circle, so it stops counting at `cap` (the mailbox shows at most four letters).
export const depth = (step, cap = 5) =>
  step?.type === 'ask' && cap > 0 ? 1 + Math.max(0, ...step.answers.map((a) => depth(a.next, cap - 1))) : 0;
export const landText = (l, weather) => l.weather[weather] ?? l.text;

// Every fortune a door's tree can land on for a weather and chapters (the night star's fallback when no landing today
// had one; designer, 2026-12-10). An answer whose `if:` names other weathers or chapters is skipped, so the draw
// follows the weather. Parts used in many places (and in circles) are counted once.
export function fortunesFor(tree, { weather, chapter = [] } = {}) {
  const out = new Set(), seen = new Set();
  const fit = (cond) => {
    const ws = cond.filter((t) => WEATHERS.includes(t));
    if (ws.length && !ws.includes(weather)) return false;
    return cond.filter((t) => !WEATHERS.includes(t)).every((t) => chapter.includes(t));
  };
  const walk = (step) => {
    if (!step || seen.has(step)) return;
    seen.add(step);
    if (step.type === 'land') { if (step.fortune) out.add(step.fortune); walk(step.cont); return; }
    if (step.type === 'ask') for (const a of step.all) if (fit(a.if)) walk(a.next);
  };
  walk(tree?.first);
  return [...out];
}
