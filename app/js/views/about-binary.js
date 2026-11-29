// About, chapter 4: binary and logic. Leibniz and Bouvet; a figure whose six lines can be tapped; the four
// relations as bit operations (Opposite 錯 = NOT, Inverse 綜 = reverse, Becomes 之 = XOR with a mask,
// Nuclear 互 = two overlapping windows), the algebra, and the 64 figures in binary order.
// The relations come from hexagram.js (opposite, inverse, nuclear, readCast), so the page and the hexagram
// pages cannot disagree; the bit operations in text/story.js are what the page shows (tests/binary.test.js).
import { h, fill } from '../core/ui.js';
import { numberOf, bitsOf, opposite, inverse, nuclear, readCast, trigramsOf } from '../text/hexagram.js';
import { figure } from '../text/figure.js';
import { binaryOf, bitsOfValue, notBits, reverseBits, xorBits, nuclearBits, castValues } from '../text/story.js';
import { whyLink } from '../text/explain.js';
import { chapterKicker } from './about-map.js';
import { hanText } from '../core/notes.js';

const str = (bits) => bits.join('');

/** Six line buttons (bottom → top) that flip the line they show. Returns { el, draw(bits) }. */
export function lineToggles(onFlip) {
  const lines = [0, 1, 2, 3, 4, 5].map((i) => h('button', { type: 'button', class: 'lz-line', onclick: () => onFlip(i) },
    h('span', { class: 'lz-bar' }), h('span', { class: 'lz-bar' })));
  const el = h('div', { class: 'lz-fig', role: 'group', 'aria-label': 'Six lines, bottom to top' }, lines);
  const draw = (bits) => lines.forEach((l, i) => {
    l.setAttribute('class', `lz-line ${bits[i] ? 'firm' : 'open'}`);
    l.setAttribute('aria-label', `Line ${i + 1}: ${bits[i] ? 'firm, 1' : 'open, 0'}. Tap to change it.`);
  });
  return { el, draw };
}

/** "42. Name" as a link to the hexagram's page. */
const hexLink = (n, index) => h('a', { class: 'ref', href: `#/h/${n}`, text: `${n}. ${index?.[n]?.en || 'Hexagram'}` });

