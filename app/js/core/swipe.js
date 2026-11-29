// Swipe left or right on an element to step through it. A vertical move stays a page scroll.
// A touch that starts at the left screen edge is left to the browser's own back gesture.
// Give the element `touch-action: pan-y` in CSS (class `swipe` in core.css) so the browser
// leaves the sideways move to us.

export const SWIPE_MIN = 40; // px of sideways travel
const EDGE = 24; // px at the left screen edge

/** The direction of a finished touch: 'left', 'right', or null (too short, or more vertical than sideways). */
export function swipeDir(dx, dy) {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? 'left' : 'right';
}

/** Call `left()` on a swipe to the left (next) and `right()` on a swipe to the right (back). */
export function onSwipe(el, { left, right }) {
  let x0 = null, y0 = 0;
  el.classList.add('swipe');
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    x0 = e.touches.length === 1 && t.clientX > EDGE ? t.clientX : null;
    y0 = t.clientY;
  }, { passive: true });
  el.addEventListener('touchcancel', () => { x0 = null; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const t = e.changedTouches[0];
    const dir = swipeDir(t.clientX - x0, t.clientY - y0);
    x0 = null;
    if (dir === 'left') left?.();
    else if (dir === 'right') right?.();
  }, { passive: true });
  return el;
}
