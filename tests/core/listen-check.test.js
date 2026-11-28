// The Listen recordings check (scripts/core/listen-check.mjs): each entry matches its text and readings, its
// timings make sense, its file exists and hashes to its name, and no MP3 is left that no entry names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { SETTINGS, buildSsml, resolveReading, sourceHash } from '../../scripts/core/listen-ssml.mjs';
import { checkListen, listenCheckMain } from '../../scripts/core/listen-check.mjs';
import { enSource, enSourceHash } from '../../scripts/core/listen-en.mjs';
import { capture, listenApp } from './helpers/listen.js';
import { seqHash } from '../../app/js/core/markup.js';

const CL_READ = { engine: ['一'], at: {}, chars: {}, extra: {} };
const CL_SEGS = { 1: ['道可道，非常道。'] };
const pauseAfter = (s) => (s === 0 ? 700 : 250);
function clGood() {
  const parts = buildSsml(CL_SEGS[1], (c) => resolveReading(1, c, CL_READ), { pauseAfter });
  const m = { v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate, en: {},
    zh: { 1: { file: 'audio/listen/01.zh.aaaaaaaa.mp3', src: sourceHash(parts), seq: seqHash([...'道可道非常道']), n: 6, end: 5, t: [0.1, 0.5, 1, 1.5, 2, 3] } } }; // 道可道非常道: 6 characters
  return { manifest: m, units: [1], segmentsOf: (n) => CL_SEGS[n], pauseAfter, readings: CL_READ, lex: {}, exists: () => true, mp3s: ['01.zh.aaaaaaaa.mp3'],
    hashOf: (rel) => rel.match(/\.([0-9a-f]{8})\.mp3$/)[1] + '0'.repeat(56), who: (n) => `scroll ${n}` };
}
const clRun = (mut) => { const a = clGood(); mut(a); return checkListen(a); };

