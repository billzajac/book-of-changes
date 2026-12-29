// The How page, the parts that explain: where the numbers come from (one change you can try, the eight paths
// and their odds) and the moment and what it becomes (tap lines to move them). The arithmetic is pure and
// exported; tests/how-numbers.test.js checks it against the casting code.
import { h, fill } from '../core/ui.js';
import { whyLink } from '../text/explain.js';
import { bitsOf, numberOf } from '../text/hexagram.js';
import { figure, hexFigure } from '../text/figure.js';
import { getText, getIndex } from '../text/data.js';
import { passageHref } from '../text/refs.js';
import { heap } from './how-demo.js';
import { mapStrip } from './map-strip.js';

// ---- the arithmetic (no DOM) ----

/** One change on `count` stalks with `left` in the left heap (1 … count − 2). The same rule as yarrowChange. */
export function changeOf(count, left) {
  const right = count - left;
  const counted = right - 1; // one stalk hung from the right heap
  const remL = left % 4 || 4;
  const remR = counted % 4 || 4;
  const aside = 1 + remL + remR;
  return { count, left, right, counted, hung: 1, remL, remR, aside, rest: count - aside, small: aside <= 5 };
}

/** The eight ways three changes can go: set-asides, stalks left, the line, the counts 3 or 2, and the chance (sixteenths). */
export const PATHS = (() => {
  const out = [];
  for (const a of [5, 9]) for (const b of [4, 8]) for (const c of [4, 8]) {
    const left = 49 - a - b - c;
    out.push({
      asides: [a, b, c], left, value: left / 4,
      counts: [a, b, c].map((x) => (x <= 5 ? 3 : 2)),
      sixteenths: a === 5 ? 3 : 1, // the first change is small 3 times in 4, each later change 1 time in 2
    });
  }
  return out.sort((x, y) => y.value - x.value || y.sixteenths - x.sixteenths);
})();

/** The chance of 6, 7, 8, 9 from the eight paths. */
export function oddsFromPaths() {
  const odds = { 6: 0, 7: 0, 8: 0, 9: 0 };
  for (const p of PATHS) odds[p.value] += p.sixteenths / 16;
  return odds;
}

/** The hexagram a figure becomes when the lines in `moving` (a Set of positions 1–6) turn: a bit-wise XOR. */
export function becomesOf(n, moving) {
  if (!moving.size) return null;
  return numberOf(bitsOf(n).map((b, i) => (moving.has(i + 1) ? 1 - b : b)));
}

/** The value of a line: a firm line is 7, or 9 when it moves; an open line is 8, or 6 when it moves. */
export const lineValue = (bit, moving) => (bit ? (moving ? 9 : 7) : (moving ? 6 : 8));

// ---- small helpers ----

const choiceGroup = (label, options, selected, onPick) => {
  const group = h('div', { class: 'demo-choices', role: 'group', 'aria-label': label });
  for (const [value, name] of options) {
    const b = h('button', { type: 'button', text: name, 'aria-pressed': String(value === selected),
      onclick: () => {
        if (b.getAttribute('aria-pressed') === 'true') return;
        group.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        onPick(value);
      } });
    group.append(b);
  }
  return group;
};

// ---- where the numbers come from ----

