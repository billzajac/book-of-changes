// The words of a page that is written in code (About, How), for the search index: one text for each heading, as a
// reader sees it, with the id to scroll to. The page's own view builds the page in jsdom, so the search holds what
// the page says and nothing is copied by hand. (The Tao app has a copy.)
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/**
 * The globals that a view reads, on a page of the app (app: the URL of the app folder). Call it before the views are
 * imported. Returns { settle, close }: settle() waits until what a view loads after it returns is on the page (the
 * files are local); close() ends the page's timers and puts the globals back.
 */
export function browserFor(app) {
  const { window } = new JSDOM('<!DOCTYPE html><main id="view"></main>', { url: 'https://example.org/', pretendToBeVisual: true });
  const quiet = class { observe() {} unobserve() {} disconnect() {} };
  window.CSS ||= { escape: (s) => String(s).replace(/[^\w-]/g, '\\$&') };
  window.Element.prototype.scrollIntoView = () => {};
  window.HTMLCanvasElement.prototype.getContext = () => null;
  const over = {
    window,
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }), // reduced motion: nothing animates
    scrollTo: () => {},
    scrollY: 0,
    IntersectionObserver: quiet,
    ResizeObserver: quiet,
    fetch: async (path) => {
      const body = readFileSync(new URL(String(path).replace(/^\.?\//, ''), app), 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
    },
  };
  window.matchMedia = over.matchMedia;
  window.scrollTo = over.scrollTo;
  for (const k of ['document', 'location', 'history', 'localStorage', 'sessionStorage', 'Node', 'NodeFilter', 'Element', 'HTMLElement', 'SVGElement',
    'Event', 'CustomEvent', 'MutationObserver', 'AbortController', 'AbortSignal', 'CSS']) over[k] = window[k];
  for (const k of ['getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'addEventListener', 'removeEventListener', 'dispatchEvent']) {
    over[k] = window[k].bind(window);
  }
  // Node's own timers, kept so close() can stop them.
  const wait = setTimeout;
  const every = setInterval;
  const timers = new Set();
  over.setTimeout = (...a) => { const t = wait(...a); timers.add(t); return t; };
  over.setInterval = (...a) => { const t = every(...a); timers.add(t); return t; };
  const before = Object.keys(over).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(over)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  const close = () => {
    for (const t of timers) clearTimeout(t);
    for (const [k, was] of before) if (was) Object.defineProperty(globalThis, k, was); else delete globalThis[k];
    window.close();
  };
  return { settle: () => new Promise((done) => { wait(done, 150); }), close };
}

const BLOCK = 'p, li, dt, dd, td, th, figcaption, caption, summary, blockquote, div, section, article';
// Controls and pictures are no text of the page; a contents list repeats its headings; a chapter label is in its heading.
// Other buttons stay: a tappable character, term or name is a word of its sentence.
const SKIP = 'nav, .btn, .pill, .chapter-k, .card-k, [data-no-find], svg, canvas, select, input, textarea, label, script, style, [aria-hidden="true"], [role="status"]';
// A button that is a row or a chip of its own, not a word in a sentence: each of its pieces starts a new line, so that
// "I Ching" and "Yijing" do not run together. (A button of Han alone is one character of a run.)
const ownLine = (button) => /\p{Script=Latin}/u.test(button.textContent)
  && ![...button.parentElement.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
const blockOf = (el) => {
  const button = el.closest('button');
  return button && ownLine(button) ? el : el.closest(BLOCK);
};
const clean = (s) => s.replace(/\s+/g, ' ').trim();

/**
 * [{ id, title, body }] of a page, one for each heading (h1 to h4) with words under it, and one for each folded part
 * that has an address: details[id] (its summary is the title) and [id][data-title]. id: the name in the address
 * (page-place.js): the heading's own id or its section's when it is the first heading there, else the slug of its
 * words; '' for the h1 (the top of the page). prefix: what the page puts before its ids. The first of two parts with one
 * name wins.
 */
export function pageSections(root, { slugOf, prefix = '' }) {
  const out = [];
  const named = new Set();
  const bare = (id) => (id.startsWith(prefix) ? id.slice(prefix.length) : '');
  const nameOf = (el) => {
    if (el.tagName === 'H1') return '';
    const around = el.closest('[id]'); // itself, or a section that starts with this heading
    const own = around && (around === el || around.querySelector('h1, h2, h3, h4') === el) ? bare(around.id) : '';
    return own && !named.has(own) ? own : slugOf(el.textContent);
  };
  let at = null;
  let block = null;
  const late = new Set(); // parts of a row that come after its story
  const start = (id, title) => {
    block = null;
    at = named.has(id) ? null : { id, title: clean(title), lines: [] };
    if (at) { named.add(id); out.push(at); }
  };
  const walk = (node) => {
    if (node.nodeType === 3) {
      if (!at || (!node.data.trim() && !at.lines.length)) return;
      const b = blockOf(node.parentElement);
      const goesOn = /^\s*[.,:;]/.test(node.data); // a mark ends the piece before it
      if ((b !== block && !goesOn) || !at.lines.length) { at.lines.push(''); block = b; }
      at.lines[at.lines.length - 1] += node.data;
      return;
    }
    if (node.nodeType !== 1 || late.has(node) || node.matches(SKIP)) return;
    if (/^H[1-4]$/.test(node.tagName)) { start(nameOf(node), node.textContent); return; }
    const summary = node.matches('details[id]') ? node.querySelector('summary') : null;
    if (summary || node.matches('[id][data-title]')) {
      const outer = at;
      if (outer) outer.holds = true;
      start(bare(node.id), summary ? summary.textContent : node.dataset.title);
      // The story of a row first, then the row itself (its title says most of it) and the picture's credit: a result
      // shows the first words.
      const last = summary ? [] : [...node.querySelectorAll(':scope > button, figcaption')];
      for (const c of last) late.add(c);
      for (const c of node.childNodes) if (c !== summary) walk(c);
      for (const c of last) { late.delete(c); walk(c); }
      at = outer;
      block = null;
      return;
    }
    for (const c of node.childNodes) walk(c);
  };
  walk(root);
  return out.map(({ id, title, lines, holds }) => ({ id, title, holds, body: lines.map(clean).filter(Boolean).join('\n') }))
    .filter((s) => s.title && (s.holds || s.body.length >= 40)) // the heading of folded parts stays, with no words of its own
    .map(({ id, title, body }) => ({ id, title, body }));
}
