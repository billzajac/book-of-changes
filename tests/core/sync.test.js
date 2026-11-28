// The sync client (core/sync.js) with a fake server and storage, and the kept-journal restore (core/sync-ui.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncer, syncKeys, makeSetJournal, makeSave, signIn, signUp } from '../../app/js/core/sync.js';
import { keptJournal } from '../../app/js/core/sync-ui.js';
import { J } from './helpers/journal.js';

const { REC, LAST, PENDING_LOGOUT, WIPED, WIPING, DELETING, LOGGING_OUT } = syncKeys('test');

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

const T = (s) => `2026-11-25T10:00:${String(s).padStart(2, '0')}.000Z`;
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

function fakeLocks() {
  let tail = Promise.resolve();
  return { request(name, fn) { const run = tail.then(() => fn()); tail = run.catch(() => {}); return run; } };
}

const settle = () => new Promise((r) => setImmediate(r));

/** A fake server that merges like the real one; `hold` lets a test hold a response. */
function harness({ signedIn = true, sleep = async () => {}, now = () => 1000, locks = fakeLocks(), ...more } = {}) {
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
  let defers = 0;
  const s = makeSyncer({
    app: 'test', journal: J,
    fetch: (...a) => h.fetch(...a), storage, now, sleep, locks,
    getJournal: () => journal,
    reload: () => { journal = J.load(storage); },
    onDefer: () => { defers++; },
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
    ...more,
  });
  const h = {
    s, storage, sent, events, snaps, fetch, deletes,
    get rev() { return rev; },
    get defers() { return defers; },
    get journal() { return journal; }, set journal(j) { journal = j; },
    get server() { return server; }, set server(j) { server = j; },
    hold(p) { hold = p; },
    setSaves(v) { saves = v; },
  };
  return h;
}

test('sync keys are kept under the app prefix', () => {
  assert.deepEqual(syncKeys('test'), {
    REC: 'test.sync', LAST: 'test.sync.last', DISMISSED: 'test.sync.dismissed', PENDING_LOGOUT: 'test.sync.logout', WIPED: 'test.sync.wiped',
    WIPING: 'test.sync.wiping', DELETING: 'test.sync.deleting', LOGGING_OUT: 'test.sync.logging-out',
  });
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
  assert.equal(h.sent.length, 2, 'a sync, then one more under the wiping marker');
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
  const s = makeSyncer({ locks: fakeLocks(), app: 'test', journal: J, fetch: (...a) => h.fetch(...a), storage: h.storage, getJournal: () => h.journal, setJournal: (j) => { h.journal = j; }, wipe: () => { wiped = true; } });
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
  const state = { journal: J.empty() };
  state.change = async (mutate) => { // as makeSave: false or null changed nothing
    const next = mutate(state.journal);
    if (next === false || next === null) return false;
    if (next) state.journal = next;
    return J.save(state.journal, storage).ok;
  };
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
  assert.deepEqual(await kept.restore(), { ok: true });
  assert.deepEqual(state.journal.entries.map((e) => e.text), ['their journal']);
  assert.equal(state.journal.draws.length, 1);
  assert.equal(J.load(storage).entries[0].text, 'their journal');
  assert.equal(storage.getItem('test.journal.snapshot'), null);
  assert.equal(keptJournal({ journal: J, state, storage }), null);
});

test('restore reads the kept copy when its save runs: after a wipe removed it, nothing comes back', async () => {
  const { storage, state } = await replacedBrowser();
  const kept = keptJournal({ journal: J, state, storage });
  const change = state.change;
  state.change = (mutate) => { storage.removeItem('test.journal.snapshot'); return change(mutate); }; // the wipe ran while the save waited
  assert.equal((await kept.restore()).ok, false);
  assert.deepEqual(state.journal.entries, [], 'the removed copy did not come back');
});

