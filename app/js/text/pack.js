// The text pack's identity: what the core needs to know about this text.
import { makeJournal } from '../core/journal.js';
import { configureNotes } from '../core/notes.js';
import { configureTrack } from '../core/track.js';
import { getLexicon, charLinks } from './data.js';

export const PACK = {
  app: 'changes',
  title: 'Book of Changes',
  zh: '易經',
  units: 64,
  unitName: 'hexagram',
};

export const KIND_LABEL = {
  etymology: 'Etymology', gap: 'For English readers', history: 'History', wordplay: 'Wordplay',
  variant: 'Variant reading', wings: 'The Ten Wings', legge: 'Legge’s frame', translators: 'Translators',
  position: 'Line position', image: 'The images', pair: 'Paired opposites', practice: 'Practice',
};

const isUnit = (n) => Number.isInteger(n) && n >= 1 && n <= PACK.units;
/** A draw from an imported file: keep only fields of the right shape, so no page can break on it. */
function sanitizeDraw(d) {
  if (!(Array.isArray(d.values) && d.values.length === 6 && d.values.every((v) => [6, 7, 8, 9].includes(v)))) delete d.values;
  if (d.relating != null && !isUnit(d.relating)) delete d.relating;
  if (!(Array.isArray(d.moving) && d.moving.every((p) => Number.isInteger(p) && p >= 1 && p <= 6))) delete d.moving;
  if (!['yarrow', 'coins'].includes(d.method)) delete d.method;
  return d;
}
export const journalStore = makeJournal({ app: PACK.app, isUnit, sanitizeDraw });

configureNotes({ kindLabel: KIND_LABEL, getLexicon, charLinks });
configureTrack({ app: PACK.app });
