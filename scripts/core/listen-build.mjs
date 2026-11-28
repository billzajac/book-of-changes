// Record the Listen read-aloud audio (core script): one MP3 per unit and language, and its timings in the
// manifest (cfg.manifest under the app folder). Chinese: Google Text-to-Speech with an SSML mark before each
// character, so the voice itself gives each character's time. English: Chirp 3 HD reads markup (no marks), and
// Speech-to-Text hears the words to time them. The pack's CLI calls runListen(process.argv, cfg).
// Every Google request uses the pack's gcloud configuration and names the project it bills; there is no default.
// The whole command line is checked before anything is read, written, or sent; a recording or a drop holds the
// lock file .listen.lock beside the app folder, so two runs never write the manifest at once.
import { readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync, existsSync, mkdirSync, statSync, linkSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join } from 'node:path';
import { passageChars, seqHash } from '../../app/js/core/markup.js';
import { SETTINGS, resolveReading, needsDecision, buildSsml, sourceHash, validateReadings, validateGlobalReadings, forcedReadings } from './listen-ssml.mjs';
import { SETTINGS_EN, enSource, enSourceHash, hasLines, romanizedCandidates } from './listen-en.mjs';
import { alignWords, recognize } from './align.mjs';
import { timingErrors, MIN_EN_GAP } from './listen-check.mjs';

const ENDPOINT = 'https://texttospeech.googleapis.com/v1beta1/text:synthesize';
const ENDPOINT_EN = 'https://texttospeech.googleapis.com/v1/text:synthesize';
const USAGE = 'Usage: npm run audio -- [--en] [N... | --all] | [--en] --estimate [N... | --all] | [--en] --drop N | --list N | --no-force --out <path> N';
const FFMPEG = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';

/**
 * US$ list prices after the monthly free tier (M = a million characters), and the free tiers, as checked on
 * that date. Google bills the characters of the SSML, its tags included, except the <mark> tags.
 */
export const PRICES = Object.freeze({ checked: '2026-11-27', wavenetPerM: 4, wavenetFreeM: 4, chirpHdPerM: 30, chirpHdFreeM: 1, sttPerMin: 0.016 });
/** The Chinese voice at rate 0.8 takes about this long per character (measured on a 59-character text: 23.8 s). */
const ZH_SECONDS_PER_CHAR = 0.4;
/** One <phoneme alphabet="pinyin" ph="…">…</phoneme> adds at most this many characters to the SSML. */
const PHONEME_CHARS = 50;
/** The English voice at rate 1 reads about this many words a minute (for the estimate only). */
const EN_WORDS_PER_MIN = 150;

/** Read a WAV buffer: find the fmt and data chunks (the header length varies). */
export function parseWav(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('not a WAV file');
  let pos = 12, sampleRate = 0, channels = 0, bits = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('latin1', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    const body = pos + 8;
    if (id === 'fmt ') { channels = buf.readUInt16LE(body + 2); sampleRate = buf.readUInt32LE(body + 4); bits = buf.readUInt16LE(body + 14); }
    if (id === 'data') {
      if (!sampleRate) throw new Error('WAV data chunk before fmt chunk');
      if (bits !== 16) throw new Error(`WAV has ${bits}-bit samples; expected 16-bit`);
      return { sampleRate, channels, pcm: buf.subarray(body, Math.min(body + size, buf.length)) };
    }
    pos = body + size + (size & 1);
  }
  throw new Error('WAV has no data chunk');
}

const r3 = (x) => Math.round(x * 1000) / 1000;

