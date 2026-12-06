// The analytics events: what the pages send must be what the Worker accepts (worker/pack.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EVENTS } from '../worker/pack.js';

const js = new URL('../app/js/', import.meta.url);
function sentNames() {
  const names = new Set();
  for (const f of readdirSync(js, { recursive: true })) {
    if (!String(f).endsWith('.js')) continue;
    for (const m of readFileSync(new URL(String(f), js), 'utf8').matchAll(/\btrack\(\s*'([\w-]+)'/g)) names.add(m[1]);
  }
  return names;
}

test('every event the client sends is allowed by the Worker', () => {
  const sent = sentNames();
  for (const ev of ['cast', 'journal-save', 'journal-export', 'journal-import']) assert.ok(sent.has(ev), `the pages send ${ev}`);
  for (const ev of sent) assert.ok(EVENTS.includes(ev), `${ev} is in EVENTS`);
});

test('the event list is the documented one', () => {
  assert.equal(new Set(EVENTS).size, EVENTS.length, 'no duplicates');
  assert.deepEqual([...EVENTS].sort(), ['cast', 'install', 'journal-export', 'journal-filter', 'journal-import', 'journal-save', 'journal-search', 'listen', 'say', 'search', 'share', 'sync-delete', 'sync-off', 'sync-on', 'sync-signin', 'view']);
});
