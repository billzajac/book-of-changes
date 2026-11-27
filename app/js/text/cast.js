// Casting: the yarrow-stalk method (大衍之數, from the 繫辭上 9) and the three-coin method.
// Secure randomness; faithful counting. Each cast returns the full record, so the view can animate it.

const TWO32 = 2 ** 32;
const cryptoFill = (arr) => globalThis.crypto.getRandomValues(arr);

/** Unbiased integer in [0, maxExclusive) by rejection sampling over Uint32. */
export function randInt(maxExclusive, rng = cryptoFill) {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > TWO32) throw new RangeError('maxExclusive out of range');
  const limit = TWO32 - (TWO32 % maxExclusive);
  const buf = new Uint32Array(1);
  for (;;) {
    rng(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

/**
 * One change (變) of the yarrow method on `count` stalks:
 * divide into two heaps (near the middle, as a hand does); take one stalk from the right heap and hang it between the fingers;
 * count each heap by fours; the remainder of each (1–4, never 0) is set aside with the hung stalk.
 * Returns { left, right, hung: 1, remL, remR, aside, rest }.
 */
export function yarrowChange(count, rng = cryptoFill) {
  // Both heaps keep at least one stalk after one is hung from the right: left 1 … count-2, right 2 … count-1.
  // A hand divides near the middle, not anywhere with equal chance: the sum of two uniform draws gives that peak.
  // With it the exact odds are 1.01 / 4.98 / 7.02 / 3.00 in 16 (the classical 1 / 5 / 7 / 3); a flat split
  // over-weights the edge cases (0.83 / 4.62 / 7.17 / 3.38). See tests/hexagram.test.js.
  const n = count - 2;
  const left = 1 + Math.floor((randInt(n, rng) + randInt(n, rng)) / 2);
  const right = count - left;
  const r = right - 1; // one stalk hung between the fingers
  const remL = left % 4 || 4;
  const remR = r % 4 || 4;
  const aside = 1 + remL + remR;
  return { left, right, hung: 1, remL, remR, aside, rest: count - aside };
}

/** One line by yarrow: 49 stalks, three changes. Rest 24/28/32/36 → 6/7/8/9 (rest ÷ 4). */
export function yarrowLine(rng = cryptoFill) {
  const changes = [];
  let n = 49;
  for (let i = 0; i < 3; i++) {
    const c = yarrowChange(n, rng);
    changes.push(c);
    n = c.rest;
  }
  const value = n / 4;
  if (![6, 7, 8, 9].includes(value)) throw new Error(`impossible rest ${n}`);
  return { method: 'yarrow', changes, value };
}

/** One line by three coins: heads count 3, tails 2. Sum 6/7/8/9. */
export function coinLine(rng = cryptoFill) {
  const coins = [randInt(2, rng), randInt(2, rng), randInt(2, rng)].map((x) => (x ? 3 : 2));
  return { method: 'coins', coins, value: coins.reduce((a, b) => a + b, 0) };
}

/** Six lines, bottom → top. */
export function castHexagram(method = 'yarrow', rng = cryptoFill) {
  const one = method === 'coins' ? coinLine : yarrowLine;
  const lines = [];
  for (let i = 0; i < 6; i++) lines.push(one(rng));
  return { method, lines, values: lines.map((l) => l.value) };
}

// The chance of each value. Yarrow is uneven: an old open line (6) is rare; coins make 6 and 9 equal.
export const ODDS = {
  yarrow: { 6: 1 / 16, 7: 5 / 16, 8: 7 / 16, 9: 3 / 16 },
  coins: { 6: 1 / 8, 7: 3 / 8, 8: 3 / 8, 9: 1 / 8 },
};
