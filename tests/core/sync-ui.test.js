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
function signedInSection(over = {}, { makeMore = () => [], render = () => {}, ui = {} } = {}) {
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
  const box = makeSyncUi({ syncer, ...ui }).syncSection(render, { more });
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

// The delete confirm cannot be undone: focus starts on Cancel, so a stray Enter deletes nothing.
for (const [opener, first, focused] of [['Sign out', 'Keep it here', 'Keep it here'], ['Delete synced copy', 'Delete synced copy', 'Cancel']]) {
  test(`"${opener}" opens a confirm box with focus on ${focused}; Cancel closes it and returns focus`, () => {
    const t = signedInSection();
    try {
      const open = t.button(opener);
      open.focus();
      open.click();
      const dialog = t.dialog();
      assert.ok(dialog, 'the confirm box is open');
      const buttons = elements(dialog).filter((e) => e.tagName === 'BUTTON');
      assert.equal(buttons[0].textContent, first);
      assert.equal(t.b.document.activeElement, buttons.find((e) => e.textContent === focused), 'focus moves into the box');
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

// ---- F4, F6, F8, F9 ----

test('sign-out names the account the section shows, and its buttons stay disabled while it runs', async () => {
  const calls = [];
  let release;
  const t = signedInSection({ signOut: (o) => { calls.push(o); return new Promise((r) => { release = r; }); } });
  try {
    t.button('Sign out').click();
    const remove = elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Remove it from this browser');
    remove.click();
    assert.deepEqual(calls, [{ clearLocal: true, account: 'u1' }]);
    const buttons = elements(t.dialog()).filter((e) => e.tagName === 'BUTTON');
    assert.ok(buttons.every((b) => b.disabled), 'every confirm button is disabled while the sign-out runs');
    remove.click();
    assert.equal(calls.length, 1, 'a second tap starts nothing');
    release();
    await settle();
  } finally { t.restore(); }
});

test('the delete confirm buttons stay disabled while the delete runs', async () => {
  let runs = 0;
  let release;
  const t = signedInSection({ deleteAccount: () => { runs++; return new Promise((r) => { release = r; }); } });
  try {
    t.button('Delete synced copy').click();
    const del = elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Delete synced copy');
    del.click();
    assert.ok(elements(t.dialog()).filter((e) => e.tagName === 'BUTTON').every((b) => b.disabled));
    del.click();
    assert.equal(runs, 1);
    release();
    await settle();
  } finally { t.restore(); }
});

test('the Remove confirm names a kept journal with its counts; none kept, no line', () => {
  const storage = memStorage();
  const kept = J.empty();
  J.addEntry(kept, { unit: 1, text: 'set aside' }, '2026-11-25T10:00:00.000Z');
  J.recordDraw(kept, { unit: 2 }, '2026-11-25T10:00:01.000Z');
  J.recordDraw(kept, { unit: 3 }, '2026-11-25T10:00:02.000Z');
  J.snapshot(kept, storage);
  const t = signedInSection({}, { ui: { journal: J, storage, drawWords: ['cast', 'casts'] } });
  try {
    t.button('Sign out').click();
    // Export does not include the kept journal: the line must not say that Export keeps it.
    assert.ok(t.dialog().textContent.includes('(1 entry, 2 casts). To keep it, restore it into this journal first, then Export.'), t.dialog().textContent);
  } finally { t.restore(); }
  const u = signedInSection({}, { ui: { journal: J, storage: memStorage() } });
  try {
    u.button('Sign out').click();
    assert.ok(!u.dialog().textContent.includes('restore it'), 'nothing kept: no line');
  } finally { u.restore(); }
});

test('a sign-in state change in another tab re-renders the whole page', () => {
  let renders = 0;
  const t = signedInSection({}, { render: () => { renders++; } });
  try {
    t.w.fire('storage', { key: 'x.sync' }); // the same account: only the section may change
    assert.equal(renders, 0);
    t.setRecord(null); // another tab signed out
    t.w.fire('storage', { key: 'x.sync' });
    assert.equal(renders, 1, 'Export, the note, and the section all depend on the sign-in');
  } finally { t.restore(); }
});

// ---- Y6, Y10, Y11 ----

test('while a sign-out runs, the openers are disabled and open no new confirm', async () => {
  let release;
  const t = signedInSection({ signOut: () => new Promise((r) => { release = r; }) });
  try {
    t.button('Sign out').click();
    elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Remove it from this browser').click();
    const before = t.dialog();
    for (const name of ['Sign out', 'Delete synced copy']) {
      const opener = elements(t.live()).find((e) => e.tagName === 'BUTTON' && e.textContent === name && !elements(before).includes(e));
      assert.ok(opener.disabled, `${name} is disabled while the sign-out runs`);
      opener.click(); // the fake document fires a click even on a disabled button
      assert.equal(t.dialog(), before, `${name} opens no fresh confirm`);
    }
    release();
    await settle();
  } finally { t.restore(); }
});

test('after a sign-out or a delete, the page is not rendered again when the section has left the page', async () => {
  for (const op of ['signOut', 'deleteAccount']) {
    let renders = 0;
    let release;
    const t = signedInSection({ [op]: () => new Promise((r) => { release = r; }) }, { render: () => { renders++; } });
    try {
      if (op === 'signOut') {
        t.button('Sign out').click();
        elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Keep it here').click();
      } else {
        t.button('Delete synced copy').click();
        elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Delete synced copy').click();
      }
      t.box.remove(); // the reader went to another page
      release();
      await settle();
      assert.equal(renders, 0, `${op}: no render of a page that is gone`);
    } finally { t.restore(); }
  }
});

test('the sync card and the Sync section read and write the storage they were given, not localStorage', () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const saved = [globalThis.addEventListener, globalThis.removeEventListener, globalThis.window, globalThis.localStorage];
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.window = { PublicKeyCredential: function PublicKeyCredential() {}, isSecureContext: true }; // passkeys available
  Object.defineProperty(globalThis, 'navigator', { value: { credentials: { create() {}, get() {} } }, configurable: true, writable: true });
  // A global localStorage that says the opposite of the injected one.
  const global = memStorage();
  global.setItem('x.dismissed', '1');
  global.setItem('x.last', 'u0');
  Object.defineProperty(globalThis, 'localStorage', { value: global, configurable: true, writable: true });
  try {
    const syncer = { keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null };
    const storage = memStorage();
    const ui = makeSyncUi({ syncer, storage });
    const card = ui.syncCard();
    assert.ok(card, 'not dismissed in the given storage');
    const button = (root, text) => elements(root).find((e) => e.tagName === 'BUTTON' && e.textContent === text);
    assert.ok(button(card, 'Turn on sync'), 'never synced in the given storage');
    button(card, 'Not now').click();
    assert.equal(storage.getItem('x.dismissed'), '1', '"Not now" is saved in the given storage');
    assert.equal(ui.syncCard(), null);
    storage.setItem('x.last', 'u1');
    assert.ok(button(ui.syncSection(() => {}), 'Sign in with passkey'), 'synced before, in the given storage');
  } finally {
    b.restore();
    [globalThis.addEventListener, globalThis.removeEventListener, globalThis.window] = saved;
    if (saved[3] === undefined) delete globalThis.localStorage; else Object.defineProperty(globalThis, 'localStorage', { value: saved[3], configurable: true, writable: true });
    if (nav) Object.defineProperty(globalThis, 'navigator', nav);
    if (saved[2] === undefined) delete globalThis.window;
  }
});