test('restore keeps the copy when the save fails; nothing kept means no restore', async () => {
  const { storage, state } = await replacedBrowser();
  state.change = async () => false;
  assert.deepEqual(await keptJournal({ journal: J, state, storage }).restore(), { ok: false });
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
  const s = makeSyncer({ locks: fakeLocks(),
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
  h.storage.setItem(WIPED, '1000.x'); // the storage event comes after the value is stored
  tab.dispatchEvent(storageEvent(WIPED, '1000.x'));
  assert.equal(runs, 1);
});

test('"Remove it from this browser" removes nothing when another tab saved what the server does not hold', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'synced' }, T(1));
  J.save(h.journal, h.storage);
  let wiped = false;
  let saved = false;
  const inner = h.fetch;
  const s = makeSyncer({ locks: fakeLocks(),
    app: 'test', journal: J, storage: h.storage, now: () => 1000, sleep: async () => {},
    fetch: async (p, i) => {
      const res = await inner(p, i);
      if (p === '/api/journal/sync' && !saved) { // the server answered; then another tab saves a new entry
        saved = true;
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

test('the lock wraps signOut and deleteAccount under the app\'s name', async () => {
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
  const s = makeSyncer({ locks: fakeLocks(),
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

// ---- R1: the wiping marker. While a FRESH marker exists, no other writer saves. ----

test('wiping() is true only while a fresh marker exists (under 10 s old)', () => {
  let t = 50000;
  const storage = memStorage();
  const s = makeSyncer({ app: 'test', journal: J, fetch: async () => reply(500, {}), storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true });
  assert.equal(s.wiping(), false);
  storage.setItem(WIPING, `${t}.abc`);
  assert.equal(s.wiping(), true, 'fresh');
  t += 9999;
  assert.equal(s.wiping(), true, 'still fresh');
  t += 2;
  assert.equal(s.wiping(), false, 'stale: a crashed tab does not block forever');
  storage.setItem(WIPING, 'junk');
  assert.equal(s.wiping(), false);
});

test('a sync answer during another tab\'s fresh marker is not merged or saved', async () => {
  const h = harness();
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'on the server' }, T(2));
  h.server = other;
  h.storage.setItem(WIPING, '1000.other');
  assert.equal(await h.s.syncNow(), false);
  assert.deepEqual(h.journal.entries, [], 'nothing merged');
  assert.equal(J.load(h.storage).entries.length, 0, 'nothing saved');
  h.storage.removeItem(WIPING);
  assert.equal(await h.s.syncNow(), true);
  assert.equal(h.journal.entries.length, 1);
});

test('remove-from-browser writes the marker, waits, syncs again, then removes the marker', async () => {
  const seen = [];
  const h = harness({ sleep: async (ms) => { seen.push([ms, h.storage.getItem(WIPING)]); } });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  const paths = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { paths.push([p, !!h.storage.getItem(WIPING)]); return inner(p, i); };
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  const wait = seen.find(([ms]) => ms === 300);
  assert.ok(wait, 'a 300 ms wait');
  assert.match(wait[1], /^1000\.\w+$/, 'the marker is there during the wait');
  assert.deepEqual(paths, [['/api/journal/sync', false], ['/api/journal/sync', true], ['/api/auth/logout', false]],
    'one sync before the marker, one under it; the marker is gone before the logout');
  assert.equal(h.storage.getItem(WIPING), null);
  assert.equal(J.load(h.storage).entries.length, 0, 'wiped');
});

test('a save that another tab made before the marker is caught by the second sync and check; the marker goes', async () => {
  const h = harness({
    sleep: async (ms) => {
      if (ms !== 300) return;
      // Another tab's save passed its check before the marker and lands now.
      const there = J.load(h.storage);
      J.addEntry(there, { unit: 9, text: 'just saved in tab 2' }, T(9));
      J.save(there, h.storage);
    },
  });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }), /Something new was saved in another tab/);
  assert.equal(h.storage.getItem(WIPING), null, 'the marker is removed on failure');
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text).sort(), ['a', 'just saved in tab 2']);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1', 'still signed in');
});

test('the marker is removed when the second sync fails', async () => {
  const h = harness({ sleep: async (ms) => { if (ms === 300) h.fetch = async () => { throw new Error('offline'); }; } });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }), /Could not reach the server/);
  assert.equal(h.storage.getItem(WIPING), null);
  assert.equal(J.load(h.storage).entries.length, 1);
});

// ---- B2: the answer arrived but this browser could not save it ----

test('remove-from-browser says "could not save" (not "could not reach") when the answer came but the save failed', async () => {
  const h = harness();
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'from another device' }, T(2));
  h.server = other;
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  h.setSaves(false);
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }),
    /^Error: This browser could not save the synced copy, so the journal stays in this browser\. Free some storage, or Export first\.$/);
  assert.equal(h.storage.getItem(WIPING), null);
});

// ---- R3: a late logout or DELETE answer must not end a newer session ----

test('deleteAccount holds the deleting marker while the DELETE is out, and removes it after (also on failure)', async () => {
  const h = harness();
  const seen = [];
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/account') seen.push(h.storage.getItem(DELETING)); return inner(p, i); };
  await h.s.deleteAccount({ account: 'u1' });
  assert.deepEqual(seen, ['1000']);
  assert.equal(h.storage.getItem(DELETING), null);
  const g = harness();
  const inner2 = g.fetch;
  g.fetch = async (p, i) => { if (p === '/api/account') throw new Error('offline'); return inner2(p, i); };
  await assert.rejects(g.s.deleteAccount({ account: 'u1' }));
  assert.equal(g.storage.getItem(DELETING), null);
});

test('beforeSignIn finishes a pending logout, and waits while a fresh deleting marker exists', async () => {
  let t = 1000;
  const sleeps = [];
  const storage = memStorage();
  const paths = [];
  const fetch = async (p) => { paths.push(p); return reply(200, { ok: true }); };
  const s = makeSyncer({
    app: 'test', journal: J, fetch, storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true,
    sleep: (ms) => (ms === 30000 ? new Promise(() => {}) : (async () => { sleeps.push(ms); t += ms; if (sleeps.length === 3) storage.removeItem(DELETING); })()),
  });
  storage.setItem(PENDING_LOGOUT, '1');
  storage.setItem(DELETING, String(t));
  await s.beforeSignIn();
  assert.deepEqual(paths, ['/api/auth/logout'], 'the pending logout ran first');
  assert.equal(storage.getItem(PENDING_LOGOUT), null);
  assert.deepEqual(sleeps, [200, 200, 200], 'polled until the delete ended');
  // A deleting marker that never goes: wait at most 30 s.
  sleeps.length = 0;
  storage.setItem(DELETING, String(t));
  const s2 = makeSyncer({ app: 'test', journal: J, fetch, storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true, sleep: (ms) => (ms === 30000 ? new Promise(() => {}) : (async () => { sleeps.push(ms); t += ms; })()) });
  await s2.beforeSignIn();
  assert.equal(sleeps.length, 150, '30 s of 200 ms polls');
  // A stale marker (a crashed tab): no wait.
  sleeps.length = 0;
  storage.setItem(DELETING, String(t - 30001));
  await s2.beforeSignIn();
  assert.equal(sleeps.length, 0);
});

