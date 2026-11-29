// Stroke data for the characters the app writes with a brush: every hexagram name and the page
// characters in app/js/text/calligraphy.js. Writes app/data/strokes/<hex code point>.json and the licence files
// (sources/hanzi/: COPYING, ARPHICPL.TXT) with NOTICE.txt.
// Source: Make Me a Hanzi graphics.txt (github.com/skishore/makemeahanzi, Arphic Public License),
// in sources/raw/hanzi/ (git-ignored). Without it the committed files stay as they are.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, copyFileSync, renameSync } from 'node:fs';
import { PAGE_BRUSH } from '../app/js/text/calligraphy.js';

const root = new URL('../', import.meta.url);
const src = new URL('sources/raw/hanzi/graphics.txt', root);
const outDir = new URL('app/data/strokes/', root);
if (!existsSync(src)) { console.log('build-strokes: sources/raw/hanzi/graphics.txt missing; app/data/strokes left as it is'); process.exit(0); }

/** The characters to extract: hexagram names (text.json) and the page characters. */
function wanted() {
  const want = new Set();
  for (const t of JSON.parse(readFileSync(new URL('app/data/text.json', root), 'utf8'))) for (const c of t.name) want.add(c);
  for (const items of Object.values(PAGE_BRUSH)) for (const i of items) want.add(i.c);
  return want;
}

// Arphic Public License §2a: each changed file says how and when it was changed. The date is the day this
// extraction was written; change it when the extraction changes.
const CHANGED = '2026-11-28';
const NOTE = `Extracted from Make Me a Hanzi graphics.txt on ${CHANGED}: one character, stroke outlines unchanged, `
  + 'stroke medians rounded to whole numbers. Arphic Public License: ARPHICPL.TXT in this folder.';
const LICENCE = ['COPYING', 'ARPHICPL.TXT'].map((f) => [f, new URL(`sources/hanzi/${f}`, root)]);
const lost = LICENCE.filter(([, u]) => !existsSync(u)).map(([f]) => f);
if (lost.length) { console.error(`build-strokes: sources/hanzi/ lacks ${lost.join(', ')}; app/data/strokes left as it is`); process.exit(1); }

// Build in a new folder and put it in place only when every file is written, so a failure leaves the old one.
const want = wanted();
const tmp = new URL('app/data/.strokes-new/', root);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
for (const [f, u] of LICENCE) copyFileSync(u, new URL(f, tmp));
writeFileSync(new URL('NOTICE.txt', tmp), `Each <hex>.json file here: ${NOTE}\n`
  + 'Made by scripts/build-strokes.mjs in this app\'s repository. Source: https://github.com/skishore/makemeahanzi\n');
const found = new Set();
const round = (m) => m.map(([x, y]) => [Math.round(x), Math.round(y)]);
for (const line of readFileSync(src, 'utf8').split('\n')) {
  if (!line) continue;
  const d = JSON.parse(line);
  if (!want.has(d.character)) continue;
  const out = { c: d.character, notice: NOTE, strokes: d.strokes, medians: d.medians.map(round) };
  writeFileSync(new URL(`${d.character.codePointAt(0).toString(16)}.json`, tmp), JSON.stringify(out));
  found.add(d.character);
}
rmSync(outDir, { recursive: true, force: true });
renameSync(tmp, outDir);
const missing = [...want].filter((c) => !found.has(c));
console.log(`strokes: ${found.size} characters${missing.length ? `; no stroke data (brush font instead): ${missing.join('')}` : ''}`);
