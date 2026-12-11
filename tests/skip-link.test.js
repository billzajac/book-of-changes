// "Skip to content" moves focus to the page and leaves the route alone: href="#view" alone would change the hash,
// and the router would show the not-found page. (The same fix is in the Meditations app.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeBrowser } from './core/helpers/fake-browser.js';

test('the skip link focuses #view and does not change the hash', async () => {
  const b = fakeBrowser({ hash: '#/h/1' });
  try {
    const { h } = await import('../app/js/core/ui.js');
    const { wireSkipLink } = await import('../app/js/views/skip-link.js');
    const view = h('main', { id: 'view', tabindex: '-1' });
    const skip = h('a', { class: 'skip', href: '#view', text: 'Skip to content' });
    document.body.append(skip, view);
    wireSkipLink(document);
    let prevented = false;
    skip.dispatchEvent({ type: 'click', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(location.hash, '#/h/1');
    assert.equal(document.activeElement, view);
  } finally { b.restore(); }
});

test('app.js wires the skip link before the router starts', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8');
  const wire = src.indexOf('wireSkipLink();'), router = src.indexOf('startRouter(ROUTES)');
  assert.ok(wire > 0 && wire < router);
});
