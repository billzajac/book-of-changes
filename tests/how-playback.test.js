import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkthroughPlayback } from '../app/js/views/how-demo.js';

// Retain even cancelled callbacks so a late delivery can be exercised explicitly.
function practice() {
  const history = [];
  const ticks = [];
  const delays = [];
  const page = { attached: true };
  const controls = walkthroughPlayback({
    render: (step, index, playing) => history.push([step, index, playing]),
    connected: () => page.attached,
    schedule: (tick, delay) => { ticks.push(tick); delays.push(delay); return ticks.length; },
    cancel: () => {},
  });
  controls.restart(['divide', 'count', 'carry']);
  return { controls, history, ticks, delays, page };
}

test('manual Next pauses playback and advances exactly one step even if a stale tick arrives', () => {
  const { controls, history, ticks } = practice();
  assert.deepEqual(history.at(-1), ['divide', 0, false]);
  controls.play();
  assert.deepEqual(history.at(-1), ['divide', 0, true]);
  controls.next();
  ticks[0]();
  assert.deepEqual(history.at(-1), ['count', 1, false]);
});

test('pause and switching examples both invalidate an outstanding tick', () => {
  const { controls, history, ticks } = practice();
  controls.play();
  controls.pause();
  controls.play();
  ticks[0]();
  assert.deepEqual(history.at(-1), ['divide', 0, true]);
  controls.restart(['toss', 'land']);
  ticks[1]();
  assert.deepEqual(history.at(-1), ['toss', 0, false]);
  controls.next();
  controls.restart();
  assert.deepEqual(history.at(-1), ['toss', 0, false]);
});

test('repeated Play advances once per tick and stops at the final step', () => {
  const { controls, history, ticks, delays } = practice();
  controls.play();
  controls.play();
  ticks[0]();
  assert.deepEqual(history.at(-1), ['count', 1, true]);
  ticks[1]();
  controls.play();
  controls.next();
  assert.deepEqual(history.at(-1), ['carry', 2, false]);
  assert.equal(ticks.length, 2);
  assert.deepEqual(delays, [2500, 2500]);
});

test('leaving the route while playing causes no further renders or ticks', () => {
  const { controls, history, ticks, page } = practice();
  controls.play();
  const lastRender = history.length;
  page.attached = false;
  ticks[0]();
  assert.equal(history.length, lastRender);
  assert.equal(ticks.length, 1);
});
