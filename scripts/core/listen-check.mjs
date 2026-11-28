// Check the Listen recordings (core script): each manifest entry matches its unit's text and readings, its
// timings make sense, its MP3 exists and hashes to its name, and no MP3 is left that no entry names.
// The pack's CLI calls listenCheckMain(process.argv, cfg); with --all every unit needs a recording.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path';
import { passageChars, seqHash } from '../../app/js/core/markup.js';
import { resolveReading, buildSsml, sourceHash, validateReadings, validateGlobalReadings } from './listen-ssml.mjs';
import { enSource, enSourceHash, hasLines } from './listen-en.mjs';

/** English word starts closer than this (s) are an error. */
export const MIN_EN_GAP = 0.03;

/**
 * The timing rules of one entry ({ n, t, end }), as error strings: t has n times and count is n, t starts at 0
 * or later and increases, end is after the last time, and (minGap) no two times are closer than minGap s.
 * listen-build runs them on a new take before it writes anything, so it never writes what this check refuses.
 */
export function timingErrors(label, e, count, unit, { minGap = 0 } = {}) {
  const errs = [];
  if (e.t.length !== e.n) errs.push(`${label}: t has ${e.t.length} times, but n is ${e.n}.`);
  else if (e.n !== count) errs.push(`${label}: n is ${e.n} and t has ${e.t.length} times, but the text has ${count} ${unit}.`);
  if (e.t.length && !(e.t[0] >= 0)) errs.push(`${label}: the first time (${e.t[0]}) is before 0.`);
  for (let i = 1; i < e.t.length; i++) {
    if (!(e.t[i] > e.t[i - 1])) { errs.push(`${label}: t does not increase at mark ${i}.`); break; }
  }
  if (e.t.length && !(e.end > e.t[e.t.length - 1])) errs.push(`${label}: end (${e.end}) is not after the last mark (${e.t[e.t.length - 1]}).`);
  // listen-build spreads close starts (spreadTimes): two words must not light at once.
  for (let i = 1; minGap && i < e.t.length; i++) {
    const d = e.t[i] - e.t[i - 1];
    if (d < minGap) { errs.push(`${label}: words ${i - 1} and ${i} start ${Number(d.toFixed(3))} s apart (under ${minGap} s).`); break; }
  }
  return errs;
}

/** The 8 hex digits in a recording's name (<stem>.<h8>.mp3), or null. */
const nameHash = (file) => /\.([0-9a-f]{8})\.mp3$/.exec(file)?.[1] ?? null;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Return a list of error strings; an empty list means the recordings are good.
 * `mp3s` holds the file basenames in outDir; `exists(rel)` and `hashOf(rel)` (SHA-256 hex) take app-relative paths.
 * `units` lists the unit numbers; with `requireAll`, each needs a `zh` entry, and each with English an `en` entry.
 * `sectionsOf(n)` gives unit n's English sections (or null) and `ipa` the romanized-word table; both are used only
 * for `en` entries. `who(n)` names a unit in messages.
 */
