// The sync client (core/sync.js) with a fake server and storage, and the kept-journal restore (core/sync-ui.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncer, syncKeys, makeSetJournal } from '../../app/js/core/sync.js';
import { keptJournal } from '../../app/js/core/sync-ui.js';
import { J } from './helpers/journal.js';

const { REC, LAST, PENDING_LOGOUT, WIPED } = syncKeys('test');

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

const T = (s) => `2026-11-25T10:00:${String(s).padStart(2, '0')}.000Z`;
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/** A fake server that merges like the real one; `hold` lets a test hold a response. */
function harness({ signedIn = true } = {}) {
  const storage = memStorage();
  if (signedIn) { // as adopt() leaves a signed-in browser
    storage.setItem(REC, JSON.stringify({ account: 'u1', label: 'L', at: null }));
    storage.setItem(LAST, 'u1');
  }
  let saves = true; // false: storage is full, setJournal saves nothing
  let server = J.empty();
  let rev = 0; // the server copy's revision: up by one at each change, as in the Worker
  const deletes = [];
  let journal = J.empty();
  const sent = [];
  const events = [];
  let hold = null;
  const fetch = async (path, init) => {
    if (path === '/api/journal/sync') {
      const body = JSON.parse(init.body);
      sent.push(body);
      if (hold) await hold;
      const next = J.merge(server, body.journal);
      delete next.lastExportAt;
      if (!J.sameCore(next, server)) rev++;
      server = next;
      return reply(200, { journal: server, rev });
    }
    if (path === '/api/session') return reply(200, { account: signedIn ? { id: 'u1', label: 'L' } : null });
    if (path === '/api/auth/logout') return reply(200, { ok: true });
    if (path === '/api/account') { deletes.push(init.body === undefined ? undefined : JSON.parse(init.body)); return reply(200, { ok: true }); }
    throw new Error(`unexpected ${path}`);
  };
  const snaps = [];
  const s = makeSyncer({
    app: 'test', journal: J,
    fetch: (...a) => h.fetch(...a), storage, now: () => 1000,
    getJournal: () => journal,
    // As app.js does: a merge result goes into memory even when storage is full; a replace that cannot be
    // saved changes nothing.
    setJournal: (j, { replace = false } = {}) => {
      if (!saves && replace) return false;
      journal = j;
      if (!saves) return false;
      J.save(j, storage);
      return true;
    },
    snapshot: (j) => { snaps.push(j); return true; }, onChange: (e) => events.push(e),
  });
  const h = {
    s, storage, sent, events, snaps, fetch, deletes,
    get rev() { return rev; },
    get journal() { return journal; }, set journal(j) { journal = j; },
    get server() { return server; }, set server(j) { server = j; },
    hold(p) { hold = p; },
    setSaves(v) { saves = v; },
  };
  return h;
}

test('sync keys are kept under the app prefix', () => {
  assert.deepEqual(syncKeys('test'), { REC: 'test.sync', LAST: 'test.sync.last', DISMISSED: 'test.sync.dismissed', PENDING_LOGOUT: 'test.sync.logout', WIPED: 'test.sync.wiped' });
  assert.deepEqual(harness().s.keys, syncKeys('test'));
});

test('first sync uploads the local journal and pulls the server copy', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'here' }, T(1));
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'there' }, T(2));
  h.server = other;
  await h.s.syncNow();
  assert.deepEqual(h.journal.entries.map((e) => e.text), ['here', 'there']);
  assert.equal(JSON.parse(h.storage.getItem(REC)).at, 1000);
});

test('keeps an entry saved during the request, and the queued run sends it', async () => {
  const h = harness();
  let release;
  h.hold(new Promise((r) => { release = r; }));
  const first = h.s.syncNow();
  await Promise.resolve();
  J.addEntry(h.journal, { unit: 7, text: 'typed meanwhile' }, T(5));
  const second = h.s.syncNow();
  assert.equal(h.sent.length, 1); // single flight
  release();
  h.hold(null);
  await first; await second;
  assert.ok(h.journal.entries.some((e) => e.text === 'typed meanwhile'));
  assert.equal(h.sent.length, 2);
  assert.ok(h.sent[1].journal.entries.some((e) => e.text === 'typed meanwhile'));
});

test('a sync with no news does not start another', async () => {
  const h = harness();
  await h.s.syncNow();
  await h.s.syncNow();
  assert.equal(h.sent.length, 2);
  assert.deepEqual(h.events.map((e) => e.changed), [false, false]);
});

