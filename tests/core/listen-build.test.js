// The Listen recording build (scripts/core/listen-build.mjs). Every test uses a test app folder; deps stand
// in for Google and ffmpeg, and they throw unless a test stubs them, so no test calls an API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, utimesSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { joinTimes, parseWav, isUpToDate, withPrev, removeOld, writeMp3, PRICES, estimate, runListen, enLanguage, enTimes, enCheckTimes, spreadTimes, takeLock } from '../../scripts/core/listen-build.mjs';
import { sourceHash } from '../../scripts/core/listen-ssml.mjs';
import { SETTINGS_EN, enSourceHash, enSource } from '../../scripts/core/listen-en.mjs';
import { sttEndpoint } from '../../scripts/core/align.mjs';
import { wav, capture, listenApp } from './helpers/listen.js';
import { passageChars, seqHash } from '../../app/js/core/markup.js';

const sha8 = (s) => createHash('sha256').update(s).digest('hex').slice(0, 8);

test('joinTimes shifts later parts by the samples before them', () => {
  const r = joinTimes([{ times: [0.015, 0.5], samples: 24000 }, { times: [0.015], samples: 24000 }], 24000);
  assert.deepEqual(r.t, [0.015, 0.5, 1.015]);
  assert.equal(r.end, 2);
});
test('parseWav finds the data chunk after an extra LIST chunk', () => {
  const fmt = Buffer.alloc(24); fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4);
  fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10); fmt.writeUInt32LE(24000, 12);
  fmt.writeUInt32LE(48000, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
  const list = Buffer.alloc(8 + 5 + 1); list.write('LIST', 0); list.writeUInt32LE(5, 4); list.write('abcde', 8); // odd size, padded
  const pcm = Buffer.from([1, 0, 2, 0, 3, 0]);
  const data = Buffer.concat([Buffer.from('data'), Buffer.from([6, 0, 0, 0]), pcm]);
  const body = Buffer.concat([Buffer.from('WAVE'), fmt, list, data]);
  const head = Buffer.alloc(8); head.write('RIFF', 0); head.writeUInt32LE(body.length, 4);
  const w = parseWav(Buffer.concat([head, body]));
  assert.equal(w.sampleRate, 24000);
  assert.equal(w.channels, 1);
  assert.deepEqual([...w.pcm], [1, 0, 2, 0, 3, 0]);
  fmt.writeUInt16LE(24, 22); // 24-bit samples
  const body24 = Buffer.concat([Buffer.from('WAVE'), fmt, list, data]);
  head.writeUInt32LE(body24.length, 4);
  assert.throws(() => parseWav(Buffer.concat([head, body24])), /16-bit/);
});

test('--drop and --list without a unit number print usage and exit 2', async () => {
  const t = listenApp();
  try {
    const { out } = await capture(async () => {
      assert.equal(await runListen(['node', 'x', '--drop'], t.cfg), 2);
      assert.equal(await runListen(['node', 'x', '--drop', 'x'], t.cfg), 2);
      assert.equal(await runListen(['node', 'x', '--list'], t.cfg), 2);
    });
    assert.equal(out.length, 3);
    assert.ok(out.every((l) => /Usage/.test(l)), out.join('\n'));
  } finally { t.done(); }
});
test('a number that is not a unit is refused', async () => {
  const t = listenApp();
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--estimate', '9'], t.cfg));
    assert.equal(result, 2);
    assert.match(out.join('\n'), /not a unit: 9/);
  } finally { t.done(); }
});

test('up to date needs the same src and the MP3 file', () => {
  const stored = { file: 'audio/listen/01.zh.aaaaaaaa.mp3', src: 'S' };
  assert.equal(isUpToDate(stored, 'S', () => true), true);
  assert.equal(isUpToDate(stored, 'S', () => false), false);
  assert.equal(isUpToDate(stored, 'T', () => true), false);
  assert.equal(isUpToDate(undefined, 'S', () => true), false);
});

test('a re-recording keeps the old file as prev', () => {
  const entry = { file: 'audio/listen/01.zh.bbbbbbbb.mp3', src: 'S2', n: 1, end: 1, t: [0] };
  const yes = () => true;
  const e1 = withPrev(entry, { file: 'audio/listen/01.zh.aaaaaaaa.mp3' }, yes);
  assert.equal(e1.prev, 'audio/listen/01.zh.aaaaaaaa.mp3');
  assert.deepEqual(Object.keys(e1), ['file', 'prev', 'src', 'n', 'end', 't']);
  // same bytes again: the old prev stays
  assert.equal(withPrev(entry, { file: entry.file, prev: 'audio/listen/01.zh.cccccccc.mp3' }, yes).prev, 'audio/listen/01.zh.cccccccc.mp3');
  assert.equal(withPrev(entry, undefined, yes).prev, undefined);
  assert.equal(withPrev(entry, { file: 'audio/listen/01.zh.aaaaaaaa.mp3' }, () => false).prev, undefined, 'a missing file is not kept as prev');
});

