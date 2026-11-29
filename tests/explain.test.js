// The "why?" registry (app/js/text/explain.js): every key the pages use exists, and each Read more names a
// section that its page renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { EXPLAIN, whyLink, explainBody, moreTarget } from '../app/js/text/explain.js';
import { EXPLAIN as HOW } from '../app/js/text/explain-how.js';
import { EXPLAIN as ABOUT } from '../app/js/text/explain-about.js';
import { EXPLAIN as PAGES } from '../app/js/text/explain-pages.js';
import { rich, configureNotes } from '../app/js/core/notes.js';
import { linkRefs, setHexNames } from '../app/js/text/refs.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

const KEYS = ['binary', 'opposite', 'inverse', 'nuclear', 'becomes', 'moving', 'family', 'yarrow-why', 'odds', 'trigrams', 'big-picture', 'old-young'];

test('every key is there, in exactly one file', () => {
  for (const k of KEYS) assert.ok(EXPLAIN[k], k);
  const all = [...Object.keys(HOW), ...Object.keys(ABOUT), ...Object.keys(PAGES)];
  assert.equal(new Set(all).size, all.length, 'a key in two files');
  assert.deepEqual(Object.keys(EXPLAIN).sort(), [...all].sort());
  for (const k of ['yarrow-why', 'odds', 'becomes', 'moving', 'old-young']) assert.ok(HOW[k], `How owns ${k}`);
  for (const k of ['big-picture', 'binary', 'opposite', 'inverse', 'nuclear', 'trigrams']) assert.ok(ABOUT[k], `About owns ${k}`);
  assert.ok(PAGES.family, 'the pages own family');
});

test('each entry has a title, paragraphs, and an in-app Read more', () => {
  for (const [k, x] of Object.entries(EXPLAIN)) {
    assert.equal(typeof x.title, 'string', k);
    assert.ok(x.title.length > 0, k);
    assert.ok(Array.isArray(x.body) && x.body.length > 0 && x.body.every((p) => typeof p === 'string' && p.trim()), k);
    assert.ok(moreTarget(x.more?.href), `${k}: ${x.more?.href}`);
    assert.ok(x.more.text, k);
  }
});

// The files that build each page (a section id is written as id: '<id>').
const PAGE_FILES = {
  '#/about': ['about.js', 'about-story.js', 'about-binary.js', 'about-map.js', 'trigrams.js'],
  '#/how': ['how.js', 'how-demo.js', 'how-why.js'],
  '#/trigrams': ['trigrams.js'],
};
const source = (files) => files.map((f) => new URL(`../app/js/views/${f}`, import.meta.url)).filter((u) => existsSync(u)).map((u) => readFileSync(u, 'utf8')).join('\n');

for (const [k, x] of Object.entries(EXPLAIN)) {
  test(`${k}: Read more (${x.more.href}) names a section its page renders`, () => {
    const t = moreTarget(x.more.href);
    assert.ok(PAGE_FILES[t.path], `${t.path} is a page`);
    if (t.id) assert.ok(new RegExp(`\\bid: ['"]${t.id}['"]`).test(source(PAGE_FILES[t.path])), `no section id "${t.id}" on ${t.path}`);
  });
}

test('moreTarget reads the page and the section', () => {
  assert.deepEqual(moreTarget('#/about?s=binary'), { path: '#/about', id: 'binary' });
  assert.deepEqual(moreTarget('#/how?s=numbers'), { path: '#/how', id: 'numbers' });
  assert.deepEqual(moreTarget('#/trigrams'), { path: '#/trigrams', id: null });
  assert.equal(moreTarget('https://example.org'), null);
});

function browser() {
  const b = fakeBrowser({ hash: '#/' });
  document.createDocumentFragment = () => document.createElement('fragment');
  return b;
}

test('whyLink: a button that says it opens a dialog; an unknown key gives nothing', () => {
  const b = browser();
  const err = console.error;
  try {
    const btn = whyLink('opposite');
    assert.equal(btn.tagName, 'BUTTON');
    assert.equal(btn.getAttribute('class'), 'why');
    assert.equal(btn.getAttribute('type'), 'button');
    assert.equal(btn.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(btn.textContent, 'why?');
    assert.ok(btn.getAttribute('aria-label').startsWith('why? '));
    assert.equal(whyLink('opposite', 'NOT?').textContent, 'NOT?');
    console.error = () => {};
    assert.equal(whyLink('no-such-key'), null);
  } finally { console.error = err; b.restore(); }
});

test('the sheet body: the paragraphs, then Read more', () => {
  const b = browser();
  try {
    for (const k of Object.keys(EXPLAIN)) {
      const box = explainBody(k);
      const ps = elements(box).filter((e) => e.tagName === 'P');
      assert.equal(ps.length, EXPLAIN[k].body.length + 1, k);
      const more = elements(box).filter((e) => e.tagName === 'A').at(-1);
      assert.equal(more.getAttribute('href'), EXPLAIN[k].more.href, k);
    }
    assert.equal(explainBody('nope'), null);
  } finally { b.restore(); }
});

test('section links use ?s= (the router has no #/about/<id> or #/how/<id>)', () => {
  const bad = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = new URL(f.name + (f.isDirectory() ? '/' : ''), dir);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.js') && /#\/(about|how)\/[\w-]/.test(readFileSync(p, 'utf8'))) bad.push(f.name);
    }
  };
  walk(new URL('../app/js/', import.meta.url));
  assert.deepEqual(bad, []);
});

test('rich(..., {refs: true}) mixes hexagram links with tappable Han characters', () => {
  const b = browser();
  try {
    configureNotes({ linkRefs });
    setHexNames([{ n: 20, zh: '觀', en: 'Watching' }]);
    const box = rich('復 returns in hexagram 24 and 觀 (20).', {}, { block: true, refs: true });
    const all = elements(box);
    const links = all.filter((e) => e.tagName === 'A').map((e) => e.getAttribute('href'));
    assert.deepEqual(links, ['#/h/24', '#/h/20']);
    const han = all.filter((e) => e.tagName === 'BUTTON' && e.getAttribute('class')?.includes('han')).map((e) => e.textContent);
    assert.deepEqual(han, ['復', '觀']);
  } finally { configureNotes({ linkRefs: null }); b.restore(); }
});

test('Read more to a section of the open page scrolls there and puts it in the address', () => {
  const b = browser();
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'addEventListener');
  globalThis.addEventListener = () => {};
  try {
    b.location.hash = '#/about';
    const target = document.createElement('section');
    target.setAttribute('id', 'binary');
    let scrolled = 0;
    target.scrollIntoView = () => { scrolled++; };
    document.append(target);
    const more = elements(explainBody('binary')).filter((e) => e.tagName === 'A').at(-1);
    let prevented = false;
    more.dispatchEvent({ type: 'click', button: 0, preventDefault() { prevented = true; } });
    assert.ok(prevented, 'the page is not built again');
    b.tick(200);
    assert.equal(scrolled, 1);
    assert.equal(b.location.hash, '#/about?s=binary');
    // Another page, or a modified click: the link is left to the browser.
    b.location.hash = '#/how';
    prevented = false;
    more.dispatchEvent({ type: 'click', button: 0, preventDefault() { prevented = true; } });
    assert.equal(prevented, false);
  } finally { if (saved) Object.defineProperty(globalThis, 'addEventListener', saved); else delete globalThis.addEventListener; b.restore(); }
});
