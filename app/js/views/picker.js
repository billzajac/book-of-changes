// The picker for the trigram grid and the circle. A tap picks a figure: it grows, turns the seal colour, and
// the card above names it. A second tap on the same figure (or Open in the card) opens it. Press and hold
// for a moment, then slide: the pick follows the finger; slide off and let go to put the earlier pick back.
// A quick slide scrolls the page as usual. A mouse previews on hover and opens on click. The keyboard moves
// along the real links (each view says how), and a screen reader's activation opens the link at once.
import { h, fill } from '../core/ui.js';
import { leave, blink } from '../core/trail.js';
import { TRIGRAMS, trigramsOf } from '../text/hexagram.js';
import { hexFigure, picto } from '../text/figure.js';

const HOLD = 300; // ms before a still press turns into a slide
const SLOP = 8;   // px a finger may move before the press counts as a scroll

// The last figure opened from a picker: Back to Browse shows it picked again. Once one has opened, the card
// stops saying that a second tap opens.
let lastOpened = null;
const opened = (n) => { lastOpened = n; };
/** For tests: forget the last figure opened. */
export const forgetOpened = () => { lastOpened = null; };

const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed: fine */ } };

/** The card above a picker: the figure, its number and names, upper over lower, and Open. */
export function readout(text, idx) {
  const el = h('div', { class: 'readout' });
  const set = (n) => {
    if (!n) {
      fill(el, h('p', { class: 'readout-hint muted', text: 'Tap a figure to see its name. Hold and slide to look through them.' }));
      return;
    }
    const { upper, lower } = trigramsOf(n);
    const tri = (t) => h('span', { class: 'tri' }, picto(t, { size: 20 }), h('span', { text: TRIGRAMS[t].imageEn }));
    fill(el,
      h('div', { class: 'readout-fig' }, hexFigure(n, { size: 34 })),
      h('div', { class: 'readout-words' },
        h('p', { class: 'readout-name' }, h('span', { class: 'n', text: n }), h('span', { class: 'zh', lang: 'zh-Hant', text: text[n - 1].name }),
          h('span', { class: 'en', text: idx[n]?.en || '' })),
        h('p', { class: 'readout-tris muted' }, tri(upper), h('span', { text: 'over' }), tri(lower)),
        lastOpened ? null : h('p', { class: 'readout-again muted', text: 'Tap it again to open.' })),
      h('a', { class: 'readout-open', href: `#/h/${n}`, 'aria-label': `Open ${n} ${text[n - 1].name}`, onclick: () => opened(n), text: 'Open →' }));
  };
  set(null);
  return { el, set };
}

/**
 * Wire a picker on root. at(x, y, sliding) gives the number under a point, null for none (off the figure), or
 * undefined to keep the current one. show(n, { sliding, x, y }) draws n as the pick (null: no pick).
 * links: Map of n → its <a>. move(n, key) gives the number an arrow key goes to, or null.
 * It starts with the figure last opened from a picker, if any.
 */
export function attachPicker(root, { at, show, links, move }) {
  let active = null;   // the pick the reader has settled on
  let shown = null;    // what is drawn now (a press or a slide may show another)
  let press = null;    // { x, y, n, before, timer, sliding }
  const draw = (n, opts = {}) => { shown = n; show(n, opts); };
  const settle = (n) => { active = n; draw(n); };
  const open = (n) => { opened(n); blink(links.get(n), { tap: true }); leave(links.get(n)); location.hash = `#/h/${n}`; };

  // One finger only: the touch is tracked by its id, and a second finger anywhere cancels the press.
  const mine = (list) => [...list].find((t) => t.identifier === press?.id);
  root.addEventListener('touchstart', (e) => {
    if (press || e.touches.length > 1) { cancel(); return; }
    if (e.target.closest?.('button')) return; // a button in the picker (a trigram header) answers its own tap
    const t = e.changedTouches[0];
    const n = at(t.clientX, t.clientY, false) ?? null;
    // Nothing is drawn yet: most presses here start a scroll. A tap draws on release; a hold draws at the timer.
    press = { id: t.identifier, x: t.clientX, y: t.clientY, n, before: active, sliding: false };
    press.timer = setTimeout(() => {
      if (!press || !press.n) return;
      press.sliding = true;
      root.classList.add('sliding');
      buzz(12);
      draw(press.n, { sliding: true, x: press.x, y: press.y });
    }, HOLD);
  }, { passive: true });

  root.addEventListener('touchmove', (e) => {
    if (!press) return;
    if (e.touches.length > 1) { cancel(); return; }
    const t = mine(e.touches);
    if (!t) return;
    if (!press.sliding) {
      // Moved before the hold: this is a scroll. Put back what was there and let the page move.
      if (Math.hypot(t.clientX - press.x, t.clientY - press.y) > SLOP) cancel();
      return;
    }
    if (e.cancelable) e.preventDefault();
    press.x = t.clientX; press.y = t.clientY;
    const n = at(t.clientX, t.clientY, true);
    if (n === undefined) { draw(shown, { sliding: true, x: t.clientX, y: t.clientY }); return; }
    if (n !== shown && n) buzz(6);
    draw(n, { sliding: true, x: t.clientX, y: t.clientY });
  }, { passive: false });

  root.addEventListener('touchend', (e) => {
    if (!press) return;
    if (!mine(e.changedTouches) || e.touches.length) { cancel(); return; }
    // Too late to stop the browser (a scroll began): leave the touch to it, and its click to the link.
    if (!e.cancelable) { cancel(); return; }
    const p = press;
    end();
    e.preventDefault(); // no click: this picker answers the touch itself
    if (p.sliding) { settle(shown ?? p.before); return; }
    if (!p.n) { settle(null); return; }          // a tap on empty space clears the pick
    if (p.n === p.before) { open(p.n); return; } // a second tap opens
    settle(p.n);
  }, { passive: false });

  root.addEventListener('touchcancel', () => cancel());
  root.addEventListener('contextmenu', (e) => { if (press || root.classList.contains('sliding')) e.preventDefault(); });

  function end() {
    clearTimeout(press?.timer);
    press = null;
    root.classList.remove('sliding');
  }
  function cancel() {
    if (!press) return;
    const before = press.before;
    end();
    draw(before);
  }

  // A mouse: hover previews, leaving puts the pick back, a click opens (a link does that itself).
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const n = at(e.clientX, e.clientY, false);
    if (n !== undefined && n !== shown) draw(n ?? active);
  });
  root.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') draw(active); });
  root.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const link = Number(e.target.closest?.('a')?.dataset?.n);
    if (link) { opened(link); return; } // the link opens itself (mouse, Enter, a screen reader)
    const n = at(e.clientX, e.clientY, false);
    if (n) open(n);
  });

  // The keyboard: a focused link is the pick; arrows move between links; Escape clears.
  root.addEventListener('focusin', (e) => {
    const n = Number(e.target.closest?.('a')?.dataset?.n);
    if (n) settle(n);
  });
  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return; // Alt/Cmd+Arrow is Back: leave it alone
    if (e.key === 'Escape') { settle(null); return; }
    const n = Number(e.target.closest?.('a')?.dataset?.n);
    if (!n || !e.key.startsWith('Arrow')) return;
    const m = move(n, e.key);
    if (!m) return;
    e.preventDefault();
    links.get(m)?.focus();
  });

  if (lastOpened) settle(lastOpened);
  return { settle };
}