/** Join per-part mark times into unit time: part k starts after all earlier samples. */
export function joinTimes(parts, sampleRate) {
  const t = [];
  let offset = 0;
  for (const p of parts) {
    for (const x of p.times) t.push(r3(x + offset / sampleRate));
    offset += p.samples;
  }
  return { t, end: r3(offset / sampleRate) };
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const num = (x) => x.toLocaleString('en-US');
const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

/** The file stem of unit n in one language: n padded to the digits of the largest unit, then the key (07.zh). */
const stemOf = (cfg, n, key) => `${String(n).padStart(String(Math.max(...cfg.units)).length, '0')}.${key}`;

/** The app folder, the manifest file, and the recordings folder, as paths. */
function pathsOf(cfg) {
  const app = fileURLToPath(cfg.app);
  return { app, manifest: join(app, cfg.manifest), out: join(app, cfg.outDir) };
}

function loadManifest(file) {
  if (!existsSync(file)) return { v: 1, voice: SETTINGS.voice, rate: SETTINGS.rate, zh: {}, en: {} };
  return readJson(file);
}

/** One entry per line, in unit order, so a new recording changes one line of the diff. Written to this process's own tmp file, then renamed. */
function saveManifest(file, m) {
  const block = (o) => {
    const keys = Object.keys(o ?? {}).sort((a, b) => a - b);
    return keys.length ? `\n${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(o[k])}`).join(',\n')}\n` : '';
  };
  const text = `{"v":${m.v},"voice":${JSON.stringify(m.voice)},"rate":${m.rate},"zh":{${block(m.zh)}},"en":{${block(m.en)}}}\n`;
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
}

/** Delete the MP3s of one unit and language (stem, as 07.zh) in dir, except the basenames in keep (the new file and prev). */
export function removeOld(dir, stem, keep) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    if (f.startsWith(`${stem}.`) && f.endsWith('.mp3') && !keep.includes(f)) unlinkSync(join(dir, f));
  }
}

/** Nothing to record: the same source, and the MP3 it names is on disk. */
export function isUpToDate(stored, src, exists) {
  return stored?.src === src && typeof stored.file === 'string' && exists(stored.file);
}

/**
 * The new entry with prev: the file the stored entry named, kept one release for readers
 * whose page still names it. When the bytes did not change, the stored prev carries over.
 */
export function withPrev(entry, stored, exists) {
  const prev = stored && stored.file !== entry.file ? stored.file : stored?.prev;
  if (!prev || prev === entry.file || !exists(prev)) return entry;
  const { file, ...rest } = entry;
  return { file, prev, ...rest };
}

/** Encode to <stem>.<pid>.tmp.mp3, then rename to <stem>.<h8>.mp3 (h8: the MP3's own hash). The tmp file never stays behind. */
export function writeMp3(dir, stem, pcm, rate, encode) {
  const tmp = join(dir, `${stem}.${process.pid}.tmp.mp3`);
  try {
    encode(pcm, rate, tmp);
    const name = `${stem}.${sha(readFileSync(tmp)).slice(0, 8)}.mp3`;
    renameSync(tmp, join(dir, name));
    return name;
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
}

/** The real deps: a token from gcloud, an HTTPS POST that returns JSON, and ffmpeg. Tests pass their own in cfg.deps. */
const DEPS = {
  token: (configuration) => execFileSync('gcloud', [`--configuration=${configuration}`, 'auth', 'print-access-token'], { encoding: 'utf8' }).trim(),
  post: async (url, body, headers) => {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  },
  ffmpeg: (args, input) => {
    const r = spawnSync(FFMPEG, args, { input, maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr ?? r.error?.message}`);
    return { stdout: r.stdout, stderr: r.stderr.toString() };
  },
};

/** The pack's gcloud configuration and project. Either one missing is a throw: nothing falls back to the default configuration. */
function gcloudOf(cfg) {
  const { configuration, project } = cfg.gcloud ?? {};
  if (typeof configuration !== 'string' || !configuration) {
    throw new Error('listen: cfg.gcloud.configuration is missing; name the gcloud configuration to record with (the default one is never used)');
  }
  if (typeof project !== 'string' || !project) {
    throw new Error('listen: cfg.gcloud.project is missing; every Google request names the project it bills (x-goog-user-project)');
  }
  return { configuration, project };
}

/** call(url, body, what) posts to a Google API with a token of the configuration and the project header. The token is asked for once, on the first call. */
function googleApi({ configuration, project }, deps) {
  let token;
  return {
    project,
    ffmpeg: deps.ffmpeg,
    async call(url, body, what) {
      token ??= deps.token(configuration);
      if (!token) throw new Error(`gcloud --configuration=${configuration} gave no access token`);
      try {
        return await deps.post(url, body, { Authorization: `Bearer ${token}`, 'x-goog-user-project': project, 'Content-Type': 'application/json' });
      } catch (e) {
        throw new Error(`${what} ${e.message}`);
      }
    },
  };
}

