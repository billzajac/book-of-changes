// core/ui.js: scrollSoon(), the deep-link scroll a view starts after its last await.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrollSoon } from '../../app/js/core/ui.js';
import { fakeBrowser } from './helpers/fake-browser.js';

function windowEvents() {
  const saved = [globalThis.addEventListener, globalThis.removeEventListener];
  const on = new Map();
  globalThis.addEventListener = (type, fn) => on.set(type, [...(on.get(type) ?? []), fn]);
  globalThis.removeEventListener = (type, fn) => on.set(type, (on.get(type) ?? []).filter((f) => f !== fn));
  return {
    fire: (type) => { for (const fn of [...(on.get(type) ?? [])]) fn({ type }); },
    count: () => [...on.values()].reduce((n, l) => n + l.length, 0),
    restore: () => { [globalThis.addEventListener, globalThis.removeEventListener] = saved; },
  };
}

test('scrollSoon scrolls after the router; reader input first (touch, wheel, key) cancels it for good', () => {
  for (const input of [null, 'touchstart', 'wheel', 'keydown']) {
    const b = fakeBrowser();
    const w = windowEvents();
    try {
      let scrolls = 0;
      const el = { scrollIntoView: () => { scrolls++; } };
      scrollSoon(() => el);
      if (input) w.fire(input); // before the timer runs
      b.tick(10000);
      assert.equal(scrolls, input ? 0 : 1, input ?? 'no input');
      assert.equal(w.count(), 0, 'no listener is left');
    } finally { b.restore(); w.restore(); }
  }
});

test('offerReload: Reload reloads at once with no typed text; with text in a box it asks first', async () => {
  const { offerReload } = await import('../../app/js/core/ui.js');
  const b = fakeBrowser();
  try {
    let reloads = 0;
    offerReload(() => { reloads++; });
    const bar = b.document.getElementById('update');
    assert.match(bar.textContent, /A new version is ready\. Reload when you are done\./);
    bar.querySelector('button').click();
    assert.equal(reloads, 1);
    const ta = b.document.createElement('textarea');
    ta.value = 'typed';
    b.document.body.append(ta);
    offerReload(() => { reloads++; });
    bar.querySelector('button').click();
    assert.equal(reloads, 1, 'asked, not reloaded');
    assert.match(bar.textContent, /Reload anyway\?/);
    bar.querySelectorAll('button')[1].click(); // Not now
    assert.match(bar.textContent, /Reload when you are done/);
    bar.querySelector('button').click();
    bar.querySelector('button').click(); // Reload anyway
    assert.equal(reloads, 2);
  } finally { b.restore(); }
});
