// The Listen recordings of the Book of Changes: what the core scripts (scripts/core/listen-*.mjs,
// readings-audit.mjs) read, record, and check. One recording per hexagram per language: the Chinese of
// text.json (listenSegments) and the English renderings of the hexagram files (listenSections).
// Google Cloud: the gcloud configuration `tao` (project tao-of-power, the same project as the Tao app), never
// the default configuration; every request sends x-goog-user-project: tao-of-power.
import { readFileSync, existsSync } from 'node:fs';
import { listenSegments, listenSections, zhPauseAfter } from '../app/js/text/sections.js';

const app = new URL('../app/', import.meta.url);
const read = (u) => JSON.parse(readFileSync(u, 'utf8'));
const text = read(new URL('data/text.json', app));

const files = new Map();
/** The hexagram file n, or null while it is not written. */
const hexagram = (n) => {
  if (!files.has(n)) {
    const u = new URL(`data/hexagrams/${String(n).padStart(2, '0')}.json`, app);
    files.set(n, existsSync(u) ? read(u) : null);
  }
  return files.get(n);
};
const entry = (n) => {
  const t = text[n - 1];
  if (t?.n !== n) throw new Error(`hexagram ${n}: not in text.json`);
  return t;
};

export default {
  app,
  units: text.map((t) => t.n),
  who: (n) => `hexagram ${n}`,
  segmentsOf: (n) => listenSegments(entry(n)),
  pauseAfter: zhPauseAfter,
  sectionsOf: (n) => listenSections(hexagram(n)),
  readings: new URL('audio-readings.json', import.meta.url),
  ipa: new URL('audio-en-lexicon.json', import.meta.url),
  lexicon: new URL('data/lexicon.json', app),
  manifest: 'data/listen.json',
  outDir: 'audio/listen',
  gcloud: { configuration: 'tao', project: 'tao-of-power' },
};

/**
 * The gloss of the character at code point k of Chinese segment seg of hexagram n, or null. The judgment
 * (seg 0) and each line text (seg 3 + 2i) carry glosses; the image and the line labels do not.
 */
export function glossOf(n, seg, k) {
  const h = hexagram(n);
  const gloss = seg === 0 ? h?.judgment?.gloss : seg >= 3 && seg % 2 === 1 ? h?.lines?.[(seg - 3) / 2]?.gloss : null;
  return gloss?.[k] ?? null;
}
