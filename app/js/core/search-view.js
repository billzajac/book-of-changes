// The search page: a search box, filter pills, suggestions, and ranked results. (Core.)
// Search by idea (static embeddings) plus exact words, all on this device: the query never leaves it.
// The pack passes its words (intro, suggest, filters), how one result looks (renderResult), and the data
// (makeSearchData() from search.js).
import { h, s, fill, reducedMotion } from './ui.js';
import { rank, knowsAWord } from './search.js';
import { track as coreTrack } from './track.js';

/** A meaning-only result (no query word in it) never shows under this score. */
export const MEANING_MIN = 0.15;
/** At most this many meaning-only results show. */
export const MEANING_MAX = 12;
/** A meaning-only result of this score or more shows when it is within 60 % of the best one. */
export const MEANING_FLOOR = 0.2;

/**
 * The results worth showing, from rank()'s [doc, score, exact], in two groups: first the results that hold a
 * query word (exact), then the results that are only close in meaning. Each group is cut by its own top score,
 * because a word match adds a bonus to its score, and an idea query ("gratitude", "serenity") with no word in
 * any text tops out near 0.2.
 * - Exact: within 60 % of the top exact score, and over 0.12.
 * - Meaning only: only when meaning is true (the query has a word the model knows: knowsAWord), at least
 *   MEANING_MIN, and within 80 % of the top meaning score, or MEANING_FLOOR or more and within 60 % of it.
 *   At most MEANING_MAX. Without the knowsAWord check, a made-up word such as "zzqxv" showed weak results
 *   and never "Nothing close".
 * limit: at most this many in all. The exact group comes first; the meaning group fills only the places left.
 */
export function visibleResults(ranked, { meaning = true, limit = Infinity } = {}) {
  const exact = ranked.filter(([, s, e = true]) => e && s > 0.01);
  const topExact = exact[0]?.[1] || 0;
  const words = exact.filter(([, s]) => s >= Math.max(0.12, topExact * 0.6));
  const close = meaning ? ranked.filter(([, s, e = true]) => !e && s >= MEANING_MIN) : [];
  const topClose = close[0]?.[1] || 0;
  const cut = Math.min(topClose * 0.8, Math.max(MEANING_FLOOR, topClose * 0.6));
  const shown = words.slice(0, limit);
  const ideas = close.filter(([, s]) => s >= cut).slice(0, Math.min(MEANING_MAX, limit - shown.length));
  return [...shown, ...ideas];
}

/**
 * True when a text has a Latin letter. A doc in Chinese only is never a meaning-only match: the model knows few
 * Han characters, so its vector is noise for a query in English ("dragon" brought up twelve Chinese lines).
 */
const latin = (text) => /\p{Script=Latin}/u.test(text);

/** At most this many results show. */
export const MAX_RESULTS = 40;

/**
 * The results the page shows for query q: every doc is ranked, visibleResults() filters them, and only then the
 * list is capped. Capped first, an exact match behind 40 meaning-only docs that may not show was cut, and the
 * page said "Nothing close".
 * @param {object | null} model  @param {string} q  @param {object} index
 * @param {{ filter?: (d: number) => boolean, limit?: number }} [o]
 */
export function searchResults(model, q, index, { filter = null, limit = MAX_RESULTS } = {}) {
  const ranked = rank(model, q, index, { limit: Infinity, filter }).filter(([d, , exact]) => exact !== false || latin(index.texts[d]));
  return visibleResults(ranked, { meaning: knowsAWord(model, q), limit });
}

/**
 * filters: [[key, label, document types | null]], the first one selected; suggest: string[];
 * renderResult(doc) → li.result; data: { fetchIndex(), fetchModel() }; track: the analytics call (default
 * core/track.js; tests pass their own). The page sends track('search', filter) 1.5 s after the last search
 * the reader made: the filter key only, never the words. A search runs again when the index or the model
 * arrives; that is not a new search. A search left (cleared, or another page) before the 1.5 s is not
 * counted, and the same search (query and filter) is counted once.
 */
