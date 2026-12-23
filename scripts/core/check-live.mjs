// After a deploy: does the live site send the very bytes of this release? The service worker refuses any other
// (SUMS in app/sw.js), so a proxy setting that edits files would stop every update without a word. Old files are
// normal for some minutes, so those that differ are asked for again, for up to four minutes.
// Usage: node scripts/core/check-live.mjs https://the.site/
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const site = process.argv[2];
if (!site) { console.error('usage: check-live.mjs <site address>'); process.exit(2); }
const block = readFileSync(new URL('../../app/sw.js', import.meta.url), 'utf8').match(/\/\/ <precache>[\s\S]*?\/\/ <\/precache>/)[0];
const { FILES, SUMS } = new Function(`${block}\nreturn { FILES, SUMS };`)();

const end = Date.now() + 240000;
async function differs(i) {
  if (Date.now() > end) return true;
  try {
    const res = await fetch(new URL(FILES[i], site), { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    return !res.ok || createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('base64') !== SUMS[i];
  } catch { return true; }
}

let left = FILES.map((_, i) => i);
for (;;) {
  const queue = [...left], bad = [];
  await Promise.all(Array.from({ length: 12 }, async () => { while (queue.length) { const i = queue.shift(); if (await differs(i)) bad.push(i); } }));
  left = bad;
  if (!left.length || Date.now() > end) break;
  await new Promise((done) => setTimeout(done, 5000));
}
if (left.length) {
  console.error(`check-live: ${left.length} of ${FILES.length} files on ${site} are not of this release: ${left.slice(0, 10).map((i) => FILES[i]).join(', ')}`);
  console.error('Readers keep the release before until they match. Is there a newer deploy, or a Cloudflare setting that edits files?');
  process.exit(1);
}
console.log(`check-live: all ${FILES.length} files on ${site} are of this release`);
