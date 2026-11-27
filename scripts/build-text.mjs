// Build app/data/text.json (the 64 hexagrams' structure, Chinese, and Legge) and app/data/lexicon.json.
// In:  sources/zhouyi.json, sources/legge.json, sources/raw/unihan/Unihan_Readings.txt, app/data/hexagrams/*.json (chars)
// Out: app/data/text.json, app/data/lexicon.json
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { TRIGRAM_LINES } from '../app/js/text/hexagram.js';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const zh = read('sources/zhouyi.json');
const legge = read('sources/legge.json');

const text = zh.map((h, i) => ({
  n: h.n,
  name: h.name,
  lower: h.lower,
  upper: h.upper,
  bits: [...TRIGRAM_LINES[h.lower], ...TRIGRAM_LINES[h.upper]], // bottom → top; 1 firm, 0 open
  judgment: h.judgment,
  image: h.image,
  tuan: h.tuan,
  lines: h.lines,
  legge: { judgment: legge[i].judgment, lines: legge[i].lines, ocr: !!legge[i].ocr },
}));
writeFileSync(new URL('app/data/text.json', root), JSON.stringify(text));

// Lexicon: Unihan base for every character in the source, then enrichments from hexagram files.
const HAN = /\p{Script=Han}/u;
const want = new Set();
for (const h of zh) for (const s of [h.name, h.judgment, h.image, h.tuan, ...h.lines.flatMap((l) => [l.label, l.zh, l.xiang || ''])]) for (const c of s || '') if (HAN.test(c)) want.add(c);
const dir = new URL('app/data/hexagrams/', root);
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
const rich = files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
for (const r of rich) for (const c of Object.keys(r.chars || {})) want.add(c);
for (const r of rich) for (const c of JSON.stringify(r.notes || {})) if (HAN.test(c)) want.add(c);

const lex = {};
for (const line of readFileSync(new URL('sources/raw/unihan/Unihan_Readings.txt', root), 'utf8').split('\n')) {
  if (!line.startsWith('U+')) continue;
  const [cp, field, value] = line.split('\t');
  const c = String.fromCodePoint(parseInt(cp.slice(2), 16));
  if (!want.has(c)) continue;
  const e = (lex[c] ||= {});
  if (field === 'kMandarin') e.py = value.split(' ');
  else if (field === 'kHanyuPinyin' && !e.readings) e.readings = [...new Set(value.split(' ').flatMap((v) => v.split(':')[1].split(',')))];
  else if (field === 'kDefinition') e.def = value;
}
for (const e of Object.values(lex)) {
  if (e.readings) { e.py = [...new Set([...(e.py || []), ...e.readings])]; delete e.readings; }
}
for (const r of rich) {
  for (const [c, add] of Object.entries(r.chars || {})) {
    const e = (lex[c] ||= {});
    const src = e.src || [];
    Object.assign(e, add, { src: [...new Set([...src, r.n])] });
  }
}
writeFileSync(new URL('app/data/lexicon.json', root), JSON.stringify(lex));
// index.json: our names and titles for the files written so far (Browse and the cast list use it).
const index = Object.fromEntries(rich.map((r) => [r.n, { en: r.name?.en || '', py: r.name?.py || '', title: r.title || '' }]));
writeFileSync(new URL('app/data/index.json', root), JSON.stringify(index));
console.log(`text.json: 64 hexagrams; lexicon.json: ${Object.keys(lex).length} characters, ${rich.length} hexagram files`);
