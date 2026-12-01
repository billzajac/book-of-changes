// Trail (app/js/core/trail.js): finding a tapped element again, the wait after a tap, and the return rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findRecord, waitLeft, makeReturns, returnPlace, leaves, placeOnLoad, RECORDS } from '../../app/js/core/trail.js';

// A fake element: text, optional href, always laid out.
const el = (text, href = null) => ({ textContent: text, getAttribute: (n) => (n === 'href' ? href : null), matches: () => false, getClientRects: () => [1] });
const root = (list) => ({ querySelectorAll: (sel) => { assert.equal(sel, RECORDS); return list; } });
const rec = (list, i) => ({ idx: i, text: list[i].textContent, href: list[i].getAttribute('href'), before: list[i - 1]?.textContent || '', after: list[i + 1]?.textContent || '', top: 100 });

test('findRecord: same index and text', () => {
  const list = [el('a'), el('道'), el('b')];
  assert.equal(findRecord(root(list), rec(list, 1)), list[1]);
});

test('findRecord: the index moved, the text is unique', () => {
  const list = [el('Listen'), el('Lines'), el('constant'), el('道')];
  const r = rec(list, 2);
  const after = [el('x'), el('y'), ...list];
  assert.equal(findRecord(root(after), r), list[2]);
});

test('findRecord: a repeated character is chosen by its neighbours', () => {
  const list = [el('可'), el('道'), el('非'), el('常'), el('道'), el('名')];
  const r = rec(list, 4); // the second 道: before 常, after 名
  const moved = [el('new'), ...list];
  assert.equal(findRecord(root(moved), r), list[4]);
});

test('findRecord: a repeated character with no neighbour match gives null', () => {
  const list = [el('a'), el('道'), el('b'), el('c'), el('道'), el('d')];
  const r = { ...rec(list, 1), idx: 9, before: 'x', after: 'y' };
  assert.equal(findRecord(root(list), r), null);
});

test('findRecord: a target with no layout box is skipped', () => {
  const hidden = { ...el('Note'), getClientRects: () => [] };
  const list = [el('a'), hidden];
  assert.equal(findRecord(root(list), { idx: 1, text: 'Note', href: null, before: 'a', after: '', top: 0 }), null);
});

test('findRecord: href must match too', () => {
  const list = [el('Read', '#/h/1'), el('Read', '#/h/2')];
  assert.equal(findRecord(root(list), { idx: 5, text: 'Read', href: '#/h/2', before: '', after: '', top: 0 }), list[1]);
});

test('findRecord: no record or no root gives null', () => {
  assert.equal(findRecord(null, { idx: 0 }), null);
  assert.equal(findRecord(root([]), null), null);
});

test('waitLeft: what is left of 340 ms, none for keyboard or reduced motion', () => {
  assert.equal(waitLeft(1000, false, 1100, false), 240);
  assert.equal(waitLeft(1000, false, 1500, false), 0);
  assert.equal(waitLeft(1000, false, 1000, false), 340);
  assert.equal(waitLeft(1000, true, 1000, false), 0);
  assert.equal(waitLeft(1000, false, 1000, true), 0);
  assert.equal(waitLeft(null, false, 1000, false), 0);
});

test('makeReturns: Back from a page that a nested sheet link opened', () => {
  const r = makeReturns();
  const trail = { y: 300, rec: null, at: 10 };
  r.pop({ sheet: 2, trail, here: 300, hereAt: 10 }, '#/h/1'); // Back lands on the sheet entry that holds the trail
  assert.deepEqual(r.take('#/h/1', true), { rec: null, y: 300 }); // its hashchange routes
  r.pop(null, '#/h/1'); // the sheet's go(-2) lands on the page entry: same hash, no route
  assert.equal(r.take('#/h/1', true), null, 'taken once');
});

test('makeReturns: a hashchange that code dispatched never restores', () => {
  const r = makeReturns();
  r.pop({ trail: { y: 1, at: 1 } }, '#/');
  assert.equal(r.take('#/', false), null); // Cast again: new HashChangeEvent('hashchange'), no oldURL
});

