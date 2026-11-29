// The How page's arithmetic: where the numbers of the yarrow method come from, and what a moving line makes.
// The page's own functions (views/how-why.js) are checked against the casting code (text/cast.js, hexagram.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yarrowChange, yarrowLine, ODDS } from '../app/js/text/cast.js';
import { readCast, bitsOf } from '../app/js/text/hexagram.js';
import { changeOf, PATHS, oddsFromPaths, becomesOf, lineValue } from '../app/js/views/how-why.js';
import { EXPLAIN } from '../app/js/text/explain.js';
import { fakeBrowser } from './core/helpers/fake-browser.js';

// An rng that gives the same draw twice: yarrowChange then divides at left = 1 + x.
const fixed = (x) => (buf) => { buf[0] = x; return buf; };
const rngFor = (left) => fixed(left - 1);

test('every split of 49, 44, and 40 stalks: changeOf is yarrowChange, and the set-aside is 5 or 9, then 4 or 8', () => {
  for (const [count, allowed] of [[49, [5, 9]], [44, [4, 8]], [40, [4, 8]], [36, [4, 8]], [32, [4, 8]]]) {
    for (let left = 1; left <= count - 2; left++) {
      const real = yarrowChange(count, rngFor(left));
      assert.equal(real.left, left, `${count}/${left}: the test divides where it says`);
      const mine = changeOf(count, left);
      for (const k of ['left', 'right', 'remL', 'remR', 'aside', 'rest']) assert.equal(mine[k], real[k], `${count}/${left} ${k}`);
      assert.ok(allowed.includes(real.aside), `${count}/${left}: set aside ${real.aside}`);
      assert.equal(mine.small, real.aside === allowed[0]);
    }
  }
});

test('the two heaps hold 48, 43, or 39 stalks after the hang: the remainders add to 4 or 8, then 3 or 7', () => {
  for (const [total, sums] of [[48, [4, 8]], [43, [3, 7]], [39, [3, 7]]]) {
    for (let a = 1; a < total; a++) {
      const b = total - a;
      const sum = (a % 4 || 4) + (b % 4 || 4);
      assert.ok(sums.includes(sum), `${a}+${b}: ${sum}`);
    }
  }
});

test('first change: 3 splits in 4 give 5 (pairs of remainders that are equally likely)', () => {
  const pairs = [];
  for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) if ((a + b) % 4 === 0) pairs.push(a + b);
  assert.deepEqual(pairs.sort(), [4, 4, 4, 8]);
  const later = [];
  for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) if ((a + b) % 4 === 3) later.push(a + b);
  assert.deepEqual(later.sort(), [3, 3, 7, 7]);
});

test('the eight paths leave 36, 32, 28, 24 stalks; ÷ 4 is the line; the 3 and 2 counts add to the same line', () => {
  assert.equal(PATHS.length, 8);
  assert.deepEqual([...new Set(PATHS.map((p) => p.left))].sort((a, b) => a - b), [24, 28, 32, 36]);
  for (const p of PATHS) {
    assert.equal(49 - p.asides.reduce((a, b) => a + b, 0), p.left);
    assert.equal(p.left / 4, p.value);
    assert.equal(p.counts.reduce((a, b) => a + b, 0), p.value, p.asides.join('·'));
    assert.deepEqual(p.counts, p.asides.map((a) => ({ 5: 3, 4: 3, 9: 2, 8: 2 })[a]));
  }
});

test('the shortcut is the coin rule: every face-3, back-2 toss equals a path value, with the same count of ways', () => {
  const tosses = [];
  for (const a of [2, 3]) for (const b of [2, 3]) for (const c of [2, 3]) tosses.push(a + b + c);
  const ways = (v) => tosses.filter((x) => x === v).length;
  assert.deepEqual([6, 7, 8, 9].map(ways), [1, 3, 3, 1]);
  assert.deepEqual([...new Set(PATHS.map((p) => p.value))].sort(), [6, 7, 8, 9]);
  // the paths of one value: how many small/large combinations give it (not the chance)
  const paths = (v) => PATHS.filter((p) => p.value === v).length;
  assert.deepEqual([6, 7, 8, 9].map(paths), [1, 3, 3, 1]);
});

test('the odds from the eight paths equal ODDS.yarrow, exactly', () => {
  const odds = oddsFromPaths();
  for (const v of [6, 7, 8, 9]) assert.equal(odds[v], ODDS.yarrow[v], `value ${v}`);
  assert.equal(PATHS.reduce((a, p) => a + p.sixteenths, 0), 16);
  assert.equal(odds[9], 3 / 4 * 1 / 2 * 1 / 2);
  assert.equal(odds[6], 1 / 4 * 1 / 2 * 1 / 2);
});

