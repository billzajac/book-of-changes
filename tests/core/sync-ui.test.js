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

/** As the real syncer does: busy() is true while a signOut or a deleteAccount runs; idle() resolves after. */
function withOps(syncer) {
  let ops = 0;
  const waiters = [];
  const wrap = (fn) => (...a) => {
    ops++;
    return Promise.resolve(fn(...a)).finally(() => { if (--ops === 0) for (const r of waiters.splice(0)) r(); });
  };
  return {
    ...syncer, signOut: wrap(syncer.signOut), deleteAccount: wrap(syncer.deleteAccount),
    busy: () => ops > 0, idle: () => (ops ? new Promise((r) => waiters.push(r)) : Promise.resolve()),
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
  const syncer = withOps({
    keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' },
    record: () => rec,
    signOut: async () => {}, deleteAccount: async () => {}, syncNow: async () => true,
    ...over,
  });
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
  const state = { journal: J.empty(), change: async () => true };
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

// ---- B3: "Sync now" waits too while a sign-out or a delete runs ----

test('"Sync now" is disabled while a sign-out or a delete runs, and starts no sync', async () => {
  for (const op of ['signOut', 'deleteAccount']) {
    let release;
    let syncs = 0;
    const t = signedInSection({ [op]: () => new Promise((r) => { release = r; }), syncNow: async () => { syncs++; return true; } });
    try {
      if (op === 'signOut') {
        t.button('Sign out').click();
        elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Keep it here').click();
      } else {
        t.button('Delete synced copy').click();
        elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Delete synced copy').click();
      }
      const now = t.button('Sync now');
      assert.ok(now.disabled, `Sync now is disabled during ${op}`);
      now.click(); // the fake document fires a click even on a disabled button
      await settle();
      assert.equal(syncs, 0, 'no sync started');
      release();
      await settle();
    } finally { t.restore(); }
  }
});

// ---- B4: another tab saved the journal: the page re-renders, unless the reader is in the middle of something ----

test('onSyncNews with journalKey re-renders on another tab\'s journal save; never over an open confirm or typed text', () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const w = windowEvents();
  try {
    let renders = 0;
    const root = h('section', {});
    b.document.body.append(root);
    const ui = makeSyncUi({ syncer: { keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null } });
    ui.onSyncNews(root, () => { renders++; }, { onlyWhenChanged: true, journalKey: 'x.journal' });
    w.fire('storage', { key: 'x.other' });
    assert.equal(renders, 0, 'another key: nothing');
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'the journal changed in another tab');
    const box = h('div', { class: 'confirm' });
    root.append(box);
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'an open confirm box stays');
    box.remove();
    const ta = h('textarea', {});
    root.append(ta);
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'typed text stays');
    ta.remove();
    root.remove();
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'off the page: nothing');
  } finally { b.restore(); w.restore(); }
});

test('onSyncNews re-renders while the journal browser\'s search box holds a query (data-jb); a plain input still holds it', () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const w = windowEvents();
  try {
    let renders = 0;
    const root = h('section', {});
    b.document.body.append(root);
    const ui = makeSyncUi({ syncer: { keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null } });
    ui.onSyncNews(root, () => { renders++; }, { onlyWhenChanged: true, journalKey: 'x.journal' });
    const q = h('input', { type: 'search', 'data-jb': '' });
    q.value = 'grief';
    root.append(q);
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'the search box is not writing');
    const plain = h('input', { type: 'text' });
    root.append(plain);
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1, 'another input still holds the page');
    root.remove();
  } finally { b.restore(); w.restore(); }
});

// ---- V8: the busy state lives in the syncer; no re-render during a ceremony; listeners go with the page ----

test('a section built again while a sign-out runs keeps its buttons disabled, and enables them when it ends', async () => {
  let release;
  const t = signedInSection({ signOut: () => new Promise((r) => { release = r; }) });
  try {
    t.button('Sign out').click();
    elements(t.dialog()).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Keep it here').click();
    t.setRecord({ account: 'u2', label: 'Laptop', at: null }); // another tab signed in to another account
    t.w.fire('storage', { key: 'x.sync' }); // so the section is built again during the sign-out
    assert.notEqual(t.live(), t.box, 'built again');
    for (const text of ['Sign out', 'Sync now', 'Delete synced copy']) assert.ok(t.button(text).disabled, `${text} stays disabled`);
    release();
    await settle(); await settle();
    for (const text of ['Sign out', 'Sync now', 'Delete synced copy']) assert.ok(!t.button(text).disabled, `${text} enabled after`);
  } finally { t.restore(); }
});

test('onSyncNews does not re-render during a passkey ceremony, and stops listening when the page leaves', () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const w = windowEvents();
  try {
    let renders = 0;
    const root = h('section', {});
    b.document.body.append(root);
    const ui = makeSyncUi({ syncer: { keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null } });
    ui.onSyncNews(root, () => { renders++; }, { onlyWhenChanged: true, journalKey: 'x.journal' });
    const box = h('div', { 'aria-busy': 'true' }); // a sign-in or sign-up runs in this box
    root.append(box);
    w.fire('storage', { key: 'x.journal' });
    w.fire(SYNC_EVENT, { detail: { changed: true } });
    assert.equal(renders, 0, 'no re-render under a ceremony');
    box.remove();
    w.fire('storage', { key: 'x.journal' });
    assert.equal(renders, 1);
    w.fire('hashchange');
    w.fire('storage', { key: 'x.journal' });
    w.fire(SYNC_EVENT, { detail: { changed: true } });
    assert.equal(renders, 1, 'the page left: its listeners are gone');
  } finally { b.restore(); w.restore(); }
});

