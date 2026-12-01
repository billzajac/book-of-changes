// The eight trigrams, the two arrangements (Earlier Heaven, Later Heaven), and the household of the 說卦.
// trigramsContent() builds the content once; the #/trigrams page and the About section both use it.
import { h, s, fill } from '../core/ui.js';
import { takeTap } from '../core/trail.js';
import { TRIGRAMS, TRIGRAM_ORDER, TRIGRAM_LINES, FAMILY_CLAUSES, familyLine } from '../text/hexagram.js';
import { figure, triFigure, picto } from '../text/figure.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { picture } from './picture.js';
import { TRIGRAM_ART } from '../text/art.js';
import { whyLink } from '../text/explain.js';
import { strokeCount } from '../text/explain-pages.js';
import { linkNamesIn, linkRefsIn } from '../text/refs.js';
import { hanText, openChar } from '../core/notes.js';
import { openSheet } from '../core/sheet.js';
import { getLexicon } from '../text/data.js';

const DIR_ANGLE = { S: 0, SW: 45, W: 90, NW: 135, N: 180, NE: 225, E: 270, SE: 315 };
// The order a screen reader hears the octagon in: from south, the way the Earlier Heaven sequence runs.
const DIR_WORDS = [['S', 'south'], ['SE', 'south-east'], ['E', 'east'], ['NE', 'north-east'], ['N', 'north'], ['NW', 'north-west'], ['W', 'west'], ['SW', 'south-west']];

// What the inner label of each trigram shows. zh: a Chinese character; otherwise English lines.
// The fourth item is what a screen reader hears for that label.
const MODES = [
  ['name', 'Name', (n) => ({ zh: n }), (n) => `${n} ${TRIGRAMS[n].py}`],
  ['image', 'Image', (n) => ({ zh: TRIGRAMS[n].image }), (n) => `${TRIGRAMS[n].image} ${TRIGRAMS[n].imageEn}`],
  ['family', 'Family', (n) => ({ en: TRIGRAMS[n].family.split(' ') }), (n) => TRIGRAMS[n].family],
  ['season', 'Season', (n) => ({ en: TRIGRAMS[n].season.split(' ') }), (n) => TRIGRAMS[n].season],
];

// Sizes in viewBox units. The octagon has its vertices at radius OCT.
const C = 130, OCT = 118, FIG_R = 94, FIG = 32, ZH_R = 62;
// English labels are wide and two lines tall: they sit farther out at the top and bottom, nearer in at the sides.
const EN_R = { S: 70, N: 70, E: 54, W: 54, SE: 56, SW: 56, NE: 56, NW: 56 };

// The point at radius r toward a compass direction (south at the top).
function place(dir, r) {
  const rad = ((DIR_ANGLE[dir] - 90) * Math.PI) / 180;
  return [C + r * Math.cos(rad), C + r * Math.sin(rad)];
}

function setLabel(text, name, mode) {
  const v = MODES.find((m) => m[0] === mode)[2](name);
  text.setAttribute('class', v.zh ? 'bagua-label' : 'bagua-en');
  if (v.zh) {
    const [x, y] = place(text.dataset.dir, ZH_R);
    text.setAttribute('x', x); text.setAttribute('y', y); text.setAttribute('lang', 'zh-Hant');
    fill(text, v.zh);
    return;
  }
  text.removeAttribute('lang');
  const [x, y] = place(text.dataset.dir, EN_R[text.dataset.dir]);
  text.setAttribute('x', x); text.setAttribute('y', y);
  // Two words go on two lines, centered on the label point.
  fill(text, v.en.map((w, i) => s('tspan', { x, dy: i === 0 ? `${-(v.en.length - 1) * 0.525}em` : '1.05em', text: w })));
}