/** Mono 16-bit PCM at sampleRate to a mono 48 kbps MP3, in one encode, so the times stay exact. */
const encodeMp3 = (ffmpeg, pcm, sampleRate, outPath) => ffmpeg(['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', '-',
  '-codec:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', outPath], pcm);

/** What Google bills for SSML: its characters without the <mark> tags. */
const billable = (ssml) => [...ssml.replace(/<mark name="[^"]*"\/>/g, '')].length;
const pauseSeconds = (ssml) => [...ssml.matchAll(/<break time="(\d+)ms"\/>/g)].reduce((s, m) => s + Number(m[1]), 0) / 1000;

const readContext = (cfg) => ({ lex: readJson(cfg.lexicon), readings: readJson(cfg.readings) });

/**
 * The Chinese language object. With noForce, no reading is forced and the readings check is off
 * (the src gets ':plain', so a plain test recording is never taken as up to date).
 */
function zhLanguage(cfg, ctx, noForce = false) {
  return {
    key: 'zh',
    unit: 'marks',
    label: (n) => cfg.who(n),
    has: () => true,
    build: (n) => buildSsml(cfg.segmentsOf(n), noForce ? () => null : (c) => resolveReading(n, c, ctx.readings), { pauseAfter: cfg.pauseAfter }),
    hash: (parts) => sourceHash(parts) + (noForce ? ':plain' : ''),
    /** What the recording reads, in order (the page's cells): its hash is the entry's seq. */
    seq: (n) => passageChars(cfg.segmentsOf(n)).map((c) => c.ch),
    validate: (n) => (noForce ? [] : [...ctx.globalErrs, ...validateReadings(n, cfg.segmentsOf(n), ctx.readings, ctx.lex, { who: cfg.who(n) })]),
    /** The places of unit n that need a reading decision and have none. */
    undecided: (n) => passageChars(cfg.segmentsOf(n)).filter((c) => needsDecision(c.ch, ctx.lex, ctx.readings) && resolveReading(n, c, ctx.readings) == null).length,
    minGap: 0, // the check has no gap rule for marks: the voice times each character itself
    measure: (parts) => ({
      chars: parts.reduce((s, p) => s + billable(p.ssml), 0),
      seconds: parts.reduce((s, p) => s + p.count * ZH_SECONDS_PER_CHAR + pauseSeconds(p.ssml), 0),
    }),
    voice: { languageCode: 'cmn-CN', name: SETTINGS.voice },
    rate: SETTINGS.rate,
    speak: speakZh,
  };
}

/** Chinese: one TTS request per SSML part; the mark times give t. */
async function speakZh(parts, lang, who, api) {
  const got = [];
  let rate = 0;
  for (const part of parts) {
    const json = await api.call(ENDPOINT, {
      input: { ssml: part.ssml },
      voice: lang.voice,
      audioConfig: { audioEncoding: SETTINGS.encoding, speakingRate: lang.rate },
      enableTimePointing: ['SSML_MARK'],
    }, 'TTS');
    const tp = json.timepoints ?? [];
    const names = tp.map((x) => x.markName);
    const want = Array.from({ length: part.count }, (_, j) => String(part.first + j));
    if (tp.length !== part.count || names.some((nm, j) => nm !== want[j])) {
      throw new Error(`${who}: got ${tp.length} marks, wanted ${part.count} (${part.first}..${part.first + part.count - 1}); nothing written`);
    }
    const wav = parseWav(Buffer.from(json.audioContent, 'base64'));
    if (wav.channels !== 1) throw new Error(`${who}: expected mono audio`);
    if (rate && rate !== wav.sampleRate) throw new Error(`${who}: sample rate changed between parts`);
    rate = wav.sampleRate;
    got.push({ times: tp.map((x) => x.timeSeconds), samples: wav.pcm.length / 2, pcm: wav.pcm });
  }
  const { t, end } = joinTimes(got, rate);
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] < 0.08) console.warn(`${who}: marks ${i - 1}-${i} are ${r3(t[i] - t[i - 1])} s apart`);
  return { t, end, rate, pcm: Buffer.concat(got.map((g) => g.pcm)) };
}

