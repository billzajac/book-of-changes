// Chinese text as vertical columns: read top to bottom, columns right to left. (Core, for texts in Han characters.)
// columnModel(text) is pure: lines → clauses → cells. A cell is one character with the marks after it, and an
// opening mark (「『《) joins the character after it, so a column never starts with a closing mark and never ends
// with an opening one. In the "Lines" layout each clause starts a new column, so its last mark sits at the
// column's end; "As printed" runs the text on, as old books did.
// zhColumn(text, opts) renders the model. The pack gives the character node (opts.char), usually a button.
import { h } from './ui.js';

/** Vertical presentation forms: in a vertical column, commas and stops sit at the top right of the cell. */
export const VERTICAL_PUNCT = {
  '，': '︐', '、': '︑', '﹑': '︑', '。': '︒', '：': '︓', '﹕': '︓', '；': '︔', '！': '︕', '﹗': '︕', '？': '︖',
  '「': '﹁', '」': '﹂', '『': '﹃', '』': '﹄', '《': '︽', '》': '︾', '〈': '︿', '〉': '﹀', '（': '︵', '）': '︶',
  '…': '︙', '—': '︱',
};
/** Marks that end a clause. */
export const COLUMN_CLAUSE_END = new Set(['，', '；', '。', '：', '！', '？', ',', '﹕', '﹗']);
const OPENERS = new Set(['「', '『', '《', '〈', '（']);
const HAN_CHAR = /\p{Script=Han}/u;

/**
 * The text as lines of clauses of cells: [[[{ c, at, before: [marks], after: [marks] }]]]. `at` counts the
 * characters of the text (code points), so a pack can key a reading to one place. A line break starts a line;
 * blank lines are dropped. A mark with no character to join (a line of marks only) is dropped.
 */
export function columnModel(text) {
  const lines = [];
  let at = 0;
  for (const raw of String(text ?? '').split('\n')) {
    const clauses = [];
    let clause = [];
    let waiting = []; // opening marks before the next character
    for (const c of raw) {
      const here = at++;
      if (HAN_CHAR.test(c)) {
        clause.push({ c, at: here, before: waiting, after: [] });
        waiting = [];
      } else if (/\s/.test(c)) {
        continue;
      } else if (OPENERS.has(c)) {
        waiting.push(c);
      } else {
        // A closing mark joins the character before it, even across a clause break (？」).
        const last = clause.at(-1) || clauses.at(-1)?.at(-1);
        if (last) last.after.push(c);
        if (COLUMN_CLAUSE_END.has(c) && clause.length) { clauses.push(clause); clause = []; }
      }
    }
    if (waiting.length) (clause.at(-1) || clauses.at(-1)?.at(-1))?.after.push(...waiting);
    if (clause.length) clauses.push(clause);
    if (clauses.length) lines.push(clauses);
    at++; // the line break
  }
  return lines;
}

/** A clause's height in glyphs: its characters and its marks, except the last mark, which shares the last cell. */
export function clauseUnits(clause) {
  const marks = clause.reduce((n, cell) => n + cell.before.length + cell.after.length, 0);
  return clause.length + (marks ? marks - 1 : 0);
}

const readLayout = (key) => { try { return localStorage.getItem(key) === 'printed' ? 'printed' : 'lines'; } catch { return 'lines'; } };

/**
 * The column, ready to append: { view, chars, setLayout, fromRight, goTo }. `chars` holds the character nodes in
 * text order. opts.char(cell) gives a cell's character node (default: a span). opts.layoutKey names the
 * localStorage key that remembers the layout (no key: no layout buttons). opts.label names the column for screen
 * readers. fromRight() is how far the reader has scrolled from the right edge, where reading starts; goTo(d) goes
 * back there (a pack keeps it with the reader's place).
 * Keyboard: the characters are one Tab stop. Up and Down move by character, Left and Right by clause (the next
 * clause is to the left), Home and End go to the first and last character. Screen readers also get the whole text,
 * marks included, as one hidden paragraph before the column.
 */