test('removeOld keeps file and prev, deletes older files of that unit only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-'));
  try {
    for (const f of ['01.zh.00000000.mp3', '01.zh.aaaaaaaa.mp3', '01.zh.bbbbbbbb.mp3', '02.zh.cccccccc.mp3']) writeFileSync(join(dir, f), 'x');
    removeOld(dir, '01.zh', ['01.zh.bbbbbbbb.mp3', '01.zh.aaaaaaaa.mp3']);
    assert.deepEqual(readdirSync(dir).sort(), ['01.zh.aaaaaaaa.mp3', '01.zh.bbbbbbbb.mp3', '02.zh.cccccccc.mp3']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('writeMp3 names the file by its hash, and a failed encode leaves no tmp file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-'));
  try {
    const name = writeMp3(dir, '01.zh', Buffer.alloc(2), 24000, (_pcm, _rate, out) => writeFileSync(out, 'mp3 bytes'));
    assert.equal(name, `01.zh.${sha8('mp3 bytes')}.mp3`);
    assert.throws(() => writeMp3(dir, '02.zh', Buffer.alloc(2), 24000, (_pcm, _rate, out) => { writeFileSync(out, 'half'); throw new Error('ffmpeg failed'); }), /ffmpeg failed/);
    assert.equal(existsSync(join(dir, '02.zh.tmp.mp3')), false);
    assert.deepEqual(readdirSync(dir), [name]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('recording English keeps the Chinese files of that unit', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-'));
  try {
    for (const f of ['01.zh.aaaaaaaa.mp3', '01.en.11111111.mp3', '01.en.22222222.mp3', '01.en.33333333.mp3', '02.en.44444444.mp3']) writeFileSync(join(dir, f), 'x');
    removeOld(dir, '01.en', ['01.en.33333333.mp3', '01.en.22222222.mp3']);
    assert.deepEqual(readdirSync(dir).sort(), ['01.en.22222222.mp3', '01.en.33333333.mp3', '01.zh.aaaaaaaa.mp3', '02.en.44444444.mp3']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('writeMp3 with key en names NN.en.<h8>.mp3', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-'));
  try {
    const name = writeMp3(dir, '03.en', Buffer.alloc(2), 24000, (_pcm, _rate, out) => writeFileSync(out, 'en bytes'));
    assert.equal(name, `03.en.${sha8('en bytes')}.mp3`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('PRICES name the date they were checked and the list prices', () => {
  assert.deepEqual(PRICES, { checked: '2026-11-27', wavenetPerM: 4, wavenetFreeM: 4, chirpHdPerM: 30, chirpHdFreeM: 1, sttPerMin: 0.016 });
  assert.ok(Object.isFrozen(PRICES));
});

// Unit 2 reads 長可，then 初九, with 700 ms after segment 0 and 250 ms after segment 1. Its one SSML part:
const UNIT2 = ['長可，', '初九'];
const UNIT2_SSML = '<speak><mark name="0"/><phoneme alphabet="pinyin" ph="chang2">長</phoneme><mark name="1"/>可，<break time="700ms"/>'
  + '<mark name="2"/>初<mark name="3"/>九<break time="250ms"/></speak>';
// The same without its mark tags (marks are not billed): 7 + 39 + 1 + 10 + 2 + 21 + 2 + 21 + 8 characters.
const UNIT2_BILLED = 111;

test('the estimate counts billable characters without mark tags and calls no API', async () => {
  const t = listenApp({ segs: { 2: UNIT2 } });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--estimate', '2'], t.cfg));
    assert.equal(result, 0);
    assert.ok(out.some((l) => l.startsWith(`scroll 2: ${UNIT2_BILLED} billable characters`)), out.join('\n'));
    assert.ok(out.some((l) => /^total: 1 recording, 111 billable characters/.test(l)), out.join('\n'));
    assert.ok(out.some((l) => /US\$0\.00\b/.test(l)), out.join('\n'));
    assert.ok(out.some((l) => /test-project/.test(l)), 'the free-tier line names the project');
    const { result: totals } = await capture(() => estimate([1, 2], t.cfg));
    assert.equal(totals.count, 2);
    assert.equal(totals.chars, UNIT2_BILLED + [...'<speak>道。<break time="700ms"/></speak>'].length);
  } finally { t.done(); }
});
test('the estimate counts the places that still need a reading decision', async () => {
  const t = listenApp({ segs: { 1: ['見長。'] }, lexicon: { 見: { py: ['jiàn', 'xiàn'] }, 長: { py: ['cháng', 'zhǎng'] } } });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--estimate', '1'], t.cfg));
    assert.equal(result, 0);
    assert.match(out.find((l) => l.startsWith('scroll 1:')), /1 place needs a reading decision/);
  } finally { t.done(); }
});

test('a missing gcloud configuration or project is refused', async () => {
  for (const gcloud of [undefined, {}, { project: 'test-project' }, { configuration: 'test-config' }, { configuration: '', project: 'test-project' }, { configuration: 'test-config', project: '' }]) {
    const t = listenApp();
    t.cfg.gcloud = gcloud;
    try {
      await assert.rejects(runListen(['node', 'x', '--estimate', '1'], t.cfg), /gcloud/, JSON.stringify(gcloud));
    } finally { t.done(); }
  }
});

/** A test app whose post answers each TTS request with 2 s of audio and the marks the request asks for. */
function recordingApp({ units = 12 } = {}) {
  const calls = { post: [], token: [], ffmpeg: [] };
  const t = listenApp({
    units,
    segs: { 2: UNIT2 },
    deps: {
      token: (configuration) => { calls.token.push(configuration); return `tok-${configuration}`; },
      post: async (url, body, headers) => {
        calls.post.push({ url, body, headers });
        const marks = [...body.input.ssml.matchAll(/<mark name="(\d+)"\/>/g)].map((m) => m[1]);
        return { audioContent: wav(48000).toString('base64'), timepoints: marks.map((markName, j) => ({ markName, timeSeconds: [0.05, 0.4, 1.2, 1.5][j] })) };
      },
      ffmpeg: (args, input) => { calls.ffmpeg.push(args); writeFileSync(args.at(-1), `mp3 of ${input.length} bytes`); return { stdout: Buffer.alloc(0), stderr: '' }; },
    },
  });
  return { ...t, calls };
}

test('a recording sends the project header and a token from the named gcloud configuration', async () => {
  const t = recordingApp();
  try {
    const { result } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(result, 0);
    assert.deepEqual(t.calls.token, ['test-config']);
    assert.equal(t.calls.post.length, 1);
    const [call] = t.calls.post;
    assert.equal(call.url, 'https://texttospeech.googleapis.com/v1beta1/text:synthesize');
    assert.deepEqual(call.headers, { Authorization: 'Bearer tok-test-config', 'x-goog-user-project': 'test-project', 'Content-Type': 'application/json' });
    assert.deepEqual(call.body, {
      input: { ssml: UNIT2_SSML },
      voice: { languageCode: 'cmn-CN', name: 'cmn-CN-Wavenet-B' },
      audioConfig: { audioEncoding: 'LINEAR16', speakingRate: 0.8 },
      enableTimePointing: ['SSML_MARK'],
    });
  } finally { t.done(); }
});
test('a recording writes one mono 48 kbps MP3 named by its hash, padded to the largest unit, and its manifest entry', async () => {
  const t = recordingApp();
  try {
    const { out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const name = `02.zh.${sha8('mp3 of 96000 bytes')}.mp3`;
    assert.deepEqual(readdirSync(join(t.app, 'audio/listen')), [name]);
    const args = t.calls.ffmpeg[0];
    for (const [flag, value] of [['-ac', '1'], ['-ar', '24000'], ['-codec:a', 'libmp3lame'], ['-b:a', '48k']]) assert.equal(args[args.indexOf(flag) + 1], value, flag);
    const m = JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8'));
    const seq = seqHash(passageChars(t.cfg.segmentsOf(2)).map((c) => c.ch)); // what was recorded, for the page to compare
    assert.deepEqual(m.zh['2'], { file: `audio/listen/${name}`, src: sourceHash([{ ssml: UNIT2_SSML }]), seq, n: 4, end: 2, t: [0.05, 0.4, 1.2, 1.5] });
    assert.deepEqual(m.en, {});
    assert.ok(out.includes(`scroll 2: ${name}, 4 marks, 2 s`), out.join('\n'));
  } finally { t.done(); }
});
test('an up-to-date recording with no seq, or a wrong one, gets its seq and nothing else, with no API call', async () => {
  const t = recordingApp();
  try {
    await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const path = join(t.app, 'data/listen.json');
    const before = JSON.parse(readFileSync(path, 'utf8'));
    const files = readdirSync(join(t.app, 'audio/listen'));
    for (const seq of [undefined, '00000000']) {
      const m = JSON.parse(readFileSync(path, 'utf8'));
      m.zh['2'].seq = seq;
      writeFileSync(path, JSON.stringify(m));
      const { out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
      assert.deepEqual(out, ['scroll 2: up to date; seq written']);
      assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), before);
    }
    assert.equal(t.calls.post.length, 1, 'only the first recording called the API');
    assert.deepEqual(readdirSync(join(t.app, 'audio/listen')), files);
  } finally { t.done(); }
});
test('the number in a file name has as many digits as the largest unit', async () => {
  for (const [units, stem] of [[2, '2.zh'], [12, '02.zh'], [120, '002.zh']]) {
    const t = recordingApp({ units });
    try {
      await capture(() => runListen(['node', 'x', '2'], t.cfg));
      assert.deepEqual(readdirSync(join(t.app, 'audio/listen')), [`${stem}.${sha8('mp3 of 96000 bytes')}.mp3`], `${units} units`);
    } finally { t.done(); }
  }
});
test('an up-to-date unit is not recorded or estimated again', async () => {
  const t = recordingApp();
  try {
    await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const { out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.deepEqual(out, ['scroll 2: up to date']);
    assert.equal(t.calls.post.length, 1);
    const { result } = await capture(() => estimate([2], t.cfg));
    assert.equal(result.count, 0);
  } finally { t.done(); }
});
test('marks that do not match the characters write nothing', async () => {
  const t = recordingApp();
  t.cfg.deps.post = async () => ({ audioContent: wav(48000).toString('base64'), timepoints: [{ markName: '0', timeSeconds: 0.1 }] });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(result, 1);
    assert.match(out.join('\n'), /scroll 2: got 1 marks, wanted 4 .*nothing written/);
    assert.equal(existsSync(join(t.app, 'data/listen.json')), false);
    const dir = join(t.app, 'audio/listen');
    assert.ok(!existsSync(dir) || readdirSync(dir).length === 0, 'no MP3 written');
  } finally { t.done(); }
});
test('--drop removes the entry and its files', async () => {
  const t = recordingApp();
  try {
    await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const { result, out } = await capture(() => runListen(['node', 'x', '--drop', '2'], t.cfg));
    assert.equal(result, 0);
    assert.deepEqual(out, ['scroll 2: zh dropped']);
    assert.deepEqual(JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8')).zh, {});
    assert.deepEqual(readdirSync(join(t.app, 'audio/listen')), []);
  } finally { t.done(); }
});
test('--list prints every forced reading of a unit, with no API call', async () => {
  const t = listenApp({ segs: { 2: UNIT2 } });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--list', '2'], t.cfg));
    assert.equal(result, 0);
    assert.deepEqual(out, ['0:0\t長\t長可，\tchang2\tchars']);
  } finally { t.done(); }
});
test('an unknown character names the unit and writes nothing', async () => {
  const t = recordingApp();
  t.cfg.segmentsOf = () => ['道x'];
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(result, 1);
    assert.match(out.join('\n'), /scroll 2: unit text has unexpected character: x/);
    assert.equal(t.calls.post.length, 0);
  } finally { t.done(); }
});

// English: Chirp 3 HD reads markup (no marks), so Speech-to-Text hears the words and alignWords times them.

test('the English language object builds, hashes, and counts words', () => {
  const sections = [['A way, the [[Dao|dao]].', '', 'is not.']];
  const t = listenApp({ sections: { 1: sections }, ipa: { dao: 'daʊ' } });
  try {
    const lang = enLanguage(t.cfg);
    assert.equal(lang.key, 'en');
    assert.deepEqual(lang.voice, { languageCode: SETTINGS_EN.lang, name: SETTINGS_EN.voice });
    assert.equal(lang.rate, SETTINGS_EN.rate);
    const built = lang.build(1);
    assert.deepEqual(built, enSource(sections, { dao: 'daʊ' }));
    assert.deepEqual(built.words, ['A', 'way', 'the', 'Dao', 'is', 'not']);
    assert.deepEqual([...lang.wild], ['dao']);
    assert.equal(built.count, 6);
    assert.equal(built.pronunciations.length, 1);
    assert.equal(lang.hash(built), enSourceHash(built));
    assert.deepEqual(lang.validate(1), []);
    assert.equal(lang.validate(2).length, 1);
    assert.match(lang.validate(2)[0], /scroll 2: no English rendering/);
    t.cfg.sectionsOf = () => [['the qi rises']];
    assert.match(enLanguage(t.cfg, {}).validate(1)[0], /scroll 1: "qi" looks romanized/);
  } finally { t.done(); }
});
test('enTimes subtracts the bias (not below 0), rounds to 3 decimals, and fails under 90 % matched', () => {
  const heard = [{ word: 'a', start: 0.03 }, { word: 'way', start: 0.5 }, { word: 'is', start: 1.0004 }];
  assert.deepEqual(enTimes(['a', 'way', 'is'], heard, 5, 'p'), { t: [0, 0.434, 0.934], matched: 3, wild: 0 });
  const ten = Array.from({ length: 10 }, (_, i) => `w${i}`);
  const nine = ten.slice(0, 9).map((word, i) => ({ word, start: i + 1 }));
  assert.equal(enTimes(ten, nine, 20, 'p').matched, 9);
  assert.throws(() => enTimes(ten, nine.slice(1), 20, 'p'), /p: matched 8 of 10 words/);
});
test('enTimes makes times strictly increase when two words clamp to 0', () => {
  const heard = [{ word: 'a', start: 0.01 }, { word: 'way', start: 0.05 }, { word: 'is', start: 0.5 }];
  assert.deepEqual(enTimes(['a', 'way', 'is'], heard, 5, 'p').t, [0, 0.217, 0.434]); // then spread
});
test('enTimes makes times strictly increase when starts are equal', () => {
  const heard = [{ word: 'a', start: 1.08 }, { word: 'way', start: 1.08 }, { word: 'is', start: 1.08 }];
  assert.deepEqual(enTimes(['a', 'way', 'is'], heard, 5, 'p').t, [1.014, 2.343, 3.671]); // then spread to end
});
test('enTimes keeps every time before end', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `w${i}`);
  const heard = ten.map((word, i) => ({ word, start: i === 9 ? 5.2 : i * 0.5 }));
  const { t } = enTimes(ten, heard, 5, 'p');
  assert.ok(t.at(-1) < 5 && t.at(-1) <= 4.999, String(t));
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1], String(t));
});
test('enTimes spreads an unmatched tail before end', () => {
  const ten = Array.from({ length: 10 }, (_, i) => `w${i}`);
  const heard = ten.slice(0, 9).map((word, i) => ({ word, start: i * 0.3 + 0.066 }));
  const { t } = enTimes(ten, heard, 2.7, 'p');
  assert.ok(t[9] > t[8] && t[9] < 2.7, String(t));
});
test('spreadTimes spreads a run of close starts evenly up to the next start', () => {
  assert.deepEqual(spreadTimes([1, 1.01, 1.02, 1.3], 5), [1, 1.1, 1.2, 1.3]);
  assert.deepEqual(spreadTimes([0, 0.5, 1], 5), [0, 0.5, 1], 'no run: unchanged');
  assert.deepEqual(spreadTimes([0, 0.05, 0.5, 0.52, 1], 5), [0, 0.25, 0.5, 0.75, 1], 'two runs');
  assert.deepEqual(spreadTimes([1, 1.001], 2), [1, 1.5], 'a run at the tail spreads up to end');
  assert.deepEqual(spreadTimes([1, 1.05, 1.2], 5, 0.04), [1, 1.05, 1.2], 'minGap is a parameter');
  assert.deepEqual(spreadTimes([], 5), []);
});
test('spreadTimes keeps times strictly increasing and before end, in whole ms', () => {
  const t = spreadTimes([0, 0.001, 0.002, 0.003, 0.004], 0.009);
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1], String(t));
  assert.ok(t.at(-1) < 0.009, String(t));
  assert.ok(t.every((x) => Number.isInteger(Math.round(x * 1000)) && Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-9), String(t));
});
test('spreadTimes on recorded starts: two words heard 1 ms apart light at least 60 ms apart', () => {
  const t = spreadTimes([1.014, 1.054, 1.414, 1.415, 1.774, 2.014], 38.64); // six word starts as a recording gave them
  assert.ok(t[3] - t[2] >= 0.06, String(t));
  assert.deepEqual(t, [1.014, 1.214, 1.414, 1.594, 1.774, 2.014]);
  assert.deepEqual(spreadTimes(t, 38.64), t, 'spreading twice changes nothing');
});
test('enCheckTimes throws on times the check would reject', () => {
  assert.doesNotThrow(() => enCheckTimes([0, 0.5], 1, 'p'));
  assert.throws(() => enCheckTimes([0, 0], 1, 'p'), /p: t does not increase/);
  assert.throws(() => enCheckTimes([0, 1], 1, 'p'), /p: end/);
});
test('--en --drop without a unit number and --en with --out print usage and exit 2', async () => {
  const t = listenApp();
  try {
    const { out } = await capture(async () => {
      assert.equal(await runListen(['node', 'x', '--en', '--drop'], t.cfg), 2);
      assert.equal(await runListen(['node', 'x', '--en', '--no-force', '--out', 'x.mp3', '1'], t.cfg), 2);
      assert.equal(await runListen(['node', 'x', '--en', '--list', '1'], t.cfg), 2);
    });
    assert.equal(out.length, 3);
  } finally { t.done(); }
});

