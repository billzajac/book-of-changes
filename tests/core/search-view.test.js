// The search page (app/js/core/search-view.js): which results show, and what reaches analytics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleResults, searchPage, MEANING_FLOOR } from '../../app/js/core/search-view.js';
import { loadIndex, makeSearchData, loadModel, embed, toInt8, bytesHash } from '../../app/js/core/search.js';
import { readFileSync } from 'node:fs';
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

test('visibleResults: a meaning-only result needs a known word in the query and a score of MEANING_FLOOR', () => {
  // [doc, score, exact]: exact = a query word is in the doc, or the query names it.
  const shown = (ranked, o) => visibleResults(ranked, o).map(([d]) => d);
  const f = MEANING_FLOOR;
  assert.deepEqual(shown([[0, f + 0.1, false], [1, f, false], [2, f - 0.01, false]]), [0, 1]);
  assert.deepEqual(shown([[0, f + 0.1, false], [1, 0.2, true]], { meaning: false }), [1]); // a made-up word: exact matches only
  // The 60 % cutoff counts only the results that may show: a dropped meaning-only top does not hide an exact match.
  assert.deepEqual(shown([[0, 0.5, false], [1, 0.2, true]], { meaning: false }), [1]);
  assert.deepEqual(shown([[0, 0.5, false], [1, 0.2, true]]), [0]); // 0.6 x 0.5 = 0.3
  assert.deepEqual(shown([[0, 0.3, true], [1, f + 0.02, false]]), [0, 1]);
});

