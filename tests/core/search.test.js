// The search engine (app/js/core/search.js): tokenizer, embeddings, keywords, ranking, and the fetchers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tokenize, loadModel, embed, keywords, rank, toInt8, makeSearchData, loadIndex, knowsAWord, bytesHash } from '../../app/js/core/search.js';

const root = new URL('../../', import.meta.url);
const metaText = readFileSync(new URL('app/model/potion-r29k-256-q4.json', root), 'utf8');
const bin = readFileSync(new URL('app/model/potion-r29k-256-q4.bin', root));
const binBuf = () => bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
const model = loadModel(JSON.parse(metaText), binBuf());
/** An index as the build writes it: it names the hash of the vecs.bin it was built with. */
const paired = (ix, buf) => ({ ...ix, vecsHash: bytesHash(buf) });

test('tokenizer matches the reference WordPiece tokenizer (fixture from HF tokenizers)', () => {
  const fx = JSON.parse(readFileSync(new URL('tests/core/fixtures/wordpiece.json', root)));
  for (const { text, tokens } of fx) assert.deepEqual(tokenize(text, model.ids), tokens, text.slice(0, 60));
});

test('embeddings are normalized and deterministic; unknown-only text gives null', () => {
  const a = embed(model, 'water wears away stone');
  const n = Math.sqrt(a.reduce((s, x) => s + x * x, 0));
  assert.ok(Math.abs(n - 1) < 1e-5);
  assert.deepEqual(embed(model, 'water wears away stone'), a);
  assert.equal(embed(model, '🙂🙂'), null);
});

test('keywords keep content words and single Han characters', () => {
  assert.deepEqual(keywords('What is the Dao of 無為?'), ['dao', '無', '為']);
  assert.deepEqual(keywords('Zhuangzi’s cook'), ['zhuangzi', 'cook']);
});

test('rank: meaning beats wording, and exact names get a bonus', () => {
  const texts = ['one who knows does not speak; one who speaks does not know', 'the price of grain and the tax on salt', 'cook ding carves the ox with a knife that never dulls'];
  const dim = model.dim;
  const vecs = new Int8Array(texts.length * dim);
  texts.forEach((t, i) => vecs.set(toInt8(embed(model, t)), i * dim));
  const idx = { vecs, dim, texts, titles: ['silence', 'tax', 'cook ding'] };
  assert.equal(rank(model, 'talking too much', idx)[0][0], 0);
  assert.equal(rank(model, 'butcher', idx)[0][0], 2);
  assert.equal(rank(model, 'tax', idx, { filter: (d) => d !== 1 })[0][0] === 1, false);
});

test('a query of Han characters only is ranked by exact matches', () => {
  // The model knows 井 as a token, but one character's vector says little about a text in English:
  // its meaning score would put a page full of 井 far above a page that is about the well.
  const texts = ['往來井井 井井', 'the well in the town 井', 'water and stone'];
  const dim = model.dim;
  const vecs = new Int8Array(texts.length * dim);
  texts.forEach((t, i) => vecs.set(toInt8(embed(model, t)), i * dim));
  const idx = { vecs, dim, texts, titles: ['往來井井', 'the well', 'water'] };
  const scores = (q) => rank(model, q, idx).map(([d, s]) => [d, Math.round(s * 1000) / 1000]);
  assert.deepEqual(scores('井'), [[0, 0.18], [1, 0.12], [2, 0]]); // title and text, text only, neither
  assert.deepEqual(scores('「井」？'), [[0, 0.18], [1, 0.12], [2, 0]]); // punctuation is not a letter
  // With other letters in the query, the meaning part counts again.
  assert.notEqual(rank(model, 'well 井', idx).find(([d]) => d === 2)[1], 0);
});

