// The search page: a search box, filter pills, suggestions, and ranked results. (Core.)
// Search by idea (static embeddings) plus exact words, all on this device: the query never leaves it.
// The pack passes its words (intro, suggest, filters), how one result looks (renderResult), and the data
// (makeSearchData() from search.js).
import { h, fill } from './ui.js';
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
    if (!q) { fill(results); setStatus(); return; } // no "2 results" over an empty list
    if (!index) { fill(results); return; }
    const types = filters.find(([k]) => k === filter)[2];
    const ranked = rank(model, q, index, { limit: 40, filter: types ? (d) => types.includes(index.docs[d].type) : null });
    const shown = visibleResults(ranked, { meaning: knowsAWord(model, q) });
    fill(results, ...shown.map(([d]) => renderResult(index.docs[d])));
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
  const search = () => { run(); count(); };
  const drawPills = () => fill(pills, ...filters.map(([k, label]) => h('button', {
    type: 'button', class: 'pill', 'aria-pressed': String(filter === k), text: label, onclick: () => { filter = k; drawPills(); search(); },
  })));
  drawPills();
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 160); });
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
    h('form', { class: 'search-box', role: 'search', onsubmit: (e) => { e.preventDefault(); search(); input.blur(); } }, input),
    pills, status, tryRow, results);
}
