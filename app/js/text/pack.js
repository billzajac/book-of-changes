// The text pack in the browser: its identity (text/identity.js, shared with the Worker) and the core configuration.
import { PACK, journalStore } from './identity.js';
import { configureNotes } from '../core/notes.js';
import { configureTrack } from '../core/track.js';
import { getLexicon, charLinks } from './data.js';

export { PACK, journalStore };

export const KIND_LABEL = {
  etymology: 'Etymology', gap: 'For English readers', history: 'History', wordplay: 'Wordplay',
  variant: 'Variant reading', wings: 'The Ten Wings', legge: 'Legge’s frame', translators: 'Translators',
  position: 'Line position', image: 'The images', pair: 'Paired opposites', practice: 'Practice',
};

configureNotes({ kindLabel: KIND_LABEL, getLexicon, charLinks });
configureTrack({ app: PACK.app });
