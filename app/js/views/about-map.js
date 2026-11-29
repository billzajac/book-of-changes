// About, chapter 1: the big picture. A figure that grows one step per tap (one line → four images → eight
// trigrams → sixty-four hexagrams, 繫辭上 第十一章), what a cast does in four boxes, and the parts of a
// hexagram page in reading order. Also the in-page links and chapter labels that about.js uses.
import { h, fill } from '../core/ui.js';
import { figure, hexFigure } from '../text/figure.js';
import { TRIGRAM_LINES } from '../text/hexagram.js';
import { GROW_STEPS, allFigures } from '../text/story.js';
import { passageHref } from '../text/refs.js';
import { whyLink } from '../text/explain.js';
import { onSwipe } from '../core/swipe.js';

const zh = (text, cls = null) => h('span', { lang: 'zh-Hant', class: cls, text });
const pathOf = (hash) => (String(hash || '#/').split('?')[0] || '#/');

/**
 * A link to a section of the About page ('#/about?s=<id>'). On the About page it scrolls in place: a second tap
 * on the same link changes no hash, so the router would not move.
 */
export function sectionLink(id, text, attrs = {}) {
  const href = `#/about?s=${id}`;
  return h('a', { ...attrs, href, text, onclick: (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || pathOf(location.hash) !== '#/about') return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    history.replaceState(history.state, '', href);
    el.scrollIntoView({ block: 'start' });
  } });
}

/** The small label over a chapter: "Chapter 4 · Binary and logic". */
export const chapterKicker = (n, title) => h('p', { class: 'chapter-k' }, h('span', { class: 'chapter-n', text: `Chapter ${n}` }), ` · ${title}`);

const triName = (bits) => Object.keys(TRIGRAM_LINES).find((t) => TRIGRAM_LINES[t].join('') === bits.join(''));

/** The figures of one growth step: two lines, four 2-line figures, eight trigrams, or the 64 hexagrams. */
function stage(step) {
  const k = step.lines;
  if (k === 6) {
    return h('div', { class: 'grow-64', 'aria-hidden': 'true' }, allFigures(6).reverse().map((b) => h('span', { class: 'g64' }, figure(b, { size: 22 }))));
  }
  const size = k === 1 ? 64 : k === 2 ? 52 : 40;
  return h('ul', { class: `grow-set grow-${k}` }, allFigures(k).reverse().map((b) => h('li', {},
    figure(b, { size }),
    h('span', { class: 'grow-bits', text: b.join('') }),
    k === 1 ? h('span', { class: 'small muted', text: b[0] ? 'firm' : 'open' }) : null,
    k === 3 ? zh(triName(b), 'grow-zh') : null)));
}

function growDiagram() {
  let at = 0;
  const box = h('div', { class: 'grow-stage' });
  const cap = h('div', { class: 'grow-cap', 'aria-live': 'polite' });
  const dots = GROW_STEPS.map(() => h('span', { class: 'dot' }));
  const back = h('button', { type: 'button', class: 'btn quiet small', onclick: () => go(at - 1) }, 'Back');
  const next = h('button', { type: 'button', class: 'btn primary small', onclick: () => go(at + 1) }, 'Next');
  const go = (i) => {
    at = Math.max(0, Math.min(GROW_STEPS.length - 1, i));
    const st = GROW_STEPS[at];
    fill(box, stage(st));
    fill(cap, h('p', { class: 'grow-title' }, zh(st.zh, 'grow-han'), ' ', h('b', { text: st.title })), h('p', { text: st.text }));
    dots.forEach((d, j) => d.setAttribute('class', j === at ? 'dot on' : 'dot'));
    back.disabled = at === 0;
    next.disabled = at === GROW_STEPS.length - 1;
  };
  go(0);
  return onSwipe(h('div', { class: 'grow' }, box, cap,
    h('div', { class: 'grow-nav' }, back, h('span', { class: 'dots', 'aria-hidden': 'true' }, dots), next)),
  { left: () => go(at + 1), right: () => go(at - 1) });
}

const QUOTE_ZH = '易有太極，是生兩儀，兩儀生四象，四象生八卦';
const QUOTE_EN = 'Change has the great ridgepole. It gives birth to the two forms; the two forms give birth to the four images; the four images give birth to the eight trigrams.';

