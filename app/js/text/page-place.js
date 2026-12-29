// The place on a page (About, How) that an address names ("#/about?s=why"): the element with that id, else the heading
// whose words make that slug ("who-read-it"). The search index links to both (scripts/page-docs.mjs). No imports.

export const slugOf = (title) => String(title).toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function placeOn(root, name, prefix = '') {
  return root.querySelector(`#${CSS.escape(prefix + name)}`)
    || [...root.querySelectorAll('h1, h2, h3, h4')].find((el) => slugOf(el.textContent) === name) || null;
}
