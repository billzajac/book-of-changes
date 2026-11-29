// The map strip: four small steps that tie the pages together. A cast gives the moment; some lines move;
// the moving lines make what it becomes. Each step links to its explanation, and "you are here" marks one.
//
// mapStrip(step, { from, to } = {}) → <nav class="map-strip">
//   step  1..4, or 'cast' | 'moment' | 'moving' | 'becomes': the step you are on (null or 0: none marked)
//   from  hexagram number of the moment (optional): shown under step 2
//   to    hexagram number it becomes (optional): shown under step 4
// Place it anywhere: the cast result, a hexagram page, the How page, the About page. Style: .map-strip in app.css.
import { h } from '../core/ui.js';

export const MAP_STEPS = [
  { id: 'cast', label: 'Cast', zh: '', href: '#/how?s=numbers', hint: 'how the numbers come' },
  { id: 'moment', label: 'The moment', zh: '本卦', href: '#/about?s=big-picture', hint: 'a hexagram for now' },
  { id: 'moving', label: 'Moving lines', zh: '變', href: '#/how?s=moment', hint: 'a six or a nine turns' },
  { id: 'becomes', label: 'What it becomes', zh: '之卦', href: '#/how?s=moment', hint: 'the figure it goes to' },
];

const indexOf = (step) => (typeof step === 'number' ? step - 1 : MAP_STEPS.findIndex((x) => x.id === step));

export function mapStrip(step, { from, to } = {}) {
  const at = indexOf(step);
  const nav = h('nav', { class: 'map-strip', 'aria-label': 'Where you are in the book: cast, moment, moving lines, what it becomes' });
  const list = h('ol', {});
  MAP_STEPS.forEach((x, i) => {
    const here = i === at;
    const num = i === 1 ? from : i === 3 ? to : null;
    list.append(h('li', { class: here ? 'here' : null },
      h('a', { href: x.href, 'aria-current': here ? 'step' : null, title: x.hint },
        h('span', { class: 'ms-n', 'aria-hidden': 'true', text: String(i + 1) }),
        h('span', { class: 'ms-t' }, x.label, num ? h('span', { class: 'ms-num', text: ` ${num}` }) : null),
        here ? h('span', { class: 'ms-here', text: 'you are here' }) : null)));
  });
  nav.append(list);
  return nav;
}
