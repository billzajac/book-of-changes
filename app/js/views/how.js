// How a cast works: the yarrow method from the Xici, the coin method, moving lines, the odds.
import { h, s } from '../core/ui.js';
import { ODDS } from '../text/cast.js';
import { figure } from '../text/figure.js';
import { howDemo } from './how-demo.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { linkRefsIn, linkNamesIn } from '../text/refs.js';
import { numbersSection, momentSection } from './how-why.js';
import { whyLink } from '../text/explain.js';


function oddsChart() {
  const W = 320, rowH = 30, pad = 118;
  const svg = s('svg', { class: 'odds', viewBox: `0 0 ${W} ${rowH * 4 + 34}`, role: 'img', 'aria-label': 'Chance of each line value, yarrow and coins' });
  const label = { 6: '6 old open', 7: '7 young firm', 8: '8 young open', 9: '9 old firm' };
  const scale = (p) => (p / 0.5) * (W - pad - 10);
  [6, 7, 8, 9].forEach((v, i) => {
    const y = 8 + i * rowH;
    svg.append(s('text', { class: 'odds-label', x: 0, y: y + 15, text: label[v] }));
    svg.append(s('rect', { class: 'bar-yarrow', x: pad, y, width: scale(ODDS.yarrow[v]), height: 10, rx: 2 }));
    svg.append(s('rect', { class: 'bar-coins', x: pad, y: y + 12, width: scale(ODDS.coins[v]), height: 10, rx: 2 }));
    svg.append(s('text', { class: 'odds-val', x: pad + scale(Math.max(ODDS.yarrow[v], ODDS.coins[v])) + 4, y: y + 15, text: `${ODDS.yarrow[v] * 16}/16 · ${ODDS.coins[v] * 8}/8` }));
  });
  svg.append(s('rect', { class: 'bar-yarrow', x: pad, y: rowH * 4 + 18, width: 10, height: 8 }), s('text', { class: 'odds-label', x: pad + 14, y: rowH * 4 + 26, text: 'yarrow' }),
    s('rect', { class: 'bar-coins', x: pad + 70, y: rowH * 4 + 18, width: 10, height: 8 }), s('text', { class: 'odds-label', x: pad + 84, y: rowH * 4 + 26, text: 'coins' }));
  return svg;
}

export function castingWalkthrough(headingTag, mark = null) {
  return [
    h(headingTag, { text: 'How a cast works' }),
    ...(mark ? [mark] : []),
    h('p', { class: 'intro', text: 'Follow a worked example with yarrow stalks or three coins. These practice casts stay out of your journal.' }),
    howDemo(),
  ];
}