/** Throw unless t starts at 0 or later, strictly increases, and ends before end (the check-audio rules). */
export function enCheckTimes(t, end, who) {
  if (t.length && !(t[0] >= 0)) throw new Error(`${who}: the first time is ${t[0]}; nothing written`);
  for (let i = 1; i < t.length; i++) if (!(t[i] > t[i - 1])) throw new Error(`${who}: t does not increase at word ${i}; nothing written`);
  if (t.length && !(end > t[t.length - 1])) throw new Error(`${who}: end (${end}) is not after the last time (${t[t.length - 1]}); nothing written`);
}

/**
 * Spread each run of starts less than minGap s apart evenly between the run's first start
 * and the next start after the run (end, for a run at the tail). t is strictly increasing,
 * in whole ms, and before end; so is the result. Two recognizer words that start together
 * then light one after the other, not both at once.
 */
export function spreadTimes(t, end, minGap = 0.06) {
  const ms = t.map((x) => Math.round(x * 1000));
  const gap = Math.round(minGap * 1000);
  for (let i = 0; i < ms.length;) {
    let j = i;
    while (j + 1 < ms.length && ms[j + 1] - ms[j] < gap) j++;
    const next = j + 1 < ms.length ? ms[j + 1] : Math.round(end * 1000);
    const len = j - i + 1;
    // Each step is at least 1 ms: the times were strictly increasing in whole ms, and before end.
    for (let k = 1; k < len; k++) ms[i + k] = Math.round(ms[i] + (k * (next - ms[i])) / len);
    i = j + 1;
  }
  return ms.map((x) => x / 1000);
}

/**
 * English word times (s) from heard words: alignWords (wild = lexicon words), minus
 * SETTINGS_EN.alignBias (not below 0), in whole ms, each at least 1 ms after the one before
 * and 1 ms before end, then spreadTimes. Throws when fewer than 90 % of the words matched, or the times fail the check rules.
 */
export function enTimes(words, heard, end, who, wild = new Set()) {
  const { t, matched, wild: wildMatched } = alignWords(words, heard, { wild, end });
  if (matched < 0.9 * words.length) throw new Error(`${who}: matched ${matched} of ${words.length} words (under 90 %); nothing written`);
  const ms = t.map((x) => Math.max(0, Math.round((x - SETTINGS_EN.alignBias) * 1000)));
  for (let i = 1; i < ms.length; i++) ms[i] = Math.max(ms[i], ms[i - 1] + 1);
  for (let i = ms.length - 1, cap = Math.round(end * 1000) - 1; i >= 0; i--) { ms[i] = Math.min(ms[i], cap); cap = ms[i] - 1; }
  const out = spreadTimes(ms.map((x) => x / 1000), end);
  enCheckTimes(out, end, who);
  return { t: out, matched, wild: wildMatched };
}

/**
 * The English language object: cfg.sectionsOf(n) gives unit n's sections of rendering lines (or null), and
 * ipa (default: the cfg.ipa file) the IPA of the romanized words, which also match any heard word in alignWords.
 */
export function enLanguage(cfg, ipa = readJson(cfg.ipa)) {
  const table = cfg.ipa ? basename(fileURLToPath(cfg.ipa)) : 'the English lexicon';
  return {
    key: 'en',
    unit: 'words',
    label: (n) => `${cfg.who(n)} English`,
    has: (n) => hasLines(cfg.sectionsOf(n)),
    build: (n) => enSource(cfg.sectionsOf(n), ipa),
    hash: enSourceHash,
    seq: (n, built) => built.words,
    validate: (n) => {
      const sections = cfg.sectionsOf(n);
      if (!hasLines(sections)) return [`${cfg.who(n)}: no English rendering`];
      return romanizedCandidates([sections.flatMap((s) => s ?? [])], ipa).map((w) => `${cfg.who(n)}: "${w}" looks romanized; add it to ${table}`);
    },
    minGap: MIN_EN_GAP,
    /** Google bills the markup and each custom pronunciation's phrase and IPA. */
    measure: (built) => ({
      chars: [...built.markup].length + built.pronunciations.reduce((s, p) => s + [...p.phrase].length + [...p.pronunciation].length, 0),
      seconds: (built.count / EN_WORDS_PER_MIN / SETTINGS_EN.rate) * 60,
      words: built.count,
    }),
    voice: { languageCode: SETTINGS_EN.lang, name: SETTINGS_EN.voice },
    rate: SETTINGS_EN.rate,
    wild: new Set(Object.keys(ipa)),
    speak: speakEn,
  };
}

