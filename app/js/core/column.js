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
 * The column, ready to append: { view, chars, setLayout }. `chars` holds the character nodes in text order.
 * opts.char(cell) gives a cell's character node (default: a span). opts.layoutKey names the localStorage key
 * that remembers the layout (no key: no layout buttons). opts.label names the column for screen readers.
 */
export function zhColumn(text, { char = (cell) => h('span', { class: 'han' }, cell.c), layoutKey = null, label = null } = {}) {
  const model = columnModel(text);
  const chars = [];
  const mark = (m, cls) => h('span', { class: cls, 'aria-hidden': 'true' }, VERTICAL_PUNCT[m] || m);
  const col = h('div', { class: 'column', lang: 'zh-Hant' });
  for (const line of model) {
    const seg = h('span', { class: 'seg' });
    for (const clause of line) {
      const c = h('span', { class: 'clause' });
      for (const cell of clause) {
        const node = char(cell);
        chars.push(node);
        c.append(h('span', { class: 'zh-cell' }, ...cell.before.map((m) => mark(m, 'punct opener')), node,
          ...cell.after.map((m) => mark(m, 'punct'))));
      }
      seg.append(c);
    }
    col.append(seg);
  }
  const wrap = h('div', { class: 'column-wrap' }, col);
  if (label) { wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', label); }
  // While text is out of sight to the left, a fade and "← more" say so (reading ends at the left).
  const more = h('span', { class: 'col-more', 'aria-hidden': 'true' });
  const box = h('div', { class: 'column-box' }, wrap, more);
  const updateMore = () => {
    const overflow = wrap.scrollWidth > wrap.clientWidth + 4;
    box.classList.toggle('has-more', overflow && wrap.scrollLeft > 6);
  };
  wrap.addEventListener('scroll', updateMore, { passive: true });
  // Reading starts at the right edge. Go there whenever the layout settles (first attach, the font arriving),
  // until the reader moves the column.
  let touched = false;
  for (const ev of ['pointerdown', 'touchstart', 'wheel', 'keydown']) wrap.addEventListener(ev, () => { touched = true; }, { passive: true });
  const toRight = () => { if (touched) return; wrap.scrollLeft = wrap.scrollWidth; updateMore(); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(toRight).observe(col);
  globalThis.document?.fonts?.ready?.then(() => { if (wrap.isConnected) toRight(); });
  // "Lines": tall enough for the longest clause, so a clause does not wrap; at most 70% of the screen.
  const longest = Math.max(1, ...model.flat().map(clauseUnits));
  let layout = layoutKey ? readLayout(layoutKey) : 'lines';
  const buttons = h('div', { class: 'column-layout', role: 'group', 'aria-label': 'Layout of the Chinese' });
  const setLayout = (k) => {
    layout = k === 'printed' ? 'printed' : 'lines';
    col.classList.toggle('lines', layout === 'lines');
    col.style.height = layout === 'lines' ? `min(70svh, ${(longest * 1.22 + 1.1).toFixed(2)}em)` : '';
    buttons.replaceChildren(...[['lines', 'Lines'], ['printed', 'As printed']].map(([key, name]) => h('button', {
      type: 'button', 'aria-pressed': String(layout === key), text: name,
      onclick: () => {
        try { localStorage.setItem(layoutKey, key); } catch { /* the choice lasts for this page only */ }
        touched = false;
        setLayout(key);
        toRight();
      },
    })));
  };
  setLayout(layout);
  const view = h('div', { class: 'zh-column' }, box, layoutKey ? buttons : null);
  return { view, chars, setLayout };
}