test('lastExportAt stays on the device and never goes up', async () => {
  const h = harness();
  h.journal.lastExportAt = T(9);
  await h.s.syncNow();
  assert.equal('lastExportAt' in h.sent[0].journal, false);
  assert.equal(h.journal.lastExportAt, T(9));
});

test('401 clears the record and keeps the local journal', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'mine' }, T(1));
  h.fetch = async () => reply(401, { error: 'signed-out' });
  await h.s.syncNow();
  assert.equal(h.storage.getItem(REC), null);
  assert.equal(h.journal.entries.length, 1);
  assert.ok(h.events.some((e) => e.signedOut));
});

test('413 marks the record too-large', async () => {
  const h = harness();
  h.fetch = async () => reply(413, { error: 'too-large' });
  await h.s.syncNow();
  assert.equal(JSON.parse(h.storage.getItem(REC)).error, 'too-large');
});

test('offline: no throw, record unchanged', async () => {
  const h = harness();
  h.fetch = async () => { throw new TypeError('offline'); };
  await h.s.syncNow();
  assert.equal(JSON.parse(h.storage.getItem(REC)).at, null);
});

test('signed out: syncNow sends nothing', async () => {
  const h = harness({ signedIn: false });
  await h.s.syncNow();
  assert.equal(h.sent.length, 0);
});

test('keepalive only for small bodies', async () => {
  const h = harness();
  let init;
  h.fetch = async (p, i) => { init = i; return reply(200, { journal: J.empty(), rev: 1 }); };
  await h.s.syncNow({ keepalive: true });
  assert.equal(init.keepalive, true);
  J.addEntry(h.journal, { unit: 1, text: 'x'.repeat(70000) }, T(1));
  await h.s.syncNow({ keepalive: true });
  assert.equal(init.keepalive, false);
});

test('adopt on a new device merges without asking', async () => {
  const h = harness({ signedIn: false });
  J.addEntry(h.journal, { unit: 1, text: 'local' }, T(1));
  let asked = false;
  assert.equal(await h.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => { asked = true; return 'merge'; } }), true);
  assert.equal(asked, false);
  assert.equal(h.storage.getItem(LAST), 'u1');
  assert.ok(h.sent[0].journal.entries.some((e) => e.text === 'local'));
});

test('adopt a different account: replace snapshots first and uploads nothing local', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'someone-else');
  J.addEntry(h.journal, { unit: 1, text: 'their journal' }, T(1));
  await h.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'replace' });
  assert.equal(h.snaps.length, 1);
  assert.equal(h.snaps[0].entries[0].text, 'their journal');
  assert.equal(h.sent[0].journal.entries.length, 0);
  assert.equal(h.journal.entries.length, 0);
});

test('adopt a different account: merge uploads; cancel signs out and sends nothing', async () => {
  const m = harness({ signedIn: false });
  m.storage.setItem(LAST, 'someone-else');
  J.addEntry(m.journal, { unit: 1, text: 'x' }, T(1));
  await m.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'merge' });
  assert.equal(m.sent[0].journal.entries.length, 1);

  const c = harness({ signedIn: false });
  c.storage.setItem(LAST, 'someone-else');
  J.addEntry(c.journal, { unit: 1, text: 'x' }, T(1));
  const paths = [];
  const inner = c.fetch;
  c.fetch = async (p, i) => { paths.push(p); return inner(p, i); };
  assert.equal(await c.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'cancel' }), false);
  assert.deepEqual(paths, ['/api/auth/logout']);
  assert.equal(c.storage.getItem(REC), null);
  assert.equal(c.storage.getItem(LAST), 'someone-else');
});

test('replace refuses when the snapshot cannot be saved', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'someone-else');
  J.addEntry(h.journal, { unit: 1, text: 'keep me' }, T(1));
  const s = makeSyncer({
    app: 'test', journal: J,
    fetch: async () => reply(200, {}), storage: h.storage, getJournal: () => h.journal, setJournal: (j) => { h.journal = j; },
    snapshot: () => false,
  });
  await assert.rejects(s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'replace' }));
  assert.equal(h.journal.entries[0].text, 'keep me');
  assert.equal(h.storage.getItem(REC), null);
});

test('check: a session that storage forgot is resumed; no session clears the record', async () => {
  const h = harness({ signedIn: true });
  h.storage.removeItem(REC);
  await h.s.check();
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1');
  assert.equal(h.sent.length, 1);

  const g = harness({ signedIn: false });
  g.storage.setItem(REC, JSON.stringify({ account: 'u1' }));
  J.addEntry(g.journal, { unit: 1, text: 'stay' }, T(1));
  await g.s.check();
  assert.equal(g.storage.getItem(REC), null);
  assert.equal(g.journal.entries.length, 1);
});

