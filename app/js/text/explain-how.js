// The "why?" sheets of the How page. Shape: see explain.js. Each sentence is short; the facts are checked
// by tests/how-numbers.test.js against the casting code.
const NUMBERS = { href: '#/how?s=numbers', text: 'Where the numbers come from' };
const MOMENT = { href: '#/how?s=moment', text: 'The moment and what it becomes' };

export const EXPLAIN = {
  'yarrow-why': {
    title: 'Why the stalks give 6, 7, 8, or 9',
    body: [
      'Each change sets some stalks aside. After three changes, 36, 32, 28, or 24 stalks are left.',
      'Count those by fours. 36 ÷ 4 = 9. 32 ÷ 4 = 8. 28 ÷ 4 = 7. 24 ÷ 4 = 6. So a line is always a 6, 7, 8, or 9.',
      'The first change sets aside 5 or 9. The second and the third each set aside 4 or 8. The most that can remain is 49 − 5 − 4 − 4 = 36. The least is 49 − 9 − 8 − 8 = 24.',
      'The odd values, 7 and 9, are firm lines. The even values, 6 and 8, are open lines. The 6 and the 9 are the old lines that turn.',
      'The Great Commentary (繫辭上, chapter 9) gives each move a meaning: 分而為二以象兩，掛一以象三，揲之以四以象四時，歸奇於扐以象閏. “Divide into two, to image the two. Hang one, to image the three. Count by fours, to image the four seasons. Return the remainder between the fingers, to image the intercalary month.”',
    ],
    more: NUMBERS,
  },
  'five-or-nine': {
    title: 'Why the first change sets aside 5 or 9',
    body: [
      'The first change starts with 49 stalks. You hang one stalk between the fingers. That leaves 48, a multiple of four, in the two heaps.',
      'Count each heap by fours. Each heap keeps a remainder of 1, 2, 3, or 4. A heap that divides evenly keeps 4, not 0.',
      'The two remainders must make a number that 48 minus them divides by four. So their sum is a multiple of four. The sum is 4 or 8.',
      'Four pairs of remainders are possible. The pairs (1, 3), (2, 2), and (3, 1) add to 4. The pair (4, 4) adds to 8.',
      'Add the hung stalk. The change sets aside 5 or 9. If each pair is equally likely, 5 comes 3 times in 4, and 9 comes 1 time in 4.',
    ],
    more: NUMBERS,
  },
  'four-or-eight': {
    title: 'Why a later change sets aside 4 or 8',
    body: [
      'After the first change, 44 or 40 stalks are left. You hang one stalk, so 43 or 39 are counted. Each of these is 3 more than a multiple of four.',
      'The two remainders must add to a number that is 3 more than a multiple of four. The sum is 3 or 7.',
      'The pairs (1, 2) and (2, 1) add to 3. The pairs (3, 4) and (4, 3) add to 7.',
      'Add the hung stalk. The change sets aside 4 or 8. Each comes 2 times in 4, so the chances are even.',
      'The third change works the same way. It starts with 40, 36, or 32 stalks, and each of these is a multiple of four.',
    ],
    more: NUMBERS,
  },
  odds: {
    title: 'Why the stalks and the coins differ',
    body: [
      'Count a small set-aside (5 or 4) as 3. Count a large one (9 or 8) as 2. Add the three counts. The sum is the line: 6, 7, 8, or 9.',
      'Three coins follow the same rule: a face is 3, a back is 2. The coin method copies the stalks. It does not copy their odds.',
      'A coin falls face or back with equal chance. The first change of the stalks does not: it is small 3 times in 4.',
      'Coins give 6, 7, 8, 9 with chances 1, 3, 3, 1 in 8. The classical odds for stalks, with a split near the middle, are 1, 5, 7, 3 in 16. The split in this app gives very nearly these.',
      'So the stalks give an old firm line (9) three times as often as an old open line (6). Coins give both equally. Both methods move a line 1 time in 4.',
    ],
    more: NUMBERS,
  },
  becomes: {
    title: 'What the moment becomes',
    body: [
      'A cast gives a figure for the moment. It is the 本卦, the figure as it stands.',
      'A line that is a 6 or a 9 is a moving line. It turns into its other kind: a 9 turns open, and a 6 turns firm. The turned figure is the 之卦.',
      '之 is a verb here. It means “go to”. The figure of the moment goes to the second figure.',
      'The Zuozhuan, in its entry for 672 BCE, tells of an earlier cast: 遇觀之否, “met 觀 (hexagram 20), going to 否 (hexagram 12)”. Line 4 of hexagram 20 moved.',
      'Read the moving lines first. Then read the figure that the moment becomes. A cast with no moving line gives one figure only.',
    ],
    more: MOMENT,
  },
  'old-young': {
    title: 'Why 6 and 9 are old',
    body: [
      'Count a small change as 3 and a large one as 2. A line is the sum of three changes: 6, 7, 8, or 9.',
      'A 9 is three small changes (3 + 3 + 3). A 6 is three large changes (2 + 2 + 2). Only these two come when all three changes go the same way.',
      'A 7 or an 8 is mixed. A mixed line holds. A pure line has gone as far as its kind can go, so it turns into the other kind.',
      'As binary: small is 1, large is 0. The value is 6 plus the number of 1s. An odd number of 1s gives a firm line. Three equal bits (111 or 000) give an old line.',
      'The book names every line by 九 or 六, as in 初九 and 六二. The Great Commentary (繫辭上, chapter 9) counts 乾 at 216 stalks, 6 × 36, and 坤 at 144, 6 × 24.',
      'The 3 and the 2 match 說卦, chapter 1: 參天兩地而倚數, “three for heaven, two for earth, and the numbers rest on them.”',
    ],
    more: { href: '#/how?s=lines', text: 'Old and young lines' },
  },
  moving: {
    title: 'Moving lines',
    body: [
      'A 6 or a 9 is a moving line. The stalks leave 24 or 36 for it, or the coins give three backs or three faces.',
      'Such a line has gone as far as it can go, so it turns. The Great Commentary (繫辭下, chapter 2) says: 易窮則變，變則通，通則久. “When change comes to its end, it changes. Changing, it flows through. Flowing through, it lasts.”',
      'The lines speak of change (繫辭上, chapter 3: 爻者，言乎變者也). A moving line is the place where the moment is changing.',
      'Read the text of each moving line. A line that stays (7 or 8) is part of the figure, but it does not turn.',
    ],
    more: MOMENT,
  },
};