const EN2 = [['The [[Dao|dao]] that'], ['can be told.']];
const EN2_MARKUP = 'The Dao that [pause long] can be told. [pause short]';
const EN2_PRON = [{ phrase: 'Dao', phoneticEncoding: 'PHONETIC_ENCODING_IPA', pronunciation: 'daʊ' }];

test('the English estimate counts the markup, the pronunciations, and the minutes, with no API call', async () => {
  const t = listenApp({ sections: { 1: EN2 }, ipa: { dao: 'daʊ' } });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--en', '--estimate', '1', '2'], t.cfg));
    assert.equal(result, 0);
    const billed = [...EN2_MARKUP].length + [...'Dao'].length + [...'daʊ'].length; // 52 + 3 + 3
    assert.ok(out.some((l) => l.startsWith(`scroll 1 English: ${billed} billable characters, 6 words`)), out.join('\n'));
    assert.ok(out.includes('scroll 2 English: no English rendering'), out.join('\n'));
    assert.ok(out.some((l) => /^total: 1 recording, 58 billable characters/.test(l)), out.join('\n'));
    assert.ok(out.some((l) => /Chirp 3 HD/.test(l) && /Speech-to-Text/.test(l)), out.join('\n'));
    const { result: totals } = await capture(() => estimate([1], t.cfg, { en: true }));
    assert.equal(totals.count, 1);
    assert.equal(totals.chars, 58);
    assert.equal(Math.round(totals.minutes * 1000) / 1000, 0.04); // 6 words at 150 a minute
  } finally { t.done(); }
});