function octagon(key, title, note) {
  const svg = s('svg', { class: 'bagua', viewBox: '0 0 260 260', role: 'img', 'aria-label': title });
  const pts = [...Array(8)].map((_, i) => { const a = ((i * 45 - 90 + 22.5) * Math.PI) / 180; return `${C + OCT * Math.cos(a)},${C + OCT * Math.sin(a)}`; });
  svg.append(s('polygon', { class: 'oct', points: pts.join(' ') }));
  const labels = [];
  for (const name of TRIGRAM_ORDER) {
    // Chinese maps put south at the top. Each figure has its bottom line toward the center.
    const dir = TRIGRAMS[name][key], a = DIR_ANGLE[dir];
    const [fx, fy] = place(dir, FIG_R);
    const fig = triFigure(name, { size: FIG });
    const half = Number(fig.getAttribute('height')) / 2;
    const g = s('g', { transform: `translate(${fx} ${fy}) rotate(${a}) translate(${-FIG / 2} ${-half})` });
    for (const c of [...fig.childNodes]) g.append(c);
    const text = s('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', 'data-tri': name, 'data-dir': dir });
    labels.push([text, name]);
    svg.append(g, text);
  }
  svg.append(
    s('text', { class: 'bagua-dir', x: C, y: 15, 'text-anchor': 'middle', text: 'south' }),
    s('text', { class: 'bagua-dir', x: C, y: 256, 'text-anchor': 'middle', text: 'north' }));
  const el = h('figure', { class: 'bagua-fig' }, svg, h('figcaption', {}, h('b', { text: title }), ' ', note));
  // The SVG is one image to a screen reader: its name says what each label shows now.
  const describe = (mode) => {
    const say = MODES.find((m) => m[0] === mode)[3];
    const at = Object.fromEntries(TRIGRAM_ORDER.map((n) => [TRIGRAMS[n][key], n]));
    svg.setAttribute('aria-label', `${title} Labels by ${mode}: ${DIR_WORDS.map(([d, w]) => `${w} ${say(at[d])}`).join(', ')}.`);
  };
  return { el, show: (mode) => { labels.forEach(([t, n]) => setLabel(t, n, mode)); describe(mode); } };
}

function diagrams() {
  const octs = [
    octagon('earlier', 'Earlier Heaven (先天).', 'Each trigram faces its opposite across the circle: sky and earth, fire and water, thunder and wind, mountain and lake. A picture of balance, traditionally given to Fuxi.'),
    octagon('later', 'Later Heaven (後天).', 'The trigrams in the order of the seasons and the compass, from thunder in the east (spring) round to the mountain in the north-east. A picture of the year turning, traditionally given to King Wen.'),
  ];
  const buttons = MODES.map(([mode, label]) => h('button', { type: 'button', 'aria-pressed': 'false', 'data-mode': mode, text: label, onclick: () => show(mode) }));
  function show(mode) {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    for (const o of octs) o.show(mode);
  }
  show('name');
  return [
    h('div', { class: 'choices bagua-modes', role: 'group', 'aria-label': 'Label the trigrams by' }, buttons),
    h('div', { class: 'baguas' }, octs.map((o) => o.el)),
    h('p', { class: 'muted small', text: 'On Chinese maps south is at the top: the ruler faces south.' }),
  ];
}

const PLACE = ['bottom', 'middle', 'top'];

// "1 + 2 + 2 = 5 strokes: odd, a son", read from the bottom line up.
function strokes(name) {
  const { parts, total, odd } = strokeCount(name);
  return h('p', { class: 'hh-strokes small' }, h('b', { text: `${parts.join(' + ')} = ${total} strokes` }),
    `: ${odd ? 'odd' : 'even'}, ${/son/.test(TRIGRAMS[name].family) ? 'a son' : 'a daughter'}. One way to count it. `, whyLink('family', 'why a family?'));
}

// Mark one line of a figure: the .hi color and an outline around the line, so color is not the only cue.
function markLine(svg, pos) {
  svg.querySelectorAll('.hi').forEach((g) => g.classList.remove('hi'));
  svg.querySelectorAll('.ring').forEach((r) => r.remove());
  if (!pos) return;
  const g = svg.querySelector(`[data-pos="${pos}"]`);
  const r = g.querySelector('rect');
  const y = Number(r.getAttribute('y')), lh = Number(r.getAttribute('height')), w = Number(svg.getAttribute('width'));
  g.classList.add('hi');
  svg.append(s('rect', { class: 'ring', x: -4, y: y - 4, width: w + 8, height: lh + 8, rx: 3 }));
}

