// Listen for the Book of Changes: what each hexagram's recording reads and in what order, its pauses, the
// glosses the reading audit prints, the seeded reading decisions, the Google Cloud configuration, and the
// cells the hexagram page lights against what was recorded.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listenSegments, listenSections, zhPauseAfter, expectedChars, expectedWords } from '../app/js/text/sections.js';
import { buildSsml, validateGlobalReadings, validateReadings } from '../scripts/core/listen-ssml.mjs';
import { romanizedCandidates, enSource } from '../scripts/core/listen-en.mjs';
import { seqHash } from '../app/js/core/markup.js';
import cfg, { glossOf } from '../scripts/listen-config.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const text = read('app/data/text.json');
const lex = read('app/data/lexicon.json');
const readings = read('scripts/audio-readings.json');
const ipa = read('scripts/audio-en-lexicon.json');
const hexes = text.map((t) => read(`app/data/hexagrams/${String(t.n).padStart(2, '0')}.json`));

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
test('the readings pass the global check; each extra reading says why', () => {
  assert.deepEqual(validateGlobalReadings(readings, lex), []);
  assert.deepEqual(readings.engine, ['一', '不']);
  for (const [ch, e] of Object.entries(readings.extra)) assert.ok(e.why?.length > 20, `extra ${ch} needs a why`);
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

test('English sections are judgment, image, then each line', () => {
  for (const r of hexes) {
    const s = listenSections(r);
    assert.equal(s.length, 2 + r.lines.length, `hexagram ${r.n}`);
    assert.deepEqual(s[0], r.judgment.rendering);
    assert.deepEqual(s[1], r.image.rendering);
    r.lines.forEach((l, i) => assert.deepEqual(s[2 + i], l.rendering, `hexagram ${r.n} line ${i + 1}`));
  }
  assert.equal(listenSections(null), null);
  assert.deepEqual(cfg.sectionsOf(1), listenSections(hexes[0]));
});
test('no English word looks romanized without a pronunciation', () => {
  assert.deepEqual(romanizedCandidates(hexes.map((r) => listenSections(r).flat()), ipa), []);
});
test('the lexicon has the required readings', () => {
  // The romanized names in the renderings: Di (帝, 59) and Di Yi (帝乙, 11 and 54), Yi (易, a place: 34 and 56),
  // the jia day (甲, 18), the Lord of Kang (康侯, 35), the Lord of Ji (箕子, 36), Mount Qi (岐山, 46),
  // a hundred li (里, 51), the geng day (庚, 57), the Gui lands (鬼方, 63 and 64). No tones: an English voice reads them.
  const want = { di: 'diː', yi: 'jiː', jia: 'dʒjɑː', kang: 'kɑːŋ', ji: 'dʒiː', qi: 'tʃiː', li: 'liː', geng: 'ɡʌŋ', gui: 'ɡweɪ' };
  for (const [w, ph] of Object.entries(want)) assert.equal(ipa[w], ph, w);
});
test('every character that needs a reading has a decision', () => {
  const errs = text.flatMap((t) => validateReadings(t.n, listenSegments(t), readings, lex, { who: `hexagram ${t.n}` }));
  assert.deepEqual(errs, []);
});

// The hexagram page (views/hexagram.js) lights one cell per recorded character or word, in recording order.
test('expectedChars: each Han character the Chinese recording reads, the line labels too', () => {
  assert.deepEqual(expectedChars(text[0]).slice(0, 20), [...'元亨利貞天行健君子以自強不息初九潛龍勿用']);
  for (const t of text) {
    const labels = t.lines.reduce((k, l) => k + [...l.label].length, 0);
    assert.equal(expectedChars(t).length, [...t.judgment + t.image + t.lines.map((l) => l.zh).join('')].filter((c) => /\p{Script=Han}/u.test(c)).length + labels, `hexagram ${t.n}`);
  }
});
test('expectedWords: the words of the English renderings, markup removed, line labels not read', () => {
  assert.deepEqual(expectedWords(hexes[0]).slice(0, 9), ['Source', 'Flowing', 'through', 'Fitting', 'to', 'hold', 'steady', 'The', 'sky']);
});
test('expectedWords counts the words the English source counts', () => {
  for (const r of hexes) assert.equal(expectedWords(r).length, enSource(listenSections(r), ipa).count, `hexagram ${r.n}`);
});
test('the page reads what was recorded', () => {
  const listen = read('app/data/listen.json');
  // The page lights cells only when the hash of its own characters or words equals seq.
  for (const [n, e] of Object.entries(listen.zh)) assert.deepEqual([e.n, e.seq], [expectedChars(text[Number(n) - 1]).length, seqHash(expectedChars(text[Number(n) - 1]))], `zh ${n}`);
  for (const [n, e] of Object.entries(listen.en)) assert.deepEqual([e.n, e.seq], [expectedWords(hexes[Number(n) - 1]).length, seqHash(expectedWords(hexes[Number(n) - 1]))], `en ${n}`);
  for (const n of ['1', '2']) assert.ok(listen.zh[n] && listen.en[n], `hexagram ${n} is recorded in both languages`);
});
test('getListen reads data/listen.json, and gives null when it cannot', async () => {
  const real = globalThis.fetch;
  const asked = [];
  try {
    const { getListen } = await import('../app/js/text/data.js?listen');
    globalThis.fetch = async (path) => { asked.push(path); throw new TypeError('Failed to fetch'); }; // offline
    assert.equal(await getListen(), null);
    globalThis.fetch = async (path) => { asked.push(path); return new Response('missing', { status: 404 }); };
    assert.equal(await getListen(), null);
    globalThis.fetch = async (path) => { asked.push(path); return new Response('{"v":1,"zh":{},"en":{}}'); };
    assert.deepEqual(await getListen(), { v: 1, zh: {}, en: {} });
    assert.deepEqual(asked, ['data/listen.json', 'data/listen.json', 'data/listen.json'], 'a failed load is tried again');
  } finally { globalThis.fetch = real; }
});