export function binarySection(index) {
  const state = { bits: bitsOfValue(42), mask: [0, 0, 0, 1, 0, 0] };
  const fig = lineToggles((i) => { state.bits[i] ^= 1; draw(); });
  const out = { bits: h('p', { class: 'lz-bits' }), value: h('p', { class: 'lz-value' }), link: h('p', { class: 'lz-link' }), tri: h('p', { class: 'small muted bin-tri' }) };

  // One row per relation: its name, the operation on the bits, the figure it gives, and a link.
  const row = (key, name, han, op) => {
    const r = { fig: h('div', { class: 'op-fig' }), calc: h('p', { class: 'op-calc' }), link: h('p', { class: 'op-link' }), extra: h('p', { class: 'small muted op-extra' }) };
    r.el = h('li', { class: `op-row op-${key}` },
      h('div', { class: 'op-hd' }, h('b', {}, `${name} `, hanText(han)), h('span', { class: 'op-k', text: op }), whyLink(key)),
      h('div', { class: 'op-body' }, r.fig, h('div', {}, r.calc, r.link, r.extra)));
    return r;
  };
  const rows = { opposite: row('opposite', 'Opposite', '錯', 'NOT'), inverse: row('inverse', 'Inverse', '綜', 'reverse'),
    becomes: row('becomes', 'Becomes', '之', 'XOR'), nuclear: row('nuclear', 'Nuclear', '互', 'windows') };

  const maskBtns = [0, 1, 2, 3, 4, 5].map((i) => h('button', { type: 'button', class: 'mask-btn', 'aria-pressed': 'false', onclick: () => { state.mask[i] ^= 1; draw(); } }, String(i + 1)));
  rows.becomes.el.append(h('div', { class: 'mask', role: 'group', 'aria-label': 'Which lines move' },
    h('span', { class: 'small muted', text: 'Lines that move:' }), maskBtns));

  const algebra = h('ul', { class: 'algebra' });
  const cells = Array.from({ length: 64 }, (_, v) => h('button', { type: 'button', class: 'bin-cell', onclick: () => { state.bits = bitsOfValue(v); draw(); } }, String(v)));
  const gridNote = h('p', { class: 'small muted' });
  // The one live region of the page: the figure now shown, as a short sentence.
  const live = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });

  function draw() {
    const x = state.bits;
    const n = numberOf(x);
    const b = binaryOf(x);
    fig.draw(x);
    out.bits.textContent = b.bits;
    out.value.textContent = `= ${b.value}`;
    fill(out.link, hexLink(n, index));
    live.textContent = `Hexagram ${n}, ${index?.[n]?.en || ''}. Binary ${b.bits}, ${b.value}.`;
    const t = trigramsOf(n);
    fill(out.tri, `Lower trigram: bits 1–3, ${str(x.slice(0, 3))} `, hanText(t.lower), `. Upper trigram: bits 4–6, ${str(x.slice(3))} `, hanText(t.upper), '.');

    const opp = opposite(n);
    const inv = inverse(n);
    const nuc = nuclear(n);
    const drawRow = (r, bits, calc, to, extra = '') => {
      fill(r.fig, figure(bits, { size: 40 }));
      fill(r.calc, calc);
      fill(r.link, to ? hexLink(to, index) : null);
      r.extra.textContent = extra;
    };
    drawRow(rows.opposite, notBits(x), `NOT ${b.bits} = ${str(notBits(x))}`, opp);
    drawRow(rows.inverse, reverseBits(x), `reverse ${b.bits} = ${str(reverseBits(x))}`, inv,
      inv === n ? 'This figure reads the same upside down: it is its own inverse.' : inv === opp ? 'Here the inverse and the opposite are the same figure.' : '');
    const moving = state.mask.flatMap((m, i) => (m ? [i + 1] : []));
    const cast = readCast(castValues(x, state.mask));
    if (cast.relating) {
      drawRow(rows.becomes, xorBits(x, state.mask), `${b.bits} XOR ${str(state.mask)} = ${str(xorBits(x, state.mask))}`, cast.relating,
        `Line${moving.length > 1 ? 's' : ''} ${moving.join(', ')} move${moving.length > 1 ? '' : 's'}. A moving line flips; a still line stays.`);
    } else {
      drawRow(rows.becomes, x, `${b.bits} XOR 000000 = ${b.bits}`, null, 'No line moves, so the moment stays as it is. Tap a line number.');
    }
    maskBtns.forEach((btn, i) => {
      btn.setAttribute('aria-pressed', String(Boolean(state.mask[i])));
      btn.setAttribute('aria-label', `Line ${i + 1} ${state.mask[i] ? 'moves' : 'stays'}`);
    });
    const nb = nuclearBits(x);
    drawRow(rows.nuclear, nb, `bits 2–4: ${str(x.slice(1, 4))}, bits 3–5: ${str(x.slice(2, 5))} → ${str(nb)}`, nuc);

    const m = str(state.mask);
    fill(algebra,
      h('li', {}, h('b', { text: 'NOT NOT x = x. ' }), `NOT ${str(notBits(x))} = ${b.bits}. The opposite of the opposite is the figure you started with.`),
      h('li', {}, h('b', { text: 'reverse(reverse x) = x. ' }), `Turn the figure upside down twice, and it is back: ${b.bits}.`),
      h('li', {}, h('b', { text: 'NOT reverse x = reverse NOT x. ' }), `Both give ${str(notBits(reverseBits(x)))}: the order of the two steps does not matter.`),
      h('li', {}, h('b', { text: 'x XOR m XOR m = x. ' }), `${b.bits} XOR ${m} XOR ${m} = ${str(xorBits(xorBits(x, state.mask), state.mask))}. The same lines moving twice bring the figure back.`));

    const vx = b.value;
    const vo = binaryOf(bitsOf(opp)).value;
    const vi = binaryOf(bitsOf(inv)).value;
    cells.forEach((c, v) => {
      const cls = ['bin-cell', v === vx ? 'cur' : null, v === vo ? 'opp' : null, v === vi && v !== vx ? 'inv' : null].filter(Boolean).join(' ');
      c.setAttribute('class', cls);
      const k = numberOf(bitsOfValue(v));
      c.setAttribute('aria-label', `${v}: ${k}. ${index?.[k]?.en || 'Hexagram'}${v === vx ? ', this figure' : v === vo ? ', its opposite' : v === vi ? ', its inverse' : ''}`);
      c.setAttribute('aria-pressed', String(v === vx));
    });
    gridNote.textContent = `This figure is ${vx}. Its opposite is ${vo}${vx + vo === 63 ? ` (${vx} + ${vo} = 63)` : ''}. Its inverse is ${vi}${vi === vx ? ', the figure itself' : ''}.`;
  }
  draw();

  return h('section', { id: 'binary', class: 'chapter binary' },
    chapterKicker(4, 'Binary and logic'),
    h('h2', { text: 'Binary and logic' }),
    h('p', { text: 'In 1701 the Jesuit missionary Joachim Bouvet sent a diagram of the hexagrams to Gottfried Wilhelm Leibniz. Leibniz was a German polymath, best known for his mathematics: he and Isaac Newton each developed calculus. The diagram reached him in 1703. Leibniz saw in it the binary numbers he had worked out. He published them that year as “Explication de l’arithmétique binaire”.' }),
    h('p', { text: 'Read the lines from the bottom up. Write 1 for a firm line and 0 for an open line; the bottom line gives the leftmost digit. Then 坤 is 0 and 乾 is 63, and the 64 hexagrams are the numbers 0 to 63. This binary number is not the hexagram’s number in the book: the figure below starts as 101010, which is 42, and in the book it is hexagram 63. Tap a line to see both numbers change.' }),
    h('div', { class: 'lz bin-lz' }, fig.el, h('div', { class: 'lz-out' }, out.bits, out.value, out.link), live),
    out.tri,
    h('h3', { text: 'The relations are operations on the bits' }),
    h('p', { text: 'Each hexagram page shows a few figures related to the one you read. Each relation is a simple rule on the six bits. A logician would call them operators.' }),
    h('ul', { class: 'ops' }, rows.opposite.el, rows.inverse.el, rows.becomes.el, rows.nuclear.el),
    h('h3', { text: 'A small algebra' }),
    h('p', { text: 'The rules fit together. Here they are with the figure above as x.' }),
    algebra,
    h('h3', { text: 'All 64 in binary order' }),
    h('p', { text: 'This is the order of Shao Yong’s diagram, the one Leibniz saw: 0 to 63. Tap a number to choose that figure.' }),
    h('div', { class: 'bin-grid', role: 'group', 'aria-label': 'The 64 figures, 0 to 63' }, cells),
    h('p', { class: 'bin-key small' }, h('span', { class: 'key cur', text: 'this figure' }), h('span', { class: 'key opp', text: 'opposite' }), h('span', { class: 'key inv', text: 'inverse' })),
    gridNote);
}