export function searchPage({ initial = '', intro, suggest = [], filters, renderResult, data, track = coreTrack }) {
  let filter = filters[0][0];
  let index = null;
  let model = null;
  const failed = { index: false, model: false }; // a load failed: keep saying so when the other one arrives
  let timer;
  let searchTimer;
  let counted = null; // the last search sent: its filter and query (kept here only, never sent)
  const input = h('input', {
    type: 'search', id: 'q', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
    placeholder: 'An idea, a feeling, a name…', 'aria-label': 'Search by idea or word',
  });
  input.value = initial;
  const status = h('p', { class: 'muted small search-status', role: 'status', 'aria-live': 'polite' });
  const pills = h('div', { class: 'filters', role: 'group', 'aria-label': 'Show' });
  const results = h('ol', { class: 'results' });
  const tryRow = h('p', { class: 'suggest' }, 'Try: ', suggest.map((s) => h('button', { class: 'pill', type: 'button', text: s, onclick: () => { input.value = s; search(); } })));
  // Meaning-only results (no query word in them) come after the word matches, in their own list under a heading:
  // a label inside the first list would be read as one more result.
  const ideasLabel = h('h2', { class: 'results-label', text: 'Close in meaning', hidden: true });
  const ideasList = h('ol', { class: 'results', hidden: true });
  const clearBtn = h('button', {
    type: 'button', class: 'search-clear', 'aria-label': 'Clear the search', hidden: !initial,
    onpointerdown: (e) => e.preventDefault(), // keep the focus (and the phone keyboard) in the box
    onclick: () => { clearTimeout(timer); input.value = ''; search(); input.focus(); },
  }, crossGlyph());
  const form = h('form', { class: 'search-box', role: 'search', onsubmit: (e) => { e.preventDefault(); input.blur(); search(); } }, input, clearBtn);
  // The reader searched: when its results show, scroll the search box to the top of the screen. Only the first
  // run after the search may scroll: a model or index that arrives seconds later does not move the page.
  let reveal = false;

  const setStatus = () => {
    if (failed.index) status.textContent = 'The search index could not load. If you are offline, open Search once while online.';
    else if (!index) status.textContent = 'Loading the index…';
    else if (failed.model) status.textContent = 'Meaning search could not load; showing word matches only.';
    else if (!model) status.textContent = 'Loading meaning search (about 4 MB, once; then it works offline). Showing word matches for now.';
    else status.textContent = '';
  };
  const onSearch = () => location.hash.startsWith('#/search');
  const run = () => {
    if (!input.isConnected || !onSearch()) return; // the reader has left Search
    const q = input.value.trim();
    history.replaceState(null, '', q ? `#/search?q=${encodeURIComponent(q)}` : '#/search');
    tryRow.hidden = !!q;
    clearBtn.hidden = !input.value;
    const scroll = reveal;
    reveal = false;
    fill(ideasList);
    ideasList.hidden = ideasLabel.hidden = true;
    if (!q) { fill(results); setStatus(); return; } // no "2 results" over an empty list
    if (!index) { fill(results); return; }
    const types = filters.find(([k]) => k === filter)[2];
    const shown = searchResults(model, q, index, { filter: types ? (d) => types.includes(index.docs[d].type) : null });
    const ideas = shown.filter(([, , exact]) => exact === false);
    fill(results, ...shown.filter(([, , exact]) => exact !== false).map(([d]) => renderResult(index.docs[d])));
    fill(ideasList, ...ideas.map(([d]) => renderResult(index.docs[d])));
    ideasList.hidden = ideasLabel.hidden = !ideas.length;
    if (scroll && shown.length) boxToTop(form);
    if (!shown.length) results.append(h('li', { class: 'muted', text: 'Nothing close. Try other words, or fewer.' }));
    if (model) status.textContent = shown.length ? `${shown.length} result${shown.length === 1 ? '' : 's'}` : 'No close matches.';
  };
  /** Count a search the reader made, 1.5 s after the last one: that a search happened, and the filter; never the words. */
  const count = () => {
    clearTimeout(searchTimer);
    const q = input.value.trim();
    if (!q) return; // cleared: nothing to count
    const key = `${filter}\u0001${q}`;
    const f = filter;
    searchTimer = setTimeout(() => {
      if (!input.isConnected || !onSearch() || key === counted) return; // left Search, or the same search again
      counted = key;
      track('search', f);
    }, 1500);
  };
  const search = () => { reveal = true; run(); count(); };
  const drawPills = () => fill(pills, ...filters.map(([k, label]) => h('button', {
    type: 'button', class: 'pill', 'aria-pressed': String(filter === k), text: label, onclick: () => { filter = k; drawPills(); search(); },
  })));
  drawPills();
  input.addEventListener('input', () => {
    clearBtn.hidden = !input.value;
    clearTimeout(timer);
    if (!input.value.trim()) clearTimeout(searchTimer); // cleared: a pending count stops now, not after the debounce
    timer = setTimeout(search, 160);
  });
  // Enter: close the keyboard first, so the scroll to the results is measured on the screen that stays.
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); input.blur(); search(); } });

  setStatus();
  // setTimeout: when the files are already loaded, these resolve before the router puts the page in the document.
  data.fetchIndex().then((ix) => { index = ix; setTimeout(() => { setStatus(); run(); }, 0); })
    .catch(() => { failed.index = true; setStatus(); });
  data.fetchModel().then((m) => { model = m; setTimeout(() => { setStatus(); run(); }, 0); })
    .catch(() => { failed.model = true; setStatus(); });

  // After the router has put the page in the document and focused it.
  setTimeout(() => {
    if (initial || !input.isConnected) return;
    // The update listener distinguishes this initial focus from a reader moving to the field.
    input.setAttribute('data-startup-focus', '');
    input.focus({ preventScroll: true });
    input.removeAttribute('data-startup-focus');
  }, 0);
  return h('section', { class: 'search' },
    h('h1', { text: 'Search' }),
    intro ? h('p', { class: 'muted', text: intro }) : null,
    form,
    pills, status, tryRow, results, ideasLabel, ideasList);
}

/** The clear button's glyph: a thin ×. */
function crossGlyph() {
  return s('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true' },
    s('path', { d: 'M6 6l12 12M18 6L6 18', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round' }));
}

/**
 * Scroll the search box up to just under the sticky top bar, so the results show under it (on a phone the
 * heading, intro, and keyboard leave no room for them). Only down: a box already at the top, or above it, stays.
 */
function boxToTop(form) {
  // On iPhone an open keyboard can pan the visible part of the page down (visualViewport.offsetTop), as in
  // keepAboveKeyboard() in ui.js.
  const bar = document.querySelector('.bar');
  const top = Math.max(globalThis.visualViewport?.offsetTop ?? 0, bar ? bar.getBoundingClientRect().bottom : 0);
  const y = form.getBoundingClientRect().top - top - 8;
  if (y < 4) return;
  scrollBy({ top: y, behavior: reducedMotion() ? 'auto' : 'smooth' });
}
