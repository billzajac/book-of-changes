// The "why?" sheets that point into the About page. Shape: see explain.js.
export const EXPLAIN = {
  'big-picture': {
    title: 'The book in one picture',
    body: [
      'Everything starts with one line. A line is firm or open: two kinds.',
      'Two lines give four figures, and three lines give eight: the trigrams. Put one trigram on top of another, and there are 8 × 8 = 64 hexagrams.',
      'The Great Commentary says it this way: 易有太極，是生兩儀，兩儀生四象，四象生八卦. “Change has the great ridgepole. It gives birth to the two forms; the two forms give birth to the four images; the four images give birth to the eight trigrams.”',
      'A cast gives one of the 64 hexagrams for the moment of the question. If a line moves, it changes from firm to open or from open to firm. The changed lines give a second hexagram.',
    ],
    more: { href: '#/about?s=big-picture', text: 'The big picture' },
  },
  binary: {
    title: 'Lines as binary numbers',
    body: [
      'Read a firm line as 1 and an open line as 0. Write the digits from left to right, starting at the bottom of the figure. That gives a six-digit binary number.',
      '坤, all open, is 000000 = 0. 乾, all firm, is 111111 = 63. The 64 hexagrams are the 64 numbers from 0 to 63, because 2⁶ = 64.',
      'In 1701 Joachim Bouvet sent a diagram of the hexagrams to Leibniz, the mathematician who invented calculus at the same time as Isaac Newton. It reached him in 1703, and he saw in it the binary numbers he had worked out.',
    ],
    more: { href: '#/about?s=binary', text: 'Binary and logic' },
  },
  opposite: {
    title: 'Opposite 錯: NOT',
    body: [
      'The opposite changes every line. A firm line becomes open, and an open line becomes firm.',
      'As bits, that is a logical NOT on each of the six places: 101010 becomes 010101. The two values always add up to 63.',
      'Take the opposite twice, and you are back where you started: NOT NOT x = x. 乾 (hexagram 1) and 坤 (hexagram 2) are each other’s opposite.',
    ],
    more: { href: '#/about?s=binary', text: 'Binary and logic' },
  },
  inverse: {
    title: 'Inverse 綜: reverse',
    body: [
      'The inverse turns the figure upside down. The top line becomes the bottom line, and the bottom line becomes the top line.',
      'As bits, it is the six places in reverse order: 110000 becomes 000011.',
      'Some figures read the same both ways, and they are their own inverse. 乾 (hexagram 1) is one. Turn a figure over twice, and it is back: reverse(reverse x) = x.',
    ],
    more: { href: '#/about?s=binary', text: 'Binary and logic' },
  },
  nuclear: {
    title: 'Nuclear 互: the inner lines',
    body: [
      'The nuclear hexagram is made from the four middle lines. Lines 2, 3, and 4 make its lower trigram. Lines 3, 4, and 5 make its upper trigram.',
      'As bits, it takes two windows of three places that overlap at places 3 and 4. The bottom and top lines drop out.',
    ],
    more: { href: '#/about?s=binary', text: 'Binary and logic' },
  },
  trigrams: {
    title: 'The eight trigrams',
    body: [
      'A trigram is three lines, each firm or open. That gives 2 × 2 × 2 = 8 figures. As bits, they are the eight numbers from 0 to 7.',
      'Each hexagram is one trigram over another. The lower three lines are the inner trigram, the upper three the outer.',
      'Each trigram has an image: sky, lake, fire, thunder, wind, water, mountain, earth. The Discussion of the Trigrams (說卦) gives them their names, qualities, and family roles.',
    ],
    more: { href: '#/about?s=trigrams', text: 'The trigrams' },
  },
};
