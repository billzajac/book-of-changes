// The About page's story cards: the names, the character 易, when people cast, the timeline, the people,
// and what a hexagram is (its binary reading is in about-binary.js). Content is in text/story.js.
// Names and hexagram references are linked here: each closed row with its own first mentions (it may be the
// only one a reader opens), and text that a tap puts in when it goes in.
import { h, s, fill } from '../core/ui.js';
import { NAMES, YI_STEPS, WHEN, TIMELINE, PEOPLE } from '../text/story.js';
import { linkNamesIn, linkRefsIn } from '../text/refs.js';
import { sectionLink } from './about-map.js';
import { onSwipe } from '../core/swipe.js';
import { slugOf } from '../text/page-place.js';

/** Text with its names and hexagram references linked (first mention of each, within this text). */
const linked = (el) => linkRefsIn(linkNamesIn(el, new Set()));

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
    fill(text, linked(h('span', { text: NAMES[i].text })));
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
  const text = h('p', { class: 'yi-text', 'aria-live': 'polite' }, h('b', { text: 'Tap the character, or swipe.' }), ' See what the old dictionary and the commentators say it draws.');
  const dots = YI_STEPS.map(() => h('span', { class: 'dot' }));
  const show = (i) => {
    at = (i + YI_STEPS.length) % YI_STEPS.length;
    const step = YI_STEPS[at];
    fill(glyph, yiFigure(step.draw));
    fill(text, h('b', { text: `${step.title}.` }), ' ', linked(h('span', { text: step.text })));
    dots.forEach((d, j) => d.setAttribute('class', j === at ? 'dot on' : 'dot'));
  };
  const glyph = h('button', { type: 'button', class: 'yi-glyph', 'aria-label': 'The character 易: show the next reading', onclick: () => show(at + 1) }, zh('易'));
  // The whole card takes the swipe, not only the character and its text.
  return onSwipe(card('易', 'The word', 'One character, three readings',
    h('div', { class: 'yi' }, glyph, h('div', {}, text, h('div', { class: 'dots', 'aria-hidden': 'true' }, dots)))),
  { left: () => show(at + 1), right: () => show(at < 0 ? -1 : at - 1) });
}

function whenCard() {
  return card('時', 'Why and when', 'When people open it',
    h('ul', { class: 'when-grid' }, WHEN.map((w) => h('li', {}, zh(w.zh, 'when-zh'), h('span', { text: w.text })))),
    h('p', { class: 'small muted', text: 'This app uses the book to help you think about a question. Each hexagram describes a situation and how it may change. Ask one clear question, cast once, and read slowly.' }));
}

function timelineCard() {
  const rows = TIMELINE.map((t) => {
    const more = h('div', { class: 'tl-more', hidden: true }, linked(h('p', { text: t.more })), t.photo ? picture(t.photo) : null);
    const row = h('button', { type: 'button', class: 'tl-row', 'aria-expanded': 'false', onclick: () => {
      const open = row.getAttribute('aria-expanded') !== 'true';
      row.setAttribute('aria-expanded', String(open));
      if (open) more.removeAttribute('hidden'); else more.setAttribute('hidden', '');
    } },
    h('span', { class: 'tl-book', text: t.book }),
    h('span', { class: 'tl-when' }, h('span', { text: t.when })),
    h('span', { class: 'tl-world' }, h('span', { class: 'sr-only', text: '. Elsewhere: ' }), t.world));
    return h('li', { id: `when-${slugOf(t.when)}`, 'data-title': `${t.when} · ${t.book}` }, row, more);
  });
  return card('史', 'Timeline', 'Three thousand years, side by side',
    h('div', { class: 'tl-head', 'aria-hidden': 'true' }, h('span', { text: 'The book' }), h('span'), h('span', { text: 'Elsewhere' })),
    h('ol', { class: 'tl' }, rows),
    h('p', { class: 'small muted', text: 'Tap a row for more.' }));
}

function peopleCard() {
  const people = PEOPLE.map((p) => {
    const story = h('div', { class: 'person-story', hidden: true }, p.photo ? picture(p.photo) : null, linked(h('p', { text: p.story })));
    const btn = h('button', { type: 'button', class: 'person', 'aria-expanded': 'false', onclick: () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      if (open) story.removeAttribute('hidden'); else story.setAttribute('hidden', '');
    } },
    p.face ? h('img', { class: 'avatar', src: p.face, width: 80, height: 80, alt: '', loading: 'lazy', decoding: 'async' }) : zh(p.zh, 'avatar'),
    h('span', { class: 'person-name' }, p.name, h('span', { class: 'person-dates', text: p.dates })));
    return h('li', { id: `who-${p.id}`, 'data-title': `${p.name}, ${p.dates}` }, btn, story);
  });
  return card('人', 'People', 'Who read it', h('ul', { class: 'people' }, people),
    h('p', { class: 'small muted', text: 'Tap a person for their story.' }));
}

function figureCard() {
  const slot = (label) => h('span', { class: 'slot' }, h('b', { text: '2' }), h('span', { text: label }));
  return card('卦', 'The figure', 'What a hexagram is',
    linked(h('p', { text: 'A hexagram is a figure of six lines, built from the bottom up. “Hexa” is Greek for six. Each of the sixty-four names a kind of time: Waiting, Open Passage, Cutting Through. The lower three lines are the inner trigram, the upper three the outer.' })),
    linked(h('p', {}, h('b', { text: 'Why cast one: ' }), 'a cast picks one of these times for your question. If any lines move, read the words for those lines first: they show which way the time is changing, and the changed lines make a second hexagram, what the moment becomes. If no lines move, read the first hexagram on its own.')),
    h('p', { text: 'Each line is one of two kinds, firm or open. So there are' }),
    h('p', { class: 'slots', role: 'img', 'aria-label': '2 × 2 × 2 × 2 × 2 × 2 = 64' },
      ['6', '5', '4', '3', '2', '1'].map((l, i) => [i ? h('span', { class: 'times', text: '×' }) : null, slot(l)]),
      h('span', { class: 'eq', text: '= 64' })),
    linked(h('p', {}, 'In 1703 Leibniz saw the same thing as binary numbers: firm = 1, open = 0, read from the bottom line up. ',
      sectionLink('binary', 'Try it: binary and logic', { class: 'ref' }), '.')),
    h('p', { class: 'small muted', text: 'A cast also says whether each line moves. Then each line is one of four (6, 7, 8, 9), and a cast has 4⁶ = 4,096 possible results.' }),
    h('p', { class: 'story-cta' }, h('a', { class: 'btn primary', href: '#/', text: 'Cast a hexagram' })));
}

/** The six story cards, in order. */
export function storyCards() {
  return [namesCard(), yiCard(), whenCard(), timelineCard(), peopleCard(), figureCard()];
}
