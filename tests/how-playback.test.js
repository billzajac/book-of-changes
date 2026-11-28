import { test } from 'node:test';
import assert from 'node:assert/strict';
import { howDemo, walkthroughPlayback } from '../app/js/views/how-demo.js';
import { castingWalkthrough } from '../app/js/views/how.js';
import { fakeBrowser } from './core/helpers/fake-browser.js';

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
  const { controls, history, ticks, delays } = practice();
  controls.play();
  controls.pause();
  controls.play();
  ticks[0]();
  assert.deepEqual(history.at(-1), ['divide', 0, true]);
  assert.deepEqual(delays, [1000, 1000]);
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
  assert.deepEqual(delays, [1000, 2500]);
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

test('the walkthrough embedded in About waits for Play and stops on navigation', (t) => {
  const browser = fakeBrowser({ hash: '#/about' });
  t.after(browser.restore);
  const about = browser.document.body;
  about.append(...castingWalkthrough('h2'));
  assert.equal(about.querySelector('h2')?.textContent, 'How a cast works');
  const step = () => about.querySelector('.demo-step').textContent;
  browser.tick(3000);
  assert.equal(step(), 'Step 1 of 14');
  about.querySelectorAll('button').find((button) => button.textContent === 'Play').onclick();
  browser.tick(999);
  assert.equal(step(), 'Step 1 of 14');
  browser.tick(1);
  assert.equal(step(), 'Step 2 of 14');
  browser.tick(2499);
  assert.equal(step(), 'Step 2 of 14');
  browser.tick(1);
  assert.equal(step(), 'Step 3 of 14');
  browser.location.hash = '#/how';
  browser.tick(2500);
  assert.equal(step(), 'Step 3 of 14');
});

test('a mixed practice toss pairs each value with its visible coin marking', (t) => {
  const browser = fakeBrowser({ hash: '#/how' });
  t.after(browser.restore);
  const view = howDemo();
  browser.document.body.append(view);
  const button = (label) => view.querySelectorAll('button').find((el) => el.textContent === label);
  button('Three coins').click();
  button('7').click();
  assert.equal(view.querySelector('.coin-legend, .coin-crescent'), null);
  button('Play').onclick();
  browser.tick(2500);
  const coins = view.querySelector('.demo-coins').querySelectorAll('figure');
  assert.deepEqual(coins.map((coin) => ({
    legend: coin.querySelector('.coin-legend')?.textContent ?? '',
    crescent: !!coin.querySelector('path.coin-crescent'),
    label: coin.querySelector('figcaption').textContent,
  })), [
    { legend: '開元通寶', crescent: false, label: 'Face · 3' },
    { legend: '', crescent: true, label: 'Back · 2' },
    { legend: '', crescent: true, label: 'Back · 2' },
  ]);
});
