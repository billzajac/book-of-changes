// Test helpers for the Listen recording scripts: a WAV buffer, a console capture, and a test app folder
// whose deps throw, so no test reaches Google or ffmpeg unless it says so.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const u32 = (x) => { const b = Buffer.alloc(4); b.writeUInt32LE(x); return b; };

/** A mono 16-bit PCM WAV file of `samples` silent samples. */
export function wav(samples, rate = 24000) {
  const fmt = Buffer.alloc(24);
  fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10);
  fmt.writeUInt32LE(rate, 12); fmt.writeUInt32LE(rate * 2, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
  const data = Buffer.alloc(samples * 2);
  const body = Buffer.concat([Buffer.from('WAVE'), fmt, Buffer.from('data'), u32(data.length), data]);
  return Buffer.concat([Buffer.from('RIFF'), u32(body.length), body]);
}

/** Run fn with console.log, .warn, and .error captured; returns { result, out } (every line, in order). */
export async function capture(fn) {
  const out = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => out.push(a.join(' '));
  try {
    return { result: await fn(), out };
  } finally {
    Object.assign(console, saved);
  }
}

const never = (what) => () => { throw new Error(`${what} called in a test`); };

/**
 * A test app folder in the temp dir and the cfg the Listen scripts take. Units are 1..units; each reads
 * segs[n] or ['道。']. The readings force 長 (chang2) and leave 一 to the engine. Pass `deps` to stub the
 * network (post, token) or ffmpeg; the defaults throw.
 */
export function listenApp({ units = 2, segs = {}, readings, lexicon, ipa = {}, sections = {}, gcloud = { configuration: 'test-config', project: 'test-project' }, deps = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'listen-'));
  mkdirSync(join(dir, 'app'));
  const file = (name, value) => { writeFileSync(join(dir, name), JSON.stringify(value)); return pathToFileURL(join(dir, name)); };
  const cfg = {
    app: pathToFileURL(join(dir, 'app') + '/'),
    units: Array.from({ length: units }, (_, i) => i + 1),
    who: (n) => `scroll ${n}`,
    segmentsOf: (n) => segs[n] ?? ['道。'],
    pauseAfter: (s) => (s === 0 ? 700 : 250),
    sectionsOf: (n) => sections[n] ?? null,
    readings: file('readings.json', readings ?? { engine: ['一'], chars: { 長: 'chang2' }, extra: {}, at: {} }),
    ipa: file('ipa.json', ipa),
    lexicon: file('lexicon.json', lexicon ?? { 長: { py: ['cháng', 'zhǎng'] }, 一: { py: ['yī', 'yí'] } }),
    manifest: 'data/listen.json',
    outDir: 'audio/listen',
    gcloud,
    deps: { post: never('post'), token: never('token'), ffmpeg: never('ffmpeg'), ...deps },
  };
  return { dir, app: join(dir, 'app'), cfg, done: () => rmSync(dir, { recursive: true, force: true }) };
}
