// The journal browser's pure part (app/js/core/journal-browser.js): folding, terms, dates, filters, counts,
// sort, groups, the meaning cut, and the "new writing outside this view" check. The DOM part is checked in a
// browser at phone width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  fold, terms, matchesTerms, dayStart, monthKey, presetRange, monthsOf, applyFilters, unitCounts, sortItems,
  groupByMonth, groupByUnit, rankMeaning, hiddenNew, emptyState,
} from '../../app/js/core/journal-browser.js';

const item = (id, time, units = [], extra = {}) => ({ id, time, rev: time, units, tags: [], text: '', meaningText: '', src: null, ...extra });
const NOW = new Date(2026, 11, 6, 15, 0); // Dec 6 2026, 15:00 local
const iso = (y, m, d, h = 12) => new Date(y, m, d, h).toISOString();

test('fold: lower case, no accents', () => {
  assert.equal(fold('Éa ÖSTER'), 'ea oster');
  assert.equal(fold('道可道'), '道可道');
  // Final sigma: the whole text and one character at a time fold alike (the highlight folds by character).
  assert.equal(fold('ΟΣ'), [...'ΟΣ'].map(fold).join(''));
  assert.equal(fold('It’s'), "it's");
  assert.equal(fold('λόγος'), [...'λόγος'].map(fold).join(''));
});

test('terms: folded, split on spaces, unique, empty dropped', () => {
  assert.deepEqual(terms('  Grief  grief 11/25 '), ['grief', '11/25']);
  assert.deepEqual(terms('   '), []);
});

test('matchesTerms: every term is a substring (Han characters, dates, word parts)', () => {
  assert.ok(matchesTerms('道可道，非常道', ['可']));
  assert.ok(matchesTerms('Drawn on 11/25/2026', ['11/25']));
  assert.ok(matchesTerms('Grief came back', ['grie', 'back']));
  assert.ok(!matchesTerms('Grief came back', ['grief', 'joy']));
  assert.ok(matchesTerms('anything', []));
});

test('dayStart and monthKey use the local calendar', () => {
  const d = new Date(2026, 11, 6, 15, 30);
  assert.equal(dayStart(d), new Date(2026, 11, 6).getTime());
  const late = new Date(2026, 10, 30, 23, 30); // Nov 30, 23:30 local
  assert.equal(monthKey(late.toISOString()), '2026-11');
});

test('presetRange: past 7 days starts at local midnight six days back; this year at Jan 1', () => {
  assert.deepEqual(presetRange('any', NOW), { from: null, to: null });
  assert.equal(presetRange('7d', NOW).from, new Date(2026, 10, 30).getTime());
  assert.equal(presetRange('30d', NOW).from, new Date(2026, 10, 7).getTime());
  assert.equal(presetRange('year', NOW).from, new Date(2026, 0, 1).getTime());
});

test('monthsOf: months with counts, newest first', () => {
  const list = [item('a', iso(2026, 11, 1)), item('b', iso(2026, 10, 5)), item('c', iso(2026, 11, 3))];
  assert.deepEqual(monthsOf(list), [{ key: '2026-12', count: 2 }, { key: '2026-11', count: 1 }]);
});

const LIST = [
  item('a', iso(2026, 11, 5), [19], { tags: ['margin'], text: 'Undyed silk' }),
  item('b', iso(2026, 11, 1), [19], { text: 'Uncarved wood' }),
  item('c', iso(2026, 10, 20), [42], { tags: ['question'], text: 'One gives birth to two' }),
  item('d', iso(2026, 9, 1), [1, 2, 3], { text: 'Three cards' }),
];

test('applyFilters: OR inside a facet, AND across facets', () => {
  const st = { ...emptyState(), units: new Set([19, 42]) };
  assert.deepEqual(applyFilters(LIST, st, NOW).map((x) => x.id), ['a', 'b', 'c']);
  const st2 = { ...st, tags: new Set(['margin', 'question']) };
  assert.deepEqual(applyFilters(LIST, st2, NOW).map((x) => x.id), ['a', 'c']);
  const st3 = { ...st, range: { kind: 'month', key: '2026-12' } };
  assert.deepEqual(applyFilters(LIST, st3, NOW).map((x) => x.id), ['a', 'b']);
  const st4 = { ...emptyState(), q: 'silk', range: { kind: 'preset', name: '7d' } };
  assert.deepEqual(applyFilters(LIST, st4, NOW).map((x) => x.id), ['a']);
  // An item with several units matches when any of them is picked.
  assert.deepEqual(applyFilters(LIST, { ...emptyState(), units: new Set([2]) }, NOW).map((x) => x.id), ['d']);
});

test('unitCounts: every facet but units; an item counts once per distinct unit', () => {
  const st = { ...emptyState(), units: new Set([42]), range: { kind: 'month', key: '2026-12' } };
  const c = unitCounts(LIST, st, NOW);
  assert.equal(c.get(19), 2); // the unit facet is left out; the month is kept
  assert.equal(c.get(42), undefined);
  const all = unitCounts([...LIST, item('e', iso(2026, 9, 2), [3, 3])], emptyState(), NOW);
  assert.equal(all.get(3), 2);
  assert.equal(all.get(1), 1);
});

