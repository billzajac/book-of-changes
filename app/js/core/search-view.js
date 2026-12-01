// The search page: a search box, filter pills, suggestions, and ranked results. (Core.)
// Search by idea (static embeddings) plus exact words, all on this device: the query never leaves it.
// The pack passes its words (intro, suggest, filters), how one result looks (renderResult), and the data
// (makeSearchData() from search.js).
import { h, s, fill, reducedMotion } from './ui.js';
import { rank, knowsAWord, keywords } from './search.js';
import { routeDeep, chapterRank, gateAccepts, deepSupported, QUERY_PREFIX, DEEP_LIMIT } from './deep.js';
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
 * The results for q with chapter search (deep.js) when it can answer: { mode, rows }.
 * - 'deep': the closest chapters, one row each (its best doc), [doc, score, 'chapter'], at most DEEP_LIMIT.
 * - 'empty': the query reads as off-topic (gateAccepts), so nothing shows.
 * - 'static': searchResults() as before: no chapter search loaded (ds null), a filter is on, or routeDeep()
 *   sends the query to word search (a quote, a name, one keyword, Chinese only).
 * ds: { encode, deep, direction } from makeSearchData().fetchDeep().
 */
export async function searchDeep(model, q, index, ds, { filter = null, limit = MAX_RESULTS } = {}) {
  if (!ds || filter || !routeDeep(q, index, { keywords, knowsAWord }, model)) {
    return { mode: 'static', rows: searchResults(model, q, index, { filter, limit }) };
  }
  const qv = await ds.encode(QUERY_PREFIX + q.trim());
  const chapters = chapterRank(qv, ds.deep);
  const best = chapters.reduce((m, r) => Math.max(m, r[2]), -Infinity);
  if (!gateAccepts(qv, ds.direction, best, ds.deep.cutoff)) return { mode: 'empty', rows: [] };
  return { mode: 'deep', rows: chapters.slice(0, Math.min(DEEP_LIMIT, limit)).map(([d, sc]) => [d, sc, 'chapter']) };
}

/** The download of chapter search, rounded, for the offer (model chunks + runtime, as served). */
export const DEEP_MB = 37;
/** localStorage: 'on' once the reader asked for chapter search; it then loads on its own. */
export const DEEP_KEY = 'search.deep';
const deepWanted = () => { try { return localStorage.getItem(DEEP_KEY) === 'on'; } catch { return false; } };
const wantDeep = () => { try { localStorage.setItem(DEEP_KEY, 'on'); } catch { /* private mode: this visit only */ } };

/**
 * filters: [[key, label, document types | null]], the first one selected; suggest: string[];
 * renderResult(doc) → li.result; data: { fetchIndex(), fetchModel() }; track: the analytics call (default
 * core/track.js; tests pass their own). The page sends track('search', filter) 1.5 s after the last search
 * the reader made: the filter key only, never the words. A search runs again when the index or the model
 * arrives; that is not a new search. A search left (cleared, or another page) before the 1.5 s is not
 * counted, and the same search (query and filter) is counted once. deepWords: what this text calls chapter search
 * and its units ({ name: 'Passage search', many: 'passages' }).
 */