/** Mono 16-bit PCM at sampleRate to 16 kHz, for the recognizer. */
const to16k = (ffmpeg, pcm, sampleRate) => ffmpeg(['-loglevel', 'error', '-f', 's16le', '-ar', String(sampleRate), '-ac', '1', '-i', '-',
  '-ar', '16000', '-f', 's16le', '-'], pcm).stdout;

/** English: one Chirp request for the unit; the recognizer hears the words, and enTimes times them. */
async function speakEn(built, lang, who, api) {
  const json = await api.call(ENDPOINT_EN, {
    input: { markup: built.markup, ...(built.pronunciations.length ? { customPronunciations: { pronunciations: built.pronunciations } } : {}) },
    voice: lang.voice,
    audioConfig: { audioEncoding: SETTINGS_EN.encoding, speakingRate: lang.rate },
  }, 'TTS');
  const wav = parseWav(Buffer.from(json.audioContent, 'base64'));
  if (wav.channels !== 1) throw new Error(`${who}: expected mono audio`);
  const heard = await recognize(to16k(api.ffmpeg, wav.pcm, wav.sampleRate), { ffmpeg: api.ffmpeg, post: (url, body) => api.call(url, body, 'STT'), project: api.project });
  const end = r3(wav.pcm.length / 2 / wav.sampleRate);
  const { t, matched, wild } = enTimes(built.words, heard, end, who, lang.wild);
  console.log(`${who}: matched ${matched} of ${built.count} words (exact ${matched - wild}, wildcard ${wild}; ${heard.length} heard)`);
  return { t, end, rate: wav.sampleRate, pcm: wav.pcm };
}

/** lang.build(n), with the unit named in any error. */
function buildOf(lang, n) {
  try {
    return lang.build(n);
  } catch (e) {
    throw new Error(`${lang.label(n)}: ${e.message}`);
  }
}

/**
 * Print what recording these units would cost, and return the totals { count, chars, minutes, cost }. A unit
 * that is up to date costs nothing. No API call: the source is built and measured here.
 */
export function estimate(units, cfg, { en = false } = {}) {
  const { project } = gcloudOf(cfg);
  const lang = en ? enLanguage(cfg) : zhLanguage(cfg, readContext(cfg));
  const paths = pathsOf(cfg);
  const m = loadManifest(paths.manifest);
  const exists = (rel) => existsSync(join(paths.app, rel));
  let count = 0, chars = 0, seconds = 0, open = 0;
  for (const n of units) {
    const who = lang.label(n);
    if (!lang.has(n)) { console.log(`${who}: no English rendering`); continue; }
    const built = buildOf(lang, n);
    if (isUpToDate(m[lang.key]?.[n], lang.hash(built), exists)) { console.log(`${who}: up to date`); continue; }
    const u = lang.measure(built);
    const undecided = lang.undecided?.(n) ?? 0;
    count++; chars += u.chars; seconds += u.seconds; open += undecided;
    const words = u.words != null ? `, ${plural(u.words, 'word', 'words')}` : '';
    console.log(`${who}: ${num(u.chars)} billable characters${words}, about ${u.seconds.toFixed(1)} s${undecided ? ` (${plural(undecided, 'place needs', 'places need')} a reading decision)` : ''}`);
  }
  const minutes = seconds / 60;
  console.log(`total: ${plural(count, 'recording', 'recordings')}, ${num(chars)} billable characters, about ${minutes.toFixed(1)} min of audio`);
  if (open) console.log(`${plural(open, 'place still needs', 'places still need')} a reading decision; forcing them adds up to ${num(open * PHONEME_CHARS)} characters (${PHONEME_CHARS} each).`);
  let cost;
  if (en) {
    const voice = (chars / 1e6) * PRICES.chirpHdPerM;
    const stt = minutes * PRICES.sttPerMin;
    cost = voice + stt;
    console.log(`cost at list price: US$${voice.toFixed(2)} for the voice (Chirp 3 HD: US$${PRICES.chirpHdPerM} per 1 M characters; the first ${PRICES.chirpHdFreeM} M each month are free)`
      + ` + US$${stt.toFixed(2)} for Speech-to-Text (US$${PRICES.sttPerMin} a minute) = US$${cost.toFixed(2)}`);
  } else {
    cost = (chars / 1e6) * PRICES.wavenetPerM;
    console.log(`cost at list price: US$${cost.toFixed(2)} (WaveNet: US$${PRICES.wavenetPerM} per 1 M characters; the first ${PRICES.wavenetFreeM} M each month are free)`);
  }
  console.log(`The free tiers count per project: every app that bills project ${project} uses the same monthly allowance. Prices checked ${PRICES.checked}.`);
  return { count, chars, minutes, cost };
}

