// A sheet that an address names (a search result): a character's story over its hexagram (#/h/N?c=井), or a "why?"
// sheet over About or How (?why=ID).
import { openChar } from '../core/notes.js';
import { restoring } from '../core/trail.js';
import { getLexicon } from '../text/data.js';
import { EXPLAIN, openExplain } from '../text/explain.js';

/**
 * Open it once the router has put the page (node) in: in a timer, as scrollSoon. The address loses its query first, so
 * Back or a reload does not open the sheet again. Nothing happens when the reader has moved on meanwhile.
 */
function whenShown(node, live, open) {
  const { hash } = location;
  setTimeout(() => {
    if (!live() || !node.isConnected || location.hash !== hash || restoring()) return;
    const plain = hash.split('?')[0];
    history.replaceState(history.state, '', plain);
    open(() => live() && node.isConnected && location.hash === plain);
  }, 0);
}

/** A character the lexicon does not hold opens nothing. */
export function openLinkedChar(node, c, live) {
  whenShown(node, live, async (still) => {
    const lex = await getLexicon().catch(() => null);
    if (lex && Object.hasOwn(lex, c) && still()) openChar(c, null, {});
  });
}

export function openLinkedWhy(node, key, live) {
  if (Object.hasOwn(EXPLAIN, key)) whenShown(node, live, () => openExplain(key));
}