/** A test app whose post answers TTS with 3 s of audio and Speech-to-Text with the words heard, and whose ffmpeg writes the MP3. */
function englishApp({ units = 12 } = {}) {
  const calls = { post: [], token: [], ffmpeg: [] };
  const t = listenApp({
    units,
    sections: { 2: EN2 },
    ipa: { dao: 'daʊ' },
    deps: {
      token: (configuration) => { calls.token.push(configuration); return `tok-${configuration}`; },
      post: async (url, body, headers) => {
        calls.post.push({ url, body, headers });
        if (url.includes('texttospeech')) return { audioContent: wav(72000).toString('base64') };
        const said = [['the', 0.2], ['dow', 0.5], ['that', 0.9], ['can', 1.6], ['be', 1.9], ['told', 2.1]];
        return { results: [{ alternatives: [{ words: said.map(([word, s]) => ({ word, startOffset: `${s}s`, endOffset: `${s + 0.2}s` })) }] }] };
      },
      ffmpeg: (args, input) => {
        calls.ffmpeg.push(args);
        const a = args.join(' ');
        if (a.includes('silencedetect')) return { stdout: Buffer.alloc(0), stderr: '' };
        if (a.includes('-f flac')) return { stdout: Buffer.from('flac bytes'), stderr: '' };
        if (a.includes('-ar 16000')) return { stdout: Buffer.alloc(16000 * 2 * 3), stderr: '' };
        writeFileSync(args.at(-1), `mp3 of ${input.length} bytes`);
        return { stdout: Buffer.alloc(0), stderr: '' };
      },
    },
  });
  return { ...t, calls };
}

