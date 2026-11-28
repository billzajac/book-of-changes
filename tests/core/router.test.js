// The service-worker glue in core/router.js: the search files to warm after the worker takes control, and the
// controllerchange handler.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lazyToWarm, onControllerChange } from '../../app/js/core/router.js';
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

test('controllerchange: the first claim on a first visit warms; a later one reloads, once, only in the tab that tapped Refresh', () => {
  const calls = [];
  let tapped = false;
  const fn = onControllerChange({ hadController: false, warm: () => calls.push('warm'), reload: () => calls.push('reload'), tapped: () => tapped, offer: () => calls.push('offer') });
  fn();
  fn();
  assert.deepEqual(calls, ['warm', 'offer'], 'another tab tapped Refresh: offer a reload, do not reload');
  tapped = true;
  fn();
  fn();
  assert.deepEqual(calls, ['warm', 'offer', 'reload']);
  const calls2 = [];
  const fn2 = onControllerChange({ hadController: true, warm: () => calls2.push('warm'), reload: () => calls2.push('reload'), tapped: () => true, offer: () => calls2.push('offer') });
  fn2();
  assert.deepEqual(calls2, ['reload'], 'a visit the worker already controlled: this tab tapped Refresh, so reload at once');
});