export function searchPage({ initial = '', intro, suggest = [], filters, renderResult, data, track = coreTrack, deepWords = { name: 'Chapter search', many: 'chapters' } }) {
  // The filter is kept in the history entry, so Back to Search shows the same results (trail.js finds the link).
  const kept = globalThis.history?.state?.searchFilter;
  let filter = filters.some(([k]) => k === kept) ? kept : filters[0][0];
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
  // Chapter search. state: 'off' (not asked for, or asked on an earlier visit and no longer cached), 'loading',
  // 'ready', 'failed', 'declined' (Not now, this visit), 'unavailable' (the site turned it off, or the browser
  // cannot run it). The card offers it under a query it can answer. Its message is one live region, kept for the
  // whole page, so a screen reader hears each change; focus moves to it after the tap.
  const { name: deepName, many: deepMany } = deepWords;
  let deep = null;
  let deepState = deepSupported() ? 'off' : 'unavailable';
  let again = false; // asked for on an earlier visit, and the browser no longer holds it
  let cardShown = false; // the last run: a query that chapter search can answer, without its results
  const chaptersLabel = h('h2', { class: 'results-label chapters', text: `Closest ${deepMany}`, hidden: true });
  const cardMsg = h('p', { class: 'small', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  const cardProgress = h('span', { class: 'muted small', 'aria-hidden': 'true' });
  const cardButton = h('button', { type: 'button', class: 'btn', onclick: () => { wantDeep(); loadDeep({ focus: true }); } });
  const cardLater = h('button', { type: 'button', class: 'link-btn', text: 'Not now', onclick: () => { deepState = 'declined'; cardShown = false; drawCard(); input.focus(); } });
  const cardActions = h('p', { class: 'deep-actions' }, cardButton, cardLater);
  const deepCard = h('div', { class: 'deep-card', hidden: true }, cardMsg, cardProgress, cardActions);
  const say = (text) => { if (cardMsg.textContent !== text) cardMsg.textContent = text; };
  const drawCard = () => {
    const show = cardShown && ['off', 'loading', 'failed'].includes(deepState);
    deepCard.hidden = !show;
    if (!show) return;
    cardProgress.hidden = deepState !== 'loading';
    cardActions.hidden = deepState === 'loading';
    if (deepState === 'loading') return;
    if (deepState === 'failed') {
      say(`${deepName} could not load. Showing word matches.`);
      cardButton.textContent = 'Try again';
      return;
    }
    say(again ? `${deepName} needs to download again (about ${DEEP_MB} MB; Wi-Fi is best).`
      : `${deepName} finds the ${deepMany} closest to your question. It downloads once (about ${DEEP_MB} MB; Wi-Fi is best), then works offline.`);
    cardButton.textContent = `Download (${DEEP_MB} MB)`;
  };
  const loadDeep = ({ focus = false } = {}) => {
    if (!data.fetchDeep || deepState === 'loading' || deepState === 'ready' || deepState === 'unavailable') return;
    deepState = 'loading';
    say(`Downloading ${deepName.toLowerCase()}…`);
    cardProgress.textContent = '';
    drawCard();
    if (focus) cardMsg.focus();
    data.fetchDeep({ onBytes: (n, total) => { cardProgress.textContent = ` ${Math.round((100 * n) / total)} %`; } })
      .then((ds) => { deep = ds; deepState = 'ready'; announced = false; setTimeout(run, 0); })
      .catch((e) => {
        deepState = e?.code === 'deep-off' ? 'unavailable' : 'failed';
        drawCard();
        if (deepState === 'failed' && focus) cardButton.focus();
        setTimeout(run, 0);
      });
  };
  let announced = false; // the status said once that chapter search is on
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
  let runs = 0; // each run takes the next number; a chapter search that comes back to an older one is dropped
  const run = async () => {
    const mine = ++runs;
    if (!input.isConnected || !onSearch()) return; // the reader has left Search
    const q = input.value.trim();
    history.replaceState(history.state, '', q ? `#/search?q=${encodeURIComponent(q)}` : '#/search'); // keeps the trail (trail.js)
    tryRow.hidden = !!q;
    clearBtn.hidden = !input.value;
    const scroll = reveal;
    reveal = false;
    fill(ideasList);
    ideasList.hidden = ideasLabel.hidden = chaptersLabel.hidden = true;
    cardShown = false;
    drawCard();
    if (!q) { fill(results); setStatus(); return; } // no "2 results" over an empty list
    if (!index) { fill(results); return; }
    const types = filters.find(([k]) => k === filter)[2];
    const routed = !types && routeDeep(q, index, { keywords, knowsAWord }, model);
    let found = null;
    if (routed && deep) {
      const used = deep;
      let broke = false;
      try { found = await searchDeep(model, q, index, used); } catch { broke = true; }
      if (mine !== runs || !input.isConnected) return; // a newer search ran meanwhile: it decides
      if (broke && deep === used) { deep = null; deepState = 'failed'; data.resetDeep?.(); } // word search answers; Try again loads it afresh
    }
    if (found) {
      const { rows } = found;
      chaptersLabel.hidden = !rows.length;
      fill(results, ...rows.map(([d]) => renderResult(index.docs[d])));
      if (!rows.length) results.append(h('li', { class: 'muted', text: 'Nothing close. Try other words, or fewer.' }));
      const count = `${rows.length} closest ${deepMany}`;
      // The first time, say why the list changed: these are chapters now, not single notes.
      status.textContent = !rows.length ? 'No close matches.' : announced ? `The ${count}.` : `${deepName} is on: the ${count}.`;
      if (rows.length) announced = true;
      if (scroll && rows.length) boxToTop(form);
      return;
    }
    if (routed && data.fetchDeep) {
      cardShown = true;
      if (deepState === 'off' && deepWanted()) {
        // Asked for on an earlier visit: load it when the browser still holds it; else ask again before 37 MB.
        data.deepCached?.().then((cached) => { if (cached && deepState === 'off') loadDeep(); else { again = true; drawCard(); } });
      }
      drawCard();
    }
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
    type: 'button', class: 'pill', 'aria-pressed': String(filter === k), text: label, onclick: () => { filter = k; globalThis.history?.replaceState({ ...(history.state || {}), searchFilter: k }, '', location.hash); drawPills(); search(); },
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
    pills, status, tryRow, deepCard, chaptersLabel, results, ideasLabel, ideasList);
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