test('an English recording sends Chirp markup and Speech-to-Text requests to the project, with the project header', async () => {
  const t = englishApp();
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--en', '2'], t.cfg));
    assert.equal(result, 0, out.join('\n'));
    assert.deepEqual(t.calls.token, ['test-config']);
    const [tts, stt] = t.calls.post;
    assert.equal(t.calls.post.length, 2);
    assert.equal(tts.url, 'https://texttospeech.googleapis.com/v1/text:synthesize');
    assert.deepEqual(tts.body, {
      input: { markup: EN2_MARKUP, customPronunciations: { pronunciations: EN2_PRON } },
      voice: { languageCode: 'en-US', name: 'en-US-Chirp3-HD-Callirrhoe' },
      audioConfig: { audioEncoding: 'LINEAR16', speakingRate: 1 },
    });
    assert.equal(stt.url, sttEndpoint('test-project'));
    assert.equal(Buffer.from(stt.body.content, 'base64').toString(), 'flac bytes');
    for (const c of t.calls.post) {
      assert.deepEqual(c.headers, { Authorization: 'Bearer tok-test-config', 'x-goog-user-project': 'test-project', 'Content-Type': 'application/json' });
    }
    const down = t.calls.ffmpeg.find((a) => a.includes('16000'));
    assert.equal(down[down.indexOf('-ar') + 1], '24000', 'the recognizer gets the TTS audio at 16 kHz');
    assert.ok(out.includes('scroll 2 English: matched 6 of 6 words (exact 5, wildcard 1; 6 heard)'), out.join('\n'));
  } finally { t.done(); }
});
test('an English recording writes NN.en.<h8>.mp3 and its word times, and keeps the Chinese entries', async () => {
  const t = englishApp();
  try {
    mkdirSync(join(t.app, 'data'));
    const zh = { file: 'audio/listen/02.zh.aaaaaaaa.mp3', src: 'S', n: 1, end: 1, t: [0] };
    writeFileSync(join(t.app, 'data/listen.json'), JSON.stringify({ v: 1, voice: 'cmn-CN-Wavenet-B', rate: 0.8, zh: { 2: zh }, en: {} }));
    await capture(() => runListen(['node', 'x', '--en', '2'], t.cfg));
    const name = `02.en.${sha8('mp3 of 144000 bytes')}.mp3`;
    assert.deepEqual(readdirSync(join(t.app, 'audio/listen')), [name]);
    const m = JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8'));
    const seq = seqHash(['The', 'Dao', 'that', 'can', 'be', 'told']);
    assert.deepEqual(m.en['2'], { file: `audio/listen/${name}`, src: enSourceHash(enSource(EN2, { dao: 'daʊ' })), seq, n: 6, end: 3, t: [0.134, 0.434, 0.834, 1.534, 1.834, 2.034] });
    assert.deepEqual(m.zh['2'], zh);
    const again = await capture(() => runListen(['node', 'x', '--en', '2'], t.cfg));
    assert.deepEqual(again.out, ['scroll 2 English: up to date']);
    const dropped = await capture(() => runListen(['node', 'x', '--en', '--drop', '2'], t.cfg));
    assert.deepEqual(dropped.out, ['scroll 2: en dropped']);
    assert.deepEqual(JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8')).zh['2'], zh);
  } finally { t.done(); }
});
test('--en --all records only the units with English', async () => {
  const t = englishApp({ units: 3 });
  try {
    const { result, out } = await capture(() => runListen(['node', 'x', '--en', '--all'], t.cfg));
    assert.equal(result, 0, out.join('\n'));
    assert.equal(t.calls.post.filter((c) => c.url.includes('texttospeech')).length, 1);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8')).en), ['2']);
  } finally { t.done(); }
});

// ---- The command line: every argument checked before anything happens; one run at a time ----

/** Every file under dir with its bytes, so a test can show that nothing changed. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) { const p = join(d, f.name); if (f.isDirectory()) walk(p); else out[p] = readFileSync(p, 'base64'); } };
  walk(dir);
  return out;
}

const BAD_COMMANDS = [
  ['--estimate', '--drop', '2'], // an estimate must never delete a recording
  ['--drop', '2', '--estimate'],
  ['--estmate', '--all'], // a typo must not start a paid run of every unit
  ['--all', '--force'],
  ['--estimate', '--no-force', '--out', 'x.mp3', '2'],
  ['--drop', '2', '3'],
  ['--drop', '2', '--all'],
  ['--list', '2', '--all'],
  ['--list', '2', '--drop', '2'],
  ['2', 'two'],
  ['--drop', '2', '--drop', '2'],
  ['--out'],
];
test('a bad command line changes no file and calls no API: every argument is checked first', async () => {
  const t = recordingApp();
  try {
    await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const calls = () => [t.calls.post.length, t.calls.token.length, t.calls.ffmpeg.length];
    const before = { files: snapshot(t.dir), calls: calls() };
    for (const args of BAD_COMMANDS) {
      const { result, out } = await capture(() => runListen(['node', 'x', ...args], t.cfg));
      assert.equal(result, 2, args.join(' '));
      assert.equal(out.length, 1, `${args.join(' ')}: one line, the reason and the usage`);
      assert.match(out[0], /Usage/, args.join(' '));
    }
    assert.deepEqual(snapshot(t.dir), before.files, 'no file changed');
    assert.deepEqual(calls(), before.calls, 'no API call, no ffmpeg');
  } finally { t.done(); }
});

test('the good command lines still work', async () => {
  const t = recordingApp();
  try {
    for (const args of [['--estimate', '2'], ['--estimate', '--all'], ['--en', '--estimate', '2'], ['--list', '2']]) {
      const { result } = await capture(() => runListen(['node', 'x', ...args], t.cfg));
      assert.equal(result, 0, args.join(' '));
    }
    assert.equal(t.calls.post.length, 0);
    assert.equal((await capture(() => runListen(['node', 'x', '2'], t.cfg))).result, 0);
    assert.equal((await capture(() => runListen(['node', 'x', '--drop', '2'], t.cfg))).result, 0);
  } finally { t.done(); }
});

test('a recording run refuses while another run holds the lock; a lock left by a run that died is taken over', async () => {
  const t = recordingApp();
  const lock = join(t.dir, '.listen.lock');
  try {
    writeFileSync(lock, `${process.pid}\n`); // a live process: this one stands in for the other run
    const before = snapshot(t.app);
    const held = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(held.result, 1);
    assert.match(held.out.join('\n'), new RegExp(`pid ${process.pid}`));
    assert.deepEqual(snapshot(t.app), before);
    assert.equal(t.calls.post.length, 0);
    assert.equal((await capture(() => runListen(['node', 'x', '--drop', '2'], t.cfg))).result, 1, '--drop waits too');
    assert.ok(existsSync(lock), 'the other run\'s lock stays');
    assert.equal((await capture(() => runListen(['node', 'x', '--estimate', '2'], t.cfg))).result, 0, 'an estimate writes nothing: no lock needed');

    writeFileSync(lock, '2147483646\n'); // no such process
    const old = (Date.now() - 60000) / 1000;
    utimesSync(lock, old, old); // a lock under 5 s old counts as held: its run may still be starting
    const { result, out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(result, 0, out.join('\n'));
    assert.equal(existsSync(lock), false, 'the run removed its lock');
  } finally { t.done(); }
});

test('the lock goes when a run fails, too', async () => {
  const t = recordingApp();
  t.cfg.deps.post = async () => { throw new Error('503: busy'); };
  try {
    assert.equal((await capture(() => runListen(['node', 'x', '2'], t.cfg))).result, 1);
    assert.equal(existsSync(join(t.dir, '.listen.lock')), false);
  } finally { t.done(); }
});

test("the manifest is written through this process's own temp file", async () => {
  const t = recordingApp();
  try {
    mkdirSync(join(t.app, 'data'));
    writeFileSync(join(t.app, 'data/listen.json.tmp'), 'half of another run\'s write');
    assert.equal((await capture(() => runListen(['node', 'x', '2'], t.cfg))).result, 0);
    assert.equal(readFileSync(join(t.app, 'data/listen.json.tmp'), 'utf8'), 'half of another run\'s write', 'not taken over');
    assert.ok(JSON.parse(readFileSync(join(t.app, 'data/listen.json'), 'utf8')).zh['2']);
    assert.deepEqual(readdirSync(join(t.app, 'data')).sort(), ['listen.json', 'listen.json.tmp']);
  } finally { t.done(); }
});

// ---- A new take must pass the checker's timing rules before it replaces anything ----

test('a Chinese take whose marks do not increase is not written, and the good recording stays', async () => {
  const t = recordingApp();
  try {
    await capture(() => runListen(['node', 'x', '2'], t.cfg));
    const before = snapshot(t.app);
    t.cfg.segmentsOf = (n) => (n === 2 ? ['長可，', '初六'] : ['道。']); // the text changed: a new take is due
    t.cfg.deps.post = async (url, body) => {
      const marks = [...body.input.ssml.matchAll(/<mark name="(\d+)"\/>/g)].map((m) => m[1]);
      return { audioContent: wav(48000).toString('base64'), timepoints: marks.map((markName, j) => ({ markName, timeSeconds: [0.05, 0.05, 1.2, 1.5][j] })) };
    };
    const { result, out } = await capture(() => runListen(['node', 'x', '2'], t.cfg));
    assert.equal(result, 1);
    assert.match(out.join('\n'), /scroll 2: t does not increase at mark 1\..*nothing written/s);
    assert.deepEqual(snapshot(t.app), before, 'the old MP3 and its entry stay');
  } finally { t.done(); }
});

test('an English take with two words closer than the checker allows is not written', async () => {
  const t = englishApp();
  try {
    // Five words heard within 4 ms, then the sixth 0.1 s later: spread evenly, they start 20 ms apart (the check wants 30).
    t.cfg.deps.post = async (url) => {
      if (url.includes('texttospeech')) return { audioContent: wav(72000).toString('base64') };
      const said = [['the', 0.2], ['dow', 0.201], ['that', 0.202], ['can', 0.203], ['be', 0.204], ['told', 0.3]];
      return { results: [{ alternatives: [{ words: said.map(([word, s]) => ({ word, startOffset: `${s}s`, endOffset: `${s + 0.05}s` })) }] }] };
    };
    const { result, out } = await capture(() => runListen(['node', 'x', '--en', '2'], t.cfg));
    assert.equal(result, 1);
    assert.match(out.join('\n'), /scroll 2 English: words 0 and 1 start 0\.02 s apart \(under 0\.03 s\).*nothing written/s);
    assert.equal(existsSync(join(t.app, 'data/listen.json')), false);
    assert.ok(!existsSync(join(t.app, 'audio/listen')) || readdirSync(join(t.app, 'audio/listen')).length === 0);
  } finally { t.done(); }
});

// ---- F16: an ownership-safe lock; F17: unit numbers checked before any work ----

test('takeLock: a second take is refused while the pid lives; a stale lock is taken over', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-lock-'));
  const lock = join(dir, '.listen.lock');
  try {
    const release = takeLock(lock);
    const [pid, token] = readFileSync(lock, 'utf8').split('\n');
    assert.deepEqual([pid, /^[0-9a-f]{16}$/.test(token)], [String(process.pid), true], 'the pid, then this run\'s token');
    assert.equal(takeLock(lock), null, 'this process still lives: refused');
    release();
    assert.equal(existsSync(lock), false);
    writeFileSync(lock, '2147483646\n'); // no such process
    const old = (Date.now() - 60000) / 1000;
    utimesSync(lock, old, old);
    const again = takeLock(lock);
    assert.equal(typeof again, 'function', 'a stale lock is taken over');
    assert.equal(readFileSync(lock, 'utf8').split('\n')[0], String(process.pid));
    again();
    assert.deepEqual(readdirSync(dir), [], 'no renamed stale file is left behind');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('takeLock: a lock file under 5 s old (empty or not) counts as held; an old empty one is taken over', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-lock-'));
  const lock = join(dir, '.listen.lock');
  try {
    writeFileSync(lock, '2147483646\n'); // a dead pid, but written just now
    assert.equal(takeLock(lock), null, 'new: held');
    writeFileSync(lock, ''); // a run between create and write
    assert.equal(takeLock(lock), null, 'empty and new: held');
    const old = (Date.now() - 60000) / 1000;
    utimesSync(lock, old, old);
    const mine = takeLock(lock);
    assert.equal(typeof mine, 'function', 'old and empty: no run holds it');
    mine();
    assert.deepEqual(readdirSync(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('takeLock: release removes the lock only while it still holds this run\'s token', () => {
  const dir = mkdtempSync(join(tmpdir(), 'listen-lock-'));
  const lock = join(dir, '.listen.lock');
  try {
    const release = takeLock(lock);
    writeFileSync(lock, '12345\nother-run\n'); // another run took it over meanwhile
    release();
    assert.equal(readFileSync(lock, 'utf8'), '12345\nother-run\n', 'the other run keeps its lock');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('--drop with a number that is not a unit is refused before the lock or the manifest is touched', async () => {
  const t = listenApp();
  const lock = join(t.dir, '.listen.lock');
  try {
    writeFileSync(lock, `${process.pid}\n`); // held by a live run: a refusal must come first, with exit 2
    for (const args of [['--drop', '9'], ['--en', '--drop', '0']]) {
      const { result, out } = await capture(() => runListen(['node', 'x', ...args], t.cfg));
      assert.equal(result, 2, args.join(' '));
      assert.match(out.join('\n'), /not a unit: (9|0)/);
    }
    assert.equal(readFileSync(lock, 'utf8'), `${process.pid}\n`, 'the lock is untouched');
  } finally { t.done(); }
});
