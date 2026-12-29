// Build the search index for the Book of Changes: one entry per hexagram, line, note, reflection, question
// to sit with, translator reading ("How translators split"), and translator profile, and one for the
// Chinese of each judgment, image, and line; one per character story, per hexagram in Legge's translation, per why? sheet, and per
// section of the About and How pages. The core (scripts/core/search-index.mjs) embeds them and
// writes app/data/search/.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { plain, writeIndex, writeLibraryExport } from './core/search-index.mjs';
import { parseLabel } from '../app/js/text/hexagram.js';
import { LABEL, resultHref } from '../app/js/text/search.js';
import { LENS } from '../app/js/text/sections.js';
import { slugOf } from '../app/js/text/page-place.js';
import { GROW_STEPS, NAMES, YI_STEPS } from '../app/js/text/story.js';
import { EXPLAIN as HOW_WHY } from '../app/js/text/explain-how.js';
import { EXPLAIN as ABOUT_WHY } from '../app/js/text/explain-about.js';
import { EXPLAIN as PAGES_WHY } from '../app/js/text/explain-pages.js';
import { browserFor, pageSections } from './page-docs.mjs';

/** Rendering lines as one line of text; '' marks a stanza break. */
const lines = (rendering) => (rendering || []).filter((l) => l.trim()).map(plain).join(' / ');
const sentence = (s) => (s && !/[.?!…]$/.test(s) ? `${s}.` : s);
const join = (...parts) => parts.map(plain).filter(Boolean).join(' ');
/**
 * The text around the hexagrams: a story for each character that has one (opened over the first hexagram that holds the
 * character, in the received text, the Tuan or our notes) and Legge's translation, one doc per hexagram: with one
 * per line, his short dragon lines in hexagram 1 crowded hexagram 2 out of a search for "dragon". Their keys are strings: chapter search ranks the hexagrams
 * by the docs above, and these answer word search.
 */
export function moreDocs({ hexagrams, text, lexicon }) {
  const docs = [];
  const zhOf = (t) => t.name + t.judgment + t.image + t.lines.map((l) => l.zh).join('');
  const holders = [zhOf, (t) => String(t.tuan), (t) => JSON.stringify(hexagrams.find((r) => r.n === t.n))];
  for (const [c, e] of Object.entries(lexicon)) {
    if (!e.story) continue;
    const t = holders.reduce((found, zh) => found || text.find((x) => zh(x).includes(c)), null);
    if (!t) throw new Error(`the story of ${c}: no hexagram holds the character`);
    const sense = plain(e.senses?.[0] || '');
    docs.push({ type: 'char', key: c, title: `${c} ${(e.py || []).join(' / ')}`, body: join(sense && `${sense}.`, e.story, e.shuowenEn && `Shuowen: ${e.shuowenEn}`), units: [t.n], names: [c] });
  }
  for (const t of text) {
    const body = join(t.legge.judgment, ...t.legge.lines);
    if (body) docs.push({ type: 'legge', key: `legge-${t.n}`, title: `Legge on ${t.n} ${t.name}`, body, units: [t.n] });
  }
  return docs;
}

const TYPE = { about: 'page', how: 'how' }; // a result's label names its page
const PAGES = { about: 'About the Yi Jing', how: 'How a cast works' };
// The cards that show one text at a time: all their texts, whichever is on screen when the page opens.
const TAPS = {
  'about?s=story': NAMES.map((x) => [x.label, x.text]),
  'about?s=one-character-three-readings': YI_STEPS.map((x) => [x.title, x.text]),
  'about?s=big-picture': GROW_STEPS.map((x) => [`${x.zh} ${x.title}`, x.text]),
};
/** The parts of the About and How pages, as their own code builds them (page-docs.mjs), and the why? sheets. */
export async function pageDocs(root) {
  const app = new URL('app/', root);
  const { settle, close } = browserFor(app);
  const docs = [];
  for (const name of Object.keys(PAGES)) {
    const view = await import(new URL(`js/views/${name}.js`, app).href);
    const page = await view[`${name}View`]();
    await settle();
    for (const { id, title, body } of pageSections(page, { slugOf })) {
      const more = (TAPS[`${name}?s=${id}`] || []).filter(([, text]) => !plain(body).includes(plain(text))) // the one on screen is there
        .map(([label, text]) => `${label}: ${text}`);
      docs.push({ type: TYPE[name], key: name + (id ? `?s=${id}` : ''), title: plain(title), body: join(body, ...more), units: [] });
    }
  }
  for (const [key, x] of Object.entries({ ...HOW_WHY, ...ABOUT_WHY, ...PAGES_WHY })) {
    const on = /^#\/how\b/.test(x.more?.href) ? 'how' : 'about';
    docs.push({ type: TYPE[on], key: `${on}?why=${key}`, title: plain(x.title), body: join(...x.body, ...Object.values(x.notes || {}).map((n) => `${n.title}. ${n.body}`)), units: [] });
  }
  for (const key of Object.keys(TAPS)) if (!docs.some((d) => d.key === key)) throw new Error(`${key}: the page has no such part`);
  close();
  return docs;
}

/** Every doc of the index, in its order. */
export async function allDocs(root) {
  const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
  const dir = new URL('app/data/hexagrams/', root);
  const hexagrams = readdirSync(dir).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const text = read('app/data/text.json');
  return [
    ...hexagramDocs({ hexagrams, text, translators: read('app/data/translators.json') }),
    ...moreDocs({ hexagrams, text, lexicon: read('app/data/lexicon.json') }),
    ...await pageDocs(root),
  ];
}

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
  const text = read('app/data/text.json');
  const docs = await allDocs(root);
  const { count, byType } = writeIndex({ docs, root });
  // Library search: a doc with a page links to it, under its hexagram; a translator has no page, so it links to this book's search.
  const context = new Map(text.map((t) => [t.n, `Hexagram ${t.n} ${t.name} · ${docs.find((d) => d.type === 'hexagram' && d.key === t.n).names[1]}`]));
  writeLibraryExport({
    docs, root, labels: LABEL,
    book: { id: 'yijing', title: 'Yi Jing', origin: 'https://yijing.windupworkshop.com' },
    hrefOf: (d) => (d.type === 'translator' ? `#/search?q=${encodeURIComponent(d.title)}` : resultHref(d)),
    contextOf: (d) => (d.units.length ? context.get(d.units[0]) : PAGES[String(d.key).split('?')[0]] || ''),
  });
  console.log(`search: ${count} entries`, byType);
}
