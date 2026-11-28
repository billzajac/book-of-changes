// The reading decisions a recording needs (scripts/core/readings-audit.mjs): the audit rows, the seed from
// another text's readings file, and the listing command that prints them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { auditReadings, seedReadings, readingsMain } from '../../scripts/core/readings-audit.mjs';
import { capture, listenApp } from './helpers/listen.js';

const LEX = { 見: { py: ['jiàn', 'xiàn'] }, 龍: { py: ['lóng'] }, 一: { py: ['yī', 'yí'] }, 長: { py: ['cháng', 'zhǎng'] }, 沒: { py: ['méi'] } };

test('auditReadings lists each multi-reading character with place, context, readings, decision, and gloss', () => {
  const segs = { 1: ['見龍一見，沒'], 2: ['長'] };
  const readings = { engine: ['一'], chars: { 見: 'jian4' }, extra: { 沒: { py: 'mo4', why: 'test' } }, at: { '1:0:3': { ch: '見', py: 'xian4', ctx: '一見' } } };
  const rows = auditReadings({ units: [1, 2], segmentsOf: (n) => segs[n], lex: LEX, readings, glossOf: (n, seg, k) => (n === 2 ? null : `gloss ${n}:${seg}:${k}`) });
  assert.deepEqual(rows, [
    { n: 1, seg: 0, k: 0, ch: '見', ctx: '見龍一見，', readings: ['jiàn', 'xiàn'], decision: { py: 'jian4', from: 'chars' }, gloss: 'gloss 1:0:0' },
    { n: 1, seg: 0, k: 3, ch: '見', ctx: '見龍一見，沒', readings: ['jiàn', 'xiàn'], decision: { py: 'xian4', from: 'at' }, gloss: 'gloss 1:0:3' },
    { n: 1, seg: 0, k: 5, ch: '沒', ctx: '龍一見，沒', readings: ['méi'], decision: { py: 'mo4', from: 'extra' }, gloss: 'gloss 1:0:5' },
    { n: 2, seg: 0, k: 0, ch: '長', ctx: '長', readings: ['cháng', 'zhǎng'], decision: null, gloss: null },
  ]);
  assert.equal(auditReadings({ units: [2], segmentsOf: (n) => segs[n], lex: LEX, readings }).at(0).gloss, null, 'no glossOf: no gloss');
});

test('seedReadings keeps engine and only the chars this text needs', () => {
  const from = {
    engine: ['一', '不'],
    chars: { 長: 'zhang3', 見: 'xian4', 龍: 'long2', 行: 'heng2', 樂: 'le4', 中: 'zhōng' },
    extra: { 沒: { py: 'mo4', why: 'another text' } },
    at: { '2:0:1': { ch: '惡', py: 'e4', ctx: '斯惡已' } },
  };
  const lex = { ...LEX, 行: { py: ['xíng', 'háng'] }, 樂: { py: ['lè', 'yuè'] }, 中: { py: ['zhōng', 'zhòng'] } };
  const segs = { 1: ['見龍行中沒'], 2: ['長'] };
  const seed = seedReadings({ from, units: [1, 2], segmentsOf: (n) => segs[n], lex, about: 'seeded for a test' });
  // 見 and 長: spoken, two readings, a lexicon syllable. 龍: one reading. 行: heng is not a reading of 行 here.
  // 樂: not spoken. 中: not numbered pinyin. extra and at belong to the other text's places: never kept.
  assert.deepEqual(seed, { _about: 'seeded for a test', engine: ['一', '不'], chars: { 見: 'xian4', 長: 'zhang3' }, extra: {}, at: {} });
  assert.deepEqual(Object.keys(seed), ['_about', 'engine', 'chars', 'extra', 'at']);
});

/** A test app with two units for the listing: 見 twice in unit 1 (one decided by an at entry), 長, and 見長. */
function listingApp() {
  const t = listenApp({
    segs: { 1: ['見龍見', '長'], 2: ['見長'] },
    lexicon: { 見: { py: ['jiàn', 'xiàn'] }, 龍: { py: ['lóng'] }, 長: { py: ['cháng', 'zhǎng'] } },
    readings: { engine: [], chars: {}, extra: {}, at: { '1:0:2': { ch: '見', py: 'xian4', ctx: '龍見' } } },
  });
  t.cfg.glossOf = (n, seg, k) => `g${n}.${seg}.${k}`;
  return t;
}
const HEAD = '# N:seg:k\tch\tctx\treadings\tdecision (from)\tgloss\tsegment';

