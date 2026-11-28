import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { numberOf, bitsOf, opposite, inverse, nuclear, readCast, parseLabel, TRIGRAM_LINES } from '../app/js/text/hexagram.js';
import { yarrowChange, yarrowLine, coinLine, castHexagram, ODDS } from '../app/js/text/cast.js';

const zh = JSON.parse(readFileSync(new URL('../sources/zhouyi.json', import.meta.url)));

test('the King Wen table agrees with the source trigrams for all 64', () => {
  for (const h of zh) {
    const bits = [...TRIGRAM_LINES[h.lower], ...TRIGRAM_LINES[h.upper]];
    assert.equal(numberOf(bits), h.n, `hexagram ${h.n} ${h.name}`);
    assert.deepEqual(bitsOf(h.n), bits);
  }
});

test('relations: known pairs', () => {
  assert.equal(opposite(1), 2);
  assert.equal(opposite(63), 64);
  assert.equal(inverse(11), 12); // 泰 upside down is 否
  assert.equal(inverse(41), 42); // 損 / 益
  assert.equal(inverse(1), 1);
  assert.equal(nuclear(1), 1);
  assert.equal(nuclear(63), 64);
  assert.equal(nuclear(64), 63);
});

test('readCast: moving lines change; no moving line → no relating figure', () => {
  assert.deepEqual(readCast([7, 7, 7, 7, 7, 7]), { primary: 1, relating: null, moving: [] });
  assert.deepEqual(readCast([9, 7, 7, 7, 7, 7]), { primary: 1, relating: 44, moving: [1] });
  assert.deepEqual(readCast([6, 6, 6, 6, 6, 6]), { primary: 2, relating: 1, moving: [1, 2, 3, 4, 5, 6] });
  assert.throws(() => readCast([5, 7, 7, 7, 7, 7]));
});

test('parseLabel', () => {
  assert.deepEqual(parseLabel('初九'), { pos: 1, firm: true });
  assert.deepEqual(parseLabel('六二'), { pos: 2, firm: false });
  assert.deepEqual(parseLabel('上六'), { pos: 6, firm: false });
  assert.deepEqual(parseLabel('用九'), { pos: 7, firm: true });
});

// A seeded generator for repeatable tests.
function seeded(seed) {
  let s = seed >>> 0;
  return (buf) => { for (let i = 0; i < buf.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; buf[i] = s >>> 0; } return buf; };
}

test('yarrow: each change sets aside the counts the method allows', () => {
  const rng = seeded(7);
  for (let k = 0; k < 2000; k++) {
    const first = yarrowChange(49, rng);
    assert.ok([5, 9].includes(first.aside), `first ${first.aside}`);
    assert.ok(first.left >= 1 && first.right >= 2, 'the right heap keeps a stalk after hanging one');
    for (const c of [first]) assert.ok(c.remL <= c.left && c.remR <= c.right - 1, 'remainders exist in the heaps');
    const second = yarrowChange(first.rest, rng);
    assert.ok([4, 8].includes(second.aside), `second ${second.aside}`);
    const third = yarrowChange(second.rest, rng);
    assert.ok([4, 8].includes(third.aside));
  }
});

test('yarrow and coin odds are close to the classical values', () => {
  const rng = seeded(12345);
  for (const [method, fn] of [['yarrow', yarrowLine], ['coins', coinLine]]) {
    const N = 40000;
    const count = { 6: 0, 7: 0, 8: 0, 9: 0 };
    for (let i = 0; i < N; i++) count[fn(rng).value]++;
    for (const v of [6, 7, 8, 9]) {
      const p = count[v] / N;
      assert.ok(Math.abs(p - ODDS[method][v]) < 0.02, `${method} ${v}: ${p.toFixed(3)} vs ${ODDS[method][v]}`);
    }
  }
});

test('castHexagram gives six values', () => {
  const c = castHexagram('yarrow', seeded(3));
  assert.equal(c.values.length, 6);
  assert.ok(readCast(c.values).primary >= 1);
});

test('family line: a child differs from its parent kind in one place, and the place gives the order', async () => {
  const { familyLine, TRIGRAMS } = await import('../app/js/text/hexagram.js');
  assert.equal(familyLine('乾'), null);
  assert.equal(familyLine('坤'), null);
  const want = { 震: ['乾', 1], 坎: ['乾', 2], 艮: ['乾', 3], 巽: ['坤', 1], 離: ['坤', 2], 兌: ['坤', 3] };
  const order = ['eldest', 'middle', 'youngest'];
  for (const [name, [parent, pos]] of Object.entries(want)) {
    assert.deepEqual(familyLine(name), { parent, pos }, name);
    // The role word in TRIGRAMS agrees: the place gives the order, the parent kind gives son or daughter.
    assert.equal(TRIGRAMS[name].family, `${order[pos - 1]} ${parent === '乾' ? 'son' : 'daughter'}`, name);
  }
});

test('family clauses are quoted exactly from the 說卦', async () => {
  const { FAMILY_CLAUSES } = await import('../app/js/text/hexagram.js');
  const src = readFileSync(new URL('../sources/tenwings/說卦.txt', import.meta.url), 'utf8');
  for (const [k, c] of Object.entries(FAMILY_CLAUSES)) assert.ok(src.includes(c.zh), k);
});
