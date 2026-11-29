// Browse the 64: the received sequence, the trigram grid, and Shao Yong's circle.
import { h, s, fill } from '../core/ui.js';
import { getText, getIndex } from '../text/data.js';
import { bitsOf, numberOf, trigramsOf, TRIGRAMS, TRIGRAM_ORDER, TRIGRAM_LINES } from '../text/hexagram.js';
import { figure, hexFigure, picto, fuxiAngle, fuxiBitsAt } from '../text/figure.js';
import { attachPicker, readout } from './picker.js';
import { brushMark } from '../core/brush.js';
import { PAGE_BRUSH } from '../text/calligraphy.js';
import { openTrigram } from './trigrams.js';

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
  if (v === 'grid') fill(body, grid(text, idx));
  if (v === 'circle') fill(body, circle(text, idx));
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


/** What a picker link says: everything the card shows, for a screen reader. */
function label(text, idx, n) {
  const { upper, lower } = trigramsOf(n);
  return `${n} ${text[n - 1].name}, ${idx[n]?.en || ''}: ${TRIGRAMS[upper].imageEn} over ${TRIGRAMS[lower].imageEn}`;
}

function grid(text, idx) {
  const card = readout(text, idx);
  const links = new Map(), cells = new Map(), at_ = [];
  const colHead = [], rowHead = [], rows = [];
  // Each header is a button that opens its trigram's drawer.
  const triBtn = (t, side) => h('button', { type: 'button', class: 'tri-head', 'aria-label': `${t} ${TRIGRAMS[t].py}, ${TRIGRAMS[t].imageEn}, ${side} trigram: more about it`, onclick: () => openTrigram(t) },
    picto(t, { size: 24 }), h('span', { lang: 'zh-Hant', text: t }));
  const head = h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'sr-only', text: 'Lower trigram / upper trigram' })),
    TRIGRAM_ORDER.map((u, c) => (colHead[c] = h('th', { scope: 'col' }, triBtn(u, 'upper')))));
  const tb = h('tbody');
  TRIGRAM_ORDER.forEach((lo, r) => {
    rowHead[r] = h('th', { scope: 'row' }, triBtn(lo, 'lower'));
    rows[r] = h('tr', {}, rowHead[r]);
    at_[r] = [];
    TRIGRAM_ORDER.forEach((up, c) => {
      const n = numberOf([...TRIGRAM_LINES[lo], ...TRIGRAM_LINES[up]]);
      const a = h('a', { href: `#/h/${n}`, 'data-n': n, 'aria-label': label(text, idx, n) },
        h('span', { class: 'fig-in' }, hexFigure(n, { size: 30 })), h('span', { class: 'num', text: n }));
      const td = h('td', { 'data-n': n }, a);
      links.set(n, a); cells.set(n, { td, r, c }); at_[r][c] = n;
      rows[r].append(td);
    });
    tb.append(rows[r]);
  });
  const t = h('table', { class: 'tri-grid picker' }, h('thead', {}, head), tb);
  const bubble = h('div', { class: 'bubble', 'aria-hidden': 'true' });

  const mark = (n, on) => {
    const { td, r, c } = cells.get(n);
    td.classList.toggle('on', on);
    rowHead[r].classList.toggle('on', on);
    colHead[c].classList.toggle('on', on);
    for (const cell of cells.values()) if (cell.r === r || cell.c === c) cell.td.classList.toggle('band', on);
  };
  let drawn = null;
  const show = (n, { sliding = false, x = 0, y = 0 } = {}) => {
    if (n !== drawn) {
      if (drawn) mark(drawn, false);
      if (n) mark(n, true);
      card.set(n);
      drawn = n;
    }
    bubble.classList.toggle('show', Boolean(n && sliding));
    if (n && sliding) {
      if (bubble.dataset.n !== String(n)) fill(bubble, hexFigure(n, { size: 44 }), h('span', { text: n }));
      bubble.dataset.n = n;
      // Beside the finger, on the side with more room, so it covers neither the finger nor the next row.
      const left = cells.get(n).c >= 4 ? x - 76 - 30 : x + 30;
      const bx = Math.min(Math.max(left, 6), innerWidth - 82);
      const by = Math.min(Math.max(y - 44, 6), innerHeight - 94);
      bubble.style.transform = `translate(${Math.round(bx)}px, ${Math.round(by)}px)`;
    }
  };
  const at = (x, y) => {
    const td = document.elementFromPoint(x, y)?.closest?.('td[data-n]');
    return td && t.contains(td) ? Number(td.dataset.n) : null;
  };
  const STEP = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
  const move = (n, key) => {
    const { r, c } = cells.get(n);
    const [dr, dc] = STEP[key] || [0, 0];
    return at_[r + dr]?.[c + dc] ?? null;
  };
  attachPicker(t, { at, show, links, move });
  return h('div', {}, h('p', { class: 'muted small', text: 'Rows: the lower trigram. Columns: the upper. Every figure is one image over another. Tap a trigram to read about it.' }),
    card.el, h('div', { class: 'scroll-x' }, t), bubble);
}

