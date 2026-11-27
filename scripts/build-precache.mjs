// Rewrite the precache list and version between the markers in app/sw.js. (Core script.)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const app = new URL('../app/', import.meta.url).pathname;
const SKIP = [/^sw\.js$/, /^phone\.(html|js)$/, /^icons\/src\//, /\.DS_Store$/];
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else { const r = relative(app, p); if (!SKIP.some((re) => re.test(r))) files.push(r); }
  }
})(app);
files.sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(app, f)));
const version = hash.digest('hex').slice(0, 12);
const list = ['./', ...files.filter((f) => f !== 'index.html')];
const sw = readFileSync(join(app, 'sw.js'), 'utf8');
const block = `// <precache>\nconst VERSION = '${version}';\nconst FILES = ${JSON.stringify(list, null, 1)};\n// </precache>`;
const out = sw.replace(/\/\/ <precache>[\s\S]*?\/\/ <\/precache>/, block);
writeFileSync(join(app, 'sw.js'), out);
console.log(`precache ${version}: ${list.length} files`);