test('signOut syncs first, can clear local; deleteAccount keeps local', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  await h.s.signOut({ clearLocal: true });
  assert.equal(h.sent.length, 1);
  assert.equal(h.journal.entries.length, 0);
  assert.equal(h.storage.getItem(REC), null);

  const d = harness();
  J.addEntry(d.journal, { unit: 1, text: 'b' }, T(1));
  await d.s.deleteAccount();
  assert.equal(d.journal.entries.length, 1);
  assert.equal(d.storage.getItem(REC), null);
});

test('check: a session for another account does not merge this browser\'s journal', async () => {
  const h = harness({ signedIn: true });
  h.storage.removeItem(REC);
  h.storage.setItem(LAST, 'someone-else');
  J.addEntry(h.journal, { unit: 1, text: 'their words' }, T(1));
  const paths = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { paths.push(p); return inner(p, i); };
  await h.s.check();
  assert.deepEqual(paths, ['/api/session', '/api/auth/logout']);
  assert.equal(h.storage.getItem(REC), null);
  assert.equal(h.sent.length, 0);
});

test('remove-from-browser refuses when the server did not confirm', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'offline words' }, T(1));
  h.fetch = async () => { throw new TypeError('offline'); };
  await assert.rejects(h.s.signOut({ clearLocal: true }));
  assert.equal(h.journal.entries.length, 1);
  assert.ok(h.storage.getItem(REC));
});

test('remove-from-browser wipes snapshot and drafts after a confirmed sync', async () => {
  const h = harness();
  let wiped = false;
  const s = makeSyncer({ app: 'test', journal: J, fetch: (...a) => h.fetch(...a), storage: h.storage, getJournal: () => h.journal, setJournal: (j) => { h.journal = j; }, wipe: () => { wiped = true; } });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  await s.signOut({ clearLocal: true });
  assert.equal(wiped, true);
  assert.equal(h.journal.entries.length, 0);
  assert.equal(h.server.entries.length, 1);
});

test('a sign-out the server never confirmed is finished at the next start, not resumed', async () => {
  const h = harness();
  const real = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/auth/logout') throw new TypeError('offline'); return real(p, i); };
  await h.s.signOut();
  assert.equal(h.storage.getItem(PENDING_LOGOUT), '1');
  const paths = [];
  h.fetch = async (p, i) => { paths.push(p); return real(p, i); };
  await h.s.check();
  assert.deepEqual(paths, ['/api/auth/logout']);
  assert.equal(h.storage.getItem(PENDING_LOGOUT), null);
  assert.equal(h.storage.getItem(REC), null);
});

test('a hide during a running sync still sends the queued run with keepalive', async () => {
  const h = harness();
  const inits = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  h.fetch = async (p, i) => { inits.push(i); if (inits.length === 1) await gate; return reply(200, { journal: J.empty(), rev: 1 }); };
  const a = h.s.syncNow();
  h.s.syncNow({ keepalive: true });
  release();
  await a;
  assert.equal(inits.length, 2);
  assert.equal(inits[1].keepalive, true);
});

test('delete with an ended session says nothing was deleted', async () => {
  const h = harness();
  h.fetch = async () => reply(401, { error: 'signed-out' });
  await assert.rejects(h.s.deleteAccount(), /nothing was deleted/);
  assert.equal(h.storage.getItem(REC), null);
});

test('an answer that arrives after sign-out is dropped', async () => {
  const h = harness();
  let release;
  h.hold(new Promise((r) => { release = r; }));
  const other = J.empty();
  J.addEntry(other, { unit: 4, text: 'server only' }, T(1));
  h.server = other;
  const run = h.s.syncNow();
  await Promise.resolve();
  h.storage.removeItem(REC); // another tab signed out and cleared
  release();
  await run;
  assert.equal(h.journal.entries.length, 0);
});

/** "Use only this account's journal" on a browser that held another account's journal, with a real snapshot. */
async function replacedBrowser() {
  const storage = memStorage();
  storage.setItem(LAST, 'someone-else');
  const state = { journal: J.empty(), persist: () => J.save(state.journal, storage).ok };
  J.addEntry(state.journal, { unit: 1, text: 'their journal' }, T(1));
  J.recordDraw(state.journal, { unit: 2 }, T(2));
  const s = makeSyncer({
    app: 'test', journal: J, storage, now: () => 1000,
    fetch: async (path) => (path === '/api/journal/sync' ? reply(200, { journal: J.empty(), rev: 1 }) : reply(200, { ok: true })),
    getJournal: () => state.journal, setJournal: (j) => { state.journal = j; },
    snapshot: (j) => J.snapshot(j, storage),
  });
  await s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'replace' });
  return { storage, state };
}

