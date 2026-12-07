// Quiet corner controls (2026-12-06). "Return" (top-left): back to choosing the weather. Small and faint so it
// never looks like the next step; hidden while a question is open (CSS: body.story-open). Styles in
// css/objects.css (.corner-btn). On the body, not in #ui: #ui's layer sits under the front clouds and the
// dimming. Last in the page, so Tab reaches the scene's objects first.

export function makeReturn(onClick) {
  document.querySelector('.corner-return')?.remove();
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'corner-btn corner-return';
  back.hidden = true;
  back.setAttribute('aria-label', 'Return to choosing the weather');
  back.innerHTML = '<span aria-hidden="true">‹</span> Return';
  back.addEventListener('click', onClick);
  document.body.appendChild(back);
  return back;
}

// Fade it in once the camera has arrived.
export function showReturn(back, reduced) {
  back.hidden = false;
  window.gsap.fromTo(back, { opacity: 0 }, { opacity: 1, duration: reduced ? 0.2 : 0.8 });
}
