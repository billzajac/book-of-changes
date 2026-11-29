import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { PAGE_BRUSH } from '../app/js/text/calligraphy.js';

const strokes = (c) => new URL(`../app/data/strokes/${c.codePointAt(0).toString(16)}.json`, import.meta.url);
// Make Me a Hanzi has no data for these two; the brush font draws them.
const NO_DATA = new Set(['遯', '姤']);

test('every page character and every hexagram name character has stroke data, or is a known gap', () => {
  const text = JSON.parse(readFileSync(new URL('../app/data/text.json', import.meta.url), 'utf8'));
  const chars = new Set([...Object.values(PAGE_BRUSH).flat().map((i) => i.c), ...text.flatMap((t) => [...t.name])]);
  for (const c of chars) {
    if (NO_DATA.has(c)) { assert.ok(!existsSync(strokes(c)), `${c} now has data: drop it from NO_DATA`); continue; }
    const d = JSON.parse(readFileSync(strokes(c), 'utf8'));
    assert.equal(d.c, c);
    assert.equal(d.strokes.length, d.medians.length, c);
  }
});

test('each page character has a reading and a meaning', () => {
  for (const [page, items] of Object.entries(PAGE_BRUSH)) {
    for (const i of items) assert.ok([...i.c].length === 1 && i.py && i.en, `${page}: ${i.c}`);
  }
});

test('the stroke data ships with its licence and a notice of change', () => {
  for (const f of ['COPYING', 'ARPHICPL.TXT', 'NOTICE.txt']) assert.ok(existsSync(new URL(`../app/data/strokes/${f}`, import.meta.url)), f);
});
