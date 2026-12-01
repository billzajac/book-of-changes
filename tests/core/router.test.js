// The service-worker glue in core/router.js: the search files to warm after the worker takes control, and the
// controllerchange handler.
import { test } from 'node:test';
import { fakeBrowser } from './helpers/fake-browser.js';
import assert from 'node:assert/strict';
import { lazyToWarm, registerServiceWorker } from '../../app/js/core/router.js';
import { makeSearchData, searchFiles, searchUsed } from '../../app/js/core/search.js';

test('lazyToWarm: every known search file when this visit used search (a download under way too), else none', () => {
  const base = 'https://app.example/#/search?q=x';
  const files = ['data/search/index.json', 'data/search/vecs.bin', 'model/m.json', 'model/m.bin'];
  assert.deepEqual(lazyToWarm(false, files, base), [], 'no search this visit: nothing to fetch');
  assert.deepEqual(lazyToWarm(true, files, base), [
    'https://app.example/data/search/index.json', 'https://app.example/data/search/vecs.bin',
    'https://app.example/model/m.json', 'https://app.example/model/m.bin',
  ]);
});

test('searchFiles lists the model and the index; searchUsed() turns true when the page starts loading either', async () => {
  assert.deepEqual(searchFiles({ model: 'm' }), ['data/search/index.json', 'data/search/vecs.bin', 'model/m.json', 'model/m.bin']);
  assert.equal(searchUsed(), false);
  const data = makeSearchData({ model: 'm', fetchFn: () => new Promise(() => {}) }); // never answers: still under way
  assert.equal(searchUsed(), false, 'made, not used');
  data.fetchModel();
  assert.equal(searchUsed(), true);
});

test('only a first claim warms search downloads that started before the worker controlled this visit', (t) => {
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (url) => { urls.push(url); });
  const browser = fakeBrowser();
  t.after(browser.restore);
  browser.location.protocol = 'https:';
  browser.document.baseURI = 'https://app.example/';
  makeSearchData({ model: 'm', fetchFn: () => new Promise(() => {}) }).fetchModel();
  for (const controller of [null, {}]) {
    const sw = Object.assign(new EventTarget(), { controller, register: async () => {} });
    registerServiceWorker(sw);
    sw.dispatchEvent(new Event('controllerchange'));
    sw.dispatchEvent(new Event('controllerchange'));
  }
  assert.deepEqual(urls, searchFiles().map((f) => new URL(f, 'https://app.example/').href));
});
