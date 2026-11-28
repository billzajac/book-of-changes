// The About page's story cards: the names, the character 易, when people cast, the timeline, the people,
// and what a hexagram is (with Leibniz's binary reading). Content is in text/story.js.
import { h, s, fill } from '../core/ui.js';
import { numberOf } from '../text/hexagram.js';
import { NAMES, YI_STEPS, WHEN, TIMELINE, PEOPLE, binaryOf } from '../text/story.js';

const zh = (text, cls = null) => h('span', { lang: 'zh-Hant', class: cls, text });

/** A picture with its caption. Lazy: a picture in a closed row loads when the row opens. */
const picture = (p) => h('figure', { class: 'story-fig' },
  h('img', { src: p.src, width: p.w, height: p.h, alt: p.alt, loading: 'lazy', decoding: 'async' }),
  h('figcaption', { text: p.caption }));

/** A card: a faint character in the corner, a seal, a small label, a title. */
function card(seal, label, title, ...body) {
  return h('section', { class: 'story-card' },
    h('span', { class: 'ghost', lang: 'zh-Hant', 'aria-hidden': 'true', text: seal }),
    h('div', { class: 'card-hd' },
      h('span', { class: 'seal', lang: 'zh-Hant', 'aria-hidden': 'true', text: seal }),
      h('div', {}, h('p', { class: 'card-k', text: label }), h('h2', { text: title }))),
    ...body);
}

function namesCard() {
  const text = h('p', { class: 'name-text', 'aria-live': 'polite' });
  const chips = NAMES.map((n, i) => h('button', { type: 'button', class: 'name-chip', 'aria-pressed': 'false', onclick: () => pick(i) },
    n.label, n.zh ? [' ', zh(n.zh)] : null));
  const pick = (i) => {
    chips.forEach((c, j) => c.setAttribute('aria-pressed', String(i === j)));
    text.textContent = NAMES[i].text;
  };
  pick(0);
  return h('section', { class: 'story-card story-hero' },
    h('p', { class: 'hero-zh', lang: 'zh-Hant', text: '易經' }),
    h('h2', { text: 'One book, many names' }),
    h('div', { class: 'name-chips', role: 'group', 'aria-label': 'Names of the book' }, chips),
    text);
}

// A lizard seen from above: head, an S-curved body and tail, four bent legs.
const LIZARD = ['M32 12C35 20 35 26 32 32S28 42 31 49C33 54 30 59 25 61', 'M33 20L42 17L45 12', 'M31 20L22 18L19 13', 'M32 37L42 41L44 47', 'M30 37L21 40L18 46'];
function yiFigure(draw) {
  if (draw === 'lizard') {
    const svg = s('svg', { class: 'yi-lizard', viewBox: '0 0 64 64', 'aria-hidden': 'true' });
    for (const d of LIZARD) svg.append(s('path', { d }));
    svg.append(s('ellipse', { cx: 32, cy: 8, rx: 3.6, ry: 5 }));
    return svg;
  }
  if (draw === 'sunmoon') return h('span', { class: 'yi-stack' }, zh('日'), zh('月'));
  return zh('易');
}

function yiCard() {
  let at = -1;
  const text = h('p', { class: 'yi-text', 'aria-live': 'polite' }, h('b', { text: 'Tap the character.' }), ' See what the old dictionary and the commentators say it draws.');
  const dots = YI_STEPS.map(() => h('i'));
  const glyph = h('button', { type: 'button', class: 'yi-glyph', 'aria-label': 'The character 易: show the next reading', onclick: () => {
    at = (at + 1) % YI_STEPS.length;
    const step = YI_STEPS[at];
    fill(glyph, yiFigure(step.draw));
    fill(text, h('b', { text: `${step.title}.` }), ' ', step.text);
    dots.forEach((d, i) => d.setAttribute('class', i === at ? 'on' : ''));
  } }, zh('易'));
  return card('易', 'The word', 'One character, three readings',
    h('div', { class: 'yi' }, glyph, h('div', {}, text, h('div', { class: 'dots', 'aria-hidden': 'true' }, dots))));
}

function whenCard() {
  return card('時', 'Why and when', 'When people open it',
    h('ul', { class: 'when-grid' }, WHEN.map((w) => h('li', {}, zh(w.zh, 'when-zh'), h('span', { text: w.text })))),
    h('p', { class: 'small muted', text: 'It does not predict. It names the kind of time you are in and shows how that time is changing. Ask one clear question, cast once, and read slowly.' }));
}

