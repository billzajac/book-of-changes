// The reading decisions the Listen recordings need (scripts/core/readings-audit.mjs). Each line is one place of
// a character with more than one reading: N:seg:k, the character, its context, the lexicon readings, the decision
// so far (and where it comes from), the gloss at that place, and the whole segment. Segment 0 is the judgment,
// 1 the image, 2 + 2i the label of line i (counted from 0), 3 + 2i its text. Lines are grouped by character.
// Usage: node scripts/list-readings.mjs [--undecided (the default) | --all] | --seed <readings file>
import { readingsMain } from './core/readings-audit.mjs';
import cfg, { glossOf } from './listen-config.mjs';

const about = 'Reading decisions for the Listen recordings. Seeded from the Tao app (scripts/audio-readings.json there): '
  + 'chars keeps only characters spoken here with more than one reading, where the Tao reading is a lexicon syllable '
  + 'of the character. Review every entry against the glosses with node scripts/list-readings.mjs --all.';

process.exitCode = readingsMain(process.argv, { ...cfg, glossOf }, { about });
