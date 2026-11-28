// The Listen SSML library (scripts/core/listen-ssml.mjs): marks, forced readings, pauses, parts under the
// byte limit, the source hash, and the reading checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS, resolveReading, needsDecision, buildSsml, sourceHash, validateReadings, validateGlobalReadings, forcedReadings } from '../../scripts/core/listen-ssml.mjs';

test('marks precede every character and phoneme wraps forced ones', () => {
  const parts = buildSsml(['斯惡已；'], (c) => (c.ch === '惡' ? 'e4' : null));
  assert.equal(parts[0].ssml, '<speak><mark name="0"/>斯<mark name="1"/><phoneme alphabet="pinyin" ph="e4">惡</phoneme><mark name="2"/>已；</speak>');
});
test('small punctuation is mapped and spaces are dropped', () => {
  assert.equal(buildSsml(['知﹗ 行﹑'], () => null)[0].ssml, '<speak><mark name="0"/>知！<mark name="1"/>行、</speak>');
  assert.equal(buildSsml(['道﹕德'], () => null)[0].ssml, '<speak><mark name="0"/>道：<mark name="1"/>德</speak>');
});
test('an unknown character throws', () => {
  assert.throws(() => buildSsml(['道x'], () => null), /unit text has unexpected character: x/);
});
test('ampersand and angle brackets are escaped', () => {
  assert.equal(buildSsml(['道&<>'], () => null)[0].ssml, '<speak><mark name="0"/>道&amp;&lt;&gt;</speak>');
});
test('a long segment splits at clause ends under 4500 bytes, never inside a phoneme', () => {
  const seg = Array.from({ length: 50 }, () => '長長長長長長長長，').join('');
  const parts = buildSsml([seg], () => 'chang2');
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(Buffer.byteLength(p.ssml) <= 4500 && /，<\/speak>$/.test(p.ssml));
  assert.equal(parts[1].first, parts[0].count);
});
test('one clause over the limit throws', () => {
  assert.throws(() => buildSsml(['長'.repeat(400) + '，'], () => 'chang2'), /clause/);
});
test('sourceHash is stable and changes with one character or one reading', () => {
  const a = sourceHash(buildSsml(['道可道'], () => null));
  assert.equal(a, sourceHash(buildSsml(['道可道'], () => null)));
  assert.notEqual(a, sourceHash(buildSsml(['道可導'], () => null)));
  assert.notEqual(a, sourceHash(buildSsml(['道可道'], (c) => (c.i === 1 ? 'ke3' : null))));
});
test('SETTINGS is frozen', () => {
  assert.ok(Object.isFrozen(SETTINGS));
  assert.equal(SETTINGS.voice, 'cmn-CN-Wavenet-B');
  assert.equal(SETTINGS.rate, 0.8);
});

