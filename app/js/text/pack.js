// The text pack in the browser: its identity (text/identity.js, shared with the Worker) and the core configuration.
import { PACK, journalStore } from './identity.js';
import { h } from '../core/ui.js';
import { configureNotes } from '../core/notes.js';
import { configureTrack } from '../core/track.js';
import { configureListen } from '../core/listen.js';
import { sayButton } from '../core/audio.js';
import { getLexicon, getText, getIndex, charLinks } from './data.js';
import { linkRefs, setHexNames } from './refs.js';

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

// Hexagram references in notes and character sheets become links (text/refs.js). A bare "(N)" links only after
// hexagram N's name, so the names load once here (both files are cached: most pages fetch them anyway).
configureNotes({ kindLabel: KIND_LABEL, getLexicon, charLinks, charHead, linkRefs });
if (typeof window !== 'undefined') {
  Promise.all([getText(), getIndex()])
    .then(([all, idx]) => setHexNames(all.map((t) => ({ n: t.n, zh: t.name, en: idx[t.n]?.en }))))
    .catch(() => setHexNames([])); // namesReady resolves either way; a bare "(N)" then stays plain
}
configureTrack({ app: PACK.app });
configureListen({ app: PACK.app });
