// The "why?" registry (pack): short explanations that open in the sheet, each with a "Read more" link into
// the page that explains it in full.
//
// API:
//   EXPLAIN: { key: { title, body: [paragraph], more: { href, text }, notes? } }
//     merged from explain-how.js (How page), explain-about.js (About page), explain-pages.js (other pages);
//     each file exports its own EXPLAIN, and a key lives in one file only. A paragraph is a plain string: it
//     may hold Han characters (tappable), [[text|id]] marks for the entry's own notes ({ id: {title, body} }),
//     hexagram references ("hexagram 12", "line 5 of hexagram 8") and page names ("the Journal page"),
//     which become links. more.href is an in-app link: '#/about?s=<section id>', '#/how?s=<section id>'.
//   whyLink(key, label = 'why?') → <button class="why" aria-haspopup="dialog"> that opens the sheet (null and a
//     console error for an unknown key)
//   openExplain(key)              opens the sheet (title, paragraphs, Read more)
//   explainBody(key) → <div class="explain"> with the paragraphs and the Read more link (sheet body; also usable inline)
// Read more to a section of the page already open closes the sheet and scrolls to the section (no rebuild).
import { h } from '../core/ui.js';
import { rich } from '../core/notes.js';
import { openSheet, closeAll } from '../core/sheet.js';
import { linkRefsIn } from './refs.js';
import { EXPLAIN as HOW } from './explain-how.js';
import { EXPLAIN as ABOUT } from './explain-about.js';
import { EXPLAIN as PAGES } from './explain-pages.js';

export const EXPLAIN = { ...HOW, ...ABOUT, ...PAGES };

/** '#/about?s=binary' → { path: '#/about', id: 'binary' }; a link with no section → id null. Pure. */
export function moreTarget(href) {
  const m = /^(#\/[^?]*)(?:\?s=([\w-]+))?$/.exec(String(href || ''));
  return m ? { path: m[1], id: m[2] || null } : null;
}

const pathOf = (hash) => (String(hash || '#/').split('?')[0] || '#/');

// A Read more to a section of this same page: close the sheet and scroll there, without building the page again.
function onMore(e, href) {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const t = moreTarget(href);
  if (!t?.id || pathOf(location.hash) !== t.path) return;
  const el = document.getElementById(t.id);
  if (!el) return;
  e.preventDefault();
  closeAll({ leaving: true }); // the page scrolls to the section: the note's origin does not come back
  // closeAll steps history back; scroll after that step, so the browser's own scroll restore cannot undo it.
  let done = false;
  const go = () => { if (done) return; done = true;
    el.scrollIntoView({ block: 'start' });
    // Put the section in the address, so a reload or a shared link opens here. replaceState fires no hashchange.
    history.replaceState(history.state, '', `${t.path}?s=${t.id}`);
  };
  addEventListener('popstate', () => setTimeout(go, 0), { once: true });
  setTimeout(go, 120);
}

export function explainBody(key) {
  const x = EXPLAIN[key];
  if (!x) return null;
  const ctx = { notes: x.notes || {} };
  const box = h('div', { class: 'explain' }, x.body.map((p) => rich(p, ctx, { block: true, refs: true })));
  linkRefsIn(box); // page names ("the Journal page"); the references are links already
  if (x.more?.href) {
    box.append(h('p', { class: 'more' }, h('a', { href: x.more.href, onclick: (e) => onMore(e, x.more.href) }, `Read more: ${x.more.text || x.title}`)));
  }
  return box;
}

export function openExplain(key) {
  const x = EXPLAIN[key];
  if (!x) return;
  openSheet({ key: `why:${key}`, kind: 'Why', title: x.title, build: () => explainBody(key) });
}

/** A small "why?" button that opens the explanation of key in the sheet. */
export function whyLink(key, label = 'why?') {
  const x = EXPLAIN[key];
  if (!x) { console.error(`whyLink: no explanation "${key}"`); return null; }
  return h('button', { type: 'button', class: 'why', 'aria-haspopup': 'dialog', 'aria-label': `${label} ${x.title}`, onclick: () => openExplain(key) }, label);
}
