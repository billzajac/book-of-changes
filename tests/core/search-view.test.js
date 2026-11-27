// The search page (app/js/core/search-view.js): which results show, and what reaches analytics.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { visibleResults } from '../../app/js/core/search-view.js';

const ids = (ranked) => visibleResults(ranked).map(([d]) => d);

test('visibleResults keeps scores near the top one', () => {
  assert.deepEqual(ids([[0, 0.5], [1, 0.31], [2, 0.29]]), [0, 1]); // 0.6 x 0.5 = 0.3
  assert.deepEqual(ids([[0, 0.1]]), []); // under the 0.12 floor
  assert.deepEqual(ids([[0, 0.02], [1, 0.011]]), []);
  assert.deepEqual(ids([[0, 0.18], [1, 0.12], [2, 0.06]]), [0, 1]); // exact matches only: the floor decides
  assert.deepEqual(ids([]), []);
});

test('the search event carries the filter, never the query', () => {
  const src = readFileSync(new URL('../../app/js/core/search-view.js', import.meta.url), 'utf8');
  assert.match(src, /track\('search', filter\)/);
  assert.doesNotMatch(src, /track\([^)]*\b(q|query|input)\b/);
});