function circle(text, idx) {
  const card = readout(text, idx);
  const R = 150, C = 190, STEP = 360 / 64;
  const svg = s('svg', { class: 'fuxi picker', viewBox: '0 0 380 380', role: 'group', 'aria-label': 'The sixty-four in a circle' });
  svg.append(s('circle', { class: 'ring', cx: C, cy: C, r: R + 22 }), s('circle', { class: 'ring', cx: C, cy: C, r: R - 24 }));
  // The yin–yang turn at the centre, drawn as two arcs: the circle's own lesson.
  svg.append(s('g', { class: 'taiji' },
    s('path', { class: 'taiji-a', d: `M${C} ${C - 52} A52 52 0 0 1 ${C} ${C + 52} A26 26 0 0 1 ${C} ${C} A26 26 0 0 0 ${C} ${C - 52} Z` }),
    s('path', { class: 'taiji-b', d: `M${C} ${C - 52} A52 52 0 0 0 ${C} ${C + 52} A26 26 0 0 1 ${C} ${C} A26 26 0 0 0 ${C} ${C - 52} Z` })));
  const pointer = s('line', { class: 'pointer', x1: C, y1: C, x2: C, y2: C });
  svg.append(pointer);
  const links = new Map(), slotOf = new Map(), atSlot = [];
  for (let n = 1; n <= 64; n++) {
    const bits = bitsOf(n);
    const a = fuxiAngle(bits);
    const k = Math.floor(a / STEP);
    slotOf.set(n, k); atSlot[k] = n;
    const rad = ((a - 90) * Math.PI) / 180;
    const x = C + R * Math.cos(rad), y = C + R * Math.sin(rad);
    const fig = figure(bits, { size: 14 });
    const link = s('a', { href: `#/h/${n}`, 'data-n': n, 'aria-label': label(text, idx, n) });
    // Bottom line toward the centre: rotate so the figure's base faces inward.
    const inner = s('g', { class: 'fig-in' });
    for (const c of [...fig.childNodes]) inner.append(c);
    link.append(s('g', { transform: `translate(${x} ${y}) rotate(${a}) translate(-7 -10)` }, inner));
    links.set(n, link);
    svg.append(link);
  }
  const centre = s('g', { class: 'centre', 'aria-hidden': 'true' });
  svg.append(centre);

  const near = (n, d) => atSlot[(slotOf.get(n) + d + 64) % 64];
  let drawn = null;
  const show = (n) => {
    if (n === drawn) return;
    if (drawn) links.get(drawn).classList.remove('on');
    drawn = n;
    card.set(n);
    svg.classList.toggle('has-on', Boolean(n));
    if (!n) { fill(centre); return; }
    links.get(n).classList.add('on');
    const rad = (((slotOf.get(n) + 0.5) * STEP - 90) * Math.PI) / 180;
    pointer.setAttribute('x2', (C + (R - 34) * Math.cos(rad)).toFixed(1));
    pointer.setAttribute('y2', (C + (R - 34) * Math.sin(rad)).toFixed(1));
    const big = hexFigure(n, { size: 56 });
    big.setAttribute('x', C - 28);
    big.setAttribute('y', C - 46);
    fill(centre, s('circle', { class: 'centre-disc', cx: C, cy: C, r: 66 }), big,
      s('text', { class: 'centre-n', x: C, y: C + 38, text: n }));
  };
  const at = (x, y, sliding) => {
    const b = svg.getBoundingClientRect();
    if (!b.width) return null;
    const k = 380 / b.width;
    const dx = (x - b.left) * k - C, dy = (y - b.top) * k - C, r = Math.hypot(dx, dy);
    if (sliding) {
      if (x < b.left - 24 || x > b.right + 24 || y < b.top - 24 || y > b.bottom + 24) return null; // off: let go to cancel
      if (r < 40) return undefined; // near the centre the angle jumps: keep the pick
    } else if (r < 66) return drawn; // the centre disc shows the pick: a tap there opens it
    else if (r < R - 46 || r > R + 36) return null; // a tap picks only on the ring
    return numberOf(fuxiBitsAt((Math.atan2(dx, -dy) * 180) / Math.PI));
  };
  const move = (n, key) => ({ ArrowRight: near(n, 1), ArrowDown: near(n, 1), ArrowLeft: near(n, -1), ArrowUp: near(n, -1) })[key] ?? null;
  attachPicker(svg, { at, show, links, move });
  return h('div', {}, card.el, svg, h('p', { class: 'muted small', text: 'Shao Yong’s circle (11th century): read the figures as numbers from 63 to 0, and the firm lines wax down the left and wane down the right. 乾 sits at the top, 坤 at the bottom. The Jesuit Joachim Bouvet sent a copy to Leibniz in 1701, and Leibniz saw his binary numbers in it.' }));
}
