// The Sync section (app/js/core/sync-ui.js): the in-page confirm boxes and the kept journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncUi, keptJournal } from '../../app/js/core/sync-ui.js';
import { fakeBrowser, elements } from './helpers/fake-browser.js';
import { J } from './helpers/journal.js';

/** The Sync section of a signed-in browser, in the fake document, with window events stubbed. */
function signedInSection() {
  const b = fakeBrowser({ hash: '#/journal' });
  const saved = [globalThis.addEventListener, globalThis.removeEventListener];
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  const syncer = {
    keys: { DISMISSED: 'x.dismissed', LAST: 'x.last' },
    record: () => ({ label: 'Phone', at: null }),
    signOut: async () => {}, deleteAccount: async () => {}, syncNow: async () => {},
  };
  const box = makeSyncUi({ syncer }).syncSection(() => {});
  b.document.body.append(box);
  const button = (text) => elements(box).find((e) => e.tagName === 'BUTTON' && e.textContent === text);
  const dialog = () => elements(box).find((e) => e.getAttribute('role') === 'alertdialog');
  return {
    b, box, button, dialog,
    restore() { b.restore(); [globalThis.addEventListener, globalThis.removeEventListener] = saved; },
  };
}

for (const [opener, first] of [['Sign out', 'Keep it here'], ['Delete synced copy', 'Delete synced copy']]) {
  test(`"${opener}" opens a confirm box with focus on its first button; Cancel closes it and returns focus`, () => {
    const t = signedInSection();
    try {
      const open = t.button(opener);
      open.focus();
      open.click();
      const dialog = t.dialog();
      assert.ok(dialog, 'the confirm box is open');
      const buttons = elements(dialog).filter((e) => e.tagName === 'BUTTON');
      assert.equal(buttons[0].textContent, first);
      assert.equal(t.b.document.activeElement, buttons[0], 'focus moves into the box');
      buttons.find((e) => e.textContent === 'Cancel').click();
      assert.equal(t.dialog(), undefined, 'Cancel closes the box');
      assert.equal(t.b.document.activeElement, open, 'focus goes back to the button that opened it');
    } finally { t.restore(); }
  });
}

test('a browser without passkeys still gets the "Sync" heading, then the reason and More', () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const saved = [globalThis.addEventListener, globalThis.removeEventListener];
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  try {
    const syncer = { keys: { DISMISSED: 'x.dismissed', LAST: 'x.last' }, record: () => null };
    const box = makeSyncUi({ syncer }).syncSection(() => {}); // Node has no window: passkeys are not available
    const tags = elements(box).slice(1, 3).map((e) => [e.tagName, e.textContent.slice(0, 22)]);
    assert.deepEqual(tags, [['H2', 'Sync'], ['P', 'Passkeys are not avail']]);
  } finally { b.restore(); [globalThis.addEventListener, globalThis.removeEventListener] = saved; }
});

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('an empty kept journal is nothing to restore', () => {
  const storage = memStorage();
  const state = { journal: J.empty(), persist: () => true };
  J.snapshot(J.empty(), storage);
  assert.ok(storage.getItem(J.SNAPSHOT_KEY), 'the copy is there');
  assert.equal(keptJournal({ journal: J, state, storage }), null);
  const one = J.empty();
  J.recordDraw(one, { unit: 2 }, '2026-11-25T10:00:00.000Z');
  J.snapshot(one, storage);
  assert.deepEqual(Object.entries(keptJournal({ journal: J, state, storage })).filter(([, v]) => typeof v === 'number'), [['entries', 0], ['draws', 1]]);
});