/** Record one unit in one language. Returns the manifest entry (or null when --out is used or nothing changed). */
async function record(n, lang, { cfg, paths, api, out, stored }) {
  const who = lang.label(n);
  const errs = lang.validate(n);
  if (errs.length) throw new Error(`${who}:\n  ${errs.join('\n  ')}`);
  const built = buildOf(lang, n);
  const src = lang.hash(built);
  const seq = seqHash(lang.seq(n, built));
  if (!out && isUpToDate(stored, src, (rel) => existsSync(join(paths.app, rel)))) {
    if (stored.seq === seq) { console.log(`${who}: up to date`); return null; }
    // An entry from before seq existed (or a wrong one): the source is unchanged, so its seq is that of today's text. No API call.
    console.log(`${who}: up to date; seq written`);
    const { file, src: s, seq: _old, ...rest } = stored;
    return { file, src: s, seq, ...rest };
  }

  const { t, end, rate, pcm } = await lang.speak(built, lang, who, api);
  // The rules of check-audio, before anything is written: a take it would refuse never replaces a good one.
  const bad = timingErrors(who, { n: t.length, t, end }, lang.seq(n, built).length, lang.unit, { minGap: lang.minGap });
  if (bad.length) throw new Error(`${bad.join('\n')}\n${who}: nothing written; the recording before it stays`);

  if (out) { encodeMp3(api.ffmpeg, pcm, rate, out); console.log(`${who}: wrote ${out} (${end} s)`); return null; }
  mkdirSync(paths.out, { recursive: true });
  const name = writeMp3(paths.out, stemOf(cfg, n, lang.key), pcm, rate, (p, r, o) => encodeMp3(api.ffmpeg, p, r, o));
  console.log(`${who}: ${name}, ${t.length} ${lang.unit}, ${end} s`);
  return { file: `${cfg.outDir}/${name}`, src, seq, n: t.length, end, t };
}

/** --list N: every forced reading of unit N, for review before recording. No API call. */
function listForced(cfg, n) {
  const { readings } = readContext(cfg);
  for (const r of forcedReadings(n, cfg.segmentsOf(n), readings)) console.log(`${r.seg}:${r.k}\t${r.ch}\t${r.ctx}\t${r.py}\t${r.from}`);
  return 0;
}

const usage = (why) => { console.error(`${why}. ${USAGE}`); return 2; };
const notUnits = (nums, cfg) => { console.error(`not a unit: ${nums.join(', ')} (the units are ${Math.min(...cfg.units)} to ${Math.max(...cfg.units)})`); return 2; };

const FLAGS = ['--en', '--all', '--no-force', '--estimate'];
const WITH_VALUE = ['--out', '--list', '--drop'];

/**
 * Read the whole command line into one mode, or { error }. Nothing runs before this, so a typo never starts a
 * paid run and an estimate never deletes. Modes: list (--list N), drop ([--en] --drop N), out (--no-force
 * --out <path> N, Chinese only), estimate ([--en] --estimate [N... | --all]), record ([--en] [N... | --all]).
 */