test('after a replace, restore merges the kept journal back and removes the copy', async () => {
  const { storage, state } = await replacedBrowser();
  assert.deepEqual([state.journal.entries.length, state.journal.draws.length], [0, 0]);
  const kept = keptJournal({ journal: J, state, storage });
  assert.deepEqual([kept.entries, kept.draws], [1, 1]);
  assert.equal(kept.restore(), true);
  assert.deepEqual(state.journal.entries.map((e) => e.text), ['their journal']);
  assert.equal(state.journal.draws.length, 1);
  assert.equal(J.load(storage).entries[0].text, 'their journal');
  assert.equal(storage.getItem('test.journal.snapshot'), null);
  assert.equal(keptJournal({ journal: J, state, storage }), null);
});

test('restore keeps the copy when the save fails; nothing kept means no restore', async () => {
  const { storage, state } = await replacedBrowser();
  state.persist = () => false;
  assert.equal(keptJournal({ journal: J, state, storage }).restore(), false);
  assert.ok(storage.getItem('test.journal.snapshot'));
  assert.equal(keptJournal({ journal: J, state, storage: memStorage() }), null);
  const broken = memStorage();
  broken.setItem('test.journal.snapshot', '{not json');
  assert.equal(keptJournal({ journal: J, state, storage: broken }), null);
});

// ---- "Delete synced copy": only after a final sync that worked, and only the account the page showed ----

const FAILED_SYNCS = [
  ['429 slow-down', () => reply(429, { error: 'slow-down' })],
  ['409 busy', () => reply(409, { error: 'busy' })],
  ['413 too-large', () => reply(413, { error: 'too-large' })],
  ['offline', () => { throw new TypeError('Failed to fetch'); }],
];
for (const [what, answer] of FAILED_SYNCS) {
  test(`delete stops when its final sync fails (${what}) and sends no DELETE`, async () => {
    const h = harness();
    const paths = [];
    h.fetch = async (p) => { paths.push(p); return p === '/api/journal/sync' ? answer() : reply(200, { ok: true }); };
    await assert.rejects(h.s.deleteAccount({ account: 'u1' }), /^Error: Could not sync first, so nothing was deleted\. Try again online, or Export first\.$/);
    // 413: the journal is too large to upload, so a pull (an empty upload) follows; here it gets 413 too.
    assert.deepEqual(paths, what.startsWith('413') ? ['/api/journal/sync', '/api/journal/sync'] : ['/api/journal/sync']);
    assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1', 'still signed in');
  });
}

test('delete stops when this browser cannot save what the final sync brought down', async () => {
  const h = harness();
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'only on the server' }, T(2));
  h.server = other;
  const paths = [];
  const s = makeSyncer({
    app: 'test', journal: J, storage: h.storage, now: () => 1000,
    fetch: async (p, i) => { paths.push(p); return h.fetch(p, i); },
    getJournal: () => h.journal, setJournal: () => false, // storage full
  });
  // The final sync reached the server; only the local save failed.
  await assert.rejects(s.deleteAccount({ account: 'u1' }), /^Error: This browser could not save the synced copy, so nothing was deleted\./);
  assert.deepEqual(paths, ['/api/journal/sync']);
});

test('a network error on delete says the copy could not be deleted, not "Failed to fetch"', async () => {
  const h = harness();
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/account') throw new TypeError('Failed to fetch'); return inner(p, i); };
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), (e) => /could not delete/.test(e.message) && !/Failed to fetch/.test(e.message));
  assert.ok(h.storage.getItem(REC), 'still signed in');
});

test('delete names the account it deletes, and deletes nothing for an account this browser has left', async () => {
  const h = harness();
  const calls = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { calls.push([p, i.method, i.body === undefined ? undefined : JSON.parse(i.body)]); return inner(p, i); };
  await h.s.deleteAccount({ account: 'u1' });
  assert.deepEqual(calls.find(([p]) => p === '/api/account'), ['/api/account', 'DELETE', { account: 'u1', rev: 0 }], 'with the rev of the last answer');

  const g = harness();
  g.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null })); // another tab signed in to B
  const seen = [];
  g.fetch = async (p) => { seen.push(p); return reply(200, { ok: true }); };
  await assert.rejects(g.s.deleteAccount({ account: 'u1' }), /changed in another tab, so nothing was deleted/);
  assert.deepEqual(seen, [], 'no sync and no DELETE');
  assert.equal(JSON.parse(g.storage.getItem(REC)).account, 'u2');
});

