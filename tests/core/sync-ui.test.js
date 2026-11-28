// The Sync section (app/js/core/sync-ui.js): the in-page confirm boxes and the kept journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncUi, keptJournal } from '../../app/js/core/sync-ui.js';
import { SYNC_EVENT } from '../../app/js/core/sync.js';
import { h } from '../../app/js/core/ui.js';
import { fakeBrowser, elements } from './helpers/fake-browser.js';
import { J } from './helpers/journal.js';

/** window listeners, kept so a test can fire SYNC_EVENT and storage events. */
function windowEvents() {
  const saved = [globalThis.addEventListener, globalThis.removeEventListener];
  const on = new Map();
  globalThis.addEventListener = (type, fn) => on.set(type, [...(on.get(type) ?? []), fn]);
  globalThis.removeEventListener = (type, fn) => on.set(type, (on.get(type) ?? []).filter((f) => f !== fn));
  return {
    fire: (type, ev = {}) => { for (const fn of [...(on.get(type) ?? [])]) fn({ type, ...ev }); },
    restore: () => { [globalThis.addEventListener, globalThis.removeEventListener] = saved; },
  };
}

/**
 * The Sync section of a browser signed in to account u1, in the fake document. `over` replaces syncer methods;
 * makeMore() builds the page's own controls. setRecord() changes what record() returns (as another tab would).
 */
function signedInSection(over = {}, { makeMore = () => [] } = {}) {
  const b = fakeBrowser({ hash: '#/journal' });
  const more = makeMore();
  const w = windowEvents();
  let rec = { account: 'u1', label: 'Phone', at: null };
  const syncer = {
    keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' },
    record: () => rec,
    signOut: async () => {}, deleteAccount: async () => {}, syncNow: async () => true,
    ...over,
  };
  const box = makeSyncUi({ syncer }).syncSection(() => {}, { more });
  b.document.body.append(h('div', { id: 'toast', hidden: true }), box); // toast(): the page's message line
  const live = () => elements(b.document.body).find((e) => e.getAttribute('class') === 'sync-box'); // the section on the page now
  const button = (text) => elements(live()).find((e) => e.tagName === 'BUTTON' && e.textContent === text);
  const dialog = () => elements(live()).find((e) => e.getAttribute('role') === 'alertdialog');
  return {
    b, w, box, live, button, dialog, more,
    setRecord: (r) => { rec = r; },
    restore() { b.restore(); w.restore(); },
  };
}
const settle = () => new Promise((r) => setImmediate(r));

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

test('the delete confirm deletes the account the section shows, and closes when another tab changes the account', async () => {
  const deleted = [];
  const t = signedInSection({ deleteAccount: async (o) => { deleted.push(o); } });
  try {
    t.button('Delete synced copy').click();
    assert.ok(t.dialog(), 'the confirm for Phone is open');
    t.setRecord({ account: 'u2', label: 'Tablet', at: null }); // another tab signed in to another account
    t.w.fire('storage', { key: 'x.sync' });
    assert.equal(t.dialog(), undefined, 'the confirm for the old account is gone');
    assert.ok(t.live().textContent.includes('Tablet'), 'the section shows the account signed in now');
    t.button('Delete synced copy').click();
    elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Delete synced copy').click();
    await settle();
    assert.deepEqual(deleted, [{ account: 'u2' }], 'the delete names the account its confirm showed');
  } finally { t.restore(); }
});

test('sync news for the same account leaves an open confirm alone', () => {
  const t = signedInSection();
  try {
    t.button('Sign out').click();
    t.w.fire(SYNC_EVENT, { detail: { status: true } });
    t.w.fire('storage', { key: 'x.sync' }); // e.g. another tab's sync wrote the time
    assert.ok(t.dialog(), 'the reader is still deciding');
  } finally { t.restore(); }
});

test('"Sync now" keeps the page\'s own controls in the section on the page when sync news re-renders it first', async () => {
  const makeMore = () => [h('button', { class: 'btn quiet', type: 'button', text: 'Export' }), h('button', { class: 'btn quiet', type: 'button', text: 'Import' })];
  let t = null;
  // As in the app: the sync's onChange sends SYNC_EVENT before syncNow() resolves.
  t = signedInSection({ syncNow: async () => { t.w.fire(SYNC_EVENT, { detail: { changed: false, status: true } }); return true; } }, { makeMore });
  try {
    t.button('Sync now').click();
    await settle();
    const live = t.live();
    assert.ok(live.isConnected);
    for (const el of t.more) assert.ok(elements(live).includes(el), `${el.textContent} is still in the section`);
  } finally { t.restore(); }
});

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
