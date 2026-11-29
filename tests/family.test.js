// The family explanation (Trigrams page) and the map strip. The stroke rule 陽卦奇，陰卦偶 is checked for all 8
// trigrams against the same TRIGRAM_LINES and familyLine the household widget uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRIGRAM_LINES, TRIGRAMS, TRIGRAM_ORDER, familyLine, FAMILY_CLAUSES } from '../app/js/text/hexagram.js';
import { EXPLAIN, strokeCount } from '../app/js/text/explain-pages.js';
import { MAP_STEPS, mapStrip } from '../app/js/views/map-strip.js';
import { fakeBrowser, elements } from './core/helpers/fake-browser.js';

test('strokes: a firm line is 1, an open line 2; the parents are 3 and 6', () => {
  assert.deepEqual(strokeCount('乾'), { parts: [1, 1, 1], total: 3, odd: true });
  assert.deepEqual(strokeCount('坤'), { parts: [2, 2, 2], total: 6, odd: false });
  assert.deepEqual(strokeCount('震'), { parts: [1, 2, 2], total: 5, odd: true });
});

test('every son has 5 strokes (odd) and every daughter 4 (even): 陽卦奇，陰卦偶', () => {
  const kids = TRIGRAM_ORDER.filter((n) => n !== '乾' && n !== '坤');
  assert.equal(kids.length, 6);
  for (const n of kids) {
    const son = /son/.test(TRIGRAMS[n].family);
    const { total, odd } = strokeCount(n);
    assert.equal(total, son ? 5 : 4, n);
    assert.equal(odd, son, n);
    // The minority line rules: the line familyLine finds is the one of the other kind, and it is a son when firm.
    assert.equal(familyLine(n).parent === '乾', son, n);
  }
});

test('the three seekings put the different line at the bottom, middle, top, for sons and daughters', () => {
  const order = { eldest: 1, middle: 2, youngest: 3 };
  for (const n of TRIGRAM_ORDER.filter((x) => FAMILY_CLAUSES[x])) {
    const rank = order[TRIGRAMS[n].family.split(' ')[0]];
    assert.equal(familyLine(n).pos, rank, n);
  }
});

test('the family explanation carries the facts the brief names', () => {
  const x = EXPLAIN.family;
  const text = x.body.join('\n');
  for (const frag of ['陽卦多陰，陰卦多陽', '陽一君而二民', '陽卦奇，陰卦偶', '乾坤，其易之門邪', '1 + 2 + 2 = 5', 'one way to read'.replace('one', 'One'), 'from the bottom']) {
    assert.ok(text.toLowerCase().includes(frag.toLowerCase()), frag);
  }
  assert.ok(x.body.every((p) => p.split(/(?<=[.?!])\s+/).every((sent) => sent.split(/\s+/).length <= 30)), 'short sentences');
  assert.equal(x.more.href, '#/about?s=trigrams');
});

test('the map strip: four steps, one marked "you are here", each a link', () => {
  const b = fakeBrowser({ hash: '#/' });
  try {
    assert.equal(MAP_STEPS.length, 4);
    for (const step of [1, 2, 3, 4, 'cast', 'moment', 'moving', 'becomes']) {
      const nav = mapStrip(step);
      const links = elements(nav).filter((e) => e.tagName === 'A');
      assert.equal(links.length, 4, String(step));
      assert.ok(links.every((a) => /^#\/(about|how)\?s=[\w-]+$/.test(a.getAttribute('href'))), String(step));
      assert.equal(links.filter((a) => a.getAttribute('aria-current') === 'step').length, 1, String(step));
    }
    assert.equal(elements(mapStrip(null)).filter((e) => e.getAttribute?.('aria-current')).length, 0);
    const t = mapStrip('becomes', { from: 12, to: 11 }).textContent;
    assert.ok(t.includes('12') && t.includes('11') && t.includes('you are here'));
  } finally { b.restore(); }
});
