// Listen for the Book of Changes: what each hexagram's recording reads and in what order, its pauses, the
// glosses the reading audit prints, the seeded reading decisions, and the Google Cloud configuration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listenSegments, zhPauseAfter } from '../app/js/text/sections.js';
import { buildSsml, validateGlobalReadings } from '../scripts/core/listen-ssml.mjs';
import cfg, { glossOf } from '../scripts/listen-config.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const text = read('app/data/text.json');
const lex = read('app/data/lexicon.json');
const readings = read('scripts/audio-readings.json');

test('each hexagram reads judgment, image, then label and text per line', () => {
  for (const t of text) {
    const segs = listenSegments(t);
    assert.equal(segs.length, 2 + 2 * t.lines.length, `hexagram ${t.n}`);
    assert.equal(segs.length, t.n <= 2 ? 16 : 14, `hexagram ${t.n}: 14 for six lines, 16 with the seventh`);
    assert.equal(segs[0], t.judgment);
    assert.equal(segs[1], t.image);
    assert.equal(segs[2], t.lines[0].label);
    assert.equal(segs[3], t.lines[0].zh);
    assert.equal(segs.at(-2), t.lines.at(-1).label);
    assert.equal(segs.at(-1), t.lines.at(-1).zh);
  }
  assert.deepEqual(listenSegments(text[0]).slice(0, 4), ['元亨。利貞。', '天行健，君子以自強不息。', '初九', '潛龍勿用。']);
});
test('every spoken character is Han or a kept punctuation mark', () => {
  for (const t of text) assert.doesNotThrow(() => buildSsml(listenSegments(t), () => null, { pauseAfter: zhPauseAfter }), `hexagram ${t.n}`);
});
test('zhPauseAfter: 700 after a section, 250 after a label', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 12, 13, 14, 15].map(zhPauseAfter), [700, 700, 250, 700, 250, 700, 250, 700, 250, 700]);
});
test('a recording pauses after every segment, also after a line that ends in 。', () => {
  const ssml = buildSsml(listenSegments(text[0]), () => null, { pauseAfter: zhPauseAfter }).map((p) => p.ssml).join('');
  assert.equal(ssml.match(/<break time="700ms"\/>/g).length, 2 + 7);
  assert.equal(ssml.match(/<break time="250ms"\/>/g).length, 7);
  // 元亨利貞 are marks 0-3 and 天行健君子以自強不息 4-13, so the first label 初九 is 14-15.
  assert.ok(ssml.includes('息。<break time="700ms"/><mark name="14"/>初<mark name="15"/>九<break time="250ms"/><mark name="16"/>潛'), 'a label is followed by its own short pause');
  assert.ok(ssml.includes('用。<break time="700ms"/><mark name="20"/>九'), 'a line ending in 。 is followed by the long pause');
});
test('the seeded readings pass the global check', () => {
  assert.deepEqual(validateGlobalReadings(readings, lex), []);
  assert.deepEqual(readings.engine, ['一', '不']);
  assert.deepEqual(readings.extra, {});
});
test('glossOf reads the judgment and line glosses; labels and the image have none', () => {
  const h1 = read('app/data/hexagrams/01.json');
  assert.equal(glossOf(1, 0, 1), h1.judgment.gloss['1']);
  assert.equal(glossOf(1, 3, 0), h1.lines[0].gloss['0']);
  assert.equal(glossOf(1, 5, 0), h1.lines[1].gloss['0']);
  assert.equal(glossOf(1, 15, 0), h1.lines[6].gloss['0']);
  assert.equal(glossOf(1, 1, 0), null);
  assert.equal(glossOf(1, 2, 0), null);
  assert.equal(glossOf(1, 0, 2), null, 'no gloss on punctuation');
});
test('the recordings use the tao gcloud configuration and bill the tao-of-power project', () => {
  assert.deepEqual(cfg.gcloud, { configuration: 'tao', project: 'tao-of-power' });
  assert.deepEqual(cfg.units, text.map((t) => t.n));
  assert.equal(cfg.units.length, 64);
  assert.equal(cfg.who(3), 'hexagram 3');
  assert.equal(cfg.manifest, 'data/listen.json');
  assert.equal(cfg.outDir, 'audio/listen');
});