export function parseArgs(args) {
  const flags = new Set();
  const value = {};
  const nums = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (FLAGS.includes(a) || WITH_VALUE.includes(a)) {
      if (flags.has(a)) return { error: `${a} is given twice` };
      flags.add(a);
      if (!WITH_VALUE.includes(a)) continue;
      const v = args[++i];
      if (a === '--out') {
        if (!v || v.startsWith('--')) return { error: '--out needs a file path' };
        value[a] = v;
      } else {
        if (!/^\d+$/.test(v ?? '')) return { error: `${a} needs a unit number` };
        value[a] = Number(v);
      }
    } else if (/^\d+$/.test(a)) nums.push(Number(a));
    else return { error: `unknown argument: ${a}` };
  }
  const has = (f) => flags.has(f);
  const besides = (...allowed) => [...flags].filter((f) => !allowed.includes(f));
  const not = (list) => (list.length ? ` (not with ${list.join(', ')})` : '');
  if (has('--list')) {
    if (besides('--list').length || nums.length) return { error: `--list takes one unit number and nothing else${not(besides('--list'))}` };
    return { mode: 'list', n: value['--list'] };
  }
  if (has('--drop')) {
    if (besides('--drop', '--en').length || nums.length) return { error: `--drop takes one unit number, and --en${not(besides('--drop', '--en'))}` };
    return { mode: 'drop', en: has('--en'), n: value['--drop'] };
  }
  if (has('--out') || has('--no-force')) {
    if (!(has('--out') && has('--no-force') && nums.length === 1 && besides('--out', '--no-force').length === 0)) {
      return { error: '--no-force and --out go together, with exactly one unit number, Chinese only' };
    }
    return { mode: 'out', out: value['--out'], n: nums[0] };
  }
  if (has('--all') && nums.length) return { error: '--all or unit numbers, not both' };
  return { mode: has('--estimate') ? 'estimate' : 'record', en: has('--en'), all: has('--all'), nums };
}

const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } // EPERM: it runs, as another user
};

const FRESH_MS = 5000; // a lock file this new may belong to a run that has not written its pid yet

/**
 * One recording or drop at a time: a lock file next to the app folder (outside it, so it is never deployed),
 * holding the pid and a random token of this run. A lock whose process is gone is taken over. Returns a
 * release function, or null while another run holds it. A lock file under 5 s old counts as held, also when
 * it is empty: its run may be between create and write.
 * Takeover of a stale lock: a run renames it to a name of its own, reads it again, and goes on only when it
 * still holds the dead pid it read; then it creates the new lock with 'wx'. This is not fully safe when runs
 * race. The rename acts on the path, not on the file that was read. So a slow run can move aside the new lock
 * of a faster run, and while it gives that lock back, a third run can create its own: two runs then hold a
 * lock. The window is narrow. This is a local tool, and one run at a time is expected; the lock only stops
 * the common mistake of a second run. release() removes the lock only while it still holds this run's pid
 * and token.
 */
export function takeLock(file) {
  const mine = `${process.pid}\n${randomBytes(8).toString('hex')}\n`;
  const create = () => {
    writeFileSync(file, mine, { flag: 'wx' });
    return () => {
      let now = null;
      try { now = readFileSync(file, 'utf8'); } catch { return; } // gone already
      if (now === mine) { try { unlinkSync(file); } catch { /* gone already */ } }
    };
  };
  for (let tries = 0; tries < 3; tries++) {
    try { return create(); } catch (e) { if (e.code !== 'EEXIST') throw e; }
    let text, age;
    try { text = readFileSync(file, 'utf8'); age = Date.now() - statSync(file).mtimeMs; } catch { continue; } // released meanwhile: try again
    if (age < FRESH_MS) return null; // new, perhaps still empty: its run is starting
    const pid = Number(text.split('\n')[0].trim());
    if (text.trim() && alive(pid)) return null;
    // Stale: move it aside under a name of our own, then check that it is still the stale lock we read.
    const aside = `${file}.stale.${process.pid}.${randomBytes(4).toString('hex')}`;
    try { renameSync(file, aside); } catch { continue; } // another run moved it first: try again
    let moved = null;
    try { moved = readFileSync(aside, 'utf8'); } catch { /* the name is ours: it cannot go */ }
    if (moved !== text) {
      // We moved a lock that another run made after our read. Give it back (link fails when a lock is there).
      try { linkSync(aside, file); } catch { /* a newer lock is in place */ }
      try { unlinkSync(aside); } catch { /* ignore */ }
      return null;
    }
    try { unlinkSync(aside); } catch { /* ignore */ }
  }
  return null;
}
const lockOf = (paths) => join(dirname(paths.app), '.listen.lock');
const heldBy = (file) => { try { return readFileSync(file, 'utf8').split('\n')[0].trim() || '?'; } catch { return '?'; } };

