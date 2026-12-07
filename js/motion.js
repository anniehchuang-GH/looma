// Shared motion helpers. Everything respects "Reduce motion".

const query = window.matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => query.matches;

// Bring a UI card in: a short rise + fade, or a plain fade when motion is reduced.
export function enter(el) {
  const gsap = window.gsap;
  if (reducedMotion()) return gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 });
  return gsap.fromTo(el, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' });
}

export function leave(el) {
  const gsap = window.gsap;
  if (reducedMotion()) return gsap.to(el, { autoAlpha: 0, duration: 0.15 });
  return gsap.to(el, { autoAlpha: 0, y: -12, duration: 0.25, ease: 'power1.in' });
}