// ---- V2 / S3: a tab with old memory reloads first ----

test('a sync after WIPED changed without a storage event reloads first, then merges into the emptied journal; this tab\'s own wipe counts as handled', async () => {
  const h = harness();
  let runs = 0;
  h.s.onWipedElsewhere(() => { runs++; }, new EventTarget());
  J.addEntry(h.journal, { unit: 1, text: 'removed in another tab' }, T(1)); // old memory: storage holds nothing
  const other = J.empty();
  J.addEntry(other, { unit: 2, text: 'on the server' }, T(2));
  h.server = other;
  h.storage.setItem(WIPED, '3000.y'); // before the request
  assert.equal(await h.s.syncNow(), true);
  assert.deepEqual(h.sent[0].journal.entries, [], 'the old memory did not go up');
  assert.deepEqual(h.journal.entries.map((e) => e.text), ['on the server']);
  assert.equal(runs, 1);
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  await h.s.guardWrite(() => {});
  assert.equal(runs, 1, 'own wipe: handled');
});

test('a marker that cannot be written (storage full) stops the removal before anything changes', async () => {
  const h = harness();
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  const set = h.storage.setItem;
  h.storage.setItem = (k, v) => { if (k === WIPING) throw new Error('QuotaExceededError'); return set(k, v); };
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }),
    /^Error: This browser could not prepare the removal, so nothing changed\.$/);
  assert.equal(J.load(h.storage).entries.length, 1);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1');
});

test('the marker is written again (new time, same id) before the second sync', async () => {
  let t = 1000;
  const marks = [];
  const h = harness({ now: () => t, sleep: async (ms) => { if (ms === 300) t += 300; } });
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/journal/sync') { marks.push(h.storage.getItem(WIPING)); t += 5000; } return inner(p, i); };
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  assert.equal(marks[0], null, 'no marker during the first sync');
  const [ts, id] = marks[1].split('.');
  assert.equal(Number(ts), 1000 + 5000 + 300, 'written again after the wait: fresh for the second sync');
  assert.ok(id);
  assert.equal(J.load(h.storage).entries.length, 0);
});

test('a marker gone stale or taken by another tab at the destructive write stops the removal ("Try again")', async () => {
  for (const what of ['stale', 'taken']) {
    let t = 1000;
    let n = 0;
    const h = harness({ now: () => t });
    const inner = h.fetch;
    h.fetch = async (p, i) => {
      if (p === '/api/journal/sync' && ++n === 2) {
        if (what === 'stale') t += 10001; // a slow second sync
        else h.storage.setItem(WIPING, `${t}.othertab`);
      }
      return inner(p, i);
    };
    J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
    J.save(h.journal, h.storage);
    await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }), /Try again\.$/, what);
    assert.equal(J.load(h.storage).entries.length, 1, `${what}: nothing removed`);
    if (what === 'taken') assert.equal(h.storage.getItem(WIPING), `${t}.othertab`, 'the other tab\'s marker stays');
    else assert.equal(h.storage.getItem(WIPING), null);
  }
});

// ---- V5: cookie ordering ----

test('logout holds the logging-out marker while its request is out, and removes it after (also offline)', async () => {
  for (const offline of [false, true]) {
    const h = harness();
    const seen = [];
    h.fetch = async (p) => { if (p === '/api/auth/logout') { seen.push(h.storage.getItem(LOGGING_OUT)); if (offline) throw new Error('offline'); } return reply(200, { ok: true }); };
    await h.s.signOut({ account: 'u1' });
    assert.match(seen[0], /^1000\.\w+$/);
    assert.equal(h.storage.getItem(LOGGING_OUT), null);
  }
});

test('beforeSignIn waits while another tab\'s logging-out marker is fresh, and sends no second logout', async () => {
  let t = 1000;
  const storage = memStorage();
  const paths = [];
  let polls = 0;
  const fetch = async (p) => { paths.push(p); return reply(200, { ok: true }); };
  const s = makeSyncer({
    app: 'test', journal: J, fetch, storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true,
    sleep: (ms) => (ms === 30000 ? new Promise(() => {}) : (async () => { assert.equal(ms, 200); t += ms; if (++polls === 4) { storage.removeItem(LOGGING_OUT); storage.removeItem(PENDING_LOGOUT); } })()),
  });
  storage.setItem(PENDING_LOGOUT, '1');
  storage.setItem(LOGGING_OUT, `${t}.tab2`);
  await s.beforeSignIn();
  assert.equal(polls, 4, 'waited until the other tab\'s answer came');
  assert.deepEqual(paths, [], 'the other tab\'s logout worked: no duplicate');
  // Its logout failed (pending stays): send it now that no tab is sending one.
  storage.setItem(PENDING_LOGOUT, '1');
  storage.setItem(LOGGING_OUT, `${t}.tab2`);
  polls = 0;
  const s2 = makeSyncer({
    app: 'test', journal: J, fetch, storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true,
    sleep: (ms) => (ms === 30000 ? new Promise(() => {}) : (async () => { t += ms; if (++polls === 2) storage.removeItem(LOGGING_OUT); })()),
  });
  await s2.beforeSignIn();
  assert.deepEqual(paths, ['/api/auth/logout']);
  // A marker that never goes: at most 30 s.
  polls = 0;
  storage.setItem(LOGGING_OUT, `${t}.stuck`);
  const s3 = makeSyncer({ app: 'test', journal: J, fetch, storage, now: () => t, getJournal: () => J.empty(), setJournal: () => true, sleep: (ms) => (ms === 30000 ? new Promise(() => {}) : (async () => { polls++; t += ms; })()) });
  await s3.beforeSignIn();
  assert.equal(polls, 150);
});

