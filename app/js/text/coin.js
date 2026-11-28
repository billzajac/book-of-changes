import { s } from '../core/ui.js';

// A Tang Kaiyuan Tongbao inspired the face and crescent reverse. A coin in flight shows neither mark.
export function coinFace(value) {
  const legend = [['開', 0, -14], ['元', 0, 30], ['通', 22, 7], ['寶', -22, 7]];
  const marks = value === 3
    ? s('g', { class: 'coin-legend', lang: 'zh-Hant', 'text-anchor': 'middle' },
      legend.map(([text, x, y]) => s('text', { x, y, text })))
    : value === 2 ? s('path', { class: 'coin-crescent', d: 'M-18-17 Q-3-36 17-20 Q-2-27-18-17Z' }) : null;
  return s('g', { class: 'coin-face', 'aria-hidden': 'true' },
    s('circle', { class: 'coin-surface', r: 38 }),
    s('circle', { class: 'coin-rim', r: 34.5 }),
    s('path', { class: 'coin-glint', d: 'M-36 3 A36 36 0 0 1 10-34.6 M-32 18 A36 36 0 0 1-34 12' }),
    s('path', { class: 'coin-patina', d: 'M-32-10q1-7 7-12l4 1-2 5-4 1-1 5z M24 13l5-3 2 2-4 7-6 2 1-5z M-11 28l3-2 4 2-1 3-5-1z' }),
    s('rect', { class: 'coin-hole', x: -8.5, y: -8.5, width: 17, height: 17 }),
    s('path', { class: 'coin-glint', d: 'M-10 9.5 V-10 H9.5' }),
    marks);
}
