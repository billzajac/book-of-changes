// Keep the core text-agnostic: app/js/core/ must not import from text/ or views/, or name this text.
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../app/js/core/', import.meta.url);
const BAD = [/from '\.\.\/(text|views)\//, /\bhexagram\b/i, /\byarrow\b/i, /\btrigram\b/i, /易|卦/];
let n = 0;
for (const f of readdirSync(dir)) {
  const src = readFileSync(new URL(f, dir), 'utf8');
  for (const re of BAD) if (re.test(src)) { console.log(`core/${f}: matches ${re}`); n++; }
}
// No innerHTML anywhere in the app.
const js = new URL('../app/js/', import.meta.url);
for (const f of readdirSync(js, { recursive: true })) {
  if (!String(f).endsWith('.js')) continue;
  if (/\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/.test(readFileSync(new URL(f, js), 'utf8'))) { console.log(`js/${f}: uses innerHTML`); n++; }
}
console.log(n ? `${n} core problem(s).` : 'core OK: text-agnostic, no innerHTML.');
process.exit(n ? 1 : 0);