test('a 409 from the server on delete (its session is another account) deletes nothing and keeps the record', async () => {
  const h = harness();
  const inner = h.fetch;
  h.fetch = async (p, i) => (p === '/api/account' ? reply(409, { error: 'account-changed' }) : inner(p, i));
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), /changed in another tab, so nothing was deleted/);
  assert.ok(h.storage.getItem(REC));
});

test('after "Delete synced copy", signing in to another account asks first and uploads nothing before the choice', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'written while synced to A' }, T(1));
  await h.s.deleteAccount({ account: 'u1' });
  assert.deepEqual([h.storage.getItem(REC), h.journal.entries.length], [null, 1], 'signed out; the journal stays here');
  const before = h.sent.length;
  let uploadsBeforeChoice = null;
  await h.s.adopt({ id: 'u2', label: 'B' }, { onSwitch: async () => { uploadsBeforeChoice = h.sent.length - before; return 'cancel'; } });
  assert.equal(uploadsBeforeChoice, 0, 'the reader is asked, before any upload');
  assert.equal(h.sent.length, before, 'Cancel: nothing went up to B');
});

// ---- Each sync belongs to the account it was sent for ----

test('a sync answer for an account this browser has left is dropped; the next sync sends only the new account\'s journal', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'A only' }, T(1));
  let release;
  h.hold(new Promise((r) => { release = r; }));
  const run = h.s.syncNow();
  await Promise.resolve();
  // Meanwhile another tab signs out of A, into B, and keeps B's journal apart ("Use only this account's journal").
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null }));
  h.journal = J.empty();
  h.hold(null);
  release();
  assert.equal(await run, false);
  assert.equal(h.journal.entries.length, 0, 'nothing of A was merged into B');
  assert.deepEqual(JSON.parse(h.storage.getItem(REC)), { account: 'u2', label: 'B', at: null }, 'B is not marked as synced by A\'s answer');
  await h.s.syncNow();
  assert.deepEqual(h.sent.map((b) => b.account), ['u1', 'u2'], 'each request names its account');
  assert.equal(h.sent[1].journal.entries.length, 0, 'nothing of A goes up to B');
});

test('a 401 for an account this browser has left does not sign the new account out', async () => {
  const h = harness();
  let release;
  const gate = new Promise((r) => { release = r; });
  h.fetch = async () => { await gate; return reply(401, { error: 'signed-out' }); };
  const run = h.s.syncNow();
  await Promise.resolve();
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null })); // another tab signed in to B
  release();
  await run;
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u2');
  assert.ok(!h.events.some((e) => e.signedOut), 'no "signed out" news');
});

// ---- "Remove it from this browser" reaches the other tabs, and removes only what the server holds ----

test('"Remove it from this browser" marks the wipe for other tabs, with a new mark each time', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  await h.s.signOut({ clearLocal: true });
  const first = h.storage.getItem(WIPED);
  assert.ok(first, 'marked');
  assert.ok(h.events.some((e) => e.wiped && e.signedOut), 'this tab hears of it too');
  h.storage.setItem(REC, JSON.stringify({ account: 'u1', label: 'L', at: null })); // signed in again
  await h.s.signOut({ clearLocal: true });
  assert.notEqual(h.storage.getItem(WIPED), first, 'a new mark, so other tabs get a storage event again');
  h.storage.setItem(REC, JSON.stringify({ account: 'u1', label: 'L', at: null }));
  const mark = h.storage.getItem(WIPED);
  await h.s.signOut();
  assert.equal(h.storage.getItem(WIPED), mark, 'a plain sign-out keeps the journal and marks nothing');
});

test('onWipedElsewhere runs when another tab marks a wipe, and for nothing else', () => {
  const h = harness();
  const tab = new EventTarget();
  let runs = 0;
  h.s.onWipedElsewhere(() => { runs++; }, tab);
  const storageEvent = (key, newValue) => Object.assign(new Event('storage'), { key, newValue });
  tab.dispatchEvent(storageEvent('test.journal.v1', '{}'));
  tab.dispatchEvent(storageEvent(REC, null));
  assert.equal(runs, 0);
  tab.dispatchEvent(storageEvent(WIPED, '1000.x'));
  assert.equal(runs, 1);
});

