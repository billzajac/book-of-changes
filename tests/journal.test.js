import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJournal } from '../app/js/core/journal.js';

const J = makeJournal({ app: 'changes', isUnit: (n) => Number.isInteger(n) && n >= 1 && n <= 64 });
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('save and load round-trip; another app’s file is refused', () => {
  const s = mem();
  const j = J.empty();
  J.addEntry(j, { unit: 3, text: 'sprouting' }, '2026-11-27T10:00:00.000Z');
  J.recordDraw(j, { unit: 14, values: [9, 7, 9, 7, 8, 7], relating: 64, moving: [1, 3], method: 'yarrow' });
  assert.ok(J.save(j, s).ok);
  const back = J.load(s);
  assert.equal(back.entries[0].text, 'sprouting');
  assert.equal(back.draws[0].relating, 64);
  assert.equal(J.validate({ ...j, app: 'tao' }).ok, false);
  assert.equal(J.validate({ ...j, entries: [{ ...j.entries[0], unit: 65 }] }).ok, false);
});

test('merge: newer edit wins, tombstone removes, newer edit revives', () => {
  const a = J.empty();
  const e = J.addEntry(a, { unit: 1, text: 'one' }, '2026-11-27T10:00:00.000Z');
  const b = JSON.parse(JSON.stringify(a));
  J.updateEntry(b, e.id, 'one, edited', '2026-11-27T11:00:00.000Z');
  assert.equal(J.merge(a, b).entries[0].text, 'one, edited');
  const c = JSON.parse(JSON.stringify(a));
  J.remove(c, e.id, '2026-11-27T12:00:00.000Z');
  assert.equal(J.merge(b, c).entries.length, 0);
  const d = JSON.parse(JSON.stringify(b));
  J.updateEntry(d, e.id, 'back again', '2026-11-27T13:00:00.000Z');
  assert.equal(J.merge(c, d).entries[0].text, 'back again');
});

test('merge is order-independent', () => {
  const a = J.empty(); const b = J.empty();
  J.addEntry(a, { unit: 5, text: 'a' }, '2026-11-27T10:00:00.000Z');
  J.addEntry(b, { unit: 6, text: 'b' }, '2026-11-27T10:00:01.000Z');
  assert.deepEqual(J.merge(a, b).entries.map((x) => x.text), J.merge(b, a).entries.map((x) => x.text));
});

test('a removed draw comes back on undo under a new id, and a copy with the tombstone does not remove it again', () => {
  const a = J.empty();
  J.recordDraw(a, { unit: 2, method: 'coins' }, '2026-11-27T09:00:00.000Z');
  const d = J.recordDraw(a, { unit: 14, values: [9, 7, 9, 7, 8, 7], method: 'yarrow' }, '2026-11-27T10:00:00.000Z');
  J.recordDraw(a, { unit: 3, method: 'coins' }, '2026-11-27T11:00:00.000Z');
  const copy = { ...d };
  J.remove(a, d.id, '2026-11-27T12:00:00.000Z');
  const server = JSON.parse(JSON.stringify(a)); // holds the tombstone
  const back = J.putBackDraw(a, copy);
  assert.notEqual(back.id, d.id);
  assert.deepEqual(a.draws.map((x) => x.unit), [2, 14, 3]); // at its old place
  assert.deepEqual(back.values, d.values);
  const m = J.merge(a, server);
  assert.deepEqual(m.draws.map((x) => x.id), a.draws.map((x) => x.id));
  assert.ok(!m.draws.some((x) => x.id === d.id));
});
