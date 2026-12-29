// The place on a page (About, How) that an address names ("#/about?s=why"): the element with that id, else the heading
// whose words make that slug ("who-read-it"). The search index links to both (scripts/page-docs.mjs). No imports.

export const slugOf = (title) => String(title).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function placeOn(root, name, prefix = '') {
  return root.querySelector(`#${CSS.escape(prefix + name)}`)
    || [...root.querySelectorAll('h1, h2, h3, h4')].find((el) => slugOf(el.textContent) === name) || null;
}

/** Open a place that is folded: a <details>, or a row whose button shows its text. Call it as the page is built. */
export function reveal(el) {
  if (el?.matches('details')) el.open = true;
  else if (el?.matches('[data-title]')) el.querySelector('[aria-expanded="false"]')?.click();
}

/** Move the focus to a place, so a screen reader and the Tab key go on from there. Returns the place. */
export function focusOn(el) {
  if (!el) return null;
  const at = el.matches('details') ? el.querySelector('summary') : el;
  if (!at.matches('a, button, summary')) at.tabIndex = -1;
  at.focus({ preventScroll: true });
  return el;
}
