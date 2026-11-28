// The syllable recordings in app/audio/ (python3 -I scripts/core/vendor-audio.py): one per reading in the lexicon,
// nearly, listed in index.json, with the license of the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { candidates } from '../app/js/core/audio.js';

const root = new URL('../', import.meta.url);
const index = JSON.parse(readFileSync(new URL('app/audio/index.json', root), 'utf8'));

test('almost every lexicon reading has a recording', () => {
  const lex = JSON.parse(readFileSync(new URL('app/data/lexicon.json', root), 'utf8'));
  const have = new Set(index);
  const missing = new Set();
  for (const e of Object.values(lex)) for (const py of e.py || []) if (!candidates(py).some((c) => have.has(c))) missing.add(py);
  assert.ok(missing.size <= 20, `readings without a recording (${missing.size}): ${[...missing].join(', ')}`);
});

test('index.json lists exactly the recordings in app/audio/', () => {
  const files = readdirSync(new URL('app/audio/', root)).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
  assert.deepEqual(index, files);
  assert.ok(files.length > 500, `${files.length} files`);
});

test('the license names the speaker, the source, and CC BY-SA', () => {
  const lic = readFileSync(new URL('app/audio/LICENSE.txt', root), 'utf8');
  for (const part of ['Chen Wang', 'https://github.com/hugolpz/audio-cmn', 'CC BY-SA']) assert.ok(lic.includes(part), part);
});
