// The journal as the journal browser's items (core/journal-browser.js): pure, so tests import it.

/** The kinds an entry can have, for the browser's chips. */
export const KINDS = [
  { id: 'question', label: 'With a question' },
  { id: 'draw', label: 'From a cast' },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The date words search finds: "6 December 2026" and 2026-12-06 (local time). */
function dateWords(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}\n${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A short hash of a string (FNV-1a, 32 bits). */
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/**
 * One item per entry. Words search reads the entry, its question, and the hexagram's number and name; meaning
 * reads the reader's own words only. The revision carries a hash of the entry: two edits with the same time
 * merge by their text (core/journal.js).
 * @param {{ entries: object[] }} journal
 * @param {{ name: string }[]} [text]  the 64 hexagrams, in order
 */
export function toItems(journal, text = []) {
  return journal.entries.map((e) => {
    const tags = [];
    if (e.q?.claim) tags.push('question');
    if (e.drawId) tags.push('draw');
    return {
      id: e.id,
      time: e.createdAt,
      rev: `${e.updatedAt}|${hash(JSON.stringify([e.text, e.q, e.unit, e.drawId]))}`,
      units: [e.unit],
      tags,
      text: [e.text, e.q?.claim, `${e.unit} ${text[e.unit - 1]?.name ?? ''}`, dateWords(e.createdAt)].filter(Boolean).join('\n'),
      meaningText: e.text,
      src: e,
    };
  });
}

/** The 64 hexagrams as the browser's units: "1 · 乾" for the label; the journal page draws each button's figure. */
export function hexUnits(text = []) {
  return Array.from({ length: 64 }, (_, i) => {
    const n = i + 1;
    const name = text[i]?.name;
    return { id: n, short: String.fromCodePoint(0x4dc0 + i), label: name ? `${n} · ${name}` : String(n) };
  });
}