/**
 * The recording command. argv: [--en] [N... | --all] | [--en] --estimate [N... | --all] | [--en] --drop N |
 * --list N | --no-force --out <path> N. With no N and no --all it records again the units the manifest
 * names (those whose source changed). Every argument is checked before anything is read, written, or sent.
 * A recording or a drop holds the lock for the whole run. Returns the exit code. cfg: see docs/template.md.
 */
export async function runListen(argv, cfg) {
  const gcloud = gcloudOf(cfg);
  const deps = { ...DEPS, ...cfg.deps };
  const paths = pathsOf(cfg);
  const cmd = parseArgs(argv.slice(2));
  if (cmd.error) return usage(cmd.error);
  if (cmd.mode === 'list') return cfg.units.includes(cmd.n) ? listForced(cfg, cmd.n) : notUnits([cmd.n], cfg);
  const nums = cmd.mode === 'out' || cmd.mode === 'drop' ? [cmd.n] : (cmd.nums ?? []); // every number, before any work
  const bad = nums.filter((n) => !cfg.units.includes(n));
  if (bad.length) return notUnits(bad, cfg);
  const key = cmd.en ? 'en' : 'zh';
  if (cmd.mode === 'estimate') { estimate(unitList(cmd, paths, cfg, key), cfg, { en: cmd.en }); return 0; }

  const lock = lockOf(paths);
  const release = cmd.mode === 'out' ? () => {} : takeLock(lock);
  if (!release) { console.error(`another recording run (pid ${heldBy(lock)}) holds ${lock}; wait for it to end`); return 1; }
  try {
    if (cmd.mode === 'drop') return drop(cmd.n, key, paths, cfg);
    return await recordAll(cmd.mode === 'out' ? [cmd.n] : unitList(cmd, paths, cfg, key), { cmd, key, cfg, paths, gcloud, deps });
  } finally {
    release();
  }
}

/** The units to record or estimate: the numbers given, all (with English, for --en), or those the manifest names. */
function unitList(cmd, paths, cfg, key) {
  if (cmd.nums.length) return cmd.nums;
  if (!cmd.all) return Object.keys(loadManifest(paths.manifest)[key] ?? {}).map(Number);
  return cmd.en ? cfg.units.filter((n) => hasLines(cfg.sectionsOf(n))) : [...cfg.units];
}

/** --drop N: remove the entry of unit N in one language and its files. */
function drop(n, key, paths, cfg) {
  const m = loadManifest(paths.manifest);
  const e = m[key]?.[n];
  if (!e) { console.log(`${cfg.who(n)}: no ${key} entry in ${basename(cfg.manifest)}`); return 0; }
  delete m[key][n];
  saveManifest(paths.manifest, m);
  for (const rel of [e.file, e.prev]) {
    const f = rel && join(paths.app, rel);
    if (f && existsSync(f)) unlinkSync(f);
  }
  console.log(`${cfg.who(n)}: ${key} dropped`);
  return 0;
}

async function recordAll(list, { cmd, key, cfg, paths, gcloud, deps }) {
  const noForce = cmd.mode === 'out';
  const out = cmd.mode === 'out' ? cmd.out : null;
  let lang;
  if (cmd.en) {
    lang = enLanguage(cfg);
  } else {
    const ctx = readContext(cfg);
    ctx.globalErrs = noForce ? [] : validateGlobalReadings(ctx.readings, ctx.lex); // once, not once per unit
    lang = zhLanguage(cfg, ctx, noForce);
  }
  const api = googleApi(gcloud, deps);
  const m = loadManifest(paths.manifest);
  let code = 0;
  for (const n of list) {
    try {
      const prev = m[key]?.[n];
      const entry = await record(n, lang, { cfg, paths, api, out, stored: prev });
      if (entry) {
        const fresh = loadManifest(paths.manifest); // keep other entries
        const next = withPrev(entry, prev, (rel) => existsSync(join(paths.app, rel)));
        fresh[key] = { ...fresh[key], [n]: next };
        saveManifest(paths.manifest, fresh);
        removeOld(paths.out, stemOf(cfg, n, key), [next.file, next.prev].filter(Boolean).map((f) => f.split('/').pop()));
      }
    } catch (e) {
      console.error(e.message);
      code = 1;
    }
  }
  return code;
}
