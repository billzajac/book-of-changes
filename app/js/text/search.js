// The words of the search page for the Book of Changes, with no DOM (tests/search-docs.test.js reads them).
// The document types are the ones scripts/build-search.mjs writes.

/** The label above each result, by document type. */
export const LABEL = {
  hexagram: 'Hexagram', line: 'Line', note: 'Note', lens: 'Reflection', question: 'Question to sit with',
  reading: 'How translators split', translator: 'Translator',
  char: 'Character story', legge: 'Legge, 1882 (from a scan)', page: 'About this book', how: 'How a cast works',
  'zh-judgment': 'Judgment in Chinese', 'zh-image': 'Image in Chinese', 'zh-line': 'Line in Chinese',
};

/** The filter pills: [key, label, document types or null for all]. The key is what analytics counts. */
export const FILTERS = [
  ['all', 'All', null],
  ['text', 'The text', ['hexagram', 'line', 'zh-judgment', 'zh-image', 'zh-line']],
  ['notes', 'Notes', ['note', 'char']],
  ['reflect', 'Reflections', ['lens', 'question']],
  ['tr', 'Translators', ['reading', 'translator', 'legge']],
];

/** Shown under the box until the reader types. tests/search-docs.test.js proves each finds a result. */
export const SUGGEST = ['waiting', 'holding back', 'family', 'crossing the great river', 'the dragon', 'frost', 'holding steady', 'Legge'];

export const INTRO = 'Search by idea, not only by word. It looks through the Chinese text, the renderings, notes, character stories, reflections, questions, translators, and the About pages. Everything runs on this device.';

/**
 * Where a result link leads: a line, in English or Chinese, opens at its line (#/h/N?l=P); a character story opens over
 * its hexagram (?c=); Legge opens unfolded (?t=legge); a part of About or How, or a why? sheet, is its own address (its key); the rest
 * open the hexagram.
 */
export const resultHref = (d) => (['page', 'how'].includes(d.type) ? `#/${d.key}`
  : d.type === 'char' ? `#/h/${d.units[0]}?c=${encodeURIComponent(d.key)}`
  : d.type === 'legge' ? `#/h/${d.units[0]}?t=legge`
  : d.type === 'line' || d.type === 'zh-line' ? `#/h/${d.units[0]}?l=${d.key[1]}` : `#/h/${d.units[0]}`);