export function howView() {
  const page = h('article', { class: 'how' },
    ...castingWalkthrough('h1', brushMark(PAGE_BRUSH.how)),
    h('section', { id: 'stalks' }, h('h2', { text: 'Fifty stalks, one set aside' }),
      h('p', {}, 'The method comes from the Great Commentary (繫辭上, ch. 9): ', h('span', { lang: 'zh-Hant', text: '大衍之數五十，其用四十有九' }), ', “the great expansion numbers fifty; forty-nine are used.” One stalk is laid aside before the cast and never counted. The app shows it at the edge of the field.'),
      h('ol', {},
        h('li', { text: 'Divide the 49 stalks into two heaps, without counting.' }),
        h('li', { text: 'Take one stalk from the right heap and hang it between the fingers.' }),
        h('li', { text: 'Count each heap by fours. Keep the remainder of each: 1, 2, 3, or 4 (never 0).' }),
        h('li', { text: 'Set aside the hung stalk and the two remainders. That is one change (變).' }),
        h('li', { text: 'Do it twice more with the stalks that are left. Three changes make one line.' }),
        h('li', { text: 'The stalks left at the end are 24, 28, 32, or 36. Divide by four: 6, 7, 8, or 9.' })),
      h('p', { text: 'Six lines, from the bottom up, make a hexagram. Eighteen changes in all. The app divides the heaps with your device’s secure random numbers, near the middle as a hand does, and counts faithfully. With a split near the middle, the odds come out as the classical ones below; a split that could fall anywhere with equal chance would not.' })),
    numbersSection(),
    h('section', { id: 'lines' }, h('h2', { text: 'Old and young lines' }),
      h('div', { class: 'vals' },
        h('div', {}, figure([1], { size: 60 }), h('p', {}, h('b', { text: '7 ' }), 'young firm: stays')),
        h('div', {}, figure([0], { size: 60 }), h('p', {}, h('b', { text: '8 ' }), 'young open: stays')),
        h('div', {}, figure([1], { size: 60, moving: [1] }), h('p', {}, h('b', { text: '9 ' }), 'old firm: turns open')),
        h('div', {}, figure([0], { size: 60, moving: [1] }), h('p', {}, h('b', { text: '6 ' }), 'old open: turns firm'))),
      h('p', { text: 'An old line has gone as far as it can go, so it turns into its other. Next: why 6 and 9 are the old ones.' }),
      h('h3', { text: 'Why 6 and 9 are old' }),
      h('p', { text: 'Each change is small or large: a yes-or-no step. Count a small change as 3 and a large one as 2. Three changes make one line, so a line is a sum of three counts.' }),
      h('table', { class: 'paths old-young' },
        h('thead', {}, h('tr', {}, h('th', { text: 'Changes' }), h('th', { text: 'Sum' }), h('th', { text: 'Line' }))),
        h('tbody', {},
          h('tr', {}, h('td', { text: 'all three small' }), h('td', { text: '3 + 3 + 3 = 9' }), h('td', { text: 'old firm' })),
          h('tr', {}, h('td', { text: 'two small, one large' }), h('td', { text: '3 + 3 + 2 = 8' }), h('td', { text: 'young open' })),
          h('tr', {}, h('td', { text: 'one small, two large' }), h('td', { text: '3 + 2 + 2 = 7' }), h('td', { text: 'young firm' })),
          h('tr', {}, h('td', { text: 'all three large' }), h('td', { text: '2 + 2 + 2 = 6' }), h('td', { text: 'old open' })))),
      h('p', { text: 'A 9 or a 6 comes only when all three changes go the same way. Such a line is pure: nothing in it pulls the other way. A 7 or an 8 is mixed, so it holds where it is.' }),
      h('p', { text: 'Put the four values in a row: 6, 7, 8, 9. A firm line grows up from 7 to 9. An open line grows down from 8 to 6. The two ends are old: they can go no farther, so they turn. The two middle values are young.' }),
      h('p', { text: 'You can also read it as binary. Write each small change as 1 and each large one as 0. The value is 6 plus the number of 1s. The line is firm when the number of 1s is odd: that is the XOR of the three bits. The line is old when the three bits are the same: 111 or 000.' }),
      h('p', {}, 'The book names its lines by the old values. Each line label is 九 (nine) or 六 (six) with its place: 初九 is “first nine”, 六二 is “six in the second place”. Hexagram 1 has an extra line, 用九, “using the nines”, and hexagram 2 has 用六. The Great Commentary (繫辭上, chapter 9) counts 216 stalks for 乾 and 144 for 坤. That is 6 × 36 and 6 × 24: every line at 9 and every line at 6.'),
      h('p', {}, 'Why 3 and 2? The Discussion of the Trigrams (說卦, chapter 1) says ', h('span', { lang: 'zh-Hant', text: '參天兩地而倚數' }), ': “three for heaven, two for earth, and the numbers rest on them.” In the Great Commentary the odd numbers belong to heaven and the even numbers to earth (', h('span', { lang: 'zh-Hant', text: '天一地二' }), '). So an odd sum gives a firm line. ', whyLink('old-young', 'why old?')),
      h('h3', { text: 'The cut, and the written numbers' }),
      h('p', { text: 'The cut in a line shows its kind: a whole line is firm, a cut line is open. The cut does not show old or young. A later notation marks that with a sign on the line: ○ on an old firm line, × on an old open line. The four kinds have names: 單 “single” (7), 拆 “split” (8), 重 “doubled” (9), and 交 “crossed” (6). This app marks a moving line in its own way.' }),
      h('p', { text: 'The first figures were perhaps not strokes at all. Scholars report groups of six written numbers on Shang and Western Zhou bones, bronzes, and pots (數字卦). Some report that the whole line comes from the number one, 一, and the cut line from a written six or eight, shaped like ∧ or 八. If they are right, the lines began as numbers, and the numbers 6 and 9 are older than the strokes.' }),
      h('p', { text: 'Next: what a moving line does to the figure.' })),
    momentSection(),
    h('section', { id: 'odds' }, h('h2', { text: 'Yarrow and coins are not the same' }),
      h('p', { text: 'The three-coin method (three coins: face 3, back 2) is faster and came into use later. It gives old open and old firm lines equal odds. The yarrow stalks do not: an old open line is three times rarer than an old firm one. Which method you choose changes the texture of the book.' }),
      oddsChart()),
    h('section', { id: 'kin' }, h('h2', { text: 'The kin of each figure' }),
      h('ul', {},
        h('li', {}, h('b', { text: 'Nuclear (互). ' }), 'Lines 2–3–4 as the lower trigram and 3–4–5 as the upper: the figure hidden inside the figure.'),
        h('li', {}, h('b', { text: 'Opposite (錯). ' }), 'Every line turned: the other side of the same moment.'),
        h('li', {}, h('b', { text: 'Inverse (綜). ' }), 'The figure upside down: the same moment seen by the one across from you. The received order pairs each figure with it.')),
      h('p', {}, 'Each kin is also a small rule on the six lines, read as a number. The About page shows them as binary and logic: ', h('a', { href: '#/about?s=binary', text: 'Binary and logic' }), '.')),
  );
  linkRefsIn(page);
  linkNamesIn(page, new Set());
  return page;
}