test('rank: a doc that the whole query names goes first; the other scores do not move', () => {
  // A person's profile next to two readings by that person, and a named unit next to a note.
  const rows = [
    ['Legge on 元亨', 'legge reads 元亨 as legge does: legge, legge.'],
    ['Legge on 利貞', 'legge on 利貞: legge again.'],
    ['James Legge, 1882', 'a scottish missionary who taught chinese at oxford and translated the classics.', ['Legge']],
    ['Following and Decay', 'the pair of units on following and on decay.'],
    ['18 蠱 · Decay', 'the bowl of worms: what has spoiled, and the work of setting it right.', ['蠱', 'Decay']],
  ];
  const ix = { dim: model.dim, count: rows.length, docs: rows.map(([title, , names]) => ({ title, ...(names ? { names } : {}) })), text: rows.map(([t, b]) => `${t}. ${b}`.toLowerCase()) };
  const vecs = new Int8Array(rows.length * model.dim);
  ix.text.forEach((t, i) => vecs.set(toInt8(embed(model, t)), i * model.dim));
  const idx = loadIndex(paired(ix, vecs.buffer), vecs.buffer);
  const scoresOnly = { ...idx, names: undefined }; // the same index with no exact names: scores alone
  const first = (q, o, at = idx) => rank(model, q, at, o)[0][0];

  const before = new Map(rank(model, 'Legge', scoresOnly));
  assert.notEqual(first('Legge', {}, scoresOnly), 2, 'by score alone the profile is not first');
  const after = rank(model, 'Legge', idx);
  assert.equal(after[0][0], 2);
  for (const [d, s] of after.slice(1)) assert.equal(s, before.get(d), `doc ${d} keeps its score`);
  assert.equal(after[0][1], Math.max(...after.slice(1).map(([, s]) => s)), 'raised to the best other score, so the cutoff does not move');
  for (const q of ['legge', '  LEGGE? ']) assert.equal(first(q), 2, q); // case, spaces, and punctuation do not count
  assert.equal(first('Decay'), 4);
  assert.equal(first('蠱'), 4); // a Han-only query too
  assert.equal(first('following and decay'), 3); // a whole title
  assert.notEqual(first('Legge', { filter: (d) => d !== 2 }), 2); // a filtered-out doc is not brought back
  assert.notEqual(first('Legge readings'), 2); // only the whole query counts

  // Above the best other score, an exact doc keeps its own score; several exact docs keep their order.
  const top = rank(model, 'following and decay', idx)[0];
  assert.equal(top[1], new Map(rank(model, 'following and decay', scoresOnly)).get(3));
  const two = { ...idx, names: idx.names.map((n, d) => (d === 3 ? [...n, 'decay'] : n)) };
  const raw = new Map(rank(model, 'Decay', scoresOnly));
  assert.deepEqual(rank(model, 'Decay', two).slice(0, 2).map(([d]) => d), [3, 4].sort((a, b) => raw.get(b) - raw.get(a)));
  // Raised to the same score, named docs keep the order of their own scores (no model yet: words only).
  const words = { vecs: new Int8Array(0), dim: 0, texts: ['nothing here', 'legge wrote this', 'legge on 元亨'], titles: ['zero', 'one', 'legge on 元亨'],
    names: [['zero', 'legge'], ['one', 'legge'], ['legge on 元亨']] };
  assert.deepEqual(rank(null, 'Legge', words).map(([d, s]) => [d, Math.round(s * 100) / 100]), [[1, 0.18], [0, 0.18], [2, 0.18]]);
});

test('rank marks each result exact (a query word in it, or its name) or meaning only', () => {
  const texts = ['the well in the town', 'water and stone', 'a deep spring'];
  const dim = model.dim;
  const vecs = new Int8Array(texts.length * dim);
  texts.forEach((t, i) => vecs.set(toInt8(embed(model, t)), i * dim));
  const idx = loadIndex(paired({ dim, count: 3, docs: [{ title: 'The well' }, { title: 'Stone' }, { title: 'Spring', names: ['Source'] }], text: texts }, vecs.buffer), vecs.buffer);
  const exact = (q) => Object.fromEntries(rank(model, q, idx).map(([d, , e]) => [d, e]));
  assert.deepEqual(exact('well'), { 0: true, 1: false, 2: false });
  assert.deepEqual(exact('source'), { 0: false, 1: false, 2: true }); // a name, not in the text
  assert.deepEqual(exact('zzqxv'), { 0: false, 1: false, 2: false });
});