test('a sign-in marks its box busy while the ceremony runs', async () => {
  const b = fakeBrowser({ hash: '#/journal' });
  const w = windowEvents();
  const savedWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let answer;
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { PublicKeyCredential: {}, isSecureContext: true } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { credentials: {
    create: async () => null, get: () => new Promise((r) => { answer = r; }),
  } } });
  try {
    const syncer = withOps({
      keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null,
      api: async () => ({ ok: true, json: async () => ({ options: { challenge: 'AQI' }, challengeId: 'c' }) }),
    });
    const storage = { getItem: (k) => (k === 'x.last' ? 'u1' : null), setItem() {}, removeItem() {} }; // synced here before
    const box = makeSyncUi({ syncer, storage }).syncSection(() => {});
    b.document.body.append(box);
    elements(box).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in with passkey').click();
    await settle();
    assert.equal(box.getAttribute('aria-busy'), 'true', 'busy while the passkey sheet is open');
    answer(null); // the reader closed the sheet
    await settle(); await settle();
    assert.equal(box.getAttribute('aria-busy'), null);
  } finally {
    if (savedWin) Object.defineProperty(globalThis, 'window', savedWin); else delete globalThis.window;
    if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav); else delete globalThis.navigator;
    b.restore(); w.restore();
  }
});

// ---- v3 S8 ----

/** A browser with passkeys, in the fake document; navigator.credentials.get answers through t.answer(). */
function passkeyBrowser() {
  const b = fakeBrowser({ hash: '#/journal' });
  const w = windowEvents();
  const savedWin = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const savedNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const t = { b, w, answer: null };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { PublicKeyCredential: {}, isSecureContext: true } });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { credentials: {
    create: async () => null, get: () => new Promise((r) => { t.answer = r; }),
  } } });
  t.restore = () => {
    if (savedWin) Object.defineProperty(globalThis, 'window', savedWin); else delete globalThis.window;
    if (savedNav) Object.defineProperty(globalThis, 'navigator', savedNav); else delete globalThis.navigator;
    b.restore(); w.restore();
  };
  return t;
}
const signedBefore = { getItem: (k) => (k === 'x.last' ? 'u1' : null), setItem() {}, removeItem() {} };
const buf = new Uint8Array([1, 2]).buffer;
const cred = { id: 'c', rawId: buf, type: 'public-key', response: { clientDataJSON: buf, authenticatorData: buf, signature: buf, userHandle: null } };

test('a sign-in shows the error that adopt() threw, not "No passkey was chosen"', async () => {
  const t = passkeyBrowser();
  try {
    const syncer = withOps({
      keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null,
      api: async () => ({ ok: true, json: async () => ({ options: { challenge: 'AQI' }, challengeId: 'c', account: { id: 'u1', label: 'L' } }) }),
      adopt: async () => { throw new Error('Could not keep a copy of this browser’s journal (storage full). Export it first.'); },
    });
    const box = makeSyncUi({ syncer, storage: signedBefore }).syncSection(() => {});
    t.b.document.body.append(box);
    elements(box).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in with passkey').click();
    await settle();
    t.answer(cred);
    for (let i = 0; i < 5; i++) await settle();
    const msg = elements(box).find((e) => e.getAttribute('aria-live') === 'polite');
    assert.equal(msg.textContent, 'Could not keep a copy of this browser’s journal (storage full). Export it first.');
  } finally { t.restore(); }
});

test('"Sync now" is disabled during its own request', async () => {
  let release;
  const t = signedInSection({ syncNow: () => new Promise((r) => { release = r; }) });
  try {
    t.button('Sync now').click();
    assert.ok(t.button('Sync now').disabled, 'disabled while the request runs');
    release(true);
    await settle(); await settle();
    assert.ok(!t.button('Sync now').disabled, 'enabled after');
  } finally { t.restore(); }
});

test('a canceled passkey prompt re-renders the Journal page when another tab saved meanwhile', async () => {
  const t = passkeyBrowser();
  try {
    let renders = 0;
    const syncer = withOps({
      keys: { DISMISSED: 'x.dismissed', LAST: 'x.last', REC: 'x.sync' }, record: () => null,
      api: async () => ({ ok: true, json: async () => ({ options: { challenge: 'AQI' }, challengeId: 'c' }) }),
    });
    const ui = makeSyncUi({ syncer, storage: signedBefore });
    const root = h('section', {});
    const box = ui.syncSection(() => { renders++; });
    root.append(box);
    t.b.document.body.append(root);
    ui.onSyncNews(root, () => { renders++; }, { onlyWhenChanged: true, journalKey: 'x.journal' });
    elements(box).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Sign in with passkey').click();
    await settle();
    t.w.fire('storage', { key: 'x.journal' }); // another tab saved during the prompt
    assert.equal(renders, 0, 'not under the prompt');
    t.answer(null); // the reader closed the sheet
    for (let i = 0; i < 5; i++) await settle();
    assert.equal(renders, 1, 'the skipped change shows now');
  } finally { t.restore(); }
});