test('sortItems: newest, oldest, by unit; ties by id', () => {
  const same = [item('y', iso(2026, 11, 1)), item('x', iso(2026, 11, 1))];
  assert.deepEqual(sortItems(same, 'new').map((x) => x.id), ['x', 'y']);
  assert.deepEqual(sortItems(LIST, 'new').map((x) => x.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(sortItems(LIST, 'old').map((x) => x.id), ['d', 'c', 'b', 'a']);
  const order = new Map([[1, 0], [2, 1], [3, 2], [19, 18], [42, 41]]);
  assert.deepEqual(sortItems(LIST, 'unit', order).map((x) => x.id), ['d', 'a', 'b', 'c']);
});

test('groupByMonth and groupByUnit keep the order they are given', () => {
  const g = groupByMonth(sortItems(LIST, 'new'));
  assert.deepEqual(g.map((x) => [x.key, x.items.length]), [['2026-12', 2], ['2026-11', 1], ['2026-10', 1]]);
  const u = groupByUnit(sortItems(LIST.slice(0, 3), 'unit', new Map([[19, 18], [42, 41]])), (id) => `P${id}`);
  assert.deepEqual(u.map((x) => [x.label, x.items.length]), [['P19', 2], ['P42', 1]]);
});

test('rankMeaning: a relative cut, null vectors skipped, at most max', () => {
  const v = (s) => new Float32Array([s, Math.sqrt(1 - s * s)]);
  const q = new Float32Array([1, 0]);
  const items = [item('a', iso(2026, 1, 1)), item('b', iso(2026, 1, 2)), item('c', iso(2026, 1, 3)), item('d', iso(2026, 1, 4))];
  const vec = new Map([['a', v(0.16)], ['b', v(0.10)], ['c', v(0.05)], ['d', null]]);
  const r = rankMeaning(q, items, (x) => vec.get(x.id));
  assert.deepEqual(r.map((x) => x.item.id), ['a', 'b']);
  assert.ok(Math.abs(r[0].score - 0.16) < 1e-6);
  const many = Array.from({ length: 20 }, (_, i) => item(`m${i}`, iso(2026, 1, 1)));
  assert.equal(rankMeaning(q, many, () => v(0.5)).length, 12);
  // The relative part: with a strong top, weak matches drop.
  const vec2 = new Map([['a', v(0.6)], ['b', v(0.3)]]);
  assert.deepEqual(rankMeaning(q, items.slice(0, 2), (x) => vec2.get(x.id)).map((x) => x.item.id), ['a']);
});

test('hiddenNew: an id not seen before and not shown is reported', () => {
  const prev = new Set(['a', 'b']);
  const items = [...LIST.slice(0, 2), item('n', iso(2026, 11, 6), [7])];
  assert.deepEqual(hiddenNew(prev, items, new Set(['a', 'b'])).map((x) => x.id), ['n']);
  assert.deepEqual(hiddenNew(prev, items, new Set(['a', 'b', 'n'])), []);
  assert.deepEqual(hiddenNew(null, items, new Set()), []); // the first draw has nothing "new"
});

// The meaning cut on short personal writing, with the model this core ships (skips without it).
const modelDir = new URL('../../app/model/', import.meta.url);
test('meaning: idea queries find their entry; nonsense knows no word', async (t) => {
  if (!existsSync(new URL('potion-r29k-256-q4.bin', modelDir))) return t.skip('no model here');
  const { loadModel, embed, knowsAWord } = await import('../../app/js/core/search.js');
  const bin = readFileSync(new URL('potion-r29k-256-q4.bin', modelDir));
  const m = loadModel(JSON.parse(readFileSync(new URL('potion-r29k-256-q4.json', modelDir), 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const texts = [
    'I felt anxious at work today and could not let go of the argument with my boss.',
    'Water does not fight, yet it shapes stone. Maybe I push too hard with my son.',
    'Walked by the river this morning. Quiet trees, cold air. Grateful for small things.',
    'The empty bowl is useful because it is empty. My calendar is never empty.',
    'Grief for my father came back when I read this.',
    'Money worries again; the rent is due and I keep spending.',
    'Being soft with myself when I fail at sitting still.',
    'Our team works better when I step back and let them decide.',
    'Slept badly. Dreams of falling.',
    'A friend called after years of silence. We laughed like before.',
    'I want to change jobs but I am afraid of starting over.',
    'Cooked soup for the neighbors. Simple, and it felt right.',
    'Read the line about the uncarved block twice.',
    'Angry in traffic; noticed my jaw tight for an hour.',
    'Spring rain on the roof. Nothing to do.',
    'My daughter asked why people die. I did not know what to say.',
    'Gave away old books. The shelf looks lighter.',
    'Practiced the breath count; lost it at seven every time.',
    '無為而無不為',
    'Birthday dinner, too much wine, a good night anyway.',
  ];
  const items = texts.map((s, i) => item(`e${i}`, iso(2026, 1, 1 + i), [], { meaningText: s }));
  const vecs = new Map(items.map((x) => [x.id, embed(m, x.meaningText)]));
  const find = (q) => rankMeaning(embed(m, q), items, (x) => vecs.get(x.id)).map((r) => r.item.id);
  // A death-themed entry for "death and loss" (the model links "die", not "grief"); one entry per idea query.
  assert.equal(find('death and loss')[0], 'e15');
  assert.ok(find('nature').slice(0, 2).includes('e2'), `nature: ${find('nature')}`);
  assert.equal(find('stress at my job')[0], 'e0');
  assert.equal(find('friendship')[0], 'e9');
  assert.equal(find('anger')[0], 'e13');
  assert.equal(find('money')[0], 'e5');
  assert.equal(knowsAWord(m, 'qzxv blorf'), false);
  assert.ok(knowsAWord(m, 'grief'));
});
