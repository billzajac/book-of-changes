// The "why?" sheets of the Trigrams, Hexagram, and Cast pages (Task D fills them). Shape: see explain.js.
// Quotes are from the Ten Wings (繫辭, 說卦); the English is ours, in the style of docs/translation-style.md.
import { TRIGRAM_LINES } from './hexagram.js';

/** The stroke count of a trigram, bottom line first: a firm line is 1 stroke, an open line 2 (繫辭下 ch. 3: 陽卦奇，陰卦偶). Pure. */
export function strokeCount(name) {
  const parts = TRIGRAM_LINES[name].map((b) => (b ? 1 : 2));
  const total = parts.reduce((a, b) => a + b, 0);
  return { parts, total, odd: total % 2 === 1 };
}

export const EXPLAIN = {
  family: {
    title: 'Why a family',
    body: [
      'The eight trigrams are not eight separate things. They come from two. The pure parents are 乾 (father) and 坤 (mother).',
      '乾 has three firm lines. 坤 has three open lines. Each of the six children has both kinds, in one mix.',
      'A child has one line of one parent’s kind, and two lines of the other parent’s kind. The 說卦 counts this as a “seeking” (索). The first seeking gives the eldest child, the second the middle child, the third the youngest.',
      'A figure grows from the bottom. So the first seeking puts the one different line at the bottom. The second puts it in the middle. The third puts it at the top.',
      'Which parent’s kind is the child? The 繫辭 says: 陽卦多陰，陰卦多陽. “Firm trigrams have more open lines. Open trigrams have more firm lines.”',
      'It gives the reason: 陽一君而二民. “The firm one has one ruler and two subjects.” One way to read this: the line that is alone rules the figure. One firm line among open lines makes a son.',
      'You can also count strokes. A firm line is one stroke. An open line is two strokes. 震 is 1 + 2 + 2 = 5, an odd number. Every son has 5. Every daughter has 4, an even number.',
      'The 繫辭 says the same: 陽卦奇，陰卦偶. “A firm trigram is odd. An open trigram is even.” This counting is one way to read the rule. It is not in the text itself.',
      'Why a family at all? It says that all eight come from two. The Master asks: 乾坤，其易之門邪. “Are 乾 and 坤 the gate of the Changes?” These two are hexagrams 1 and 2.',
      'A family is also a way to say that every trigram is a mix of firm and open. Only the mix changes. The place of the different line is the child’s place in the order.',
    ],
    more: { href: '#/about?s=trigrams', text: 'The trigrams' },
  },
};