test('a pause after a segment is a break tag at the end of its open clause', () => {
  const parts = buildSsml(['元亨', '利貞'], () => null, { pauseAfter: (s) => (s === 0 ? 700 : 0) });
  assert.deepEqual(parts.map((p) => p.ssml), ['<speak><mark name="0"/>元<mark name="1"/>亨<break time="700ms"/><mark name="2"/>利<mark name="3"/>貞</speak>']);
});
test('a pause after a segment that ends in 。 follows its last clause', () => {
  const parts = buildSsml(['潛龍勿用。', '初九'], () => null, { pauseAfter: (s) => (s === 0 ? 700 : 250) });
  assert.equal(parts[0].ssml, '<speak><mark name="0"/>潛<mark name="1"/>龍<mark name="2"/>勿<mark name="3"/>用。<break time="700ms"/><mark name="4"/>初<mark name="5"/>九<break time="250ms"/></speak>');
});
test('no pause rule or a pause of 0 adds no break, and an empty segment adds none', () => {
  const plain = '<speak><mark name="0"/>道。<mark name="1"/>德</speak>';
  assert.equal(buildSsml(['道。', '德'], () => null)[0].ssml, plain);
  assert.equal(buildSsml(['道。', '德'], () => null, { pauseAfter: () => 0 })[0].ssml, plain);
  assert.equal(buildSsml(['道。', '', '德'], () => null, { pauseAfter: () => 250 })[0].ssml,
    '<speak><mark name="0"/>道。<break time="250ms"/><mark name="1"/>德<break time="250ms"/></speak>');
});
test('a pause after a segment is a break tag in the same part', () => {
  const clause = '長'.repeat(8) + '，';
  const parts = buildSsml([clause.repeat(8), clause.repeat(3)], () => 'chang2', { pauseAfter: (s) => (s === 0 ? 700 : 0) });
  assert.ok(parts.length > 1);
  const lastOfFirst = 8 * 8 - 1; // the mark before the last character of segment 0
  const part = parts.find((p) => p.ssml.includes(`<mark name="${lastOfFirst}"/>`));
  assert.match(part.ssml, /長<\/phoneme>，<break time="700ms"\/>/);
  for (const p of parts) assert.doesNotMatch(p.ssml, /^<speak><break/);
  assert.equal(parts.map((p) => p.ssml).join('').match(/<break /g).length, 1);
});
test('pauses change the source hash', () => {
  const plain = sourceHash(buildSsml(['道。', '德。'], () => null));
  const long = sourceHash(buildSsml(['道。', '德。'], () => null, { pauseAfter: () => 700 }));
  const short = sourceHash(buildSsml(['道。', '德。'], () => null, { pauseAfter: () => 250 }));
  assert.notEqual(plain, long);
  assert.notEqual(long, short);
  assert.equal(long, sourceHash(buildSsml(['道。', '德。'], () => null, { pauseAfter: () => 700 })));
});

const R = (o) => ({ chars: {}, extra: {}, at: {}, engine: [], ...o });
test('resolveReading: engine wins, then at, chars, extra', () => {
  const c = { ch: '長', seg: 0, k: 2 };
  assert.equal(resolveReading(1, c, R({ engine: ['長'], at: { '1:0:2': { py: 'zhang3' } }, chars: { 長: 'chang2' } })), null);
  assert.equal(resolveReading(1, c, R({ at: { '1:0:2': { py: 'zhang3' } }, chars: { 長: 'chang2' }, extra: { 長: { py: 'x1' } } })), 'zhang3');
  assert.equal(resolveReading(1, c, R({ chars: { 長: 'chang2' }, extra: { 長: { py: 'x1' } } })), 'chang2');
  assert.equal(resolveReading(1, c, R({ extra: { 長: { py: 'x1' } } })), 'x1');
  assert.equal(resolveReading(1, c, R()), null);
  assert.equal(resolveReading(2, c, R({ at: { '1:0:2': { py: 'zhang3' } } })), null);
});
test('needsDecision', () => {
  const lex = { 長: { py: ['cháng', 'zhǎng'] }, 道: { py: ['dào'] }, 一: { py: ['yī', 'yí'] } };
  assert.equal(needsDecision('長', lex, R()), true);
  assert.equal(needsDecision('道', lex, R()), false);
  assert.equal(needsDecision('道', lex, R({ extra: { 道: { py: 'dao4' } } })), true);
  assert.equal(needsDecision('一', lex, R({ engine: ['一'] })), false);
});

