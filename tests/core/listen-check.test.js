// The Listen recordings check (scripts/core/listen-check.mjs): each entry matches its text and readings, its
// timings make sense, its file exists and hashes to its name, and no MP3 is left that no entry names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { SETTINGS, buildSsml, resolveReading, sourceHash } from '../../scripts/core/listen-ssml.mjs';
import { checkListen, listenCheckMain } from '../../scripts/core/listen-check.mjs';
import { capture, listenApp } from './helpers/listen.js';

const CL_READ = { engine: ['一'], at: {}, chars: {}, extra: {} };
const CL_SEGS = { 1: ['道可道，非常道。'] };
const pauseAfter = (s) => (s === 0 ? 700 : 250);
function clGood() {
  const parts = buildSsml(CL_SEGS[1], (c) => resolveReading(1, c, CL_READ), { pauseAfter });
  const m = { v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate, en: {},
    zh: { 1: { file: 'audio/listen/01.zh.aaaaaaaa.mp3', src: sourceHash(parts), n: 6, end: 5, t: [0.1, 0.5, 1, 1.5, 2, 3] } } }; // 道可道非常道: 6 characters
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
    writeFileSync(join(t.app, 'data/listen.json'), JSON.stringify({ v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate, zh: { 1: { file, src, n: 1, end: 1, t: [0.1] } }, en: {} }));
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