test('beforePrompt never waits: it starts this tab\'s pending logout and returns at once', async () => {
  const storage = memStorage();
  let release;
  const paths = [];
  const fetch = async (p) => { paths.push(p); await new Promise((r) => { release = r; }); return reply(200, { ok: true }); };
  const sleeps = [];
  const s = makeSyncer({ app: 'test', journal: J, fetch, storage, getJournal: () => J.empty(), setJournal: () => true, sleep: (ms) => { sleeps.push(ms); return new Promise(() => {}); } });
  storage.setItem(PENDING_LOGOUT, '1');
  assert.equal(s.beforePrompt(), undefined, 'returns at once, not a promise to wait on');
  assert.deepEqual(sleeps, [], 'no wait before the prompt');
  assert.deepEqual(paths, ['/api/auth/logout']);
  s.beforePrompt();
  assert.equal(paths.length, 1, 'no duplicate while ours is out');
  const after = s.beforeSignIn(); // before /verify: wait for our own logout
  let done = false;
  after.then(() => { done = true; });
  await new Promise((r) => setImmediate(r));
  assert.equal(done, false, 'waits for its answer');
  release();
  await after;
  assert.equal(storage.getItem(PENDING_LOGOUT), null);
  assert.equal(paths.length, 1);
  // Another tab's logout is out: beforePrompt sends none.
  storage.setItem(PENDING_LOGOUT, '1');
  storage.setItem(LOGGING_OUT, `${Date.now()}.tab2`);
  s.beforePrompt();
  assert.equal(paths.length, 1);
});

// ---- V8: the syncer knows when it is busy ----

test('busy() is true while a sign-out or a delete runs in this tab; idle() resolves after', async () => {
  const h = harness();
  assert.equal(h.s.busy(), false);
  const p = h.s.signOut({ account: 'u1' });
  assert.equal(h.s.busy(), true);
  let idle = false;
  h.s.idle().then(() => { idle = true; });
  await p;
  await new Promise((r) => setImmediate(r));
  assert.equal(h.s.busy(), false);
  assert.ok(idle);
  const g = harness();
  g.fetch = async () => { throw new Error('offline'); };
  await assert.rejects(g.s.deleteAccount({ account: 'u1' }));
  assert.equal(g.s.busy(), false, 'also after a failure');
});

// ---- V5b: no wait before the passkey prompt; the wait comes right before /verify ----

test('signIn and signUp wait only after the passkey prompt, right before /verify', async () => {
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const order = [];
  const buf = new Uint8Array([1, 2]).buffer;
  const cred = {
    id: 'c', rawId: buf, type: 'public-key',
    response: { clientDataJSON: buf, attestationObject: buf, authenticatorData: buf, signature: buf, userHandle: null },
  };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { credentials: {
    get: async () => { order.push('prompt'); return cred; },
    create: async () => { order.push('prompt'); return cred; },
  } } });
  try {
    const syncer = {
      beforePrompt: () => { order.push('beforePrompt'); },
      beforeSignIn: async () => { order.push('beforeSignIn'); },
      adopt: async () => true,
      api: async (method, path) => {
        order.push(path.split('/').pop());
        const options = { challenge: 'AQI', user: { id: 'AQI' } };
        return { ok: true, json: async () => ({ options, challengeId: 'x', account: { id: 'u1', label: 'L' } }) };
      },
    };
    for (const fn of [signIn, signUp]) {
      order.length = 0;
      assert.equal((await fn(syncer)).ok, true);
      assert.deepEqual(order, ['beforePrompt', 'options', 'prompt', 'beforeSignIn', 'verify'], fn.name);
    }
  } finally {
    if (saved) Object.defineProperty(globalThis, 'navigator', saved); else delete globalThis.navigator;
  }
});

// ---- V6: a refused save undoes only its own change ----

// ---- v3 S1: Web Locks only ----

test('without Web Locks, "Remove it from this browser" and "Delete synced copy" refuse; sync and a plain sign-out still work', async () => {
  const h = harness({ locks: null });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  const NO = /^Error: This browser cannot do this safely\. Export your journal, then clear this site's data in the browser settings\.$/;
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }), NO);
  await assert.rejects(h.s.deleteAccount({ account: 'u1' }), NO);
  assert.deepEqual([h.deletes.length, h.sent.length, J.load(h.storage).entries.length], [0, 0, 1], 'nothing sent, nothing removed');
  assert.equal(h.storage.getItem(WIPING), null);
  assert.equal(await h.s.syncNow(), true);
  await h.s.signOut({ account: 'u1' });
  assert.equal(h.storage.getItem(REC), null);
  assert.equal(J.load(h.storage).entries.length, 1);
});

