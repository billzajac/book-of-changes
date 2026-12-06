// The journal as the journal browser's items (app/js/text/journal-items.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toItems, hexUnits, KINDS } from '../app/js/text/journal-items.js';

const t0 = '2026-12-06T10:00:00.000Z';
const text = Array.from({ length: 64 }, (_, i) => ({ name: i === 0 ? '乾' : i === 1 ? '坤' : `h${i + 1}` }));

test('toItems: ids, times, the hexagram, and the kinds an entry has', () => {
  const [a, b] = toItems({ entries: [
    { id: 'a', createdAt: t0, updatedAt: t0, unit: 1, text: 'Creative force.' },
    { id: 'b', createdAt: t0, updatedAt: t0, unit: 2, text: 'Receiving.', q: { id: 'q', claim: 'What do I hold?' }, drawId: 'd1' },
  ] }, text);
  assert.deepEqual([a.id, a.time, a.units, a.tags], ['a', t0, [1], []]);
  assert.deepEqual([b.units, b.tags], [[2], ['question', 'draw']]);
  assert.match(b.text, /What do I hold\?/);
  assert.match(b.text, /2 坤/); // the number as the rows show it
  assert.match(b.text, /December 2026/);
  assert.equal(b.meaningText, 'Receiving.');
  assert.deepEqual(KINDS.map((k) => k.id), ['question', 'draw']);
});

test('toItems: the revision changes with the text at the same time', () => {
  const r = (t) => toItems({ entries: [{ id: 'a', createdAt: t0, updatedAt: t0, unit: 1, text: t }] }, text)[0].rev;
  assert.notEqual(r('one'), r('two'));
  assert.equal(r('one'), r('one'));
});

test('hexUnits: 64 units, the hexagram sign on each, the name in the label', () => {
  const u = hexUnits(text);
  assert.equal(u.length, 64);
  assert.deepEqual(u[0], { id: 1, short: '䷀', label: '1 · 乾' });
  assert.equal(u[63].short, '䷿');
});
