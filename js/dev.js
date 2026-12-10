// ─── Testing aids: where everything is ──────────────────────────────────────────
// (Replaces the old weekend spec's "testing" section; decisions live in decision-log.md,
//  progress in the to-do sheet, numbers in the code.)
//
// Address switches (all after #, combine with &):
//   #step=<id>&weather=<id>   jump straight to a step, e.g. #step=home&weather=rainy
//                             steps: feeling, home (see `steps` in main.js);
//                             offer / golive / closure / trace / after are old placeholders,
//                             to be replaced by the tappable objects on the main scene
//   #talk=<question id>       that small talk question comes first on its spot, no 30-second pause,
//                             e.g. #step=home&weather=sunny&talk=q_sunny_season (ids in config/smalltalk.js)
//   #nointro                  skip the opening logo (js/intro.js); #step=… skips it too
//   #creaturetool             place the creature by hand: pick a pose, drag it, size it, copy the numbers (js/creaturetool.js)
//   #dev                      this panel (below): each paper cutout shows its id,
//                             Zoom out / Zoom in (stepped) and "Meadow → outside"
//   t=<a,b,…>                 flicker test switches, each turns one suspect off
//                             (noband, nofloor, nodrop, late, nofx, nohd, nocull, keep, fullfx, nonear, nograss, noroot, nowc, nocovered);
//                             nocovered = keep the cutouts a layer lists as hidden-once-stopped (config/scenes.js, COVERED);
//                             nonear = no clouds in front of the scene (js/particles.js);
//                             full list at the top of stage.js. Flicker only shows on a real GPU,
//                             so test these on the designer's machine.
//
// Camera numbers to tune (js/stage.js): ZOOM_RATE (push speed), FADE_ZOOM / FADE_MORPH (overlap
// length), MORPH_MIN (planet turn, at least this long), RISE / DROP (props pushed up / dropped in);
// how long the planet holds is in showScene. Scene layers and measured alignments: config/scenes.js.
//
// State lives only in memory: reloading starts over. Photos are never uploaded or stored.
// The real zoom controls (buttons, wheel, pinch) are a P2 item; the #dev panel is only for testing.
// ─────────────────────────────────────────────────────────────────────────────────

import { zoomStep, goTo, canZoom, currentScene, isBusy, onSceneChange } from './stage.js';
import { scenes } from '../config/scenes.js';

export function startDev() {
  if (!new URLSearchParams(location.hash.slice(1)).has('dev')) return;
  document.body.classList.add('dev');

  const panel = document.createElement('div');
  panel.className = 'dev-panel';
  panel.innerHTML = `
    <button type="button" data-out>Zoom out</button>
    <button type="button" data-in>Zoom in</button>
    <span data-name>—</span>
    <button type="button" data-home>Meadow → outside</button>`;
  document.body.appendChild(panel);

  const btnOut = panel.querySelector('[data-out]');
  const btnIn = panel.querySelector('[data-in]');
  const name = panel.querySelector('[data-name]');

  const update = () => {
    const id = currentScene();
    name.textContent = id ? scenes[id].label : 'scene hidden';
    btnOut.disabled = !canZoom(-1);
    btnIn.disabled = !canZoom(1);
  };
  const run = (p) => {
    if (isBusy()) return;
    btnOut.disabled = btnIn.disabled = true;
    p.then(update);
  };

  btnOut.addEventListener('click', () => run(zoomStep(-1)));
  btnIn.addEventListener('click', () => run(zoomStep(1)));
  panel.querySelector('[data-home]').addEventListener('click', async () => {
    if (currentScene() !== 'meadow') await goTo('meadow');
    run(goTo('outside'));
  });
  onSceneChange(update);
  update();
}
