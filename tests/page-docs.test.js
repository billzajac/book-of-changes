// The parts of the index that a page's own code gives (scripts/build-search.mjs pageDocs), the character stories and
// Legge: each address the Library links to opens the text that it found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { browserFor } from '../scripts/page-docs.mjs';
import { EXPLAIN } from '../app/js/text/explain.js';
import { placeOn, reveal } from '../app/js/text/page-place.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const index = read('app/data/search/index.json');
const lib = read('app/data/search/library.json');
const hrefOf = (type) => index.docs.flatMap((d, i) => (d.type === type ? [[d, lib.docs[i].href]] : []));
const found = (word) => lib.docs.filter((_, i) => index.text[i].includes(word)).map((d) => d.href);

test('each part of the pages has its own address, and the page holds that part there', async () => {
  const pages = [...hrefOf('page'), ...hrefOf('how')];
  assert.equal(new Set(pages.map(([, href]) => href)).size, pages.length);
  const { settle, close } = browserFor(new URL('app/', root));
  try {
    const shown = {};
    for (const name of new Set(pages.map(([, href]) => href.match(/^#\/(\w+)/)[1]))) {
      shown[name] = await (await import(`../app/js/views/${name}.js`))[`${name}View`]();
    }
    await settle();
    for (const [d, href] of pages) {
      const [, name, id] = href.match(/^#\/(about|how)(?:\?(?:s|why)=([\w-]+))?$/) || assert.fail(href);
      if (href.includes('?why=')) { assert.equal(EXPLAIN[id].title, d.title, href); continue; }
      const at = id ? placeOn(shown[name], id) : shown[name].querySelector('h1');
      assert.ok(at, `${href}: no such part`);
      if (at.matches('details, [data-title]')) {
        assert.equal(at.dataset.title || at.querySelector('summary').textContent, d.title, href);
        reveal(at);
        assert.ok(at.matches('details') ? at.open : !at.querySelector('[hidden]'), `${href} unfolds`);
        continue;
      }
      const first = /^H[1-4]$/.test(at.tagName) ? at : at.querySelector('h1, h2, h3, h4');
      assert.equal(first.textContent.replace(/\s+/g, ' ').trim(), d.title, href);
    }
    assert.ok(!pages.some(([, href]) => /\(, | , |\s\.(?:\s|$)/.test(index.text[lib.docs.findIndex((x) => x.href === href)])), 'no word fell out of a sentence');
  } finally { close(); }
});

test('the globals of the page are gone after the build', () => {
  assert.equal(typeof document, 'undefined');
});

test('the index finds the words of the pages, the character stories and Legge', () => {
  assert.ok(found('leibniz').includes('#/about?s=binary'));
  assert.ok(found('yarrow stalks').some((href) => href.startsWith('#/how')));
  assert.ok(found('well-field scheme').some((href) => href.endsWith(`?c=${encodeURIComponent('井')}`)));
  assert.ok(found('exceeding the proper limits').includes('#/h/1?t=legge'), 'Legge');
  assert.ok(found('a diviner heated').includes('#/about?s=when-c-1250-bce'), 'a folded row has its own address');
  assert.ok(found('wade–giles').includes('#/about?s=story'), 'every name, not only the one on screen');
  assert.ok(found('intercalary month').includes('#/how?why=yarrow-why'), 'a why? sheet');
  assert.ok(found('leibniz').includes('#/about?s=who-leibniz'));
});

test('a character story opens over a page that holds the character; each Legge doc opens his translation', () => {
  const lexicon = read('app/data/lexicon.json');
  const text = read('app/data/text.json');
  for (const [d, href] of hrefOf('char')) {
    const [, n, c] = href.match(/^#\/h\/(\d+)\?c=(.+)$/) || assert.fail(href);
    assert.equal(decodeURIComponent(c), d.key);
    assert.ok(lexicon[d.key].story, href);
    assert.ok((JSON.stringify(text[n - 1]) + readFileSync(new URL(`app/data/hexagrams/${n.padStart(2, '0')}.json`, root), 'utf8')).includes(d.key), href);
  }
  assert.deepEqual(hrefOf('legge').map(([, href]) => href), text.map((t) => `#/h/${t.n}?t=legge`));
  assert.equal(hrefOf('char').length, Object.values(lexicon).filter((e) => e.story).length, 'every story');
});

test('these docs answer word search only: chapter search keeps its docs', () => {
  const { units } = read('app/data/search/deep.json');
  index.docs.forEach((d, i) => { if (['char', 'legge', 'wangbi', 'zh', 'page', 'how'].includes(d.type)) assert.equal(units[i], 0, d.title); });
});

test('an address opens its part, moves the focus there, and leaves a returning reader alone', async () => {
  const { settle, close } = browserFor(new URL('app/', root));
  try {
    document.body.insertAdjacentHTML('beforeend', '<div id="sheet-root"></div>');
    const { hexagramView, openLegge } = await import('../app/js/views/hexagram.js');
    const { aboutView } = await import('../app/js/views/about.js');
    const { howView } = await import('../app/js/views/how.js');
    const { openLinkedChar, openLinkedWhy } = await import('../app/js/views/linked-sheet.js');
    const { restore, stopRestore } = await import('../app/js/core/trail.js');
    const main = document.getElementById('view');
    const live = () => true;
    const sheet = () => document.querySelector('[role="dialog"]')?.textContent || '';

    location.hash = '#/h/48?t=legge';
    const legge = await hexagramView(48, null, null, { live });
    openLegge(legge);
    assert.ok([...legge.querySelectorAll('details.legge')].every((d) => d.open), 'unfolded before the page is shown');
    main.replaceChildren(legge);
    await settle();
    assert.equal(document.activeElement, legge.querySelector('details.legge summary'));

    location.hash = '#/about?s=when-c-1250-bce';
    const about = await aboutView('when-c-1250-bce', { live });
    main.replaceChildren(about);
    await settle();
    assert.equal(document.activeElement.id, 'when-c-1250-bce');
    assert.ok(!document.activeElement.querySelector('[hidden]'), 'the row is open');

    // The reader moved on, or came back: no sheet, and the address stays.
    const well = await hexagramView(48, null, null, { live });
    main.replaceChildren(well);
    location.hash = '#/h/48?c=x';
    openLinkedChar(well, '井', () => false);
    await settle();
    restore(() => {}, { root: main });
    openLinkedChar(well, '井', live);
    await settle();
    stopRestore();
    openLinkedChar(well, '井', live);
    location.hash = '#/h/47';
    await settle();
    assert.equal(location.hash, '#/h/47');
    assert.doesNotMatch(sheet(), /well-field/);

    location.hash = '#/h/48?c=x';
    openLinkedChar(well, '井', live);
    await settle();
    assert.equal(location.hash, '#/h/48', 'Back does not open it again');
    assert.match(sheet(), /well-field/);

    const how = await howView();
    main.replaceChildren(how);
    location.hash = '#/how?why=yarrow-why';
    openLinkedWhy(how, 'yarrow-why', live);
    await settle();
    assert.equal(location.hash, '#/how');
    assert.match(sheet(), /intercalary month/);
  } finally { close(); }
});
