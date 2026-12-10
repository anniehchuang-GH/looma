// The doors' paths (2026-12-09; decision-log §2, "explore until you can go"). Each door (the mailbox, the pillow, the
// birdhouse) asks its way down a tree written by the designer in a plain text file, content/paths/<door>.txt, until
// it lands on one thing you could start within two minutes. The file's own header explains how to write it.
//
//   loadPath(name) → { opens, says, first } (fetched fresh each time, so an edited file shows on the next open)
//   step = { type: 'ask', text, answers: [{ label, next }] } | { type: 'land', text, says, weather: { sunny: … } }
//   An answer's `next` is null when the file gives it nowhere to go: the game lands it as "This is enough".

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

export function parsePath(text) {
  const meta = {};
  const lines = [];
  for (const raw of text.replace(/\t/g, '  ').split('\n')) {
    const t = raw.trim();
    if (!t || t.startsWith('#')) continue;
    const indent = raw.length - raw.trimStart().length;
    let m;
    if (indent === 0 && (m = t.match(/^(opens|says):\s*(.*)$/))) { meta[m[1]] = m[2]; continue; }
    if (t.startsWith('?')) lines.push({ indent, kind: 'ask', body: t.slice(1).trim() });
    else if (t.startsWith('-')) lines.push({ indent, kind: 'answer', body: t.slice(1).trim() });
    else if (t.startsWith('→') || t.startsWith('->')) lines.push({ indent, kind: 'land', body: t.replace(/^(→|->)/, '').trim() });
    else if ((m = t.match(/^([a-z]+):\s*(.*)$/)) && (WEATHERS.includes(m[1]) || m[1] === 'says')) lines.push({ indent, kind: 'extra', key: m[1], body: m[2] });
    // anything else is ignored (a stray line shouldn't break the path)
  }
  // nest by indentation
  const root = { children: [] };
  const stack = [{ indent: -1, node: root }];
  for (const l of lines) {
    const node = { ...l, children: [] };
    while (stack[stack.length - 1].indent >= l.indent) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ indent: l.indent, node });
  }
  return { ...meta, first: block(root.children) };
}

function landing(l) {
  const out = { type: 'land', text: l.body, weather: {} };
  for (const c of l.children) {
    if (c.kind !== 'extra') continue;
    if (c.key === 'says') out.says = c.body;
    else out.weather[c.key] = c.body;
  }
  return out;
}

// A run of sibling lines: a question, its answers, and maybe a question after them that every answer with nothing
// under it goes on to (so a shared question is written once), or a landing.
function block(items) {
  if (!items.length) return null;
  const [head, ...rest] = items;
  if (head.kind === 'land') return landing(head);
  if (head.kind !== 'ask') return block(rest);
  let i = 0;
  const answers = [];
  while (i < rest.length && rest[i].kind === 'answer') answers.push(rest[i++]);
  const shared = block(rest.slice(i));
  return { type: 'ask', text: head.body, answers: answers.map((a) => ({ label: a.body, next: block(a.children) ?? shared })) };
}

// How many questions the longest way down asks (the mailbox shows a letter for each, plus one).
export const depth = (step) => (step?.type === 'ask' ? 1 + Math.max(0, ...step.answers.map((a) => depth(a.next))) : 0);
export const landText = (l, weather) => l.weather[weather] ?? l.text;