function timelineCard() {
  const rows = TIMELINE.map((t) => {
    const more = h('div', { class: 'tl-more', hidden: true }, h('p', { text: t.more }), t.photo ? picture(t.photo) : null);
    const row = h('button', { type: 'button', class: 'tl-row', 'aria-expanded': 'false', onclick: () => {
      const open = row.getAttribute('aria-expanded') !== 'true';
      row.setAttribute('aria-expanded', String(open));
      if (open) more.removeAttribute('hidden'); else more.setAttribute('hidden', '');
    } },
    h('span', { class: 'tl-book', text: t.book }),
    h('span', { class: 'tl-when' }, h('span', { text: t.when })),
    h('span', { class: 'tl-world' }, h('span', { class: 'sr-only', text: '. Elsewhere: ' }), t.world));
    return h('li', {}, row, more);
  });
  return card('史', 'Timeline', 'Three thousand years, side by side',
    h('div', { class: 'tl-head', 'aria-hidden': 'true' }, h('span', { text: 'The book' }), h('span'), h('span', { text: 'Elsewhere' })),
    h('ol', { class: 'tl' }, rows),
    h('p', { class: 'small muted', text: 'Tap a row for more.' }));
}

function peopleCard() {
  const people = PEOPLE.map((p) => {
    const story = h('div', { class: 'person-story', hidden: true }, p.photo ? picture(p.photo) : null, h('p', { text: p.story }));
    const btn = h('button', { type: 'button', class: 'person', 'aria-expanded': 'false', onclick: () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      if (open) story.removeAttribute('hidden'); else story.setAttribute('hidden', '');
    } },
    p.face ? h('img', { class: 'avatar', src: p.face, width: 80, height: 80, alt: '', loading: 'lazy', decoding: 'async' }) : zh(p.zh, 'avatar'),
    h('span', { class: 'person-name' }, p.name, h('span', { class: 'person-dates', text: p.dates })));
    return h('li', {}, btn, story);
  });
  return card('人', 'People', 'Who read it', h('ul', { class: 'people' }, people),
    h('p', { class: 'small muted', text: 'Tap a person for their story.' }));
}

function figureCard(index) {
  const bits = [1, 0, 1, 0, 1, 0];
  const out = { bits: h('p', { class: 'lz-bits' }), value: h('p', { class: 'lz-value' }), link: h('a', { class: 'lz-link' }) };
  const lines = bits.map((_, i) => h('button', { type: 'button', class: 'lz-line', onclick: () => { bits[i] ^= 1; draw(); } }, h('i'), h('i')));
  const draw = () => {
    lines.forEach((l, i) => {
      l.setAttribute('class', `lz-line ${bits[i] ? 'firm' : 'open'}`);
      l.setAttribute('aria-label', `Line ${i + 1}: ${bits[i] ? 'firm, 1' : 'open, 0'}. Tap to change it.`);
    });
    const b = binaryOf(bits);
    const n = numberOf(bits);
    out.bits.textContent = b.bits;
    out.value.textContent = `= ${b.value}`;
    out.link.setAttribute('href', `#/h/${n}`);
    out.link.textContent = `${n}. ${index?.[n]?.en || 'Hexagram'}`;
  };
  draw();
  const slot = (label) => h('span', { class: 'slot' }, h('b', { text: '2' }), h('span', { text: label }));
  return card('卦', 'The figure', 'What a hexagram is',
    h('p', { text: 'A hexagram is a figure of six lines, built from the bottom up. “Hexa” is Greek for six. Each of the sixty-four names a kind of time: Waiting, Open Passage, Cutting Through. The lower three lines are the inner trigram, the upper three the outer.' }),
    h('p', {}, h('b', { text: 'Why cast one: ' }), 'a cast picks one of these times for your question. The lines that move show which way it is already changing, and they turn it into a second hexagram: what the moment becomes.'),
    h('p', { text: 'Each line is one of two kinds, firm or open. So there are' }),
    h('p', { class: 'slots', role: 'img', 'aria-label': '2 × 2 × 2 × 2 × 2 × 2 = 64' },
      ['6', '5', '4', '3', '2', '1'].map((l, i) => [i ? h('span', { class: 'times', text: '×' }) : null, slot(l)]),
      h('span', { class: 'eq', text: '= 64' })),
    h('p', { text: 'In 1703 Leibniz saw the same thing as binary numbers: firm = 1, open = 0, read from the bottom line up. Tap a line to change it.' }),
    h('div', { class: 'lz' },
      h('div', { class: 'lz-fig', role: 'group', 'aria-label': 'Six lines, bottom to top' }, lines),
      h('div', { class: 'lz-out', 'aria-live': 'polite', 'aria-atomic': 'true' }, out.bits, out.value, out.link)),
    h('p', { class: 'small muted', text: 'A cast also says whether each line moves. Then each line is one of four (6, 7, 8, 9), and a cast has 4⁶ = 4,096 possible results.' }),
    h('p', { class: 'story-cta' }, h('a', { class: 'btn primary', href: '#/', text: 'Cast a hexagram' })));
}

/** The six story cards, in order. index: index.json (hexagram names), or null. */
export function storyCards(index) {
  return [namesCard(), yiCard(), whenCard(), timelineCard(), peopleCard(), figureCard(index)];
}
