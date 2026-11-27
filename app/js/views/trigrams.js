// The eight trigrams and the two arrangements (Earlier Heaven, Later Heaven).
import { h, s } from '../core/ui.js';
import { TRIGRAMS, TRIGRAM_ORDER } from '../text/hexagram.js';
import { triFigure, picto } from '../text/figure.js';

const DIR_ANGLE = { S: 0, SW: 45, W: 90, NW: 135, N: 180, NE: 225, E: 270, SE: 315 };

function octagon(key, title, note) {
  const C = 130, R = 92;
  const svg = s('svg', { class: 'bagua', viewBox: '0 0 260 260', role: 'img', 'aria-label': title });
  const pts = [...Array(8)].map((_, i) => { const a = ((i * 45 - 90 + 22.5) * Math.PI) / 180; return `${C + 118 * Math.cos(a)},${C + 118 * Math.sin(a)}`; });
  svg.append(s('polygon', { class: 'oct', points: pts.join(' ') }));
  for (const name of TRIGRAM_ORDER) {
    // Chinese maps put south at the top.
    const a = DIR_ANGLE[TRIGRAMS[name][key]];
    const rad = ((a - 90) * Math.PI) / 180;
    const x = C + R * Math.cos(rad), y = C + R * Math.sin(rad);
    const g = s('g', { transform: `translate(${x} ${y}) rotate(${a}) translate(-12 -9)` });
    for (const c of [...triFigure(name, { size: 24 }).childNodes]) g.append(c);
    svg.append(g, s('text', { class: 'bagua-label', x: C + (R - 34) * Math.cos(rad), y: C + (R - 34) * Math.sin(rad) + 5, 'text-anchor': 'middle', text: name }));
  }
  svg.append(s('text', { class: 'bagua-dir', x: C, y: 14, 'text-anchor': 'middle', text: 'south' }));
  return h('figure', { class: 'bagua-fig' }, svg, h('figcaption', {}, h('b', { text: title }), ' ', note));
}

export function trigramsView() {
  return h('section', { class: 'trigrams' },
    h('h1', {}, 'The eight trigrams ', h('span', { class: 'zh', lang: 'zh-Hant', text: '八卦' })),
    h('p', { class: 'intro', text: 'Three lines, firm or open: eight figures. Each hexagram is one of them over another. The names, images, qualities, and family roles here come from the 說卦 (Discussion of the Trigrams), one of the Ten Wings.' }),
    h('ul', { class: 'tri-cards' }, TRIGRAM_ORDER.map((name) => {
      const t = TRIGRAMS[name];
      return h('li', {}, h('div', { class: 'tri-top' }, triFigure(name, { size: 40 }), picto(name, { size: 38 })),
        h('p', {}, h('b', { lang: 'zh-Hant', class: 'tri-zh', text: name }), ` ${t.py}`),
        h('p', {}, h('span', { lang: 'zh-Hant', text: t.image }), ` ${t.imageEn} · `, h('span', { lang: 'zh-Hant', text: t.attr }), ` ${t.attrEn}`),
        h('p', { class: 'muted small', text: `${t.family} · ${t.season}` }));
    })),
    h('div', { class: 'baguas' },
      octagon('earlier', 'Earlier Heaven (先天).', 'Each trigram faces its opposite across the circle: sky and earth, fire and water, thunder and wind, mountain and lake. A picture of balance, traditionally given to Fuxi.'),
      octagon('later', 'Later Heaven (後天).', 'The trigrams in the order of the seasons and the compass, from thunder in the east (spring) round to the mountain in the north-east. A picture of the year turning, traditionally given to King Wen.')),
    h('p', { class: 'muted small', text: 'On Chinese maps south is at the top: the ruler faces south. The family roles are a Ten Wings scheme; they map the trigrams onto a household, not onto fixed natures.' }));
}