// ---- v3 S2: the marker defers every other write; it does not refuse ----

test('the marker is one string, written once and read back exactly (a clock that moves at each call still works)', async () => {
  let t = 1000;
  const h = harness({ now: () => t++ });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  assert.equal(J.load(h.storage).entries.length, 0, 'removed');
});

test('a 300 ms wait that took over 10 s (a frozen tab) stops the removal: no second marker, no second sync', async () => {
  let t = 1000;
  const h = harness({ now: () => t, sleep: async (ms) => { if (ms === 300) t += 10001; } });
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  await assert.rejects(h.s.signOut({ clearLocal: true, account: 'u1' }),
    /^Error: The removal took too long, so the journal stays in this browser\. Try again\.$/);
  assert.equal(h.sent.length, 1, 'only the first sync');
  assert.equal(h.storage.getItem(WIPING), null);
  assert.equal(J.load(h.storage).entries.length, 1);
});

test('guardWrite runs a write at once with no marker; under a fresh marker it queues the write, says so once, and runs the queue in order when the marker goes', async () => {
  const sleeps = [];
  const h = harness({ sleep: async (ms) => { sleeps.push(ms); if (sleeps.length === 3) h.storage.removeItem(WIPING); } });
  const order = [];
  assert.equal(await h.s.guardWrite(() => { order.push('now'); return 1; }), 1);
  h.storage.setItem(WIPING, '1000.e4other'); // the time is the text before the first '.': fresh
  const a = h.s.guardWrite(() => { order.push('a'); return 'A'; });
  const b = h.s.guardWrite(() => { order.push('b'); return 'B'; });
  assert.deepEqual(order, ['now'], 'nothing written under the marker');
  assert.equal(h.defers, 1, 'told once');
  assert.deepEqual(await Promise.all([a, b]), ['A', 'B']);
  assert.deepEqual(order, ['now', 'a', 'b']);
  assert.deepEqual(sleeps, [500, 500, 500], 'retried every 500 ms');
  h.storage.setItem(WIPING, '-9000.old'); // stale: a crashed tab
  assert.equal(await h.s.guardWrite(() => 'stale marker: at once'), 'stale marker: at once');
  assert.equal(h.defers, 1);
});

test('guardWrite: WIPED changed since this tab handled it: the journal is reloaded and the wipe news runs, then the write goes on', async () => {
  const h = harness();
  let news = 0;
  h.s.onWipedElsewhere(() => { news++; }, new EventTarget());
  J.addEntry(h.journal, { unit: 1, text: 'removed in another tab' }, T(1)); // old memory
  h.storage.setItem(WIPED, '2000.x'); // its storage event has not arrived yet
  const seen = await h.s.guardWrite(() => h.journal.entries.length);
  assert.equal(seen, 0, 'the write sees the reloaded (emptied) journal');
  assert.equal(news, 1);
  await h.s.guardWrite(() => {});
  assert.equal(news, 1, 'once per wipe');
});

test('a save in another tab during the removal waits, then lands on the emptied journal: nothing typed is lost, nothing removed comes back', async () => {
  let pending = null;
  let tab2save = null;
  const h = harness({
    sleep: async (ms) => {
      if (ms !== 300) return;
      pending = tab2save.change((j) => { J.addEntry(j, { unit: 7, text: 'typed in tab 2' }, T(7)); }); // tab 2 saves under the marker
    },
  });
  J.addEntry(h.journal, { unit: 1, text: 'synced, then removed' }, T(1));
  J.save(h.journal, h.storage);
  const state2 = { journal: J.load(h.storage) };
  let news2 = 0;
  const tab2 = makeSyncer({
    app: 'test', journal: J, fetch: async () => { throw new Error('offline'); }, storage: h.storage, now: () => 1000, locks: fakeLocks(),
    getJournal: () => state2.journal, setJournal: () => true, reload: () => { state2.journal = J.load(h.storage); },
    sleep: () => settle(),
  });
  tab2.onWipedElsewhere(() => { news2++; }, new EventTarget());
  tab2save = makeSave({ journal: J, state: state2, storage: h.storage, gate: (w) => tab2.guardWrite(w) });
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  assert.ok(pending, 'tab 2 saved during the marker');
  assert.equal(await pending, true);
  assert.deepEqual(J.load(h.storage).entries.map((e) => e.text), ['typed in tab 2']);
  assert.deepEqual(state2.journal.entries.map((e) => e.text), ['typed in tab 2']);
  assert.equal(news2, 1, 'tab 2 heard of the wipe before its write ran');
});

test('the removing tab\'s own writes wait too; its own second sync still merges', async () => {
  const order = [];
  let own = null;
  const h = harness({
    sleep: (ms) => {
      if (ms === 300) own = h.s.guardWrite(() => { order.push('own write'); });
      return ms === 500 ? settle() : Promise.resolve();
    },
  });
  const other = J.empty();
  J.addEntry(other, { unit: 3, text: 'from another device' }, T(3));
  h.server = other;
  J.addEntry(h.journal, { unit: 1, text: 'a' }, T(1));
  J.save(h.journal, h.storage);
  const inner = h.fetch;
  h.fetch = async (p, i) => { if (p === '/api/auth/logout') order.push('logout'); return inner(p, i); };
  await h.s.signOut({ clearLocal: true, account: 'u1' });
  await own;
  assert.deepEqual(order, ['logout', 'own write'], 'the own write waited for the whole removal');
});

