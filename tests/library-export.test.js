import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { LABEL, resultHref } from '../app/js/text/search.js';
import { excerpt, writeLibraryExport } from '../scripts/core/search-index.mjs';
import { hexagramDocs } from '../scripts/build-search.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const index = read('app/data/search/index.json');
const lib = read('app/data/search/library.json');
const exc = read('app/data/search/excerpts.json');
const text = read('app/data/text.json');
const english = (n) => read(`app/data/hexagrams/${String(n).padStart(2, '0')}.json`).name.en;

test('library.json and excerpts.json describe the same build as index.json', () => {
  assert.equal(lib.v, 1);
  assert.equal(exc.v, 1);
  assert.deepEqual(lib.book, { id: 'yijing', title: 'Yi Jing', origin: 'https://yijing.windupworkshop.com' });
  assert.equal(lib.vecsHash, index.vecsHash);
  assert.equal(exc.vecsHash, index.vecsHash);
  assert.equal(lib.docs.length, index.count);
  assert.equal(exc.excerpts.length, index.count);
});

test('every href is a hash route; docs with a page link to it, with the hexagram as context', () => {
  index.docs.forEach((d, i) => {
    const { href, context } = lib.docs[i];
    assert.ok(href && href.startsWith('#/') && !href.includes('undefined'), `${i}: ${href}`);
    if (d.units.length) {
      const n = d.units[0];
      assert.equal(href, resultHref(d));
      assert.equal(context, `Hexagram ${n} ${text.find((t) => t.n === n).name} · ${english(n)}`);
    }
  });
});

test('a translator doc links to the book search on its title, with no context', () => {
  const tr = index.docs.map((d, i) => [d, i]).filter(([d]) => d.type === 'translator');
  assert.equal(tr.length, 15);
  for (const [d, i] of tr) {
    assert.equal(lib.docs[i].href, '#/search?q=' + encodeURIComponent(d.title));
    assert.equal(lib.docs[i].context, '');
  }
});

test('excerpts are at most 601 characters; a cut one ends with an ellipsis', () => {
  for (const e of exc.excerpts) {
    assert.ok(e.length <= 601);
    if (e.length > 560) assert.ok(e.endsWith('…') || e.length <= 600);
  }
  assert.ok(exc.excerpts.some((e) => e.endsWith('…')));
});

test('each excerpt is the excerpt of that doc rebuilt from the data files', () => {
  const hexagrams = readdirSync(new URL('app/data/hexagrams/', root)).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => read(`app/data/hexagrams/${f}`));
  const docs = hexagramDocs({ hexagrams, text, translators: read('app/data/translators.json') });
  assert.equal(docs.length, index.count);
  docs.forEach((d, i) => {
    assert.equal(d.title, index.docs[i].title, `${i}: doc order differs from index.json`);
    assert.equal(exc.excerpts[i], excerpt(d.body), `${i}: ${d.title}`);
  });
});

test('writeLibraryExport throws when the docs and the index differ in count', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-export-'));
  try {
    mkdirSync(join(dir, 'out'));
    copyFileSync(new URL('app/data/search/index.json', root), join(dir, 'out', 'index.json'));
    const docs = Array.from({ length: index.count - 1 }, () => ({ body: 'x', units: [] }));
    assert.throws(
      () => writeLibraryExport({ docs, root: pathToFileURL(dir + '/'), book: {}, labels: {}, hrefOf: () => '#/', contextOf: () => '', out: 'out/' }),
      (e) => e.message.includes(String(index.count - 1)) && e.message.includes(String(index.count)),
    );
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('labels match the search page labels; the core stays text-agnostic', () => {
  assert.deepEqual(lib.labels, LABEL);
  execFileSync('node', ['scripts/check-core.mjs'], { cwd: new URL('.', root).pathname });
});
