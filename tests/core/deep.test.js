// Chapter search (app/js/core/deep.js): tokenizer parity, routing, chapter ranking, the Library merge, the
// off-topic filter, and the checks on the files it loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { tokenize, keywords, knowsAWord, loadModel, loadIndex, bytesHash } from '../../app/js/core/search.js';
import {
  DEEP_DIM, bgeIds, routeDeep, chapterRank, mergeChapters, gateDirection, gateCutoff, gateAccepts, bestScore,
  loadDeep, loadChunks, fnv, textHash, unitOfKey, deepUnit, toInt8, normalize, MAX_IDS, chapterHubs, validHub, HUB_DOCS,
  HUB_CENTRED,
} from '../../app/js/core/deep.js';

const root = new URL('../../', import.meta.url);
const vocabPath = new URL('app/model/bge/vocab.json', root);

test('bgeIds equals Hugging Face tokenizers on the fixture (needs npm run build for the vocab)', (t) => {
  if (!existsSync(vocabPath)) return t.skip('app/model/bge/vocab.json is missing: run scripts/core/vendor-bge.mjs');
  const vocab = new Map(JSON.parse(readFileSync(vocabPath, 'utf8')).map((w, i) => [w, i]));
  const { cases } = JSON.parse(readFileSync(new URL('tests/core/fixtures/bge-ids.json', root), 'utf8'));
  assert.ok(cases.length >= 30);
  assert.ok(cases.some(([, ids]) => ids.length === MAX_IDS), 'a truncated case');
  assert.ok(cases.some(([text]) => /\p{Script=Han}/u.test(text)), 'a case with Han');
  for (const [text, ids] of cases) assert.deepEqual(bgeIds(text, vocab, tokenize), ids, text.slice(0, 60));
});

test('unitOfKey and deepUnit: the chapter of a doc, only for English text', () => {
  assert.equal(unitOfKey(35), 35);
  assert.equal(unitOfKey([36, 'n4']), 36);
  assert.equal(unitOfKey('bada-fish'), 0);
  assert.equal(unitOfKey(0), 0);
  assert.equal(deepUnit({ key: 35 }, 'advancing'), 35);
  assert.equal(deepUnit({ key: 35 }, '晉。康侯用錫馬'), 0);
  assert.equal(deepUnit({ key: 'story' }, 'a story'), 0);
});

