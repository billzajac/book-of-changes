// "In Meditations": the chapters of Marcus Aurelius' Meditations that the Meditations app's notes set beside this
// hexagram. The data file is written by the Meditations app (scripts/reverse-links.mjs); do not edit it by hand.
// It loads after the page is drawn. When it cannot load, or has no link for this hexagram, nothing shows.
import { h } from '../core/ui.js';
import { getParallels } from '../text/data.js';

export const SHOWN = 5;
const ROUTE = 'https://meditations.windupworkshop.com/#/m/'; // the only place a link may point
const LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';

const item = (l) => h('li', {},
  h('a', { class: 'par-link', href: l.href, target: '_blank', rel: 'noopener noreferrer' }, h('b', { text: l.ref }), ' ', l.title),
  text(l.on) ? h('span', { class: 'par-on muted', text: l.on }) : null);

const text = (v) => typeof v === 'string' && v.trim() !== '';
/** An entry is kept on its own: an object with a ref, a title and a link into the Meditations app. */
const valid = (l) => !!l && typeof l === 'object' && text(l.ref) && text(l.title) && text(l.href) && l.href.startsWith(ROUTE);

/** The section for a list of links, or null when none is valid. The first SHOWN show; a <details> holds the rest. */
export function parallelsSection(all) {
  const links = Array.isArray(all) ? all.filter(valid) : [];
  if (!links.length) return null;
  const rest = links.slice(SHOWN);
  return h('section', { class: 'parallels', 'aria-labelledby': 'parallels-h' },
    h('h2', { id: 'parallels-h', text: 'In Meditations' }),
    h('ul', { class: 'par-list' }, links.slice(0, SHOWN).map(item)),
    rest.length ? h('details', { class: 'par-more' },
      h('summary', { text: `${rest.length} more in Meditations` }),
      h('ul', { class: 'par-list' }, rest.map(item))) : null,
    h('p', { class: 'small muted par-credit' }, 'From the ',
      h('a', { href: 'https://meditations.windupworkshop.com/', target: '_blank', rel: 'noopener noreferrer', text: 'Meditations app' }),
      '’s notes. ', h('a', { href: LICENCE, target: '_blank', rel: 'noopener noreferrer', text: 'CC BY-SA 4.0' }), '.'));
}

/** An empty slot on the page. It fills when the data arrives, and stays empty when it does not. */
export function parallelsSlot(n) {
  const slot = h('div', { class: 'parallels-slot' });
  getParallels().then((d) => {
    const s = parallelsSection(d?.units?.[String(n)]);
    if (s) slot.append(s);
  }).catch(() => {});
  return slot;
}