test('readingsMain lists the places with no decision by default, grouped by character', async () => {
  const t = listingApp();
  try {
    for (const argv of [['node', 'x'], ['node', 'x', '--undecided']]) {
      const { result, out } = await capture(() => readingsMain(argv, t.cfg));
      assert.equal(result, 0);
      assert.deepEqual(out, [
        HEAD,
        '1:0:0\t見\t見龍見\tjiàn xiàn\t-\tg1.0.0\t見龍見',
        '2:0:0\t見\t見長\tjiàn xiàn\t-\tg2.0.0\t見長',
        '1:1:0\t長\t長\tcháng zhǎng\t-\tg1.1.0\t長',
        '2:0:1\t長\t見長\tcháng zhǎng\t-\tg2.0.1\t見長',
        '# 4 places, 2 characters with no decision',
      ]);
    }
  } finally { t.done(); }
});
test('readingsMain --all lists every place that needs a decision, with the decision and where it comes from', async () => {
  const t = listingApp();
  try {
    const { result, out } = await capture(() => readingsMain(['node', 'x', '--all'], t.cfg));
    assert.equal(result, 0);
    assert.deepEqual(out, [
      HEAD,
      '1:0:0\t見\t見龍見\tjiàn xiàn\t-\tg1.0.0\t見龍見',
      '1:0:2\t見\t見龍見\tjiàn xiàn\txian4 (at)\tg1.0.2\t見龍見',
      '2:0:0\t見\t見長\tjiàn xiàn\t-\tg2.0.0\t見長',
      '1:1:0\t長\t長\tcháng zhǎng\t-\tg1.1.0\t長',
      '2:0:1\t長\t見長\tcháng zhǎng\t-\tg2.0.1\t見長',
      '# 5 places, 2 characters',
    ]);
  } finally { t.done(); }
});
test('readingsMain --seed writes the readings file only when it does not exist', async () => {
  const t = listingApp();
  try {
    const from = join(t.dir, 'from.json');
    writeFileSync(from, JSON.stringify({ engine: ['一'], chars: { 見: 'jian4', 道: 'dao4' }, extra: {}, at: {} }));
    const target = join(t.dir, 'seeded.json');
    t.cfg.readings = pathToFileURL(target);
    const { result, out } = await capture(() => readingsMain(['node', 'x', '--seed', from], t.cfg, { about: 'seeded for a test' }));
    assert.equal(result, 0, out.join('\n'));
    assert.deepEqual(JSON.parse(readFileSync(target, 'utf8')), { _about: 'seeded for a test', engine: ['一'], chars: { 見: 'jian4' }, extra: {}, at: {} });
    assert.match(out.join('\n'), /seeded 1 of 2 characters that need a decision; 1 has none yet/);
    writeFileSync(target, '{"kept": true}');
    const again = await capture(() => readingsMain(['node', 'x', '--seed', from], t.cfg, { about: 'x' }));
    assert.equal(again.result, 1);
    assert.match(again.out.join('\n'), /exists; not overwritten/);
    assert.equal(readFileSync(target, 'utf8'), '{"kept": true}');
    assert.equal(existsSync(from), true);
  } finally { t.done(); }
});
test('readingsMain needs a readings file and a source for --seed', async () => {
  const t = listingApp();
  try {
    t.cfg.readings = pathToFileURL(join(t.dir, 'missing.json'));
    const a = await capture(() => readingsMain(['node', 'x'], t.cfg));
    assert.equal(a.result, 1);
    assert.match(a.out.join('\n'), /missing\.json does not exist; seed it with --seed <file>/);
    const b = await capture(() => readingsMain(['node', 'x', '--seed'], t.cfg));
    assert.equal(b.result, 2);
    assert.match(b.out.join('\n'), /Usage/);
  } finally { t.done(); }
});