function quote() {
  return h('blockquote', { class: 'bp-quote' },
    h('p', { lang: 'zh-Hant', class: 'bp-zh', text: QUOTE_ZH }),
    h('p', { text: QUOTE_EN }),
    h('p', { class: 'small muted' }, '— Great Commentary ', h('a', { class: 'ref ext', href: passageHref('繫辭上', 11), target: '_blank', rel: 'noopener noreferrer', lang: 'zh-Hant', text: '繫辭上 第十一章' }), ', one of the Ten Wings'));
}

// A cast in four boxes, with the Zuozhuan example: 觀 (20), line 4 moving, goes to 否 (12).
const FLOW = [
  { k: 'Cast', text: 'Ask one clear question. Build six lines from the bottom up, with 49 yarrow stalks or three coins. Each line comes out as 6, 7, 8, or 9.', link: () => h('a', { class: 'ref', href: '#/', text: 'Cast a hexagram' }) },
  { k: 'The moment', text: 'The six lines make a hexagram: a kind of time, the one your question is in. 7 is a firm line and 8 an open line; 9 is firm and 6 is open.', link: () => h('a', { class: 'ref', href: '#/h/1', text: 'An example: hexagram 1' }) },
  { k: 'Its moving lines', text: 'A 9 or a 6 is an old line. It has gone as far as it can go, so it turns. These lines speak most to your question.', link: () => whyLink('moving') },
  { k: 'What it becomes', text: 'Turn each moving line into its other kind, and you get a second hexagram: what the moment becomes. With no moving line, the moment stays as it is.', link: () => whyLink('becomes') },
];

function castFlow() {
  const zuo = h('div', { class: 'bp-example' },
    h('div', { class: 'bp-figs', 'aria-hidden': 'true' }, hexFigure(20, { size: 40, moving: [4] }), h('span', { class: 'bp-arrow', text: '→' }), hexFigure(12, { size: 40 })),
    h('p', { class: 'small' }, 'The Zuozhuan reports a cast written ', zh('遇觀之否'), ': “met 觀 going to 否”. Line 4 of hexagram 20 moved, so the cast went to hexagram 12. ', zh('之'), ' is a verb here: “to go to”.'));
  return [
    h('h3', { text: 'What a cast does' }),
    h('ol', { class: 'bp-flow' }, FLOW.map((f, i) => h('li', {},
      h('p', { class: 'bp-k' }, h('span', { class: 'bp-n', text: String(i + 1) }), f.k),
      h('p', { class: 'small', text: f.text }),
      h('p', { class: 'small bp-more' }, f.link())))),
    zuo,
  ];
}

// The parts of a hexagram page, in the order you meet them.
const PARTS = [
  ['The name and the moment', 'The number, the name, and the figure. The name says what kind of time it is.', () => h('a', { class: 'ref', href: '#/h/1', text: 'Hexagram 1' })],
  ['The two trigrams', 'The lower three lines are the inner trigram, the upper three the outer.', () => whyLink('trigrams')],
  ['The judgment', 'The old text’s words for the whole figure. They come from the Zhouyi.', () => h('a', { class: 'ref', href: '#/h/1', text: 'Read one' })],
  ['The image', 'The Great Image comes from the Ten Wings, the later layer of the book.', () => sectionLink('two-books', 'Two books in one', { class: 'ref' })],
  ['The lines', 'Six line statements, read from the bottom up. The first line is the beginning of the moment, the top line its end.', () => h('a', { class: 'ref', href: '#/h/1?l=1', text: 'The first line of hexagram 1' })],
  ['Notes', 'Tap a marked word to open its note: the Chinese, other translators, the Ten Wings, or the history.', () => sectionLink('translators', 'The translators', { class: 'ref' })],
  ['Becomes and kin', 'What the cast becomes, then the figures related to this one: the opposite, the inverse, the nuclear.', () => sectionLink('binary', 'Binary and logic', { class: 'ref' })],
];

export function bigPictureSection() {
  return h('section', { id: 'big-picture', class: 'chapter big-picture' },
    chapterKicker(1, 'The big picture'),
    h('h2', { text: 'The book in one picture' }),
    h('p', { text: 'The whole book grows from one choice: a line is firm or open. Tap Next, or swipe, to watch the figures grow.' }),
    growDiagram(),
    quote(),
    ...castFlow(),
    h('h3', { text: 'How to read a hexagram page' }),
    h('ol', { class: 'bp-parts' }, PARTS.map(([k, text, link]) => h('li', {}, h('b', { text: `${k}.` }), h('span', { text: ` ${text} ` }), link()))));
}