const lex = { 長: { py: ['cháng', 'zhǎng'] }, 一: { py: ['yī', 'yí', 'yì'] }, 沒: { py: ['méi'] }, 女: { py: ['nǚ'] } };
test('validateReadings (one unit) reports a missing decision, a moved at-key, a ctx off the key, and an engine at-override', () => {
  const segs = ['長一沒女，長長'];
  const base = { engine: ['一'], extra: { 沒: { py: 'mo4', why: 'test' } } };
  assert.deepEqual(validateReadings(1, segs, R({ ...base, chars: { 長: 'chang2', 女: 'nv3' } }), lex), []);
  // missing decision for 長 (three occurrences)
  const miss = validateReadings(1, segs, R(base), lex);
  assert.equal(miss.length, 3);
  assert.ok(miss[0].includes('1') && miss[0].includes('0:0') && miss[0].includes('長'));
  // moved at-key
  let e = validateReadings(1, segs, R({ ...base, chars: { 長: 'chang2' }, at: { '1:0:1': { ch: '長', py: 'zhang3' } } }), lex);
  assert.equal(e.length, 1); assert.match(e[0], /1:0:1/);
  // ctx covering k, and ctx not covering k
  const at = (k, ctx) => R({ ...base, chars: { 長: 'chang2' }, at: { [`1:0:${k}`]: { ch: '長', py: 'zhang3', ctx } } });
  assert.deepEqual(validateReadings(1, segs, at(5, '，長長'), lex), []);
  assert.equal(validateReadings(1, segs, at(5, '長一'), lex).length, 1);
  assert.equal(validateReadings(1, segs, at(5, '無此'), lex).length, 1);
  // at for another unit is ignored
  assert.deepEqual(validateReadings(1, segs, R({ ...base, chars: { 長: 'chang2' }, at: { '2:0:9': { ch: '長', py: 'zhang3' } } }), lex), []);
  // engine at-override
  e = validateReadings(1, segs, R({ ...base, chars: { 長: 'chang2' }, at: { '1:0:1': { ch: '一', py: 'yi1' } } }), lex);
  assert.ok(e.some((m) => m.includes('一')));
  // a bad chars entry is not reported per unit (validateGlobalReadings does that once)
  assert.deepEqual(validateReadings(1, segs, R({ ...base, chars: { 長: 'wang2' } }), lex), []);
});
test('messages name the unit with who', () => {
  assert.deepEqual(validateReadings(3, ['長'], R(), lex, { who: 'scroll 3' }), ['scroll 3 0:0 長: needs a reading decision']);
  assert.deepEqual(validateReadings(3, ['長'], R(), lex), ['unit 3 0:0 長: needs a reading decision']);
});

test('validateGlobalReadings reports chars and extra once: engine override, bad tone, a syllable the lexicon lacks, extra without why, bad at keys', () => {
  const base = { engine: ['一'], extra: { 沒: { py: 'mo4', why: 'test' } } };
  assert.deepEqual(validateGlobalReadings(R({ ...base, chars: { 長: 'chang2', 女: 'nv3' } }), lex), []);
  let e = validateGlobalReadings(R({ ...base, chars: { 長: 'chang2', 一: 'yi1' } }), lex);
  assert.equal(e.length, 1); assert.match(e[0], /一/);
  e = validateGlobalReadings(R({ ...base, chars: { 長: 'chang6' } }), lex);
  assert.equal(e.length, 1); assert.match(e[0], /chang6/);
  e = validateGlobalReadings(R({ ...base, chars: { 長: 'wang2' } }), lex);
  assert.equal(e.length, 1); assert.match(e[0], /wang2/);
  e = validateGlobalReadings(R({ ...base, extra: { 沒: { py: 'mo4' } } }), lex);
  assert.equal(e.length, 1);
  e = validateGlobalReadings(R({ ...base, at: { '1:0': { ch: '長', py: 'zhang3' }, '1:0:2:9': { ch: '長', py: 'zhang3' }, '1:0:x': { ch: '長', py: 'zhang3' } } }), lex);
  assert.equal(e.length, 3);
  for (const m of e) assert.match(m, /N:seg:k/);
});

test('forcedReadings lists every forced character with place, context, reading, and source', () => {
  const segs = ['長一沒長，', '長長'];
  const rows = forcedReadings(1, segs, R({ engine: ['一'], chars: { 長: 'chang2' }, extra: { 沒: { py: 'mo4', why: 't' } }, at: { '1:1:1': { ch: '長', py: 'zhang3' } } }));
  assert.deepEqual(rows.map((x) => [`${x.seg}:${x.k}`, x.ch, x.py, x.from]), [
    ['0:0', '長', 'chang2', 'chars'], ['0:2', '沒', 'mo4', 'extra'], ['0:3', '長', 'chang2', 'chars'],
    ['1:0', '長', 'chang2', 'chars'], ['1:1', '長', 'zhang3', 'at'],
  ]);
  assert.equal(rows[1].ctx, '長一沒長，');
  assert.ok(rows[4].ctx.includes('長長'));
});