test('knowsAWord: a word of the query (not a stop word) is one whole token of the model', () => {
  // Made-up words split into word pieces (zzqxv: z ##z ##q ##x ##v; asdf: as ##df): their vector is noise.
  for (const q of ['zzqxv', 'asdf qwer', 'xyz', 'qqq', 'lorem ipsum', 'blorp', 'the', 'what is it', '', '井', '🙂']) assert.equal(knowsAWord(model, q), false, q);
  for (const q of ['loneliness', 'my mother died', 'a new job', 'dragon', 'well 井', 'Feeling stuck?']) assert.equal(knowsAWord(model, q), true, q);
  // A real word the model holds in 2 or 3 long pieces: thankful ##ness, ser ##enity, tranquil ##ity.
  for (const q of ['thankfulness', 'serenity', 'tranquility']) assert.equal(knowsAWord(model, q), true, q);
  // Four pieces, or a piece under 3 letters, is too short to trust: e ##qua ##ni ##mity, as ##df.
  for (const q of ['equanimity', 'asdf']) assert.equal(knowsAWord(model, q), false, q);
  assert.equal(knowsAWord(null, 'dragon'), false); // no model yet
});

test('loadIndex: the index as rank() reads it, with titles and names folded', () => {
  const idx = loadIndex({ dim: 2, count: 2, docs: [{ title: 'Café Night', names: ['Café', 'NIGHT  owl!'] }, { title: '18 蠱 · Decay' }], text: ['cafe night. a', 'x'], vecsHash: '15fa0829' },
    new Int8Array([1, -2, 3, -4]).buffer);
  assert.deepEqual(idx.titles, ['cafe night', '18 蠱 · decay']);
  // The word forms a whole query must equal to put the doc first: the title, then each name.
  assert.deepEqual(idx.names, [['cafe night', 'cafe', 'night owl'], ['18 蠱 decay']]);
  assert.deepEqual([...idx.vecs], [1, -2, 3, -4]);
  assert.deepEqual([idx.dim, idx.texts], [2, ['cafe night. a', 'x']]);
});

test('loadIndex refuses vectors that do not fit the index (count x dim)', () => {
  const ix = { dim: 2, count: 2, docs: [{ title: 'a' }, { title: 'b' }], text: ['a', 'b'], vecsHash: bytesHash(new Int8Array(4).buffer) };
  assert.equal(loadIndex(ix, new Int8Array(4).buffer).vecs.length, 4);
  for (const n of [3, 6, 0]) assert.throws(() => loadIndex(ix, new Int8Array(n).buffer), /vecs\.bin holds \d+ values; index\.json needs 2 x 2/, `${n} values`);
  assert.throws(() => loadIndex({ ...ix, count: undefined }, new Int8Array(4).buffer), /index\.json needs/, 'an index with no count');
});

test('bytesHash is FNV-1a over the bytes, as 8 hex digits', () => {
  assert.equal(bytesHash(new Int8Array([1, -2, 3, -4]).buffer), '15fa0829'); // the bytes 01 fe 03 fc
  assert.equal(bytesHash(new Int8Array([1, -2, 3, -5]).buffer), '16fa09bc');
  assert.equal(bytesHash(new ArrayBuffer(0)), '811c9dc5');
});

test('loadIndex refuses vectors of the same size from another build, and an index that names no hash', () => {
  const ix = { dim: 2, count: 2, docs: [{ title: 'a' }, { title: 'b' }], text: ['a', 'b'], vecsHash: '15fa0829' };
  assert.deepEqual([...loadIndex(ix, new Int8Array([1, -2, 3, -4]).buffer).vecs], [1, -2, 3, -4]);
  // Same count and dim, other numbers: each doc would be scored on another doc's vector.
  assert.throws(() => loadIndex(ix, new Int8Array([3, -4, 1, -2]).buffer), (e) => e.code === 'index-mismatch' && /vecs\.bin hashes to \w{8}; index\.json names 15fa0829/.test(e.message));
  assert.throws(() => loadIndex({ ...ix, vecsHash: undefined }, new Int8Array([1, -2, 3, -4]).buffer), (e) => e.code === 'index-mismatch');
  assert.throws(() => loadIndex(ix, new Int8Array(6).buffer), (e) => e.code === 'index-mismatch', 'a count mismatch is a mismatch too');
});