test('a real yarrow line takes one of the eight paths', () => {
  let n = 0;
  const rng = (buf) => { buf[0] = (n++ * 2654435761) >>> 0; return buf; };
  for (let i = 0; i < 200; i++) {
    const line = yarrowLine(rng);
    const key = line.changes.map((c) => c.aside).join('·');
    assert.ok(PATHS.some((p) => p.asides.join('·') === key), key);
  }
});

test('what a figure becomes: XOR with the moving lines, for every figure and every set of moving lines', () => {
  for (let n = 1; n <= 64; n++) {
    const bits = bitsOf(n);
    for (let mask = 0; mask < 64; mask++) {
      const moving = new Set([1, 2, 3, 4, 5, 6].filter((p) => mask & (1 << (p - 1))));
      const values = bits.map((b, i) => lineValue(b, moving.has(i + 1)));
      const read = readCast(values);
      assert.equal(read.primary, n);
      assert.equal(becomesOf(n, moving), read.relating, `${n} mask ${mask}`);
      if (moving.size) assert.equal(becomesOf(becomesOf(n, moving), moving), n, 'x XOR m XOR m = x');
    }
  }
});

test('the Zuozhuan cast: 觀 (20) with line 4 moving becomes 否 (12)', () => {
  assert.equal(becomesOf(20, new Set([4])), 12);
  assert.equal(becomesOf(20, new Set()), null);
});

test('line values: firm 7 or 9, open 8 or 6', () => {
  assert.deepEqual([lineValue(1, false), lineValue(1, true), lineValue(0, false), lineValue(0, true)], [7, 9, 8, 6]);
});

test('the why sheets say the numbers the code computes', () => {
  const text = (k) => EXPLAIN[k].body.join(' ');
  assert.match(text('yarrow-why'), /36, 32, 28, or 24/);
  assert.match(text('yarrow-why'), /49 − 5 − 4 − 4 = 36/);
  assert.match(text('yarrow-why'), /49 − 9 − 8 − 8 = 24/);
  assert.match(text('odds'), /1, 3, 3, 1 in 8/);
  assert.match(text('odds'), /1, 5, 7, 3 in 16/);
  assert.equal(ODDS.yarrow[6] + ODDS.yarrow[9], ODDS.coins[6] + ODDS.coins[9], 'both methods move 1 line in 4');
  assert.match(text('odds'), /1 time in 4/);
});

test('the walkthrough captions count the set-aside and end on both readings', (t) => {
  const browser = fakeBrowser({ hash: '#/how' });
  t.after(browser.restore);
  return import('../app/js/views/how-demo.js').then(({ howDemo }) => {
    const view = howDemo();
    browser.document.body.append(view);
    const button = (label) => view.querySelectorAll('button').find((el) => el.textContent === label);
    const status = () => view.querySelector('.demo-status').textContent;
    const captions = [status()];
    for (let i = 0; i < 20; i++) {
      const next = button('Next step');
      if (next.getAttribute('aria-disabled') === 'true') break;
      next.onclick();
      captions.push(status());
    }
    const asides = captions.filter((c) => /set-aside, counted as/.test(c));
    assert.equal(asides.length, 3);
    assert.match(asides[0], /Set aside 1 \+ \d \+ \d = [59] stalks: a (small|large) set-aside, counted as [32]\./);
    assert.match(captions.at(-1), /\d+ ÷ 4 = 6/);
    assert.match(captions.at(-1), /2 \+ 2 \+ 2 = 6/);
    assert.ok(view.querySelectorAll('.demo-sum').length === 2, 'both readings are drawn');
  });
});

test('old and young: the value is 6 plus the small changes, firm when that number is odd, old when all three agree', () => {
  for (const p of PATHS) {
    const smalls = p.counts.filter((c) => c === 3).length;
    assert.equal(p.value, 6 + smalls, p.asides.join(','));
    assert.equal(p.counts.reduce((a, b) => a + b, 0), p.value);
    const firm = p.value % 2 === 1;
    assert.equal(firm, smalls % 2 === 1, 'firm is the XOR of the three bits');
    assert.equal(p.value === 6 || p.value === 9, smalls === 0 || smalls === 3, 'old when all three agree');
  }
  assert.equal(216, 6 * 9 * 4); // 乾之策 (繫辭上 9): six lines of 36 stalks
  assert.equal(144, 6 * 6 * 4); // 坤之策: six lines of 24
});