// ---- v3 S3: stale memory never goes up ----

for (const how of ['WIPED changed', 'the account changed']) {
  test(`a tab with old memory sends storage's journal, not its memory, when ${how}`, async () => {
    const h = harness();
    J.addEntry(h.journal, { unit: 1, text: 'private to u1' }, T(1)); // this tab's memory, loaded for u1
    const there = J.empty();
    J.addEntry(there, { unit: 2, text: 'what storage holds for u2' }, T(2));
    J.save(there, h.storage);
    if (how === 'WIPED changed') h.storage.setItem(WIPED, '5000.z');
    h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'L2', at: null })); // another tab signed in to u2
    await h.s.syncNow();
    assert.equal(h.sent[0].account, 'u2');
    assert.deepEqual(h.sent[0].journal.entries.map((e) => e.text), ['what storage holds for u2']);
  });
}

test('adopt during a removal waits for it, then signs in', async () => {
  let polls = 0;
  const h = harness({ signedIn: false, sleep: async (ms) => { if (ms === 500 && ++polls === 2) h.storage.removeItem(WIPING); } });
  h.storage.setItem(WIPING, '1000.other');
  const p = h.s.adopt({ id: 'u1', label: 'L' });
  assert.equal(h.storage.getItem(REC), null, 'nothing written under the marker');
  assert.equal(await p, true);
  assert.equal(JSON.parse(h.storage.getItem(REC)).account, 'u1');
  assert.equal(h.storage.getItem(LAST), 'u1');
});

test('"Use only this account\'s journal" keeps the journal as it is after the prompt (a save in another tab meanwhile is kept aside too)', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'u0');
  J.addEntry(h.journal, { unit: 1, text: 'old' }, T(1));
  J.save(h.journal, h.storage);
  await h.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => {
    const there = J.load(h.storage);
    J.addEntry(there, { unit: 2, text: 'saved in tab 2 during the prompt' }, T(2));
    J.save(there, h.storage);
    return 'replace';
  } });
  assert.deepEqual(h.snaps[0].entries.map((e) => e.text).sort(), ['old', 'saved in tab 2 during the prompt']);
  assert.deepEqual(h.sent[0].journal.entries, [], 'nothing of u0 goes up to u1');
});

// ---- v3 S6: logout ordering ----

test('check sends no logout while another tab\'s logout is out; the sign-out stays pending', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'u0');
  J.addEntry(h.journal, { unit: 1, text: 'u0 words' }, T(1));
  h.storage.setItem(LOGGING_OUT, '1000.tab2');
  const paths = [];
  h.fetch = async (p) => { paths.push(p); return p === '/api/session' ? reply(200, { account: { id: 'u1', label: 'L' } }) : reply(200, { ok: true }); };
  await h.s.check();
  assert.deepEqual(paths, ['/api/session'], 'no second logout');
  assert.equal(h.storage.getItem(PENDING_LOGOUT), '1');
  assert.equal(h.storage.getItem(REC), null);
});

test('beforeSignIn ends within 30 s, also when this tab\'s own logout request never answers', async () => {
  let fire;
  const storage = memStorage();
  const s = makeSyncer({
    app: 'test', journal: J, fetch: () => new Promise(() => {}), storage, getJournal: () => J.empty(), setJournal: () => true,
    sleep: (ms) => (ms === 30000 ? new Promise((r) => { fire = r; }) : Promise.resolve()),
  });
  storage.setItem(PENDING_LOGOUT, '1');
  s.beforePrompt(); // our logout starts, and stalls
  let done = false;
  const p = s.beforeSignIn().then(() => { done = true; });
  await settle();
  assert.equal(done, false, 'waits for its answer');
  fire(); // 30 s
  await p;
  assert.ok(done);
});

// ---- v3: makeSave goes through the gate ----

test('makeSave: a change runs through the gate; a deferred change applies to the journal as it is when it runs; a failed save keeps it in memory', async () => {
  const storage = memStorage();
  const state = { journal: J.empty() };
  let hold = false;
  const queue = [];
  const gate = (w) => (hold ? new Promise((r) => queue.push(() => r(w()))) : Promise.resolve(w()));
  const said = [];
  const { change } = makeSave({ journal: J, state, storage, gate, onFail: () => said.push('fail'), onSaved: () => said.push('saved') });
  hold = true;
  const p = change((j) => { J.addEntry(j, { unit: 2, text: 'typed during the removal' }, T(2)); });
  assert.equal(state.journal.entries.length, 0, 'not applied yet');
  state.journal = J.empty(); // the wipe news reloaded the journal meanwhile
  hold = false;
  queue.shift()();
  assert.equal(await p, true);
  assert.deepEqual(J.load(storage).entries.map((e) => e.text), ['typed during the removal']);
  const set = storage.setItem;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(await change((j) => { J.addEntry(j, { unit: 4, text: 'storage full' }, T(4)); }), false);
  assert.ok(state.journal.entries.some((e) => e.text === 'storage full'), 'kept in memory, for Export');
  storage.setItem = set;
  assert.equal(await change(), true);
  assert.equal(J.load(storage).entries.length, 2);
  assert.deepEqual(said, ['saved', 'fail', 'saved']);
});

