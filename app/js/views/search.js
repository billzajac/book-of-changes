// Search: the core page (core/search-view.js) with this text's words, and where each result leads.
import { h } from '../core/ui.js';
import { makeSearchData } from '../core/search.js';
import { searchPage } from '../core/search-view.js';
import { openNote } from '../core/notes.js';
import { getHexagram, getTranslators } from '../text/data.js';
import { LABEL, FILTERS, SUGGEST, INTRO } from '../text/search.js';
import { openTranslator } from './hexagram.js';

const data = makeSearchData();

/** Han runs (with their punctuation) get lang="zh-Hant", so they use the Han font and a screen reader reads them as Chinese. */
const mixed = (s) => String(s).split(/([\p{Script=Han}\u3000-\u303F\uFF00-\uFFEF]+)/u)
  .map((part, i) => (i % 2 ? h('span', { lang: 'zh-Hant', text: part }) : part || null));

async function openHexNote(n, id) {
  const { rich } = await getHexagram(n);
  if (rich?.notes?.[id]) openNote(id, { notes: rich.notes });
}

function renderResult(d) {
  const n = d.units[0];
  const main = [h('span', { class: 'kind', text: LABEL[d.type] || d.type }), h('span', { class: 'r-title' }, mixed(d.title)),
    d.snippet && d.type !== 'question' ? h('span', { class: 'r-snip' }, mixed(d.snippet)) : null];
  if (d.type === 'note') {
    return h('li', { class: 'result' }, h('button', { class: 'r-main', type: 'button', onclick: () => openHexNote(n, d.key[1]) }, main),
      h('span', { class: 'r-links' }, h('a', { href: `#/h/${n}`, text: `Hexagram ${n}` })));
  }
  if (d.type === 'translator') {
    return h('li', { class: 'result' }, h('button', { class: 'r-main', type: 'button', onclick: () => getTranslators().then((tr) => openTranslator(d.key, tr)) }, main));
  }
  const href = d.type === 'line' ? `#/h/${n}?l=${d.key[1]}` : `#/h/${n}`; // a line opens at its line
  return h('li', { class: 'result' }, h('a', { class: 'r-main', href }, main));
}

export async function searchView(initial = '') {
  return searchPage({ initial, intro: INTRO, suggest: SUGGEST, filters: FILTERS, renderResult, data });
}