// A small static model and index for the router.
const bin = readFileSync(new URL('app/model/potion-r29k-256-q4.bin', root));
const model = loadModel(JSON.parse(readFileSync(new URL('app/model/potion-r29k-256-q4.json', root), 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const texts = ['the lord is received three times in one day', 'the brightness is wounded', 'the cultivated one'];
const vecs = new Int8Array(texts.length * model.dim);
const index = loadIndex({ dim: model.dim, count: 3, text: texts, vecsHash: bytesHash(vecs.buffer),
  docs: [{ type: 'line', key: 35, title: 'Advancing', names: ['Advancing'] }, { type: 'line', key: 36, title: 'Brightness Wounded' }, { type: 'note', key: 1, title: 'x' }] }, vecs.buffer);
const s = { keywords, knowsAWord };

test('routeDeep: concept questions go to chapter search; quotes, names, single words, and Chinese do not', () => {
  assert.equal(routeDeep('how can I get my talent noticed?', index, s, model), true);
  assert.equal(routeDeep('hiding my talent in a bad situation', index, s, model), true);
  assert.equal(routeDeep('The brightness is wounded.', index, s, model), false, 'a quote of a text');
  assert.equal(routeDeep('advancing', index, s, model), false, 'one keyword');
  assert.equal(routeDeep('Advancing', index, s, model), false, 'a name');
  assert.equal(routeDeep('明夷 晉', index, s, model), false, 'Chinese only');
  assert.equal(routeDeep('zzqxv qwzzk', index, s, model), false, 'no word the model knows');
  // A quote typed on a phone: curly quotes, quote marks around it, a double space, accents, a capital.
  assert.equal(routeDeep('“The brightness  is woundéd”', index, s, model), false, 'a quote with quote marks and a double space');
  assert.equal(routeDeep('The lord is received three times in one day!', index, s, model), false);
  assert.equal(routeDeep('how can I get my talent noticed?', index, s, null), false, 'no static model yet');
});

test('routeDeep: a text with curly quotes and accents holds the plain quote a reader types', () => {
  const texts = ['subhūti said, i don’t hold on to the raft.', 'x'];
  const vecs = new Int8Array(texts.length * model.dim);
  const curly = loadIndex({ dim: model.dim, count: 2, text: texts, vecsHash: bytesHash(vecs.buffer),
    docs: [{ type: 'line', key: 1, title: 'One' }, { type: 'note', key: 2, title: 'Two' }] }, vecs.buffer);
  assert.equal(routeDeep("Subhuti said, I don't hold on to the raft", curly, s, model), false, 'a straight apostrophe, no accent');
  assert.equal(routeDeep('“Subhūti said, I don’t hold”', curly, s, model), false, 'as the text has it, in quote marks');
  assert.equal(routeDeep('how do I let go of the teaching?', curly, s, model), true, 'a question still goes to chapters');
});

/** A deep index where doc d has the vector at angle a[d] in the first two dimensions. */
function deepOf(angles, units) {
  const v = new Int8Array(angles.length * DEEP_DIM);
  angles.forEach((a, d) => { const row = new Float32Array(DEEP_DIM); row[0] = Math.cos(a); row[1] = Math.sin(a); v.set(toInt8(row), d * DEEP_DIM); });
  return { vecs: v, units };
}
const qOf = (a) => { const q = new Float32Array(DEEP_DIM); q[0] = Math.cos(a); q[1] = Math.sin(a); return q; };

test('chapterRank: the mean of a chapter\'s 3 best docs, the best doc first, docs without a chapter left out', () => {
  // Chapter 1: one very close doc and three far ones. Chapter 2: three fairly close docs. Doc 7 has no chapter.
  const deep = deepOf([0, 1.4, 1.4, 1.4, 0.3, 0.3, 0.3, 0], [1, 1, 1, 1, 2, 2, 2, 0]);
  const rows = chapterRank(qOf(0), deep);
  assert.deepEqual(rows.map((r) => deep.units[r[0]]), [2, 1], 'three good docs beat one great one');
  assert.equal(rows[1][0], 0, 'chapter 1 shows its best doc');
  assert.ok(Math.abs(rows[1][2] - 1) < 0.01);
  assert.ok(!rows.some((r) => r[0] === 7));
  assert.deepEqual(chapterRank(qOf(0), deep, { filter: (d) => d < 4 }).map((r) => deep.units[r[0]]), [1]);
});

test('chapterRank: a tie puts the higher doc first, as the reference (rank.py) did', () => {
  const deep = deepOf([0.5, 0.5], [1, 2]);
  assert.deepEqual(chapterRank(qOf(0), deep).map((r) => r[0]), [1, 0]);
});

test('chapterRank: the hub of a chapter comes off its score, not off its best doc score', () => {
  const deep = deepOf([0, 0.2, 0.2, 0.1], [1, 1, 2, 2]);
  const plain = chapterRank(qOf(0), deep);
  assert.deepEqual(plain.map((r) => deep.units[r[0]]), [1, 2]);
  const hub = [0, 0.05, 0];
  const rows = chapterRank(qOf(0), { ...deep, hub });
  assert.deepEqual(rows.map((r) => deep.units[r[0]]), [2, 1], 'a hub chapter falls behind');
  const one = rows.find((r) => deep.units[r[0]] === 1), before = plain.find((r) => deep.units[r[0]] === 1);
  assert.ok(Math.abs(one[1] - (before[1] - 0.05)) < 1e-9);
  assert.equal(one[2], before[2], 'the best doc score (the off-topic filter reads it) keeps no hub');
  assert.deepEqual(chapterRank(qOf(0), { ...deep, hub }, { hub: null }).map((r) => r[1]), plain.map((r) => r[1]), 'hub: null turns it off');
});

test('chapterHubs: a chapter close to every other chapter has the highest hub', () => {
  // Chapter 2 sits between chapters 1 and 3, which mirror each other. Doc 6 has no chapter.
  const deep = deepOf([0, 0.1, 0.5, 0.6, 1, 1.1, 0.55], [1, 1, 2, 2, 3, 3, 0]);
  const hub = chapterHubs(deep);
  assert.equal(hub.length, 4);
  assert.equal(hub[0], 0);
  assert.ok(hub[2] > hub[1] && hub[2] > hub[3], 'the middle chapter is the hub');
  assert.ok(Math.abs(hub[1] - hub[3]) < 0.01, 'mirror chapters have the same hub');
  // By hand: a chapter's raw hub is the mean over the docs of the other chapters of the mean of its two docs'
  // cosines; the hub is the raw hub less the mean raw hub of chapters 1-3.
  const c = (a, b) => Math.cos(a - b);
  const raw = (mine, others) => others.reduce((t, a) => t + mine.reduce((m, b) => m + c(a, b), 0) / mine.length, 0) / others.length;
  const r = [raw([0, 0.1], [0.5, 0.6, 1, 1.1]), raw([0.5, 0.6], [0, 0.1, 1, 1.1]), raw([1, 1.1], [0, 0.1, 0.5, 0.6])];
  const mean = (r[0] + r[1] + r[2]) / 3;
  assert.ok(Math.abs(hub[1] - (r[0] - mean)) < 0.01, `${hub[1]} ~ ${r[0] - mean}`);
  assert.ok(Math.abs(hub[1] + hub[2] + hub[3]) < HUB_CENTRED, 'centred: the mean over the chapters is 0');
});

test('chapterHubs: centring keeps the order on a book page, and the chapter with no docs at 0', () => {
  const deep = deepOf([0, 0.1, 0.5, 0.6, 1, 1.1, 0.3], [1, 1, 3, 3, 4, 4, 0]);
  const hub = chapterHubs(deep);
  assert.equal(hub[2], 0, 'chapter 2 has no docs');
  assert.ok(Math.abs(hub[1] + hub[3] + hub[4]) < HUB_CENTRED);
  const shifted = hub.map((x, u) => (u === 0 || u === 2 ? x : x + 0.05));
  for (const a of [0, 0.4, 0.8, 1.2]) {
    const want = chapterRank(qOf(a), { ...deep, hub: shifted }).map((x) => x[0]);
    assert.deepEqual(chapterRank(qOf(a), { ...deep, hub }).map((x) => x[0]), want, `query at ${a}`);
  }
});

test('validHub: only a whole hub of this version is used; anything else ranks with no hub', () => {
  const units = [1, 0, 2, 2];
  const ok = { hubDocs: HUB_DOCS, hub: [0, -0.005, 0.005] };
  assert.deepEqual(validHub(ok, units), ok.hub);
  assert.equal(validHub({ hubDocs: HUB_DOCS, hub: [0, 0.7, 0.71] }, units), null, 'not centred: a hub from before centring');
  assert.equal(validHub({ hubDocs: HUB_DOCS, hub: [0, 0.7] }, units), null, 'short: a missing chapter would win every question');
  assert.equal(validHub({ hubDocs: HUB_DOCS, hub: [0, 0.7, null] }, units), null);
  assert.equal(validHub({ hubDocs: HUB_DOCS, hub: [0, 0.7, 'x'] }, units), null);
  assert.equal(validHub({ hubDocs: HUB_DOCS, hub: [0, Infinity, 0.7] }, units), null);
  assert.equal(validHub({ hubDocs: HUB_DOCS + 1, hub: ok.hub }, units), null, 'made with another CHAPTER_DOCS');
  assert.equal(validHub({ hub: ok.hub }, units), null);
  assert.equal(validHub({}, units), null, 'a deep.json from before hubs');
});

test('mergeChapters: with many books, the reserves never pass the limit', () => {
  const lists = Array.from({ length: 6 }, (_, b) => [`b${b}`, Array.from({ length: 20 }, (_, i) => [b * 100 + i, 0.9 - i * 0.01 - b * 0.001, 0])]);
  const out = mergeChapters(lists, { limit: 40, reserved: 10 });
  assert.equal(out.length, 40);
  for (let b = 0; b < 6; b++) assert.ok(out.filter((r) => Math.floor(r[0] / 100) === b).length >= 6, `book ${b} keeps its share`);
});

test('mergeChapters: each book keeps its reserve, the rest go by score, at most the limit', () => {
  const a = Array.from({ length: 30 }, (_, i) => [i, 0.9 - i * 0.001, 0]);
  const b = Array.from({ length: 30 }, (_, i) => [100 + i, 0.5 - i * 0.001, 0]);
  const out = mergeChapters([['a', a], ['b', b]], { limit: 40, reserved: 10 });
  assert.equal(out.length, 40);
  assert.equal(out.filter((r) => r[0] >= 100).length, 10, 'b keeps 10 places');
  assert.deepEqual(out.slice(0, 30).map((r) => r[0]), a.map((r) => r[0]), 'shown by score');
});

test('the off-topic filter: the answerable side shows; the other side shows only past the cut-off', () => {
  const deep = deepOf([0, 0.2], [1, 2]);
  const dir = gateDirection([qOf(0), qOf(0.1)], [qOf(Math.PI / 2), qOf(1.7)]);
  const cutoff = gateCutoff([qOf(Math.PI / 2), qOf(1.7)], deep);
  assert.equal(gateAccepts(qOf(0.05), dir, bestScore(qOf(0.05), deep), cutoff), true);
  assert.equal(gateAccepts(qOf(1.6), dir, bestScore(qOf(1.6), deep), cutoff), false);
  assert.equal(gateAccepts(qOf(1.6), dir, cutoff + 0.01, cutoff), true, 'a very close doc still shows');
  assert.ok(Math.abs(normalize(Float32Array.from([3, 4]))[1] - 0.8) < 1e-6);
});

test('loadDeep refuses vectors of another index, another model, or a changed file; turned off is deep-off', () => {
  const ix = { count: 2, vecsHash: 'aaaa0000', docs: [{ key: 1 }, { key: 2 }], text: ['fear follows hope', 'calm'] };
  const buf = new Int8Array(2 * DEEP_DIM).buffer;
  const dj = { v: 1, dim: DEEP_DIM, count: 2, vecsHash: 'aaaa0000', textHash: textHash(ix), deepHash: fnv(buf), modelSha: 'm1', units: [1, 2], cutoff: 0.5, enabled: true };
  assert.deepEqual(loadDeep(dj, buf, ix, 'm1').units, [1, 2]);
  const bad = (change, sha = 'm1') => assert.throws(() => loadDeep({ ...dj, ...change }, buf, ix, sha), (e) => e.code === 'deep-mismatch');
  bad({ vecsHash: 'bbbb0000' });
  bad({}, 'm2');
  bad({ deepHash: '00000000' });
  bad({ v: 2 });
  assert.throws(() => loadDeep(dj, buf, { ...ix, text: ['hope follows fear', 'calm'] }, 'm1'), (e) => e.code === 'deep-mismatch', 'same words, another order');
  bad({}, null); // the model check is not skipped by a missing hash
  assert.throws(() => loadDeep({ ...dj, enabled: false }, buf, ix, 'm1'), (e) => e.code === 'deep-off', 'turned off has its own code');
  assert.equal(loadDeep({ ...dj, modelSha: 'other' }, buf, ix, null, { anyModel: true }).units.length, 2, 'anyModel: before the manifest');
  bad({ units: [1] });
  assert.equal(loadDeep(dj, buf, ix, 'm1').hub, null, 'no hub in deep.json: no hub');
  assert.deepEqual(loadDeep({ ...dj, hubDocs: HUB_DOCS, hub: [0, -0.01, 0.01] }, buf, ix, 'm1').hub, [0, -0.01, 0.01]);
  assert.equal(loadDeep({ ...dj, hubDocs: HUB_DOCS, hub: [0, -0.01] }, buf, ix, 'm1').hub, null, 'a partial hub is not used, and the vectors still load');
});

test('loadChunks joins the model and refuses a changed or short chunk', async () => {
  const parts = [new Uint8Array([1, 2, 3]), new Uint8Array([4, 5])];
  const manifest = { total: 5, chunks: parts.map((p, i) => ({ file: `m.${i}`, bytes: p.length, fnv: fnv(p) })) };
  const got = (m) => (f) => Promise.resolve(m[Number(f.slice(2))].buffer);
  const seen = [];
  assert.deepEqual([...await loadChunks(manifest, got(parts), (n) => seen.push(n))], [1, 2, 3, 4, 5]);
  assert.deepEqual(seen, [3, 5]);
  await assert.rejects(loadChunks(manifest, got([parts[0], new Uint8Array([4, 6])])), (e) => e.code === 'deep-mismatch');
  await assert.rejects(loadChunks({ ...manifest, total: 6 }, got(parts)), (e) => e.code === 'deep-mismatch');
});