// A fetch that serves a fixed set of paths with real Response objects and records every request.
function fakeFetch(files, { failFirst = [] } = {}) {
  const asked = [];
  const failing = new Set(failFirst);
  const fn = async (path) => {
    asked.push(path);
    if (failing.has(path)) { failing.delete(path); return new Response('busy', { status: 503 }); }
    if (!(path in files)) return new Response('missing', { status: 404 });
    return new Response(files[path]);
  };
  return { fn, asked };
}

const INDEX = {
  model: 'potion-r29k-256-q4', dim: 2, count: 2, vecsHash: '15fa0829',
  docs: [{ type: 'page', key: 1, title: 'Café Night', snippet: 'a', units: [1] }, { type: 'note', key: [1, 'x'], title: 'MORNING', snippet: 'b', units: [1] }],
  text: ['cafe night. a', 'morning. b'],
};
const indexFiles = { 'data/search/index.json': JSON.stringify(INDEX), 'data/search/vecs.bin': new Int8Array([1, -2, 3, -4]).buffer };

test('fetchIndex loads the index and the vectors once, with titles folded like the query', async () => {
  const f = fakeFetch(indexFiles);
  const data = makeSearchData({ fetchFn: f.fn });
  const ix = await data.fetchIndex();
  assert.equal(await data.fetchIndex(), ix);
  assert.deepEqual(f.asked.sort(), ['data/search/index.json', 'data/search/vecs.bin']);
  assert.deepEqual(ix.docs, INDEX.docs);
  assert.equal(ix.dim, 2);
  assert.deepEqual([...ix.vecs], [1, -2, 3, -4]);
  assert.ok(ix.vecs instanceof Int8Array);
  assert.deepEqual(ix.texts, INDEX.text);
  // keywords('café') is 'cafe': the title bonus must see the same folding.
  assert.deepEqual(ix.titles, ['cafe night', 'morning']);
  assert.deepEqual(ix.names, [['cafe night'], ['morning']]);
});

test('fetchIndex rejects an index whose vectors are from another build, and tries again on the next call', async () => {
  const f = fakeFetch({ ...indexFiles, 'data/search/vecs.bin': new Int8Array(6).buffer }); // three vectors for two docs
  const data = makeSearchData({ fetchFn: f.fn, forget: async () => {} });
  await assert.rejects(data.fetchIndex(), /vecs\.bin holds 6 values; index\.json needs 2 x 2/);
  await assert.rejects(data.fetchIndex(), /vecs\.bin/);
  assert.equal(f.asked.length, 8, 'each call: both files, then both again; the failed load was not kept');
});

test('a mismatched pair (one file cached from another build) is dropped from the cache and fetched once more', async () => {
  // The old index.json was cached; vecs.bin came from the next build: same size, other bytes.
  const stale = { 'data/search/index.json': JSON.stringify({ ...INDEX, vecsHash: '16fa09bc' }), 'data/search/vecs.bin': new Int8Array([1, -2, 3, -4]).buffer };
  const served = [stale, indexFiles];
  const asked = [];
  let round = 0;
  const fetchFn = async (path, init) => {
    asked.push([path, init?.cache ?? null]);
    return new Response(served[Math.min(round, 1)][path]);
  };
  const forgot = [];
  const data = makeSearchData({ fetchFn, forget: async (paths) => { forgot.push(paths); round++; } });
  const ix = await data.fetchIndex();
  assert.deepEqual([...ix.vecs], [1, -2, 3, -4]);
  assert.deepEqual(forgot, [['data/search/index.json', 'data/search/vecs.bin']], 'both files leave the cache');
  assert.deepEqual(asked.slice(2).sort(), [['data/search/index.json', 'reload'], ['data/search/vecs.bin', 'reload']], 'then both come from the network, once');
  assert.equal(asked.length, 4);
});