test('"Remove it from this browser" removes nothing when another tab saved what the server does not hold', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'synced' }, T(1));
  J.save(h.journal, h.storage);
  let wiped = false;
  const inner = h.fetch;
  const s = makeSyncer({
    app: 'test', journal: J, storage: h.storage, now: () => 1000,
    fetch: async (p, i) => {
      const res = await inner(p, i);
      if (p === '/api/journal/sync') { // the server answered; then another tab saves a new entry
        const there = J.load(h.storage);
        J.addEntry(there, { unit: 2, text: 'saved in another tab' }, T(3));
        J.save(there, h.storage);
      }
      return res;
    },
    getJournal: () => h.journal, setJournal: (j) => { h.journal = j; }, wipe: () => { wiped = true; },
  });
  await assert.rejects(s.signOut({ clearLocal: true }), /another tab/);
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['synced', 'saved in another tab'], 'both entries stay in this browser');
  assert.equal(wiped, false);
  assert.equal(h.storage.getItem(WIPED), null);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1', 'still signed in: the reader can try again');
});

// ---- F1, F2: delete only what this browser's STORAGE holds, tied to the server revision ----

test('delete refuses while storage lacks the server copy, even when memory has it (a save failed on an earlier try)', async () => {
  const h = harness();
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'only on the server' }, T(2));
  h.server = other;
  h.setSaves(false);
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), /^Error: This browser could not save the synced copy, so nothing was deleted\./);
  assert.equal(h.journal.entries.length, 1, 'memory holds the answer');
  assert.equal(J.load(h.storage).entries.length, 0, 'storage does not');
  // The retry: the sync sees "no change" in memory. Storage still lacks the entry, so nothing is deleted.
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), /^Error: This browser could not save the synced copy, so nothing was deleted\./);
  assert.deepEqual(h.deletes, [], 'no DELETE was sent');
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1');
  // Storage works again: the next try saves the answer, then deletes.
  h.setSaves(true);
  await h.s.deleteAccount({ account: 'u1' });
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['only on the server']);
  assert.equal(h.deletes.length, 1);
});

test('delete of a journal over the sync cap pulls the server copy, saves it, then deletes', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'too large to upload' }, T(1));
  J.save(h.journal, h.storage);
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'from another device' }, T(2));
  h.server = other;
  const inner = h.fetch;
  h.fetch = async (p, i) => {
    if (p === '/api/journal/sync' && JSON.parse(i.body).journal.entries.length) return reply(413, { error: 'too-large' });
    return inner(p, i);
  };
  await h.s.deleteAccount({ account: 'u1' });
  assert.deepEqual(h.sent.map((b) => [b.account, b.journal.entries.length]), [['u1', 0]], 'the pull sends an empty journal');
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['too large to upload', 'from another device']);
  assert.deepEqual(h.deletes, [{ account: 'u1', rev: h.rev }]);
  assert.equal(h.storage.getItem(REC), null);

  // The same, when this browser cannot save what the pull brought: nothing is deleted.
  const g = harness();
  J.addEntry(g.journal, { unit: 1, text: 'big' }, T(1));
  J.save(g.journal, g.storage);
  g.server = other;
  const gin = g.fetch;
  g.fetch = async (p, i) => (p === '/api/journal/sync' && JSON.parse(i.body).journal.entries.length ? reply(413, { error: 'too-large' }) : gin(p, i));
  g.setSaves(false);
  await assert.rejects(g.s.deleteAccount({ account: 'u1' }), /could not save the synced copy, so nothing was deleted/);
  assert.deepEqual(g.deletes, []);
});

test('delete sends the rev of the confirmed answer; 409 changed says something new arrived', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  const inner = h.fetch;
  h.fetch = async (p, i) => (p === '/api/account' ? (h.deletes.push(JSON.parse(i.body)), reply(409, { error: 'changed' })) : inner(p, i));
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), /^Error: Something new reached the synced copy, so nothing was deleted\. Try again\.$/);
  assert.deepEqual(h.deletes, [{ account: 'u1', rev: 1 }]);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1', 'still signed in');
});

// ---- F3, F4: one account operation at a time across tabs; each is pinned to the account the page showed ----

/** A stand-in for navigator.locks: one holder at a time, in order. */
function fakeLocks() {
  let tail = Promise.resolve();
  return { request(name, fn) { const run = tail.then(() => fn()); tail = run.catch(() => {}); return run; } };
}