function explorer() {
  let count = 49;
  let left = 23;
  const slider = h('input', { type: 'range', id: 'explorer-left', min: 1, max: count - 2, step: 1, value: left });
  const sliderLabel = h('label', { for: 'explorer-left' });
  const field = h('div', { class: 'demo-field' });
  const readout = h('div', { class: 'explorer-out', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

  function update() {
    const c = changeOf(count, left);
    fill(sliderLabel, `Left heap: `, h('b', { text: String(left) }), ` of ${count} stalks`);
    slider.max = String(count - 2);
    slider.value = String(left);
    slider.setAttribute('aria-valuetext', `${left} stalks in the left heap`);
    fill(field, h('div', { class: 'demo-stalks' }, h('div', { class: 'demo-heaps' },
      heap('Left heap', c.left, c.remL), heap('Right heap', c.counted, c.remR),
      h('div', { class: 'demo-held', text: '1 hung from the right heap' }))));
    const fours = (n, rem) => `${n} = ${(n - rem) / 4} × 4 + ${rem}`;
    fill(readout,
      h('ul', {},
        h('li', {}, `Right heap: ${c.right} − 1 hung = ${c.counted}.`),
        h('li', {}, `Left heap keeps ${c.remL}: ${fours(c.left, c.remL)}.`),
        h('li', {}, `Right heap keeps ${c.remR}: ${fours(c.counted, c.remR)}.`),
        h('li', {}, `The two remainders add to ${c.remL + c.remR}.`)),
      h('p', { class: 'explorer-total' },
        `Set aside: 1 + ${c.remL} + ${c.remR} = `, h('b', { text: String(c.aside) }),
        `. A ${c.small ? 'small' : 'large'} set-aside, counted as ${c.small ? 3 : 2}. ${c.rest} stalks remain.`));
  }

  slider.addEventListener('input', () => { left = Number(slider.value); update(); });
  const counts = choiceGroup('Stalks before the change',
    [[49, '49 · first'], [44, '44'], [40, '40'], [36, '36'], [32, '32']], 49,
    (v) => { count = v; left = Math.floor(count / 2); update(); });
  update();
  return h('div', { class: 'how-demo explorer', 'aria-label': 'One change, up close' },
    h('p', { class: 'explorer-lead', text: 'Pick how many stalks you start with. Slide to divide them. The page shows what one change sets aside.' }),
    counts, h('div', { class: 'explorer-slide' }, sliderLabel, slider), field, readout);
}

function pathTable() {
  const frac = (n) => `${n}/16`;
  return h('div', { class: 'scroll-x' }, h('table', { class: 'paths' },
    h('caption', { text: 'The eight ways three changes can go' }),
    h('thead', {}, h('tr', {}, ['Set aside', 'Left', '÷ 4', 'Counts', 'Chance'].map((x) => h('th', { scope: 'col', text: x })))),
    h('tbody', {}, PATHS.map((p) => h('tr', {},
      h('td', { text: p.asides.join(' · ') }), h('td', { text: String(p.left) }),
      h('td', {}, h('b', { text: String(p.value) })), h('td', { text: `${p.counts.join(' + ')} = ${p.value}` }),
      h('td', { text: frac(p.sixteenths) }))))));
}

export function numbersSection() {
  const odds = oddsFromPaths();
  return h('section', { id: 'numbers', class: 'how-why' },
    h('h2', { text: 'Where the numbers come from' }),
    mapStrip('cast'),
    h('p', {}, 'Why does a line always come out 6, 7, 8, or 9? Count the stalks and the reason shows. ', whyLink('yarrow-why')),
    h('h3', { text: 'One change, up close' }),
    h('p', { text: 'For one change, divide the stalks into two heaps. Hang one stalk between your fingers and count each heap by fours. Set aside the stalk between your fingers and the two remainders.' }),
    explorer(),
    h('p', {}, 'The first change always sets aside 5 or 9 stalks. ', whyLink('five-or-nine', 'why 5 or 9?')),
    h('p', {}, 'Each later change always sets aside 4 or 8. Try 44 and 40 above, then 36 and 32. ', whyLink('four-or-eight', 'why 4 or 8?')),
    h('h3', { text: 'Three changes make a line' }),
    h('p', { text: 'The first change is small (5) three times in four, and large (9) one time in four. Each later change is small (4) or large (8) with even chance. That gives eight paths.' }),
    pathTable(),
    h('p', { text: `Add the chances of the rows that give the same line. A 6 has ${odds[6] * 16}/16. A 7 has ${odds[7] * 16}/16. An 8 has ${odds[8] * 16}/16. A 9 has ${odds[9] * 16}/16. These are the classical odds for a split near the middle. The split in this app gives very nearly these.` }),
    h('h3', { text: 'The shortcut, and the coins' }),
    h('p', {}, 'The old shortcut skips the division. Count each small set-aside (5 or 4) as 3, and each large one (9 or 8) as 2. Add the three counts. The sum is the line. The last column of the table shows it. ', whyLink('odds', 'why do coins differ?')),
    h('p', { text: 'With three coins we also add three values. A face counts as 3 and a back as 2. The two sides of a fair coin are equally likely.' }),
  );
}

// ---- the moment and what it becomes ----

function momentDemo() {
  let n = 20;
  let moving = new Set([4]);
  const names = {};
  const nameOf = (k) => names[k] || '';
  const label = h('div', { class: 'moment-out', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const grid = h('div', { class: 'moment-grid' });
  const input = h('input', { type: 'number', id: 'moment-n', min: 1, max: 64, step: 1, value: n, inputmode: 'numeric' });

  function update() {
    // The line buttons are built again each time: keep the keyboard focus on the same line.
    const held = document.activeElement?.getAttribute?.('data-pos');
    const bits = bitsOf(n);
    const next = becomesOf(n, moving);
    const rows = [6, 5, 4, 3, 2, 1].map((pos) => {
      const bit = bits[pos - 1];
      const on = moving.has(pos);
      const v = lineValue(bit, on);
      return h('button', { type: 'button', class: `line-toggle${on ? ' on' : ''}`, 'data-pos': String(pos), 'aria-pressed': String(on),
        'aria-label': `Line ${pos}, ${bit ? 'firm' : 'open'}, value ${v}. ${on ? 'Moving' : 'Still'}.`,
        onclick: () => { if (on) moving.delete(pos); else moving.add(pos); update(); } },
      h('span', { class: 'lt-pos', text: String(pos) }),
      figure([bit], { size: 84, moving: on ? [1] : [] }),
      h('span', { class: 'lt-val', text: `${v}${on ? ' moves' : ''}` }));
    });
    const arrow = h('div', { class: 'moment-arrow', 'aria-hidden': 'true', text: next ? '→' : '' });
    const right = next
      ? h('a', { class: 'moment-fig', href: `#/h/${next}` }, hexFigure(next, { size: 84, label: `Hexagram ${next}` }), h('span', { text: `Hexagram ${next}` }), h('span', { lang: 'zh-Hant', class: 'zh', text: nameOf(next) }))
      : h('div', { class: 'moment-fig none' }, h('span', { text: 'No line moves.' }));
    fill(grid,
      h('div', { class: 'moment-col' }, h('div', { class: 'moment-head' }, 'The moment'), ...rows),
      arrow,
      h('div', { class: 'moment-col' }, h('div', { class: 'moment-head' }, 'It becomes'), right));
    if (held) grid.querySelector(`[data-pos="${held}"]`)?.focus();
    const list = [...moving].sort((a, b) => a - b);
    fill(label,
      h('p', {}, list.length
        ? [`${list.length === 1 ? 'Line' : 'Lines'} ${list.join(' and ')} ${list.length === 1 ? 'moves' : 'move'}. `, h('a', { href: `#/h/${n}` }, `Hexagram ${n}`), ' ', h('span', { lang: 'zh-Hant', text: nameOf(n) }), ' becomes ', h('a', { href: `#/h/${next}` }, `hexagram ${next}`), ' ', h('span', { lang: 'zh-Hant', text: nameOf(next) }), '.']
        : ['No line moves, so the cast gives one figure: ', h('a', { href: `#/h/${n}` }, `hexagram ${n}`), ' ', h('span', { lang: 'zh-Hant', text: nameOf(n) }), '.']),
      h('p', { class: 'moment-note', text: 'Each moving line turns into its other kind. A figure whose lines all move becomes its opposite.' }));
  }

  input.addEventListener('input', () => {
    const v = Number(input.value);
    if (Number.isInteger(v) && v >= 1 && v <= 64) { n = v; update(); }
  });
  Promise.all([getText(), getIndex()]).then(([text, idx]) => {
    text.forEach((t, i) => { names[i + 1] = `${t.name}${idx[i + 1]?.en ? ` · ${idx[i + 1].en}` : ''}`; });
    update();
  }).catch(() => {});
  update();
  return h('div', { class: 'moment-demo', 'aria-label': 'Move lines and see what the figure becomes' },
    h('div', { class: 'moment-pick' }, h('label', { for: 'moment-n', text: 'Hexagram ' }), input, h('span', { class: 'muted', text: ' (1–64). Tap a line to make it move.' })),
    grid, label);
}

export function momentSection() {
  return h('section', { id: 'moment', class: 'how-why' },
    h('h2', { text: 'The moment and what it becomes' }),
    mapStrip('moving'),
    h('p', {}, 'A cast gives a figure for the moment (本卦). When a line moves, the cast gives a second figure (之卦). Here 之 is a verb: it means “go to”. The moment goes to the second figure. ', whyLink('becomes')),
    h('h3', { text: 'Why a line turns' }),
    h('p', {}, 'A 6 or a 9 has gone as far as a line can go, so it turns. The Great Commentary (', h('a', { class: 'ref ext', href: passageHref('繫辭下', 2), target: '_blank', rel: 'noopener noreferrer', text: '繫辭下, chapter 2' }), ') says ', h('span', { lang: 'zh-Hant', text: '易窮則變，變則通，通則久' }), ': “When change comes to its end, it changes. Changing, it flows through. Flowing through, it lasts.” ', whyLink('moving')),
    h('h3', { text: 'What to read' }),
    h('p', { text: 'Read the moving lines first. They are the places where the moment is changing. Then read the figure the moment becomes. A cast with no moving line gives one figure only.' }),
    h('p', {}, 'The Zuozhuan, in its entry for 672 BCE, tells of an earlier cast: ', h('span', { lang: 'zh-Hant', text: '遇觀之否' }), ', “met 觀, going to 否”. That is hexagram 20 going to hexagram 12. Line 4 of hexagram 20 moved. Try it below: it starts on this cast.'),
    h('div', { 'data-no-find': '' }, h('h3', { text: 'Try it' }), momentDemo())); // a tool, not a text to find
}