export function checkListen({ manifest, units = [], segmentsOf, pauseAfter, sectionsOf, ipa = {}, readings, lex, exists, hashOf, mp3s = [], who = (n) => `unit ${n}`, outDir = 'audio/listen', manifestName = 'listen.json', requireAll = false }) {
  const Who = (n) => cap(who(n));
  const global = validateGlobalReadings(readings, lex);
  const errs = [...global];
  const named = new Set();
  // A named file must exist, and its bytes must hash to its name.
  const checkFile = (n, what, file) => {
    named.add(basename(file));
    if (!exists(file)) { errs.push(`${Who(n)}: ${what} ${file} does not exist.`); return; }
    const want = nameHash(file);
    const got = hashOf(file)?.slice(0, 8);
    if (got !== want) errs.push(`${Who(n)}: ${file} hashes to ${got}, not the ${want} in its name.`);
  };
  const checkFiles = (n, e) => {
    checkFile(n, 'file', e.file);
    if (e.prev != null) checkFile(n, 'prev', e.prev);
  };
  if (requireAll) {
    for (const n of units) {
      if (!manifest.zh?.[n]) errs.push(`${Who(n)} has no Chinese recording. Run \`npm run audio -- ${n}\`.`);
      if (hasLines(sectionsOf?.(n)) && !manifest.en?.[n]) errs.push(`${Who(n)} has no English recording. Run \`npm run audio -- --en ${n}\`.`);
    }
  }
  // The timing rules (timingErrors), then the files.
  const checkEntry = (label, n, e, count, unit, minGap) => {
    errs.push(...timingErrors(label, e, count, unit, { minGap }));
    checkFiles(n, e);
  };
  // seq: the hash of what was recorded, which the page compares with its own cells before it lights them.
  const checkSeq = (label, e, list, unit, arg) => {
    if (e.seq !== seqHash(list)) errs.push(`${label}: seq is missing or does not match the recorded ${unit}. Run \`npm run audio -- ${arg}\` (an up-to-date recording gets only its seq; no API call).`);
  };
  for (const [key, e] of Object.entries(manifest.zh ?? {})) {
    const n = Number(key);
    if (!units.includes(n)) { errs.push(`${Who(n)} is in ${manifestName} but is not a unit. Run \`npm run audio -- --drop ${n}\`.`); continue; }
    const segments = segmentsOf(n);
    const bad = validateReadings(n, segments, readings, lex, { who: who(n) });
    errs.push(...bad);
    if (!bad.length && !global.length) {
      let src = null;
      try {
        src = sourceHash(buildSsml(segments, (c) => resolveReading(n, c, readings), { pauseAfter }));
      } catch (err) {
        errs.push(`${Who(n)}: ${err.message}`);
      }
      if (src != null && e.src !== src) errs.push(`${Who(n)} text or readings changed after the recording. Run \`npm run audio -- ${n}\`, or \`npm run audio -- --drop ${n}\`.`);
      else if (src != null) checkSeq(Who(n), e, passageChars(segments).map((c) => c.ch), 'characters', n);
    }
    checkEntry(Who(n), n, e, passageChars(segments).length, 'characters');
  }
  for (const [key, e] of Object.entries(manifest.en ?? {})) {
    const n = Number(key);
    const label = `${Who(n)} English`;
    if (!units.includes(n)) { errs.push(`${label} is in ${manifestName} but is not a unit. Run \`npm run audio -- --en --drop ${n}\`.`); continue; }
    const sections = sectionsOf?.(n);
    if (!hasLines(sections)) { errs.push(`${label}: the unit has no rendering.`); checkFiles(n, e); continue; }
    const source = enSource(sections, ipa);
    if (e.src !== enSourceHash(source)) {
      errs.push(`${label} changed after the recording. Run \`npm run audio -- --en ${n}\`, or \`npm run audio -- --en --drop ${n}\`.`);
    } else checkSeq(label, e, source.words, 'words', `--en ${n}`);
    checkEntry(label, n, e, source.count, 'words', MIN_EN_GAP);
  }
  for (const f of mp3s) if (!named.has(f)) errs.push(`${outDir}/${f} is not named by any entry in ${manifestName}.`);
  return errs;
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/**
 * The check command: prints `no recordings` (no manifest), or each error and `audio check: <n> error(s)`, or
 * `audio check: ok`. argv may hold --all: then every unit needs a recording, and a missing manifest is an error.
 * Returns the exit code.
 */
export function listenCheckMain(argv, cfg) {
  const requireAll = argv.slice(2).includes('--all');
  const app = fileURLToPath(cfg.app);
  const file = join(app, cfg.manifest);
  const has = existsSync(file);
  if (!has && !requireAll) { console.log('no recordings'); return 0; }
  const dir = join(app, cfg.outDir);
  const errs = checkListen({
    manifest: has ? readJson(file) : { zh: {}, en: {} },
    units: cfg.units,
    segmentsOf: cfg.segmentsOf,
    pauseAfter: cfg.pauseAfter,
    sectionsOf: cfg.sectionsOf,
    ipa: cfg.ipa && existsSync(cfg.ipa) ? readJson(cfg.ipa) : {},
    readings: readJson(cfg.readings),
    lex: readJson(cfg.lexicon),
    exists: (rel) => existsSync(join(app, rel)),
    hashOf: (rel) => createHash('sha256').update(readFileSync(join(app, rel))).digest('hex'),
    mp3s: existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mp3')) : [],
    who: cfg.who,
    outDir: cfg.outDir,
    manifestName: basename(cfg.manifest),
    requireAll,
  });
  for (const e of errs) console.error(e);
  console.log(errs.length ? `audio check: ${errs.length} error(s)` : 'audio check: ok');
  return errs.length ? 1 : 0;
}
