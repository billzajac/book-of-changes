import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writer } from '../../app/js/core/brush.js';

// A fake panel: write() takes `ms`, logs, and resolves false when a newer write() on it started (as brushPanel does).
function panel(name, log, ms = 20) {
  let running = 0;
  return {
    hide: () => log.push(`hide ${name}`),
    write: async () => {
      const run = ++running;
      log.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      if (run !== running) return false;
      log.push(`end ${name}`);
      return true;
    },
  };
}

test('writer hides every panel first, then writes them one after another', async () => {
  const log = [];
  await writer([panel('a', log), panel('b', log)])();
  assert.deepEqual(log, ['hide a', 'hide b', 'start a', 'end a', 'start b', 'end b']);
});

test('a second call stops the first: the panels never write at the same time', async () => {
  const log = [];
  const run = writer([panel('a', log), panel('b', log)]);
  const first = run();
  await new Promise((r) => setTimeout(r, 5)); // the first call is writing a
  const second = run();
  await Promise.all([first, second]);
  // The first call's a is stopped and the first call ends: b is written once, by the second call, after a.
  assert.deepEqual(log.filter((x) => x.includes(' b')), ['hide b', 'hide b', 'start b', 'end b']);
  assert.ok(log.lastIndexOf('end a') < log.indexOf('start b'));
});
