// Temporary screen for steps that aren't built yet (parts 3–5).

import { getState, go } from '../state.js';

const PART = { offer: 3, golive: 3, closure: 3, trace: 4, after: 5 };

export function render(card) {
  const { step, weather, intent, tags } = getState();
  card.innerHTML = `
    <h1 class="title" tabindex="-1">Coming next</h1>
    <p class="muted">The <strong>${step}</strong> step arrives in part ${PART[step] ?? '?'}.<br>
      Weather: <strong>${weather ?? '—'}</strong> · leads to: <strong>${intent ?? '—'}</strong>
      ${tags.length ? ` · remembered: <strong>${tags.join(', ')}</strong>` : ''}</p>
    <button type="button" class="btn">Start over</button>`;
  card.querySelector('button').addEventListener('click', () => go('feeling'));
}