test('a delete in one tab and remove-from-browser in another never both run: one copy stays', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'the only words' }, T(1));
  J.save(h.journal, h.storage);
  const locks = fakeLocks();
  let release;
  const gate = new Promise((r) => { release = r; });
  let serverGone = false;
  const fetch = async (p, i) => {
    if (p === '/api/account') { await gate; serverGone = true; return reply(200, { ok: true }); }
    return h.fetch(p, i);
  };
  let tab2Journal = J.load(h.storage);
  const mk = (getJournal, setJournal) => makeSyncer({ app: 'test', journal: J, fetch, storage: h.storage, now: () => 1000, locks, getJournal, setJournal });
  const tab1 = mk(() => h.journal, (j) => { h.journal = j; J.save(j, h.storage); return true; });
  const tab2 = mk(() => tab2Journal, (j) => { tab2Journal = j; J.save(j, h.storage); return true; });
  const del = tab1.deleteAccount({ account: 'u1' });
  for (let i = 0; i < 20; i++) await Promise.resolve(); // tab 1 is waiting on the DELETE answer
  const out = tab2.signOut({ clearLocal: true, account: 'u1' });
  release();
  await del;
  await assert.rejects(out, /nothing changed/i);
  assert.equal(serverGone, true);
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['the only words'], 'this browser keeps the journal');
});

test('the lock wraps signOut and deleteAccount under the app\'s name; without locks they still run', async () => {
  const names = [];
  const h = harness();
  const locks = { request: (name, fn) => { names.push(name); return fn(); } };
  const s = makeSyncer({ app: 'test', journal: J, fetch: (...a) => h.fetch(...a), storage: h.storage, locks, getJournal: () => h.journal, setJournal: () => true });
  await s.signOut({ account: 'u1' });
  h.storage.setItem(REC, JSON.stringify({ account: 'u1', label: 'L', at: null }));
  await s.deleteAccount({ account: 'u1' });
  assert.deepEqual(names, ['test-sync-account', 'test-sync-account']);
});

test('signOut names the account the page showed; another account signed in meanwhile is left alone', async () => {
  const h = harness();
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null }));
  const paths = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { paths.push(p); return inner(p, i); };
  await assert.rejects(h.s.signOut({ account: 'u1' }), /changed in another tab, so nothing changed/);
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }), /changed in another tab, so nothing changed/);
  assert.deepEqual(paths, [], 'no sync, no logout');
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u2');
  h.storage.removeItem(REC); // another tab signed out
  await assert.rejects(h.s.signOut({ account: 'u1' }), /session ended in another tab, so nothing changed/);
});

test('a late logout answer does not sign out the account another tab signed in to', async () => {
  const h = harness();
  let release;
  const gate = new Promise((r) => { release = r; });
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/auth/logout') await gate; return inner(p, i); };
  const out = h.s.signOut({ account: 'u1' });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null }));
  release();
  await out;
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u2');
  assert.ok(!h.events.some((e) => e.signedOut), 'no "signed out" news for B');
});

test('a late DELETE answer does not sign out the account another tab signed in to', async () => {
  const h = harness();
  let release;
  const gate = new Promise((r) => { release = r; });
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/account') await gate; return inner(p, i); };
  const del = h.s.deleteAccount({ account: 'u1' });
  for (let i = 0; i < 20; i++) await Promise.resolve();
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null }));
  release();
  await del;
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u2');
  assert.ok(!h.events.some((e) => e.signedOut));
});

// ---- F5, F6: "Remove it from this browser" saves the empty journal first, and tells this tab before the logout ----

test('remove-from-browser changes nothing when this browser cannot save the empty journal', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'kept' }, T(1));
  J.save(h.journal, h.storage);
  await h.s.syncNow();
  h.setSaves(false); // the empty journal cannot be saved
  let wiped = false;
  const s = makeSyncer({
    app: 'test', journal: J, fetch: (...a) => h.fetch(...a), storage: h.storage, now: () => 1000,
    getJournal: () => h.journal, setJournal: (j, o) => (o?.replace ? false : (h.journal = j, true)), wipe: () => { wiped = true; },
  });
  await assert.rejects(s.signOut({ clearLocal: true, account: 'u1' }), /^Error: This browser could not remove the journal\. Nothing changed\.$/);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1', 'still signed in');
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['kept']);
  assert.equal(wiped, false);
  assert.equal(h.storage.getItem(WIPED), null);
});

