// The Listen recording build (scripts/core/listen-build.mjs). Every test uses a test app folder; deps stand
// in for Google and ffmpeg, and they throw unless a test stubs them, so no test calls an API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { joinTimes, parseWav, isUpToDate, withPrev, removeOld, writeMp3, PRICES, estimate, runListen } from '../../scripts/core/listen-build.mjs';
import { sourceHash } from '../../scripts/core/listen-ssml.mjs';
import { wav, capture, listenApp } from './helpers/listen.js';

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
    assert.deepEqual(m.zh['2'], { file: `audio/listen/${name}`, src: sourceHash([{ ssml: UNIT2_SSML }]), n: 4, end: 2, t: [0.05, 0.4, 1.2, 1.5] });
    assert.deepEqual(m.en, {});
    assert.ok(out.includes(`scroll 2: ${name}, 4 marks, 2 s`), out.join('\n'));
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
