// Calligraphy: draw a character in textured ink and write it stroke by stroke. (Core: no text-specific code.)
// Stroke data: Make Me a Hanzi (Arphic Public License; data/strokes/ARPHICPL.TXT), 1024-unit em box, y up.
// The text's build writes data/strokes/<hex code point>.json for the characters it asks for.
import { h, s } from './ui.js';
import { openChar } from './notes.js';

let uid = 0;
const cache = new Map();

/** Stroke data for c, or null. Only a 404 stays cached as null; a failed or broken load is tried again next time. */
export function loadStrokes(c) {
  const key = c.codePointAt(0).toString(16);
  if (!cache.has(key)) {
    const p = fetch(`data/strokes/${key}.json`).then((r) => {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
    cache.set(key, p.catch(() => { cache.delete(key); return null; }));
  }
  return cache.get(key);
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const polyLen = (pts) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

function inkFilter(id) {
  return s('filter', { id, x: '-5%', y: '-5%', width: '110%', height: '110%' },
    s('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.032', numOctaves: '2', seed: String(7 + (uid % 5)), result: 'noise' }),
    s('feDisplacementMap', { in: 'SourceGraphic', in2: 'noise', scale: '13', xChannelSelector: 'R', yChannelSelector: 'G', result: 'rough' }),
    s('feGaussianBlur', { in: 'rough', stdDeviation: '1.1', result: 'soft' }),
    s('feMerge', {}, s('feMergeNode', { in: 'soft' }), s('feMergeNode', { in: 'rough' })));
}

/**
 * A calligraphy panel for character c, on a practice grid (米字格). A span, so it can sit in a button.
 * Returns { el, hide(), write(), showOrder(on), hasStrokes }. write() resolves true when it wrote to the end,
 * false when a newer write() or a page change stopped it. The strokes start hidden when they will be written
 * (motion allowed and IntersectionObserver present: see whenSeen), so the character never shows, blanks, and
 * writes. Without stroke data the panel shows c in the brush font.
 */
export async function brushPanel(c, { label, cls = '' } = {}) {
  const data = await loadStrokes(c);
  const wrap = h('span', { class: `brush${cls ? ` ${cls}` : ''}` });
  label = label || `The character ${c}, brushed`;
  if (!data) {
    wrap.append(h('span', { class: 'brush-fallback', role: 'img', 'aria-label': label },
      h('span', { lang: 'zh-Hant', 'aria-hidden': 'true', text: c })));
    return { el: wrap, hide: () => {}, write: async () => true, showOrder: () => {}, hasStrokes: false };
  }
  const id = `b${++uid}`;
  const startHidden = !reducedMotion() && 'IntersectionObserver' in window;
  const svg = s('svg', { class: 'brush-svg', viewBox: '0 0 1024 1024', role: 'img', 'aria-label': label });
  const defs = s('defs', {}, inkFilter(`${id}-ink`));
  const g = s('g', { transform: 'scale(1,-1) translate(0,-900)' });
  const guide = s('g', { class: 'brush-guide' });
  const ink = s('g', { class: 'brush-ink', filter: `url(#${id}-ink)` });
  const anim = [];
  data.strokes.forEach((d, i) => {
    guide.append(s('path', { d }));
    defs.append(s('clipPath', { id: `${id}-c${i}` }, s('path', { d })));
    const med = data.medians[i];
    const len = Math.ceil(polyLen(med)) + 140;
    const path = s('path', {
      class: 'brush-stroke',
      d: `M ${med.map((p) => p.join(' ')).join(' L ')}`,
      'clip-path': `url(#${id}-c${i})`,
      'stroke-dasharray': `${len} ${len}`,
      'stroke-dashoffset': startHidden ? String(len) : '0',
    });
    ink.append(path);
    anim.push({ path, len });
  });
  // Stroke-order numbers in unflipped coordinates (y down).
  const nums = s('g', { class: 'brush-order', 'aria-hidden': 'true' });
  data.medians.forEach((med, i) => {
    const [x, y] = med[0];
    nums.append(s('circle', { cx: x, cy: 900 - y, r: 34 }), s('text', { x, y: 900 - y + 12, 'text-anchor': 'middle', text: String(i + 1) }));
  });
  g.append(guide, ink);
  svg.append(defs, g, nums);
  wrap.append(svg);

  let running = 0;
  const reduced = () => reducedMotion();
  function hide() {
    if (reduced()) return;
    for (const { path, len } of anim) { path.style.transition = 'none'; path.style.strokeDashoffset = String(len); }
  }
  async function write() {
    const run = ++running;
    if (reduced()) {
      for (const { path } of anim) { path.style.transition = 'none'; path.style.strokeDashoffset = '0'; }
      return true;
    }
    hide();
    svg.getBoundingClientRect(); // commit the hidden state
    for (const { path, len } of anim) {
      if (run !== running || !svg.isConnected) return false;
      const ms = Math.round(180 + (len / 1024) * 650);
      path.style.transition = `stroke-dashoffset ${ms}ms cubic-bezier(.45,.05,.4,1)`;
      path.style.strokeDashoffset = '0';
      await new Promise((r) => setTimeout(r, ms + 110));
    }
    return run === running;
  }
  const showOrder = (on) => wrap.classList.toggle('show-order', on);
  return { el: wrap, hide, write, showOrder, hasStrokes: true };
}

/**
 * Write panels one after another. All are hidden first, so a later character does not stand finished while an
 * earlier one writes. A new call stops the one before it.
 */
export function writer(panels) {
  let seq = 0;
  return async () => {
    const my = ++seq;
    for (const p of panels) p.hide();
    for (const p of panels) {
      if (my !== seq) return;
      if (!(await p.write())) return;
    }
  };
}

/**
 * Call fn once, the first time el is at least `threshold` on screen (at once without IntersectionObserver).
 * The observer also stops when the page changes before that.
 */
export function whenSeen(el, fn, threshold = 0.6) {
  if (!('IntersectionObserver' in window)) { fn(); return; }
  const stop = () => { io.disconnect(); removeEventListener('hashchange', stop); };
  const io = new IntersectionObserver((ents) => {
    if (ents.some((x) => x.isIntersecting && x.intersectionRatio >= threshold - 0.01)) { stop(); fn(); }
  }, { threshold });
  io.observe(el);
  addEventListener('hashchange', stop);
}

/**
 * Page calligraphy: one or more characters, each brushed in a small grid beside its reading and meaning.
 * items: [{ c, py, en }]. The characters write themselves, one after another, when first seen; a tap writes
 * them again (a plain picture under reduced motion or without stroke data). A tap on a caption opens that
 * character's sheet (core/notes.js openChar). Returns a figure at once; the panels fill in when their stroke data loads.
 */
export function brushMark(items, { cls = '' } = {}) {
  const holder = h('span', { class: 'brush-mark-art' });
  // Each caption opens its character's sheet: the senses, the parts, the Shuowen, the old forms.
  const cap = h('figcaption', {}, items.map((i) => h('button', { type: 'button', class: 'bm-item', onclick: () => openChar(i.c) },
    h('span', { class: 'bm-zh', lang: 'zh-Hant', text: i.c }), ' ', h('span', { class: 'bm-py', text: i.py }), ' ', h('span', { class: 'bm-en', text: i.en }),
    h('span', { class: 'sr-only', text: ': open the character' }), h('span', { class: 'bm-more', 'aria-hidden': 'true', text: '›' }))));
  const fig = h('figure', { class: `brush-mark${cls ? ` ${cls}` : ''}` }, holder, cap);
  Promise.all(items.map((i) => brushPanel(i.c, { label: `${i.en}, written with a brush`, cls: 'small' }))).then((panels) => {
    const els = panels.map((p) => p.el);
    if (!panels.some((p) => p.hasStrokes) || reducedMotion()) { holder.append(...els); return; }
    const writeAll = writer(panels);
    holder.append(h('button', { type: 'button', class: 'brush-mark-btn', onclick: writeAll,
      'aria-label': items.length > 1 ? 'Write the characters again' : 'Write the character again' }, els));
    whenSeen(fig, writeAll, 0.5);
  });
  return fig;
}