test('remove-from-browser empties storage, marks WIPED, and tells this tab before the logout request', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  const order = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => {
    if (p === '/api/auth/logout') order.push(['logout', h.storage.getItem(REC), h.storage.getItem(WIPED), J.load(h.storage).entries.length, h.events.some((e) => e.wiped)]);
    return inner(p, i);
  };
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  assert.deepEqual(order.map(([, rec, mark, n, told]) => [rec, !!mark, n, told]), [[null, true, 0, true]]);
});

// ---- F5: the pack's setJournal (makeSetJournal) ----

test('setJournal: a merge result stays in memory when storage is full; a replace that cannot be saved changes nothing', () => {
  const storage = memStorage();
  const state = { journal: J.empty() };
  J.addEntry(state.journal, { unit: 1, text: 'mine' }, T(1));
  J.save(state.journal, storage);
  const fails = [];
  const set = makeSetJournal({ journal: J, state, storage, onFail: (e) => fails.push(e) });
  const remote = J.empty();
  J.addEntry(remote, { unit: 2, text: 'from the server' }, T(2));
  assert.equal(set(remote), true);
  assert.deepEqual(state.journal.entries.map((e) => e.text), ['mine', 'from the server'], 'merged with storage');
  assert.deepEqual(J.load(storage).entries.length, 2);

  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  const more = J.empty();
  J.addEntry(more, { unit: 3, text: 'more' }, T(3));
  assert.equal(set(J.merge(state.journal, more)), false);
  assert.equal(state.journal.entries.length, 3, 'a merge result lives in memory (sync checks storage before a delete)');
  const before = state.journal;
  assert.equal(set(J.empty(), { replace: true }), false);
  assert.equal(state.journal, before, 'a failed replace leaves memory alone: "Nothing changed" is true');
  assert.equal(fails.length, 2);
});

// ---- Y1, Y3, Y4, Y5 ----

test('replace changes nothing when this browser cannot set the old journal aside (the empty journal is not saved)', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'someone-else');
  J.addEntry(h.journal, { unit: 1, text: 'their journal' }, T(1));
  h.setSaves(false); // a replace that cannot be saved returns false and changes nothing
  const paths = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { paths.push(p); return inner(p, i); };
  await assert.rejects(h.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => 'replace' }),
    /^Error: This browser could not set the old journal aside, so nothing changed\.$/);
  assert.equal(h.journal.entries[0].text, 'their journal');
  assert.equal(h.storage.getItem(REC), null, 'not signed in');
  assert.equal(h.storage.getItem(LAST), 'someone-else', 'the journal still belongs to the old account');
  assert.deepEqual(h.sent, [], 'nothing was uploaded to the new account');
  assert.deepEqual(paths, ['/api/auth/logout']);
});

test('a sync answer that arrives after a wipe (WIPED changed) is dropped', async () => {
  const h = harness();
  let release;
  h.hold(new Promise((r) => { release = r; }));
  const other = J.empty();
  J.addEntry(other, { unit: 4, text: 'server only' }, T(1));
  h.server = other;
  const run = h.s.syncNow();
  await Promise.resolve();
  // Another tab removed the journal from this browser, and the reader signed in again to the same account
  // before this answer came back: the record is the same, but WIPED is new.
  h.storage.setItem(WIPED, 'w1');
  release();
  assert.equal(await run, false);
  assert.equal(h.journal.entries.length, 0, 'the old answer does not bring the journal back');
});

test('check: a session answer that arrives after a wipe or with a sign-out pending adopts nothing', async () => {
  for (const [what, act] of [['wipe', (st) => st.setItem(WIPED, 'w1')], ['logout', (st) => st.setItem(PENDING_LOGOUT, '1')]]) {
    const h = harness({ signedIn: true });
    h.storage.removeItem(REC); // a session that storage forgot: check() would resume it
    let release;
    const held = new Promise((r) => { release = r; });
    const inner = h.fetch;
    h.fetch = async (p, i) => { if (p === '/api/session') { await held; act(h.storage); } return inner(p, i); };
    const run = h.s.check();
    release();
    await run;
    assert.equal(h.storage.getItem(REC), null, `${what}: not resumed`);
    assert.deepEqual(h.sent, [], `${what}: no sync`);
  }
});

test('remove-from-browser says a journal too large to sync is too large, not "Could not reach the server"', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'big' }, T(1));
  h.fetch = async (p) => (p === '/api/journal/sync' ? reply(413, { error: 'too-large' }) : reply(200, { ok: true }));
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }),
    /^Error: The journal is too large to sync, so it stays in this browser\. Export keeps a full copy\.$/);
  assert.equal(h.journal.entries.length, 1);
  assert.ok(h.storage.getItem(REC));
});