// The children that carry each parent's line (familyLine), eldest to youngest.
const CHILDREN = { 乾: { kind: 'sons', names: ['震', '坎', '艮'] }, 坤: { kind: 'daughters', names: ['巽', '離', '兌'] } };

function household(sub) {
  const parents = {};
  for (const name of ['乾', '坤']) {
    const fig = figure(TRIGRAM_LINES[name], { size: 56 });
    const tag = h('span', { class: 'hh-tag', hidden: true });
    const hint = h('span', { class: 'hh-hint', text: `tap: its ${CHILDREN[name].kind}` });
    parents[name] = { fig, tag, el: h('button', { type: 'button', class: 'hh-parent', onclick: () => step(name) },
      fig, h('span', { class: 'hh-zh', lang: 'zh-Hant', text: name }), h('span', { class: 'hh-role', text: TRIGRAMS[name].family }), tag, hint) };
  }
  const caption = h('div', { class: 'hh-caption', 'aria-live': 'polite' });
  const kids = {};
  let current = null;
  // A parent tap selects the next child that carries its line: eldest first, then middle, then youngest.
  const step = (parent) => {
    const list = CHILDREN[parent].names;
    const i = list.indexOf(current);
    pick(list[(i + 1) % list.length]);
  };
  const pick = (name) => {
    current = name;
    const { parent, pos } = familyLine(name);
    for (const [n, k] of Object.entries(kids)) { const on = n === name; k.btn.setAttribute('aria-pressed', String(on)); markLine(k.fig, on ? pos : null); }
    for (const [n, p] of Object.entries(parents)) {
      const on = n === parent;
      p.el.classList.toggle('src', on);
      markLine(p.fig, on ? pos : null);
      p.tag.hidden = !on;
      p.tag.textContent = on ? `the one ${n === '乾' ? 'firm' : 'open'} line` : '';
    }
    const [one, rest, other] = parent === '乾' ? ['firm', 'open', '坤'] : ['open', 'firm', '乾'];
    const c = FAMILY_CLAUSES[name];
    fill(caption,
      h('p', { class: 'hh-quote', lang: 'zh-Hant', text: c.zh }),
      h('p', { text: c.en }),
      h('p', { class: 'small', text: `One ${one} line, of ${parent}’s kind, among ${rest} lines of ${other}’s kind. It is in the ${PLACE[pos - 1]} place.` }),
      strokes(name));
  };
  const row = (label, names) => h('div', { class: 'hh-row', role: 'group', 'aria-label': label },
    h('span', { class: 'hh-row-label', text: label }),
    names.map((name) => {
      const fig = figure(TRIGRAM_LINES[name], { size: 44 });
      const btn = h('button', { type: 'button', class: 'hh-kid', 'aria-pressed': 'false', onclick: () => pick(name) },
        fig, h('span', { class: 'hh-zh', lang: 'zh-Hant', text: name }), h('span', { class: 'hh-role', text: TRIGRAMS[name].family }));
      kids[name] = { fig, btn };
      return btn;
    }));
  const box = h('div', { class: 'household' },
    h('div', { class: 'hh-parents' }, parents.乾.el, parents.坤.el),
    row('Sons', CHILDREN.乾.names),
    row('Daughters', CHILDREN.坤.names),
    caption);
  pick('震');
  return [
    h(sub, { text: 'How the household is built' }),
    h('p', { class: 'hh-quote', lang: 'zh-Hant', text: FAMILY_CLAUSES.parents.zh }),
    h('p', { text: `${FAMILY_CLAUSES.parents.en} The six children follow in the same chapter (說卦 ch. 10). Tap a child to see the one line that names it. Tap the father or the mother to step through the three children that carry its line.` }),
    box,
    h('p', { text: 'A son has the open lines of 坤 with one firm line; a daughter has the firm lines of 乾 with one open line. In the figures, the first seeking matches the bottom place, the second the middle, the third the top. So the role comes from which line differs and where it sits. It is a rule of structure: “eldest son” names a place in the figure, not a temperament.' }),
    h('p', { class: 'small' }, 'Why is it a family at all? ', whyLink('family', 'why a family?')),
  ];
}

