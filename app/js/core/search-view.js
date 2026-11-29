// The search page: a search box, filter pills, suggestions, and ranked results. (Core.)
// Search by idea (static embeddings) plus exact words, all on this device: the query never leaves it.
// The pack passes its words (intro, suggest, filters), how one result looks (renderResult), and the data
// (makeSearchData() from search.js).
import { h, s, fill } from './ui.js';
import { rank, knowsAWord } from './search.js';
import { track as coreTrack } from './track.js';

/** The lowest score of a result that no query word is in (meaning only). */
export const MEANING_FLOOR = 0.2;

/**
 * The results worth showing, from rank()'s [doc, score, exact]: within 60 % of the top score and over a floor
 * of 0.12. The cutoff is relative because scores vary a lot by query (a query in Han characters scores only on
 * exact matches). A meaning-only result (exact false) shows only when meaning is true (the query has a word the
 * model knows: knowsAWord) and its score is MEANING_FLOOR or more; without this, a made-up word such as
 * "zzqxv" showed 40 weak results and never "Nothing close". The 60 % counts only the results that may show.
 */
export function visibleResults(ranked, { meaning = true } = {}) {
  const may = ranked.filter(([, s, exact = true]) => s > 0.01 && (exact || (meaning && s >= MEANING_FLOOR)));
  const top = may[0]?.[1] || 0;
  return may.filter(([, s]) => s >= Math.max(0.12, top * 0.6));
}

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
  const ranked = rank(model, q, index, { limit: Infinity, filter });
  return visibleResults(ranked, { meaning: knowsAWord(model, q) }).slice(0, limit);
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
  const clearBtn = h('button', {
    type: 'button', class: 'search-clear', 'aria-label': 'Clear the search', hidden: !initial,
    onclick: () => { clearTimeout(timer); input.value = ''; search(); input.focus(); },
  }, crossGlyph());
  const form = h('form', { class: 'search-box', role: 'search', onsubmit: (e) => { e.preventDefault(); search(); input.blur(); } }, input, clearBtn);
  let reveal = false; // the reader searched: when results show, scroll the search box to the top of the screen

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
    if (!q) { reveal = false; fill(results); setStatus(); return; } // no "2 results" over an empty list
    if (!index) { fill(results); return; }
    const types = filters.find(([k]) => k === filter)[2];
    const shown = searchResults(model, q, index, { filter: types ? (d) => types.includes(index.docs[d].type) : null });
    fill(results, ...shown.map(([d]) => renderResult(index.docs[d])));
    if (reveal && shown.length) { reveal = false; boxToTop(form); }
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
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); search(); input.blur(); } });

  setStatus();
  // setTimeout: when the files are already loaded, these resolve before the router puts the page in the document.
  data.fetchIndex().then((ix) => { index = ix; setTimeout(() => { setStatus(); run(); }, 0); })
    .catch(() => { failed.index = true; setStatus(); });
  data.fetchModel().then((m) => { model = m; setTimeout(() => { setStatus(); run(); }, 0); })
    .catch(() => { failed.model = true; setStatus(); });

  // After the router has put the page in the document and focused it.
  setTimeout(() => { if (!initial && input.isConnected) input.focus({ preventScroll: true }); }, 0);
  return h('section', { class: 'search' },
    h('h1', { text: 'Search' }),
    intro ? h('p', { class: 'muted', text: intro }) : null,
    form,
    pills, status, tryRow, results);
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
  const bar = document.querySelector('.bar');
  const y = form.getBoundingClientRect().top - (bar ? bar.getBoundingClientRect().bottom : 0) - 8;
  if (y < 4) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  scrollBy({ top: y, behavior: still ? 'auto' : 'smooth' });
}
