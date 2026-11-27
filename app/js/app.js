// Entry: app state and routes for the Book of Changes.
import { toast } from './core/ui.js';
import { startRouter, registerServiceWorker } from './core/router.js';
import { trackView } from './core/track.js';
import { journalStore } from './text/pack.js';
import { castView } from './views/cast.js';
import { hexagramView } from './views/hexagram.js';
import { browseView } from './views/browse.js';
import { trigramsView } from './views/trigrams.js';
import { journalView } from './views/journal.js';
import { aboutView } from './views/about.js';
import { howView } from './views/how.js';

export const state = {
  journal: journalStore.load(),
  persist() {
    // Merge with storage first: another tab may have saved since this tab loaded.
    state.journal = journalStore.merge(state.journal, journalStore.load());
    const r = journalStore.save(state.journal);
    if (!r.ok) toast(`Could not save: ${r.error}. Export your journal now.`, { warn: true, ms: 8000 });
    return r.ok;
  },
};

addEventListener('storage', (e) => { if (e.key === journalStore.KEY) state.journal = journalStore.load(); });

startRouter([
  [/^#?\/?$/, () => castView(), 'cast'],
  [/^#\/h\/(\d{1,2})(?:\?d=([\w-]+))?$/, (m) => hexagramView(Number(m[1]), m[2]), null],
  [/^#\/browse(?:\?v=(\w+))?$/, (m) => browseView(m[1]), 'browse'],
  [/^#\/trigrams$/, () => trigramsView(), 'browse'],
  [/^#\/journal$/, () => journalView(), 'journal'],
  [/^#\/about(?:\?s=([\w-]+))?$/, (m) => aboutView(m[1]), 'about'],
  [/^#\/how$/, () => howView(), 'about'],
]);
trackView(location.hash);
addEventListener('hashchange', () => trackView(location.hash));
registerServiceWorker();
