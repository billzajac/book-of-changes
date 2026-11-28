// The About page's story cards (app/js/views/about-story.js): each tap shows what it says it shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storyCards } from '../app/js/views/about-story.js';
import { YI_STEPS, NAMES, PEOPLE } from '../app/js/text/story.js';
import { h } from '../app/js/core/ui.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

const INDEX = { 1: { en: 'Sky Moving' }, 2: { en: 'Earth Yielding' }, 63: { en: 'Already Across' }, 64: { en: 'Not Yet Across' } };
const cls = (e, c) => (e.getAttribute?.('class') || '').split(' ').includes(c);

function page() {
  const b = fakeBrowser({ hash: '#/about' });
  const root = h('div', {}, ...storyCards(INDEX));
  b.document.body.append(root);
  const all = () => elements(root);
  return { b, root, all, find: (c) => all().find((e) => cls(e, c)), findAll: (c) => all().filter((e) => cls(e, c)) };
}

test('six cards; the faint characters are hidden from screen readers', () => {
  const p = page();
  try {
    assert.equal(p.findAll('story-card').length, 6);
    assert.ok(p.findAll('ghost').every((g) => g.getAttribute('aria-hidden') === 'true'));
  } finally { p.b.restore(); }
});

test('a name chip says what that name means', () => {
  const p = page();
  try {
    assert.equal(p.find('name-text').textContent, NAMES[0].text);
    const chips = p.findAll('name-chip');
    chips[2].click();
    assert.equal(p.find('name-text').textContent, NAMES[2].text);
    assert.equal(chips[2].getAttribute('aria-pressed'), 'true');
    assert.equal(chips[0].getAttribute('aria-pressed'), 'false');
  } finally { p.b.restore(); }
});

test('tapping 易 walks the steps and starts again', () => {
  const p = page();
  try {
    const btn = p.find('yi-glyph');
    for (const step of [...YI_STEPS, YI_STEPS[0]]) {
      btn.click();
      assert.match(p.find('yi-text').textContent, new RegExp(`^${step.title}`));
    }
  } finally { p.b.restore(); }
});

test('a timeline row opens its detail', () => {
  const p = page();
  try {
    const row = p.findAll('tl-row')[0];
    const more = row.parentNode.childNodes.find((e) => cls(e, 'tl-more'));
    assert.equal(row.getAttribute('aria-expanded'), 'false');
    assert.ok((more.getAttribute('hidden') != null));
    row.click();
    assert.equal(row.getAttribute('aria-expanded'), 'true');
    assert.equal((more.getAttribute('hidden') != null), false);
    row.click();
    assert.ok((more.getAttribute('hidden') != null));
  } finally { p.b.restore(); }
});

test('a person opens to their story', () => {
  const p = page();
  try {
    const who = p.findAll('person')[2];
    const story = who.parentNode.childNodes.find((e) => cls(e, 'person-story'));
    assert.ok(story.textContent.includes(PEOPLE[2].story));
    assert.equal(who.getAttribute('aria-expanded'), 'false');
    assert.ok((story.getAttribute('hidden') != null));
    who.click();
    assert.equal(who.getAttribute('aria-expanded'), 'true');
    assert.equal((story.getAttribute('hidden') != null), false);
    who.click();
    assert.ok((story.getAttribute('hidden') != null));
    assert.equal(p.all().filter((e) => e.tagName === 'IMG' && e.getAttribute('loading') !== 'lazy').length, 0);
  } finally { p.b.restore(); }
});

test('the binary figure: a tap on a line changes the number and the hexagram', () => {
  const p = page();
  try {
    const lines = () => p.findAll('lz-line');
    assert.equal(lines().length, 6);
    assert.equal(p.find('lz-bits').textContent, '101010');
    assert.equal(p.find('lz-link').getAttribute('href'), '#/h/63');
    lines()[0].click(); // the bottom line: firm → open; water over mountain
    assert.equal(p.find('lz-bits').textContent, '001010');
    assert.equal(p.find('lz-value').textContent, '= 10');
    assert.equal(p.find('lz-link').getAttribute('href'), '#/h/39');
  } finally { p.b.restore(); }
});
