// The journal parts that sync uses (core/journal.js): syncCore, sameCore, snapshot, wipeLocal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { J } from './helpers/journal.js';

const T = (s) => `2026-11-25T10:00:${String(s).padStart(2, '0')}.000Z`;

/** In-memory storage with the parts of localStorage that wipeLocal walks (key, length). */
function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    m,
  };
}

test('syncCore keeps app and drops lastExportAt', () => {
  const j = J.empty();
  J.addEntry(j, { unit: 1, text: 'a' }, T(1));
  j.lastExportAt = T(9);
  const core = J.syncCore(j);
  assert.deepEqual(Object.keys(core), ['version', 'app', 'entries', 'draws', 'tombstones']);
  assert.equal(core.app, 'test');
  assert.equal(core.entries[0].text, 'a');
});

test('sameCore ignores lastExportAt', () => {
  const a = J.empty();
  J.addEntry(a, { unit: 1, text: 'a' }, T(1));
  const b = J.merge(J.empty(), a);
  a.lastExportAt = T(9);
  assert.equal(J.sameCore(a, b), true);
  J.addEntry(b, { unit: 2, text: 'b' }, T(2));
  assert.equal(J.sameCore(a, b), false);
});

test('an old export with no app, draws, or tombstones still validates and syncs', () => {
  const r = J.validate({ version: 1, entries: [{ id: 'a', unit: 3, text: 'x', createdAt: T(1), updatedAt: T(1) }] });
  assert.ok(r.ok);
  assert.deepEqual([r.journal.draws, r.journal.tombstones], [[], []]);
  assert.equal(J.syncCore(r.journal).app, 'test');
});

test('snapshot writes its key; wipeLocal removes it and every draft, nothing else', () => {
  const s = memStorage();
  const j = J.empty();
  J.addEntry(j, { unit: 3, text: 'kept aside' }, T(1));
  assert.equal(J.snapshot(j, s), true);
  assert.equal(JSON.parse(s.getItem('test.journal.snapshot')).entries[0].text, 'kept aside');
  s.setItem('test.journal.v1', '{}');
  s.setItem('test.draft.3', 'typing');
  s.setItem('test.draft.12', 'more typing');
  s.setItem('other.draft.1', 'another app');
  J.wipeLocal(s);
  assert.deepEqual([...s.m.keys()].sort(), ['other.draft.1', 'test.journal.v1']);
});

test('snapshot says false when storage is full; wipeLocal never throws', () => {
  const full = { setItem: () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } };
  assert.equal(J.snapshot(J.empty(), full), false);
  assert.doesNotThrow(() => J.wipeLocal({ get length() { throw new Error('blocked'); } }));
  assert.doesNotThrow(() => J.wipeLocal()); // no localStorage at all (here: Node)
});

test('a removed draw stays removed after a merge with an older copy', () => {
  const a = J.empty();
  const d = J.recordDraw(a, { unit: 5 }, T(1));
  const older = J.merge(J.empty(), a);
  J.remove(a, d.id, T(5));
  for (const m of [J.merge(a, older), J.merge(older, a)]) {
    assert.equal(m.draws.length, 0);
    assert.ok(m.tombstones.some((x) => x.id === d.id));
  }
});

test('an entry put back after Remove beats its own tombstone, even when this clock is behind', () => {
  const j = J.empty();
  // The last edit came from a device whose clock is ahead of this one.
  const e = J.addEntry(j, { unit: 1, text: 'kept' }, '2030-01-01T00:00:00.000Z');
  const copy = { ...e };
  J.remove(j, e.id, T(1));               // stamped just after that edit: 2030-01-01T00:00:00.001Z
  const stored = J.merge(J.empty(), j);  // storage and the server still hold the tombstone
  J.putBack(j, copy, T(2));              // Undo, with this clock still behind
  assert.equal(j.tombstones.length, 0);
  for (const m of [J.merge(j, stored), J.merge(stored, j)]) assert.deepEqual(m.entries.map((x) => x.text), ['kept']);
});

test('putBack leaves an entry that a newer edit already brought back', () => {
  const j = J.empty();
  const e = J.addEntry(j, { unit: 1, text: 'old' }, T(1));
  const copy = { ...e };
  J.remove(j, e.id, T(2));
  const other = J.merge(J.empty(), { ...J.empty(), entries: [{ ...copy, text: 'newer', updatedAt: T(3) }] });
  const here = J.merge(j, other);        // a sync brings the newer edit, which beats the tombstone
  assert.equal(J.putBack(here, copy, T(4)), null);
  assert.deepEqual(here.entries.map((x) => x.text), ['newer']);
});
