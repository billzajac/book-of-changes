// "In Meditations" on the hexagram page: the first five links show and a <details> folds the rest; a missing data
// file renders nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeBrowser } from './core/helpers/fake-browser.js';

const link = (i) => ({ key: `1.${i}~yijing:30`, ref: `1.${i}`, title: `Title ${i}`, on: `shared idea ${i}`, href: `https://meditations.windupworkshop.com/#/m/1.${i}` });
const settle = () => new Promise((r) => setImmediate(r));

test('the section shows the first 5 links and folds the rest in a details', async () => {
  const b = fakeBrowser({ hash: '#/h/30' });
  try {
    const { parallelsSection } = await import('../app/js/views/parallels.js');
    const el = parallelsSection(Array.from({ length: 8 }, (_, i) => link(i + 1)));
    const lists = el.querySelectorAll('ul');
    assert.equal(lists.length, 2);
    assert.equal(lists[0].querySelectorAll('li').length, 5);
    const more = el.querySelector('details');
    assert.ok(more, 'a details holds the rest');
    assert.equal(more.querySelector('summary').textContent, '3 more in Meditations');
    assert.equal(more.querySelectorAll('li').length, 3);
    const a = lists[0].querySelector('a');
    assert.equal(a.getAttribute('href'), 'https://meditations.windupworkshop.com/#/m/1.1');
    assert.match(a.textContent, /1\.1 Title 1/);
    assert.match(el.textContent, /shared idea 1/);
    assert.match(el.querySelector('h2').textContent, /In Meditations/);
    assert.match(el.querySelector('.par-credit').textContent, /CC BY-SA 4\.0/);
  } finally { b.restore(); }
});

test('five or fewer links have no details', async () => {
  const b = fakeBrowser({ hash: '#/h/30' });
  try {
    const { parallelsSection } = await import('../app/js/views/parallels.js');
    const el = parallelsSection([link(1)]);
    assert.equal(el.querySelector('details'), null);
    assert.equal(el.querySelectorAll('li').length, 1);
    assert.equal(parallelsSection([]), null);
    assert.equal(parallelsSection(undefined), null);
  } finally { b.restore(); }
});

test('a missing data file renders nothing; a present one fills the slot', async () => {
  const b = fakeBrowser({ hash: '#/h/30' });
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
    const { parallelsSlot } = await import('../app/js/views/parallels.js');
    const slot = parallelsSlot(30);
    await settle(); await settle();
    assert.equal(slot.children.length, 0);
    assert.equal(slot.textContent, '');
    // Another hexagram, data present: it fills. (The loader caches failures never, so a later fetch can succeed.)
    globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ units: { 30: [link(1), link(2)] } }) });
    const ok = parallelsSlot(30);
    await settle(); await settle();
    assert.equal(ok.querySelectorAll('li').length, 2);
    const none = parallelsSlot(31);
    await settle(); await settle();
    assert.equal(none.children.length, 0, 'a hexagram with no link shows nothing');
  } finally { globalThis.fetch = real; b.restore(); }
});

test('each entry is checked on its own: bad ones drop, valid ones render', async () => {
  const b = fakeBrowser({ hash: '#/h/30' });
  try {
    const { parallelsSection } = await import('../app/js/views/parallels.js');
    const bad = [null, {}, 'x', 7, { ...link(2), title: '  ' }, { ...link(3), ref: '' }, { ...link(4), href: 'https://evil.example/#/m/4.1' },
      { ...link(5), href: 'https://meditations.windupworkshop.com/other' }, { ...link(6), href: 'javascript:alert(1)' }];
    const el = parallelsSection([...bad, link(1)]);
    assert.equal(el.querySelectorAll('li').length, 1);
    assert.match(el.textContent, /Title 1/);
    // The 5/rest split counts only valid entries.
    const mixed = [];
    for (let i = 1; i <= 6; i++) mixed.push(link(i), null);
    const two = parallelsSection(mixed);
    assert.equal(two.querySelector('ul').querySelectorAll('li').length, 5);
    assert.equal(two.querySelector('summary').textContent, '1 more in Meditations');
  } finally { b.restore(); }
});

test('an off-site href, or a units entry that is not an array, renders nothing', async () => {
  const b = fakeBrowser({ hash: '#/h/30' });
  try {
    const { parallelsSection } = await import('../app/js/views/parallels.js');
    assert.equal(parallelsSection([{ ...link(1), href: 'https://evil.example/#/m/1.1' }]), null);
    for (const v of [{}, 'abc', 5, null]) assert.equal(parallelsSection(v), null);
  } finally { b.restore(); }
});

test('the shipped data file matches its shape', async () => {
  const { readFileSync } = await import('node:fs');
  const d = JSON.parse(readFileSync(new URL('../app/data/parallels-meditations.json', import.meta.url), 'utf8'));
  for (const [n, links] of Object.entries(d.units)) {
    assert.ok(n >= 1 && n <= 64);
    for (const l of links) {
      for (const k of ['ref', 'title']) assert.ok(typeof l[k] === 'string' && l[k].trim(), `${n}: ${k}`);
      assert.ok(l.href.startsWith('https://meditations.windupworkshop.com/#/m/'), `${n}: href`);
    }
  }
});
