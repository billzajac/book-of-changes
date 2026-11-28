// The trigrams page (app/js/views/trigrams.js): the octagons tell a screen reader what their labels show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trigramsContent } from '../app/js/views/trigrams.js';
import { h } from '../app/js/core/ui.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

test('each octagon describes its labels in the mode shown, and again when the mode changes', () => {
  const b = fakeBrowser({ hash: '#/trigrams' });
  try {
    const page = h('section', {}, ...trigramsContent('h1'));
    b.document.body.append(page);
    const octs = () => elements(page).filter((e) => e.tagName === 'SVG' && e.getAttribute('class') === 'bagua').map((e) => e.getAttribute('aria-label'));
    const [earlier, later] = octs();
    assert.match(earlier, /^Earlier Heaven \(先天\)\. Labels by name: south 乾 qián, south-east 兌 duì, /);
    assert.match(later, /^Later Heaven \(後天\)\. Labels by name: south 離 lí, /);
    elements(page).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Family').click();
    assert.equal(octs()[0], 'Earlier Heaven (先天). Labels by family: south father, south-east youngest daughter, east middle daughter, north-east eldest son, north mother, north-west youngest son, west middle son, south-west eldest daughter.');
    elements(page).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Season').click();
    assert.match(octs()[1], /^Later Heaven \(後天\)\. Labels by season: south summer, .*east spring, /);
    elements(page).find((e) => e.tagName === 'BUTTON' && e.textContent === 'Image').click();
    assert.match(octs()[0], /Labels by image: south 天 sky, /);
  } finally { b.restore(); }
});
