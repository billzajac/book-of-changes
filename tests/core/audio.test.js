// The pronunciation player (app/js/core/audio.js): pinyin to recording names, one sound at a time,
// the device voice as the fallback, and the `say` count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configureTrack } from '../../app/js/core/track.js';

// audio.js imports ui.js, which only touches the DOM when called; stub nothing.
const { candidates, SOUND_EVENT } = await import('../../app/js/core/audio.js');

test('pinyin with tone marks maps to recording names', () => {
  assert.equal(candidates('dào')[0], 'dao4');
  assert.equal(candidates('lǜ')[0], 'lv4');
  assert.equal(candidates('de')[0], 'de5');
  assert.ok(candidates('jù').includes('jv4'));
  assert.ok(candidates('ǎn').includes('_an3') || candidates('ǎn').includes('an3'));
});

test('the sound event has its fixed in-page name', () => {
  assert.equal(SOUND_EVENT, 'app:sound');
});

// One sound at a time. A fresh module instance per test, because the index is cached per module.
let n = 0;
// audio/index.json as the site serves it.
const list = (names) => new Response(JSON.stringify(names), { headers: { 'content-type': 'application/json' } });
async function harness(fetchImpl, { playFails = false } = {}) {
  const saved = ['fetch', 'Audio', 'dispatchEvent', 'addEventListener', 'speechSynthesis', 'SpeechSynthesisUtterance']
    .map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const counts = { play: 0, pause: 0, sound: 0, speak: 0 };
  globalThis.fetch = fetchImpl || (async () => list(['dao4']));
  globalThis.Audio = class {
    play() { counts.play++; return playFails ? Promise.reject(new Error('NotAllowedError')) : Promise.resolve(); }
    pause() { counts.pause++; }
  };
  Object.defineProperty(globalThis, 'speechSynthesis', {
    value: { cancel() {}, getVoices: () => [], speak() { counts.speak++; } }, configurable: true, writable: true,
  });
  globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  const et = new EventTarget();
  Object.defineProperty(globalThis, 'dispatchEvent', { value: et.dispatchEvent.bind(et), configurable: true, writable: true });
  Object.defineProperty(globalThis, 'addEventListener', { value: et.addEventListener.bind(et), configurable: true, writable: true });
  et.addEventListener('app:sound', () => counts.sound++);
  const mod = await import(`../../app/js/core/audio.js?t=${++n}`);
  const restore = () => { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } };
  return { mod, counts, restore };
}

test('say announces app:sound once and plays', async () => {
  const { mod, counts, restore } = await harness();
  try {
    assert.equal(await mod.say('dào', '道'), true);
    assert.equal(counts.sound, 1);
    assert.equal(counts.play, 1);
  } finally { restore(); }
});

test('stopSay pauses the current sound', async () => {
  const { mod, counts, restore } = await harness();
  try {
    await mod.say('dào', '道');
    const before = counts.pause;
    mod.stopSay();
    assert.equal(counts.pause, before + 1);
  } finally { restore(); }
});

test('stopSay while the index is loading cancels that say', async () => {
  let release;
  const pending = new Promise((r) => { release = r; });
  const { mod, counts, restore } = await harness(() => pending.then(() => list(['dao4'])));
  try {
    const p = mod.say('dào', '道');
    mod.stopSay();
    release();
    assert.equal(await p, false);
    assert.equal(counts.play, 0);
  } finally { restore(); }
});

test('a failed play falls back to speech and announces app:sound only once', async () => {
  const { mod, counts, restore } = await harness(undefined, { playFails: true });
  try {
    assert.equal(await mod.say('dào', '道'), true);
    assert.equal(counts.speak, 1);
    assert.equal(counts.sound, 1);
  } finally { restore(); }
});

test('a reading with no recording uses the device voice', async () => {
  const { mod, counts, restore } = await harness(async () => list(['dao4']));
  try {
    assert.equal(await mod.say('lǜ', '律'), true);
    assert.deepEqual([counts.play, counts.speak, counts.sound], [0, 1, 1]);
  } finally { restore(); }
});

test('a failed load of the recording list is tried again on the next say', async () => {
  let loads = 0;
  const { mod, counts, restore } = await harness(async () => {
    loads++;
    if (loads === 1) throw new TypeError('Failed to fetch'); // offline
    if (loads === 2) return new Response('[]', { status: 503 }); // an error answer, even one that reads as a list
    return list(['dao4']);
  });
  try {
    assert.equal(await mod.say('dào', '道'), true);
    assert.deepEqual([counts.play, counts.speak], [0, 1], 'offline: the device voice');
    assert.equal(await mod.say('dào', '道'), true);
    assert.deepEqual([counts.play, counts.speak], [0, 2], 'a server error: the device voice again');
    assert.equal(await mod.say('dào', '道'), true);
    assert.deepEqual([counts.play, counts.speak], [1, 2], 'the list loads: the recording plays');
    await mod.say('dào', '道');
    assert.equal(loads, 3, 'a list that loaded is kept');
  } finally { restore(); }
});

test('an app:sound listener that stops sound cancels the say before it plays', async () => {
  const { mod, counts, restore } = await harness();
  try {
    globalThis.addEventListener('app:sound', () => mod.stopSay(), { once: true });
    assert.equal(await mod.say('dào', '道'), false);
    assert.equal(counts.play, 0);
  } finally { restore(); }
});

test('say counts the character and the reading, and nothing else', async () => {
  const sent = [];
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
  configureTrack({ app: 'test', env: { protocol: 'https:' }, transport: (b) => sent.push(JSON.parse(b)), local: mem(), session: mem() });
  const { mod, restore } = await harness();
  try {
    await mod.say('dào', '道');
    assert.deepEqual(sent.map((b) => [b.ev, b.detail]), [['say', '道 dào']]);
  } finally {
    restore();
    configureTrack({ app: 'test', env: { dnt: '1' } }); // off again for any later test
  }
});
