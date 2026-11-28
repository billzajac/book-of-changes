// The English Listen library (scripts/core/listen-en.mjs): Chirp 3 HD markup from sections of rendering
// lines, custom pronunciations, the source hash, and the check for words that look romanized.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainLine, wordsOf } from '../../app/js/core/markup.js';
import { SETTINGS_EN, LINE_PAUSE, STANZA_PAUSE, SECTION_PAUSE, buildEnMarkup, enPronunciations, enSource, enSourceHash, romanizedCandidates } from '../../scripts/core/listen-en.mjs';

const IPA = { dao: 'daʊ', de: 'dʌ', qi: 'tʃiː' };

test('wordsOf gives words with UTF-16 offsets', () => {
  assert.deepEqual(wordsOf('the sage’s way'), [
    { word: 'the', start: 0, end: 3 },
    { word: 'sage’s', start: 4, end: 10 },
    { word: 'way', start: 11, end: 14 },
  ]);
});
test('plainLine removes markup and keeps the note text', () => {
  assert.equal(plainLine('[[the sage|sage]]’s way'), 'the sage’s way');
});
test('SETTINGS_EN is frozen and names the English voice', () => {
  assert.ok(Object.isFrozen(SETTINGS_EN));
  assert.deepEqual(SETTINGS_EN, { voice: 'en-US-Chirp3-HD-Callirrhoe', lang: 'en-US', rate: 1.0, encoding: 'LINEAR16', mp3: 'mono-48k', input: 'markup', aligner: 'chirp_2', alignBias: 0.066 });
});
test('buildEnMarkup: [pause short] after a line, [pause] at a stanza gap, [pause long] after a section, [pause short] at the end', () => {
  const sections = [
    ['A way that can be [[told|told]]', 'is not the constant way.'],
    ['A name that can be given', '', 'is not the constant name.'],
  ];
  const { markup, count } = buildEnMarkup(sections);
  assert.equal(markup, 'A way that can be told [pause short] is not the constant way. [pause long] '
    + 'A name that can be given [pause] is not the constant name. [pause short]');
  assert.equal(count, 22);
  assert.ok(!markup.includes('  '), 'no double spaces');
});
test('sections are joined by [pause long]', () => {
  assert.equal(SECTION_PAUSE, '[pause long]');
  assert.equal(LINE_PAUSE, '[pause short]');
  assert.equal(STANZA_PAUSE, '[pause]');
  assert.equal(buildEnMarkup([['one'], ['two', 'three'], ['four']]).markup, 'one [pause long] two [pause short] three [pause long] four [pause short]');
  assert.equal(buildEnMarkup([['one', ''], ['two']]).markup, 'one [pause long] two [pause short]', 'a section that ends in a gap still ends in [pause long]');
  assert.equal(buildEnMarkup([['one'], [], ['two']]).markup, 'one [pause long] two [pause short]', 'an empty section adds nothing');
  assert.equal(buildEnMarkup([['one'], []]).markup, 'one [pause short]', 'no [pause long] when nothing follows');
  assert.equal(buildEnMarkup([['one'], undefined, ['two']]).markup, 'one [pause long] two [pause short]', 'a missing section is empty');
});
test('buildEnMarkup: two empty lines still give one [pause]', () => {
  assert.deepEqual(buildEnMarkup([['a way', '', '', 'is not']]), { markup: 'a way [pause] is not [pause short]', count: 4 });
});
test('buildEnMarkup: markup is removed and other characters pass through', () => {
  assert.deepEqual(buildEnMarkup([['“So” — [[the sage|sage]]’s way;']]), { markup: '“So” — the sage’s way; [pause short]', count: 4 });
});
test('enSource: the words in reading order, across sections, and their count', () => {
  const s = enSource([['The [[Dao|dao]] that'], ['can be told']], IPA);
  assert.deepEqual(s.words, ['The', 'Dao', 'that', 'can', 'be', 'told']);
  assert.equal(s.count, 6);
  assert.equal(s.markup, 'The Dao that [pause long] can be told [pause short]');
  assert.deepEqual(s.pronunciations, [{ phrase: 'Dao', phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'daʊ' }]);
});
test('enPronunciations: only words in the unit, one entry per word whatever its case (first spelling)', () => {
  assert.deepEqual(enPronunciations([['the Dao and the qi'], ['dao']], IPA), [
    { phrase: 'Dao', phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'daʊ' },
    { phrase: 'qi', phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'tʃiː' },
  ]);
  assert.deepEqual(enPronunciations([['de and De']], IPA).map((p) => p.phrase), ['de']);
  assert.deepEqual(enPronunciations([['a way']], IPA), []);
});
test('the hash changes with one word, with a pronunciation, and with the sections', () => {
  const h = (sections, ipa) => enSourceHash(enSource(sections, ipa));
  assert.equal(h([['a way']], {}), h([['a way']], {}));
  assert.notEqual(h([['a way']], {}), h([['a wax']], {}));
  assert.notEqual(h([['the Dao']], { dao: 'daʊ' }), h([['the Dao']], { dao: 'daː' }));
  assert.notEqual(h([['the Dao']], { dao: 'daʊ' }), h([['the Dao']], {}));
  assert.equal(h([['a way']], { dao: 'daʊ' }), h([['a way']], {}), 'a pronunciation for a word not in the unit does not count');
  assert.notEqual(h([['a', 'way']], {}), h([['a'], ['way']], {}), 'a section break is a longer pause');
});
test('romanizedCandidates finds pinyin-like words that are not in the table', () => {
  assert.deepEqual(romanizedCandidates([['The Dao and de', 'Zhuangzi said']], { dao: 'daʊ' }), ['de', 'zhuangzi']);
});
test('romanizedCandidates passes English words that fit the pinyin rule', () => {
  const english = 'lie woman man waiting wading gaining wailing mixing biting finding women you hang riding risen shun ha shaken maiden she song';
  assert.deepEqual(romanizedCandidates([[english], ['a long run in the sun']], {}), []);
  assert.deepEqual(romanizedCandidates([['she saw Kang and Gui']], {}), ['kang', 'gui'], 'names still count');
});
