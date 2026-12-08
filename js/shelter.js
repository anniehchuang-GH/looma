// Rainy (and Stormy, 2026-12-07): the tree's branch keeps the rain off (decision log, "Rainy：大樹替你擋雨", 2026-12-06).
// The lowered branch (shelter_branch in config/scenes.js, layer 4) catches the rain on its canopy:
//   - the canopy's face, from its top edge down to the CATCH LINE (the lower edge of the light front layers,
//     designer's sketch 2026-12-06), is where the rain lands: near rain streaks stop somewhere on it
//     (js/particles.js), and drops splash on it like on the tree's upward edges (js/groundrain.js)
//   - below the catch line everything is dry: no rain, nothing landing on the ground or the tree; a few
//     drops drip from the canopy's lower edge instead (js/groundrain.js)
// The canopy's top edge comes from the picture's transparency, measured once; the catch line is traced
// below from the picture. Where they are on screen comes from the cutout's box every frame, so all of it
// follows the branch as it's lowered in and swings.
//
//   updateShelter()        – once per frame, before asking (reads the cutout's box)
//   shelterStop(x, f)      – screen y where a drop at screen x stops on the canopy: f = 0 its top edge,
//                            1 the catch line; Infinity where nothing shelters
//   sheltered(x, y)        – is this screen point below the catch line (dry)?
//   onCanopy(x, y)         – is it on the canopy's face (between its top edge and the catch line)?
//   shelterDrips()         – the drip points in world units, once the branch has landed (else [])
//   canopyCatchWorld(x, f) – world y on the canopy's face at world x (the picture's plane), f as above;
//                            null where there's no canopy or before the branch has landed
//   canopySpan()           – { x0, x1 }: the sheltering part's left and right edge in world units, or null
//                            before the branch has landed (js/rustle.js shakes drops and leaves from it)

import { scenes } from '../config/scenes.js';

const ID = 'shelter_branch';
const L = (scenes.outside.extra ?? []).find((l) => l.id === ID);
// the catch line, [u, v] in the picture (0–1 from its top left): the lower edge of the light front layers,
// traced from shelter_branch.webp (2026-12-06; it also sets which part of the picture shelters: u 0.01–0.71)
const LINE = [[0.010, 0.712], [0.027, 0.731], [0.045, 0.733], [0.062, 0.733], [0.080, 0.731], [0.097, 0.726], [0.114, 0.719], [0.132, 0.708], [0.149, 0.714], [0.167, 0.720], [0.184, 0.720], [0.202, 0.714], [0.219, 0.706], [0.237, 0.711], [0.254, 0.707], [0.272, 0.694], [0.289, 0.700], [0.306, 0.708], [0.324, 0.708], [0.341, 0.700], [0.359, 0.686], [0.376, 0.781], [0.394, 0.776], [0.411, 0.775], [0.429, 0.769], [0.446, 0.769], [0.463, 0.771], [0.481, 0.760], [0.498, 0.743], [0.516, 0.753], [0.533, 0.753], [0.551, 0.742], [0.568, 0.747], [0.586, 0.752], [0.603, 0.755], [0.621, 0.740], [0.638, 0.728], [0.655, 0.727], [0.673, 0.729], [0.690, 0.724], [0.708, 0.674]];
const BINS = 240; // columns measured across the picture
let tops = null; // per column: top of the opaque picture, 0–1 from the top (null: nothing there / not sheltering)
let lows = null; // per column: the catch line, 0–1 from the top
let loading = false;
let box = null; // the cutout's box on screen this frame (null: not on screen)
let landed = false;

function lineAt(u) {
  if (u < LINE[0][0] || u > LINE[LINE.length - 1][0]) return null;
  for (let k = 1; k < LINE.length; k++) {
    const [u0, v0] = LINE[k - 1], [u1, v1] = LINE[k];
    if (u <= u1) return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1);
  }
  return null;
}

function load() {
  if (loading || !L) return;
  loading = true;
  const img = new Image();
  img.src = `assets/${L.image}.webp`;
  img.decode().then(() => {
    const c = document.createElement('canvas');
    c.width = BINS;
    c.height = Math.round((BINS * img.naturalHeight) / img.naturalWidth);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const t = new Array(BINS).fill(null), lo = new Array(BINS).fill(null);
    for (let i = 0; i < BINS; i++) {
      const u = (i + 0.5) / BINS, v1 = lineAt(u);
      if (v1 === null) continue;
      for (let y = 0; y < c.height; y++) if (d[(y * c.width + i) * 4 + 3] >= 128) { t[i] = Math.min(y / c.height, v1); break; }
      if (t[i] !== null) lo[i] = v1;
    }
    c.width = c.height = 0;
    tops = t;
    lows = lo;
  }).catch(() => { loading = false; });
}

export function updateShelter() {
  box = null;
  landed = false;
  if (!L) return;
  const sceneEl = document.getElementById('scene');
  if (sceneEl?.dataset.scene !== 'outside') return;
  const el = sceneEl.querySelector(`.paper[data-id="${ID}"]`);
  if (!el || el.style.visibility === 'hidden') return;
  if (!tops) { load(); return; }
  const r = el.getBoundingClientRect();
  if (!r.width) return;
  box = r;
  landed = !el.dataset.entering;
}

const col = (x) => {
  if (!box) return -1;
  const i = Math.floor(((x - box.left) / box.width) * BINS);
  return i < 0 || i >= BINS || tops[i] === null ? -1 : i;
};

export function shelterStop(x, f) {
  const i = col(x);
  if (i < 0) return Infinity;
  return box.top + (tops[i] + f * (lows[i] - tops[i])) * box.height;
}

export const sheltered = (x, y) => y > shelterStop(x, 1);
export const onCanopy = (x, y) => y >= shelterStop(x, 0) && y <= shelterStop(x, 1);

export function shelterDrips() {
  if (!box || !landed || !L.drips) return [];
  return L.drips.map(([u, v]) => ({ x: L.x - L.w / 2 + u * L.w, y: L.y + (1 - v) * L.h, own: true }));
}

export function canopyCatchWorld(x, f) {
  if (!box || !landed) return null;
  const i = Math.floor(((x - (L.x - L.w / 2)) / L.w) * BINS);
  if (i < 0 || i >= BINS || tops[i] === null) return null;
  return L.y + (1 - (tops[i] + f * (lows[i] - tops[i]))) * L.h;
}

export function canopySpan() {
  if (!box || !landed) return null;
  const left = L.x - L.w / 2;
  return { x0: left + LINE[0][0] * L.w, x1: left + LINE[LINE.length - 1][0] * L.w };
}
