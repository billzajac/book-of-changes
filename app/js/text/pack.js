// The text pack in the browser: its identity (text/identity.js, shared with the Worker) and the core configuration.
import { PACK, journalStore } from './identity.js';
import { h } from '../core/ui.js';
import { configureNotes } from '../core/notes.js';
import { configureTrack } from '../core/track.js';
import { configureListen } from '../core/listen.js';
import { sayButton } from '../core/audio.js';
import { getLexicon, charLinks } from './data.js';

export { PACK, journalStore };

export const KIND_LABEL = {
  etymology: 'Etymology', gap: 'For English readers', history: 'History', wordplay: 'Wordplay',
  variant: 'Variant reading', wings: 'The Ten Wings', legge: 'Legge’s frame', translators: 'Translators',
  position: 'Line position', image: 'The images', pair: 'Paired opposites', practice: 'Practice',
};

/** Under the big character on its sheet: one play button per Mandarin reading in the lexicon. */
const charHead = (c, e) => (e.py?.length
  ? h('p', { class: 'say-row' }, h('span', { class: 'muted small', text: 'Hear it (Mandarin): ' }), e.py.map((py) => sayButton(py, c)))
  : null);

configureNotes({ kindLabel: KIND_LABEL, getLexicon, charLinks, charHead });
configureTrack({ app: PACK.app });
configureListen({ app: PACK.app });