test('a manifest made by the builder has no errors', () => {
  assert.deepEqual(checkListen(clGood()), []);
});
test('changed text gives the exact message', () => {
  const e = clRun((a) => { a.segmentsOf = () => ['道可道，非常名。']; });
  assert.deepEqual(e, ['Scroll 1 text or readings changed after the recording. Run `npm run audio -- 1`, or `npm run audio -- --drop 1`.']);
});
test('a changed pause is stale too', () => {
  const e = clRun((a) => { a.pauseAfter = () => 250; });
  assert.equal(e.length, 1); assert.match(e[0], /^Scroll 1 text or readings changed/);
});
test('a changed reading is also stale', () => {
  const e = clRun((a) => { a.readings = { ...CL_READ, chars: { 道: 'dao4' } }; a.lex = { 道: { py: ['dào'] } }; });
  assert.equal(e.length, 1); assert.match(e[0], /^Scroll 1 text or readings changed/);
});
test('a recording needs seq, the hash of what it reads, so the page can check it', () => {
  assert.deepEqual(clRun((a) => { delete a.manifest.zh[1].seq; }),
    ['Scroll 1: seq is missing or does not match the recorded characters. Run `npm run audio -- 1` (an up-to-date recording gets only its seq; no API call).']);
  assert.equal(clRun((a) => { a.manifest.zh[1].seq = seqHash([...'道可道非常名']); }).length, 1);
  // A changed text reports only that it changed.
  assert.equal(clRun((a) => { a.segmentsOf = () => ['道可道，非常名。']; }).length, 1);
});
test('t length must equal n', () => {
  const e = clRun((a) => { a.manifest.zh[1].n = 8; });
  assert.deepEqual(e, ['Scroll 1: t has 6 times, but n is 8.']);
});
test('n and t must match the characters of the text', () => {
  const e = clRun((a) => { a.manifest.zh[1].n = 5; a.manifest.zh[1].t = [0.1, 0.5, 1, 1.5, 2]; });
  assert.deepEqual(e, ['Scroll 1: n is 5 and t has 5 times, but the text has 6 characters.']);
});
test('an MP3 whose bytes do not match its name is an error', () => {
  const e = clRun((a) => { a.hashOf = () => 'ffffffff' + '0'.repeat(56); });
  assert.equal(e.length, 1); assert.match(e[0], /01\.zh\.aaaaaaaa\.mp3.*ffffffff/);
});
test('prev is kept, must exist, and is hashed; other strays still fail', () => {
  const withPrevFile = (a) => { a.manifest.zh[1].prev = 'audio/listen/01.zh.bbbbbbbb.mp3'; a.mp3s.push('01.zh.bbbbbbbb.mp3'); };
  assert.deepEqual(clRun(withPrevFile), []);
  let e = clRun((a) => { withPrevFile(a); a.exists = (rel) => !rel.includes('bbbbbbbb'); });
  assert.equal(e.length, 1); assert.match(e[0], /prev.*01\.zh\.bbbbbbbb\.mp3/);
  e = clRun((a) => { withPrevFile(a); a.mp3s.push('01.zh.00000000.mp3'); });
  assert.equal(e.length, 1); assert.match(e[0], /01\.zh\.00000000\.mp3 is not named/);
});
test('a bad chars entry is reported once, not once per unit', () => {
  const e = clRun((a) => {
    a.readings = { ...CL_READ, chars: { 道: 'wang2' } }; a.lex = { 道: { py: ['dào'] } };
    a.units = [1, 2];
    a.manifest.zh[2] = { ...a.manifest.zh[1] };
    a.segmentsOf = () => CL_SEGS[1];
  });
  assert.equal(e.filter((x) => /wang2/.test(x)).length, 1);
});
test('t must increase', () => {
  const e = clRun((a) => { a.manifest.zh[1].t[3] = 0.5; });
  assert.equal(e.length, 1); assert.match(e[0], /increas/);
});
test('the first time must not be before 0', () => {
  assert.deepEqual(clRun((a) => { a.manifest.zh[1].t[0] = -0.1; }), ['Scroll 1: the first time (-0.1) is before 0.']);
});
test('without requireAll a missing unit is not an error', () => {
  assert.deepEqual(clRun((a) => { a.units = [1, 2]; a.segmentsOf = (n) => CL_SEGS[n] ?? ['道。']; }), []);
});
test('with requireAll every unit needs a recording', () => {
  assert.deepEqual(clRun((a) => { a.units = [1, 2]; a.segmentsOf = (n) => CL_SEGS[n] ?? ['道。']; a.requireAll = true; }),
    ['Scroll 2 has no Chinese recording. Run `npm run audio -- 2`.']);
});
test('end must be after the last mark', () => {
  const e = clRun((a) => { a.manifest.zh[1].end = 3; });
  assert.equal(e.length, 1); assert.match(e[0], /end/);
});
test('a missing file is an error', () => {
  const e = clRun((a) => { a.exists = () => false; });
  assert.equal(e.length, 1); assert.match(e[0], /01\.zh\.aaaaaaaa\.mp3/);
});
test('an MP3 no entry names is an error', () => {
  const e = clRun((a) => { a.mp3s.push('01.zh.tmp.mp3'); });
  assert.deepEqual(e, ['audio/listen/01.zh.tmp.mp3 is not named by any entry in listen.json.']);
});
test('readings errors are reported', () => {
  const e = clRun((a) => { a.lex = { 道: { py: ['dao4', 'dao3'] } }; });
  assert.ok(e.some((x) => /scroll 1 0:0 道: needs a reading decision/.test(x)), e.join('\n'));
});
test('an entry for a number that is not a unit is an error, not a crash', () => {
  const e = clRun((a) => { a.manifest.zh[9] = { ...a.manifest.zh[1] }; });
  assert.deepEqual(e, ['Scroll 9 is in listen.json but is not a unit. Run `npm run audio -- --drop 9`.']);
});
test('a text the voice cannot read is an error, not a crash', () => {
  const e = clRun((a) => { a.segmentsOf = () => ['道x']; });
  assert.ok(e.some((x) => /^Scroll 1: unit text has unexpected character: x/.test(x)), e.join('\n'));
});

const sha = (s) => createHash('sha256').update(s).digest('hex');

