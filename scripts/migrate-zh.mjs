// After sources/zhouyi.json changes: copy the new Chinese into every hexagram file and move gloss keys
// (code-point offsets) to where the same character now stands. Reports glosses it could not place.
// Usage: node scripts/migrate-zh.mjs [--dry]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const zh = JSON.parse(readFileSync(new URL('sources/zhouyi.json', root), 'utf8'));
const dir = new URL('app/data/hexagrams/', root);
const dry = process.argv.includes('--dry');

/** Map old code-point offsets to new ones with an LCS alignment over code points. */
function offsetMap(oldS, newS) {
  const a = [...oldS], b = [...newS];
  const dp = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const map = new Map();
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { map.set(i, j); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  return map;
}

let changed = 0, lost = 0;
function move(where, oldS, newS, gloss) {
  if (oldS === newS || !gloss) return gloss;
  const m = offsetMap(oldS, newS);
  const out = {};
  for (const [k, v] of Object.entries(gloss)) {
    const to = m.get(Number(k));
    if (to == null) { lost++; console.log(`${where}: gloss "${k}" (${[...oldS][Number(k)]}) has no place in the new text; dropped: ${v}`); } else out[String(to)] = v;
  }
  return out;
}

for (const f of readdirSync(dir).filter((x) => /^\d\d\.json$/.test(x)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const s = zh[d.n - 1];
  let touched = false;
  if (d.judgment && d.judgment.zh !== s.judgment) { d.judgment.gloss = move(`${f} judgment`, d.judgment.zh, s.judgment, d.judgment.gloss); d.judgment.zh = s.judgment; touched = true; }
  if (d.image && d.image.zh !== s.image) { d.image.zh = s.image; touched = true; }
  (d.lines || []).forEach((l, i) => {
    const nz = s.lines[i]?.zh;
    if (nz && l.zh !== nz) { l.gloss = move(`${f} ${l.label}`, l.zh, nz, l.gloss); l.zh = nz; touched = true; }
  });
  if (touched) { changed++; if (!dry) writeFileSync(new URL(f, dir), JSON.stringify(d, null, 2) + '\n'); }
}
console.log(`${dry ? '[dry] ' : ''}${changed} file(s) updated; ${lost} gloss(es) dropped.`);
