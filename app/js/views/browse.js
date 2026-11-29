// Browse the 64: the received sequence, the trigram grid, and Shao Yong's circle.
import { h, s, fill } from '../core/ui.js';
import { getText, getIndex } from '../text/data.js';
import { bitsOf, numberOf, TRIGRAMS, TRIGRAM_ORDER, TRIGRAM_LINES } from '../text/hexagram.js';
import { figure, hexFigure, picto, fuxiAngle } from '../text/figure.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';

const VIEWS = { sequence: 'Sequence', grid: 'Trigram grid', circle: 'Circle' };

export async function browseView(v = 'sequence') {
  if (!VIEWS[v]) v = 'sequence';
  const [text, idx] = await Promise.all([getText(), getIndex()]);
  const body = h('div', {});
  const root = h('section', { class: 'browse' },
    h('h1', { text: 'The sixty-four' }),
    brushMark(PAGE_BRUSH.browse),
    h('nav', { class: 'seg', 'aria-label': 'Arrangement' }, Object.entries(VIEWS).map(([k, label]) =>
      h('a', { href: `#/browse?v=${k}`, class: k === v ? 'on' : null, 'aria-current': k === v ? 'page' : null, text: label }))),
    body);
  if (v === 'sequence') fill(body, sequence(text, idx));
  if (v === 'grid') fill(body, grid(text));
  if (v === 'circle') fill(body, circle(text));
  return root;
}

function sequence(text, idx) {
  const part = (title, from, to, note) => h('div', { class: 'canon' }, h('h2', {}, title), h('p', { class: 'muted small', text: note }),
    h('ol', { class: 'seq-grid', start: from }, text.slice(from - 1, to).map((t) => h('li', {}, h('a', { href: `#/h/${t.n}` },
      hexFigure(t.n, { size: 34 }), h('span', { class: 'n', text: t.n }), h('span', { class: 'nm', lang: 'zh-Hant', text: t.name }),
      h('span', { class: 'en muted', text: idx[t.n]?.en || '' }))))));
  return h('div', {},
    part('Upper Canon', 1, 30, 'From sky and earth (1, 2) to water and fire doubled (29, 30).'),
    part('Lower Canon', 31, 64, 'From mutual feeling (31) to “not yet across” (64): the book ends open.'),
    h('p', { class: 'muted small', text: 'The received order pairs each figure with its inverse (seen upside down) or, where that is the same figure, its opposite.' }));
}

function grid(text) {
  const t = h('table', { class: 'tri-grid' });
  const head = h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr-only', text: 'Lower trigram / upper trigram' })),
    TRIGRAM_ORDER.map((u) => h('th', { scope: 'col' }, picto(u, { size: 22 }), h('span', { lang: 'zh-Hant', text: u }))));
  t.append(h('thead', {}, head));
  const tb = h('tbody');
  for (const lo of TRIGRAM_ORDER) {
    const row = h('tr', {}, h('th', { scope: 'row' }, picto(lo, { size: 22 }), h('span', { lang: 'zh-Hant', text: lo })));
    for (const up of TRIGRAM_ORDER) {
      const n = numberOf([...TRIGRAM_LINES[lo], ...TRIGRAM_LINES[up]]);
      row.append(h('td', {}, h('a', { href: `#/h/${n}`, 'aria-label': `${n} ${text[n - 1].name}: ${TRIGRAMS[up].imageEn} over ${TRIGRAMS[lo].imageEn}` },
        hexFigure(n, { size: 24 }), h('span', { text: n }))));
    }
    tb.append(row);
  }
  t.append(tb);
  return h('div', {}, h('p', { class: 'muted small', text: 'Rows: the lower trigram. Columns: the upper. Every figure is one image over another.' }),
    h('div', { class: 'scroll-x' }, t));
}

function circle(text) {
  const R = 150, C = 190;
  const svg = s('svg', { class: 'fuxi', viewBox: '0 0 380 380', role: 'group', 'aria-label': 'The sixty-four in a circle' });
  svg.append(s('circle', { class: 'ring', cx: C, cy: C, r: R + 22 }), s('circle', { class: 'ring', cx: C, cy: C, r: R - 24 }));
  // The yin–yang turn at the centre, drawn as two arcs: the circle's own lesson.
  svg.append(s('path', { class: 'taiji-a', d: `M${C} ${C - 52} A52 52 0 0 1 ${C} ${C + 52} A26 26 0 0 1 ${C} ${C} A26 26 0 0 0 ${C} ${C - 52} Z` }),
    s('path', { class: 'taiji-b', d: `M${C} ${C - 52} A52 52 0 0 0 ${C} ${C + 52} A26 26 0 0 1 ${C} ${C} A26 26 0 0 0 ${C} ${C - 52} Z` }));
  for (let n = 1; n <= 64; n++) {
    const bits = bitsOf(n);
    const a = fuxiAngle(bits);
    const rad = ((a - 90) * Math.PI) / 180;
    const x = C + R * Math.cos(rad), y = C + R * Math.sin(rad);
    const fig = figure(bits, { size: 14 });
    const g = s('a', { href: `#/h/${n}`, 'aria-label': `${n} ${text[n - 1].name}` });
    // Bottom line toward the centre: rotate so the figure's base faces inward.
    const inner = s('g', { transform: `translate(${x} ${y}) rotate(${a}) translate(-7 -10)` });
    for (const c of [...fig.childNodes]) inner.append(c);
    g.append(s('title', { text: `${n} ${text[n - 1].name}` }), inner);
    svg.append(g);
  }
  return h('div', {}, svg, h('p', { class: 'muted small', text: 'Shao Yong’s circle (11th century): read the figures as numbers from 63 to 0, and the firm lines wax down the left and wane down the right. 乾 sits at the top, 坤 at the bottom. The Jesuit Joachim Bouvet sent a copy to Leibniz in 1701, and Leibniz saw his binary numbers in it.' }));
}
