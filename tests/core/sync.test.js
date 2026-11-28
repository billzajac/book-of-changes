// The sync client (core/sync.js) with a fake server and storage, and the kept-journal restore (core/sync-ui.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSyncer, syncKeys } from '../../app/js/core/sync.js';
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
  let server = J.empty();
  let journal = J.empty();
  const sent = [];
  const events = [];
  let hold = null;
  const fetch = async (path, init) => {
    if (path === '/api/journal/sync') {
      const body = JSON.parse(init.body);
      sent.push(body);
      if (hold) await hold;
      server = J.merge(server, body.journal);
      delete server.lastExportAt;
      return reply(200, { journal: server, rev: sent.length });
    }
    if (path === '/api/session') return reply(200, { account: signedIn ? { id: 'u1', label: 'L' } : null });
    if (path === '/api/auth/logout') return reply(200, { ok: true });
    if (path === '/api/account') return reply(200, { ok: true });
    throw new Error(`unexpected ${path}`);
  };
  const snaps = [];
  const s = makeSyncer({
    app: 'test', journal: J,
    fetch: (...a) => h.fetch(...a), storage, now: () => 1000,
    getJournal: () => journal, setJournal: (j) => { journal = j; },
    snapshot: (j) => { snaps.push(j); return true; }, onChange: (e) => events.push(e),
  });
  const h = {
    s, storage, sent, events, snaps, fetch,
    get journal() { return journal; }, set journal(j) { journal = j; },
    get server() { return server; }, set server(j) { server = j; },
    hold(p) { hold = p; },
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
    assert.deepEqual(paths, ['/api/journal/sync']);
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
  await assert.rejects(s.deleteAccount({ account: 'u1' }), /Could not sync first, so nothing was deleted/);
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
  assert.deepEqual(calls.find(([p]) => p === '/api/account'), ['/api/account', 'DELETE', { account: 'u1' }]);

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