// ---- v4 ----

test('A1: a journal loaded from storage (storage event) records its account; a later switch back reloads before the body', async () => {
  const h = harness(); // loaded for u1
  const forU2 = J.empty();
  J.addEntry(forU2, { unit: 2, text: 'u2 only' }, T(2));
  J.save(forU2, h.storage);
  h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'L2', at: null })); // another tab: u2, replace
  h.s.reloadJournal(); // the journal storage event in this tab
  assert.deepEqual(h.journal.entries.map((e) => e.text), ['u2 only']);
  const forU1 = J.empty();
  J.addEntry(forU1, { unit: 1, text: 'u1 only' }, T(1));
  J.save(forU1, h.storage); // another tab: back to u1, replace (its storage event has not arrived here)
  h.storage.setItem(REC, JSON.stringify({ account: 'u1', label: 'L', at: null }));
  await h.s.syncNow();
  assert.equal(h.sent[0].account, 'u1');
  assert.deepEqual(h.sent[0].journal.entries.map((e) => e.text), ['u1 only'], 'never u2\'s journal as u1');
});

test('A2: adopt asks when storage holds another account\'s journal, also when this tab\'s memory is empty', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'u0');
  const there = J.empty();
  J.addEntry(there, { unit: 1, text: 'saved in tab 2' }, T(1));
  J.save(there, h.storage); // this tab's memory is still empty
  let asked = 0;
  await h.s.adopt({ id: 'u1', label: 'L' }, { onSwitch: async () => { asked++; return 'replace'; } });
  assert.equal(asked, 1);
  assert.deepEqual(h.snaps[0].entries.map((e) => e.text), ['saved in tab 2']);
  assert.deepEqual(h.sent[0].journal.entries, []);
});

test('A2: check signs out (does not adopt) when storage holds another account\'s journal and memory is empty', async () => {
  const h = harness({ signedIn: false });
  h.storage.setItem(LAST, 'u0');
  const there = J.empty();
  J.addEntry(there, { unit: 1, text: 'u0 words' }, T(1));
  J.save(there, h.storage);
  h.fetch = async (p) => (p === '/api/session' ? reply(200, { account: { id: 'u1', label: 'L' } }) : reply(200, { ok: true }));
  await h.s.check();
  assert.equal(h.storage.getItem(REC), null);
});

test('A3: a queued write is not applied when WIPED changed and another account signed in meanwhile; the reader is told', async () => {
  let refused = 0;
  const h = harness({ sleep: async () => {
    h.storage.removeItem(WIPING);
    h.storage.setItem(WIPED, '9000.w'); // the removal ran
    h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null })); // then u2 signed in here
  }, onRefused: () => { refused++; } });
  h.storage.setItem(WIPING, '1000.other');
  let ran = false;
  const r = await h.s.guardWrite(() => { ran = true; return true; });
  assert.equal(ran, false, 'not applied: it would go to u2');
  assert.equal(r, false);
  assert.equal(refused, 1);
});

test('A3: a queued write is applied after a wipe when no other account signed in (signed out, or the same one)', async () => {
  for (const after of [null, 'u1']) {
    const h = harness({ sleep: async () => {
      h.storage.removeItem(WIPING);
      h.storage.setItem(WIPED, '9000.w');
      if (after) h.storage.setItem(REC, JSON.stringify({ account: after, label: 'L', at: null }));
      else h.storage.removeItem(REC);
    } });
    h.storage.setItem(WIPING, '1000.other');
    assert.equal(await h.s.guardWrite(() => 'applied'), 'applied', String(after));
  }
});

test('A4: onPending is true while a write waits in the queue, false when the queue drains', async () => {
  const calls = [];
  let h;
  h = harness({ sleep: async () => { calls.push('sleep'); h.storage.removeItem(WIPING); }, onPending: (on) => calls.push(on) });
  h.storage.setItem(WIPING, '1000.other');
  const a = h.s.guardWrite(() => 'a');
  const b = h.s.guardWrite(() => 'b');
  assert.equal(calls[0], true);
  assert.ok(!calls.includes(false), 'still waiting');
  await Promise.all([a, b]);
  assert.deepEqual(calls, [true, 'sleep', false]);
});

test('A6: makeSave: a change that returns false or null changed nothing: no save, resolves false', async () => {
  const storage = memStorage();
  const state = { journal: J.empty() };
  const said = [];
  const { change } = makeSave({ journal: J, state, storage, gate: (w) => Promise.resolve(w()), onSaved: () => said.push('saved') });
  assert.equal(await change(() => false), false);
  assert.equal(await change(() => null), false);
  assert.deepEqual(said, []);
  assert.equal(storage.getItem(J.KEY), null, 'nothing written');
});

test('A10: restore stops when the kept copy changed since the reader saw it; nothing merged, nothing deleted', async () => {
  const { storage, state } = await replacedBrowser();
  const kept = keptJournal({ journal: J, state, storage });
  const other = J.empty();
  J.addEntry(other, { unit: 9, text: 'kept by a newer replace in tab 2' }, T(9));
  J.snapshot(other, storage);
  const r = await kept.restore();
  assert.equal(r.ok, false);
  assert.equal(r.message, 'The kept journal changed in another tab. Look again.');
  assert.deepEqual(state.journal.entries, []);
  assert.ok(storage.getItem('test.journal.snapshot').includes('kept by a newer replace'), 'the newer copy stays');
});

