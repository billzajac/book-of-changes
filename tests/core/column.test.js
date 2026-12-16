// core/column.js: the column model (lines, clauses, cells, where each mark goes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnModel, clauseUnits } from '../../app/js/core/column.js';

const shape = (lines) => lines.map((l) => l.map((cl) => cl.map((cell) => cell.before.join('') + cell.c + cell.after.join('')).join('')));

test('clauses end at their marks, and each mark joins the character before it', () => {
  assert.deepEqual(shape(columnModel('如是我聞。一時，佛在舍衛國')), [['如是我聞。', '一時，', '佛在舍衛國']]);
});

test('an opening mark joins the next character; a closing mark after a stop stays in the clause', () => {
  assert.deepEqual(shape(columnModel('佛言：「善哉！」須菩提')), [['佛言：', '「善哉！」', '須菩提']]);
  assert.deepEqual(shape(columnModel('名為《金剛》')), [['名為《金剛》']]);
});

test('line breaks start new lines; blank lines and leading marks are dropped', () => {
  assert.deepEqual(shape(columnModel('甲。\n\n」乙，丙')), [['甲。'], ['乙，', '丙']]);
  assert.deepEqual(columnModel(''), []);
});

test('at counts code points of the whole text, line breaks included', () => {
  const [[a], [b]] = columnModel('甲乙\n丙');
  assert.deepEqual(a.map((c) => c.at), [0, 1]);
  assert.deepEqual(b.map((c) => c.at), [3]);
  assert.equal(columnModel('𠀀甲')[0][0][1].at, 1);
});

test('clauseUnits counts characters and every mark but the last', () => {
  const [[one, two]] = columnModel('孤、寡，「善」');
  assert.equal(clauseUnits(one), 3);
  assert.equal(clauseUnits(two), 2);
});
