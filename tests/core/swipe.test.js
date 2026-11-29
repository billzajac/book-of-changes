// core/swipe.js: a sideways move of 40 px or more, clearly more sideways than vertical, is a swipe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swipeDir, SWIPE_MIN } from '../../app/js/core/swipe.js';

test('swipeDir: left, right, or null for a short or a vertical move', () => {
  assert.equal(swipeDir(-60, 5), 'left');
  assert.equal(swipeDir(60, -5), 'right');
  assert.equal(swipeDir(SWIPE_MIN - 1, 0), null);
  assert.equal(swipeDir(60, 50), null);
  assert.equal(swipeDir(0, 200), null);
});