test('when the second fetch does not pair either, fetchIndex rejects; the next call starts over', async () => {
  const f = fakeFetch({ ...indexFiles, 'data/search/index.json': JSON.stringify({ ...INDEX, vecsHash: '16fa09bc' }) });
  let forgets = 0;
  const data = makeSearchData({ fetchFn: f.fn, forget: async () => { forgets++; } });
  await assert.rejects(data.fetchIndex(), (e) => e.code === 'index-mismatch');
  assert.deepEqual([forgets, f.asked.length], [1, 4], 'one retry, not a loop');
  await assert.rejects(data.fetchIndex(), (e) => e.code === 'index-mismatch');
  assert.deepEqual([forgets, f.asked.length], [2, 8]);
});

test('a load that fails for another reason (offline, 404) is not fetched twice', async () => {
  const f = fakeFetch({ 'data/search/index.json': JSON.stringify(INDEX) }); // no vecs.bin: 404
  let forgets = 0;
  const data = makeSearchData({ fetchFn: f.fn, forget: async () => { forgets++; } });
  await assert.rejects(data.fetchIndex(), /404/);
  assert.deepEqual([forgets, f.asked.length], [0, 2]);
});

test('fetchModel reads the vendored model files and gives the same embeddings', async () => {
  const f = fakeFetch({ 'model/potion-r29k-256-q4.json': metaText, 'model/potion-r29k-256-q4.bin': binBuf() });
  const data = makeSearchData({ fetchFn: f.fn });
  const m = await data.fetchModel();
  assert.equal(await data.fetchModel(), m);
  assert.deepEqual(f.asked.sort(), ['model/potion-r29k-256-q4.bin', 'model/potion-r29k-256-q4.json']);
  assert.deepEqual(embed(m, 'water wears away stone'), embed(model, 'water wears away stone'));
});

test('the folders and the model name can be set', async () => {
  const f = fakeFetch({
    'm/x.json': metaText, 'm/x.bin': binBuf(),
    'ix/index.json': indexFiles['data/search/index.json'], 'ix/vecs.bin': indexFiles['data/search/vecs.bin'],
  });
  const data = makeSearchData({ model: 'x', modelDir: 'm/', indexDir: 'ix/', fetchFn: f.fn });
  await Promise.all([data.fetchModel(), data.fetchIndex()]);
  assert.deepEqual(f.asked.sort(), ['ix/index.json', 'ix/vecs.bin', 'm/x.bin', 'm/x.json']);
});

test('a failed load is tried again on the next call', async () => {
  const f = fakeFetch({ ...indexFiles, 'model/potion-r29k-256-q4.json': metaText, 'model/potion-r29k-256-q4.bin': binBuf() },
    { failFirst: ['data/search/vecs.bin', 'model/potion-r29k-256-q4.json'] });
  const data = makeSearchData({ fetchFn: f.fn });
  await assert.rejects(data.fetchIndex(), /503/);
  await assert.rejects(data.fetchModel(), /503/);
  assert.deepEqual([...(await data.fetchIndex()).vecs], [1, -2, 3, -4]);
  assert.equal((await data.fetchModel()).dim, model.dim);
  // One retry each: two rounds of two files per fetcher.
  assert.equal(f.asked.length, 8);
});

test('a failed index refresh can retry online and preserves other readers’ cached pairs', async (t) => {
  const deleted = [];
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: {
    keys: async () => ['other-reader'], open: async () => ({ delete: async (path) => deleted.push(path) }),
  } });
  t.after(() => { if (saved) Object.defineProperty(globalThis, 'caches', saved); else delete globalThis.caches; });
  let online = false;
  const fetchFn = async (path, init) => {
    const reload = init?.cache === 'reload';
    if (reload && !online) throw new TypeError('offline');
    const index = reload ? INDEX : { ...INDEX, vecsHash: '16fa09bc' };
    return new Response(path.endsWith('.json') ? JSON.stringify(index) : new Int8Array([1, -2, 3, -4]));
  };
  const load = makeSearchData({ fetchFn }).fetchIndex;
  await assert.rejects(load(), /offline/);
  online = true;
  assert.deepEqual([...(await load()).vecs], [1, -2, 3, -4]);
  assert.deepEqual(deleted, []);
});
