// Binary and logic on the About page: the bit operations the page shows agree with the relations in
// hexagram.js for all 64 figures, and the algebra the page states holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bitsOf, numberOf, opposite, inverse, nuclear, readCast, trigramsOf, TRIGRAM_LINES } from '../app/js/text/hexagram.js';
import { binaryOf, bitsOfValue, notBits, reverseBits, xorBits, nuclearBits, castValues, allFigures, GROW_STEPS } from '../app/js/text/story.js';
import { binarySection } from '../app/js/views/about-binary.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

const ALL = Array.from({ length: 64 }, (_, i) => i + 1);
const MASKS = Array.from({ length: 64 }, (_, m) => bitsOfValue(m));

test('value ↔ bits: 0–63 and back, as binaryOf reads them', () => {
  for (let v = 0; v < 64; v++) assert.equal(binaryOf(bitsOfValue(v)).value, v);
  assert.equal(numberOf(bitsOfValue(0)), 2); // 坤
  assert.equal(numberOf(bitsOfValue(63)), 1); // 乾
  for (const n of ALL) assert.deepEqual(bitsOfValue(binaryOf(bitsOf(n)).value), bitsOf(n));
});

test('Opposite 錯 is NOT every bit, for all 64', () => {
  for (const n of ALL) {
    assert.equal(numberOf(notBits(bitsOf(n))), opposite(n), `hexagram ${n}`);
    assert.equal(binaryOf(notBits(bitsOf(n))).value, 63 - binaryOf(bitsOf(n)).value);
  }
});

test('Inverse 綜 is the six bits in reverse order, for all 64', () => {
  for (const n of ALL) assert.equal(numberOf(reverseBits(bitsOf(n))), inverse(n), `hexagram ${n}`);
});

test('Nuclear 互 is bits 2–4 and 3–5, for all 64', () => {
  for (const n of ALL) assert.equal(numberOf(nuclearBits(bitsOf(n))), nuclear(n), `hexagram ${n}`);
});

test('Becomes 之 is XOR with the moving-line mask, for all 64 figures and all 64 masks', () => {
  for (const n of ALL) {
    for (const mask of MASKS) {
      const cast = readCast(castValues(bitsOf(n), mask));
      assert.equal(cast.primary, n);
      const moving = mask.flatMap((b, i) => (b ? [i + 1] : []));
      assert.deepEqual(cast.moving, moving);
      if (moving.length) assert.equal(cast.relating, numberOf(xorBits(bitsOf(n), mask)), `hexagram ${n}, mask ${mask.join('')}`);
      else assert.equal(cast.relating, null);
    }
  }
  // The Zuozhuan's 遇觀之否: line 4 of 觀 (20) moves, and it goes to 否 (12).
  assert.equal(numberOf(xorBits(bitsOf(20), [0, 0, 0, 1, 0, 0])), 12);
});

test('the algebra: NOT NOT x = x, reverse(reverse x) = x, NOT and reverse commute, x XOR m XOR m = x', () => {
  for (const n of ALL) {
    const x = bitsOf(n);
    assert.deepEqual(notBits(notBits(x)), x);
    assert.deepEqual(reverseBits(reverseBits(x)), x);
    assert.deepEqual(notBits(reverseBits(x)), reverseBits(notBits(x)));
    assert.equal(opposite(opposite(n)), n);
    assert.equal(inverse(inverse(n)), n);
    assert.equal(opposite(inverse(n)), inverse(opposite(n)));
    for (const m of MASKS) assert.deepEqual(xorBits(xorBits(x, m), m), x);
  }
});

test('trigrams are the bottom and top three bits; the eight trigrams are all 3-bit numbers', () => {
  for (const n of ALL) {
    const b = bitsOf(n);
    const t = trigramsOf(n);
    assert.deepEqual(TRIGRAM_LINES[t.lower], b.slice(0, 3));
    assert.deepEqual(TRIGRAM_LINES[t.upper], b.slice(3));
  }
  const tri = new Set(Object.values(TRIGRAM_LINES).map((b) => binaryOf(b).value));
  assert.deepEqual([...tri].sort((a, c) => a - c), [0, 1, 2, 3, 4, 5, 6, 7]);
});

test('the big picture grows 2, 4, 8, 64', () => {
  assert.deepEqual(GROW_STEPS.map((s) => allFigures(s.lines).length), [2, 4, 8, 64]);
  assert.deepEqual(new Set(allFigures(6).map((b) => numberOf(b))).size, 64);
  assert.deepEqual(allFigures(6).map((b) => binaryOf(b).value), Array.from({ length: 64 }, (_, v) => v));
  assert.ok(GROW_STEPS.every((s) => s.zh && s.title && s.text));
});

// The section itself (views/about-binary.js), in the fake browser.

const INDEX = { 1: { en: 'Sky Moving' }, 2: { en: 'Earth Yielding' }, 39: { en: 'Limping' }, 63: { en: 'Already Across' }, 64: { en: 'Not Yet Across' } };
const cls = (e, c) => (e.getAttribute?.('class') || '').split(' ').includes(c);
function section() {
  const b = fakeBrowser({ hash: '#/about' });
  document.createDocumentFragment = () => document.createElement('fragment');
  const root = binarySection(INDEX);
  b.document.body.append(root);
  const all = () => elements(root);
  return { b, root, find: (c) => all().find((e) => cls(e, c)), findAll: (c) => all().filter((e) => cls(e, c)) };
}
const href = (p, c) => elements(p.find(c)).find((e) => e.tagName === 'A')?.getAttribute('href');

test('the binary figure: a tap on a line changes the number and the hexagram', () => {
  const p = section();
  try {
    assert.equal(p.root.getAttribute('id'), 'binary');
    const lines = () => p.findAll('lz-line');
    assert.equal(lines().length, 6);
    assert.equal(p.find('lz-bits').textContent, '101010');
    assert.equal(href(p, 'lz-link'), '#/h/63');
    lines()[0].click(); // the bottom line: firm → open; water over mountain
    assert.equal(p.find('lz-bits').textContent, '001010');
    assert.equal(p.find('lz-value').textContent, '= 10');
    assert.equal(href(p, 'lz-link'), '#/h/39');
  } finally { p.b.restore(); }
});

test('the operator rows follow the figure; a grid cell chooses the figure', () => {
  const p = section();
  try {
    const row = (k) => p.find(`op-${k}`);
    const link = (k) => elements(row(k)).filter((e) => e.tagName === 'A').map((e) => e.getAttribute('href')).find((x) => x?.startsWith('#/h/'));
    // 101010 is 63: its opposite and inverse are 64; line 4 moving gives 49; its nuclear is 64.
    assert.equal(link('opposite'), `#/h/${opposite(63)}`);
    assert.equal(link('inverse'), `#/h/${inverse(63)}`);
    assert.equal(link('becomes'), '#/h/49');
    assert.equal(link('nuclear'), `#/h/${nuclear(63)}`);
    // No moving line: no second figure.
    p.findAll('mask-btn')[3].click();
    assert.equal(link('becomes'), undefined);
    // Cell 63 is 乾: its own inverse, opposite 坤.
    p.findAll('bin-cell')[63].click();
    assert.equal(p.find('lz-bits').textContent, '111111');
    assert.equal(link('opposite'), '#/h/2');
    assert.equal(link('inverse'), '#/h/1');
    const lit = p.findAll('bin-cell').flatMap((c, v) => (cls(c, 'cur') || cls(c, 'opp') || cls(c, 'inv') ? [v] : []));
    assert.deepEqual(lit, [0, 63]);
  } finally { p.b.restore(); }
});