test('A10: restore deletes the kept copy only while it is still the one it merged', async () => {
  const { storage, state } = await replacedBrowser();
  const kept = keptJournal({ journal: J, state, storage });
  const change = state.change;
  const other = J.empty();
  J.addEntry(other, { unit: 9, text: 'newer copy' }, T(9));
  state.change = async (mutate) => { const ok = await change(mutate); J.snapshot(other, storage); return ok; }; // tab 2: Replace, after the merge
  const r = await kept.restore();
  assert.equal(r.ok, true);
  assert.deepEqual(state.journal.entries.map((e) => e.text), ['their journal']);
  assert.ok(storage.getItem('test.journal.snapshot').includes('newer copy'), 'not deleted');
});

// ---- v5: an editor belongs to the account it opened under (syncer.stamp) ----

/** A page on the harness: makeSave through the gate, with the stamp passed on (as app.js does). */
function page(h) {
  const state = { get journal() { return h.journal; }, set journal(j) { h.journal = j; } };
  const synced = [];
  const { change } = makeSave({ journal: J, state, storage: h.storage, gate: (w, stamp) => h.s.guardWrite(w, stamp), onSaved: () => synced.push(h.s.syncNow()) });
  return { change, synced };
}
const signIn2 = (h) => { h.storage.setItem(REC, JSON.stringify({ account: 'u2', label: 'B', at: null })); h.storage.setItem(LAST, 'u2'); };
const texts = (j) => j.entries.map((e) => e.text);

test('v5: stamp() is the signed-in account and the WIPED value now', () => {
  const h = harness();
  h.storage.setItem(WIPED, '5.w');
  assert.deepEqual(h.s.stamp(), { account: 'u1', gen: '5.w' });
  assert.deepEqual(harness({ signedIn: false }).s.stamp(), { account: null, gen: null });
});

test('v5 (1): an editor stamped u1; another tab replace-adopts u2 (no wipe); Save is refused: nothing written, nothing synced', async () => {
  let refused = 0;
  const h = harness({ onRefused: () => { refused++; } });
  const p = page(h);
  const stamp = h.s.stamp();
  J.save(J.empty(), h.storage); // the other tab: "Use only this account's journal" emptied it, then u2 is recorded
  signIn2(h);
  const ok = await p.change((j) => { J.addEntry(j, { unit: 1, text: 'u1 text' }, T(1)); }, stamp);
  assert.equal(ok, false);
  assert.equal(refused, 1);
  assert.deepEqual(texts(J.load(h.storage)), []);
  assert.deepEqual(texts(h.journal), []);
  assert.deepEqual(p.synced, [], 'no sync after a refused save');
  await h.s.syncNow();
  assert.ok(!JSON.stringify(h.sent).includes('u1 text'), 'u1 text never goes to u2');
});

test('v5 (2): an editor stamped u1; a wipe, then u2 signs in; Save in the kept box is refused', async () => {
  let refused = 0;
  const h = harness({ onRefused: () => { refused++; } });
  const p = page(h);
  const stamp = h.s.stamp();
  J.save(J.empty(), h.storage);
  h.storage.setItem(WIPED, '9000.w');
  signIn2(h);
  assert.equal(await p.change((j) => { J.addEntry(j, { unit: 1, text: 'u1 text' }, T(1)); }, stamp), false);
  assert.equal(refused, 1);
  assert.deepEqual(texts(J.load(h.storage)), []);
});

test('v5 (3): an editor stamped u1; a wipe, nobody signed in; Save makes a new entry', async () => {
  const h = harness();
  const p = page(h);
  const stamp = h.s.stamp();
  J.save(J.empty(), h.storage);
  h.storage.setItem(WIPED, '9000.w');
  h.storage.removeItem(REC);
  assert.equal(await p.change((j) => { J.addEntry(j, { unit: 1, text: 'mine' }, T(1)); }, stamp), true);
  assert.deepEqual(texts(J.load(h.storage)), ['mine']);
});

test('v5 (4): an editor stamped signed out; u2 signs in without a wipe (merge or replace); Save is made (decided: refusing is too strict)', async () => {
  const h = harness({ signedIn: false });
  const p = page(h);
  const stamp = h.s.stamp();
  signIn2(h);
  assert.equal(await p.change((j) => { J.addEntry(j, { unit: 1, text: 'typed signed out' }, T(1)); }, stamp), true);
  assert.deepEqual(texts(J.load(h.storage)), ['typed signed out']);
});

test('v5: a queued write uses the same check: stamped u1, u2 signs in during the wait without a wipe: refused', async () => {
  let refused = 0;
  const h = harness({ sleep: async () => { h.storage.removeItem(WIPING); signIn2(h); }, onRefused: () => { refused++; } });
  h.storage.setItem(WIPING, '1000.other');
  let ran = false;
  assert.equal(await h.s.guardWrite(() => { ran = true; return true; }, h.s.stamp()), false);
  assert.equal(ran, false);
  assert.equal(refused, 1);
});

test('v5: a write without a stamp at once is made as before', async () => {
  const h = harness();
  signIn2(h);
  assert.equal(await h.s.guardWrite(() => 'made'), 'made');
});
