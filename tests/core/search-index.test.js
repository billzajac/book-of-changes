// The index builder (scripts/core/search-index.mjs): text cleanup and the files the browser loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { plain, snip, fold, writeIndex } from '../../scripts/core/search-index.mjs';
import { loadModel, embed, toInt8, loadIndex } from '../../app/js/core/search.js';

const root = new URL('../../', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('app/model/potion-r29k-256-q4.json', root), 'utf8'));
const bin = readFileSync(new URL('app/model/potion-r29k-256-q4.bin', root));
const model = loadModel(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));

test('plain, snip, and fold', () => {
  assert.equal(plain('a [[b|c]]  d'), 'a b d');
  assert.equal(plain('  one\n\ntwo [[three words|n-3]]. '), 'one two three words.');
  assert.equal(plain(undefined), '');
  // Past 170 characters: cut at the last whole word, then an ellipsis.
  assert.equal(snip('abcdefghij '.repeat(20)), `${Array(15).fill('abcdefghij').join(' ')}…`);
  assert.equal(snip('word '.repeat(34).trim()), 'word '.repeat(34).trim()); // 169 characters: kept whole
  assert.equal(snip('a [[short|s]] one'), 'a short one');
  assert.equal(fold('Café [[Naïve|n]]  Zürich'), 'cafe naive zurich');
});

test('writeIndex writes one vector per doc', () => {
  const out = mkdtempSync(join(tmpdir(), 'search-index-'));
  const docs = [
    { type: 'page', key: 1, title: 'Water [[wears|w]] stone', body: 'Soft water wears away the hard stone.', units: [1] },
    { type: 'note', key: [1, 'w'], title: 'Wears', body: 'To rub away,\n\nslowly.', units: [1], snippet: 'A short [[snip|s]]' },
    { type: 'note', key: [2, 'x'], title: 'Café', body: 'A place to sit.', units: [] },
  ];
  assert.deepEqual(writeIndex({ docs, root, out }), { count: 3, byType: { page: 1, note: 2 } });

  const ix = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
  assert.equal(ix.model, 'potion-r29k-256-q4');
  assert.equal(ix.dim, meta.dim);
  assert.equal(ix.count, 3);
  assert.deepEqual(ix.docs[0], { type: 'page', key: 1, title: 'Water wears stone', snippet: 'Soft water wears away the hard stone.', units: [1] });
  assert.equal('body' in ix.docs[0], false);
  assert.deepEqual(ix.docs[1], { type: 'note', key: [1, 'w'], title: 'Wears', snippet: 'A short snip', units: [1] });
  // The keyword text is the title and the body, folded the way keywords() folds a query.
  assert.deepEqual(ix.text, ['water wears stone. soft water wears away the hard stone.', 'wears. to rub away, slowly.', 'cafe. a place to sit.']);

  const vecs = readFileSync(join(out, 'vecs.bin'));
  assert.equal(vecs.byteLength, 3 * ix.dim);
  // Documents and queries share one code path: the stored vector is the query-side embedding of "title. body".
  const row = (i) => [...new Int8Array(vecs.buffer, vecs.byteOffset + i * ix.dim, ix.dim)];
  assert.deepEqual(row(0), [...toInt8(embed(model, 'Water wears stone. Soft water wears away the hard stone.'))]);
  assert.deepEqual(row(2), [...toInt8(embed(model, 'Café. A place to sit.'))]);
});

test('index.json names its vecs.bin by hash: the page takes the pair, and refuses one changed byte', () => {
  const out = mkdtempSync(join(tmpdir(), 'search-index-'));
  writeIndex({ docs: [{ type: 'page', key: 1, title: 'Water', body: 'Soft water.', units: [1] }, { type: 'page', key: 2, title: 'Stone', body: 'Hard stone.', units: [2] }], root, out });
  const ix = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
  assert.match(ix.vecsHash, /^[0-9a-f]{8}$/);
  const bytes = new Uint8Array(readFileSync(join(out, 'vecs.bin')));
  assert.equal(loadIndex(ix, bytes.buffer).vecs.length, 2 * ix.dim);
  bytes[ix.dim + 3] ^= 1; // the next build's vectors, same size
  assert.throws(() => loadIndex(ix, bytes.buffer), (e) => e.code === 'index-mismatch');
});

test('writeIndex keeps the names a doc answers to, and writes none for a doc without them', () => {
  const out = mkdtempSync(join(tmpdir(), 'search-index-'));
  const docs = [
    { type: 'person', key: 'a', title: 'Ann [[Lee|l]], 1900', body: 'A writer.', units: [], names: ['[[Lee|l]]', 'Ann  Lee'] },
    { type: 'note', key: [1, 'x'], title: 'Lee and the sea', body: 'Lee by the sea.', units: [1] },
  ];
  writeIndex({ docs, root, out });
  const ix = JSON.parse(readFileSync(join(out, 'index.json'), 'utf8'));
  assert.deepEqual(ix.docs[0].names, ['Lee', 'Ann Lee']);
  assert.equal('names' in ix.docs[1], false);
  // A name is not body text: the keyword text and the vector stay "title. body".
  assert.deepEqual(ix.text, ['ann lee, 1900. a writer.', 'lee and the sea. lee by the sea.']);
});