export function zhColumn(text, { char = (cell) => h('span', { class: 'han' }, cell.c), layoutKey = null, label = null } = {}) {
  const model = columnModel(text);
  const chars = [];
  const clauseOf = []; // for each character, the index of its clause's first character
  const mark = (m, cls) => h('span', { class: cls, 'aria-hidden': 'true' }, VERTICAL_PUNCT[m] || m);
  const col = h('div', { class: 'column', lang: 'zh-Hant' });
  for (const line of model) {
    const seg = h('span', { class: 'seg' });
    for (const clause of line) {
      const c = h('span', { class: 'clause' });
      const first = chars.length;
      for (const cell of clause) {
        const node = char(cell);
        chars.push(node);
        clauseOf.push(first);
        c.append(h('span', { class: 'zh-cell' }, ...cell.before.map((m) => mark(m, 'punct opener')), node,
          ...cell.after.map((m) => mark(m, 'punct'))));
      }
      seg.append(c);
    }
    col.append(seg);
  }
  // One Tab stop for all the characters (a roving tabindex): the one focused last keeps it.
  const focusable = chars.filter((node) => node.tabIndex >= 0);
  let current = 0;
  const rove = (i) => {
    if (!focusable.length) return;
    focusable[current].tabIndex = -1;
    current = Math.max(0, Math.min(i, focusable.length - 1));
    focusable[current].tabIndex = 0;
  };
  focusable.forEach((node, i) => { node.tabIndex = i ? -1 : 0; node.addEventListener('focus', () => rove(i)); });
  const clauseStart = (i) => focusable.indexOf(chars[clauseOf[chars.indexOf(focusable[i])]]);
  col.addEventListener('keydown', (e) => {
    const at = focusable.indexOf(e.target);
    if (at < 0) return;
    const start = clauseStart(at);
    const next = {
      ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: focusable.length - 1,
      ArrowLeft: focusable.findIndex((_, i) => i > at && clauseStart(i) !== start),
      ArrowRight: start > 0 ? clauseStart(start - 1) : 0,
    }[e.key];
    if (next === undefined || next < 0 || next >= focusable.length) return;
    e.preventDefault();
    rove(next);
    focusable[next].focus();
  });
  const wrap = h('div', { class: 'column-wrap' }, col);
  if (label) { wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', label); }
  const plain = h('p', { class: 'column-text', lang: 'zh-Hant' }, String(text ?? ''));
  // While text is out of sight to the left, a fade and "← more" say so (reading ends at the left).
  const more = h('span', { class: 'col-more', 'aria-hidden': 'true' });
  const box = h('div', { class: 'column-box' }, wrap, more);
  // Browsers count a vertical-rl box's scrollLeft two ways: from the left edge (0 to max), or from the right edge
  // (0 to -max). Which one this browser uses shows once the box overflows.
  let negative = null;
  const max = () => wrap.scrollWidth - wrap.clientWidth;
  const negativeScroll = () => {
    if (negative === null && max() > 0) {
      const was = wrap.scrollLeft;
      wrap.scrollLeft = -1;
      negative = wrap.scrollLeft < 0;
      wrap.scrollLeft = was;
    }
    return negative;
  };
  const fromRight = () => (negativeScroll() ? -wrap.scrollLeft : max() - wrap.scrollLeft);
  const updateMore = () => box.classList.toggle('has-more', max() > 4 && max() - fromRight() > 6);
  const setFromRight = (d) => { wrap.scrollLeft = negativeScroll() ? -d : max() - d; updateMore(); };
  wrap.addEventListener('scroll', updateMore, { passive: true });
  // Reading starts at the right edge. Go there whenever the layout settles (first attach, the font arriving, a new
  // width), until the reader moves the column; after that, only the "more" cue follows.
  let touched = false;
  for (const ev of ['pointerdown', 'touchstart', 'wheel', 'keydown']) wrap.addEventListener(ev, () => { touched = true; }, { passive: true });
  const settle = () => { if (!touched) setFromRight(0); else updateMore(); };
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(settle); ro.observe(col); ro.observe(wrap); }
  globalThis.document?.fonts?.ready?.then(() => { if (wrap.isConnected) settle(); });
  const goTo = (d) => { touched = d > 0; setFromRight(d); };
  // "Lines": tall enough for the longest clause, so a clause does not wrap; at most 70% of the screen.
  const longest = Math.max(1, ...model.flat().map(clauseUnits));
  let layout = layoutKey ? readLayout(layoutKey) : 'lines';
  const choices = [['lines', 'Lines'], ['printed', 'As printed']].map(([key, name]) => h('button', {
    type: 'button', text: name, 'data-layout': key,
    onclick: () => {
      try { localStorage.setItem(layoutKey, key); } catch { /* the choice lasts for this page only */ }
      touched = false;
      setLayout(key);
      settle();
    },
  }));
  const buttons = h('div', { class: 'column-layout', role: 'group', 'aria-label': 'Layout of the Chinese' }, ...choices);
  // The buttons stay; only their pressed state changes, so focus stays on the one pressed.
  const setLayout = (k) => {
    layout = k === 'printed' ? 'printed' : 'lines';
    col.classList.toggle('lines', layout === 'lines');
    col.style.height = layout === 'lines' ? `min(70svh, ${(longest * 1.22 + 1.1).toFixed(2)}em)` : '';
    for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.layout === layout));
  };
  setLayout(layout);
  const view = h('div', { class: 'zh-column' }, plain, box, layoutKey ? buttons : null);
  return { view, chars, setLayout, fromRight, goTo };
}
