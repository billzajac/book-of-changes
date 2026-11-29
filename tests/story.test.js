import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { binaryOf, NAMES, YI_STEPS, WHEN, TIMELINE, PEOPLE, CREDITS } from '../app/js/text/story.js';
import { bitsOf, TRIGRAM_ORDER } from '../app/js/text/hexagram.js';
import { TRIGRAM_ART, JOURNAL_ART, ART_CREDITS } from '../app/js/text/art.js';

test('binaryOf reads as Leibniz did: the bottom line is the highest place', () => {
  assert.deepEqual(binaryOf([1, 0, 1, 0, 1, 0]), { bits: '101010', value: 42 });
  assert.equal(binaryOf(bitsOf(23)).value, 1); // 剝: only the top line firm
  assert.equal(binaryOf(bitsOf(24)).value, 32); // 復: only the bottom line firm
  assert.deepEqual(binaryOf([1, 1, 1, 1, 1, 1]), { bits: '111111', value: 63 });
  assert.deepEqual(binaryOf([0, 0, 0, 0, 0, 0]), { bits: '000000', value: 0 });
});

test('the 64 hexagrams are the 64 numbers 0–63', () => {
  const seen = new Set();
  for (let n = 1; n <= 64; n++) seen.add(binaryOf(bitsOf(n)).value);
  assert.equal(seen.size, 64);
  assert.ok([...seen].every((v) => v >= 0 && v <= 63));
});

test('the cards have their content', () => {
  assert.ok(NAMES.length >= 5 && NAMES.every((n) => n.label && n.text));
  assert.ok(YI_STEPS.length >= 3 && YI_STEPS.every((s) => s.title && s.text && ['lizard', 'sunmoon', 'char'].includes(s.draw)));
  assert.equal(WHEN.length, 4);
  for (let i = 1; i < TIMELINE.length; i++) assert.ok(TIMELINE[i].year >= TIMELINE[i - 1].year, TIMELINE[i].when);
  assert.ok(TIMELINE.every((t) => t.when && t.book && t.world && t.more));
  assert.ok(PEOPLE.every((p) => p.id && p.name && p.dates && p.story));
  assert.equal(new Set(PEOPLE.map((p) => p.id)).size, PEOPLE.length);
});

test('people with no public-domain portrait have no picture', () => {
  for (const id of ['jung', 'cage', 'dick', 'wilhelm']) {
    const p = PEOPLE.find((x) => x.id === id);
    assert.equal(p.photo, undefined, id);
    assert.equal(p.face, undefined, id);
  }
});

// Width and height from a JPEG's SOF marker, so the page can reserve the space before the picture loads.
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error('no SOF');
}

test('every picture exists, has the size the page says, alt text, and a caption', () => {
  const pics = [...TIMELINE.map((t) => t.photo), ...PEOPLE.map((p) => p.photo)].filter(Boolean);
  assert.ok(pics.length >= 9);
  for (const p of pics) {
    const buf = readFileSync(new URL(`../app/${p.src}`, import.meta.url));
    assert.deepEqual(jpegSize(buf), { w: p.w, h: p.h }, p.src);
    assert.ok(p.alt && p.caption, p.src);
  }
  for (const p of PEOPLE.filter((x) => x.face)) assert.deepEqual(jpegSize(readFileSync(new URL(`../app/${p.face}`, import.meta.url))), { w: 160, h: 160 }, p.face);
});

test('every picture in art/lazy/ is used, and each picture source has a credit', () => {
  const used = new Set([...TIMELINE.map((t) => t.photo?.src), ...PEOPLE.flatMap((p) => [p.photo?.src, p.face]),
    ...Object.values(TRIGRAM_ART).flatMap((a) => [a.src, a.sm]), JOURNAL_ART.src].filter(Boolean));
  for (const f of readdirSync(new URL('../app/art/lazy/', import.meta.url))) assert.ok(used.has(`art/lazy/${f}`), f);
  assert.ok(CREDITS.every(([what, url]) => what && url.startsWith('https://commons.wikimedia.org/wiki/File:')));
  // The Fu Xi painting is credited on its own line in Sources (it is also on the Cast page).
  const sources = new Set([...TIMELINE.map((t) => t.photo), ...PEOPLE.map((p) => p.photo)].filter((p) => p && p.src !== 'art/fuxi-guo-xu.jpg').map((p) => p.source));
  assert.deepEqual(new Set(CREDITS.map(([, url]) => url)), sources);
});

test('each trigram has a painting of the stated size, with alt text and a Commons credit', () => {
  assert.deepEqual(Object.keys(TRIGRAM_ART).sort(), [...TRIGRAM_ORDER].sort());
  for (const a of [...Object.values(TRIGRAM_ART), JOURNAL_ART]) {
    assert.deepEqual(jpegSize(readFileSync(new URL(`../app/${a.src}`, import.meta.url))), { w: a.w, h: a.h }, a.src);
    if (a.sm) assert.deepEqual(jpegSize(readFileSync(new URL(`../app/${a.sm}`, import.meta.url))), { w: 480, h: 360 }, a.sm);
    assert.ok(a.alt && a.title && a.artist && a.date, a.src);
    assert.ok(a.source.startsWith('https://commons.wikimedia.org/wiki/File:'), a.src);
  }
  assert.equal(ART_CREDITS.length, 9);
});
