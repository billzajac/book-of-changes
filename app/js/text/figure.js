// Drawing: hexagram figures, trigram pictograms, the Fuxi circle positions.
import { s } from '../core/ui.js';
import { bitsOf, TRIGRAM_LINES } from './hexagram.js';

/**
 * A hexagram (or trigram) figure. bits bottom → top. Options:
 *  moving: positions 1–6 that move (marked), highlight: one position to emphasize,
 *  ghostFrom: lines at or above this index drawn as empty slots (for the cast build-up).
 */
export function figure(bits, { size = 64, moving = [], highlight = null, ghostFrom = 99, label = null, values = null } = {}) {
  const n = bits.length;
  const lh = Math.max(3, Math.round(size / 9));
  const gap = Math.round(lh * 0.85);
  const hgt = lh * n + gap * (n - 1);
  const svg = s('svg', {
    class: 'fig', width: size, height: hgt, viewBox: `0 0 ${size} ${hgt}`,
    role: label ? 'img' : null, 'aria-label': label, 'aria-hidden': label ? null : 'true',
  });
  for (let i = 0; i < n; i++) {
    const y = hgt - lh - i * (lh + gap);
    const pos = i + 1;
    const cls = ['ln', bits[i] ? 'firm' : 'open', moving.includes(pos) ? 'moving' : null, highlight === pos ? 'hi' : null, i >= ghostFrom ? 'ghost' : null].filter(Boolean).join(' ');
    const g = s('g', { class: cls, 'data-pos': pos });
    if (bits[i]) g.append(s('rect', { x: 0, y, width: size, height: lh, rx: lh * 0.18 }));
    else {
      const cut = size * 0.16;
      const w = (size - cut) / 2;
      g.append(s('rect', { x: 0, y, width: w, height: lh, rx: lh * 0.18 }), s('rect', { x: w + cut, y, width: w, height: lh, rx: lh * 0.18 }));
    }
    svg.append(g);
  }
  return svg;
}

export const hexFigure = (n, opts = {}) => figure(bitsOf(n), opts);
export const triFigure = (name, opts = {}) => figure(TRIGRAM_LINES[name], { size: 34, ...opts });

/** Line values 6–9 → figure of the cast with old lines marked. */
export function castFigure(values, opts = {}) {
  const bits = values.map((v) => (v === 7 || v === 9 ? 1 : 0));
  const moving = values.flatMap((v, i) => (v === 6 || v === 9 ? [i + 1] : []));
  return figure(bits, { ...opts, moving });
}

// Pictograms for the eight images, drawn as ink lines on a 32×32 grid.
const PICTO = {
  乾: ['M3 22 Q16 4 29 22', 'M7 26 Q16 12 25 26', 'M11 29 Q16 21 21 29'],                       // sky: the turning vault
  兌: ['M3 20 Q8 16 13 20 T23 20 T33 20', 'M3 25 Q8 21 13 25 T23 25 T33 25', 'M9 14 Q16 9 23 14'],   // lake: still water, a smile
  離: ['M16 4 C22 12 24 16 21 22 C19 26 13 26 11 22 C8 16 12 13 16 4 Z', 'M16 14 C18 18 18 21 16 23 C14 21 14 18 16 14 Z'], // fire
  震: ['M19 3 L10 17 L17 17 L12 29 L24 13 L17 13 L22 3 Z'],                                        // thunder
  巽: ['M3 10 Q14 6 20 10 T30 9', 'M2 17 Q12 13 22 17 T31 15', 'M5 24 Q13 21 19 24 T28 23'],        // wind
  坎: ['M2 10 Q6 6 10 10 T18 10 T26 10 T34 10', 'M2 17 Q6 13 10 17 T18 17 T26 17 T34 17', 'M2 24 Q6 20 10 24 T18 24 T26 24 T34 24'], // water
  艮: ['M2 28 L12 10 L17 18 L22 8 L30 28 Z'],                                                     // mountain
  坤: ['M3 12 H29', 'M3 18 H13 M19 18 H29', 'M3 24 H29', 'M16 8 V28'],                             // earth: fields
};
export function picto(name, { size = 28, label = null } = {}) {
  const svg = s('svg', { class: `picto picto-${name}`, width: size, height: size, viewBox: '0 0 32 32', role: label ? 'img' : null, 'aria-label': label, 'aria-hidden': label ? null : 'true' });
  for (const d of PICTO[name]) svg.append(s('path', { d }));
  return svg;
}

/** Shao Yong's circle: value with line 1 most significant; 乾 (63) at the top, the left half runs down 63→32, the right half 31→0. Returns angle in degrees, 0 = top, clockwise. */
export function fuxiAngle(bits) {
  const v = bits.reduce((acc, b, i) => acc + b * 2 ** (5 - i), 0);
  const step = 360 / 64;
  return v >= 32 ? 360 - (63 - v + 0.5) * step : (31 - v + 0.5) * step;
}

/** The inverse of fuxiAngle: the bits of the figure whose slot holds this angle (degrees, 0 = top, clockwise). */
export function fuxiBitsAt(deg) {
  const k = Math.floor((((deg % 360) + 360) % 360) / (360 / 64)); // slot 0–63, clockwise from the top
  const v = k >= 32 ? k : 31 - k;
  return Array.from({ length: 6 }, (_, i) => (v >> (5 - i)) & 1);
}
