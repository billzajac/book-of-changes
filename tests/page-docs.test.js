// The parts of the index that a page's own code gives (scripts/build-search.mjs pageDocs), the character stories and
// Legge: each address the Library links to opens the text that it found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserFor } from '../scripts/page-docs.mjs';
import { placeOn } from '../app/js/text/page-place.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const index = read('app/data/search/index.json');
const lib = read('app/data/search/library.json');
const hrefOf = (type) => index.docs.flatMap((d, i) => (d.type === type ? [[d, lib.docs[i].href]] : []));
const found = (word) => lib.docs.filter((_, i) => index.text[i].includes(word)).map((d) => d.href);

test('each part of the pages has its own address, and the page holds that part there', async () => {
  const pages = hrefOf('page');
  assert.equal(new Set(pages.map(([, href]) => href)).size, pages.length);
  const { settle, close } = browserFor(new URL('app/', root));
  try {
    const shown = {};
    for (const name of new Set(pages.map(([, href]) => href.match(/^#\/(\w+)/)[1]))) {
      shown[name] = await (await import(`../app/js/views/${name}.js`))[`${name}View`]();
    }
    await settle();
    for (const [d, href] of pages) {
      const [, name, id] = href.match(/^#\/(about|how)(?:\?s=([\w-]+))?$/) || assert.fail(href);
      const at = id ? placeOn(shown[name], id) : shown[name].querySelector('h1');
      assert.ok(at, `${href}: no such part`);
      const first = /^H[1-4]$/.test(at.tagName) ? at : at.querySelector('h1, h2, h3, h4');
      assert.equal(first.textContent.replace(/\s+/g, ' ').trim(), d.title, href);
    }
  } finally { close(); }
});

test('the globals of the page are gone after the build', () => {
  assert.equal(typeof document, 'undefined');
});

test('the index finds the words of the pages, the character stories and Legge', () => {
  assert.ok(found('leibniz').includes('#/about?s=binary'));
  assert.ok(found('yarrow stalks').some((href) => href.startsWith('#/how')));
  assert.ok(found('well-field scheme').some((href) => href.endsWith(`?c=${encodeURIComponent('井')}`)));
  assert.ok(found('advantageous').includes('#/h/1?t=legge'));
});

test('a character story opens over a page that holds the character; each Legge doc opens his translation', () => {
  const lexicon = read('app/data/lexicon.json');
  const text = read('app/data/text.json');
  for (const [d, href] of hrefOf('char')) {
    const [, n, c] = href.match(/^#\/h\/(\d+)\?c=(.+)$/) || assert.fail(href);
    assert.equal(decodeURIComponent(c), d.key);
    assert.ok(lexicon[d.key].story, href);
    assert.ok(JSON.stringify(text[n - 1]).includes(d.key), href);
  }
  const legge = hrefOf('legge').map(([, href]) => href);
  assert.deepEqual(legge, text.map((t) => `#/h/${t.n}?t=legge`));
});

test('these docs answer word search only: chapter search keeps its docs', () => {
  const { units } = read('app/data/search/deep.json');
  index.docs.forEach((d, i) => { if (['char', 'legge', 'page'].includes(d.type)) assert.equal(units[i], 0, d.title); });
});