// Three docs, two of them notes; no meaning model, so only exact words score.
const INDEX = loadIndex({
  dim: 2, count: 3, text: ['grief and loss', 'grief at the gate', 'rain'], vecsHash: bytesHash(new Int8Array(6).buffer),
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

test('with no close match the live status says so, for screen readers too', async () => {
  const bin = readFileSync(new URL('../../app/model/potion-r29k-256-q4.bin', import.meta.url));
  const model = loadModel(JSON.parse(readFileSync(new URL('../../app/model/potion-r29k-256-q4.json', import.meta.url), 'utf8')),
    bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  // A doc whose vector is the made-up word's own vector: a meaning score of 1, and still not shown.
  const texts = ['grief and loss', 'grief at the gate', 'static'];
  const vecs = new Int8Array(texts.length * model.dim);
  for (const [i, t] of ['grief and loss', 'grief at the gate', 'zzqxv'].entries()) vecs.set(toInt8(embed(model, t)), i * model.dim);
  const index = loadIndex({ dim: model.dim, count: 3, text: texts, docs: texts.map((t, i) => ({ type: 'note', key: i, title: t, units: [1] })), vecsHash: bytesHash(vecs.buffer) }, vecs.buffer);
  const b = fakeBrowser({ hash: '#/search' });
  try {
    const page = searchPage({
      filters: FILTERS, renderResult: (d) => h('li', { class: 'result', text: d.title }),
      data: { fetchIndex: async () => index, fetchModel: async () => model }, track: () => {},
    });
    b.document.body.append(page);
    await settle();
    b.tick(0);
    const input = elements(page).find((e) => e.tagName === 'INPUT');
    const status = elements(page).find((e) => e.getAttribute('role') === 'status');
    const search = (q) => { input.value = q; input.dispatchEvent({ type: 'keydown', key: 'Enter' }); };
    search('grief');
    assert.equal(status.textContent, '2 results');
    search('sorrow'); // a known word in no text: the meaning-only match shows
    assert.ok(status.textContent.endsWith('results') || status.textContent === '1 result', status.textContent);
    search('zzqxv');
    assert.equal(status.textContent, 'No close matches.');
    assert.ok(elements(page).some((e) => e.textContent === 'Nothing close. Try other words, or fewer.'));
  } finally { b.restore(); }
});

test('an index whose vectors do not fit shows the could-not-load message', async () => {
  const b = fakeBrowser({ hash: '#/search' });
  try {
    const ix = { dim: 2, count: 2, docs: [{ type: 'note', key: 'a', title: 'a', units: [1] }, { type: 'note', key: 'b', title: 'b', units: [1] }], text: ['a', 'b'] };
    const files = { 'data/search/index.json': JSON.stringify(ix), 'data/search/vecs.bin': new Int8Array(2).buffer }; // one vector for two docs
    const data = makeSearchData({ fetchFn: async (path) => new Response(files[path] ?? 'missing', { status: path in files ? 200 : 404 }), forget: async () => {} });
    const page = searchPage({ filters: FILTERS, renderResult: (d) => h('li', { text: d.title }), data });
    b.document.body.append(page);
    for (let i = 0; i < 5; i++) await settle();
    b.tick(0);
    const status = elements(page).find((e) => e.getAttribute('role') === 'status');
    assert.equal(status.textContent, 'The search index could not load. If you are offline, open Search once while online.');
  } finally { b.restore(); }
});

/** A model of one token ('grief'), the shape loadModel() gives: enough for the page to count its results. */
const TINY = loadModel({ dim: 2, rows: 1, tokens: ['grief'], unk: null }, new ArrayBuffer(5));

/** The search page with the three-doc index; the model arrives when the test calls loadModel(). */
async function countingPage() {
  const b = fakeBrowser({ hash: '#/search' });
  const calls = [];
  let loadModel;
  const page = searchPage({
    filters: FILTERS, renderResult: (d) => h('li', { class: 'result', text: d.title }),
    data: { fetchIndex: async () => INDEX, fetchModel: () => new Promise((r) => { loadModel = r; }) },
    track: (...args) => calls.push(args),
  });
  b.document.body.append(page);
  await settle();
  b.tick(0); // the index has arrived
  const input = elements(page).find((e) => e.tagName === 'INPUT');
  const status = elements(page).find((e) => e.getAttribute('role') === 'status');
  const results = () => elements(page).filter((e) => e.getAttribute('class') === 'result').map((e) => e.textContent);
  const search = (q) => { input.value = q; input.dispatchEvent({ type: 'keydown', key: 'Enter' }); };
  const type = (q) => { input.value = q; input.dispatchEvent({ type: 'input' }); b.tick(160); };
  return { b, page, calls, input, status, results, search, type, loadModel: async (m) => { loadModel(m); await settle(); b.tick(0); } };
}

test('a search is counted once, even when the model arrives after it and the results run again', async () => {
  const t = await countingPage();
  try {
    t.search('grief');
    t.b.tick(1500);
    assert.deepEqual(t.calls, [['search', 'all']]);
    await t.loadModel(TINY); // a slow model load: the page runs the search again with it
    t.b.tick(3000);
    t.search('grief'); // the same search again
    t.b.tick(3000);
    assert.deepEqual(t.calls, [['search', 'all']], 'still one');
    t.search('rain');
    t.b.tick(1500);
    assert.deepEqual(t.calls, [['search', 'all'], ['search', 'all']], 'a new query counts');
  } finally { t.b.restore(); }
});

test('a search the reader leaves before the count goes out is not counted (under the next page either)', async () => {
  const t = await countingPage();
  try {
    t.search('grief');
    t.b.tick(1000);
    t.b.location.hash = '#/h/1';
    t.b.tick(1000);
    assert.deepEqual(t.calls, []);
  } finally { t.b.restore(); }
});

test('clearing the box cancels the count and empties the live count', async () => {
  const t = await countingPage();
  try {
    await t.loadModel(TINY);
    t.search('grief');
    assert.equal(t.status.textContent, '2 results');
    t.type('');
    assert.deepEqual(t.results(), []);
    assert.equal(t.status.textContent, '', 'no "2 results" over an empty list');
    t.b.tick(3000);
    assert.deepEqual(t.calls, [], 'the cleared search is not counted');
  } finally { t.b.restore(); }
});

test('a page opened with a query (Back to the results) is not counted again', async () => {
  const b = fakeBrowser({ hash: '#/search?q=grief' });
  try {
    const calls = [];
    const page = searchPage({
      initial: 'grief', filters: FILTERS, renderResult: (d) => h('li', { class: 'result', text: d.title }),
      data: { fetchIndex: async () => INDEX, fetchModel: async () => TINY }, track: (...args) => calls.push(args),
    });
    b.document.body.append(page);
    await settle();
    b.tick(0); // the index and the model arrive: the results show
    assert.equal(elements(page).filter((e) => e.getAttribute('class') === 'result').length, 2);
    b.tick(3000);
    assert.deepEqual(calls, []);
  } finally { b.restore(); }
});
