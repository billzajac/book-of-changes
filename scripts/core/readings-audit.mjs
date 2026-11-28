// The reading decisions a text needs before it is recorded (core script). A spoken character with more than one
// reading in the lexicon, or with an entry in the readings file's extra, needs a decision at every place it is
// spoken (validateReadings in listen-ssml.mjs refuses a recording without one). This lists those places, seeds a
// readings file from another text's file, and is the pack's listing command (readingsMain).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { passageChars } from '../../app/js/core/markup.js';
import { contextOf, isLexiconSyllable, needsDecision, readingOf } from './listen-ssml.mjs';

const USAGE = 'Usage: list-readings [--undecided | --all] | --seed <readings file of another text>';
const HEAD = '# N:seg:k\tch\tctx\treadings\tdecision (from)\tgloss\tsegment';

/**
 * Every place where a character needs a reading decision, in reading order:
 * { n, seg, k, ch, ctx, readings (the lexicon's), decision: { py, from } | null, gloss }.
 * glossOf(n, seg, k) gives the text's gloss of the character at that place, or null.
 */
export function auditReadings({ units, segmentsOf, lex, readings, glossOf = () => null }) {
  const rows = [];
  for (const n of units) {
    const segments = segmentsOf(n);
    for (const c of passageChars(segments)) {
      if (!needsDecision(c.ch, lex, readings)) continue;
      rows.push({
        n, seg: c.seg, k: c.k, ch: c.ch, ctx: contextOf(segments[c.seg], c.k),
        readings: [...(lex[c.ch]?.py ?? [])], decision: readingOf(n, c, readings), gloss: glossOf(n, c.seg, c.k) ?? null,
      });
    }
  }
  return rows;
}

/**
 * A readings file for this text, seeded from another text's file (`from`). It keeps `engine`, and keeps a
 * `chars` entry only when the character is spoken here, needs a decision here, and its reading is a lexicon
 * syllable of the character here. `extra` and `at` are about the other text's places, so they start empty.
 * `about` (the pack's words) says where the seed came from and that every entry needs a review.
 */
export function seedReadings({ from, units, segmentsOf, lex, about = '' }) {
  const engine = [...(from.engine ?? [])];
  const probe = { engine, chars: {}, extra: {}, at: {} };
  const chars = {};
  for (const n of units) {
    for (const c of passageChars(segmentsOf(n))) {
      if (Object.hasOwn(chars, c.ch)) continue;
      const py = from.chars?.[c.ch];
      if (py != null && needsDecision(c.ch, lex, probe) && isLexiconSyllable(lex, c.ch, py)) chars[c.ch] = py;
    }
  }
  return { _about: about, engine, chars, extra: {}, at: {} };
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const plural = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const cell = (s) => String(s ?? '-').replace(/\s+/g, ' ');

/** One tab-separated line: place, character, context, lexicon readings, decision (from), gloss, the whole segment. */
const lineOf = (r, segment) => [`${r.n}:${r.seg}:${r.k}`, r.ch, r.ctx, r.readings.join(' '),
  r.decision ? `${r.decision.py} (${r.decision.from})` : '-', cell(r.gloss), cell(segment)].join('\t');

/**
 * The listing command. argv: [--undecided (the default) | --all] lists the places with no decision, or every
 * place that needs one, grouped by character (in order of first use), then in reading order. --seed <file>
 * writes cfg.readings from another text's readings file, only when cfg.readings does not exist.
 * cfg: { units, segmentsOf, readings (URL), lexicon (URL), glossOf }. Returns the exit code.
 */
export function readingsMain(argv, cfg, { about = '' } = {}) {
  const args = argv.slice(2);
  const target = fileURLToPath(cfg.readings);
  const lex = readJson(cfg.lexicon);
  const si = args.indexOf('--seed');
  if (si >= 0) {
    const from = args[si + 1];
    if (!from || from.startsWith('--')) { console.error(USAGE); return 2; }
    if (existsSync(target)) { console.error(`${target} exists; not overwritten. Edit it, or move it away to seed it again.`); return 1; }
    const seed = seedReadings({ from: readJson(from), units: cfg.units, segmentsOf: cfg.segmentsOf, lex, about });
    writeFileSync(target, `${JSON.stringify(seed, null, 2)}\n`);
    const rows = auditReadings({ units: cfg.units, segmentsOf: cfg.segmentsOf, lex, readings: seed });
    const need = new Set(rows.map((r) => r.ch)).size;
    const kept = Object.keys(seed.chars).length;
    const open = rows.filter((r) => !r.decision).length;
    console.log(`wrote ${target}`);
    console.log(`seeded ${kept} of ${need} characters that need a decision; ${need - kept} ${need - kept === 1 ? 'has' : 'have'} none yet (${plural(open, 'place', 'places')})`);
    return 0;
  }
  if (!existsSync(target)) { console.error(`${target} does not exist; seed it with --seed <file>`); return 1; }
  const all = args.includes('--all');
  const rows = auditReadings({ units: cfg.units, segmentsOf: cfg.segmentsOf, lex, readings: readJson(target), glossOf: cfg.glossOf });
  const shown = all ? rows : rows.filter((r) => !r.decision);
  const group = new Map();
  for (const r of shown) if (!group.has(r.ch)) group.set(r.ch, group.size);
  const sorted = shown.map((r, i) => [r, i]).sort(([a, i], [b, j]) => group.get(a.ch) - group.get(b.ch) || i - j).map(([r]) => r);
  console.log(HEAD);
  for (const r of sorted) console.log(lineOf(r, cfg.segmentsOf(r.n)[r.seg]));
  console.log(`# ${plural(sorted.length, 'place', 'places')}, ${plural(group.size, 'character', 'characters')}${all ? '' : ' with no decision'}`);
  return 0;
}
