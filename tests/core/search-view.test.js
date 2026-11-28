// The search page (app/js/core/search-view.js): which results show, and what reaches analytics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleResults, searchPage } from '../../app/js/core/search-view.js';
import { loadIndex } from '../../app/js/core/search.js';
import { h } from '../../app/js/core/ui.js';
import { fakeBrowser, elements } from './helpers/fake-browser.js';

const ids = (ranked) => visibleResults(ranked).map(([d]) => d);

test('visibleResults keeps scores near the top one', () => {
  assert.deepEqual(ids([[0, 0.5], [1, 0.31], [2, 0.29]]), [0, 1]); // 0.6 x 0.5 = 0.3
  assert.deepEqual(ids([[0, 0.1]]), []); // under the 0.12 floor
  assert.deepEqual(ids([[0, 0.02], [1, 0.011]]), []);
  assert.deepEqual(ids([[0, 0.18], [1, 0.12], [2, 0.06]]), [0, 1]); // exact matches only: the floor decides
  assert.deepEqual(ids([]), []);
});

// Three docs, two of them notes; no meaning model, so only exact words score.
const INDEX = loadIndex({
  dim: 2, count: 3, text: ['grief and loss', 'grief at the gate', 'rain'],
  docs: [{ type: 'note', key: 'a', title: 'Grief and loss', units: [1] }, { type: 'line', key: 'b', title: 'Grief at the gate', units: [2] },
    { type: 'note', key: 'c', title: 'Rain', units: [3] }],
}, new Int8Array(6).buffer);
const FILTERS = [['all', 'All', null], ['notes', 'Notes', ['note']]];
const settle = () => new Promise((r) => setImmediate(r));

test('the search event carries the filter, never the query', async () => {
  const b = fakeBrowser({ hash: '#/search' });
  try {
    const calls = [];
    const page = searchPage({
      filters: FILTERS, renderResult: (d) => h('li', { class: 'result', text: d.title }),
      data: { fetchIndex: async () => INDEX, fetchModel: () => new Promise(() => {}) }, // the model is still loading
      track: (...args) => calls.push(args),
    });
    b.document.body.append(page);
    await settle();
    b.tick(0); // the index has arrived
    const input = elements(page).find((e) => e.tagName === 'INPUT');
    const results = () => elements(page).filter((e) => e.getAttribute('class') === 'result').map((e) => e.textContent);
    elements(page).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Notes').click();

    input.value = 'grief';
    input.dispatchEvent({ type: 'input' });
    b.tick(160); // a search runs 160 ms after the last key
    assert.deepEqual(results(), ['Grief and loss']);
    input.value = 'grief and loss';
    input.dispatchEvent({ type: 'input' });
    b.tick(160);
    input.dispatchEvent({ type: 'keydown', key: 'Enter' }); // Enter searches at once
    assert.deepEqual(results(), ['Grief and loss']);
    assert.equal(b.location.hash, '#/search?q=grief%20and%20loss', 'the words stay in the page address');
    b.tick(1499);
    assert.deepEqual(calls, [], 'nothing is sent while the reader is still searching');
    b.tick(1);
    assert.deepEqual(calls, [['search', 'notes']], 'one event, 1.5 s after the last search, with the filter only');
    assert.ok(calls.flat().every((a) => !/grief|loss/i.test(String(a))), 'no argument holds a word of the query');
  } finally { b.restore(); }
});
