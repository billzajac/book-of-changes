// The I Ching search documents (scripts/build-search.mjs), read from the hexagram files, text.json, and translators.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hexagramDocs } from '../scripts/build-search.mjs';
import { loadModel, rank } from '../app/js/core/search.js';
import { visibleResults } from '../app/js/core/search-view.js';
import { SUGGEST } from '../app/js/text/search.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const hexagrams = readdirSync(new URL('app/data/hexagrams/', root)).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => read(`app/data/hexagrams/${f}`));
const text = read('app/data/text.json');
const translators = read('app/data/translators.json');
const docs = hexagramDocs({ hexagrams, text, translators });
const find = (type, key) => docs.find((d) => d.type === type && JSON.stringify(d.key) === JSON.stringify(key));

test('one doc per hexagram, line, note, lens, question, reading, and profile', () => {
  const sum = (f) => hexagrams.reduce((s, r) => s + f(r), 0);
  const want = {
    hexagram: hexagrams.length,
    line: sum((r) => text[r.n - 1].lines.length),
    note: sum((r) => Object.keys(r.notes || {}).length),
    lens: sum((r) => Object.keys(r.lenses || {}).length),
    question: sum((r) => (r.questions || []).length),
    reading: sum((r) => (r.translators || []).length),
    translator: Object.keys(translators.translators).length, // the profiles, not `ours`
  };
  const got = {};
  for (const d of docs) got[d.type] = (got[d.type] || 0) + 1;
  assert.deepEqual(got, want);
  // These do not grow with new notes: 64 hexagrams, 6 lines each plus 用九 and 用六, 15 profiles.
  assert.deepEqual([got.hexagram, got.line, got.translator], [64, 386, 15]);
  assert.equal(new Set(docs.map((d) => `${d.type} ${JSON.stringify(d.key)}`)).size, docs.length, 'keys are unique per type');
});

test('every doc has a type, key, title, body, and units of hexagram numbers', () => {
  for (const d of docs) {
    const at = `${d.type} ${JSON.stringify(d.key)}`;
    assert.ok(typeof d.type === 'string' && d.type, at);
    assert.ok(d.key != null, at);
    assert.ok(typeof d.title === 'string' && d.title.trim(), at);
    assert.ok(typeof d.body === 'string' && d.body.trim(), at);
    assert.ok(Array.isArray(d.units) && d.units.every((n) => Number.isInteger(n) && n >= 1 && n <= 64), at);
    if (d.type === 'translator') assert.deepEqual(d.units, [], at);
    else assert.deepEqual(d.units, [Array.isArray(d.key) ? d.key[0] : d.key], at);
  }
});

test('no title, body, or snippet keeps [[markup]]', () => {
  for (const d of docs) {
    for (const f of ['title', 'body', 'snippet']) if (d[f] != null) assert.doesNotMatch(d[f], /\[\[|\]\]|\|/, `${d.type} ${JSON.stringify(d.key)} ${f}`);
  }
});

test('titles and keys name the hexagram, the line, the reflection, and the translator', () => {
  assert.equal(find('hexagram', 1).title, '1 乾 · Sky Moving');
  assert.equal(find('line', [1, 1]).title, '1 乾 · 初九');
  assert.equal(find('line', [1, 5]).title, '1 乾 · 九五');
  assert.equal(find('line', [2, 7]).title, '2 坤 · 用六'); // 用六 is position 7, so #/h/2?l=7 finds it
  assert.equal(find('line', [3, 7]), undefined);
  assert.equal(find('note', [1, 'long']).title, '龍: The Dragon');
  assert.equal(find('lens', [1, 'ground']).title, 'The ground · 1 乾');
  assert.equal(find('question', [1, 'hidden-is-not-less']).title, 'Power that stays hidden until its time is as complete as power in full flight.');
  assert.equal(find('reading', [1, 0]).title, 'Legge on 元亨利貞');
  assert.equal(find('reading', [1, 1]).title, 'Wilhelm on 乾 and 貞'); // "Richard Wilhelm, English by Cary F. Baynes"
  assert.equal(find('reading', [27, 3]).title, 'Ritsema and Karcher on 顛 and 拂');
  assert.equal(find('translator', 'ritsema').title, 'Rudolf Ritsema and Stephen Karcher, 1994');
  assert.equal(find('translator', 'ours'), undefined);
});

test('bodies hold the renderings and the commentary; snippets come from the plan', () => {
  const h1 = find('hexagram', 1);
  for (const part of ['Dragon Hidden, Dragon Flying', 'a power rises from deep water', 'Source. Flowing through.', 'The sky moves, unflagging.']) assert.ok(h1.body.includes(part), part);
  const l1 = find('line', [1, 1]);
  assert.ok(l1.body.startsWith('Dragon under water. / Do not use.'), l1.body.slice(0, 60));
  assert.ok(l1.body.includes('The first firm line lies at the bottom'));
  const q = find('question', [1, 'hidden-is-not-less']);
  assert.equal(q.snippet, 'Do you agree or disagree? Find one case from your own life.');
  assert.ok(q.body.startsWith(`${q.title} Do you agree`));
  const legge = find('translator', 'legge');
  assert.equal(legge.snippet, translators.translators.legge.frame);
  for (const part of ['Sacred Books of the East', 'The commentary tradition', 'Cheng Yi and Zhu Xi', 'Red Sea', 'careful and literal', 'Victorian moral vocabulary']) assert.ok(legge.body.includes(part), part);
});

// The built index (npm run build) and the model, as the page loads them.
const meta = read('app/model/potion-r29k-256-q4.json');
const bin = readFileSync(new URL('app/model/potion-r29k-256-q4.bin', root));
const model = loadModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const ix = read('app/data/search/index.json');
const vb = readFileSync(new URL('app/data/search/vecs.bin', root));
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
const index = { docs: ix.docs, dim: ix.dim, vecs: new Int8Array(vb.buffer, vb.byteOffset, vb.byteLength), texts: ix.text, titles: ix.docs.map((d) => fold(d.title)) };
const shown = (q) => visibleResults(rank(model, q, index, { limit: 40 })).map(([d]) => ix.docs[d]);

test('every suggestion finds at least one result', () => {
  assert.ok(SUGGEST.length >= 6 && SUGGEST.length <= 8, `${SUGGEST.length} suggestions`);
  for (const s of SUGGEST) assert.ok(shown(s).length > 0, s);
});

test('a Chinese name finds its hexagram among many exact matches', () => {
  const well = shown('井');
  assert.ok(well.length > 10, `${well.length} results for 井`);
  assert.ok(well.slice(0, 3).some((d) => d.type === 'hexagram' && d.key === 48), well.slice(0, 3).map((d) => d.title).join(' | '));
  assert.ok(well.every((d) => `${d.title} ${ix.text[ix.docs.indexOf(d)]}`.includes('井')));
  assert.equal(shown('乾')[0].key, 1);
});

test('the dragon lines lead a search for "dragon"', () => {
  const top = shown('dragon').slice(0, 5);
  assert.equal(top.length, 5);
  for (const d of top) assert.ok([1, 2].includes(d.units[0]), d.title);
});
