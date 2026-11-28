// Fixed draws for practice. The same casting functions count a real cast and a worked example.
import { coinLine, yarrowLine } from './cast.js';
import { readCast } from './hexagram.js';

const DRAWS = {
  // Each pair feeds one division of the stalks. The three coin draws select backs (0) or faces (1).
  6: { yarrow: [23, 23, 19, 19, 15, 15], coins: [0, 0, 0] },
  7: { yarrow: [23, 23, 19, 19, 16, 16], coins: [1, 0, 0] },
  8: { yarrow: [22, 22, 20, 20, 19, 19], coins: [1, 0, 1] },
  9: { yarrow: [22, 22, 20, 20, 20, 20], coins: [1, 1, 1] },
};

export function exampleLine(method, value) {
  const draws = DRAWS[value][method];
  let index = 0;
  const rng = (buffer) => {
    if (index === draws.length) throw new RangeError('Example has run out of draws');
    buffer[0] = draws[index++];
    return buffer;
  };
  return method === 'coins' ? coinLine(rng) : yarrowLine(rng);
}

export function exampleCast(method) {
  const lines = [6, 7, 8, 9, 8, 7].map((value) => exampleLine(method, value));
  return { lines, reading: readCast(lines.map((line) => line.value)) };
}
