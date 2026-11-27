// Write a starting file for a hexagram with the Chinese copied exactly from the source.
// Usage: node scripts/skeleton.mjs NN [NN ...]   (never overwrites an existing file)
// Also prints, for the writer: the Chinese, Legge, the Tuan and small images, and lexicon senses.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const zh = read('sources/zhouyi.json');
const legge = read('sources/legge.json');
const lex = read('app/data/lexicon.json');
const HAN = /\p{Script=Han}/u;
mkdirSync(new URL('app/data/hexagrams/', root), { recursive: true });

for (const a of process.argv.slice(2)) {
  const n = Number(a);
  const s = zh[n - 1];
  const L = legge[n - 1];
  const file = new URL(`app/data/hexagrams/${String(n).padStart(2, '0')}.json`, root);
  if (!existsSync(file)) {
    const out = {
      n, name: { zh: s.name, py: [...s.name].map((c) => (lex[c]?.py || [''])[0]).join(' '), en: '', literal: '' }, title: '', moment: '',
      judgment: { zh: s.judgment, gloss: {}, rendering: [] },
      image: { zh: s.image, rendering: [] },
      lines: s.lines.map((l) => ({ label: l.label, zh: l.zh, gloss: {}, rendering: [], comment: '' })),
      notes: {}, lenses: {}, translators: [], questions: [], chars: {},
    };
    writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
  }
  console.log(`\n=== ${n} ${s.name}  (${s.lower} below, ${s.upper} above)`);
  console.log(`judgment: ${s.judgment}\n  Legge${L.ocr ? ' (OCR)' : ''}: ${L.judgment}`);
  console.log(`tuan: ${s.tuan}`);
  console.log(`image: ${s.image}`);
  s.lines.forEach((l, i) => console.log(`${l.label}: ${l.zh}\n  small image: ${l.xiang}\n  Legge: ${L.lines[i] ?? '(missing)'}`));
  const chars = [...new Set([...`${s.name}${s.judgment}${s.lines.map((l) => l.zh).join('')}`].filter((c) => HAN.test(c)))];
  console.log('lexicon:'); for (const c of chars) console.log(`  ${c} ${(lex[c]?.py || []).join('/')}  ${lex[c]?.def || ''}`);
}
