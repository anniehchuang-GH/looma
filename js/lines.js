// Lines with more than one wording (2026-12-07): so tapping around doesn't show the same sentence over and over.
// A copy field in config/objects.js can be a string or a list. line() picks one at random, never the same one
// twice in a row (like config/asks.js). Lists with the same lines share that memory, so the three twigs don't
// repeat each other even though each twig has its own copy of the list.

const last = new Map(); // the list's lines joined → the line shown last time

export function line(v) {
  if (!Array.isArray(v)) return v;
  if (v.length < 2) return v[0];
  const k = v.join('|');
  let pick;
  do pick = v[Math.floor(Math.random() * v.length)]; while (pick === last.get(k));
  last.set(k, pick);
  return pick;
}
