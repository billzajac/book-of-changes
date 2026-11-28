import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exampleLine, exampleCast } from '../app/js/text/cast-examples.js';

// Hand-counted heaps: left, right, held, left remainder, right remainder, aside, rest.
const nineAside = [24, 25, 1, 4, 4, 9, 40];
const fiveAside = [23, 26, 1, 3, 1, 5, 44];
const fromForty = [20, 20, 1, 4, 3, 8, 32];
const fromFortyFour = [21, 23, 1, 1, 2, 4, 40];
const changes = {
  6: [nineAside, fromForty, [16, 16, 1, 4, 3, 8, 24]],
  7: [nineAside, fromForty, [17, 15, 1, 1, 2, 4, 28]],
  8: [fiveAside, fromFortyFour, fromForty],
  9: [fiveAside, fromFortyFour, [21, 19, 1, 1, 2, 4, 36]],
};
const tosses = { 6: [2, 2, 2], 7: [3, 2, 2], 8: [3, 2, 3], 9: [3, 3, 3] };

for (const value of [6, 7, 8, 9]) {
  test(`yarrow example ${value} carries the counted remainder through all three changes`, () => {
    const expected = changes[value].map(([left, right, hung, remL, remR, aside, rest]) =>
      ({ left, right, hung, remL, remR, aside, rest }));
    assert.deepEqual(exampleLine('yarrow', value), { method: 'yarrow', value, changes: expected });
  });

  test(`three-coin example ${value} shows a toss that adds to that value`, () => {
    assert.deepEqual(exampleLine('coins', value), { method: 'coins', value, coins: tosses[value] });
  });
}

for (const method of ['yarrow', 'coins']) {
  test(`the full ${method} example builds 64 bottom-up and changes lines 1 and 4 to reach 41`, () => {
    const cast = exampleCast(method);
    assert.deepEqual(cast?.lines.map((line) => line.value), [6, 7, 8, 9, 8, 7]);
    assert.ok(cast.lines.every((line) => line.method === method));
    assert.deepEqual(cast.reading, { primary: 64, relating: 41, moving: [1, 4] });
  });
}