/** The trigrams content under a heading of the given level ('h1' on its own page, 'h2' inside About, without the paintings). */
export function trigramsContent(level = 'h1') {
  const sub = `h${Number(level.slice(1)) + 1}`;
  return [
    h(level, {}, 'The eight trigrams ', hanText('八卦', 'zh')),
    h('p', { class: 'intro', text: 'Three lines, firm or open: eight figures. Each hexagram is one of them over another. The names, images, qualities, and family roles here come from the 說卦 (Discussion of the Trigrams), one of the Ten Wings.' }),
    h('ul', { class: 'tri-cards' }, TRIGRAM_ORDER.map((name) => {
      const t = TRIGRAMS[name];
      return h('li', {}, level === 'h1' ? picture(TRIGRAM_ART[name], { small: true }) : null, h('div', { class: 'tri-top' }, triFigure(name, { size: 52 }), picto(name, { size: 48 })),
        h('p', {}, h('b', {}, hanText(name, 'tri-zh')), ` ${t.py}`),
        h('p', {}, hanText(t.image), ` ${t.imageEn} · `, hanText(t.attr), ` ${t.attrEn}`),
        h('p', { class: 'muted small', text: `${t.family} · ${t.season}` }));
    })),
    ...diagrams(),
    ...household(sub),
  ];
}

/** A drawer for one trigram: its lines and picture, name, image, quality, family, season, places, and its character. */
export async function openTrigram(name) {
  const t = TRIGRAMS[name];
  const origin = takeTap(); // before the await: the tap belongs to this click only
  const lex = await getLexicon().catch(() => ({}));
  const e = lex[name] || {};
  const dir = (d) => DIR_WORDS.find(([k]) => k === d)?.[1] || d;
  openSheet({
    origin,
    key: `trigram:${name}`,
    kind: 'Trigram',
    title: `${name}  ${t.py} · ${t.imageEn}`,
    build: () => {
      const dl = h('dl', {});
      const row = (label, ...node) => dl.append(h('dt', { text: label }), h('dd', {}, ...node));
      row('Lines', TRIGRAM_LINES[name].map((b) => (b ? 'firm' : 'open')).join(', '), ' (from the bottom up)');
      row('Image', hanText(t.image), ` ${t.imageEn}`);
      row('Quality', hanText(t.attr), ` ${t.attrEn}`);
      row('In the family', t.family);
      row('Season', t.season);
      row('Place on the compass', `Earlier Heaven: ${dir(t.earlier)}. Later Heaven: ${dir(t.later)}.`);
      const sense = e.senses?.[0] || e.def?.split(/;/)[0];
      row('The character', h('span', { lang: 'zh-Hant', class: 'zh-quote', text: name }), ` ${t.py}`, sense ? `: ${sense}` : '');
      return h('div', { class: 'tri-sheet' },
        h('div', { class: 'tri-top' }, triFigure(name, { size: 64 }), picto(name, { size: 56 })),
        dl,
        h('p', { class: 'row' },
          h('button', { class: 'btn quiet', type: 'button', onclick: () => openChar(name) }, 'More about\u00a0', h('span', { lang: 'zh-Hant', text: name })),
          h('a', { class: 'btn quiet', href: '#/trigrams', text: 'All eight trigrams' })));
    },
  });
}

export function trigramsView() {
  const [head, ...rest] = trigramsContent('h1');
  const view = h('section', { class: 'trigrams' }, head, brushMark(PAGE_BRUSH.trigrams), ...rest);
  linkRefsIn(view); // page names ("the Journal page")
  linkNamesIn(view); // the first mention of a person or a work
  return view;
}
