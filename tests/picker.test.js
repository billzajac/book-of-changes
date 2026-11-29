// The Browse pickers: the circle's angle → figure inverse, and the touch rules of views/picker.js
// (a tap picks, a second tap opens, a hold then slide follows the finger, a quick move is a scroll).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bitsOf, numberOf } from '../app/js/text/hexagram.js';
import { fuxiAngle, fuxiBitsAt } from '../app/js/text/figure.js';
import { attachPicker, forgetOpened } from '../app/js/views/picker.js';
import { fakeBrowser } from './core/helpers/fake-browser.js';

test('fuxiBitsAt is the inverse of fuxiAngle for all 64, and each slot holds one figure', () => {
  const seen = new Set();
  for (let n = 1; n <= 64; n++) {
    const a = fuxiAngle(bitsOf(n));
    assert.equal(numberOf(fuxiBitsAt(a)), n, `hexagram ${n}`);
    seen.add(Math.floor(a / (360 / 64)));
  }
  assert.equal(seen.size, 64);
  assert.equal(numberOf(fuxiBitsAt(359.9)), 1); // 乾 just left of the top
  assert.equal(numberOf(fuxiBitsAt(0.1)), 44);  // 姤 just right of it
  assert.equal(numberOf(fuxiBitsAt(-0.1)), 1);  // angles wrap
  assert.equal(numberOf(fuxiBitsAt(179.9)), 2);  // 坤 just right of the bottom
  assert.equal(numberOf(fuxiBitsAt(180.1)), 24); // 復 just left of it
});

// A picker over a strip of figures: x / 10 is the number; y > 100 is off the figure.
function setup({ fresh = true } = {}) {
  if (fresh) forgetOpened();
  const b = fakeBrowser({ hash: '#/browse?v=grid' });
  const root = document.createElement('div');
  document.body.append(root);
  const drawn = [];
  const links = new Map();
  attachPicker(root, {
    at: (x, y) => (y > 100 ? null : Math.floor(x / 10) || null),
    show: (n, o = {}) => drawn.push([n, Boolean(o.sliding)]),
    links,
    move: (n, key) => (key === 'ArrowRight' ? n + 1 : null),
  });
  let prevented = 0;
  // One finger (id 1) unless more are given; touchend lifts finger 1.
  const touch = (type, x, y, { more = [], cancelable = true } = {}) => {
    const f = { identifier: 1, clientX: x, clientY: y };
    const touches = type === 'touchend' ? more : [f, ...more];
    root.dispatchEvent({ type, touches, changedTouches: type === 'touchend' ? [{ identifier: 1 }] : [f], cancelable, preventDefault: () => { prevented++; } });
  };
  const tap = (x) => { touch('touchstart', x, 5); b.tick(50); touch('touchend'); };
  return { b, root, drawn, touch, tap, links, last: () => drawn.at(-1), prevented: () => prevented };
}

test('a tap picks a figure and does not open it; a second tap on it opens it', () => {
  const { b, drawn, tap, last } = setup();
  try {
    tap(385);
    assert.deepEqual(last(), [38, false]);
    assert.equal(b.location.hash, '#/browse?v=grid');
    tap(475);
    assert.deepEqual(last(), [47, false]);
    assert.equal(b.location.hash, '#/browse?v=grid');
    tap(479);
    assert.equal(b.location.hash, '#/h/47');
    assert.ok(drawn.length >= 2);
  } finally { b.restore(); }
});

test('a tap on empty space clears the pick', () => {
  const { b, tap, touch, last } = setup();
  try {
    tap(385);
    touch('touchstart', 385, 500); b.tick(50); touch('touchend');
    assert.deepEqual(last(), [null, false]);
  } finally { b.restore(); }
});

test('hold, then slide: the pick follows the finger, the page does not scroll, and it stays on release', () => {
  const { b, root, touch, last, prevented } = setup();
  try {
    touch('touchstart', 105, 5);
    b.tick(350);
    assert.deepEqual(last(), [10, true]);
    assert.ok(root.classList.contains('sliding'));
    const before = prevented();
    touch('touchmove', 205, 5);
    touch('touchmove', 305, 5);
    assert.deepEqual(last(), [30, true]);
    assert.equal(prevented(), before + 2);
    touch('touchend');
    assert.deepEqual(last(), [30, false]);
    assert.equal(b.location.hash, '#/browse?v=grid'); // a release never opens
    assert.ok(!root.classList.contains('sliding'));
  } finally { b.restore(); }
});

