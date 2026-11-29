// A painting that opens larger in the sheet: a TRIGRAM_ART or JOURNAL_ART entry (text/art.js).
import { h } from '../core/ui.js';
import { openSheet } from '../core/sheet.js';

const credit = (a) => `${a.artist}, ${a.date}${a.where ? ` · ${a.where}` : ''}`;

/**
 * small: the 480 px file (a.sm), no caption, in a div (a figure needs its caption). The button's name is the
 * image's alt text plus a hidden "opens larger", so a screen reader hears what the painting shows.
 * Images load lazily: they live in art/lazy/, which the service worker caches on first view.
 */
export function picture(a, { small = false, cls = '' } = {}) {
  const img = (src, w, hh) => h('img', { src, alt: a.alt, width: w, height: hh, loading: 'lazy', decoding: 'async' });
  const open = () => openSheet({
    title: a.title,
    build: () => h('figure', { class: 'sheet-art' }, img(a.src, a.w, a.h),
      h('figcaption', {}, h('p', { text: credit(a) }), a.why ? h('p', { text: a.why }) : null)),
  });
  const btn = h('button', { type: 'button', 'aria-haspopup': 'dialog', onclick: open },
    small && a.sm ? img(a.sm, 480, 360) : img(a.src, a.w, a.h), h('span', { class: 'sr-only', text: ' (opens larger)' }));
  return small
    ? h('div', { class: `pic small${cls ? ` ${cls}` : ''}` }, btn)
    : h('figure', { class: `pic${cls ? ` ${cls}` : ''}` }, btn, h('figcaption', {}, h('span', { class: 'work', text: `“${a.title}”` }), ` · ${credit(a)}`));
}
