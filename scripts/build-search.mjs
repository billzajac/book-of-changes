// Build the search index for the Book of Changes: one entry per hexagram, line, note, reflection, question
// to sit with, translator reading ("How translators split"), and translator profile. The core
// (scripts/core/search-index.mjs) embeds them and writes app/data/search/.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { plain, writeIndex } from './core/search-index.mjs';
import { parseLabel } from '../app/js/text/hexagram.js';
import { LENS } from '../app/js/text/sections.js';

/** Rendering lines as one line of text; '' marks a stanza break. */
const lines = (rendering) => (rendering || []).filter((l) => l.trim()).map(plain).join(' / ');
const sentence = (s) => (s && !/[.?!…]$/.test(s) ? `${s}.` : s);
const join = (...parts) => parts.map(plain).filter(Boolean).join(' ');
/** "James Legge" → "Legge"; "Richard Wilhelm, English by Cary F. Baynes" → "Wilhelm"; "A B and C D" → "B and D". */
const surname = (name) => name.split(',')[0].split(' and ').map((p) => p.trim().split(/\s+/).pop()).join(' and ');

/** hexagrams: the files in app/data/hexagrams/; text: app/data/text.json; translators: app/data/translators.json. */
export function hexagramDocs({ hexagrams, text, translators }) {
  const docs = [];
  const add = (type, key, title, body, units, snippet) => docs.push({ type, key, title: plain(title), body: plain(body), units, ...(snippet != null ? { snippet: plain(snippet) } : {}) });
  for (const r of hexagrams) {
    const n = r.n;
    const t = text[n - 1];
    const units = [n];
    add('hexagram', n, `${n} ${t.name} · ${r.name.en}`, join(sentence(r.title), r.moment, lines(r.judgment?.rendering), lines(r.image?.rendering)), units);
    t.lines.forEach((ln, i) => {
      const rl = r.lines?.[i];
      if (rl) add('line', [n, parseLabel(ln.label).pos], `${n} ${t.name} · ${ln.label}`, join(lines(rl.rendering), rl.comment), units);
    });
    for (const [id, note] of Object.entries(r.notes || {})) add('note', [n, id], note.title, note.body, units);
    for (const k of Object.keys(LENS)) if (r.lenses?.[k]) add('lens', [n, k], `${LENS[k]} · ${n} ${t.name}`, r.lenses[k], units);
    for (const q of r.questions || []) add('question', [n, q.id], q.claim, join(q.claim, ...q.prompts), units, q.prompts[0]);
    (r.translators || []).forEach((e, i) => {
      const p = translators.translators[e.who];
      add('reading', [n, i], `${p ? surname(p.name) : e.who} on ${e.on}`, e.body, units);
    });
  }
  for (const [id, p] of Object.entries(translators.translators)) {
    const school = translators.schools[p.school];
    add('translator', id, `${p.name}, ${p.year}`, join(sentence(p.work), school && `${sentence(school.name)} ${school.short}`, p.frame, p.story, p.sees, p.hides), [], p.frame);
  }
  return docs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
  const hexagrams = readdirSync(new URL('app/data/hexagrams/', root)).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => read(`app/data/hexagrams/${f}`));
  const docs = hexagramDocs({ hexagrams, text: read('app/data/text.json'), translators: read('app/data/translators.json') });
  const { count, byType } = writeIndex({ docs, root });
  console.log(`search: ${count} entries`, byType);
}
