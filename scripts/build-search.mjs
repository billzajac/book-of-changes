// Build the search index for the Book of Changes: one entry per hexagram, line, note, reflection, question
// to sit with, translator reading ("How translators split"), and translator profile, and one for the
// Chinese of each judgment, image, and line. The core (scripts/core/search-index.mjs) embeds them and
// writes app/data/search/.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { plain, writeIndex, writeLibraryExport } from './core/search-index.mjs';
import { parseLabel } from '../app/js/text/hexagram.js';
import { LABEL, resultHref } from '../app/js/text/search.js';
import { LENS } from '../app/js/text/sections.js';

/** Rendering lines as one line of text; '' marks a stanza break. */
const lines = (rendering) => (rendering || []).filter((l) => l.trim()).map(plain).join(' / ');
const sentence = (s) => (s && !/[.?!…]$/.test(s) ? `${s}.` : s);
const join = (...parts) => parts.map(plain).filter(Boolean).join(' ');
/** "James Legge" → "Legge"; "Richard Wilhelm, English by Cary F. Baynes" → "Wilhelm"; "A B and C D" → "B and D". */
const surname = (name) => name.split(',')[0].split(' and ').map((p) => p.trim().split(/\s+/).pop()).join(' and ');
/** Each person named: "Richard Wilhelm, English by Cary F. Baynes" → ["Richard Wilhelm", "Cary F. Baynes"]. */
const people = (name) => name.split(/,| and /).map((p) => p.replace(/^.*\bby\s+/, '').trim());
const lastWord = (s) => s.split(/\s+/).pop();

/**
 * hexagrams: the files in app/data/hexagrams/; text: app/data/text.json; translators: app/data/translators.json.
 * The Chinese docs come from text.json, the text the page shows, so a hexagram has them before its rendering
 * is written. Their titles use the page's Chinese section names (卦辭, 大象) and the line label, never an
 * English word: a short doc titled "The judgment" would sit closest in meaning to the query "judgment".
 */
export function hexagramDocs({ hexagrams, text, translators }) {
  const docs = [];
  // names: what a reader may type alone to mean this doc; a query equal to one ranks it first.
  const add = (type, key, title, body, units, { snippet, names } = {}) => docs.push({
    type, key, title: plain(title), body: plain(body), units,
    ...(snippet != null ? { snippet: plain(snippet) } : {}), ...(names ? { names: [...new Set(names)] } : {}),
  });
  const rich = new Map(hexagrams.map((r) => [r.n, r]));
  for (const t of text) {
    const n = t.n;
    const r = rich.get(n);
    const units = [n];
    if (r) {
      add('hexagram', n, `${n} ${t.name} · ${r.name.en}`, join(sentence(r.title), r.moment, lines(r.judgment?.rendering), lines(r.image?.rendering)), units,
        { names: [t.name, r.name.en, r.name.en.replace(/^The /, '')] });
    }
    add('zh-judgment', n, `${n} ${t.name} · 卦辭`, t.judgment, units);
    add('zh-image', n, `${n} ${t.name} · 大象`, t.image, units);
    t.lines.forEach((ln, i) => {
      const pos = parseLabel(ln.label).pos;
      const rl = r?.lines?.[i];
      if (rl) add('line', [n, pos], `${n} ${t.name} · ${ln.label}`, join(lines(rl.rendering), rl.comment), units);
      add('zh-line', [n, pos], `${n} ${t.name} · ${ln.label}`, ln.zh, units);
    });
    if (!r) continue;
    for (const [id, note] of Object.entries(r.notes || {})) add('note', [n, id], note.title, note.body, units);
    for (const k of Object.keys(LENS)) if (r.lenses?.[k]) add('lens', [n, k], `${LENS[k]} · ${n} ${t.name}`, r.lenses[k], units);
    for (const q of r.questions || []) add('question', [n, q.id], q.claim, join(q.claim, ...q.prompts), units, { snippet: q.prompts[0] });
    (r.translators || []).forEach((e, i) => {
      const p = translators.translators[e.who];
      add('reading', [n, i], `${p ? surname(p.name) : e.who} on ${e.on}`, e.body, units);
    });
  }
  for (const [id, p] of Object.entries(translators.translators)) {
    const school = translators.schools[p.school];
    add('translator', id, `${p.name}, ${p.year}`, join(sentence(p.work), school && `${sentence(school.name)} ${school.short}`, p.frame, p.story, p.sees, p.hides), [],
      { snippet: p.frame, names: [surname(p.name), ...people(p.name).map(lastWord), ...people(p.name)] });
  }
  return docs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
  const hexagrams = readdirSync(new URL('app/data/hexagrams/', root)).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => read(`app/data/hexagrams/${f}`));
  const docs = hexagramDocs({ hexagrams, text: read('app/data/text.json'), translators: read('app/data/translators.json') });
  const { count, byType } = writeIndex({ docs, root });
  // Library search: a doc with a page links to it, under its hexagram; a translator has no page, so it links to this book's search.
  const context = new Map(read('app/data/text.json').map((t) => [t.n, `Hexagram ${t.n} ${t.name} · ${hexagrams.find((r) => r.n === t.n)?.name.en}`]));
  writeLibraryExport({
    docs, root, labels: LABEL,
    book: { id: 'yijing', title: 'Yi Jing', origin: 'https://yijing.windupworkshop.com' },
    hrefOf: (d) => ((d.units || []).length ? resultHref(d) : `#/search?q=${encodeURIComponent(d.title)}`),
    contextOf: (d) => ((d.units || []).length ? context.get(d.units[0]) : ''),
  });
  console.log(`search: ${count} entries`, byType);
}