test('makeReturns: a place left from a sheet step on one page is not used for another page', () => {
  const r = makeReturns();
  r.pop({ sheet: 1, trail: { y: 5, at: 1 } }, '#/search?q=x'); // Forward onto a stale sheet entry; the sheet steps back
  assert.equal(r.take('#/h/3', true), null); // the next route is a link to another page
});

test('makeReturns: a history step with nothing noted clears what waits', () => {
  const r = makeReturns();
  r.pop({ trail: { y: 5, at: 1 } }, '#/about');
  r.pop({ sheet: 1 }, '#/about');
  assert.equal(r.take('#/about', true), null);
});

test('returnPlace: the link left by, unless the reader scrolled on after coming back', () => {
  const rec = { idx: 3, text: 'L' };
  assert.deepEqual(returnPlace({ trail: { y: 900, rec, at: 100 }, here: 900, hereAt: 100 }), { rec, y: 900 });
  assert.deepEqual(returnPlace({ trail: { y: 900, rec, at: 100 }, here: 4000, hereAt: 200 }), { rec: null, y: 4000 }, 'scrolled on, then left by Back');
  assert.deepEqual(returnPlace({ here: 120, hereAt: 5 }), { rec: null, y: 120 }, 'left by code (Cast again) or a gesture');
  assert.equal(returnPlace({ sheet: 1 }), null);
  assert.equal(returnPlace(null), null);
});

// A fake link: its attributes and the URL parts a browser gives an <a>.
const link = (href, { target = '', download = false, base = 'https://app.example/' } = {}) => {
  const u = new URL(href, base);
  return { getAttribute: (n) => (n === 'href' ? href : n === 'target' ? target || null : null), hasAttribute: (n) => n === 'download' && download,
    protocol: u.protocol, origin: u.origin, pathname: u.pathname, search: u.search };
};
const here = { hash: '#/h/1', origin: 'https://app.example', pathname: '/', search: '' };

test('leaves: an in-app link to another page leaves; the page already shown (a second tap) does not', () => {
  assert.equal(leaves(link('#/h/2'), here), true);
  assert.equal(leaves(link('#/h/1'), here), false);
  assert.equal(leaves(link('#/'), { ...here, hash: '' }), false);
  assert.equal(leaves(link('#section'), here), false, 'a section on the same page');
});

test('leaves: new tabs, downloads, and other schemes stay; another page or site in this tab leaves', () => {
  assert.equal(leaves(link('#/h/2', { target: '_blank' }), here), false);
  assert.equal(leaves(link('journal.json', { download: true }), here), false);
  assert.equal(leaves(link('mailto:a@b.example'), here), false);
  assert.equal(leaves(link('/atlas/'), here), true);
  assert.equal(leaves(link('https://other.example/'), here), true);
  assert.equal(leaves(link('/?q=1'), here), true);
});

test('placeOnLoad: the scroll noted in this entry, or null', () => {
  assert.equal(placeOnLoad({ here: 3000, sheet: 1 }), 3000);
  assert.equal(placeOnLoad({ here: 0 }), 0);
  assert.equal(placeOnLoad({ trail: { y: 1 } }), null);
  assert.equal(placeOnLoad(null), null);
});

test('returnPlace: a hide with no scroll since the link left keeps the link (notePlace writes nothing then)', () => {
  const rec = { idx: 3, text: 'L' };
  // leave() wrote trail and here together; a later hide at the same scroll does not write again.
  assert.deepEqual(returnPlace({ trail: { y: 900, rec, at: 100 }, here: 900, hereAt: 100 }), { rec, y: 900 });
});

test('buildSha: a commit from build.json, or nothing', async () => {
  const { buildSha } = await import('../../app/js/core/build-stamp.js');
  assert.equal(buildSha({ sha: 'fa2e93b0123456789abcdef0123456789abcdef0' }), 'fa2e93b0123456789abcdef0123456789abcdef0');
  assert.equal(buildSha({ sha: 'abc1234' }), 'abc1234');
  assert.equal(buildSha({ sha: 'main' }), null);
  assert.equal(buildSha({ sha: '<script>' }), null);
  assert.equal(buildSha(null), null);
});