test('listenCheckMain: no manifest prints no recordings', async () => {
  const t = listenApp();
  try {
    const { result, out } = await capture(() => listenCheckMain(['node', 'x'], t.cfg));
    assert.equal(result, 0);
    assert.deepEqual(out, ['no recordings']);
  } finally { t.done(); }
});
test('listenCheckMain --all: with no manifest every unit is missing', async () => {
  const t = listenApp();
  try {
    const { result, out } = await capture(() => listenCheckMain(['node', 'x', '--all'], t.cfg));
    assert.equal(result, 1);
    assert.deepEqual(out, [
      'Scroll 1 has no Chinese recording. Run `npm run audio -- 1`.',
      'Scroll 2 has no Chinese recording. Run `npm run audio -- 2`.',
      'audio check: 2 error(s)',
    ]);
  } finally { t.done(); }
});
test('listenCheckMain: a good recording passes, with or without --all', async () => {
  const t = listenApp({ units: 1 });
  try {
    mkdirSync(join(t.app, 'audio/listen'), { recursive: true });
    mkdirSync(join(t.app, 'data'));
    const file = `audio/listen/1.zh.${sha('mp3 bytes').slice(0, 8)}.mp3`;
    writeFileSync(join(t.app, file), 'mp3 bytes');
    const src = sourceHash(buildSsml(['道。'], () => null, { pauseAfter: t.cfg.pauseAfter }));
    writeFileSync(join(t.app, 'data/listen.json'), JSON.stringify({ v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate, zh: { 1: { file, src, seq: seqHash(['道']), n: 1, end: 1, t: [0.1] } }, en: {} }));
    for (const argv of [['node', 'x'], ['node', 'x', '--all']]) {
      const { result, out } = await capture(() => listenCheckMain(argv, t.cfg));
      assert.equal(result, 0, out.join('\n'));
      assert.deepEqual(out, ['audio check: ok']);
    }
    writeFileSync(join(t.app, 'audio/listen/1.zh.00000000.mp3'), 'old');
    const { result, out } = await capture(() => listenCheckMain(['node', 'x'], t.cfg));
    assert.equal(result, 1);
    assert.deepEqual(out, ['audio/listen/1.zh.00000000.mp3 is not named by any entry in listen.json.', 'audio check: 1 error(s)']);
  } finally { t.done(); }
});

// English entries: the word count, the source hash over the markup and pronunciations, and word starts apart.
const EN_IPA = { dao: 'daʊ' };
const EN_SECTIONS = { 1: [['The [[Dao|dao]] that can be told'], ['is not the constant Dao.']] };
function enGood() {
  const a = clGood();
  a.manifest.en = { 1: { file: 'audio/listen/01.en.cccccccc.mp3', src: enSourceHash(enSource(EN_SECTIONS[1], EN_IPA)),
    seq: seqHash('The Dao that can be told is not the constant Dao'.split(' ')), n: 11, end: 9, t: Array.from({ length: 11 }, (_, i) => 0.1 + i * 0.5) } };
  a.mp3s.push('01.en.cccccccc.mp3');
  a.sectionsOf = (n) => EN_SECTIONS[n] ?? null;
  a.ipa = EN_IPA;
  return a;
}
const enRun = (mut) => { const a = enGood(); mut(a); return checkListen(a); };