test('slide off the figure and let go: the earlier pick comes back', () => {
  const { b, tap, touch, last } = setup();
  try {
    tap(385);
    touch('touchstart', 105, 5); b.tick(350);
    touch('touchmove', 105, 500);
    assert.deepEqual(last(), [null, true]);
    touch('touchend');
    assert.deepEqual(last(), [38, false]);
  } finally { b.restore(); }
});

test('a quick move before the hold is a scroll: no slide, no preventDefault, the pick comes back', () => {
  const { b, tap, touch, last, prevented } = setup();
  try {
    tap(385);
    const before = prevented();
    touch('touchstart', 105, 5);
    touch('touchmove', 105, 40);
    assert.equal(prevented(), before);
    assert.deepEqual(last(), [38, false]);
    b.tick(300); // the hold timer is gone
    assert.deepEqual(last(), [38, false]);
  } finally { b.restore(); }
});

test('a press draws nothing until the hold: a scroll that starts on the figure flashes no pick', () => {
  const { b, drawn, touch } = setup();
  try {
    const count = drawn.length;
    touch('touchstart', 105, 5);
    b.tick(100);
    assert.equal(drawn.length, count);
    touch('touchmove', 105, 60); // a scroll
    assert.ok(drawn.slice(count).every(([n]) => n !== 10));
  } finally { b.restore(); }
});

test('a new picker starts with the figure last opened', () => {
  const { b, tap, last } = setup();
  try {
    tap(215); tap(215); // pick 21, open it
    assert.equal(b.location.hash, '#/h/21');
  } finally { b.restore(); }
  const again = setup({ fresh: false });
  try { assert.deepEqual(again.last(), [21, false]); } finally { again.b.restore(); }
});

test('a second finger cancels the press: no slide, no pick, no open', () => {
  const { b, tap, touch, last } = setup();
  try {
    tap(385);
    touch('touchstart', 385, 5);
    touch('touchmove', 385, 5, { more: [{ identifier: 2, clientX: 300, clientY: 300 }] });
    b.tick(400);
    touch('touchend');
    assert.deepEqual(last(), [38, false]);
    assert.equal(b.location.hash, '#/browse?v=grid');
  } finally { b.restore(); }
});

test('a touchend the browser will not let us cancel does nothing: the browser has the touch', () => {
  const { b, tap, touch, last } = setup();
  try {
    tap(385);
    touch('touchstart', 385, 5); b.tick(50);
    touch('touchend', 0, 0, { cancelable: false });
    assert.equal(b.location.hash, '#/browse?v=grid');
    assert.deepEqual(last(), [38, false]);
  } finally { b.restore(); }
});

test('keyboard: arrows move from the focused link, even after Escape; Alt+Arrow is left to the browser', () => {
  const b = fakeBrowser({ hash: '#/browse?v=grid' });
  try {
    forgetOpened();
    const root = document.createElement('div');
    const links = new Map();
    for (const n of [1, 2, 3]) { const a = document.createElement('a'); a.setAttribute('data-n', String(n)); root.append(a); links.set(n, a); }
    document.body.append(root);
    const drawn = [];
    attachPicker(root, { at: () => null, show: (n) => drawn.push(n), links, move: (n, key) => (key === 'ArrowRight' ? n + 1 : null) });
    const key = (target, k, mods = {}) => { let stopped = false; root.dispatchEvent({ type: 'keydown', key: k, target, ...mods, preventDefault: () => { stopped = true; } }); return stopped; };
    root.dispatchEvent({ type: 'focusin', target: links.get(1) });
    assert.equal(drawn.at(-1), 1);
    key(links.get(1), 'Escape');
    assert.equal(drawn.at(-1), null);
    assert.equal(key(links.get(1), 'ArrowRight'), true);
    assert.equal(document.activeElement, links.get(2));
    assert.equal(key(links.get(2), 'ArrowRight', { altKey: true }), false);
    assert.equal(document.activeElement, links.get(2));
  } finally { b.restore(); }
});