test('an English entry made by the builder has no errors; its MP3 is not a stray', () => {
  assert.deepEqual(checkListen(enGood()), []);
});
test('changed English gives the exact message', () => {
  assert.deepEqual(enRun((a) => { a.sectionsOf = () => [['The [[Dao|dao]] that can be said'], ['is not the constant Dao.']]; }),
    ['Scroll 1 English changed after the recording. Run `npm run audio -- --en 1`, or `npm run audio -- --en --drop 1`.']);
  assert.equal(enRun((a) => { a.ipa = { dao: 'daʊ', the: 'ðə' }; }).length, 1, 'a changed IPA table is stale too');
  assert.equal(enRun((a) => { a.sectionsOf = () => [['The [[Dao|dao]] that can be told', 'is not the constant Dao.']]; }).length, 1, 'a changed section break is stale too');
});
test('an English recording needs seq too', () => {
  assert.deepEqual(enRun((a) => { a.manifest.en[1].seq = seqHash(['The']); }),
    ['Scroll 1 English: seq is missing or does not match the recorded words. Run `npm run audio -- --en 1` (an up-to-date recording gets only its seq; no API call).']);
});
test('with requireAll every unit with English needs an English recording', () => {
  const missing = (a) => { delete a.manifest.en[1]; a.mp3s.pop(); };
  assert.deepEqual(enRun((a) => { missing(a); a.requireAll = true; }), ['Scroll 1 has no English recording. Run `npm run audio -- --en 1`.']);
  assert.deepEqual(enRun((a) => { missing(a); a.requireAll = true; a.sectionsOf = () => null; }), [], 'no rendering: no English needed');
  assert.deepEqual(enRun(missing), [], 'without requireAll a missing English recording is not an error');
});
test('English starts are at least 0.03 s apart', () => {
  const e = enRun((a) => { a.manifest.en[1].t[3] = a.manifest.en[1].t[2] + 0.02; });
  assert.deepEqual(e, ['Scroll 1 English: words 2 and 3 start 0.02 s apart (under 0.03 s).']);
});
test('English n and t must match the word count', () => {
  const e = enRun((a) => { a.manifest.en[1].n = 10; a.manifest.en[1].t.pop(); });
  assert.deepEqual(e, ['Scroll 1 English: n is 10 and t has 10 times, but the text has 11 words.']);
});
test('English file and prev are checked, and an unnamed English MP3 is a stray', () => {
  let e = enRun((a) => { a.exists = (rel) => !rel.includes('cccccccc'); });
  assert.equal(e.length, 1); assert.match(e[0], /01\.en\.cccccccc\.mp3 does not exist/);
  e = enRun((a) => { a.manifest.en[1].prev = 'audio/listen/01.en.dddddddd.mp3'; a.mp3s.push('01.en.dddddddd.mp3'); });
  assert.deepEqual(e, []);
  e = enRun((a) => { a.mp3s.push('01.en.eeeeeeee.mp3'); });
  assert.deepEqual(e, ['audio/listen/01.en.eeeeeeee.mp3 is not named by any entry in listen.json.']);
});
test('an English entry with no rendering is an error', () => {
  const e = enRun((a) => { a.sectionsOf = () => null; });
  assert.equal(e.length, 1); assert.match(e[0], /Scroll 1 English.*no rendering/);
});
test('an English entry for a number that is not a unit is an error', () => {
  const e = enRun((a) => { a.manifest.en[7] = { ...a.manifest.en[1] }; });
  assert.deepEqual(e, ['Scroll 7 English is in listen.json but is not a unit. Run `npm run audio -- --en --drop 7`.']);
});
test('listenCheckMain --all: a unit with English needs both recordings', async () => {
  const t = listenApp({ units: 1, sections: { 1: [['A way.']] } });
  try {
    const { result, out } = await capture(() => listenCheckMain(['node', 'x', '--all'], t.cfg));
    assert.equal(result, 1);
    assert.deepEqual(out, [
      'Scroll 1 has no Chinese recording. Run `npm run audio -- 1`.',
      'Scroll 1 has no English recording. Run `npm run audio -- --en 1`.',
      'audio check: 2 error(s)',
    ]);
  } finally { t.done(); }
});
test('listenCheckMain: an English recording is checked against the IPA file', async () => {
  const sections = [['The [[Dao|dao]] way.']];
  const t = listenApp({ units: 1, sections: { 1: sections }, ipa: { dao: 'daʊ' } });
  try {
    mkdirSync(join(t.app, 'audio/listen'), { recursive: true });
    mkdirSync(join(t.app, 'data'));
    const zhFile = `audio/listen/1.zh.${sha('zh bytes').slice(0, 8)}.mp3`;
    const enFile = `audio/listen/1.en.${sha('en bytes').slice(0, 8)}.mp3`;
    writeFileSync(join(t.app, zhFile), 'zh bytes');
    writeFileSync(join(t.app, enFile), 'en bytes');
    const zhSrc = sourceHash(buildSsml(['道。'], () => null, { pauseAfter: t.cfg.pauseAfter }));
    const enSrc = enSourceHash(enSource(sections, { dao: 'daʊ' }));
    writeFileSync(join(t.app, 'data/listen.json'), JSON.stringify({ v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate,
      zh: { 1: { file: zhFile, src: zhSrc, seq: seqHash(['道']), n: 1, end: 1, t: [0.1] } },
      en: { 1: { file: enFile, src: enSrc, seq: seqHash(['The', 'Dao', 'way']), n: 3, end: 2, t: [0.1, 0.5, 0.9] } } }));
    const { result, out } = await capture(() => listenCheckMain(['node', 'x', '--all'], t.cfg));
    assert.equal(result, 0, out.join('\n'));
    assert.deepEqual(out, ['audio check: ok']);
  } finally { t.done(); }
});
